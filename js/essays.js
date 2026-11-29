/**
 * EssaysPage —— 我的作文
 *
 * 首版范围：列表 / 录入 / 本地初评 / 修改稿版本对比。
 *
 * 关于批改：首版提供的是"本地初评"——基于字数、题意关键词覆盖、段落结构
 * 作出的机械评估，并明确标注它不是大模型批改。
 * 真正的 AI 批改（结构建议、素材替换、开头结尾改写）在配置 Key 后开启。
 */

(function (global) {
  'use strict';

  const esc = UI.esc;
  const escNl = UI.escNl;

  function init() {
    document.getElementById('essay-add').addEventListener('click', showAddForm);
    document.getElementById('essay-list').addEventListener('click', onListClick);
    render();
  }

  function onEnter() {
    render();
  }

  /* ---------- 概览与列表 ---------- */

  function render() {
    const list = Store.getUserEssays();

    // 概览
    const graded = list.filter(function (e) { return e.lastScore; });
    const avg = graded.length
      ? Math.round(graded.reduce(function (s, e) { return s + e.lastScore; }, 0) / graded.length)
      : 0;
    const best = graded.length
      ? Math.max.apply(null, graded.map(function (e) { return e.lastScore; }))
      : 0;

    document.getElementById('ov-count').textContent = list.length;
    document.getElementById('ov-avg').textContent = avg || '—';
    document.getElementById('ov-best').textContent = best || '—';

    const box = document.getElementById('essay-list');
    if (!list.length) {
      box.innerHTML =
        '<div class="empty"><span class="empty-icon">📝</span>' +
        '还没有录入作文<br>点击右上角 ➕ 录入第一篇</div>';
      return;
    }

    box.innerHTML = list.map(function (e) {
      const exam = e.examId ? Store.getExam(e.examId) : null;
      const status = e.lastScore
        ? (e.versions && e.versions.length > 1
            ? '<span class="status revised">🔄 已修改</span>'
            : '<span class="status done">✅ 已批改</span>')
        : '<span class="status pending">⏳ 待批改</span>';

      return (
        '<div class="essay-card" data-id="' + esc(e.id) + '">' +
          '<div class="essay-card-title">' + esc(e.title || '（未命名）') + '</div>' +
          '<div class="essay-meta">' +
            (exam ? '<span>' + exam.year + '年真题</span>' : (e.prompt ? '<span>练习题目</span>' : '<span>未关联真题</span>')) +
            (e.lastScore ? '<span style="color:var(--gold)">估分 ' + e.lastScore + '</span>' : '') +
            status +
            '<span>' + esc(e.createdAt) + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function onListClick(e) {
    const card = e.target.closest('[data-id]');
    if (!card) return;
    showDetail(card.getAttribute('data-id'));
  }

  /* ---------- 录入 ---------- */

  function showAddForm() {
    const exams = Store.getExams();
    UI.sheet({
      title: '录入作文',
      html:
        '<div class="field"><label class="field-label">关联中考真题（可选）</label>' +
          '<select class="input" id="e-exam">' +
            '<option value="">不关联（练习作文请填下方题目）</option>' +
            exams.map(function (x) {
              return '<option value="' + esc(x.id) + '">' + x.year + '年 · ' + esc(x.theme) + '</option>';
            }).join('') +
          '</select></div>' +
        '<div class="field"><label class="field-label">本次练习题目（每篇对应一个题目 · 按中考标准批改的依据）</label>' +
          '<textarea class="textarea" id="e-prompt" style="min-height:90px" placeholder="粘贴你这回拿到的作文题目 / 材料。不关联中考真题时，这道题目就是题意判定的依据。"></textarea></div>' +
        '<div class="field"><label class="field-label">标题</label>' +
          '<input class="input" id="e-title" placeholder="给这篇作文起个标题（可留空，默认取首句）"></div>' +
        '<div class="field"><label class="field-label">正文</label>' +
          '<textarea class="textarea" id="e-text" style="min-height:180px" placeholder="粘贴或输入作文全文"></textarea></div>' +
        '<div class="card-meta" style="margin-bottom:14px">' +
          '每篇作文对应一个自己的题目（与往届中考无关也正常）。系统按武汉七类文标准评你的练习题目，' +
          '给出得分、问题点（对应评分标准）和改进建议，帮你学、帮你改。' +
          '题意项本地只给风险信号，正式判类需人工通读全文，或配置 AI 增强通道。' +
          'OCR 拍照提取将在后续版本提供，当前请直接粘贴文字。' +
        '</div>' +
        '<button class="btn btn-primary btn-block" id="e-save">保存并提交批改</button>',
      onOpen: function (body) {
        body.querySelector('#e-save').addEventListener('click', function () {
          const text = body.querySelector('#e-text').value.trim();
          const title = body.querySelector('#e-title').value.trim();
          if (!text) {
            UI.toast('请先输入作文正文');
            return;
          }
          const examId = body.querySelector('#e-exam').value;
          const promptText = body.querySelector('#e-prompt').value.trim();
          const exam = examId ? Store.getExam(examId) : null;
          const essay = Store.addUserEssay({
            title: title || text.slice(0, 16) + '…',
            examId: examId || null,
            prompt: promptText || null,
            text: text
          });

          // 生成本地初评
          const report = gradeLocally(text, exam, promptText || null);
          Store.updateUserEssay(essay.id, {
            lastScore: report.mid,
            lastReport: report
          });

          UI.closeSheet();
          UI.toast('已保存并完成初评');
          render();
          setTimeout(function () { showDetail(essay.id); }, 320);
        });
      }
    });
  }

  /* ============================================================
     本地初评引擎（2026-11-14 重写）
     口径：武汉七类文 —— 先按「题意 × 支撑」定类别，再按「表达」定上下档。
     不再线性加分；分数区间直接取自 data/scoring.js 的七类文量表。

     ⚠️ 诚实边界：官方明确「判断题意不以是否有字面表述为依据，而以内容是否
        表现出对题意的正确理解为依据」。本地规则读不懂内容，题意项只能给风险
        信号并标注 provisional，正式判类仍需人工读全文。
     ============================================================ */

  /** 取评分标准（优先走 Store，便于与情报站共用同一份数据） */
  function scoringData() {
    if (global.Store && typeof global.Store.getScoring === 'function') {
      return global.Store.getScoring() || global.SCORING_STANDARD || {};
    }
    return global.SCORING_STANDARD || {};
  }

  /* 支撑链信号词：只用于判断"转变过程有没有写出来"，不用于判断题意 */
  const SIG = {
    before: ['原来', '以前', '曾经', '此前', '一直', '起初', '原先', '从前', '总以为', '以为'],
    trigger: ['直到', '那天', '有一次', '忽然', '突然', '却发现', '才意识到', '才明白', '没想到', '转而'],
    change: ['于是', '开始', '改为', '换成', '不再', '放下', '决定', '尝试', '重新', '调整', '转而', '换一种', '改掉'],
    result: ['终于', '从此', '如今', '现在', '渐渐', '慢慢', '后来', '结果', '最终', '就此'],
    echo: ['才明白', '才懂得', '这就是', '让我明白', '说明', '意味着', '印证', '终于懂', '方知'],
    cause: ['因为', '所以', '因此', '正是', '由于', '从而', '使', '让', '于是', '才'],
    cognition: ['认知', '意识到', '发现', '明白', '懂得', '理解', '想法', '心态', '看法', '观念', '反思', '醒悟'],
    behavior: ['坚持', '努力', '勤奋', '练习', '训练', '刷题', '拼搏', '奋斗', '刻苦', '反复'],
    cliche: ['在时代的洪流中', '吾辈青年', '星辰大海', '擘画蓝图', '踔厉奋发', '时代交响',
      '中华民族伟大复兴', '愿以寸心', '生而逢盛世', '风泱泱']
  };

  const CHAIN_NAMES = {
    before: '转变前状态', trigger: '触发事件', change: '改变动作',
    result: '改变后的结果', echo: '回扣题意'
  };

  function hitCount(text, words) {
    let n = 0;
    (words || []).forEach(function (w) { if (text.indexOf(w) >= 0) n++; });
    return n;
  }

  function levelDesc(levels, code) {
    const x = (levels || []).filter(function (l) { return l.level === code; })[0];
    return x ? x.desc : '';
  }

  /** 表达项：结构 / 篇幅 / 句读。字迹本地判不了，报告里会注明。 */
  function judgeExpression(text, words, paras, S) {
    const levels = (S.expression && S.expression.levels) || [];
    const sentences = text.split(/[。！？；]/).filter(function (s) { return s.trim(); }).length;
    const reasons = [];
    let code;

    if (words < 400 || paras < 2 || sentences < 5) {
      code = '不合格';
      reasons.push('仅 ' + words + ' 字 / ' + paras + ' 段 / ' + sentences + ' 句，结构或语量明显不足');
    } else if (words >= 600 && paras >= 4 && sentences >= 12) {
      code = '优秀';
      reasons.push('字数达标（' + words + ' 字）、' + paras + ' 段、' + sentences + ' 句，结构完整');
    } else {
      code = '合格';
      if (words < 600) reasons.push('未达 600 字（当前 ' + words + ' 字）');
      if (paras < 4) reasons.push('仅 ' + paras + ' 段，层次偏少');
      if (sentences < 12) reasons.push('句子数偏少（' + sentences + ' 句）');
    }
    return {
      code: code, desc: levelDesc(levels, code), reasons: reasons,
      words: words, paras: paras, sentences: sentences
    };
  }

  /** 支撑项：按评分标准「关键转变五问」检测因果链 */
  function judgeSupport(text, S) {
    const levels = (S.support && S.support.levels) || [];
    const hit = {};
    Object.keys(CHAIN_NAMES).forEach(function (k) { hit[k] = hitCount(text, SIG[k]); });
    const chainCount = Object.keys(hit).filter(function (k) { return hit[k] > 0; }).length;
    const missing = Object.keys(CHAIN_NAMES).filter(function (k) { return !hit[k]; })
      .map(function (k) { return CHAIN_NAMES[k]; });
    const cause = hitCount(text, SIG.cause);
    const cognition = hitCount(text, SIG.cognition);
    const behavior = hitCount(text, SIG.behavior);
    const cliche = hitCount(text, SIG.cliche);

    let code, basis;
    if (chainCount >= 4 && cause > 0 && cognition > 0) {
      code = '恰当';
      basis = '转变链覆盖 ' + chainCount + '/5 环，有因果连接与认知转变的表述';
    } else if (chainCount >= 2) {
      code = '缺陷';
      basis = '转变链只覆盖 ' + chainCount + '/5 环，缺：' + missing.join('、');
    } else {
      code = '缺陷';
      basis = '几乎检测不到转变过程（' + chainCount + '/5 环）';
    }
    if (cognition === 0 && behavior > 0) {
      basis += '；全文偏行为描述（坚持 / 努力 / 练习），未见认知转变的表述';
    }
    if (cliche >= 2) {
      if (code === '恰当') code = '缺陷';
      basis += '；出现 ' + cliche + ' 处预制套语，需人工确认是否为套作';
    }
    return {
      code: code, desc: levelDesc(levels, code), basis: basis,
      hit: hit, missing: missing, chainCount: chainCount, cliche: cliche
    };
  }

  /**
   * 解析自定义题目：抽出核心语意句 + 统计与正文呼应的内容词数。
   * 用途：自定义练习题目没有官方「核心动作词库」，本地只能用「题目自洽性」给题意风险信号——
   *       正文是否真的回应了这道题目。命中词越多，越像扣住了题目。
   */
  function analyzePrompt(p, text) {
    if (!p) return null;
    const sentences = String(p).split(/[。！？\n]/).map(function (x) { return x.trim(); })
      .filter(function (x) { return x.length >= 6; });
    const coreKw = ['可见', '人生', '会更好地', '往往能', '是一种', '成全', '更宽广', '前行',
      '成长', '生活方式', '破茧', '适合', '方向', '心态', '反馈', '托举', '口袋公园',
      '夜校', '合唱', '无人机', '内驱力', '记叙', '讲述', '以', '题目', '主题'];
    let core = '';
    for (let i = sentences.length - 1; i >= 0; i--) {
      if (coreKw.some(function (k) { return sentences[i].indexOf(k) >= 0; })) { core = sentences[i]; break; }
    }
    if (!core) core = sentences[sentences.length - 1] || String(p).slice(-40);

    // 取题目里不含停用字的 2 字片段，统计有多少出现在正文 —— 即"与题目呼应"的内容词数
    const STOP = '的了是在我你他她它们这那有和与会或请根上据文述字理思解考叙生经历论其述道中写一文章篇要球求依材料整语意立自拟标少题于字如现名姓校以化替对下中里外内来去起让把被给向从到等都也还又再就才却但而为使于之其个能可会该应将此各所见更最较些样种类型方式时后前经通过作成为没无不被比如像似若即亦并且然则故果由至关系面问题情况表现内容意义价值思想观念态度方法过程结原目效果影须当够需希望期待支持鼓励帮助路上间每次这些那些哪怎么为何是否多少大小高低长短好坏对错正确误偏离扣中心主旨素材事例论据论证结构段落层次开头结尾过渡照应升华题回身';
    const punct = /[\s，。！？、；：（）《》—…·～~()\[\]{}<>,.?!/“”‘’]/g;
    const clean = String(p).replace(punct, '');
    const set = {};
    for (let i = 0; i < clean.length - 1; i++) {
      const t = clean.slice(i, i + 2);
      const c1 = t.charAt(0), c2 = t.charAt(1);
      if (c1 === c2) continue;
      if (STOP.indexOf(c1) >= 0 && STOP.indexOf(c2) >= 0) continue;
      set[t] = true;
    }
    const terms = Object.keys(set).filter(function (t) { return String(text).indexOf(t) >= 0; }).length;
    return { core: core, terms: terms };
  }

  /** 题意项：只给风险信号，明确标注非人工判定 */
  function judgeMeaning(text, exam, ap, S) {
    const levels = (S.meaning && S.meaning.levels) || [];
    const caveatExam = '题意判定必须先关联真题（提供题目）。但官方明确「不以是否有字面表述为依据，而以内容是否表现出对题意的正确理解为依据」；本地规则读不懂内容，只能给风险信号，正式判类需人工读全文，或配置 AI 增强通道。';
    const caveatPrompt = '本题是你的练习题目（非中考真题）。本地按「题目自洽性」给题意风险信号：检测正文是否呼应题目所给的核心语意。但官方明确「不以是否有字面表述为依据」，本地规则读不懂内容，正式判类仍需人工通读全文确认。';

    if (exam) {
      const kw = exam.keywords || {};
      const hits = (kw.required || []).filter(function (w) { return text.indexOf(w) >= 0; });
      const offs = (kw.offTopic || []).filter(function (w) { return text.indexOf(w) >= 0; });
      let code, label, basis;

      if (!hits.length && offs.length >= 2) {
        code = '错误（与材料相关）';
        label = '疑似偏离（与材料相关）';
        basis = '未出现本题核心动作词，却多次出现偏题信号词「' + offs.slice(0, 3).join('、') + '」';
      } else if (hits.length >= 2 && !offs.length) {
        code = '正确';
        label = '疑似正确';
        basis = '正文多次出现核心动作「' + hits.slice(0, 2).join('、') + '」，未检出偏题信号词';
      } else {
        code = '正确';
        label = '存疑 · 待人工确认（暂按正确）';
        basis = '核心词命中 ' + hits.length + ' 个、偏题信号词 ' + offs.length + ' 个。' +
          '注意：官方不以字面表述为依据，核心词少不等于偏题，此项需人工通读全文确认';
        if (offs.length) basis += '；出现「' + offs.slice(0, 3).join('、') + '」，需确认是否偷换了整体语意';
      }
      return {
        code: code, label: label, desc: levelDesc(levels, code), provisional: true,
        basis: basis, note: caveatExam, hits: hits, offs: offs
      };
    }

    if (ap) {
      const terms = ap.terms || 0;
      let code, label, basis;
      if (terms >= 3) {
        code = '正确';
        label = '疑似正确（题目自洽）';
        basis = '正文与题目核心语意出现 ' + terms + ' 个呼应词，初步判断扣住了你这回的题目。';
      } else if (terms >= 1) {
        code = '正确';
        label = '存疑 · 部分呼应（题目自洽）';
        basis = '正文与题目仅 ' + terms + ' 个呼应词，是否真正扣住题目需人工确认。';
      } else {
        code = '错误（与材料相关）';
        label = '疑似偏离（未回应题目）';
        basis = '正文中几乎找不到与题目相关的表述，疑似没有回应你这回拿到的题目。';
      }
      return {
        code: code, label: label, desc: levelDesc(levels, code), provisional: true,
        basis: basis, note: caveatPrompt, hits: [], offs: []
      };
    }

    return {
      code: null, label: '未判定', desc: '', provisional: true,
      basis: '未关联真题、也未填写题目，本地无法判断题意', note: caveatExam, hits: [], offs: []
    };
  }

  /** 查七类文量表：所有 (题意 × 支撑 × 表达) 组合在表里都有对应行 */
  function lookupLevel(meaningCode, supportCode, expressionCode, S) {
    const levels = S.levels || [];
    if (!meaningCode) return null;
    if (expressionCode === '不合格') {
      return levels.filter(function (l) { return l.level === '七类'; })[0] || null;
    }
    return levels.filter(function (l) {
      return l.meaning === meaningCode && l.support === supportCode &&
        l.expression === expressionCode;
    })[0] || null;
  }

  function parseScore(scoreText) {
    const m = String(scoreText || '').match(/(\d+)(?:\s*-\s*(\d+))?/);
    if (!m) return { low: 0, high: 0, mid: 0 };
    const a = parseInt(m[1], 10);
    const b = m[2] ? parseInt(m[2], 10) : a;
    const low = Math.min(a, b);
    const high = Math.max(a, b);
    return { low: low, high: high, mid: Math.round((low + high) / 2) };
  }

  /** 问题点：每条都挂到评分标准的某一项，并写明标准原文与对判档的影响 */
  /* ---------- 原文取证 ----------
     问题点必须引学生自己的句子，不能只讲标准；建议也必须给可对照的改写示范。 */

  function clipText(s, n) {
    const t = String(s || '').trim();
    return t.length > n ? t.slice(0, n) + '…' : t;
  }

  function splitSentences(text) {
    return String(text || '')
      .split(/[。！？；\n]+/)
      .map(function (x) { return x.trim(); })
      .filter(function (x) { return x.length >= 6; })
      .map(function (x) { return clipText(x, 90); });
  }

  /** 命中最多的句子优先；都没命中就取首句或末句 */
  function pickQuote(text, keywords, where) {
    const list = splitSentences(text);
    if (!list.length) return '';
    let best = list[0], bestScore = 0;
    list.forEach(function (s) {
      let sc = 0;
      (keywords || []).forEach(function (w) { if (s.indexOf(w) >= 0) sc += 2; });
      if (sc > bestScore) { bestScore = sc; best = s; }
    });
    if (!bestScore && where === 'last') best = list[list.length - 1];
    return clipText(best, 64);
  }

  /** 改写示范：保留学生原句 + 带结构标注的扩写骨架，明确要求换回真实经历 */
  function makeExample(kind, before, exam) {
    const b = before || '（此处引用你的原句）';
    const core = exam ? clipText(exam.coreMeaning, 34) : '材料的整体语意';
    const note = '括号内是结构标注，写进作文时删掉；事件、动作、结果必须换成你自己的真实经历，不要照抄示范。';
    let after = '';
    if (kind === 'center') {
      after = '先在录入时关联真题，再回到这一句：' + b +
        '。对照题目整体语意问自己：它讲的是题目要的那个道理吗？题意定了，类别才定得下来。';
    } else if (kind === 'meaning') {
      after = '把这句的主张换掉：' + b + '（原主张）→ 「' + core +
        '」。开头点题、事例后分析、结尾升华，三处都只呼应这一个道理。';
    } else if (kind === 'chain') {
      after = b + '（转变前：原来是什么状态 / 做法）→ 直到那一次，……（触发：什么让老办法行不通）' +
        '→ 我才意识到，问题不在用力不够，而在……（认知转变）→ 于是我改成……（具体动作）' +
        '→ 后来……（结果）→ 这才明白，' + core + '（回扣题意）。';
    } else if (kind === 'reverse') {
      after = '曾经我以为……（旧认知，可直接用原句「' + clipText(b, 24) +
        '」）；直到……（那个具体的瞬间）；如今才懂……（新理解）。三句写完，转变就看得见了。';
    } else if (kind === 'detail') {
      after = b + '（概括句）→ 拆成可感的画面：当时的光线 / 声音 / 气味怎样？' +
        '我的手、眼神、身体有什么反应？把「我很感动」换成「喉咙发紧，半天没说出话」。';
    } else if (kind === 'cliche') {
      after = b + '（套语）→ 删掉，换成这一题里真实发生的一句话，例如「那天我……，才发现……」。' +
        '套语不承载本题的事理逻辑。';
    } else if (kind === 'extend') {
      after = b + '（个人层面已写足）→ 再往外推一层：不只是我，身边的同学 / 一个团队 / 一座城市' +
        '也常遇到同样的困局……（群体印证）→ 于是「' + core +
        '」不再只是一己经验，而成了可以推及更多人的道理。';
    }
    return after ? { before: b, after: after, note: note } : null;
  }

  /** 问题点：每条都引用作文原句，并挂到评分标准的某一项 */
  function buildIssues(S, mean, sup, expr, words, text) {
    const issues = [];
    const meaningDesc = (S.meaning && S.meaning.desc) || '';
    const firstLine = pickQuote(text, [], 'first');
    const behaviorLine = pickQuote(text, SIG.behavior.concat(SIG.cliche), 'first');
    const offLine = pickQuote(text, (mean.offs || []), 'first');
    const ideaLine = pickQuote(text, SIG.cognition.concat(SIG.change), 'first');

    if (!mean.code) {
      issues.push({
        dim: '题意', level: '未判定', ref: '评分标准 · 一 题意的界定',
        standard: meaningDesc, basis: mean.basis,
        impact: '类别由「题意 × 支撑」决定。题意未判定则无法正式定类，本次得分为条件区间。',
        quote: firstLine,
        quoteWhy: '这是本文的主张句。没有题目，就无法判断它是否切合材料的整体语意。'
      });
    } else if (mean.label.indexOf('疑似偏离') === 0) {
      issues.push({
        dim: '题意', level: '错误（与材料相关）', ref: '七类文量表 · 三 / 四 / 六类',
        standard: mean.desc, basis: mean.basis,
        impact: '题意错误但内容仍与材料相关，最高只能到三类上档（37-34）。',
        quote: offLine,
        quoteWhy: '这句里的「' + (mean.offs || []).slice(0, 2).join('、') +
          '」把立意带向了材料没有强调的方向。'
      });
    } else if (mean.label.indexOf('存疑') === 0) {
      issues.push({
        dim: '题意', level: '存疑', ref: '评分标准 · 一 题意的界定',
        standard: meaningDesc, basis: mean.basis,
        impact: '需人工确认；若实为偏题，应下移到三类及以下。',
        quote: offLine || firstLine,
        quoteWhy: '这句的核心词与偏题信号混在一起，需人工判断它讲的是什么道理。'
      });
    }

    if (sup.code !== '恰当') {
      issues.push({
        dim: '支撑', level: sup.code, ref: '七类文量表 · 一类 / 二类唯一分水岭',
        standard: sup.desc, basis: sup.basis,
        impact: '支撑「恰当」与「缺陷」的差别，就是一类（50-46）与二类（45-38）的差别。',
        quote: behaviorLine,
        quoteWhy: '这句只写了「做了什么」，没交代为什么改、怎么改、改了为何有效——支撑就缺在这里。'
      });
    }

    if (expr.code !== '优秀') {
      issues.push({
        dim: '表达', level: expr.code, ref: '七类文量表 · 上档 / 下档',
        standard: expr.desc, basis: expr.reasons.join('；'),
        impact: '表达只决定同一类里的上档或下档，不产生独立加分，也不改变已定类别。',
        quote: firstLine,
        quoteWhy: '对照全文看层次：当前 ' + expr.paras + ' 段 / ' + expr.sentences +
          ' 句，这一句所在的段落缺少过渡或深化。'
      });
    }

    if (words < 600) {
      const note = (S.specialNotes || []).filter(function (n) {
        return n.indexOf('600') >= 0;
      })[0] || '';
      issues.push({
        dim: '特殊情况', level: '字数不足', ref: '评分标准 · 五 特殊情况',
        standard: note, basis: '当前 ' + words + ' 字',
        impact: words < 400 ? '不足 400 字按降等处理。' : '每少 50 字扣 1 分。',
        quote: firstLine,
        quoteWhy: '全文仅 ' + words + ' 字，展开空间不足，事例往往只能一笔带过。'
      });
    }

    if (!issues.length) {
      issues.push({
        dim: '综合', level: '三项到位', ref: '七类文量表 · 一类上档',
        standard: '题意正确、支撑恰当、表达优秀，三者同时满足才是一类上档。',
        basis: '本地检出完整转变链、表达达标，且未检出偏题信号词。',
        impact: '本地初评已到量表上限；正式阅卷仍需人工确认题意理解与字迹。',
        quote: ideaLine,
        quoteWhy: '这句写出了认知或做法的转变，是支撑到位的关键句。'
      });
    }
    return issues;
  }

  /** 改进建议：一条问题对应一条做法 + 一组基于本文原句的改写示范 */
  function buildSuggestions(S, mean, sup, expr, words, text, exam) {
    const kit = (S.expressionKit && S.expressionKit.sections) || [];
    const find = function (name) {
      return kit.filter(function (x) { return x.name.indexOf(name) >= 0; })[0];
    };
    const firstLine = pickQuote(text, [], 'first');
    const behaviorLine = pickQuote(text, SIG.behavior.concat(SIG.cliche), 'first');
    const offLine = pickQuote(text, (mean.offs || []), 'first');
    const clicheLine = pickQuote(text, SIG.cliche, 'first');
    const out = [];
    const add = function (title, body, from, kind, before) {
      const item = { title: title, text: body, from: from };
      const ex = kind ? makeExample(kind, before, exam) : null;
      if (ex) item.example = ex;
      out.push(item);
    };

    if (!mean.code) {
      add('先关联真题，才能正式定类',
        '在录入时选择对应真题（题意判定必需）。题意是七类文定类的第一项；本地只能给风险信号，正式判类需人工读全文或配置 AI 增强。',
        '评分标准 · 六 阅卷三步', 'center', firstLine);
    } else if (mean.label.indexOf('疑似偏离') === 0) {
      const eg = (exam && exam.commonErrors && exam.commonErrors[0]) || '见情报站「历年高频偏题」';
      add('把立意换回材料的整体语意',
        '对照真题的整体语意重写中心句。本题高频偏题方向：' + eg,
        '出题规律 · 历年高频偏题', 'meaning', offLine);
    }

    if (sup.code !== '恰当') {
      const miss = (sup.missing || []).slice(0, 3).join('、');
      add('补全「关键转变」的支撑链',
        '当前缺：' + (miss || '转变过程不够具体') +
        '。按五问补齐：转变前状态 → 触发事件 → 改变动作 → 结果 → 回扣题意。',
        '评分标准 · 七 支撑判据', 'chain', behaviorLine);
      const rev = find('认知反转');
      if (rev) {
        add('用「认知反转式对比」写出转变',
          (rev.steps || []).join(' → ') + '。' + (rev.tip || ''),
          '表达工具箱 · ' + rev.name, 'reverse', behaviorLine);
      }
    }

    if (expr.code !== '优秀') {
      if (words < 600) {
        add('先把字数补到 600',
          '补一段完整事例，或把某个论据的过程展开写细；不足 400 字会被降等。',
          '评分标准 · 五 特殊情况', 'detail', firstLine);
      }
      if (expr.paras < 4) {
        add('拆出至少四段',
          '引入（点题）— 展开（事例）— 深化（分析）— 收束（回扣），让文脉一眼看得清。',
          '评分标准 · 三 表达的界定', '', '');
      }
      const detail = find('细节描写');
      if (detail && !out.some(function (x) { return x.title.indexOf('把字数补到') >= 0; })) {
        add('把概括句改成细节',
          (detail.formula || '') + '。' + (detail.tip || ''),
          '表达工具箱 · ' + detail.name, 'detail', firstLine);
      }
    }

    if (sup.cliche >= 2) {
      add('删掉预制套语',
        '开头结尾出现万能模板用语。武汉判题意看内容是否表现出对整体语意的理解，套语不承载本题事理，还可能把立意带偏。',
        '评分标准 · 八 高频失分陷阱', 'cliche', clicheLine);
    }

    if (!out.length) {
      add('保持当前写法，再进一层',
        '三项判定均到位。可尝试由个人推及群体，提升立意的抽象度。',
        '出题规律 · 思辨层次', 'extend', firstLine);
    }
    return out;
  }

  function gradeLocally(text, exam, promptText) {
    const S = scoringData();
    const words = text.replace(/\s/g, '').length;
    const paras = text.split(/\n+/).filter(function (p) { return p.trim(); }).length;

    const ap = promptText ? analyzePrompt(promptText, text) : null;
    const expr = judgeExpression(text, words, paras, S);
    const sup = judgeSupport(text, S);
    const mean = judgeMeaning(text, exam, ap, S);

    // 未关联真题：不给单点分，给出「题意偏离 → 题意正确」两种可能的区间
    const provisional = !mean.code;
    const fallback = parseScore('41-38');
    let score, level, tier, scoreText, provisionalNote;

    if (provisional) {
      const best = lookupLevel('正确', sup.code, expr.code, S);
      const worst = lookupLevel('错误（与材料相关）', sup.code, expr.code, S);
      const b = best ? parseScore(best.score) : fallback;
      const w = worst ? parseScore(worst.score) : fallback;
      score = { low: w.low, high: b.high, mid: Math.round((w.low + b.high) / 2) };
      scoreText = w.low + '–' + b.high;
      level = '待定类';
      tier = '';
      provisionalNote = '未关联真题、也未填写题目，题意项无法判定。' + w.low + '–' + b.high +
        ' 分是「题意偏离」到「题意正确」两种可能的区间，不是单篇正式得分。' +
        '题意判定必须提供题目（关联真题或填写练习题目）；但提供后本地仍只能给风险信号，' +
        '正式判类需人工读全文，或配置 AI 增强通道。';
    } else {
      const row = lookupLevel(mean.code, sup.code, expr.code, S);
      score = row ? parseScore(row.score) : fallback;
      level = row ? row.level : '二类';
      tier = row ? row.tier : '下档';
      scoreText = row ? row.score : score.high + '-' + score.low;
      provisionalNote = (mean.note || '本地规则只给风险信号。') + ' 字迹项本地无法判断。';
    }

    // 自定义题目：构造临时 ctx 供建议里的改写例文引用本题核心语意
    const examForCtx = exam || (ap ? { coreMeaning: ap.core, isCustom: true } : null);
    const issues = buildIssues(S, mean, sup, expr, words, text);
    const suggestions = buildSuggestions(S, mean, sup, expr, words, text, examForCtx);

    const strengths = [];
    if (sup.code === '恰当') strengths.push('支撑到位：写出了关键转变的过程，具备一类文的基础。');
    if (expr.code === '优秀') strengths.push('表达优秀：结构完整、文脉畅通。');
    if (!strengths.length) strengths.push('已完成整篇写作，先写完、再按下面的问题点逐条改。');

    return {
      low: score.low, high: score.high, mid: score.mid,
      level: level, tier: tier, scoreText: scoreText,
      words: words, paras: paras,
      note: provisional ? '本地初评 · 条件区间' : '本地初评 · 按武汉七类文量表',
      provisional: provisional,
      provisionalNote: provisionalNote,
      verdict: {
        meaning: { code: mean.code, label: mean.label, desc: mean.desc, basis: mean.basis, note: mean.note },
        support: { code: sup.code, desc: sup.desc, basis: sup.basis, chainCount: sup.chainCount },
        expression: { code: expr.code, desc: expr.desc, basis: expr.reasons.join('；') }
      },
      issues: issues,
      suggestions: suggestions,
      standardRef: '武汉中考作文评分标准 · 七类文体系',
      // 兼容旧版报告字段
      strengths: strengths,
      improvements: suggestions.map(function (x) {
        return { title: x.title, text: x.text, eg: '' };
      })
    };
  }

  /* ---------- 详情与批改报告 ---------- */

  function showDetail(id) {
    const e = Store.getUserEssays().filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    const exam = e.examId ? Store.getExam(e.examId) : null;
    const r = e.lastReport;

    let reportHtml = '';
    if (r && r.issues) {
      /* 新报告：三项判定 → 问题点（对应评分标准） → 改进建议 */
      const v = r.verdict || {};
      const verdicts = [
        { name: '题意', label: (v.meaning && v.meaning.label) || '未判定',
          code: (v.meaning && v.meaning.code) || '未判定' },
        { name: '支撑', label: (v.support && v.support.code) || '—',
          code: (v.support && v.support.code) || '—' },
        { name: '表达', label: (v.expression && v.expression.code) || '—',
          code: (v.expression && v.expression.code) || '—' }
      ].map(function (x) {
        const bad = ['缺陷', '错误', '不合格', '未判定'].indexOf(x.code) >= 0 ||
          x.code.indexOf('偏离') >= 0 || x.code === '存疑';
        return '<div class="verdict-item' + (bad ? ' is-bad' : '') + '">' +
          '<div class="v-name">' + esc(x.name) + '</div>' +
          '<div class="v-code">' + esc(x.label) + '</div>' +
        '</div>';
      }).join('');

      const issueHtml = (r.issues || []).map(function (it) {
        return '<div class="issue">' +
          '<div class="issue-head">' +
            '<span class="issue-dim">' + esc(it.dim) + '</span>' +
            '<span class="issue-level">' + esc(it.level) + '</span>' +
            '<span class="issue-ref">' + esc(it.ref) + '</span>' +
          '</div>' +
          '<div class="issue-standard">标准：' + esc(it.standard) + '</div>' +
          (it.quote
            ? '<div class="issue-quote"><span class="q-label">原文</span>' + esc(it.quote) + '</div>' +
              '<div class="issue-quote-why">' + esc(it.quoteWhy || '') + '</div>'
            : '') +
          '<div class="issue-basis">本文依据：' + esc(it.basis) + '</div>' +
          '<div class="issue-impact">对判档的影响：' + esc(it.impact) + '</div>' +
        '</div>';
      }).join('');

      const suggHtml = (r.suggestions || []).map(function (x, i) {
        return '<div class="suggest">' +
          '<div class="suggest-title">' + (i + 1) + '. ' + esc(x.title) + '</div>' +
          '<div class="suggest-text">' + esc(x.text) + '</div>' +
          (x.example
            ? '<div class="example">' +
                '<div class="example-row"><b>原句</b>' + esc(x.example.before) + '</div>' +
                '<div class="example-row is-after"><b>改写示范</b>' + esc(x.example.after) + '</div>' +
                '<div class="example-note">' + esc(x.example.note) + '</div>' +
              '</div>'
            : '') +
          '<div class="suggest-from">来源：' + esc(x.from) + '</div>' +
        '</div>';
      }).join('');

      /* 三项术语解释：全部取自评分标准，避免在报告里另写一套口径 */
      const S = Store.getScoring();
      const termHtml =
        '<details class="kit" style="margin-top:10px">' +
          '<summary>题意 / 支撑 / 表达 分别指什么？<span class="kit-tag">术语</span></summary>' +
          '<div class="kit-body">' +
            '<div class="block"><div class="block-label">题意（定类别）</div>' +
              '<div class="block-text">' + esc((S.meaning && S.meaning.desc) || '') + '</div></div>' +
            '<div class="block"><div class="block-label">支撑（一类 / 二类的分水岭）</div>' +
              '<div class="block-text">' + esc((S.support && S.support.desc) || '') +
              esc((S.supportChecklist && S.supportChecklist.desc) || '') + '</div></div>' +
            '<div class="block"><div class="block-label">表达（只定上 / 下档）</div>' +
              '<div class="block-text">' +
                ((S.expression && S.expression.levels) || []).map(function (e) {
                  return e.level + '：' + e.desc;
                }).join('；') +
              '</div></div>' +
          '</div>' +
        '</details>';

      reportHtml =
        '<div class="section-title">批改报告 · 对应评分标准</div>' +
        (r.provisionalNote
          ? '<div class="card" style="background:var(--info-soft);border-color:var(--info-line);margin-bottom:10px">' +
              '<div class="card-sub">⚠️ ' + esc(r.provisionalNote) + '</div></div>'
          : '') +
        '<div class="card">' +
          '<div class="report-score">' +
            '<span class="report-range">' + esc(r.scoreText || (r.low + '-' + r.high)) + '</span>' +
            '<span style="color:var(--text-2);font-size:14px">分</span>' +
            '<span class="report-level">' + esc(r.level) +
              (r.level === '待定类' ? '' : '文') +
              (r.tier && r.tier !== '—' ? ' · ' + esc(r.tier) : '') +
            '</span>' +
          '</div>' +
          '<div class="card-meta" style="margin-bottom:12px">' +
            '<span class="ai-badge">' + esc(r.note) + '</span> ' +
            r.words + ' 字 · ' + r.paras + ' 段 · ' + esc(r.standardRef || '') +
          '</div>' +
          '<div class="block-label">三项判定（先定类，再定档）</div>' +
          '<div class="verdict-row">' + verdicts + '</div>' +
          termHtml +
        '</div>' +
        '<div class="section-title">问题点 · 与评分标准逐条对应</div>' +
        (issueHtml || '<div class="card"><div class="card-sub">三项判定均到位，未发现明显问题。</div></div>') +
        '<div class="section-title">改进建议</div>' +
        (suggHtml || '<div class="card"><div class="card-sub">保持当前写法。</div></div>');
    } else if (r) {
      /* 兼容旧版报告 */
      const strengths = (r.strengths || []).map(function (s, i) {
        return '<div class="strength"><span class="strength-idx">' + (i + 1) + '</span><span>' + esc(s) + '</span></div>';
      }).join('');
      const improves = (r.improvements || []).map(function (im) {
        return '<div class="improve">' +
          '<div class="improve-title">🔧 ' + esc(im.title) + '</div>' +
          '<div class="improve-text">' + esc(im.text) + '</div>' +
          (im.eg ? '<div class="improve-label">修改示例</div><div class="improve-text">' + esc(im.eg) + '</div>' : '') +
        '</div>';
      }).join('');
      reportHtml =
        '<div class="section-title">批改报告</div>' +
        '<div class="card">' +
          '<div class="report-score">' +
            '<span class="report-range">' + r.low + '-' + r.high + '</span>' +
            '<span style="color:var(--text-2);font-size:14px">分</span>' +
            '<span class="report-level">' + esc(r.level) + '文</span>' +
          '</div>' +
          '<div class="card-meta" style="margin-bottom:14px">' +
            '<span class="ai-badge">' + esc(r.note) + '</span> ' +
            r.words + ' 字 · ' + r.paras + ' 段' +
          '</div>' +
          '<div class="block"><div class="block-label">✅ 优点</div>' + strengths + '</div>' +
          (improves
            ? '<div class="block" style="margin-top:14px"><div class="block-label">🔧 修改点</div>' + improves + '</div>'
            : '<div class="card-sub" style="margin-top:12px">未发现明显硬伤，继续保持。</div>') +
        '</div>';
    }

    UI.sheet({
      title: e.title || '作文详情',
      html:
        (exam
          ? '<div class="block"><div class="block-label">关联真题 · ' + exam.year + '年整体语意</div>' +
            '<div class="quote">' + esc(exam.coreMeaning) + '</div></div>'
          : (e.prompt
            ? '<div class="block"><div class="block-label">本次练习题目（你的题目 · 非中考真题）</div>' +
              '<div class="quote">' + esc(e.prompt) + '</div>' +
              '<div class="card-sub" style="margin-top:6px">按武汉七类文标准批改：题意项检测正文是否呼应这道题目。</div></div>'
            : '<div class="card"><div class="card-sub">未填写题目，题意项无法判定。建议补填题目后再批改，评估更准确。</div></div>')) +
        reportHtml +
        '<div class="section-title">正文（第 ' + (e.versions ? e.versions.length : 1) + ' 稿）</div>' +
        '<div class="card"><div class="block-text" style="font-size:14px">' + escNl(e.text) + '</div></div>' +
        '<button class="btn btn-ghost btn-block" id="ed-editprompt" style="margin-bottom:8px">✎ 修改本题题目</button>' +
        '<button class="btn btn-ghost btn-block" id="ed-regrade">重新评估</button>',
      onOpen: function (body) {
        body.querySelector('#ed-editprompt').addEventListener('click', function () {
          UI.sheet({
            title: '修改本题题目',
            html:
              '<div class="field"><label class="field-label">本次练习题目（按中考标准批改的依据）</label>' +
                '<textarea class="textarea" id="ep-text" style="min-height:120px" placeholder="粘贴这道作文对应的题目 / 材料">' +
                esc(e.prompt || '') + '</textarea></div>' +
              '<div class="card-meta" style="margin-bottom:12px">题目是题意判定的依据；改完会自动重新批改。</div>' +
              '<button class="btn btn-primary btn-block" id="ep-save">保存并重新批改</button>',
            onOpen: function (b2) {
              b2.querySelector('#ep-save').addEventListener('click', function () {
                const v = b2.querySelector('#ep-text').value.trim();
                const report = gradeLocally(e.text, exam, v || null);
                Store.updateUserEssay(id, { prompt: v || null, lastScore: report.mid, lastReport: report });
                UI.closeSheet();
                UI.toast('题目已更新并重新批改');
                render();
                setTimeout(function () { showDetail(id); }, 320);
              });
            }
          });
        });
        body.querySelector('#ed-regrade').addEventListener('click', function () {
          const report = gradeLocally(e.text, exam, e.prompt);
          Store.updateUserEssay(id, { lastScore: report.mid, lastReport: report });
          UI.closeSheet();
          UI.toast('已重新评估：' + report.low + '-' + report.high + ' 分');
          render();
          setTimeout(function () { showDetail(id); }, 320);
        });
      }
    });
  }

  global.EssaysPage = {
    init: init,
    onEnter: onEnter,
    // 只读自检入口：供离线用例测试批改判定，页面逻辑不依赖它
    grade: gradeLocally
  };
})(window);
