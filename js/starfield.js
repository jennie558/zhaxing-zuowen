/**
 * Starfield —— 夜空画布
 *
 * 三层：常驻闪烁星（70颗） / 偶发流星 / 摘星瞬间的粒子炸裂与光柱
 * 全部走一个 requestAnimationFrame 循环，页面隐藏时自动暂停省电。
 */

(function (global) {
  'use strict';

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} [opts] { ambient: false } —— 只画摘星特效，不画常驻星与流星。
   *   用于"星云底图 + 30 颗可交互星星"的首页：底图与星星已提供全部视觉，
   *   再叠一层 canvas 常驻星会显得脏、也会和"30 颗"的设定冲突。
   */
  function Starfield(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = (canvas.getContext && canvas.getContext('2d')) || null;
    this.enabled = !!this.ctx;
    this.ambient = opts.ambient !== false;
    this.stars = [];
    this.particles = [];
    this.shooting = null;
    this.beams = [];
    this.raf = null;
    this.running = false;
    this.dpr = Math.min(global.devicePixelRatio || 1, 2);
    this.nextShoot = rand(4000, 9000);

    // 环境不支持 canvas（无头测试、老旧浏览器）时静默降级，不影响其余功能
    if (!this.enabled) return;

    this.resize();
    this._onResize = this.resize.bind(this);
    global.addEventListener('resize', this._onResize);

    this._onVis = this.handleVisibility.bind(this);
    document.addEventListener('visibilitychange', this._onVis);
  }

  Starfield.prototype.resize = function () {
    if (!this.enabled) return;
    const rect = this.canvas.getBoundingClientRect();
    this.w = rect.width || 360;
    this.h = rect.height || 600;
    this.canvas.width = this.w * this.dpr;
    this.canvas.height = this.h * this.dpr;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.buildStars();
  };

  Starfield.prototype.buildStars = function () {
    this.stars = [];
    if (!this.ambient) return;
    const count = 70;
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        r: rand(0.4, 1.5),
        base: rand(0.22, 0.85),
        speed: rand(0.0008, 0.0035),
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() < 0.16 ? rand(40, 55) : rand(200, 240)
      });
    }
  };

  Starfield.prototype.start = function () {
    if (!this.enabled || this.running) return;
    this.running = true;
    let last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = now - last;
      last = now;
      this.tick(dt, now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  };

  Starfield.prototype.stop = function () {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  };

  Starfield.prototype.handleVisibility = function () {
    if (document.hidden) this.stop();
    else this.start();
  };

  /* ---------- 摘星特效 ---------- */

  Starfield.prototype.burst = function (cx, cy) {
    if (!this.enabled) return;
    // 粒子炸裂
    const n = 46;
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + rand(-0.2, 0.2);
      const spd = rand(60, 260);
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        decay: rand(0.6, 1.5),
        r: rand(1, 2.6),
        gold: Math.random() < 0.75
      });
    }
    // 光柱冲天
    this.beams.push({ x: cx, y: cy, life: 1, w: rand(14, 22) });
  };

  /* ---------- 主循环 ---------- */

  Starfield.prototype.tick = function (dt, now) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    // 1. 常驻星
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      s.phase += s.speed * dt;
      const a = s.base + Math.sin(s.phase) * 0.32;
      const alpha = Math.max(0.05, Math.min(1, a));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'hsla(' + s.hue + ', 55%, ' + (s.hue < 60 ? 40 : 34) + '%, ' + alpha * 0.8 + ')';
      ctx.fill();
      // 亮星加一点光晕
      if (s.r > 1.15 && alpha > 0.55) {
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.4, 0, Math.PI * 2);
        ctx.fillStyle = 'hsla(' + s.hue + ', 55%, 45%, ' + alpha * 0.12 + ')';
        ctx.fill();
      }
    }

    // 2. 流星（仅 ambient 模式）
    if (this.ambient && !this.shooting) {
      this.nextShoot -= dt;
      if (this.nextShoot <= 0) {
        this.shooting = { x: rand(this.w * 0.15, this.w), y: rand(0, this.h * 0.35), len: rand(60, 130), life: 1 };
        this.nextShoot = rand(6000, 15000);
      }
    }

    if (this.shooting) {
      const s = this.shooting;
      s.life -= dt / 700;
      s.x -= dt * 0.42;
      s.y += dt * 0.2;
      if (s.life <= 0 || s.x < -s.len || s.y > this.h) {
        this.shooting = null;
      } else {
        const grad = ctx.createLinearGradient(s.x, s.y, s.x + s.len, s.y - s.len * 0.48);
        grad.addColorStop(0, 'rgba(43,37,28,' + s.life * 0.7 + ')');
        grad.addColorStop(1, 'rgba(43,37,28,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.len, s.y - s.len * 0.48);
        ctx.stroke();
      }
    }

    // 3. 光柱
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt / 900;
      if (b.life <= 0) {
        this.beams.splice(i, 1);
        continue;
      }
      const h = this.h * (1 - b.life) * 0.9;
      const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y - h);
      g.addColorStop(0, 'rgba(176,124,0,' + b.life * 0.5 + ')');
      g.addColorStop(1, 'rgba(176,124,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.w / 2, b.y - h, b.w, h);
    }

    // 4. 粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt / 1000 * p.decay;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt / 1000;
      p.y += p.vy * dt / 1000;
      p.vy += 42 * dt / 1000; // 轻微重力
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      ctx.fillStyle = p.gold
        ? 'rgba(201,146,15,' + p.life + ')'
        : 'rgba(43,37,28,' + p.life * 0.72 + ')';
      ctx.fill();
    }
  };

  global.Starfield = Starfield;
})(window);
