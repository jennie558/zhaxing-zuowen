/**
 * AIProvider —— 可插拔的 AI 调用层
 *
 * 设计思路（对应与用户确认的混合方案）：
 *
 *   学生提交
 *      ↓
 *   ① RuleEngine / Extractor 同步执行 → 0ms 出结果，永久可用、离线可用（兜底）
 *      ↓ 若已配置 API Key，并行发起
 *   ② DeepSeek 异步调用 → 更细腻的语义级判断
 *      ↓
 *   合并：① 的结果立即呈现，② 的结果到达后平滑补充
 *   无 Key / 无网络 / 超时 → 静默停在 ①，用户完全无感
 *
 * 现有两种能力，共用同一个远程调用入口 callRemote：
 *   evaluate —— 审题评价（RuleEngine 兜底）
 *   extract  —— 素材关键词句 + 标签识别（Extractor 兜底）
 *
 * 以后要换豆包、通义，只需改 callRemote 一个函数。
 */

(function (global) {
  'use strict';

  const KEY_STORE = 'zxx_deepseek_key';
  const API_URL = 'https://api.deepseek.com/chat/completions';
  const MODEL = 'deepseek-chat';
  const TIMEOUT = 45000;

  /* ---------- Key 管理 ---------- */

  function getKey() {
    try {
      return localStorage.getItem(KEY_STORE) || '';
    } catch (e) {
      return '';
    }
  }

  function setKey(k) {
    try {
      if (k) localStorage.setItem(KEY_STORE, k);
      else localStorage.removeItem(KEY_STORE);
      return true;
    } catch (e) {
      return false;
    }
  }

  function isConfigured() {
    return !!getKey();
  }

  /* ---------- Prompt：审题评价 ---------- */

  function buildPrompt(userText, exam) {
    const sys = [
      '你是武汉市中考语文作文的审题专家，精通武汉中考"材料作文 + 整体语意立意"的评分体系。',
      '',
      '评分体系（武汉独有，务必遵守）：',
      '- 一类文：题意正确，材料支撑恰当',
      '- 二类文：题意正确，材料支撑有缺陷',
      '- 三类文：题意错误但与材料相关，材料支撑恰当',
      '- 七类文：题意错误且与材料无关',
      '- 判断题意是否正确，不以是否有字面表述为依据，而以内容是否表现出对题意的正确理解为依据。',
      '',
      '你的任务：对照材料，评价学生的题意表述，并给出针对性的偏差分析。',
      '要求：',
      '1. analysis 要具体，必须指出学生表述里"哪句话/哪个词"偏了，以及应该往哪个方向修正；不要写空泛的套话。',
      '2. 严格按 JSON 输出，不要有任何多余文字。'
    ].join('\n');

    const user = [
      '【作文材料】',
      exam.material,
      '',
      '【写作要求】',
      exam.requirement,
      '',
      '【材料的整体语意（参考答案，但不要直接透露给学生）】',
      exam.coreMeaning,
      '',
      '【本题常见偏题方向】',
      (exam.commonErrors || []).join('\n'),
      '',
      '【学生的题意表述】',
      userText,
      '',
      '请输出 JSON：',
      '{',
      '  "accuracy": "准确" 或 "部分准确" 或 "不准确",',
      '  "analysis": "150字以内的具体偏差分析，指出问题所在与修正方向",',
      '  "scoreLevel": "一/二/三/四/五/六/七 类",',
      '  "insight": "一句额外的提分建议，50字以内"',
      '}'
    ].join('\n');

    return { sys: sys, user: user };
  }

  /* ---------- Prompt：素材识别 ---------- */

  /* 标签表以 extractor.js 为唯一数据源，改标签只改那一个文件 */
  function tagNames() {
    if (global.Extractor && global.Extractor.TAGS && global.Extractor.TAGS.length) {
      return global.Extractor.TAGS;
    }
    return ['实践', '行动', '困境', '坚持', '毅力', '取舍', '选择',
      '理想', '责任', '独立', '尊重', '平等', '超越', '尝试'];
  }

  function buildExtractPrompt(text) {
    const names = tagNames();
    const sys = [
      '你是中考作文素材整理助手，擅长从一段素材原文里提炼「关键词句」与「主题标签」。',
      '',
      '要求：',
      '1. keyPhrases：3~5 条，每条不超过 14 个字，是能代表素材题眼、关键动作或结论的短语/短句；' +
        '不要整段照抄，不要加书名号或引号。',
      '2. tags：只能从这 ' + names.length + ' 类里选 1~3 个 —— ' + names.join('、') + '。' +
        '按素材能支撑的立意角度选，不要按题材领域选。',
      '3. 严格按 JSON 输出，不要有任何多余文字。'
    ].join('\n');

    const user = [
      '【素材原文】',
      text,
      '',
      '请输出 JSON：',
      '{',
      '  "keyPhrases": ["……", "……"],',
      '  "tags": ["' + names.slice(0, 2).join('", "') + '"]',
      '}'
    ].join('\n');

    return { sys: sys, user: user };
  }

  /* ---------- 远程调用（所有能力共用这一处） ---------- */

  function callRemote(sys, user, temperature, keyOverride) {
    return new Promise(function (resolve, reject) {
      const key = keyOverride != null ? keyOverride : getKey();
      if (!key) return reject(new Error('NO_KEY'));

      let done = false;

      const timer = setTimeout(function () {
        if (!done) {
          done = true;
          reject(new Error('TIMEOUT'));
        }
      }, TIMEOUT);

      fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + key
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: user }
          ],
          temperature: temperature == null ? 0.6 : temperature,
          response_format: { type: 'json_object' },
          stream: false
        })
      })
        .then(function (res) {
          if (!res.ok) {
            // 401 是 Key 无效/过期，单独归一类，便于 UI 给"去设置"而不是无用的重试
            if (res.status === 401) throw new Error('INVALID_KEY');
            return res.text().then(function (t) {
              throw new Error('HTTP_' + res.status + ':' + t.slice(0, 160));
            });
          }
          return res.json();
        })
        .then(function (data) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          let content = data && data.choices && data.choices[0] && data.choices[0].message
            ? data.choices[0].message.content
            : null;
          if (!content) throw new Error('EMPTY');
          // 有些情况下模型会包一层代码块
          content = content.replace(/```json/gi, '').replace(/```/g, '').trim();
          resolve(JSON.parse(content));
        })
        .catch(function (err) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  function requestRemote(userText, exam) {
    const p = buildPrompt(userText, exam);
    return callRemote(p.sys, p.user, 0.6);
  }

  function requestExtract(text) {
    const p = buildExtractPrompt(text);
    return callRemote(p.sys, p.user, 0.3);
  }

  /* ---------- 对外主入口 ---------- */

  /**
   * 审题评价
   * @param {string} userText 学生表述
   * @param {Object} exam 真题
   * @param {Function} onLocal  同步拿到本地规则引擎结果（必定触发）
   * @param {Function} onEnhanced 拿到大模型增强结果（仅在配置且成功时触发）
   * @param {Function} onFail   大模型失败时触发（可用来提示，通常静默）
   */
  function evaluate(userText, exam, onLocal, onEnhanced, onFail) {
    // ① 本地规则引擎：同步、必得
    const local = global.RuleEngine.evaluate(userText, exam);
    if (typeof onLocal === 'function') onLocal(local);

    // ② 大模型增强：异步、可选
    if (!isConfigured()) {
      if (typeof onFail === 'function') onFail({ reason: 'NO_KEY', silent: true });
      return Promise.resolve({ local: local, enhanced: null });
    }

    return requestRemote(userText, exam)
      .then(function (enhanced) {
        if (typeof onEnhanced === 'function') onEnhanced(enhanced, local);
        return { local: local, enhanced: enhanced };
      })
      .catch(function (err) {
        if (typeof onFail === 'function') {
          onFail({ reason: err.message || 'ERROR', silent: true });
        }
        return { local: local, enhanced: null, error: err };
      });
  }

  /**
   * 素材识别：关键词句 + 标签
   * @param {string} text 素材原文
   * @param {Function} onLocal    本地识别结果（必定触发）
   * @param {Function} onEnhanced 大模型增强结果（仅在配置且成功时触发）
   * @param {Function} onFail     大模型失败时触发（通常静默）
   */
  function extract(text, onLocal, onEnhanced, onFail) {
    // ① 本地识别：同步、必得
    const local = global.Extractor
      ? global.Extractor.local(text)
      : { keyPhrases: [], tags: [] };
    if (typeof onLocal === 'function') onLocal(local);

    // ② 大模型增强：异步、可选
    if (!isConfigured()) {
      if (typeof onFail === 'function') onFail({ reason: 'NO_KEY', silent: true });
      return Promise.resolve({ local: local, enhanced: null });
    }

    return requestExtract(text)
      .then(function (enhanced) {
        if (typeof onEnhanced === 'function') onEnhanced(enhanced, local);
        return { local: local, enhanced: enhanced };
      })
      .catch(function (err) {
        if (typeof onFail === 'function') {
          onFail({ reason: err.message || 'ERROR', silent: true });
        }
        return { local: local, enhanced: null, error: err };
      });
  }

  /**
   * 议论文动态追问（对话苏格 v2 专用）
   * 与 evaluate/extract 不同：这里没有本地兜底——调用方（argue.js）负责
   * 在调用前检查 isConfigured()，无 Key 直接提示配置，不做静默降级。
   * @param {string} sys  system prompt（锁定成文链 + 武汉议论文口径）
   * @param {string} user 话题 + 逐轮问答历史
   * @returns {Promise<Object>} 模型返回的 JSON（追问 / 收口结构）
   */
  function argueTurn(sys, user) {
    return callRemote(sys, user, 0.7);
  }

  /**
   * 验证一个 Key 是否真的可用（保存前用）。
   * 发一个极小的请求，成功=true；401=Key无效；其他=网络/超时错误。
   * @param {string} key 待验证的 Key（可能是刚输入、还没保存的）
   */
  function verifyKey(key) {
    if (!key) return Promise.resolve({ ok: false, reason: 'NO_KEY' });
    return callRemote('你是助手。', '只回复 {"ok":true}', 0.1, key)
      .then(function () { return { ok: true }; })
      .catch(function (err) {
        const reason = (err && err.message) || 'ERROR';
        return { ok: false, reason: reason };
      });
  }

  global.AIProvider = {
    getKey: getKey,
    setKey: setKey,
    isConfigured: isConfigured,
    evaluate: evaluate,
    extract: extract,
    argueTurn: argueTurn,
    verifyKey: verifyKey,
    MODEL: MODEL
  };
})(window);
