/**
 * DialogueEngine —— 苏格拉底对话引擎
 *
 * 【职责】
 * 管理一轮对话的状态机：出题 → 判定 → 追问 → 防挫败 → 揭晓。
 *
 * 【设计原则】
 * 1. 纯本地、纯同步 —— 0ms 出结果，离线可用，零成本。LLM 只做"润色增强"，
 *    由调用方（brain.js）按需叠加，不是引擎的一部分。这样断网时体验完整。
 * 2. AI 全程不给最终答案 —— onMiss 只换个角度重问，绝不含答案。
 * 3. 绝不卡死学生 —— 答错 2 次自动给提示，3 次直接给阶段性答案并推进。
 *
 * 【状态机】
 *   stepIndex 指向当前步；attempts 记录当前步的尝试次数。
 *   命中 → 记 trace(hit) → 推进
 *   未命中 ×1 → 重问
 *   未命中 ×2 → 重问 + 自动提示
 *   未命中 ×3 → 给阶段性答案 → 记 trace(gaveUp) → 推进
 *   全部走完 / 学生跳过 → 揭晓
 */

(function (global) {
  'use strict';

  /** 去空白，便于纯文本匹配 */
  function clean(t) {
    return (t || '').replace(/\s+/g, '');
  }

  /**
   * 宽容匹配：命中数达到 minHits 即算通过
   * 宁可放宽也不要误判——把学生说对的判成错，是最伤人的
   */
  function matchStep(text, step) {
    const t = clean(text);
    const expected = step.expected || [];
    const hits = expected.filter(function (w) { return t.indexOf(w) >= 0; });
    const minHits = step.minHits || 1;
    return { hits: hits, hit: hits.length >= minHits };
  }

  /** 新建一轮对话 */
  function createSession(exam, script) {
    return {
      examId: exam.id,
      exam: exam,
      script: script,
      stepIndex: 0,
      attempts: 0,
      usedHint: false,
      trace: [],
      finished: false,
      skipped: false
    };
  }

  /** 当前步 */
  function currentStep(session) {
    if (!session.script || !session.script.steps) return null;
    return session.script.steps[session.stepIndex] || null;
  }

  /** 开场 */
  function getIntro(session) {
    if (!session.script) return '';
    return session.script.intro || '';
  }

  /** 当前该问的问题（用于重新进入或提示后复述） */
  function currentQuestion(session) {
    const s = currentStep(session);
    return s ? s.question : null;
  }

  /**
   * 提交回答
   * @returns {Object} { type, messages, finished }
   *   type: 'empty' | 'hit' | 'miss' | 'giveUp' | 'complete'
   *   messages: 需要依次显示的文本数组（可能是"回应 + 下一问"两条）
   */
  function submitAnswer(session, text) {
    const step = currentStep(session);
    if (!step) {
      return finishInternal(session);
    }

    if (clean(text).length < 2) {
      return {
        type: 'empty',
        messages: ['别急，先把你的想法写出来——哪怕只写几个字，也比空着强。'],
        finished: false
      };
    }

    session.attempts++;
    const r = matchStep(text, step);

    /* ---------- 命中 ---------- */
    if (r.hit) {
      session.trace.push({
        step: step.id,
        question: step.question,
        answer: text,
        hit: true,
        usedHint: session.usedHint,
        gaveUp: false,
        hits: r.hits
      });
      return advance(session, { type: 'hit', messages: [step.onHit] });
    }

    /* ---------- 未命中 ---------- */
    if (session.attempts === 1) {
      // 第一次：换个角度重问，不含答案
      return {
        type: 'miss',
        messages: [step.onMiss],
        finished: false
      };
    }

    if (session.attempts === 2) {
      // 第二次：自动给提示
      session.usedHint = true;
      return {
        type: 'miss',
        messages: [step.onMiss, step.hint],
        finished: false
      };
    }

    // 第三次及以上：给阶段性答案，绝不卡死
    session.trace.push({
      step: step.id,
      question: step.question,
      answer: text,
      hit: false,
      usedHint: true,
      gaveUp: true,
      hits: r.hits
    });
    return advance(session, { type: 'giveUp', messages: [step.giveUp] });
  }

  /** 主动求提示 */
  function requestHint(session) {
    const step = currentStep(session);
    if (!step) return { messages: [] };
    session.usedHint = true;
    return {
      messages: [step.hint],
      question: step.question
    };
  }

  /**
   * 推进到下一步
   * @param {Object} res 已包含 type 与本步的回应 messages
   */
  function advance(session, res) {
    session.stepIndex++;
    session.attempts = 0;
    session.usedHint = false;

    const next = currentStep(session);
    if (!next) {
      session.finished = true;
      res.finished = true;
      res.messages = res.messages.concat(revealMessages(session));
      return res;
    }

    res.messages.push(next.question);
    res.finished = false;
    return res;
  }

  /** 跳过 —— 直接进入揭晓 */
  function skip(session) {
    session.finished = true;
    session.skipped = true;
    return finishInternal(session, true);
  }

  function finishInternal(session, isSkip) {
    session.finished = true;
    if (isSkip) session.skipped = true;
    return {
      type: 'complete',
      messages: revealMessages(session),
      finished: true
    };
  }

  /* ============================================================
     揭晓
     ============================================================ */

  /** 计算学生走到的立意层级（1-3） */
  function calcLevel(session) {
    const trace = session.trace;
    if (!trace.length) return 1;
    const cleanHits = trace.filter(function (t) {
      return t.hit && !t.usedHint && !t.gaveUp;
    }).length;
    const rate = cleanHits / Math.max(trace.length, 1);
    if (rate >= 0.8) return 3;
    if (rate >= 0.5) return 2;
    return 1;
  }

  /** 揭晓时依次展示的消息 */
  function revealMessages(session) {
    const exam = session.exam;
    const level = calcLevel(session);
    const notes = (session.script && session.script.levelNote) || {};
    const note = notes[level] || '';

    const msgs = [];

    if (session.skipped) {
      msgs.push('好，我们直接看答案。不过说实话——自己走一遍和直接看答案，学到的东西差很多。下次试试走完？');
    } else {
      msgs.push('这一轮走完了。我们回头看看你走到了哪里。');
    }

    msgs.push('【这道题的整体语意】\n' + exam.coreMeaning);
    if (note) msgs.push('【你走到了第 ' + level + ' 层】\n' + note);

    return msgs;
  }

  /**
   * 揭晓的完整数据（供 UI 渲染三套方案与层级）
   */
  function getReveal(session) {
    return {
      level: calcLevel(session),
      levelNote: ((session.script || {}).levelNote || {})[calcLevel(session)] || '',
      coreMeaning: session.exam.coreMeaning,
      schemes: session.exam.schemes || [],
      thinkingLevels: session.exam.thinkingLevels || {},
      commonMistakes: session.exam.commonMistakes || [],
      trace: session.trace,
      skipped: session.skipped
    };
  }

  /** 进度（当前第几步 / 共几步） */
  function getProgress(session) {
    const total = (session.script && session.script.steps || []).length;
    return { current: Math.min(session.stepIndex + 1, total), total: total };
  }

  global.DialogueEngine = {
    createSession: createSession,
    getIntro: getIntro,
    currentQuestion: currentQuestion,
    submitAnswer: submitAnswer,
    requestHint: requestHint,
    skip: skip,
    getReveal: getReveal,
    getProgress: getProgress,
    calcLevel: calcLevel,
    matchStep: matchStep
  };
})(window);
