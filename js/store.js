/**
 * Store —— 本地数据层
 *
 * 设计要点：
 * 1. 三层数据分离：
 *    - 公共内容（真题/对话脚本/评分标准）：与账号无关，全站共享，种子驱动；
 *    - 账号数据（users/session）：由 Auth 层管理，本机全局；
 *    - 用户私有数据（我的素材/训练记录/我的作文/收藏/设置）：按账号 id 分区。
 * 2. 分区方式：key 拼上当前账号 id（`zxx_<uid>_materials`）。
 *    未登录时落到 `zxx_guest_*`，正常流程界面被登录页挡住，不会写入。
 * 3. 种子数据带版本号，以后往 data/ 里加新内容，重开页面即可合入，
 *    不会冲掉用户已有数据。
 * 4. 所有写入即时落盘 localStorage，读操作走内存缓存，避免频繁解析。
 * 5. 统计（摘星数、连续天数、本周次数）由训练记录实时派生，不单独维护。
 */

(function (global) {
  'use strict';

  const PREFIX = 'zxx_';
  const SEED_VERSION = 1;

  /* 标签体系版本。2026-11-14 从「题材 8 类」换成「立意 14 类」，
     老账号的私有素材表里存的是旧标签，必须迁移一次，否则刷新后仍是旧词。 */
  const TAG_SCHEMA_VERSION = 2;

  /* 个人导入作文只对这一个昵称的账号注入（2026-11-14 用户明确要求"只进我当前账号"）。
     按昵称而非 uid 判断：uid 是本机随机生成的，换浏览器用同名账号也能拿到同一批作文。 */
  const MY_ESSAYS_OWNER = 'Celine';

  /* 评分标准版本。SCORING_STANDARD 是公共内容且用户不可编辑，
     但旧版会整份缓存进 localStorage；加字段后必须升版本覆盖，否则情报站读不到新增板块。 */
  const SCORING_VERSION = 2;

  /* 公共数据 key（与账号无关） */
  const COMMON = {
    seedVersion: PREFIX + 'seed_version',
    scoringVersion: PREFIX + 'scoring_version',
    exams: PREFIX + 'exams',
    scoring: PREFIX + 'scoring',
    legacyMigrated: PREFIX + 'legacy_migrated'
  };

  /**
   * 用户私有数据名。每个会被拼成 `zxx_<uid>_<name>`。
   * 老版本（无账号）用的 key 恰好是 `zxx_<name>`，迁移时按此对应。
   */
  const USER_DATA = ['materials', 'training_records', 'user_essays', 'collections', 'settings'];

  /* 旧版本只有一个「素材」全局表，这里用于迁移映射 */
  const LEGACY_ALIAS = { materials: 'materials' };

  /* ---------- 账号相关 ---------- */

  /** 当前账号 id；未登录返回 null */
  function uid() {
    return (global.Auth && typeof global.Auth.uid === 'function') ? global.Auth.uid() : null;
  }

  /** 用户私有数据的存储 key */
  function uk(name) {
    return PREFIX + (uid() || 'guest') + '_' + name;
  }

  /* ---------- 底层读写 ---------- */

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[Store] 读取失败，回退默认值：', key, e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('[Store] 写入失败（可能超出配额）：', key, e);
      return false;
    }
  }

  /* ---------- 日期工具 ---------- */

  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function daysBetween(a, b) {
    const d1 = new Date(a + 'T00:00:00');
    const d2 = new Date(b + 'T00:00:00');
    return Math.round((d2 - d1) / 86400000);
  }

  /** 本周一 ~ 今天 */
  function thisWeekDates() {
    const d = new Date();
    const dow = d.getDay() === 0 ? 7 : d.getDay(); // 周一=1
    const monday = new Date(d);
    monday.setDate(d.getDate() - (dow - 1));
    const out = [];
    for (let i = 0; i < dow; i++) {
      const cur = new Date(monday);
      cur.setDate(monday.getDate() + i);
      out.push(cur.getFullYear() + '-' + pad(cur.getMonth() + 1) + '-' + pad(cur.getDate()));
    }
    return out;
  }

  /* ---------- 初始化 ---------- */

  /**
   * 公共内容初始化：任何状态下都要跑（未登录也要能读真题、评分标准）。
   * 用户私有数据只在已登录时初始化，见 initUserData()。
   */
  function init() {
    const ver = read(COMMON.seedVersion, 0);

    // 真题不做持久化，运行时由 getExams() 从种子合并（详见该函数注释）。
    // 这里清掉历史版本遗留的真题缓存，避免旧结构混淆。
    try { localStorage.removeItem(COMMON.exams); } catch (e) { /* 忽略 */ }

    // 评分标准：公共内容、用户不可编辑，但会整份缓存。
    // 升版本时用新种子覆盖，保证新增板块（阅卷三步 / 支撑判据 / 失分陷阱 / 表达工具箱）能显示。
    if (read(COMMON.scoringVersion, 0) < SCORING_VERSION || !read(COMMON.scoring, null)) {
      write(COMMON.scoring, global.SCORING_STANDARD || {});
      write(COMMON.scoringVersion, SCORING_VERSION);
    }

    if (ver !== SEED_VERSION) write(COMMON.seedVersion, SEED_VERSION);

    // 用户私有数据：仅登录后初始化
    if (!uid()) return;
    initUserData();
  }

  /** 登录后调用：初始化当前账号的数据表 */
  function initUserData() {
    migrateLegacy();

    // 素材：种子按 id 合并（AI 补充的、我新增的都不会被种子覆盖）
    const matKey = uk('materials');
    const seedMats = global.SEED_MATERIALS || [];
    const storedMats = read(matKey, []);
    const matMap = {};
    storedMats.forEach(function (m) { matMap[m.id] = m; });
    seedMats.forEach(function (m) {
      if (!matMap[m.id]) matMap[m.id] = m;
    });
    // 归一化 kind：老版本存下来的素材没有该字段，一律视为「事例」，
    // 否则素材页分板块时会漏掉它们。
    Object.keys(matMap).forEach(function (k) {
      if (!matMap[k].kind) matMap[k].kind = 'case';
    });
    write(matKey, Object.keys(matMap).map(function (k) { return matMap[k]; }));

    /* 标签体系迁移：按账号各跑一次（版本号按账号分区，不能放全局） */
    migrateTags(matKey, seedMats);

    // 其余用户数据：首次给默认值
    if (read(uk('training_records'), null) === null) write(uk('training_records'), []);
    if (read(uk('user_essays'), null) === null) write(uk('user_essays'), []);
    if (read(uk('collections'), null) === null) {
      write(uk('collections'), { meanings: [], materials: [], exams: [] });
    }
    if (read(uk('settings'), null) === null) {
      write(uk('settings'), { dailyGoal: 3, timeLimit: 300, aiProvider: 'local' });
    }

    /* 个人导入作文：仅指定账号、每个账号只注入一次 */
    seedMyEssays();
  }

  /**
   * 把 data/myEssays.js 的个人作文注入当前账号的「我的作文」。
   *
   * - 只对 MY_ESSAYS_OWNER 这个昵称生效，其他账号完全看不到（用户明确要求私有）；
   * - 标记按账号分区，每个账号只注入一次；之后用户自己删改作文不会被重新覆盖；
   * - 注入的作文不预置批改结果，列表显示「待批改」，详情页可点「重新评估」生成报告；
   * - 不关联真题（examId: null）——这些是训练作文，没有可核实的真题年份，不臆造关联。
   */
  function seedMyEssays() {
    const seeds = global.MY_ESSAYS || [];
    if (!seeds.length) return;

    const me = (global.Auth && typeof global.Auth.current === 'function')
      ? global.Auth.current() : null;
    if (!me || me.name !== MY_ESSAYS_OWNER) return;

    // 回填 prompt：已注入的 ue_import_* 作文若缺题目，用最新种子补上（幂等，不覆盖用户已填）
    backfillMyEssaysPrompt(seeds);

    const flagKey = uk('my_essays_seeded');
    if (read(flagKey, false)) return;

    const list = read(uk('user_essays'), []);
    const existing = {};
    list.forEach(function (e) { existing[e.id] = true; });

    const base = Date.now();
    const added = seeds.map(function (s, i) {
      return {
        id: 'ue_import_' + (i + 1),
        title: s.title,
        text: s.text,
        examId: null,
        prompt: s.prompt || null,
        createdAt: today(),
        versions: [{ text: s.text, at: base + i }]
      };
    }).filter(function (e) { return !existing[e.id]; });

    if (added.length) write(uk('user_essays'), added.concat(list));
    write(flagKey, true);
  }

  /**
   * 回填个人导入作文的 prompt 字段。
   * 场景：用户早期已注入作文（seed 标记已置位），但当时 data/myEssays.js 还没有 prompt。
   * 直接用种子按序号（ue_import_N ↔ MY_ESSAYS[N-1]）对位补题目，不覆盖用户已有的题目。
   */
  function backfillMyEssaysPrompt(seeds) {
    const list = read(uk('user_essays'), []);
    if (!list.length) return;
    let changed = false;
    list.forEach(function (e) {
      if (typeof e.id === 'string' && e.id.indexOf('ue_import_') === 0) {
        const idx = parseInt(e.id.replace('ue_import_', ''), 10) - 1;
        const seed = seeds[idx];
        if (seed && seed.prompt && !e.prompt) { e.prompt = seed.prompt; changed = true; }
      }
    });
    if (changed) write(uk('user_essays'), list);
  }

  /**
   * 标签体系迁移：题材 8 类 → 立意 14 类（2026-11-14）。
   * - 种子素材（s001… / q001…）：直接采用新版种子的 tags，保证 60 条与新体系一致；
   * - 用户自建素材：旧标签已不在筛选体系内，用本地词库按正文重打 1~3 个；
   *   识别引擎不可用时清空，避免卡片上挂着一个筛不到的旧徽章。
   * 只动 tags 字段，素材正文 / 关键词句 / 归类 / 收藏全部保留。
   */
  function migrateTags(matKey, seedMats) {
    const verKey = uk('tag_version');
    if (read(verKey, 1) >= TAG_SCHEMA_VERSION) return;

    const seedById = {};
    (seedMats || []).forEach(function (m) { seedById[m.id] = m; });
    const engine = global.Extractor;
    const valid = (engine && engine.TAGS) ? engine.TAGS : [];

    const list = read(matKey, []);
    list.forEach(function (m) {
      if (seedById[m.id]) {
        m.tags = (seedById[m.id].tags || []).slice();
        return;
      }
      const old = m.tags || [];
      const stale = old.some(function (t) {
        return valid.length ? valid.indexOf(t) < 0 : true;
      });
      if (!stale) return;   // 已经是新标签，保留用户自己的选择
      if (engine && typeof engine.suggestTags === 'function') {
        const text = [m.title, m.summary, m.content,
          (m.keyPhrases || []).join(' ')].join(' ');
        m.tags = engine.suggestTags(text, 3);
      } else {
        m.tags = [];
      }
    });

    write(matKey, list);
    write(verKey, TAG_SCHEMA_VERSION);
  }

  /**
   * 把老版本（无账号时代）遗留的本机数据迁移到账号下。
   * 只让本机**第一个账号**继承，避免多个账号重复继承同一份旧数据。
   * 用 zxx_legacy_migrated 标记，保证只执行一次。
   */
  function migrateLegacy() {
    if (read(COMMON.legacyMigrated, false)) return;

    const users = (global.Auth && typeof global.Auth.list === 'function') ? global.Auth.list() : [];
    const firstUserId = users.length ? users[0].id : null;
    if (!firstUserId || uid() !== firstUserId) return; // 不是第一个账号，不迁移

    let moved = 0;
    USER_DATA.forEach(function (name) {
      const oldKey = PREFIX + name;
      const newKey = uk(LEGACY_ALIAS[name] || name);
      let raw = null;
      try { raw = localStorage.getItem(oldKey); } catch (e) { return; }
      if (raw === null) return;
      try {
        if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, raw);
        localStorage.removeItem(oldKey);
        moved++;
      } catch (e) { /* 忽略单项失败 */ }
    });

    write(COMMON.legacyMigrated, true);
    if (moved) console.info('[Store] 已把本机旧数据迁移到当前账号：' + moved + ' 项');
  }

  /* ---------- 真题 ---------- */

  /**
   * 真题：运行时由种子合并，不做持久化。
   *
   * 为什么不存 localStorage：真题与对话脚本是纯内容，运营会频繁改动
   * （调优追问、上新题）。一旦持久化，旧版本会一直盖住新内容，
   * 改完 data/ 却看不到效果。用户数据才需要持久化，种子不需要。
   */
  function getExams() {
    const seed = global.SEED_EXAMS || [];
    const dlg = global.SEED_DIALOGUES || {};
    const out = seed.map(function (e) {
      const copy = {};
      Object.keys(e).forEach(function (k) { copy[k] = e[k]; });
      copy.dialogueScript = dlg[e.id] || null;
      return copy;
    });
    return out.sort(function (a, b) { return b.year - a.year; });
  }

  function getExam(id) {
    return getExams().filter(function (e) { return e.id === id; })[0] || null;
  }

  /* ---------- 素材 ---------- */

  function getMaterials() {
    return read(uk('materials'), []);
  }

  function getMaterial(id) {
    return getMaterials().filter(function (m) { return m.id === id; })[0] || null;
  }

  function addMaterial(mat) {
    const list = getMaterials();
    mat.id = mat.id || 'my_' + Date.now();
    mat.createdAt = mat.createdAt || today();
    mat.sourceType = mat.sourceType || 'my';
    mat.collected = !!mat.collected;
    list.unshift(mat);
    write(uk('materials'), list);
    return mat;
  }

  function updateMaterial(id, patch) {
    const list = getMaterials();
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        Object.keys(patch).forEach(function (k) { list[i][k] = patch[k]; });
        write(uk('materials'), list);
        return list[i];
      }
    }
    return null;
  }

  function deleteMaterial(id) {
    write(uk('materials'), getMaterials().filter(function (m) { return m.id !== id; }));
  }

  /* ---------- 训练记录 ---------- */

  function getTrainingRecords() {
    return read(uk('training_records'), []);
  }

  function addTrainingRecord(rec) {
    const list = getTrainingRecords();
    rec.id = 'tr_' + Date.now();
    rec.date = today();
    rec.timestamp = Date.now();
    list.unshift(rec);
    write(uk('training_records'), list);
    return rec;
  }

  /* ---------- 议论文对话存档（对话苏格 v2）----------
     与 training_records 分开：训练记录是统计口径，对话存档是完整问答回放。
     key = zxx_<uid>_dialogues，按账号分区。 */
  function getDialogues() {
    return read(uk('dialogues'), []);
  }

  function addDialogue(d) {
    const list = getDialogues();
    d.id = 'dlg_' + Date.now();
    d.date = today();
    d.timestamp = Date.now();
    list.unshift(d);
    write(uk('dialogues'), list);
    return d;
  }

  function removeDialogue(id) {
    write(uk('dialogues'), getDialogues().filter(function (d) { return d.id !== id; }));
  }

  /* ---------- 用户作文 ---------- */

  function getUserEssays() {
    return read(uk('user_essays'), []);
  }

  function addUserEssay(essay) {
    const list = getUserEssays();
    essay.id = 'ue_' + Date.now();
    essay.createdAt = today();
    essay.versions = essay.versions || [{ text: essay.text, at: Date.now() }];
    list.unshift(essay);
    write(uk('user_essays'), list);
    return essay;
  }

  function updateUserEssay(id, patch) {
    const list = getUserEssays();
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        Object.keys(patch).forEach(function (k) { list[i][k] = patch[k]; });
        write(uk('user_essays'), list);
        return list[i];
      }
    }
    return null;
  }

  /* ---------- 收藏 ---------- */

  function getCollections() {
    return read(uk('collections'), { meanings: [], materials: [], exams: [] });
  }

  /**
   * 收藏项统一结构：{ id, type, examId, title, sub, payload, at }
   */
  function isCollected(type, id) {
    const c = getCollections();
    const bucket = c[type] || [];
    return bucket.some(function (x) { return x.id === id; });
  }

  function toggleCollection(type, item) {
    const c = getCollections();
    c[type] = c[type] || [];
    const idx = c[type].findIndex(function (x) { return x.id === item.id; });
    let added;
    if (idx >= 0) {
      c[type].splice(idx, 1);
      added = false;
    } else {
      item.at = Date.now();
      c[type].unshift(item);
      added = true;
    }
    write(uk('collections'), c);
    return added;
  }

  /* ---------- 统计（由训练记录实时派生） ---------- */

  function getStats() {
    const records = getTrainingRecords();
    const totalStars = records.length;

    // 连续天数
    let consecutiveDays = 0;
    if (records.length) {
      const dates = {};
      records.forEach(function (r) { dates[r.date] = true; });
      const uniq = Object.keys(dates).sort().reverse();
      const t = today();
      // 今天或昨天有练，才算连续未断
      if (uniq[0] === t || daysBetween(uniq[0], t) === 1) {
        consecutiveDays = 1;
        for (let i = 1; i < uniq.length; i++) {
          if (daysBetween(uniq[i], uniq[i - 1]) === 1) consecutiveDays++;
          else break;
        }
      }
    }

    // 本周次数
    const weekSet = {};
    thisWeekDates().forEach(function (d) { weekSet[d] = true; });
    const weeklyCount = records.filter(function (r) { return weekSet[r.date]; }).length;

    // 最高类别（取最好的一次）
    let bestLevel = null;
    const order = ['一类', '二类', '三类', '四类', '五类', '六类', '七类'];
    records.forEach(function (r) {
      if (r.level) {
        const idx = order.indexOf(r.level);
        if (idx >= 0) {
          if (bestLevel === null || idx < order.indexOf(bestLevel)) bestLevel = r.level;
        }
      }
    });

    return { totalStars: totalStars, consecutiveDays: consecutiveDays, weeklyCount: weeklyCount, bestLevel: bestLevel };
  }

  /* ---------- 设置 ---------- */

  function getSettings() {
    return read(uk('settings'), { dailyGoal: 3, timeLimit: 300, aiProvider: 'local' });
  }

  function setSetting(key, val) {
    const s = getSettings();
    s[key] = val;
    write(uk('settings'), s);
  }

  /* ---------- 评分标准（公共） ---------- */

  function getScoring() {
    return read(COMMON.scoring, global.SCORING_STANDARD || {});
  }

  /* ---------- 调试：清空当前账号数据 ---------- */

  function resetAll() {
    USER_DATA.forEach(function (name) { localStorage.removeItem(uk(name)); });
    init();
  }

  /** 清空本机所有账号与数据（调试用） */
  function nukeAll() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(PREFIX) === 0) keys.push(k);
    }
    keys.forEach(function (k) { localStorage.removeItem(k); });
    init();
  }

  global.Store = {
    COMMON: COMMON,
    uk: uk,
    uid: uid,
    init: init,
    initUserData: initUserData,
    today: today,
    pad: pad,
    getExams: getExams,
    getExam: getExam,
    getMaterials: getMaterials,
    getMaterial: getMaterial,
    addMaterial: addMaterial,
    updateMaterial: updateMaterial,
    deleteMaterial: deleteMaterial,
    getTrainingRecords: getTrainingRecords,
    addTrainingRecord: addTrainingRecord,
    getDialogues: getDialogues,
    addDialogue: addDialogue,
    removeDialogue: removeDialogue,
    getUserEssays: getUserEssays,
    addUserEssay: addUserEssay,
    updateUserEssay: updateUserEssay,
    getCollections: getCollections,
    isCollected: isCollected,
    toggleCollection: toggleCollection,
    getStats: getStats,
    getSettings: getSettings,
    setSetting: setSetting,
    getScoring: getScoring,
    resetAll: resetAll,
    nukeAll: nukeAll
  };
})(window);
