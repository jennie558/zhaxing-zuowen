/**
 * QuestionBankPage —— 审题训练库
 *
 * 用途：用「题干 + 审题立意详解」练"读懂材料整体语意"。
 * 数据来自 data/questionBank.js（358 道全国中考真题/模拟题，教辅整理）。
 *
 * 训练闭环（离线可用，不依赖 AI Key）：
 *   抽题 → 学生先自己写立意 → 提交 → 对照参考立意与完整详解 → 标记"掌握了/再练"
 *   进度按账号存 localStorage（Store.uk 分区）。
 *
 * ⚠️ 边界：详解是教辅的审题思路，非武汉官方阅卷评分理由；外地题命题口径
 *   与武汉"整体语意+七类文"不同，仅作审题思维训练，不作评分校准或高分范本。
 */
(function (global) {
  'use strict';

  const esc = UI.esc;
  const escNl = UI.escNl;
  const ALL = (global.QUESTION_BANK || []);
  const PROGRESS_KEY = function () { return (global.Store && Store.uk) ? Store.uk('qbank_progress') : 'zxx_qbank_progress'; };

  let filterTheme = '';      // '' = 全部
  let filterGenre = '';      // '' = 全部 | argumentative | narrative | both
  let filterStatus = 'all';  // all | todo | mastered | retry
  let onlyWuhan = false;

  const GENRE_NAMES = { argumentative: '议论文', narrative: '记叙文', both: '文体不限' };

  function progress() {
    try {
      return JSON.parse(localStorage.getItem(PROGRESS_KEY()) || '{}') || {};
    } catch (e) { return {}; }
  }
  function saveProgress(p) {
    localStorage.setItem(PROGRESS_KEY(), JSON.stringify(p));
  }
  function mark(id, status, myIntent) {
    const p = progress();
    const prev = p[id] || {};
    p[id] = { status: status, myIntent: myIntent || prev.myIntent || '', at: Date.now() };
    saveProgress(p);
  }

  function themes() {
    const seen = {};
    ALL.forEach(function (q) { seen[q.theme] = true; });
    return Object.keys(seen);
  }

  function filtered() {
    const p = progress();
    return ALL.filter(function (q) {
      if (filterTheme && q.theme !== filterTheme) return false;
      if (filterGenre && q.genre !== filterGenre) return false;
      if (onlyWuhan && !q.wuhan) return false;
      const st = (p[q.id] || {}).status;
      if (filterStatus === 'todo' && st) return false;
      if (filterStatus === 'mastered' && st !== 'mastered') return false;
      if (filterStatus === 'retry' && st !== 'retry') return false;
      return true;
    });
  }

  function onEnter() { render(); }

  function render() {
    const box = document.getElementById('qb-list');
    if (!box) return;
    const p = progress();
    const mastered = ALL.filter(function (q) { return (p[q.id] || {}).status === 'mastered'; }).length;
    const done = Object.keys(p).filter(function (k) { return !!p[k].status; }).length;

    document.getElementById('qb-stat').textContent = ALL.length + ' 道题 · 已练 ' + done + ' · 掌握 ' + mastered;

    // 主题筛选
    const ts = themes();
    document.getElementById('qb-themes').innerHTML =
      '<button class="qb-chip' + (!filterTheme ? ' on' : '') + '" data-theme="">全部主题</button>' +
      ts.map(function (t) {
        return '<button class="qb-chip' + (filterTheme === t ? ' on' : '') + '" data-theme="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');

    // 文体筛选
    const gb = document.getElementById('qb-genres');
    if (gb) {
      gb.innerHTML =
        '<button class="qb-chip qb-chip-sm' + (!filterGenre ? ' on' : '') + '" data-genre="">全部文体</button>' +
        [['argumentative', '议论文'], ['narrative', '记叙文'], ['both', '文体不限']].map(function (x) {
          return '<button class="qb-chip qb-chip-sm' + (filterGenre === x[0] ? ' on' : '') +
            '" data-genre="' + x[0] + '">' + x[1] + '</button>';
        }).join('');
    }

    document.getElementById('qb-status').innerHTML = [
      ['all', '全部'], ['todo', '没练过'], ['retry', '再练'], ['mastered', '已掌握']
    ].map(function (x) {
      return '<button class="qb-chip qb-chip-sm' + (filterStatus === x[0] ? ' on' : '') + '" data-status="' + x[0] + '">' + x[1] + '</button>';
    }).join('');

    const wbtn = document.getElementById('qb-wuhan');
    if (wbtn) wbtn.classList.toggle('on', onlyWuhan);

    const list = filtered();
    if (!list.length) {
      box.innerHTML = '<div class="empty"><span class="empty-icon">🔍</span>没有符合条件的题<br>换个筛选试试</div>';
      return;
    }
    box.innerHTML = list.map(function (q) {
      const st = (p[q.id] || {}).status;
      const badge = st === 'mastered'
        ? '<span class="qb-badge ok">✓ 已掌握</span>'
        : (st === 'retry' ? '<span class="qb-badge warn">↻ 再练</span>' : '');
      const brief = (q.prompt || '').replace(/\s+/g, ' ').slice(0, 72);
      return '<div class="qb-card" data-id="' + q.id + '">' +
        '<div class="qb-card-top">' +
          '<span class="qb-theme">' + esc(q.theme) + '</span>' +
          (q.genre && GENRE_NAMES[q.genre] ? '<span class="qb-genre">' + GENRE_NAMES[q.genre] + '</span>' : '') +
          '<span class="qb-meta">' + q.year + ' · ' + esc(q.region) + (q.wuhan ? ' · 武汉' : '') + '</span>' +
          badge +
        '</div>' +
        '<div class="qb-card-title">' + esc(q.title) + '</div>' +
        '<div class="qb-card-brief">' + esc(brief) + '…</div>' +
      '</div>';
    }).join('');
  }

  function openQuestion(id) {
    const q = ALL.filter(function (x) { return x.id === id; })[0];
    if (!q) return;
    const prev = (progress()[id] || {});

    UI.sheet({
      title: q.theme + ' · ' + q.year + (q.wuhan ? ' · 武汉题' : ''),
      html:
        '<div class="qb-detail-title">' + esc(q.title) + '</div>' +
        '<div class="qb-label">作文题目</div>' +
        '<div class="qb-prompt">' + escNl(q.prompt) + '</div>' +
        '<div class="qb-label">先自己想：你会怎么立意？（写下来再对照）</div>' +
        '<textarea class="textarea" id="qb-my" style="min-height:88px" placeholder="这道题的整体语意是什么？你的中心论点会怎么写？">' + esc(prev.myIntent || '') + '</textarea>' +
        '<div class="qb-actions">' +
          '<button class="btn btn-primary" id="qb-reveal">对照参考立意</button>' +
        '</div>' +
        '<div class="qb-reveal" id="qb-reveal-box" hidden>' +
          '<div class="qb-label">参考立意（教辅整理）</div>' +
          '<div class="qb-intent">' + escNl(q.intent || '（本题暂无审题立意段落）') + '</div>' +
          '<details class="qb-details"><summary>完整详解（审题 + 选材构思）</summary>' +
            '<div class="qb-analysis">' + escNl(q.analysis) + '</div></details>' +
          (q.essay ? '<details class="qb-details"><summary>参考范文</summary>' +
            '<div class="qb-essay">' + escNl(q.essay) + '</div></details>' : '') +
          '<div class="qb-label">这道题你掌握了吗？</div>' +
          '<div class="qb-actions">' +
            '<button class="btn" id="qb-mark-retry">↻ 还要再练</button>' +
            '<button class="btn btn-primary" id="qb-mark-ok">✓ 掌握了</button>' +
          '</div>' +
          '<div class="qb-disclaimer">详解来自教辅，是审题思路不是官方评分理由；外地题命题口径与武汉不同，仅练审题思维，勿当高分范本套用。</div>' +
        '</div>',
      onOpen: function (body) {
        const my = body.querySelector('#qb-my');
        body.querySelector('#qb-reveal').addEventListener('click', function () {
          const box = body.querySelector('#qb-reveal-box');
          box.hidden = false;
          this.textContent = '已展开 · 对照后标记掌握情况';
          this.disabled = true;
          // 自动存下学生写的立意（即使不点掌握）
          mark(id, prev.status, my.value.trim());
        });
        body.querySelector('#qb-mark-ok').addEventListener('click', function () {
          mark(id, 'mastered', my.value.trim());
          UI.toast('已标记掌握');
          UI.closeSheet(); render();
        });
        body.querySelector('#qb-mark-retry').addEventListener('click', function () {
          mark(id, 'retry', my.value.trim());
          UI.toast('已加入「再练」');
          UI.closeSheet(); render();
        });
      }
    });
  }

  function randomQuestion() {
    const list = filtered();
    if (!list.length) { UI.toast('当前筛选下没有题'); return; }
    const q = list[Math.floor(Math.random() * list.length)];
    openQuestion(q.id);
  }

  function init() {
    const listEl = document.getElementById('qb-list');
    if (!listEl) return;
    listEl.addEventListener('click', function (e) {
      const card = e.target.closest('[data-id]');
      if (card) openQuestion(card.getAttribute('data-id'));
    });
    document.getElementById('qb-themes').addEventListener('click', function (e) {
      const b = e.target.closest('[data-theme]');
      if (b) { filterTheme = b.getAttribute('data-theme'); render(); }
    });
    const genreEl = document.getElementById('qb-genres');
    if (genreEl) genreEl.addEventListener('click', function (e) {
      const b = e.target.closest('[data-genre]');
      if (b) { filterGenre = b.getAttribute('data-genre'); render(); }
    });
    document.getElementById('qb-status').addEventListener('click', function (e) {
      const b = e.target.closest('[data-status]');
      if (b) { filterStatus = b.getAttribute('data-status'); render(); }
    });
    document.getElementById('qb-wuhan').addEventListener('click', function () {
      onlyWuhan = !onlyWuhan; render();
    });
    document.getElementById('qb-random').addEventListener('click', randomQuestion);
    render();
  }

  global.QuestionBankPage = { init: init, onEnter: onEnter, render: render };
})(window);
