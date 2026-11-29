/**
 * Extractor —— 素材「关键词句 / 标签」本地识别引擎
 *
 * 纯本地、同步、0 延迟、离线可用；大模型只在配置 Key 时做增强。
 * 本地结果永远先出（与 RuleEngine 的分工一致，见 provider.js）。
 *
 *   关键词句：按标点切句 → 用「结论词 / 动作词 / 长度 / 位置」打分 → 取信息量最高的几条
 *   标签    ：用「标签 → 关键词」词典比对正文，命中多者优先
 */

(function (global) {
  'use strict';

  /* ⚠️ 必须与 js/materials.js 的 TAGS 保持一致（两处各自独立定义，改一处要同步另一处） */
  const TAGS = [
    '实践', '行动', '困境', '坚持', '毅力', '取舍', '选择',
    '理想', '责任', '独立', '尊重', '平等', '超越', '尝试'
  ];

  /* 标签 → 关键词词典。全部是「双字以上的具体词」，刻意不放"其实/不是/做"这类
     泛化词，避免一段素材把 14 个标签全点亮。改词库只动这里。 */
  const TAG_LEXICON = {
    实践: ['实践', '躬行', '亲身', '亲历', '亲口', '亲手', '实地', '田间', '田野',
      '实验室', '做出来', '知行', '实干', '落地', '考察', '走访', '试出来', '一线'],
    行动: ['行动', '付诸', '迈出', '动身', '起身', '去做', '执行', '践行', '真干',
      '出手', '走下去', '下一步', '落实', '动起来', '重建', '改变做法'],
    困境: ['困境', '逆境', '绝境', '低谷', '挫折', '失败', '受阻', '绝路', '困住',
      '难关', '瓶颈', '封锁', '跌倒', '失意', '无路', '忧患', '磨难', '打击',
      '软禁', '贬谪', '瘫痪', '失聪', '断粮', '被困', '最坏的条件'],
    坚持: ['坚持', '不放弃', '日复一日', '年复一年', '始终', '咬牙', '挺住', '持续',
      '反复', '一遍遍', '从未停', '守着', '几十年', '二十七年', '三十四年',
      '五十七年', '二十二年', '八十余年', '不离不弃', '不辍', '没有放弃'],
    毅力: ['毅力', '意志', '韧性', '恒心', '耐力', '扛住', '硬撑', '磨炼', '淬炼',
      '苦练', '十年如一日', '坚劲', '千磨万击', '厚积', '沉住气', '冷板凳',
      '定力', '不急于求成', '百回读'],
    /* 注意：不要放单用"放弃"——"没有放弃/不放弃"是坚持，不是取舍，会误标 */
    取舍: ['取舍', '放弃了', '主动放弃', '放弃城市', '放弃优渥', '割舍', '舍得',
      '放下', '权衡', '有所不为', '让出', '退一步', '舍弃', '得失',
      '不图回报', '无所求', '不计祸福', '不求回报', '撇下'],
    选择: ['选择', '抉择', '决定', '选了', '改道', '换道', '转向', '另一条路',
      '主动选', '路径', '方向', '路线', '不跟随', '另辟', '跳过', '换一种', '站出来'],
    理想: ['理想', '志向', '初心', '梦想', '追求', '心愿', '目标', '仰望', '星辰',
      '抱负', '信念', '愿景', '立志', '明志', '致远', '禾下乘凉', '揽月', '归志'],
    责任: ['责任', '担当', '分内', '使命', '义务', '扛起', '负责', '本职', '尽责',
      '托付', '守护', '本分', '认账', '谢罪', '过失', '担起', '一诺', '分内之责'],
    独立: ['独立', '自主', '不依赖', '自己拿主意', '独自', '自立', '靠自己',
      '独立思考', '不随', '主见', '不盲从', '质疑', '不迷信', '敢于订正',
      '不照搬', '自己的判断', '自身条件', '立足自身', '尽信书'],
    尊重: ['尊重', '敬意', '体面', '尊严', '体谅', '认可', '倾听', '不轻视',
      '恭敬', '敬重', '不多问', '无声的善意', '善术', '成全', '认错'],
    平等: ['平等', '一视同仁', '无差别', '不论出身', '公平', '不居高', '平视',
      '同等', '不高人一等', '嗟来之食', '受助者', '暗号', '平等待人'],
    超越: ['超越', '突破', '胜过', '刷新', '越过', '进阶', '蜕变', '更新',
      '打破', '纪录', '推翻', '继承中超越', '自我革新', '一步跨入', '颠覆',
      '改写', '突围', '订正', '从跟跑到', '跨过'],
    尝试: ['尝试', '试一试', '第一次', '试探', '试错', '大胆试', '摸着',
      '探索', '去试', '一株株', '试过', '敢试', '冒险', '走一遭', '试验', '实验']
  };

  /* 结论 / 观点词：出现说明这句在"讲道理"，是题眼的概率更高 */
  const IDEA_WORDS = ['说明', '表明', '证明', '体现', '意味', '正是', '其实', '并非', '而是',
    '不是', '因为', '所以', '因此', '可见', '关键', '真正', '本质', '意义', '价值',
    '学会', '懂得', '选择', '决定', '发现', '突破', '更新', '改变'];
  /* 动作 / 过程词 */
  const ACT_WORDS = ['开始', '尝试', '面对', '克服', '努力', '不断', '一次次', '终于', '后来',
    '于是', '坚持', '带着', '走上', '走出', '放下', '拿起'];

  /* 句首连接词，去掉后更像"关键词句" */
  const LEAD_NOISE = /^\s*(但是|然而|可是|不过|因此|所以|于是|后来|最后|其实|正是|而|但|却)\s*/;

  function countOcc(text, word) {
    if (!word) return 0;
    let n = 0;
    let i = 0;
    while ((i = text.indexOf(word, i)) >= 0) {
      n++;
      i += word.length;
    }
    return n;
  }

  function scorePhrase(s) {
    let sc = 0;
    const L = s.length;
    if (L >= 8 && L <= 20) sc += 1.5;
    else if (L > 20) sc += 0.8;
    else sc += 0.4;

    let i;
    for (i = 0; i < IDEA_WORDS.length; i++) {
      if (s.indexOf(IDEA_WORDS[i]) >= 0) sc += 1.4;
    }
    for (i = 0; i < ACT_WORDS.length; i++) {
      if (s.indexOf(ACT_WORDS[i]) >= 0) sc += 0.7;
    }
    if (/[，,]/.test(s)) sc -= 0.4; // 是切出来的分句，略降权
    return sc;
  }

  function tidyPhrase(s) {
    return String(s || '')
      .replace(LEAD_NOISE, '')
      .replace(/^[^，,。：:]{1,3}(说|讲|道)[：:]\s*/, '') // "她说：" → 去掉引语前缀
      .replace(/^[\s，,、。.;；:：]+/, '')
      .replace(/[\s，,、。.;；:：]+$/, '')
      .trim();
  }

  /**
   * 抽取关键词句
   * @param {string} text 素材原文
   * @param {number} max  最多返回几条（默认 4）
   */
  function extractKeyPhrases(text, max) {
    max = max || 4;
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (clean.length < 6) return [];

    const sentences = clean.split(/[。！？；!?;]+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length >= 6; });

    const cands = [];
    sentences.forEach(function (s, idx) {
      if (s.length <= 26) {
        cands.push({ t: s, score: scorePhrase(s) + 1.0, pos: idx });
      } else {
        // 长句：取信息量最高的分句
        const parts = s.split(/[，,、]+/)
          .map(function (p) { return p.trim(); })
          .filter(function (p) { return p.length >= 6 && p.length <= 26; });
        if (parts.length) {
          parts.sort(function (a, b) { return scorePhrase(b) - scorePhrase(a); });
          cands.push({ t: parts[0], score: scorePhrase(parts[0]), pos: idx });
        }
      }
    });

    cands.sort(function (a, b) { return b.score - a.score || a.pos - b.pos; });

    const out = [];
    cands.forEach(function (c) {
      if (out.length >= max) return;
      const t = tidyPhrase(c.t);
      if (!t || t.length < 4) return;
      if (out.some(function (o) { return o.indexOf(t) >= 0 || t.indexOf(o) >= 0; })) return;
      out.push(t);
    });

    // 兜底：句子太碎 / 太少时，取开头一段
    if (out.length < 2) {
      const head = tidyPhrase(clean.slice(0, 18));
      if (head && head.length >= 4 &&
          !out.some(function (o) { return o.indexOf(head) >= 0 || head.indexOf(o) >= 0; })) {
        out.push(head);
      }
    }
    return out.slice(0, max);
  }

  /**
   * 推荐标签
   * @param {string} text 素材原文
   * @param {number} max  最多返回几个（默认 4）
   */
  function suggestTags(text, max) {
    max = max || 4;
    const t = String(text || '');
    if (t.length < 4) return [];

    const scored = [];
    TAGS.forEach(function (tag) {
      const words = TAG_LEXICON[tag] || [];
      let hit = 0;
      let kinds = 0;
      words.forEach(function (w) {
        const n = countOcc(t, w);
        if (n > 0) { hit += n; kinds += 1; }
      });
      if (hit > 0) scored.push({ tag: tag, score: hit + kinds * 0.6 });
    });

    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, max).map(function (x) { return x.tag; });
  }

  /** 一次性本地识别 */
  function local(text) {
    return {
      keyPhrases: extractKeyPhrases(text, 4),
      tags: suggestTags(text, 4)
    };
  }

  global.Extractor = {
    TAGS: TAGS,
    local: local,
    extractKeyPhrases: extractKeyPhrases,
    suggestTags: suggestTags
  };
})(window);
