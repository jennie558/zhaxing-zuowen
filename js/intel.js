/**
 * IntelPage —— 中考情报站
 *
 * 图表全部手写 SVG：不引 ECharts，零依赖、完全离线可用。
 * 真题数据来自 data/exams.js，规律统计来自 data/scoring.js 的 TREND_DATA
 * 配色跟随浅色主题：金 #D9A21B 为主，网格与文字用墨色低透明度。
 */

(function (global) {
  'use strict';

  const esc = UI.esc;
  const escNl = UI.escNl;

  /* ---------- 图表配色 ---------- */
  const C_GRID = 'rgba(23,20,15,.10)';
  const C_AXIS = 'rgba(23,20,15,.45)';
  const C_GOLD = '#D9A21B';
  const C_GOLD_TXT = '#9A6F00';
  const C_EMPTY = 'rgba(23,20,15,.08)';

  let currentExam = null;

  function init() {
    // 子 Tab 切换
    document.getElementById('intel-subtabs').addEventListener('click', function (e) {
      const t = e.target.closest('[data-sub]');
      if (!t) return;
      const name = t.getAttribute('data-sub');
      document.querySelectorAll('#page-intel .subtab').forEach(function (x) {
        x.classList.toggle('active', x.getAttribute('data-sub') === name);
      });
      document.querySelectorAll('#page-intel .subpanel').forEach(function (x) {
        x.classList.toggle('active', x.id === 'sp-' + name);
      });
    });

    renderTrends();
    renderScoring();
    renderYears();
    bindExamPage();

    document.getElementById('intel-body').addEventListener('click', onBodyClick);
  }

  function onEnter() {
    renderYears();
  }

  /* ============================================================
     出题规律：柱状图 + 折线图
     两张图都用宽扁 viewBox：横向铺满卡片、纵向尽量不占行，
     桌面端由 .chart 的 max-width 兜住，不会被拉到很高。
     ============================================================ */

  function barChart(data) {
    const W = 380, H = 116, padL = 24, padB = 24, padT = 18;
    const max = Math.max.apply(null, data.map(function (d) { return d.count; }));
    const maxV = max < 2 ? 2 : max;
    const plotH = H - padB - padT;
    const n = data.length;
    const slot = (W - padL - 6) / n;
    const bw = Math.min(20, slot * 0.5);

    let grid = '';
    for (let g = 0; g <= maxV; g++) {
      const y = padT + plotH - (plotH * g) / maxV;
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - 6) + '" y2="' + y +
        '" stroke="' + C_GRID + '" stroke-width="1"/>';
      grid += '<text x="' + (padL - 6) + '" y="' + (y + 3.5) +
        '" text-anchor="end" font-size="9.5" fill="' + C_AXIS + '">' + g + '</text>';
    }

    let bars = '';
    let labels = '';
    data.forEach(function (d, i) {
      const h = d.count ? (plotH * d.count) / maxV : 0;
      const x = padL + slot * i + (slot - bw) / 2;
      const y = padT + plotH - h;
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) +
        '" height="' + Math.max(h, 2.5).toFixed(1) + '" rx="3" fill="' +
        (d.count ? C_GOLD : C_EMPTY) + '"/>';
      if (d.count) {
        bars += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4.5).toFixed(1) +
          '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C_GOLD_TXT + '">' +
          d.count + '</text>';
      }
      labels += '<text x="' + (padL + slot * i + slot / 2).toFixed(1) + '" y="' + (H - 9) +
        '" text-anchor="middle" font-size="10" fill="' + C_AXIS + '">' + esc(d.theme) + '</text>';
    });

    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' +
      grid + bars + labels + '</svg>';
  }

  function lineChart(data) {
    const W = 380, H = 132, padL = 32, padB = 26, padT = 16;
    const plotH = H - padB - padT;
    const maxV = 3;
    const n = data.length;
    const slot = (W - padL - 10) / (n - 1);

    let grid = '';
    for (let g = 1; g <= maxV; g++) {
      const y = padT + plotH - (plotH * g) / maxV;
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - 6) + '" y2="' + y +
        '" stroke="' + C_GRID + '" stroke-width="1"/>';
      grid += '<text x="' + (padL - 7) + '" y="' + (y + 3.5) +
        '" text-anchor="end" font-size="9.5" fill="' + C_AXIS + '">' + g + '层</text>';
    }

    const pts = data.map(function (d, i) {
      return {
        x: padL + slot * i,
        y: padT + plotH - (plotH * d.level) / maxV,
        d: d
      };
    });

    const poly = pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');

    let dots = '';
    let labels = '';
    pts.forEach(function (p) {
      dots += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) +
        '" r="3.8" fill="#FFFFFF" stroke="' + C_GOLD + '" stroke-width="2.4"/>';
      labels += '<text x="' + p.x.toFixed(1) + '" y="' + (H - 9) +
        '" text-anchor="middle" font-size="10" fill="' + C_AXIS + '">' +
        String(p.d.year).slice(2) + '</text>';
    });

    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' +
      grid +
      '<polyline points="' + poly + '" fill="none" stroke="' + C_GOLD +
      '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + labels + '</svg>';
  }

  function renderTrends() {
    const t = global.TREND_DATA || {};
    const box = document.getElementById('sp-trends');
    if (!box) return;

    /* 每层的定义 —— 让"1/2/3 层"这个尺度可被学生自己读懂 */
    const levelDefs = (t.levelDefs || []).map(function (d) {
      return '<div class="leveldef">' +
        '<div class="leveldef-tag">' + esc(d.level) + '层</div>' +
        '<div class="leveldef-body">' +
          '<div class="leveldef-name">' + esc(d.name) + '</div>' +
          '<div class="leveldef-desc">' + esc(d.desc) + '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    const insights = (t.insights || []).map(function (x) {
      return (
        '<div class="insight">' +
          '<div class="insight-title">' + esc(x.title) + '</div>' +
          '<div class="insight-desc">' + esc(x.desc) + '</div>' +
        '</div>'
      );
    }).join('');

    box.innerHTML =
      '<div class="card">' +
        '<div class="card-title" style="margin-bottom:8px">📈 主题分布（2020-2026）</div>' +
        barChart(t.themeDistribution || []) +
        '<div class="chart-legend">' +
          '<span class="legend-item"><span class="legend-dot" style="background:' + C_GOLD + '"></span>已考主题</span>' +
          '<span class="legend-item"><span class="legend-dot" style="background:' + C_EMPTY + '"></span>未考主题</span>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-title" style="margin-bottom:8px">📈 思辨层次变化趋势</div>' +
        lineChart(t.difficultyTrend || []) +
        '<div class="leveldefs">' + levelDefs + '</div>' +
        (t.levelDefsNote ? '<div class="leveldef-note">' + esc(t.levelDefsNote) + '</div>' : '') +
      '</div>' +

      '<div class="section-title">规律洞察</div>' +
      insights +
      '<div class="card" style="background:var(--info-soft);border-color:var(--info-line)">' +
        '<div class="card-title" style="margin-bottom:8px">🔭 后续备考方向</div>' +
        '<div class="card-sub">' + esc(t.outlook || '') + '</div>' +
      '</div>' +

      renderExamPitfalls();
  }

  /* ============================================================
     阅卷老师手记 —— 评分标准页 / 出题规律页的新增板块
     数据全部来自 data/scoring.js，按武汉七类文口径整理
     ============================================================ */

  /** 六 · 阅卷三步：先定类，再定档 */
  function renderGradingFlow(g) {
    if (!g) return '';
    const steps = (g.steps || []).map(function (x) {
      return '<div class="grade-step">' +
        '<div class="g-no">' + esc(x.no) + '</div>' +
        '<div class="g-main">' +
          '<div class="g-name">' + esc(x.name) + '</div>' +
          '<div class="g-q">' + esc(x.question) + '</div>' +
          '<div class="g-rule">' + esc(x.rule) + '</div>' +
          '<div class="g-out">' + esc(x.result) + '</div>' +
        '</div>' +
      '</div>';
    }).join('');
    return '<div class="section-title">六 · ' + esc(g.title) + '</div>' +
      '<div class="card">' +
        '<div class="card-sub" style="margin-bottom:10px">' + esc(g.desc) + '</div>' +
        '<div class="grade-flow">' + steps + '</div>' +
        (g.warning ? '<div class="kit-tip" style="margin-top:10px">⚠️ ' + esc(g.warning) + '</div>' : '') +
      '</div>';
  }

  /** 七 · 支撑判据清单 */
  function renderSupportChecklist(c) {
    if (!c) return '';
    const chain = (c.chain || []).map(function (x, i) {
      return '<div class="chain-item">' +
        '<div class="c-k">' + (i + 1) + '. ' + esc(x.k) + '</div>' +
        '<div class="c-q">' + esc(x.q) + '</div>' +
      '</div>';
    }).join('');

    function sig(title, arr, color) {
      if (!arr || !arr.length) return '';
      return '<div class="block" style="margin-top:10px">' +
        '<div class="block-label" style="color:' + color + '">' + esc(title) + '</div>' +
        '<ul class="sig-list">' +
          arr.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
        '</ul>' +
      '</div>';
    }

    return '<div class="section-title">七 · ' + esc(c.title) + '</div>' +
      '<div class="card">' +
        '<div class="card-sub">' + esc(c.desc) + '</div>' +
        '<div style="margin-top:10px">' + chain + '</div>' +
        sig('支撑恰当的信号', c.good, 'var(--gold-deep)') +
        sig('支撑缺陷的信号', c.weak, 'var(--ink-2)') +
        sig('支撑错误的信号', c.bad, 'var(--red)') +
        (c.drill ? '<div class="kit-formula" style="margin-top:12px">✍️ ' + esc(c.drill) + '</div>' : '') +
      '</div>';
  }

  /** 八 · 高频失分陷阱 */
  function renderPitfalls(list) {
    if (!list || !list.length) return '';
    const rows = list.map(function (p) {
      return '<div class="insight">' +
        '<div class="insight-title">' + esc(p.title) +
          (p.level ? '<span class="pitfall-level">' + esc(p.level) + '</span>' : '') +
        '</div>' +
        '<div class="insight-desc">' + esc(p.desc) + '</div>' +
        (p.eg ? '<div class="kit-tip">例：' + esc(p.eg) + '</div>' : '') +
      '</div>';
    }).join('');
    return '<div class="section-title">八 · 高频失分陷阱（依据七年真题偏题说明）</div>' + rows;
  }

  /** 九 · 表达工具箱（默认折叠，避免评分标准页过长） */
  function renderExpressionKit(k) {
    if (!k) return '';
    const items = (k.sections || []).map(function (sec) {
      let body = '';
      if (sec.steps && sec.steps.length) {
        body += '<ol class="kit-steps">' +
          sec.steps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
        '</ol>';
      }
      if (sec.words && sec.words.length) {
        body += '<div style="margin-top:8px">' + sec.words.map(function (w) {
          return '<span class="word-chip"><b>' + esc(w.w) + '</b>' +
            '<span>← ' + esc(w.old) + '</span></span>';
        }).join('') + '</div>';
      }
      if (sec.formula) body += '<div class="kit-formula">' + esc(sec.formula) + '</div>';
      if (sec.tip) body += '<div class="kit-tip">💡 ' + esc(sec.tip) + '</div>';
      return '<details class="kit">' +
        '<summary>' + esc(sec.name) +
          (sec.tag ? '<span class="kit-tag">' + esc(sec.tag) + '</span>' : '') +
        '</summary>' +
        '<div class="kit-body">' + body + '</div>' +
      '</details>';
    }).join('');
    return '<div class="section-title">九 · ' + esc(k.title) + '</div>' +
      '<div class="card" style="margin-bottom:10px"><div class="card-sub">' + esc(k.note) + '</div></div>' +
      items;
  }

  /** 出题规律页：逐年列出真题里的高频偏题说明（数据来自 data/exams.js） */
  function renderExamPitfalls() {
    const exams = (global.Store && typeof global.Store.getExams === 'function')
      ? global.Store.getExams() : (global.SEED_EXAMS || []);
    const list = exams.slice().sort(function (a, b) { return b.year - a.year; });
    if (!list.length) return '';
    const items = list.map(function (e) {
      const errs = e.commonErrors || [];
      if (!errs.length) return '';
      return '<details class="kit">' +
        '<summary>' + esc(e.year) + ' 年 · ' + esc(e.theme || '材料作文') +
          '<span class="kit-tag">' + errs.length + ' 条</span></summary>' +
        '<div class="kit-body"><ul class="sig-list">' +
          errs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
        '</ul></div>' +
      '</details>';
    }).join('');
    return '<div class="section-title">历年高频偏题（真题原文）</div>' + items;
  }

  /* ============================================================
     评分标准
     ============================================================ */

  function renderScoring() {
    const box = document.getElementById('sp-scoring');
    if (!box) return;
    const s = Store.getScoring();

    const rows = (s.levels || []).map(function (l) {
      return (
        '<tr>' +
          '<td class="lv">' + esc(l.level) +
            (l.tier && l.tier !== '—' ? '<br><span style="color:var(--ink-3);font-size:11px">' + esc(l.tier) + '</span>' : '') +
          '</td>' +
          '<td class="sc">' + esc(l.score) + '</td>' +
          '<td>' + esc(l.meaning) + '<br>' + esc(l.support) + '</td>' +
          '<td>' + esc(l.expression) + '</td>' +
        '</tr>'
      );
    }).join('');

    const meaningLevels = (s.meaning && s.meaning.levels || []).map(function (m) {
      return '<div class="block"><div class="block-label" style="color:var(--gold)">' + esc(m.level) + '</div>' +
        '<div class="block-text" style="font-size:13px">' + esc(m.desc) + '</div></div>';
    }).join('');

    const supportLevels = (s.support && s.support.levels || []).map(function (m) {
      return '<div class="block"><div class="block-label" style="color:var(--gold)">' + esc(m.level) + '</div>' +
        '<div class="block-text" style="font-size:13px">' + esc(m.desc) + '</div></div>';
    }).join('');

    box.innerHTML =
      '<div class="card">' +
        '<div class="card-title" style="margin-bottom:8px">评分逻辑</div>' +
        '<div class="card-sub">' + esc(s.summary || '') + '</div>' +
      '</div>' +

      '<div class="section-title">一 · 题意的界定</div>' +
      '<div class="card"><div class="card-sub" style="margin-bottom:10px">' + esc(s.meaning && s.meaning.desc || '') + '</div>' +
        meaningLevels + '</div>' +

      '<div class="section-title">二 · 题意支撑的界定</div>' +
      '<div class="card"><div class="card-sub" style="margin-bottom:10px">' + esc(s.support && s.support.desc || '') + '</div>' +
        supportLevels + '</div>' +

      '<div class="section-title">三 · 表达的界定</div>' +
      '<div class="card">' +
        (s.expression && s.expression.levels || []).map(function (e) {
          return '<div class="block"><div class="block-label" style="color:var(--gold)">' + esc(e.level) + '</div>' +
            '<div class="block-text" style="font-size:13px">' + esc(e.desc) + '</div></div>';
        }).join('') +
      '</div>' +

      '<div class="section-title">四 · 七类文评分量表（总分 ' + esc(s.total) + ' 分）</div>' +
      '<div class="card" style="padding:8px 10px">' +
        '<table class="score-table">' +
          '<thead><tr><th>类别</th><th>得分</th><th>题意 / 支撑</th><th>表达</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>' +

      '<div class="section-title">五 · 特殊情况</div>' +
      '<div class="card">' +
        (s.specialNotes || []).map(function (n) {
          return '<div class="card-sub" style="margin-bottom:8px">· ' + esc(n) + '</div>';
        }).join('') +
      '</div>' +

      renderGradingFlow(s.gradingFlow) +
      renderSupportChecklist(s.supportChecklist) +
      renderPitfalls(s.pitfalls) +
      renderExpressionKit(s.expressionKit);
  }

  /* ============================================================
     历年真题
     ============================================================ */

  function renderYears() {
    const box = document.getElementById('sp-years');
    if (!box) return;
    const exams = Store.getExams();

    box.innerHTML = exams.map(function (e) {
      const stars = '★'.repeat(e.difficulty) + '☆'.repeat(3 - e.difficulty);
      const faved = Store.isCollected('exams', e.id);
      return (
        '<div class="year-card" data-year="' + esc(e.id) + '">' +
          '<div class="year-head">' +
            '<span class="year-num">' + e.year + '</span>' +
            '<span class="tag">' + esc(e.theme) + '</span>' +
            '<span class="stars">' + stars + '</span>' +
            '<span style="margin-left:auto;font-size:15px;color:' + (faved ? 'var(--gold)' : 'var(--ink-3)') + '">' +
              (faved ? '★' : '☆') + '</span>' +
          '</div>' +
          '<div class="year-core">' + esc(e.coreMeaning) + '</div>' +
          '<div class="card-meta">查看原题与逐层分析 ›</div>' +
        '</div>'
      );
    }).join('');
  }

  function onBodyClick(e) {
    const card = e.target.closest('[data-year]');
    if (!card) return;
    openExamPage(card.getAttribute('data-year'));
  }

  /* ============================================================
     真题详情页（全屏 · 上下堆叠：01 原题 / 02 分析）
     ============================================================ */

  function bindExamPage() {
    const back = document.getElementById('exam-back');
    const fav = document.getElementById('exam-fav');
    const train = document.getElementById('exam-train');
    if (!back) return;

    back.addEventListener('click', closeExamPage);

    fav.addEventListener('click', function () {
      if (!currentExam) return;
      const added = Store.toggleCollection('exams', {
        id: currentExam.id,
        type: 'exams',
        title: currentExam.year + '年 · 武汉中考',
        sub: currentExam.coreMeaning,
        payload: { id: currentExam.id, year: currentExam.year }
      });
      setFavState(added);
      UI.toast(added ? '已收藏这道真题' : '已取消收藏');
      renderYears();
    });

    train.addEventListener('click', function () {
      if (!currentExam) return;
      const exam = currentExam;
      closeExamPage();
      setTimeout(function () {
        App.switchTab('brain');
        setTimeout(function () { BrainPage.__openExam(exam); }, 380);
      }, 260);
    });
  }

  function setFavState(on) {
    const fav = document.getElementById('exam-fav');
    if (!fav) return;
    fav.textContent = on ? '★' : '☆';
    fav.classList.toggle('on', !!on);
  }

  function openExamPage(id) {
    const e = Store.getExam(id);
    if (!e) return;
    currentExam = e;

    const page = document.getElementById('exam-page');
    const body = document.getElementById('exam-body');
    if (!page || !body) return;

    const stars = '★'.repeat(e.difficulty) + '☆'.repeat(3 - e.difficulty);

    /* ---------- 01 原题 ---------- */
    const original =
      '<div class="exam-sec">' +
        '<span class="exam-sec-num">01</span>' +
        '<span class="exam-sec-name">原题</span>' +
        '<span class="exam-sec-line"></span>' +
      '</div>' +
      '<div class="exam-h">材料原文</div>' +
      '<div class="exam-paper">' + escNl(e.material) + '</div>' +
      '<div class="exam-h">写作要求</div>' +
      '<div class="exam-req">' + esc(e.requirement) + '</div>';

    /* ---------- 02 分析 ---------- */
    const levels = ['level1', 'level2', 'level3'].map(function (k, i) {
      const lv = e.thinkingLevels && e.thinkingLevels[k];
      if (!lv) return '';
      return (
        '<div class="exam-level">' +
          '<div class="exam-level-no">' + (i + 1) + '</div>' +
          '<div class="exam-level-body">' +
            '<div class="exam-level-name">' + esc(lv.name) + '</div>' +
            '<div class="exam-level-desc">' + esc(lv.description) + '</div>' +
            (lv.example ? '<div class="exam-level-eg">' + esc(lv.example) + '</div>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');

    const schemes = (e.schemes || []).map(function (sc) {
      const mats = (sc.materials || []).map(function (m) {
        return '<div class="exam-mat">' +
          '<div class="exam-mat-title">' + esc(m.title) + '</div>' +
          '<div class="exam-mat-use">' + esc(m.usage) + '</div>' +
        '</div>';
      }).join('');
      return (
        '<div class="exam-scheme">' +
          '<div class="exam-scheme-head">' +
            '<span class="exam-scheme-name">' + esc(sc.name) + '</span>' +
            (sc.level ? '<span class="exam-scheme-lv">' + esc(sc.level) + '</span>' : '') +
          '</div>' +
          '<div class="exam-scheme-thesis">' + esc(sc.thesis) + '</div>' +
          mats +
        '</div>'
      );
    }).join('');

    const errors = (e.commonErrors || []).map(function (x) {
      return '<div class="exam-err">' +
        '<span class="exam-err-mark">✕</span><span>' + esc(x) + '</span>' +
      '</div>';
    }).join('');

    const analysis =
      '<div class="exam-sec">' +
        '<span class="exam-sec-num">02</span>' +
        '<span class="exam-sec-name">分析</span>' +
        '<span class="exam-sec-line"></span>' +
      '</div>' +
      '<div class="exam-h">题意正解（整体语意）</div>' +
      '<div class="exam-core">' + esc(e.coreMeaning) + '</div>' +
      '<div class="exam-h">思辨层次：这道题能写到第几层</div>' +
      '<div class="exam-levels">' + levels + '</div>' +
      '<div class="exam-h">三套立意方案</div>' + schemes +
      '<div class="exam-h">常见偏题方向</div>' + errors;

    body.innerHTML =
      '<div class="exam-hero">' +
        '<div class="exam-kicker">' + e.year + ' · 武汉中考真题</div>' +
        '<h1 class="exam-title">' + esc(e.theme) + '</h1>' +
        '<div class="exam-sub">材料作文 · 依据整体语意立意 · <span class="stars">' + stars + '</span></div>' +
      '</div>' +
      original +
      analysis;

    const head = document.getElementById('exam-head-title');
    if (head) head.textContent = e.year + ' 年 · 武汉中考';

    setFavState(Store.isCollected('exams', e.id));

    body.scrollTop = 0;
    requestAnimationFrame(function () { page.classList.add('show'); });
  }

  function closeExamPage() {
    const page = document.getElementById('exam-page');
    if (page) page.classList.remove('show');
  }

  global.IntelPage = {
    init: init,
    onEnter: onEnter
  };
})(window);
