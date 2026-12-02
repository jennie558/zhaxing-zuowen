/**
 * ArgueEngine —— 议论文动态追问引擎（对话苏格 v2）
 *
 * 【定位】练「通用议论文思维」，与真题解耦。目标不是"问倒学生"，
 *   而是陪他把一个问题想清楚，最终收敛成一份能直接写进作文的结构。
 *
 * 【与旧 DialogueEngine 的区别】
 *   旧：5 步固定脚本 + 本地关键词命中，离线、零成本。
 *   新：每一问由 LLM 针对学生上一句临场生成（动态），必须配置 Key。
 *       无 Key 不静默降级 —— 由调用方提示去设置页配置。
 *   收口卡片仍由本地模板渲染（不让 LLM 自由发挥格式）。
 *
 * 【成文链】六个阶段，LLM 按学生回答推进，不必每阶段都问：
 *   concept 概念澄清 → stance 立场 → points 分论点 → support 支撑
 *   → counter 反例/边界检验 → close 收口成结构
 *
 * 【硬约束】
 *   1. 轮数上限 MAX_TURNS，到达强制收口，绝不无限追问。
 *   2. 每轮返回 JSON：{ reply, stage, done, closing? }
 *      done=true 时 closing 必带结构化收口数据。
 *   3. AI 全程不给整篇作文，只给"结构与方向"；展开句留给学生自己写。
 *
 * 【依赖】AIProvider.argueTurn(sys, user)、AIProvider.isConfigured()
 */

(function (global) {
  'use strict';

  const MAX_TURNS = 12;      // 硬上限：再多就强制收口
  const MIN_TURNS = 4;       // 至少问够 4 轮再允许收口，避免敷衍

  /* ---------- 会话 ---------- */
  function createSession(topic) {
    return {
      topicId: topic.id,
      topic: topic,
      turns: [],          // [{ role:'ai'|'me', text }]
      stage: 'concept',
      turnCount: 0,
      done: false,
      closing: null,
      startedAt: Date.now()
    };
  }

  /* ---------- system prompt ---------- */
  function buildSystem(topic) {
    return [
      '你是一位陪初中生练"议论文思维"的苏格拉底式老师。你的目标不是问倒学生，而是陪他把这个话题想清楚，最后收敛成一份能直接用来写中考议论文的结构。',
      '',
      '【当前话题】' + topic.title,
      topic.material ? '【话题背景】' + topic.material : '',
      '【核心矛盾点】' + (topic.tension || '请引导学生自行发现'),
      topic.sourceLabel ? '【话题来源】' + topic.sourceLabel : '',
      '',
      '【教学方式】',
      '- 每次只问一个问题，针对学生上一句回答追问，不要一次抛多个问题。',
      '- 先假装不懂、请他定义关键概念；再把他的定义推到边界、找反例；再把两个概念撞在一起看是否自洽。',
      '- 学生答得含糊时，用一个具体情境逼他表态，而不是替他下结论。',
      '- 绝不直接给出完整答案或整篇作文；结论尽量由学生自己说出。',
      '- 他说"不知道/卡住了"时，给一个更小的具体问题帮他往下走，不要重复原问题。',
      '',
      '【成文链：按学生进度推进，不必拘泥顺序】',
      'concept 概念澄清 → stance 明确立场 → points 拆分论点 → support 为论点找支撑 → counter 反例/边界检验 → close 收口',
      '',
      '【武汉中考议论文口径】',
      '- 立场要清楚，能一句话说成中心论点。',
      '- 分论点之间要有层次（并列或递进），不要互相重复。',
      '- 重视"小至个人"——引导他最终能落回自己的真实经历。',
      '- 不鼓励万能模板、套话、堆砌名言。',
      '',
      '【输出格式：只输出一个 JSON 对象，不要多余文字】',
      '未收口时：',
      '{"reply":"你的下一问（一句，自然语言）","stage":"concept|stance|points|support|counter","done":false}',
      '决定收口时（学生已经说出清晰立场和至少两个论点，或轮数已多）：',
      '{"reply":"一段收口引导语，肯定学生的思考并说明下面是他自己的成果","stage":"close","done":true,',
      '"closing":{',
      '  "title":"话题题目",',
      '  "thesis":"中心论点（用学生自己的话，可稍作理顺，不要写成套话）",',
      '  "points":[',
      '    {"kind":"point","text":"分论点1"},',
      '    {"kind":"expand","text":"这一点的展开方向提示（不是完整论述，留给学生写）"},',
      '    {"kind":"point","text":"分论点2"},',
      '    {"kind":"expand","text":"展开方向提示"}',
      '  ],',
      '  "support":"支撑方向：可以举哪类事例/从哪个角度说理，一句话提示，不给具体素材全文",',
      '  "self":"落回自己：一句提示，引导学生想自己的真实经历"',
      '}}',
      '',
      '【收口铁律】',
      '- closing.points 里 kind 只有两种："point"(分论点) 和 "expand"(展开句提示)，两者必须交替出现，绝不允许把展开句标成分论点。',
      '- 至少 2 个 point。expand 是对紧邻前一个 point 的展开提示。',
      '- thesis / points 尽量用学生说过的意思，不要凭空替他造一个漂亮观点。',
      '- 轮数已经很多但学生仍不清晰时，也要收口，把目前的阶段性理解如实整理，不要硬拖。'
    ].join('\n');
  }

  /* ---------- user prompt：话题 + 逐轮历史 ---------- */
  function buildUser(session, studentAnswer) {
    const lines = [];
    lines.push('【对话历史】（role=ai 是老师，role=me 是学生）');
    session.turns.forEach(function (t) {
      lines.push((t.role === 'ai' ? '老师：' : '学生：') + t.text);
    });
    if (studentAnswer != null) {
      lines.push('学生（本轮）：' + studentAnswer);
    }
    lines.push('');
    lines.push('【当前阶段】' + session.stage);
    lines.push('【已进行轮数】' + session.turnCount + ' / ' + MAX_TURNS);
    if (session.turnCount >= MAX_TURNS - 1) {
      lines.push('【重要】已达轮数上限，请本轮直接收口（done:true），把目前的阶段性理解整理成结构。');
    } else if (session.turnCount >= MIN_TURNS) {
      lines.push('【提示】若学生已说出清晰立场和至少两个论点，可以收口；否则继续追问。');
    }
    return lines.join('\n');
  }

  /* ---------- 解析模型返回 ---------- */
  function normalize(data, session) {
    if (!data || typeof data !== 'object') return null;
    const reply = typeof data.reply === 'string' && data.reply.trim()
      ? data.reply.trim()
      : '我们接着看——你能再具体说说你的想法吗？';
    const done = data.done === true || data.stage === 'close';
    const stage = ['concept', 'stance', 'points', 'support', 'counter'].indexOf(data.stage) >= 0
      ? data.stage : session.stage;

    const out = { reply: reply, stage: stage, done: done, closing: null };
    if (done && data.closing && typeof data.closing === 'object') {
      out.closing = normalizeClosing(data.closing, session.topic);
    }
    return out;
  }

  /** 收口数据本地清洗：保证 points 的 kind 交替、字段齐全 */
  function normalizeClosing(c, topic) {
    const raw = Array.isArray(c.points) ? c.points : [];
    const points = [];
    raw.forEach(function (p) {
      if (!p || typeof p.text !== 'string' || !p.text.trim()) return;
      const kind = p.kind === 'expand' ? 'expand' : 'point';
      // 连续两个 point 时，自动补一个空 expand 占位，不把展开句误标为分论点
      if (kind === 'point' && points.length && points[points.length - 1].kind === 'point') {
        points.push({ kind: 'expand', text: '' });
      }
      points.push({ kind: kind, text: p.text.trim() });
    });
    if (!points.length) {
      points.push({ kind: 'point', text: (topic.tension || topic.title) });
    }
    // 保证每个 point 后都有一个 expand（展开位），绝不把展开句标成分论点
    if (points[points.length - 1].kind === 'point') {
      points.push({ kind: 'expand', text: '' });
    }
    return {
      title: (c.title || topic.title || '').toString().trim(),
      thesis: (c.thesis || '').toString().trim(),
      points: points,
      support: (c.support || '').toString().trim(),
      self: (c.self || '').toString().trim()
    };
  }

  /* ---------- 主流程：提交学生回答，拿到下一问或收口 ---------- */
  /**
   * @param {Object} session ArgueEngine session
   * @param {string} studentAnswer 学生本轮回答
   * @returns {Promise<Object>} { reply, stage, done, closing, error }
   *   无 Key / 网络错误时返回 { error: { reason } }，由 UI 提示配置，不静默。
   */
  function submit(session, studentAnswer) {
    if (!global.AIProvider || !global.AIProvider.isConfigured()) {
      return Promise.resolve({ error: { reason: 'NO_KEY' } });
    }
    if (session.done) {
      return Promise.resolve({ reply: '', stage: 'close', done: true, closing: session.closing });
    }

    // 记录学生这轮回答
    if (studentAnswer != null && studentAnswer !== '') {
      session.turns.push({ role: 'me', text: studentAnswer });
    }
    session.turnCount++;

    const sys = buildSystem(session.topic);
    const user = buildUser(session, null); // 学生回答已写入 turns

    return global.AIProvider.argueTurn(sys, user).then(function (data) {
      const out = normalize(data, session);
      if (!out) throw new Error('BAD_FORMAT');

      session.turns.push({ role: 'ai', text: out.reply });
      session.stage = out.stage;

      // 强制收口：轮数到顶，即便模型说没完成也要收
      if (session.turnCount >= MAX_TURNS && !out.done) {
        out.done = true;
        out.reply = '我们聊到这里。下面把你刚才的想法整理成一份可以直接用来写作的结构。';
        out.stage = 'close';
        out.closing = out.closing || fallbackClosing(session);
      }

      if (out.done) {
        session.done = true;
        out.closing = out.closing || fallbackClosing(session);
        session.closing = out.closing;
      }
      return out;
    }).catch(function (err) {
      return { error: { reason: (err && err.message) || 'ERROR' } };
    });
  }

  /** 模型没给 closing 时的兜底结构：用学生说过的原话拼，不编造观点 */
  function fallbackClosing(session) {
    const studentTexts = session.turns.filter(function (t) { return t.role === 'me'; }).map(function (t) { return t.text; });
    const thesis = studentTexts.length ? studentTexts[0] : '（这一步你自己还没有说清楚，可以回头再想）';
    const points = [];
    studentTexts.slice(1, 4).forEach(function (t) {
      points.push({ kind: 'point', text: t });
      points.push({ kind: 'expand', text: '' });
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

  /** 开场：把话题背景 + 第一问交给模型生成 */
  function start(session) {
    if (!global.AIProvider || !global.AIProvider.isConfigured()) {
      return Promise.resolve({ error: { reason: 'NO_KEY' } });
    }
    const sys = buildSystem(session.topic);
    const user = [
      '请开始第一轮对话。',
      '先用一个问句引出这个话题（针对话题背景里的矛盾点），只问一个问题。',
      '记住输出 JSON：{"reply":"...","stage":"concept","done":false}'
    ].join('\n');
    return global.AIProvider.argueTurn(sys, user).then(function (data) {
      const out = normalize(data, session);
      if (!out) throw new Error('BAD_FORMAT');
      session.turns.push({ role: 'ai', text: out.reply });
      session.stage = out.stage;
      return out;
    }).catch(function (err) {
      return { error: { reason: (err && err.message) || 'ERROR' } };
    });
  }

  global.ArgueEngine = {
    createSession: createSession,
    start: start,
    submit: submit,
    MAX_TURNS: MAX_TURNS,
    MIN_TURNS: MIN_TURNS
  };
})(window);
