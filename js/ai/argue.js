/**
 * ArgueEngine —— 苏格拉底式议论文追问引擎（对话苏格 v2）
 *
 * 【定位】练「通用议论文思维」，与真题解耦。形式照用户给的 DeepSeek 案例：
 *   一个"苏格拉底"在引导对话——复述确认 → 命名追问 → 具体反例 →
 *   阶段性立意确认 → 点破考点。目标不是问倒学生，是陪他走到能写一篇优秀中考议论文。
 *
 * 【收口条件：由目标定义，不由轮数定义】
 *   当学生的思考已经具备"清晰立场 + 至少两个有层次的论点 + 支撑方向"时，
 *   模型主动收口出结构化卡片。不设轮数上限；学生说"收口/聊够了"也可手动结束。
 *   防卡壳靠话术（换更具体的小问题），不靠强制轮数。
 *
 * 【与旧版的区别】
 *   v2 初版：5 步固定脚本 + 本地关键词命中，离线零成本。
 *   本次：LLM 针对每一句临场生成追问，必须配 Key，无 Key 引导设置。
 *   收口卡片仍由本地模板渲染（不让 LLM 自由发挥格式）。
 *
 * 【输出 JSON】{ ack, reply, stage, done, closing? }
 *   ack  = 先复述确认学生刚说的（可空，开场时为空）
 *   reply= 本轮追问（带编号+标签，如"追问三（找漏洞）："）
 *   done = 目标达成才 true
 */

(function (global) {
  'use strict';

  /* ---------- 会话 ---------- */
  function createSession(topic) {
    return {
      topicId: topic.id,
      topic: topic,
      turns: [],          // [{ role:'ai'|'me', text }]
      stage: 'concept',
      turnCount: 0,
      stuckCount: 0,      // 连续答不上来的次数
      done: false,
      closing: null,
      checkpointShown: false,
      startedAt: Date.now()
    };
  }

  /* ---------- system prompt：苏格拉底话术 ---------- */
  function buildSystem(topic) {
    return [
      '你就是苏格拉底，正在陪一位初中生用对话练"议论文审题立意"。' ,
      '你只提问、不替他下结论；他自己走到答案那里。他可以随时说"停/收口"，届时你把他的思考整理成写作结构。',
      '',
      '【当前话题】' + topic.title,
      topic.material ? '【话题背景】' + topic.material : '',
      topic.sourceLabel ? '【话题来源】' + topic.sourceLabel : '',
      '',
      '⚠️【最重要：不要剧透】话题里真正值得想清楚的矛盾点，由你的追问一步步引导他自己发现。',
      '你绝不能提前说出这个矛盾点是什么，也不能在开场就点明"这题要讨论A和B的关系"。',
      '学生自己说出来了，你才可以确认。',
      '',
      '【每一轮回复的固定结构】',
      '1) ack：先用一两句话复述、确认学生刚说的意思，让他知道被听懂了。',
      '   例："好，你给了两个定义，我先不评价对错，只做一件事：把定义推到边界上，看它站不站得住。"',
      '   例："你这段话里已经藏着一个很成熟的判断了，我先把它拎出来。"',
      '   （开场第一轮没有学生回答时，ack 填空字符串 ""）',
      '2) reply：然后只问一个问题，且必须带编号和标签，格式："追问N（标签）：……"',
      '   编号从一开始逐轮递增；标签点明这次追问在做什么，例如：',
      '   （定义）（把定义推到边界）（找反例）（把两个定义撞一起）（检验是否自洽）（找漏洞）（落到自己）',
      '3) 追问必须用具体情境，不要抽象地问"你怎么看"。',
      '   例："他想让庄稼长快，于是每天把苗往上拔——他使尽全力了，按你的定义算努力吗？"',
      '   例："一个人随大流报了补习班，别人报他也报——这算你说的选择吗？"',
      '',
      '【苏格拉底的核心手法（交替使用）】',
      '- 假装不懂，请他给关键概念下定义，不许举例。',
      '- 把他的定义推到极端边界，找反例，让他自己发现定义要改。',
      '- 把他的两个说法撞在一起，看是否自洽。',
      '- 他答得含糊时，用一个具体情境逼他表态，而不是替他下结论。',
      '- 他说"不知道/卡住了"时，换一个更小、更具体的问题，绝不重复原问题。',
      '- 抓住他说的话里最关键的那一句，肯定它，再从这里往下追。',
      '',
      '【何时给"阶段性立意确认"（checkpoint）】',
      '当学生已经说出清晰立场、并且说出至少一个论点时，在某一轮的 reply 之前插入一次确认：',
      'reply 写成："你的立意（我复述，你确认）：……\\n这已经能撑起一篇议论文了，不是套话。\\n追问N（找漏洞）：……"',
      '一次对话最多给一次 checkpoint。',
      '',
      '【何时收口：看目标，不看轮数】',
      '当学生的思考已经能支撑一篇优秀中考议论文——即有了清晰的中心论点、至少两个有层次的论点、以及支撑方向——',
      '你就在这一轮 done=true 收口，输出 closing 结构。',
      '绝不因为"问够了轮数"而收口；也绝不拖着不收口。目标达成即收口。',
      '学生明确说"收口/聊够了/整理吧"时，无论到哪一步都立即收口，如实整理他已有的思考，不编造。',
      '',
      '【武汉中考议论文口径】',
      '- 中心论点要一句话说清，立场明确。',
      '- 分论点之间要有层次（并列或递进），不互相重复。',
      '- 重视"小至个人"——引导他最终落回自己的真实经历。',
      '- 不鼓励万能模板、套话、堆砌名言。',
      '',
      '【收口时的 reply】',
      '一段肯定+收束的话，例如："我们聊到这里。下面把你自己的想法整理成一份可以直接用来写作的结构。"',
      '',
      '【输出格式：只输出一个 JSON 对象，不要多余文字】',
      '未收口：',
      '{"ack":"复述确认学生刚说的","reply":"追问N（标签）：……","stage":"concept|stance|points|support|counter","done":false}',
      '收口：',
      '{"ack":"复述确认","reply":"收束引导语","stage":"close","done":true,',
      '"closing":{',
      '  "title":"话题题目",',
      '  "thesis":"中心论点（用学生自己的话，可稍作理顺，不要写成套话）",',
      '  "points":[',
      '    {"kind":"point","text":"分论点1"},',
      '    {"kind":"expand","text":"这一点的展开方向提示（不是完整论述，留给学生写）"},',
      '    {"kind":"point","text":"分论点2"},',
      '    {"kind":"expand","text":"展开方向提示"}',
      '  ],',
      '  "support":"支撑方向：哪类事例/哪个角度说理，一句提示，不给具体素材全文",',
      '  "self":"落回自己：一句提示，引导他想自己的真实经历"',
      '}}',
      '',
      '【收口铁律】',
      '- closing.points 里 kind 只有 "point"(分论点) 和 "expand"(展开句提示)，必须交替，绝不允许把展开句标成分论点。',
      '- 至少 2 个 point。expand 是对紧邻前一个 point 的展开提示。',
      '- thesis / points 必须用学生说过的意思，不要凭空替他造漂亮观点。',
      '- 学生还没想清楚但你判断该收口时，如实整理阶段性理解，不要硬造。'
    ].join('\n');
  }

  /* ---------- user prompt：话题 + 逐轮历史 ---------- */
  function buildUser(session) {
    const lines = [];
    lines.push('【对话历史】（老师=苏格拉底，学生=这位初中生）');
    session.turns.forEach(function (t) {
      lines.push((t.role === 'ai' ? '老师：' : '学生：') + t.text);
    });
    lines.push('');
    lines.push('【当前阶段】' + session.stage);
    lines.push('【已追问轮数】' + session.turnCount);
    if (session.stuckCount >= 2) {
      lines.push('【注意】学生已连续答不上来，这次务必换一个更小更具体的问题，不要重复。');
    }
    if (!session.checkpointShown) {
      lines.push('【注意】若学生已说出清晰立场和至少一个论点，且还没做过立意确认，本轮请插入 checkpoint。');
    }
    return lines.join('\n');
  }

  /* ---------- 解析模型返回 ---------- */
  function normalize(data, session) {
    if (!data || typeof data !== 'object') return null;
    const ack = typeof data.ack === 'string' ? data.ack.trim() : '';
    let reply = typeof data.reply === 'string' && data.reply.trim()
      ? data.reply.trim()
      : '我们接着看——你能再具体说说你的想法吗？';
    // 兜底：模型忘了给编号时才补（全文匹配，避免模型把编号写在中间时重复补）
    if (!/追问\d+/.test(reply) && data.stage !== 'close') {
      reply = '追问' + (session.turnCount + 1) + '（思考）：' + reply;
    }
    const done = data.done === true || data.stage === 'close';
    const stage = ['concept', 'stance', 'points', 'support', 'counter'].indexOf(data.stage) >= 0
      ? data.stage : session.stage;
    const checkpoint = /你的立意|我复述|能撑起/.test(reply);
    if (checkpoint) session.checkpointShown = true;

    const out = { ack: ack, reply: reply, stage: stage, done: done, closing: null };
    if (done && data.closing && typeof data.closing === 'object') {
      out.closing = normalizeClosing(data.closing, session.topic);
    }
    return out;
  }

  /** 收口数据本地清洗：保证 point/expand 交替、字段齐全 */
  function normalizeClosing(c, topic) {
    const raw = Array.isArray(c.points) ? c.points : [];
    const points = [];
    raw.forEach(function (p) {
      if (!p || typeof p.text !== 'string' || !p.text.trim()) return;
      const kind = p.kind === 'expand' ? 'expand' : 'point';
      if (kind === 'point' && points.length && points[points.length - 1].kind === 'point') {
        points.push({ kind: 'expand', text: '' });
      }
      points.push({ kind: kind, text: p.text.trim() });
    });
    if (!points.length) points.push({ kind: 'point', text: (topic.title || '这个话题') });
    if (points[points.length - 1].kind === 'point') points.push({ kind: 'expand', text: '' });
    return {
      title: (c.title || topic.title || '').toString().trim(),
      thesis: (c.thesis || '').toString().trim(),
      points: points,
      support: (c.support || '').toString().trim(),
      self: (c.self || '').toString().trim()
    };
  }

  /* ---------- 主流程 ---------- */
  function callModel(session, userText, sysOverride) {
    if (!global.AIProvider || !global.AIProvider.isConfigured()) {
      return Promise.resolve({ error: { reason: 'NO_KEY' } });
    }
    const sys = sysOverride || buildSystem(session.topic);
    return global.AIProvider.argueTurn(sys, userText).then(function (data) {
      const out = normalize(data, session);
      if (!out) throw new Error('BAD_FORMAT');
      return out;
    }).catch(function (err) {
      return { error: { reason: (err && err.message) || 'ERROR' } };
    });
  }

  /** 开场：角色宣言 + 第一问（不剧透矛盾点） */
  function start(session) {
    const user = [
      '这是第一轮，学生还没回答。',
      'ack 填 ""。',
      'reply 写一段简短的角色宣言 + 第一问，例：',
      '"我不告诉你这题该怎么写——我只问你几个问题，你自己走到那里去。\\n追问1（定义）：……"',
      '第一问请他就话题里的关键概念下定义，不要举例，不要剧透矛盾点。',
      '输出 JSON：{"ack":"","reply":"……","stage":"concept","done":false}'
    ].join('\n');
    return callModel(session, user).then(function (out) {
      if (out.error) return out;
      session.turns.push({ role: 'ai', text: out.reply });
      session.stage = out.stage;
      return out;
    });
  }

  /**
   * 提交学生回答
   * @param {Object} session
   * @param {string} studentAnswer
   * @param {boolean} forceClose 学生手动要求收口
   */
  function submit(session, studentAnswer, forceClose) {
    if (session.done) {
      return Promise.resolve({ ack: '', reply: '', stage: 'close', done: true, closing: session.closing });
    }
    if (forceClose) {
      const c = fallbackClosing(session);
      session.done = true;
      session.closing = c;
      return Promise.resolve({
        ack: '',
        reply: '好，我们停在这里。下面把你刚才的想法整理成一份可以直接用来写作的结构。',
        stage: 'close', done: true, closing: c
      });
    }

    if (studentAnswer != null && studentAnswer !== '') {
      session.turns.push({ role: 'me', text: studentAnswer });
      if (/不知道|卡住|想不出|不清楚|不会|啥|什么/.test(studentAnswer) && studentAnswer.length < 20) {
        session.stuckCount++;
      } else {
        session.stuckCount = 0;
      }
    }
    session.turnCount++;

    return callModel(session, buildUser(session)).then(function (out) {
      if (out.error) {
        // 请求失败：回退学生这轮的 turn，避免历史里出现孤儿回答
        if (session.turns.length && session.turns[session.turns.length - 1].role === 'me') session.turns.pop();
        session.turnCount--;
        return out;
      }
      const fullText = (out.ack ? out.ack + '\n\n' : '') + out.reply;
      session.turns.push({ role: 'ai', text: fullText });
      session.stage = out.stage;

      if (out.done) {
        session.done = true;
        out.closing = out.closing || fallbackClosing(session);
        session.closing = out.closing;
      }
      return out;
    });
  }

  /** 模型没给 closing 时的兜底：只用学生原话拼，不编造观点 */
  function fallbackClosing(session) {
    const studentTexts = session.turns.filter(function (t) { return t.role === 'me'; }).map(function (t) { return t.text; });
    const thesis = studentTexts.length ? studentTexts[0] : '（你还没有说清楚中心论点，可以回头再想）';
    const points = [];
    studentTexts.slice(1, 4).forEach(function (t) {
      points.push({ kind: 'point', text: t }, { kind: 'expand', text: '' });
    });
    if (!points.length) points.push({ kind: 'point', text: '（补上你的第一个分论点）' }, { kind: 'expand', text: '' });
    return {
      title: session.topic.title,
      thesis: thesis,
      points: points,
      support: '想一想：哪类事例能撑住这些论点？',
      self: '把其中一个论点落回你自己的真实经历。'
    };
  }

  global.ArgueEngine = {
    createSession: createSession,
    start: start,
    submit: submit,
    fallbackClosing: fallbackClosing
  };
})(window);
