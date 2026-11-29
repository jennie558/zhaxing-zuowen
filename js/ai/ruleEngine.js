/**
 * RuleEngine —— 本地审题评价引擎
 *
 * 这是 MVP 阶段"AI"的地基：0 延迟、完全离线、能真实响应学生的输入。
 *
 * 原理：
 *   每道真题都配了三组词库（见 data/exams.js 的 keywords 字段）
 *     required —— 命中即证明抓住了材料的核心动作
 *     bonus    —— 命中的越多，说明立意展开得越深
 *     offTopic —— 命中则提示立意正在被带偏
 *   引擎拿学生的表述去比对这三组词，据此判定"准确 / 部分准确 / 不准确"，
 *   并生成针对性的偏差分析，最后映射到武汉中考的七类文水平。
 *
 * 它不是大模型，做不到语义级的细腻判断；但它诚实、可控、可解释，
 * 且永远可用。真接了大模型之后，它退居为兜底与交叉校验。
 */

(function (global) {
  'use strict';

  /** 去空白，便于纯文本匹配 */
  function clean(t) {
    return (t || '').replace(/\s+/g, '');
  }

  /** 命中检测 */
  function match(text, words) {
    return words.filter(function (w) { return text.indexOf(w) >= 0; });
  }

  /** 把核心语意截成一句短的，便于嵌进反馈里 */
  function brief(meaning, n) {
    n = n || 26;
    if (!meaning) return '材料的核心语意';
    return meaning.length > n ? meaning.slice(0, n) + '……' : meaning;
  }

  function wrap(words, max) {
    max = max || 3;
    return words.slice(0, max).map(function (w) { return '「' + w + '」'; }).join('、');
  }

  /**
   * 核心评价函数
   * @param {string} userText 学生输入的题意表述
   * @param {Object} exam     真题对象
   * @returns {Object} 评价结果
   */
  function evaluate(userText, exam) {
    const text = clean(userText);
    const len = text.length;
    const kw = exam.keywords || { required: [], bonus: [], offTopic: [] };

    const hits = match(text, kw.required);
    const bonusHits = match(text, kw.bonus);
    const offs = match(text, kw.offTopic);

    /* ---------- 1. 空输入 ---------- */
    if (len < 6) {
      return {
        accuracy: '不准确',
        accuracyCode: 'bad',
        analysis: '你还没有写出题意表述。审题训练的第一步，就是用一句话说清"这段材料到底在主张什么"——先写，再对照，进步最快。',
        scoreLevel: '五类',
        scoreHint: '未作答',
        hits: [], bonusHits: [], offs: offs,
        len: len
      };
    }

    /* ---------- 2. 判定准确率 ---------- */
    const reqCount = hits.length;
    const bonusCount = bonusHits.length;
    const offCount = offs.length;

    let accuracy, code;

    if (reqCount >= 2) {
      accuracy = '准确';
      code = 'ok';
    } else if (reqCount === 1 && bonusCount >= 1 && offCount === 0) {
      accuracy = '准确';
      code = 'ok';
    } else if (reqCount === 1) {
      accuracy = '部分准确';
      code = 'warn';
    } else if (reqCount === 0 && bonusCount >= 2 && offCount === 0) {
      accuracy = '部分准确';
      code = 'warn';
    } else if (reqCount === 0 && bonusCount === 1 && offCount === 0) {
      accuracy = '部分准确';
      code = 'warn';
    } else {
      accuracy = '不准确';
      code = 'bad';
    }

    // 偏题词压过核心词时，强制降级一档
    if (offCount > 0 && offCount >= reqCount + bonusCount && accuracy === '准确') {
      accuracy = '部分准确';
      code = 'warn';
    }

    /* ---------- 3. 生成偏差分析 ---------- */
    const parts = [];

    if (accuracy === '准确') {
      parts.push(
        '你抓住了材料的核心动作——' + wrap(hits, 2) +
        '，与本题的整体语意「' + brief(exam.coreMeaning, 30) + '」方向一致。'
      );

      if (bonusCount >= 2) {
        parts.push(
          '表述中还触及了' + wrap(bonusHits, 3) +
          '，说明你已经在往"具体怎么展开"这一层走了，具备冲击一类文的基础。'
        );
      } else if (bonusCount === 1) {
        parts.push(
          '你提到了' + wrap(bonusHits, 1) + '，方向不错，但展开还不够。' +
          '材料更深的层次可以从这些角度再进一层：' + wrap(kw.bonus, 3) + '。'
        );
      } else {
        parts.push(
          '不过表述仍停留在单层——只说清了"要这样做"，还没说清"具体从哪些方面做"。' +
          '试着从' + wrap(kw.bonus, 3) + '这些维度中选一个展开，立意立刻会有纵深。'
        );
      }

      if (len < 28) {
        parts.push('另外，表述偏短。审题答案建议写到 30 字以上，把"是什么"和"为什么"都说清楚。');
      }
    } else if (accuracy === '部分准确') {
      if (reqCount >= 1) {
        parts.push(
          '你提到了' + wrap(hits, 1) + '，方向沾边，但只覆盖了一半——' +
          '材料的整体语意是「' + brief(exam.coreMeaning, 32) + '」，你的表述还没完整命中这个核心。'
        );
      } else {
        parts.push(
          '你的表述触及了' + wrap(bonusHits, 2) + '，算是擦到了材料的边，' +
          '但没有点出真正的核心动作。本题的整体语意是「' + brief(exam.coreMeaning, 32) + '」。'
        );
      }
      parts.push(
        '对照一下：核心词' + wrap(kw.required, 3) + '，你的表述里' +
        (reqCount ? '只命中了' + reqCount + '个' : '一个都没出现') + '。' +
        '建议重写一句，把材料最主张的那个动作直接写出来。'
      );
    } else {
      parts.push(
        '你的表述没有触及材料的核心动作。本题的整体语意是「' + brief(exam.coreMeaning, 34) + '」，' +
        '而你写的内容指向了另一个方向。'
      );
      parts.push(
        '这是本题最常见的失误之一。先别急着下笔，回到材料最后一段——' +
        '武汉中考近七年的立意核心句，有五道都出现在材料末尾。'
      );
    }

    /* ---------- 4. 偏题词警告 ---------- */
    if (offCount > 0) {
      parts.push(
        '⚠️ 特别注意：你的表述里出现了' + wrap(offs, 3) + '。' +
        '这些词指向的是材料并未强调的方向，是本题的高频偏题信号——' +
        '一旦顺着它们写下去，文章很容易变成"题意正确但与本题无关"。'
      );
    }

    /* ---------- 5. 映射到七类文 ---------- */
    let scoreLevel, scoreHint;
    const depth = bonusCount + (len >= 45 ? 1 : 0);

    if (accuracy === '准确') {
      if (depth >= 3 && len >= 24) {
        scoreLevel = '一类';
        scoreHint = '题意正确、表述有层次，具备一类文的基础。最终能否坐稳一类，取决于文中材料能否"支撑恰当"。';
      } else if (depth >= 1) {
        scoreLevel = '二类';
        scoreHint = '题意正确，但表述广度一般。若文中材料支撑到位，可稳在二类上档（45-42）。';
      } else {
        scoreLevel = '二类';
        scoreHint = '题意正确但表述单薄，典型二类文。补一层展开就能往上走。';
      }
    } else if (accuracy === '部分准确') {
      scoreLevel = '三类';
      scoreHint = '题意部分偏离。按武汉评分量表，题意错误但支撑恰当最高只能到三类（37-34）。先修题意，收益最大。';
    } else {
      scoreLevel = '四类';
      scoreHint = '题意偏离。即使文章本身写得不错，题意错误也只能落在三类及以下——这是最可惜的丢分方式。';
    }

    return {
      accuracy: accuracy,
      accuracyCode: code,
      analysis: parts.join(''),
      scoreLevel: scoreLevel,
      scoreHint: scoreHint,
      hits: hits,
      bonusHits: bonusHits,
      offs: offs,
      len: len
    };
  }

  /**
   * 依据关键词命中情况，推荐该生更该看哪套立意方案
   */
  function suggestScheme(evalResult) {
    if (evalResult.accuracy === '准确' && evalResult.bonusHits.length >= 2) return 2; // 冲刺
    if (evalResult.accuracy === '准确') return 1; // 进阶
    return 0; // 稳妥
  }

  global.RuleEngine = {
    evaluate: evaluate,
    suggestScheme: suggestScheme
  };
})(window);
