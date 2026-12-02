/**
 * BrainPage —— 对话苏格 v2（议论文思维训练）
 *
 * 流程：夜空待命 → 点击主星（粒子炸裂 + 光柱）→ 对话面板浮现
 *      → 动态追问（LLM 针对上一句临场生成）→ 结构化收口卡片 → 存档
 *
 * 【v2 变更（2026-12-02）】
 * 1. 话题与真题解耦：话题来自 data/topics.js（常见议论文话题 / 近5年中考 / 近1年热点），
 *    不再从真题抽题。练的是"通用议论文思维"，审题训练库另担"武汉材料作文整体语意"。
 * 2. 动态追问走 ArgueEngine + provider.argueTurn，**必须配置 Key**，无 Key 引导去设置，
 *    不再静默降级。追问以"最终构建一篇优秀中考议论文"为终点。
 * 3. 收口是本地模板渲染的结构化卡片（中心论点 / 分论点+展开 / 支撑 / 落回自己），
 *    可一键复制或带去「我的作文」。展开句与分论点严格区分。
 * 4. 每次对话存档到 zxx_<uid>_dialogues，右上角 ☰ 可回看（与训练记录分开）。
 * 5. 不设轮数上限——目标达成（能构建优秀议论文）时由 AI 主动收口；学生说"聊够了"也可手动收口。
 *    "给点提示"= 换一个更具体的小问题；LLM 失败时清转圈并给"重试"按钮，绝不卡死。
 * 6. 不限时。所有静态按钮在 HTML 中存在，动态收口按钮走事件委托。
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
    document.getElementById('qp-mic').addEventListener('click', handleMic);

    initMic();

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
     语音输入（浏览器原生 Web Speech API，零成本）
     Chrome/Edge 支持好；微信内置浏览器多不支持，按钮置灰。
     ============================================================ */
  let SpeechRecognitionCtor = null;
  let recognition = null;
  let recording = false;
  let voiceBase = '';   // 点麦克风前输入框里已有的文字

  function initMic() {
    const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
    const btn = document.getElementById('qp-mic');
    if (!SR || !btn) {
      if (btn) {
        btn.classList.add('unsupported');
        btn.title = '当前浏览器不支持语音输入，请用 Chrome/Edge 或手动输入';
      }
      return;
    }
    SpeechRecognitionCtor = SR;
  }

  function handleMic() {
    if (!SpeechRecognitionCtor) {
      UI.toast('当前浏览器不支持语音输入，请用 Chrome/Edge 或手动输入');
      return;
    }
    if (recording) { stopMic(); return; }

    const input = document.getElementById('qp-input');
    const btn = document.getElementById('qp-mic');
    voiceBase = input.value.trim() ? input.value.trim() + ' ' : '';

    recognition = new SpeechRecognitionCtor();
    recognition.lang = 'zh-CN';
    recognition.continuous = true;       // 连续识别，学生说长句不被截断
    recognition.interimResults = true;   // 边说边出字
    recognition.maxAlternatives = 1;

    recognition.onstart = function () {
      recording = true;
      btn.classList.add('recording');
      btn.textContent = '■';
      btn.title = '点击停止录音';
      input.placeholder = '正在听你说的…（点 ■ 结束）';
    };

    recognition.onresult = function (e) {
      let finalText = '', interimText = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interimText += r[0].transcript;
      }
      input.value = voiceBase + finalText + interimText;
      autoGrow();
    };

    recognition.onerror = function (e) {
      stopMic();
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        UI.toast('需要允许麦克风权限才能语音输入');
      } else if (e.error === 'no-speech') {
        UI.toast('没听到声音，再试一次');
      } else {
        UI.toast('语音识别出错（' + e.error + '），可手动输入');
      }
    };

    recognition.onend = function () {
      if (recording) stopMic();
    };

    try {
      recognition.start();
    } catch (err) {
      UI.toast('语音输入启动失败，可手动输入');
    }
  }

  function stopMic() {
    recording = false;
    const btn = document.getElementById('qp-mic');
    const input = document.getElementById('qp-input');
    if (btn) { btn.classList.remove('recording'); btn.textContent = '🎤'; btn.title = '语音输入'; }
    if (input) input.placeholder = '写出你的想法…（可点麦克风说话）';
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
      recognition = null;
    }
    // 停在输入框，方便学生改完再发
    if (input && input.value.trim()) input.focus();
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
  /** 点击星星 → 摘星特效 → 进入议论文对话 */
  function pickStar(el) {
    for (var i = 0; i < stars.length; i++) {
      if (stars[i].el === el) {
        stars[i].ox = 0; stars[i].oy = 0; stars[i].vx = 0; stars[i].vy = 0;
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
    el.style.transition = 'transform .5s ease-out, opacity .5s ease-out';
    el.style.transform = 'translate(-50%,-50%) scale(3.4)';
    el.style.opacity = '0';
    setTimeout(function () {
      el.style.transition = ''; el.style.transform = '';
      el.style.opacity = ''; el.style.filter = ''; el.style.zIndex = '';
    }, 1100);
    if (typeof navigator.vibrate === 'function') navigator.vibrate(12);
    setTimeout(openNewDialogue, 420);
  }

  /* ============================================================
     对话苏格 v2 —— 议论文动态追问（话题与真题解耦）
     ============================================================ */

  /** 从话题池抽一个话题，排除最近练过的 source+id */
  function pickTopic() {
    const all = (global.ARGUE_TOPICS || []);
    if (!all.length) return null;
    const recs = (typeof Store.getDialogues === 'function') ? Store.getDialogues() : [];
    const lastId = recs.length ? recs[0].topicId : null;
    let pool = all.filter(function (t) { return t.id !== lastId; });
    if (!pool.length) pool = all;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /** 检查 Key：没有就引导去设置页配置（不做静默降级） */
  function ensureKey() {
    if (global.AIProvider && AIProvider.isConfigured()) return true;
    UI.sheet({
      title: '需要先配置 AI Key',
      html:
        '<div class="block"><div class="block-text">' +
        '对话苏格现在用 AI 针对你的回答现场追问，需要先填一个 DeepSeek API Key。<br>' +
        'Key 只保存在你自己的浏览器里，不会上传到本站服务器。</div></div>' +
        '<div class="block"><div class="block-label">怎么配置</div>' +
        '<div class="block-text">打开右上角 ⚙️ 设置 → 找到「DeepSeek API Key」→ 粘贴后保存即可。<br>' +
        '没有 Key 可以去 deepseek.com 控制台申请。</div></div>' +
        '<button class="btn btn-primary btn-block" id="dlg-goto-settings">去设置</button>',
      onOpen: function (body) {
        const btn = body.querySelector('#dlg-goto-settings');
        if (btn) btn.addEventListener('click', function () {
          UI.closeSheet();
          if (typeof App !== 'undefined' && App.showSettings) App.showSettings(true);
        });
      }
    });
    return false;
  }

  function openNewDialogue() {
    if (!ensureKey()) return;
    const topic = pickTopic();
    if (!topic) {
      UI.toast('话题池为空，请检查 data/topics.js');
      return;
    }
    openPanel(topic);
  }

  function openPanel(topic) {
    if (!ensureKey()) return;
    session = ArgueEngine.createSession(topic);
    busy = false;
    pending = [];

    document.getElementById('qp-year').textContent =
      topic.sourceLabel + ' · 议论文思维训练';

    const body = document.getElementById('qp-body');
    body.innerHTML =
      renderTopic(topic) +
      '<div class="chat" id="chat"></div>';

    document.getElementById('qp-foot').classList.remove('hidden');
    updateProgress();

    // 让模型生成第一问（startDialogue 内部会显示转圈）
    startDialogue();
    document.getElementById('qpanel').classList.add('show');
  }

  /** 开场第一问（失败可重试） */
  function startDialogue() {
    busy = true;
    appendThinking();
    ArgueEngine.start(session).then(function (res) {
      const t = document.querySelector('#chat .thinking');
      if (t) t.remove();
      busy = false;
      if (res.error) { handleArgueError(res.error, startDialogue); return; }
      appendMsg(res.reply, 'ai');
      updateProgress();
    });
  }

  /** 情报站"用这道题练"入口：把真题映射成临时话题 */
  function openExamAsTopic(exam) {
    if (!exam) return;
    const topic = {
      id: 'exam_' + exam.id,
      title: exam.theme || exam.title || '中考作文题',
      material: exam.material || '',
      source: 'exam',
      sourceLabel: exam.year + '年 · 武汉中考（临时话题）',
      citation: '',
      tension: exam.coreMeaning || ''
    };
    openPanel(topic);
  }

  function renderTopic(topic) {
    const src = (global.ARGUE_TOPIC_SOURCES || {})[topic.source] || '';
    const cite = topic.citation
      ? '<a class="mat-cite" href="' + esc(topic.citation) + '" target="_blank" rel="noopener">查看出处 ↗</a>'
      : '';
    return (
      '<div class="mat-fold">' +
        '<button class="mat-fold-head" id="mat-toggle">收起话题</button>' +
        '<div class="mat-fold-body open" id="mat-box">' +
          '<div class="topic-tag">' + esc(topic.sourceLabel || src) + '</div>' +
          '<div class="topic-title">' + esc(topic.title) + '</div>' +
          (topic.material ? '<div class="material-box">' + escNl(topic.material) + '</div>' : '') +
          '<div class="topic-tension">这个话题里藏着一个值得想清楚的问题——苏格拉底会用追问带你自己发现它。</div>' +
          cite +
        '</div>' +
      '</div>'
    );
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
    el.textContent = session.done ? '已完成'
      : ('第 ' + (session.turnCount + 1) + ' 轮追问');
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

  function handleArgueError(err, retry) {
    const reason = (err && err.reason) || 'ERROR';
    if (reason === 'NO_KEY' || reason === 'INVALID_KEY') {
      UI.closeSheet && UI.closeSheet();
      // Key 无效时不做无用重试，直接引导去设置
      if (reason === 'INVALID_KEY') {
        UI.sheet({
          title: 'Key 无效，需要重新配置',
          html:
            '<div class="block"><div class="block-text">' +
              '你填的 DeepSeek Key 没通过验证（服务器返回"无效的 Key"）。<br>' +
              '常见原因：复制时少了字符、Key 已被删除或重置。<br>' +
              '重试解决不了——需要换一个有效的 Key。</div></div>' +
            '<button class="btn btn-primary btn-block" id="key-fix">去设置 Key</button>',
          onOpen: function (body) {
            const btn = body.querySelector('#key-fix');
            if (btn) btn.addEventListener('click', function () {
              UI.closeSheet();
              if (typeof App !== 'undefined' && App.showSettings) App.showSettings(true);
            });
          }
        });
      } else {
        ensureKey();
      }
      return;
    }
    // 其他错误（网络/超时）：清掉转圈，给重试按钮
    const t = document.querySelector('#chat .thinking');
    if (t) t.remove();
    const chat = document.getElementById('chat');
    if (chat) {
      const div = document.createElement('div');
      div.className = 'msg ai';
      div.innerHTML =
        '<div class="msg-avatar">✦</div>' +
        '<div class="msg-bubble">' +
          '这轮没连上 AI。可以再试一次。' +
          '<div style="margin-top:8px"><button class="chip" id="argue-retry">重试这一轮</button></div>' +
        '</div>';
      chat.appendChild(div);
      const btn = div.querySelector('#argue-retry');
      if (btn) btn.addEventListener('click', function () {
        div.remove();
        if (typeof retry === 'function') retry();
      });
      scrollBottom();
    }
  }

  /* ============================================================
     作答 / 提示 / 跳过
     ============================================================ */

  function handleSend() {
    if (recording) stopMic();
    if (!session || session.done || busy) {
      if (session && !session.done && busy) {
        const input0 = document.getElementById('qp-input');
        if (input0 && input0.value.trim()) { pending.push(input0.value.trim()); input0.value = ''; autoGrow(); }
      }
      return;
    }

    const input = document.getElementById('qp-input');
    const text = input.value.trim();
    if (!text) { UI.toast('先写出你的想法'); return; }

    appendMsg(text, 'me');
    input.value = '';
    autoGrow();

    runTurn(text);
  }

  /** 把一个学生回答交给动态引擎，拿到下一问或收口 */
  function runTurn(text) {
    if (!session || session.done) return;
    busy = true;
    appendThinking();

    ArgueEngine.submit(session, text).then(function (res) {
      const t = document.querySelector('#chat .thinking');
      if (t) t.remove();
      busy = false;

      if (res.error) {
        handleArgueError(res.error, function () { runTurn(text); });
        return;
      }

      // 苏格拉底先复述确认，再给编号追问
      if (res.ack) appendMsg(res.ack, 'ai');
      appendMsg(res.reply, 'ai');
      updateProgress();

      if (res.done) {
        onDialogueDone(res.closing);
      } else if (pending.length) {
        flushPending();
      }
    });
  }

  function flushPending() {
    if (!pending.length || !session || session.done) return;
    const text = pending.shift();
    appendMsg(text, 'me');
    runTurn(text);
  }

  function handleHint() {
    if (!session || session.done || busy) return;
    // 动态模式下"提示"= 让 AI 把当前问题换成一个更小的具体情境，仍不给答案
    UI.toast('换一个更容易上手的问题');
    runTurn('我想不出来，能不能换个更具体、更容易回答的小问题？');
  }

  function handleSkip() {
    if (!session || session.done) return;
    pending = [];
    // 手动收口：本地用学生原话整理，不依赖 LLM，绝不失败卡住
    ArgueEngine.submit(session, '', true).then(function (res) {
      appendMsg(res.reply, 'ai');
      onDialogueDone(res.closing);
    });
  }

  /* ============================================================
     对话结束 → 结构化收口卡片 + 存档
     ============================================================ */

  function onDialogueDone(closing) {
    pending = [];
    session.done = true;
    document.getElementById('qp-foot').classList.add('hidden');
    updateProgress();

    const chat = document.getElementById('chat');
    if (chat && closing) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderClosingCard(closing);
      chat.appendChild(wrap);
      scrollBottom();
    }

    saveDialogue(closing);
    refresh();
  }

  /** 收口卡片：只用本地模板渲染 LLM 给的结构，不让 AI 自由发挥格式 */
  function renderClosingCard(c) {
    let pointNo = 0; // 分论点独立连续编号，展开句不占号（避免 1/3 这种困惑编号）
    const pts = (c.points || []).map(function (p) {
      if (p.kind === 'expand') {
        return p.text
          ? '<div class="cl-expand">↳ 展开方向：' + esc(p.text) + '</div>'
          : '<div class="cl-expand empty">↳ 展开方向：（留给你自己写）</div>';
      }
      pointNo++;
      return '<div class="cl-point"><span class="cl-num">' +
        String(pointNo) + '</span><span>' + esc(p.text) + '</span></div>';
    }).join('');

    return (
      '<div class="closing-card">' +
        '<div class="closing-hd">✦ 你的思考成果</div>' +
        '<div class="closing-topic">' + esc(c.title || '') + '</div>' +
        '<div class="cl-sec"><div class="cl-label">中心论点</div>' +
          '<div class="cl-thesis">' + esc(c.thesis || '（还没说清楚，可以再想）') + '</div></div>' +
        '<div class="cl-sec"><div class="cl-label">分论点 · 展开</div>' + pts + '</div>' +
        (c.support ? '<div class="cl-sec"><div class="cl-label">支撑方向</div>' +
          '<div class="cl-text">' + esc(c.support) + '</div></div>' : '') +
        (c.self ? '<div class="cl-sec"><div class="cl-label">落回自己</div>' +
          '<div class="cl-text">' + esc(c.self) + '</div></div>' : '') +
        '<div class="cl-thoughts">' + renderThoughts() + '</div>' +
        '<div class="cl-actions">' +
          '<button class="btn btn-ghost btn-sm" id="cl-copy">复制结构</button>' +
          '<button class="btn btn-primary btn-sm" id="cl-towrite">带去写作文</button>' +
        '</div>' +
        '<button class="btn btn-ghost btn-block" id="qp-again" style="margin-top:10px">✦ 再练一个话题</button>' +
      '</div>'
    );
  }

  /** 思考点回顾：从 session.turns 的学生回答生成，纯本地 */
  function renderThoughts() {
    if (!session) return '';
    const mine = session.turns.filter(function (t) { return t.role === 'me'; });
    if (!mine.length) return '';
    return '<details class="cl-fold"><summary>你这一路的思考（' + mine.length + ' 步）</summary>' +
      '<div class="cl-fold-body">' + mine.map(function (t, i) {
        return '<div class="cl-thought"><span>' + (i + 1) + '.</span> ' + esc(t.text) + '</div>';
      }).join('') + '</div></details>';
  }

  function closingAsText(c) {
    const lines = [];
    lines.push('【话题】' + (c.title || ''));
    lines.push('【中心论点】' + (c.thesis || ''));
    lines.push('【分论点与展开】');
    (c.points || []).forEach(function (p) {
      if (p.kind === 'expand') lines.push('  ↳ 展开：' + (p.text || '（自己写）'));
      else lines.push('· ' + p.text);
    });
    if (c.support) lines.push('【支撑方向】' + c.support);
    if (c.self) lines.push('【落回自己】' + c.self);
    return lines.join('\n');
  }

  function saveDialogue(closing) {
    if (!session || typeof Store.addDialogue !== 'function') return;
    Store.addDialogue({
      topicId: session.topicId,
      topicTitle: session.topic.title,
      sourceLabel: session.topic.sourceLabel,
      turns: session.turns,
      closing: closing || null,
      rounds: session.turnCount
    });
  }

  /** 收口区按钮：复制 / 带去写作文，走委托 */
  function bindClosingEvents() {
    const body = document.getElementById('qp-body');
    if (!body || body.__closingBound) return;
    body.__closingBound = true;
    body.addEventListener('click', function (e) {
      if (e.target.closest('#cl-copy')) {
        const c = session && session.closing;
        if (!c) return;
        const text = closingAsText(c);
        copyText(text);
      }
      if (e.target.closest('#cl-towrite')) {
        const c = session && session.closing;
        if (!c) return;
        UI.closeSheet && UI.closeSheet();
        closePanel();
        if (typeof App !== 'undefined' && App.switchTab) App.switchTab('essays');
        setTimeout(function () {
          const add = document.getElementById('essay-add');
          if (add) add.click();
          setTimeout(function () {
            const ta = document.getElementById('e-text');
            const pr = document.getElementById('e-prompt');
            if (c.title && pr) pr.value = c.title;
            if (ta) {
              ta.value = closingAsText(c) + '\n\n（在这里接着写你的作文，可以直接改上面的结构）';
              ta.dispatchEvent(new Event('input'));
              ta.focus();
            }
            UI.toast('结构已带入，接着写你的作文');
          }, 360);
        }, 420);
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { UI.toast('结构已复制'); })
        .catch(function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); UI.toast('结构已复制'); }
    catch (e) { UI.toast('复制失败，请手动选择文字'); }
    document.body.removeChild(ta);
  }

  /* ============================================================
     训练档案（对话存档 + 旧训练记录）
     ============================================================ */

  function showRecords() {
    const dlg = (typeof Store.getDialogues === 'function') ? Store.getDialogues() : [];
    const recs = Store.getTrainingRecords();

    const dlgHtml = dlg.length
      ? dlg.map(function (d) {
          return '<div class="rec-item" data-dlg="' + d.id + '">' +
            '<div class="rec-main"><div class="rec-title">' + esc(d.topicTitle || '议论文对话') + '</div>' +
            '<div class="rec-sub">' + esc(d.date || '') + ' · ' + (d.rounds || 0) + ' 轮' +
            (d.closing ? ' · 已收口' : '') + '</div></div></div>';
        }).join('')
      : '<div class="empty">还没有对话存档<br>摘一颗星开始第一次训练</div>';

    const recHtml = recs.length
      ? recs.map(function (r) {
          const lv = r.reachedLevel
            ? '<span class="rec-level" style="color:var(--gold)">' + r.reachedLevel + '层</span>' : '';
          return '<div class="rec-item" data-rec="' + r.id + '">' +
            '<div class="rec-main"><div class="rec-title">' + (r.year || '') + '年 · ' + esc(r.theme || '') +
            (r.mode === 'socratic' ? ' · 对话' : '') + '</div>' +
            '<div class="rec-sub">' + esc(r.date || '') + '</div></div>' + lv + '</div>';
        }).join('')
      : '<div class="empty">还没有审题训练记录</div>';

    UI.sheet({
      title: '训练档案',
      html:
        '<div class="sheet-tabs">' +
          '<button class="sheet-tab on" data-tab="dlg">议论文对话（' + dlg.length + '）</button>' +
          '<button class="sheet-tab" data-tab="rec">审题训练（' + recs.length + '）</button>' +
        '</div>' +
        '<div class="sheet-pane" id="pane-dlg">' + dlgHtml + '</div>' +
        '<div class="sheet-pane hidden" id="pane-rec">' + recHtml + '</div>',
      onOpen: function (body) {
        body.querySelectorAll('.sheet-tab').forEach(function (tab) {
          tab.addEventListener('click', function () {
            body.querySelectorAll('.sheet-tab').forEach(function (x) { x.classList.remove('on'); });
            tab.classList.add('on');
            const which = tab.getAttribute('data-tab');
            body.querySelector('#pane-dlg').classList.toggle('hidden', which !== 'dlg');
            body.querySelector('#pane-rec').classList.toggle('hidden', which !== 'rec');
          });
        });
        body.addEventListener('click', function (e) {
          const di = e.target.closest('[data-dlg]');
          if (di) {
            const d = dlg.filter(function (x) { return x.id === di.getAttribute('data-dlg'); })[0];
            if (d) showDialogueDetail(d);
            return;
          }
          const ri = e.target.closest('[data-rec]');
          if (ri) {
            const r = recs.filter(function (x) { return x.id === ri.getAttribute('data-rec'); })[0];
            if (r) showRecordDetail(r);
          }
        });
      }
    });
  }

  function showDialogueDetail(d) {
    const turns = (d.turns || []).map(function (t) {
      return '<div class="block"><div class="block-label">' +
        (t.role === 'ai' ? '老师追问' : '我的回答') + '</div>' +
        '<div class="block-text">' + esc(t.text) + '</div></div>';
    }).join('');
    const c = d.closing;
    const closingHtml = c
      ? '<div class="section-title">当时的写作结构</div><div class="card">' +
          closingAsText(c).split('\n').map(function (l) {
            return '<div class="block-text">' + esc(l) + '</div>';
          }).join('') + '</div>'
      : '';
    UI.sheet({
      title: d.topicTitle || '对话详情',
      html:
        '<div class="block"><div class="block-label">' + esc(d.sourceLabel || '') + ' · ' + esc(d.date || '') + '</div></div>' +
        closingHtml +
        '<div class="section-title">完整对话</div><div class="card">' + turns + '</div>' +
        '<button class="btn btn-ghost btn-block" id="dlg-del" style="color:var(--danger)">删除这条存档</button>',
      onOpen: function (body) {
        const btn = body.querySelector('#dlg-del');
        if (btn) btn.addEventListener('click', function () {
          if (typeof Store.removeDialogue === 'function') Store.removeDialogue(d.id);
          UI.closeSheet();
          UI.toast('已删除');
          setTimeout(showRecords, 300);
        });
      }
    });
  }

  function showRecordDetail(rec) {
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
      title: (rec.year || '') + '年 · 训练详情',
      html:
        (rec.reachedLevel ? '<div class="block"><div class="block-label">走到了</div>' +
          '<div class="quote" style="border-left-color:var(--gold)">第 ' + rec.reachedLevel + ' 层</div></div>' : '') +
        (rec.coreMeaning ? '<div class="block"><div class="block-label">整体语意（参考）</div>' +
          '<div class="quote">' + esc(rec.coreMeaning) + '</div></div>' : '') +
        (dlg ? '<div class="section-title">对话回放</div><div class="card">' + dlg + '</div>' : ''),
      onOpen: function () {}
    });
  }

  global.BrainPage = {
    init: init,
    onEnter: onEnter,
    bindPanelEvents: bindClosingEvents,
    __openExam: openExamAsTopic
  };
})(window);
