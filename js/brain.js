/**
 * BrainPage —— 对话苏格（摘星训练营）
 *
 * 流程：夜空待命 → 点击主星（粒子炸裂 + 光柱）→ 对话面板浮现
 *      → 苏格拉底式追问（5 步）→ 揭晓核心语意 + 三套立意 + 标出走到第几层
 *
 * 【关键设计】
 * 1. 对话由 DialogueEngine 本地驱动，0ms、离线可用、零成本。
 *    有 Key 时可选叠加 LLM 润色（只提升自然度，不参与判定）。
 * 2. 防挫败：答错 2 次自动给提示，3 次直接给阶段性答案并推进，绝不卡死学生。
 *    任何时候都能点"跳过看解析"。
 * 3. 不限时（PRD V1.0.0 明确取消了 5 分钟倒计时）。
 * 4. 所有按钮都在 HTML 里静态存在，避免动态渲染导致的绑定失效。
 */

(function (global) {
  'use strict';

  const esc = UI.esc;
  const escNl = UI.escNl;

  let sf = null;
  let session = null;   // 当前对话会话
  let busy = false;     // 是否正在等待"AI 思考"
  let pending = [];     // 思考期间学生又发来的内容，排队等空闲后逐条处理

  /* ============================================================
     初始化
     ============================================================ */

  function init() {
    const canvas = document.getElementById('canvas-brain');
    if (canvas) {
      // ambient:false —— 星云底图 + 30 颗 DOM 星星已提供全部视觉，
      // canvas 只负责摘星瞬间的粒子炸裂与光柱
      sf = new Starfield(canvas, { ambient: false });
      sf.start();
    }

    // 生成可交互星星
    buildStars();

    // 窗口尺寸变化后重建（数量随面积变化，手机 ↔ 桌面切换时尤其必要）
    let rst = null;
    global.addEventListener('resize', function () {
      clearTimeout(rst);
      rst = setTimeout(buildStars, 260);
    });

    // 静态元素，可安全直接绑定
    document.getElementById('qp-close').addEventListener('click', closePanel);
    document.getElementById('brain-records').addEventListener('click', showRecords);
    document.getElementById('qp-send').addEventListener('click', handleSend);
    document.getElementById('qp-hint').addEventListener('click', handleHint);
    document.getElementById('qp-skip').addEventListener('click', handleSkip);

    const input = document.getElementById('qp-input');
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });
    input.addEventListener('input', autoGrow);

    // 材料折叠（qp-body 内动态渲染，走委托）
    document.getElementById('qp-body').addEventListener('click', function (e) {
      if (e.target.closest('#mat-toggle')) {
        const box = document.getElementById('mat-box');
        if (box) box.classList.toggle('open');
        const btn = document.getElementById('mat-toggle');
        if (btn) btn.textContent = box && box.classList.contains('open') ? '收起材料' : '查看材料';
        return;
      }
      if (e.target.closest('#qp-again')) {
        closePanel();
        setTimeout(openNewDialogue, 320);
      }
    });

    refresh();
  }

  function onEnter() {
    refresh();
    if (sf) sf.start();
  }

  function autoGrow() {
    const t = document.getElementById('qp-input');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 120) + 'px';
  }

  /* ============================================================
     统计
     ============================================================ */

  /**
   * 首页要求"不要有文字"，因此不再渲染任何统计条。
   * 统计数据仍完整保存在训练记录里，通过右上角 ☰ 查看。
   */
  function refresh() {
    /* 首页保持纯净 */
  }

  /* ============================================================
     摘星 → 进入对话
     ============================================================ */

  /* ---------- 捉星星系统 ---------- */

  const STAR_COUNT = 30;
  /* 浅色纸面上的星：以墨色与深金为主，少量赭红做强调
     （浅底上白/浅色星星会完全看不见，配色必须整体压深） */
  const STAR_COLORS = [
    '#C9920F', '#E0A81E', '#2B251C', '#A8781A',
    '#8A6E2F', '#7A5A18', '#C97A3A', '#2B251C',
    '#D93A2B'
  ];

  /** #RRGGBB → rgba(...)，用于按星星本色生成柔和光晕 */
  function hexA(hex, a) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /** 固定种子：保证每次刷新页面星星的初始位置完全一致 */
  var STAR_SEED = 42;

  /** 种子随机数生成器（mulberry32）—— 同一个 seed 永远产生相同序列 */
  function seededRandom(seed) {
    return function () {
      var t = (seed += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 逃逸参数 */
  var INFLUENCE_RADIUS = 130;   // 鼠标影响半径（px）
  var MAX_FLEE_FORCE = 4.2;    // 最大逃逸速度（px/frame）
  var MAX_DISPLACE = 80;       // 最大偏离原位的距离（px）
  var FRICTION = 0.88;         // 速度衰减（每帧保留的比例）
  var RETURN_RATE = 0.10;      // 回归原位的加速度

  /** 捕获（被吸住）参数 */
  var CAPTURE_RADIUS = 30;     // 追上的距离：鼠标进入此半径，星星被"吸住"
  var CAPTURE_SCALE = 2.4;     // 吸住时放大的倍数
  var CAPTURE_LERP = 0.45;     // 吸附到鼠标的平滑系数（越大越快贴上去）

  /** 运行时状态 */
  var stars = [];              // 星星对象数组
  var mouseX = -9999;          // 鼠标在 sky 内的坐标
  var mouseY = -9999;
  var starRaf = null;          // rAF 句柄

  /**
   * 星星数量按可视面积走：
   * 手机上 30 颗刚好，但铺满桌面全屏会非常空，所以按面积放大密度并设上限。
   */
  function starCount() {
    var box = document.getElementById('sky-stars');
    if (!box) return STAR_COUNT;
    var w = box.clientWidth || 390;
    var h = box.clientHeight || 800;
    return Math.max(STAR_COUNT, Math.min(80, Math.round((w * h) / 12000)));
  }

  /** 用固定种子生成星星，位置每次刷新都一样 */
  function buildStars() {
    var box = document.getElementById('sky-stars');
    if (!box) return;
    box.innerHTML = '';
    stars = [];

    // 停止上一轮动画
    if (starRaf) { cancelAnimationFrame(starRaf); starRaf = null; }

    var rng = seededRandom(STAR_SEED);
    var n = starCount();

    for (var i = 0; i < n; i++) {
      var s = document.createElement('div');
      s.className = 'star';

      var size = 5 + rng() * 12;                 // 5 - 17px
      var color = STAR_COLORS[Math.floor(rng() * STAR_COLORS.length)];

      // 用种子随机数确定位置 —— 每次刷新结果完全一致
      var leftPct = 5 + rng() * 90;
      var topPct = 7 + rng() * 76;

      s.style.width = size.toFixed(1) + 'px';
      s.style.height = size.toFixed(1) + 'px';
      s.style.left = leftPct.toFixed(2) + '%';
      s.style.top = topPct.toFixed(2) + '%';
      s.style.background = color;
      // 浅底不用外发光（会糊成一片），改为本色柔和光晕
      s.style.boxShadow = '0 0 ' + (size * 1.3).toFixed(1) + 'px ' + hexA(color, 0.34);
      s.style.animationDuration = (2 + rng() * 3).toFixed(2) + 's';
      s.style.animationDelay = (rng() * 2.5).toFixed(2) + 's';

      s.addEventListener('click', function () { pickStar(this); });
      box.appendChild(s);

      stars.push({
        el: s,
        homeLeft: leftPct,     // 初始位置（百分比，不变）
        homeTop: topPct,
        baseSize: size,
        ox: 0,                 // 当前 X 偏移量（px）
        oy: 0,                 // 当前 Y 偏移量（px）
        vx: 0,                 // X 方向速度
        vy: 0,                 // Y 方向速度
        captured: false,       // 是否已被鼠标吸住
        dead: false            // 被摘下后标记为 dead，rAF 不再接管其 transform
      });
    }

    startStarAnimation();
  }

  /* ---------- 鼠标追踪 + rAF 动画循环 ---------- */

  function startStarAnimation() {
    var sky = document.getElementById('sky');
    if (!sky) return;

    sky.addEventListener('mousemove', onMouseMove);
    sky.addEventListener('mouseleave', onMouseLeave);

    // 触屏支持
    sky.addEventListener('touchmove', onTouchMove, { passive: true });
    sky.addEventListener('touchend', onTouchEnd);
    sky.addEventListener('touchcancel', onTouchEnd);

    if (starRaf) cancelAnimationFrame(starRaf);
    starRaf = requestAnimationFrame(tickStars);
  }

  function onMouseMove(e) {
    var r = e.currentTarget.getBoundingClientRect();
    mouseX = e.clientX - r.left;
    mouseY = e.clientY - r.top;
  }

  function onMouseLeave() {
    mouseX = -9999;
    mouseY = -9999;
  }

  function onTouchMove(e) {
    if (e.touches.length > 0) {
      var r = e.currentTarget.getBoundingClientRect();
      mouseX = e.touches[0].clientX - r.left;
      mouseY = e.touches[0].clientY - r.top;
    }
  }

  function onTouchEnd() {
    mouseX = -9999;
    mouseY = -9999;
  }

  /**
   * 每帧更新所有星星，三态机：
   *  - 鼠标进入"捕获半径"        → 被吸住（吸附到鼠标中心、放大发光、等待点击）
   *  - 鼠标在"影响半径"内但更远  → 朝反方向逃跑 + 放大
   *  - 鼠标远离                  → 衰减速度 + 弹回原位 + 缩小复原
   */
  function tickStars() {
    starRaf = requestAnimationFrame(tickStars);

    var box = document.getElementById('sky-stars');
    if (!box || !stars.length) return;

    var boxW = box.clientWidth;
    var boxH = box.clientHeight;
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      if (st.dead) continue;                    // 已被摘下，rAF 不再接管

      // 星星"家"的像素坐标
      var homeX = (st.homeLeft / 100) * boxW;
      var homeY = (st.homeTop / 100) * boxH;

      // 当前实际位置 = 家 + 偏移
      var curX = homeX + st.ox;
      var curY = homeY + st.oy;

      // 到鼠标的距离与方向
      var dx = curX - mouseX;
      var dy = curY - mouseY;
      var dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= CAPTURE_RADIUS) {
        // ===== 被吸住：吸附到鼠标中心，放大发光，等待点击 =====
        st.captured = true;
        st.vx = 0;
        st.vy = 0;

        // 平滑吸附到鼠标位置（鼠标追上后星星被"钉"在指针下）
        var targetOx = mouseX - homeX;
        var targetOy = mouseY - homeY;
        st.ox += (targetOx - st.ox) * CAPTURE_LERP;
        st.oy += (targetOy - st.oy) * CAPTURE_LERP;

        // 呼吸发光，提示"可点击"
        var breathe = 1.6 + 0.3 * Math.sin(now * 6);
        st.el.classList.add('captured');
        st.el.style.transform =
          'translate(-50%,-50%) translate(' + st.ox.toFixed(1) + 'px,' + st.oy.toFixed(1) + 'px) scale(' + CAPTURE_SCALE + ')';
        st.el.style.filter = 'brightness(' + breathe.toFixed(2) + ')';
        st.el.style.zIndex = '30';

      } else if (dist < INFLUENCE_RADIUS) {
        // 之前若被吸住，先释放
        if (st.captured) { st.captured = false; st.el.classList.remove('captured'); }

        // ===== 鼠标靠近：逃跑！=====
        // 归一化力度：距离越近力越大（0~1）
        // 当 dist 极小时直接用最大力，避免除零
        var force = (dist < 1) ? 1 : (1 - dist / INFLUENCE_RADIUS);

        // 逃跑方向（从鼠标指向星星的单位向量）
        // dist < 1 时给一个随机逃跑方向，避免 NaN
        var nx, ny;
        if (dist < 1) {
          var ang = Math.random() * Math.PI * 2;
          nx = Math.cos(ang);
          ny = Math.sin(ang);
        } else {
          nx = dx / dist;
          ny = dy / dist;
        }

        // 累加逃逸速度
        st.vx += nx * force * MAX_FLEE_FORCE;
        st.vy += ny * force * MAX_FLEE_FORCE;

        // 应用速度到偏移
        st.ox += st.vx;
        st.oy += st.vy;

        // 限制最大偏移（别跑出屏幕太远）
        var d = Math.sqrt(st.ox * st.ox + st.oy * st.oy);
        if (d > MAX_DISPLACE) {
          st.ox = (st.ox / d) * MAX_DISPLACE;
          st.oy = (st.oy / d) * MAX_DISPLACE;
          // 到达边界时也削减速度
          st.vx *= 0.5;
          st.vy *= 0.5;
        }

        // 距离越近放得越大、越亮
        var scale = 1 + force * 1.6;           // 1x → 2.6x
        var brightness = 1 + force * 0.9;       // 1 → 1.9

        st.el.style.transform =
          'translate(-50%,-50%) translate(' + st.ox.toFixed(1) + 'px,' + st.oy.toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
        st.el.style.filter = 'brightness(' + brightness.toFixed(2) + ')';
        st.el.style.zIndex = Math.round(force * 10 + 5);

      } else {
        // 之前若被吸住，先释放
        if (st.captured) { st.captured = false; st.el.classList.remove('captured'); }

        // ===== 鼠标远离：回归原位 =====
        // 速度衰减（摩擦力感）
        st.vx *= FRICTION;
        st.vy *= FRICTION;

        // 弹簧拉回原位
        st.ox += (0 - st.ox) * RETURN_RATE + st.vx;
        st.oy += (0 - st.oy) * RETURN_RATE + st.vy;

        // 基本归位后清除内联样式，让 CSS 闪烁动画继续
        if (Math.abs(st.ox) < 0.5 && Math.abs(st.oy) < 0.5 &&
            Math.abs(st.vx) < 0.1 && Math.abs(st.vy) < 0.1) {
          st.ox = 0;
          st.oy = 0;
          st.vx = 0;
          st.vy = 0;
          st.el.style.transform = '';
          st.el.style.filter = '';
          st.el.style.zIndex = '';
        } else {
          st.el.style.transform =
            'translate(-50%,-50%) translate(' + st.ox.toFixed(1) + 'px,' + st.oy.toFixed(1) + 'px)';
          st.el.style.filter = '';
          st.el.style.zIndex = '';
        }
      }
    }
  }

  /** 点击星星 → 摘星特效 → 进入苏格拉底对话 */
  function pickStar(el) {
    // 找到对应的星星对象，摘下并标记 dead，rAF 不再接管其 transform
    for (var i = 0; i < stars.length; i++) {
      if (stars[i].el === el) {
        stars[i].ox = 0;
        stars[i].oy = 0;
        stars[i].vx = 0;
        stars[i].vy = 0;
        stars[i].captured = false;
        stars[i].el.classList.remove('captured');
        stars[i].dead = true;
        break;
      }
    }

    if (sf) {
      var r = el.getBoundingClientRect();
      var shell = document.querySelector('.app-shell').getBoundingClientRect();
      sf.burst(r.left - shell.left + r.width / 2, r.top - shell.top + r.height / 2);
    }

    // 这颗星被"摘下"：炸开后淡出，稍后复原，可以反复摘
    el.style.transition = 'transform .5s ease-out, opacity .5s ease-out';
    el.style.transform = 'translate(-50%,-50%) scale(3.4)';
    el.style.opacity = '0';
    setTimeout(function () {
      el.style.transition = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.style.filter = '';
      el.style.zIndex = '';
    }, 1100);

    if (typeof navigator.vibrate === 'function') navigator.vibrate(12);

    setTimeout(openNewDialogue, 420);
  }

  /** 只抽有对话脚本的题，避免进入空对话 */
  function pickExam() {
    const exams = Store.getExams().filter(function (e) {
      return e.dialogueScript && e.dialogueScript.steps && e.dialogueScript.steps.length;
    });
    if (!exams.length) return null;
    const recs = Store.getTrainingRecords();
    const lastId = recs.length ? recs[0].examId : null;
    let pool = exams.filter(function (e) { return e.id !== lastId; });
    if (!pool.length) pool = exams;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function openNewDialogue() {
    const exam = pickExam();
    if (!exam) {
      UI.toast('暂无可用真题，请检查 data/dialogues.js');
      return;
    }
    openPanel(exam);
  }

  function openPanel(exam) {
    session = DialogueEngine.createSession(exam, exam.dialogueScript);
    busy = false;

    document.getElementById('qp-year').textContent = exam.year + '年 · 武汉中考';
    const body = document.getElementById('qp-body');

    body.innerHTML =
      renderMaterial(exam) +
      '<div class="chat" id="chat"></div>';

    // 底部输入区恢复
    document.getElementById('qp-foot').classList.remove('hidden');

    updateProgress();

    // 开场白 + 第一问
    const intro = DialogueEngine.getIntro(session);
    if (intro) appendMsg(intro, 'ai');
    const q = DialogueEngine.currentQuestion(session);
    if (q) appendMsg(q, 'ai');

    document.getElementById('qpanel').classList.add('show');
  }

  function closePanel() {
    document.getElementById('qpanel').classList.remove('show');
    session = null;
    busy = false;
    pending = [];
    refresh();
  }

  function updateProgress() {
    const el = document.getElementById('qp-progress');
    if (!el || !session) { if (el) el.textContent = ''; return; }
    const p = DialogueEngine.getProgress(session);
    el.textContent = session.finished ? '已完成' : ('第 ' + p.current + ' / ' + p.total + ' 步');
  }

  function renderMaterial(exam) {
    return (
      '<div class="mat-fold">' +
        '<button class="mat-fold-head" id="mat-toggle">收起材料</button>' +
        '<div class="mat-fold-body open" id="mat-box">' +
          '<div class="material-box">' + escNl(exam.material) + '</div>' +
          '<div class="material-req" style="margin-bottom:0">' + esc(exam.requirement) + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /* ============================================================
     消息渲染
     ============================================================ */

  function appendMsg(text, who) {
    const chat = document.getElementById('chat');
    if (!chat) return null;
    const div = document.createElement('div');
    div.className = 'msg ' + (who === 'me' ? 'me' : 'ai');
    div.innerHTML =
      (who === 'ai' ? '<div class="msg-avatar">✦</div>' : '') +
      '<div class="msg-bubble">' + escNl(text) + '</div>';
    chat.appendChild(div);
    scrollBottom();
    return div;
  }

  function appendThinking() {
    const chat = document.getElementById('chat');
    if (!chat) return null;
    const div = document.createElement('div');
    div.className = 'msg ai';
    div.innerHTML =
      '<div class="msg-avatar">✦</div>' +
      '<div class="msg-bubble thinking"><span></span><span></span><span></span></div>';
    chat.appendChild(div);
    scrollBottom();
    return div;
  }

  function scrollBottom() {
    const body = document.getElementById('qp-body');
    if (body) body.scrollTop = body.scrollHeight;
  }

  /**
   * 依次播放多条消息（AI 一次可能说两句：回应 + 下一问）
   * @param {Array}  msgs      消息文本数组
   * @param {Function} done    播放完毕回调
   * @param {Boolean} immediate 立即模式：一次播完，不做逐条停顿
   *        揭晓时用——那几句是结论性内容，让学生等 2.5 秒没必要
   */
  function playMessages(msgs, done, immediate) {
    if (immediate) {
      busy = true;
      const t = appendThinking();
      setTimeout(function () {
        if (t) t.remove();
        msgs.forEach(function (m) { appendMsg(m, 'ai'); });
        busy = false;
        if (done) done();
      }, 680);
      return;
    }

    let i = 0;
    function next() {
      if (i >= msgs.length) { if (done) done(); return; }
      busy = true;
      const t = appendThinking();
      setTimeout(function () {
        if (t) t.remove();
        appendMsg(msgs[i], 'ai');
        i++;
        busy = false;
        setTimeout(next, msgs[i] ? 320 : 0);
      }, 620);
    }
    next();
  }

  /** 处理思考期间排队的内容 —— 用队列，不能覆盖，否则连发会丢尝试 */
  function flushPending() {
    if (!pending.length || !session || session.finished) return;
    const text = pending.shift();
    const res = DialogueEngine.submitAnswer(session, text);
    updateProgress();
    playMessages(res.messages, function () {
      if (res.finished) onDialogueDone();
      else flushPending();
    }, res.finished);
  }

  /* ============================================================
     作答 / 提示 / 跳过
     ============================================================ */

  function handleSend() {
    if (!session || session.finished) return;

    const input = document.getElementById('qp-input');
    const text = input.value.trim();
    if (!text) {
      UI.toast('先写出你的想法');
      return;
    }

    // 先把学生的话显示出来，避免点了发送像没反应
    appendMsg(text, 'me');
    input.value = '';
    autoGrow();

    // AI 还在说话 —— 排队等它说完，绝不丢弃学生已经写好的内容
    if (busy) {
      pending.push(text);
      return;
    }

    const res = DialogueEngine.submitAnswer(session, text);
    updateProgress();

    if (res.type === 'empty') {
      playMessages(res.messages);
      return;
    }

    playMessages(res.messages, function () {
      if (res.finished) onDialogueDone();
      else flushPending();
    }, res.finished);
  }

  function handleHint() {
    if (!session || session.finished || busy) return;
    const r = DialogueEngine.requestHint(session);
    if (!r.messages || !r.messages.length) return;
    playMessages(r.messages);
  }

  function handleSkip() {
    if (!session || session.finished) return;
    pending = [];
    const res = DialogueEngine.skip(session);
    updateProgress();
    playMessages(res.messages, function () { onDialogueDone(); }, true);
  }

  /* ============================================================
     对话结束 → 揭晓
     ============================================================ */

  function onDialogueDone() {
    pending = [];
    const reveal = DialogueEngine.getReveal(session);

    // 隐藏输入区
    document.getElementById('qp-foot').classList.add('hidden');
    updateProgress();

    // 揭晓卡片
    const chat = document.getElementById('chat');
    if (chat) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderRevealCard(reveal);
      chat.appendChild(wrap);
      scrollBottom();
    }

    saveRecord(reveal);
    refresh();
  }

  function renderRevealCard(r) {
    const levelNames = { 1: '第一层', 2: '第二层', 3: '第三层' };
    const lvName = levelNames[r.level] || '第一层';

    const schemes = r.schemes.map(function (sc, i) {
      const cid = session.exam.id + '_scheme_' + i;
      const faved = Store.isCollected('meanings', cid);
      const mats = (sc.materials || []).map(function (m) {
        return '<div class="mat-item">' +
          '<div class="mat-item-title">' + esc(m.title) + '</div>' +
          '<div class="mat-item-usage">' + esc(m.usage) + '</div></div>';
      }).join('');

      return (
        '<div class="fold scheme s' + (i + 1) + (i === Math.min(r.level, 3) - 1 ? ' open' : '') + '">' +
          '<button class="fold-head" data-scheme-toggle>' +
            '<span class="fold-badge">' + ['🛡️', '🚀', '👑'][i] + '</span>' +
            '<span class="fold-name">' + esc(sc.name) + '</span>' +
            '<span class="fold-tag">' + esc(sc.tag) + '</span>' +
            '<span class="fold-arrow">▼</span>' +
          '</button>' +
          '<div class="fold-body"><div class="scheme-inner">' +
            '<div class="block"><div class="block-label">题意拆解</div>' +
              '<div class="block-text">' + escNl(sc.breakdown) + '</div></div>' +
            '<div class="block"><div class="block-label">立意层级 · ' + esc(sc.level) + '</div>' +
              '<div class="quote">' + esc(sc.thesis) + '</div></div>' +
            '<div class="block"><div class="block-label">适用人群</div>' +
              '<div class="block-text">' + esc(sc.audience) + '</div></div>' +
            (mats ? '<div class="block"><div class="block-label">配套素材 · 使用角度</div>' + mats + '</div>' : '') +
            '<div class="scheme-actions">' +
              '<button class="btn btn-ghost btn-sm" data-fav="' + cid + '" data-scheme="' + i + '">' +
                (faved ? '★ 已收藏' : '☆ 收藏此方案') + '</button>' +
            '</div>' +
          '</div></div>' +
        '</div>'
      );
    }).join('');

    const mistakes = r.commonMistakes.map(function (m) {
      return '<div class="mistake">' +
        '<div class="mistake-name">❌ ' + esc(m.name) + '</div>' +
        '<div class="mistake-desc">' + esc(m.description) + '</div>' +
        '<div class="mistake-eg">典型错误：' + esc(m.example) + '</div></div>';
    }).join('');

    return (
      '<div class="reveal">' +
        '<div class="reveal-level">' +
          '<div class="reveal-level-num">' + lvName + '</div>' +
          '<div class="reveal-level-note">' + esc(r.levelNote) + '</div>' +
        '</div>' +
        '<div class="section-title">三套立意方案</div>' +
        schemes +
        '<div class="section-title">这类题最容易踩的坑</div>' +
        mistakes +
        '<button class="btn btn-ghost btn-block" id="qp-again" style="margin-top:14px">✦ 再摘一颗星</button>' +
      '</div>'
    );
  }

  /** 方案收藏（揭晓区动态渲染，走委托） */
  function bindRevealEvents() {
    const body = document.getElementById('qp-body');
    body.addEventListener('click', function (e) {
      const head = e.target.closest('[data-scheme-toggle]');
      if (head) {
        const fold = head.closest('.fold');
        if (fold) fold.classList.toggle('open');
        return;
      }
      const fav = e.target.closest('[data-fav]');
      if (fav && session) {
        const idx = parseInt(fav.getAttribute('data-scheme'), 10);
        const sc = session.exam.schemes[idx];
        const cid = fav.getAttribute('data-fav');
        const added = Store.toggleCollection('meanings', {
          id: cid,
          type: 'meanings',
          examId: session.exam.id,
          title: session.exam.year + '年 · ' + sc.name,
          sub: sc.thesis,
          payload: sc
        });
        fav.textContent = added ? '★ 已收藏' : '☆ 收藏此方案';
        UI.toast(added ? '已收藏到我的收藏' : '已取消收藏');
      }
    });
  }

  /* ============================================================
     训练记录
     ============================================================ */

  function saveRecord(reveal) {
    if (!session) return;
    Store.addTrainingRecord({
      examId: session.exam.id,
      year: session.exam.year,
      theme: session.exam.theme,
      mode: 'socratic',
      answer: (session.trace.length ? session.trace[session.trace.length - 1].answer : ''),
      coreMeaning: session.exam.coreMeaning,
      dialogue: session.trace,
      reachedLevel: reveal.level,
      skipped: !!session.skipped,
      level: reveal.level >= 3 ? '一类' : '二类'
    });
  }

  function showRecords() {
    const recs = Store.getTrainingRecords();
    if (!recs.length) {
      UI.toast('还没有训练记录');
      return;
    }
    const html = recs.map(function (r) {
      const lv = r.reachedLevel
        ? '<span class="rec-level" style="color:var(--gold)">' + r.reachedLevel + '层</span>'
        : (r.level ? '<span class="rec-level" style="color:var(--gold)">' + esc(r.level) + '文</span>' : '');
      return (
        '<div class="rec-item" data-rec="' + r.id + '">' +
          '<div class="rec-main">' +
            '<div class="rec-title">' + r.year + '年 · ' + esc(r.theme) +
              (r.skipped ? ' · 已跳过' : '') + (r.mode === 'socratic' ? ' · 对话' : '') + '</div>' +
            '<div class="rec-sub">' + esc(r.date) + '</div>' +
          '</div>' + lv +
        '</div>'
      );
    }).join('');

    UI.sheet({
      title: '训练记录（' + recs.length + '）',
      html: html,
      onOpen: function (body) {
        body.addEventListener('click', function (e) {
          const item = e.target.closest('[data-rec]');
          if (!item) return;
          const rec = recs.filter(function (x) { return x.id === item.getAttribute('data-rec'); })[0];
          if (rec) showRecordDetail(rec);
        });
      }
    });
  }

  function showRecordDetail(rec) {
    const exam = Store.getExam(rec.examId);
    const dlg = (rec.dialogue || []).map(function (t, i) {
      return (
        '<div class="block">' +
          '<div class="block-label">第 ' + (i + 1) + ' 问 · ' +
            (t.gaveUp ? '<span style="color:var(--danger)">已给出答案</span>'
                      : t.hit ? '<span style="color:var(--ok)">✓ 答对</span>'
                              : '<span style="color:var(--warn)">未命中</span>') +
            (t.usedHint ? ' · 用过提示' : '') +
          '</div>' +
          '<div class="block-text" style="font-size:13px;color:var(--text-2)">' + esc(t.question) + '</div>' +
          '<div class="quote" style="margin-top:6px;font-size:13px">' + esc(t.answer) + '</div>' +
        '</div>'
      );
    }).join('');

    UI.sheet({
      title: rec.year + '年 · 训练详情',
      html:
        (rec.reachedLevel ? '<div class="block"><div class="block-label">走到了</div>' +
          '<div class="quote" style="border-left-color:var(--gold)">第 ' + rec.reachedLevel + ' 层</div></div>' : '') +
        '<div class="block"><div class="block-label">整体语意（参考）</div>' +
          '<div class="quote">' + esc(rec.coreMeaning) + '</div></div>' +
        (dlg ? '<div class="section-title">对话回放</div><div class="card">' + dlg + '</div>' : '') +
        (exam ? '<button class="btn btn-primary btn-block" id="rec-redo">用这道题再练一次</button>' : ''),
      onOpen: function (body) {
        const btn = body.querySelector('#rec-redo');
        if (btn && exam) {
          btn.addEventListener('click', function () {
            UI.closeSheet();
            setTimeout(function () { openPanel(exam); }, 320);
          });
        }
      }
    });
  }

  global.BrainPage = {
    init: init,
    onEnter: onEnter,
    bindPanelEvents: bindRevealEvents,
    __openExam: openPanel
  };
})(window);
