/**
 * MaterialsPage —— 素材宝库
 *
 * 核心设计：每条素材都带 supportMeanings（可支撑题意 + 使用角度），
 * 解决"有素材不会用"——记不住不是问题，不知道往哪个角度用才是。
 */

(function (global) {
  'use strict';

  const esc = UI.esc;
  const escNl = UI.escNl;

  /* 标签体系（2026-11-14 改版）：从「题材分类」换成「立意维度」——
     学生按"这道题要写什么"来筛素材，而不是按"素材属于哪个领域"来筛。
     ⚠️ 唯一数据源是 js/ai/extractor.js 的 TAGS（本地识别词库也在那里），
        这里只做引用；下面数组是 extractor 未加载时的兜底，改标签请改 extractor.js。 */
  const TAGS = (global.Extractor && global.Extractor.TAGS && global.Extractor.TAGS.length)
    ? global.Extractor.TAGS.slice()
    : ['实践', '行动', '困境', '坚持', '毅力', '取舍', '选择',
       '理想', '责任', '独立', '尊重', '平等', '超越', '尝试'];

  /** 素材分为两大板块：事例（人物/事件/典故）与名言好句（有出处的名句） */
  const SECTIONS = [
    { kind: 'case',  name: '事例',    mark: '📖', sub: '人物 · 事件 · 典故' },
    { kind: 'quote', name: '名言好句', mark: '❝', sub: '古诗文 · 名家名句' }
  ];

  /** 老数据没有 kind 字段，一律归为「事例」 */
  function kindOf(m) {
    return m && m.kind === 'quote' ? 'quote' : 'case';
  }

  /** 从文本里嗅出《书名/篇名》，用于给用户新增的名言补出处 */
  function guessSource(text) {
    const m = String(text || '').match(/《[^》]{1,20}》/);
    return m ? m[0] : '';
  }

  /** 粗判：短、且以引号起头或带《》出处的，倾向「名言好句」 */
  function guessKind(text) {
    const s = String(text || '').trim();
    if (!s) return 'case';
    if (s.length <= 60 && /^[「『“"]/.test(s)) return 'quote';
    if (s.length <= 42 && /《[^》]+》/.test(s)) return 'quote';
    return 'case';
  }

  const state = {
    activeTags: [],
    keyword: '',
    activeKind: 'case'   // case | quote：当前展示的板块
  };

  function init() {
    renderChips();

    const search = document.getElementById('mat-search');
    search.addEventListener('input', function () {
      state.keyword = search.value.trim();
      renderList();
    });

    document.getElementById('mat-add').addEventListener('click', showAddForm);
    document.getElementById('mat-ai').addEventListener('click', showAiRec);

    renderList();
  }

  function onEnter() {
    renderList();
  }

  /* ---------- 标签筛选 ---------- */

  function renderChips() {
    const box = document.getElementById('mat-chips');
    box.innerHTML =
      '<button class="chip on" data-tag="">全部</button>' +
      TAGS.map(function (t) {
        return '<button class="chip" data-tag="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');

    box.addEventListener('click', function (e) {
      const chip = e.target.closest('[data-tag]');
      if (!chip) return;
      const tag = chip.getAttribute('data-tag');

      if (tag === '') {
        state.activeTags = [];
      } else {
        const i = state.activeTags.indexOf(tag);
        if (i >= 0) state.activeTags.splice(i, 1);
        else state.activeTags.push(tag);
      }

      // 同步高亮
      box.querySelectorAll('.chip').forEach(function (c) {
        const t = c.getAttribute('data-tag');
        const on = t === '' ? state.activeTags.length === 0 : state.activeTags.indexOf(t) >= 0;
        c.classList.toggle('on', on);
      });

      renderList();
    });
  }

  /* ---------- 列表 ---------- */

  function filtered() {
    const kw = state.keyword;
    return Store.getMaterials().filter(function (m) {
      if (state.activeTags.length) {
        const hit = state.activeTags.some(function (t) { return (m.tags || []).indexOf(t) >= 0; });
        if (!hit) return false;
      }
      if (kw) {
        const hay = (m.title + ' ' + m.summary + ' ' + m.content + ' ' +
          (m.tags || []).join(' ') + ' ' + (m.keyPhrases || []).join(' ')).toLowerCase();
        if (hay.indexOf(kw.toLowerCase()) < 0) return false;
      }
      return true;
    });
  }

  function cardHtml(m) {
    const isMine = m.sourceType === 'my';
    const isQuote = kindOf(m) === 'quote';
    const tags = (m.tags || []).map(function (t) {
      return '<span class="tag">' + esc(t) + '</span>';
    }).join('');

    return (
      '<div class="mat-card' + (isQuote ? ' mat-card-quote' : '') + '" data-id="' + esc(m.id) + '">' +
        '<div class="mat-card-head">' +
          '<div class="mat-card-title">' + esc(m.title) + '</div>' +
          '<span class="src-dot" title="' + esc(isMine ? '我的积累' : '素材库') + '">' + (isMine ? '👤' : '🤖') + '</span>' +
        '</div>' +
        '<div class="mat-card-sum">' + esc(m.summary) + '</div>' +
        '<div class="mat-card-foot">' +
          '<div class="tag-row">' + tags + '</div>' +
          '<button class="fav-btn' + (m.collected ? ' on' : '') + '" data-fav="' + esc(m.id) + '">' +
            (m.collected ? '★' : '☆') +
          '</button>' +
        '</div>' +
      '</div>'
    );
  }

  function sectionHtml(active, items) {
    const activeItems = items.filter(function (m) { return kindOf(m) === active; });
    const body = activeItems.length
      ? activeItems.map(cardHtml).join('')
      : '<div class="mat-sec-empty">这个板块暂时没有匹配的素材</div>';

    return (
      '<div class="mat-tabs">' +
        SECTIONS.map(function (sec) {
          const isActive = sec.kind === active;
          const count = items.filter(function (m) { return kindOf(m) === sec.kind; }).length;
          return (
            '<button class="mat-tab' + (isActive ? ' on' : '') + '" type="button" data-kind="' + sec.kind + '">' +
              '<span class="mat-tab-mark">' + sec.mark + '</span>' +
              '<span class="mat-tab-name">' + esc(sec.name) + '</span>' +
              '<span class="mat-tab-sub">' + esc(sec.sub) + '</span>' +
              '<span class="mat-tab-count">' + count + '</span>' +
            '</button>'
          );
        }).join('') +
      '</div>' +
      '<div class="mat-list-body">' + body + '</div>'
    );
  }

  function renderList() {
    const list = document.getElementById('mat-list');
    const items = filtered();

    if (!items.length) {
      list.innerHTML =
        '<div class="empty"><span class="empty-icon">🔍</span>' +
        '没有匹配的素材<br>换个关键词，或点击右上角 ➕ 添加一条</div>';
      // 今日推荐条
      const rec = document.getElementById('mat-rec-count');
      if (rec) rec.textContent = 0;
      return;
    }

    const activeItems = items.filter(function (m) { return kindOf(m) === state.activeKind; });
    list.innerHTML = sectionHtml(state.activeKind, items);

    // 点击切换板块
    list.querySelectorAll('.mat-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        state.activeKind = tab.getAttribute('data-kind');
        renderList();
      });
    });

    // 今日推荐条：展示当前板块命中数 / 总数
    const rec = document.getElementById('mat-rec-count');
    if (rec) rec.textContent = activeItems.length + ' / ' + items.length;
  }

  /* ---------- 收藏 ---------- */

  function bindListEvents() {
    const list = document.getElementById('mat-list');

    list.addEventListener('click', function (e) {
      const fav = e.target.closest('[data-fav]');
      if (fav) {
        e.stopPropagation();
        const id = fav.getAttribute('data-fav');
        const m = Store.getMaterial(id);
        const next = !m.collected;
        Store.updateMaterial(id, { collected: next });
        Store.toggleCollection('materials', {
          id: id,
          type: 'materials',
          title: m.title,
          sub: m.summary,
          payload: m
        });
        fav.textContent = next ? '★' : '☆';
        fav.classList.toggle('on', next);
        UI.toast(next ? '已收藏' : '已取消收藏');
        return;
      }

      const card = e.target.closest('[data-id]');
      if (card) {
        showDetail(card.getAttribute('data-id'));
      }
    });
  }

  /* ---------- 详情 ---------- */

  function showDetail(id) {
    const m = Store.getMaterial(id);
    if (!m) return;

    const meanings = (m.supportMeanings || []).map(function (sm) {
      const exam = Store.getExam(sm.examId);
      return (
        '<div class="mat-item">' +
          '<div class="mat-item-title">' + (exam ? exam.year + '年 · ' + exam.theme : esc(sm.examId)) + '</div>' +
          '<div class="mat-item-usage">' + esc(sm.usage) + '</div>' +
        '</div>'
      );
    }).join('');

    UI.sheet({
      title: '素材详情',
      html:
        '<div class="card-title" style="margin-bottom:10px">' + esc(m.title) + '</div>' +
        '<div class="tag-row" style="margin-bottom:14px">' +
          (m.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
        '</div>' +
        ((m.keyPhrases && m.keyPhrases.length)
          ? '<div class="block"><div class="block-label">关键词句</div>' +
              '<div class="tag-row">' +
                m.keyPhrases.map(function (p) { return '<span class="tag">' + esc(p) + '</span>'; }).join('') +
              '</div></div>'
          : '') +
        '<div class="block">' +
          '<div class="block-label">' + (kindOf(m) === 'quote' ? '名句原文' : '素材正文') + '</div>' +
          '<div class="material-box" style="margin-bottom:0">' + escNl(m.content) + '</div>' +
        '</div>' +
        (meanings
          ? '<div class="block"><div class="block-label">可支撑的题意 · 使用角度</div>' + meanings + '</div>'
          : '') +
        '<div class="block">' +
          '<div class="block-label">来源</div>' +
          '<div class="block-text">' + esc(m.source || '未标注') + ' · ' +
            (m.sourceType === 'my' ? '我的积累' : '素材库') + '</div>' +
        '</div>' +
        '<button class="btn btn-primary btn-block" id="mat-fav-btn">' +
          (m.collected ? '★ 取消收藏' : '☆ 收藏这条素材') +
        '</button>',
      onOpen: function (body) {
        body.querySelector('#mat-fav-btn').addEventListener('click', function () {
          const next = !Store.getMaterial(id).collected;
          Store.updateMaterial(id, { collected: next });
          Store.toggleCollection('materials', {
            id: id, type: 'materials', title: m.title, sub: m.summary, payload: m
          });
          this.textContent = next ? '★ 取消收藏' : '☆ 收藏这条素材';
          UI.toast(next ? '已收藏' : '已取消收藏');
          renderList();
        });
      }
    });
  }

  /* ---------- 添加我的素材 ---------- */

  /** 标题：取正文首句，过长则截断；名言好句本身即标题，放宽字数 */
  function deriveTitle(text, kind) {
    const limit = kind === 'quote' ? 40 : 18;
    const firstLine = String(text || '').split(/[\n。！？!?]/)[0].trim();
    const base = firstLine || String(text || '').trim();
    return base.length > limit ? base.slice(0, limit) + '…' : base;
  }

  /** 摘要：取正文开头一段 */
  function deriveSummary(text) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    return s.length > 42 ? s.slice(0, 42) + '…' : s;
  }

  function showAddForm() {
    function kpChip(p) {
      return '<span class="kp-chip">' + esc(p) +
        '<button class="kp-chip-x" type="button" data-kp="' + esc(p) + '" aria-label="删除">✕</button>' +
        '</span>';
    }

    UI.sheet({
      title: '添加我的素材',
      html:
        '<div class="field">' +
          '<label class="field-label">粘贴或输入素材</label>' +
          '<textarea class="textarea" id="f-content" ' +
            'placeholder="把看到的素材整段粘进来（也可以自己写）。关键词句和标签会自动识别，识别结果你可以随时改。"></textarea>' +
        '</div>' +

        '<div class="recog" id="f-recog">' +
          '<div class="recog-head">' +
            '<span class="recog-title"><span class="recog-dot"></span>自动识别</span>' +
            '<span class="recog-status" id="f-status"></span>' +
            '<button class="recog-refresh" id="f-refresh" type="button">↻ 重新识别</button>' +
          '</div>' +

          '<div class="recog-block">' +
            '<div class="recog-label">关键词句<span class="recog-hint">可删可加</span></div>' +
            '<div class="kp-list" id="f-kp"></div>' +
            '<button class="kp-add" id="f-kp-add" type="button">+ 添加关键词句</button>' +
            '<div class="kp-addrow" id="f-kp-addrow" hidden>' +
              '<input class="input" id="f-kp-input" placeholder="补一个关键词句，回车确认">' +
            '</div>' +
          '</div>' +

          '<div class="recog-block">' +
            '<div class="recog-label">标签<span class="recog-hint">点击切换</span></div>' +
            '<div class="tag-row" id="f-tags">' +
              TAGS.map(function (t) {
                return '<button class="chip" type="button" data-t="' + esc(t) + '">' + esc(t) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="field">' +
          '<label class="field-label">归类</label>' +
          '<div class="seg" id="f-kind">' +
            '<button class="seg-btn on" type="button" data-kind="case">事例</button>' +
            '<button class="seg-btn" type="button" data-kind="quote">名言好句</button>' +
          '</div>' +
          '<div class="seg-hint">事例＝人物 / 事件 / 典故；名言好句＝有出处的名句。识别时会自动判断，也可以手动改。</div>' +
        '</div>' +

        '<button class="btn btn-primary btn-block" id="f-save">保存素材</button>',

      onOpen: function (body) {
        const ta = body.querySelector('#f-content');
        const kpBox = body.querySelector('#f-kp');
        const tagBox = body.querySelector('#f-tags');
        const statusEl = body.querySelector('#f-status');
        const addRow = body.querySelector('#f-kp-addrow');
        const addInput = body.querySelector('#f-kp-input');
        const kindBox = body.querySelector('#f-kind');

        let kps = [];
        let picked = [];
        let kind = 'case';        // case=事例 / quote=名言好句
        let kindTouched = false;  // 用户是否手动选过归类，选过就不再自动改
        let edited = false;       // 用户是否手动改过识别结果
        let seq = 0;              // 识别请求序号，防止过期回调覆盖新结果
        let timer = null;

        function setKind(k) {
          kind = k;
          kindBox.querySelectorAll('.seg-btn').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-kind') === k);
          });
        }

        kindBox.addEventListener('click', function (e) {
          const b = e.target.closest('[data-kind]');
          if (!b) return;
          kindTouched = true;
          setKind(b.getAttribute('data-kind'));
        });

        function renderKPs() {
          if (!kps.length) {
            kpBox.innerHTML = '<span class="recog-empty">粘贴素材后，这里会出现识别出的关键词句</span>';
            return;
          }
          kpBox.innerHTML = kps.map(kpChip).join('');
        }

        function renderTags() {
          tagBox.querySelectorAll('.chip').forEach(function (c) {
            c.classList.toggle('on', picked.indexOf(c.getAttribute('data-t')) >= 0);
          });
        }

        function applyResult(res, keepIfEmpty) {
          if (!res) return;
          if (res.keyPhrases && res.keyPhrases.length) kps = res.keyPhrases.slice(0, 6);
          else if (!keepIfEmpty) kps = [];
          if (res.tags && res.tags.length) {
            picked = res.tags.filter(function (t) { return TAGS.indexOf(t) >= 0; });
          } else if (!keepIfEmpty) {
            picked = [];
          }
          renderKPs();
          renderTags();
        }

        function recognize() {
          const text = ta.value.trim();
          const my = ++seq;
          edited = false;

          if (text.length < 6) {
            kps = [];
            picked = [];
            renderKPs();
            renderTags();
            statusEl.textContent = '';
            return;
          }

          // 用户没手动选归类时，按内容自动判断「事例 / 名言好句」
          if (!kindTouched) setKind(guessKind(text));

          statusEl.textContent = '识别中…';

          AIProvider.extract(
            text,
            function onLocal(local) {
              if (my !== seq) return;
              applyResult(local, false);
              statusEl.textContent = '本地识别完成';
            },
            function onEnhanced(enh) {
              if (my !== seq || edited) return;
              applyResult(enh, true);
              statusEl.textContent = '已用大模型增强';
            },
            function onFail() {
              if (my !== seq) return;
              statusEl.textContent = '本地识别完成';
            }
          );
        }

        // 输入即识别（防抖）
        ta.addEventListener('input', function () {
          if (timer) clearTimeout(timer);
          timer = setTimeout(recognize, 450);
        });

        body.querySelector('#f-refresh').addEventListener('click', recognize);

        // 关键词句：删除
        kpBox.addEventListener('click', function (e) {
          const x = e.target.closest('[data-kp]');
          if (!x) return;
          const v = x.getAttribute('data-kp');
          kps = kps.filter(function (p) { return p !== v; });
          edited = true;
          renderKPs();
        });

        // 关键词句：添加
        function commitAdd() {
          const v = addInput.value.trim();
          if (!v) return;
          if (kps.indexOf(v) < 0) kps.push(v);
          addInput.value = '';
          edited = true;
          renderKPs();
        }
        body.querySelector('#f-kp-add').addEventListener('click', function () {
          addRow.hidden = !addRow.hidden;
          if (!addRow.hidden) addInput.focus();
        });
        addInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); commitAdd(); }
        });
        addInput.addEventListener('blur', function () {
          if (addInput.value.trim()) commitAdd();
        });

        // 标签：点击切换
        tagBox.addEventListener('click', function (e) {
          const b = e.target.closest('[data-t]');
          if (!b) return;
          const t = b.getAttribute('data-t');
          const i = picked.indexOf(t);
          if (i >= 0) picked.splice(i, 1);
          else picked.push(t);
          edited = true;
          renderTags();
        });

        // 保存
        body.querySelector('#f-save').addEventListener('click', function () {
          const content = ta.value.trim();
          if (content.length < 6) {
            UI.toast('请先粘贴或输入素材内容');
            ta.focus();
            return;
          }
          const src = kind === 'quote' ? (guessSource(content) || '我的积累') : '我的积累';
          Store.addMaterial({
            title: deriveTitle(content, kind),
            kind: kind,
            content: content,
            summary: (kind === 'quote' && src !== '我的积累' ? src + '｜' : '') + deriveSummary(content),
            source: src,
            tags: picked.length ? picked.slice() : ['成长'],
            keyPhrases: kps.slice(),
            supportMeanings: []
          });
          UI.closeSheet();
          UI.toast('素材已保存');
          renderList();
        });

        renderKPs();
        renderTags();
        setTimeout(function () { ta.focus(); }, 320);
      }
    });
  }

  /* ---------- AI 补充素材 ---------- */

  function showAiRec() {
    // 未配置大模型时，用本地策略推荐：优先推荐未收藏的、覆盖不同标签的素材
    const all = Store.getMaterials();
    const uncollected = all.filter(function (m) { return !m.collected; });
    const pool = uncollected.length >= 3 ? uncollected : all;
    const picks = [];
    const usedTags = {};
    // 尽量覆盖不同标签
    pool.forEach(function (m) {
      if (picks.length >= 3) return;
      const main = (m.tags || [])[0];
      if (usedTags[main] && picks.length < pool.length) return;
      usedTags[main] = true;
      picks.push(m);
    });
    while (picks.length < 3 && picks.length < pool.length) {
      picks.push(pool[picks.length]);
    }

    const html = picks.map(function (m) {
      return (
        '<label class="mat-card" style="display:block">' +
          '<div class="mat-card-head">' +
            '<div class="mat-card-title">' + esc(m.title) + '</div>' +
            '<input type="checkbox" class="ai-pick" value="' + esc(m.id) + '" checked>' +
          '</div>' +
          '<div class="mat-card-sum">' + esc(m.summary) + '</div>' +
          '<div class="tag-row">' + (m.tags || []).map(function (t) {
            return '<span class="tag">' + esc(t) + '</span>';
          }).join('') + '</div>' +
        '</label>'
      );
    }).join('');

    UI.sheet({
      title: '为你推荐素材',
      html:
        '<div class="card-sub" style="margin-bottom:14px">' +
          '勾选想存入的素材，点下方按钮即可加入我的收藏。' +
          (AIProvider.isConfigured()
            ? ''
            : '<br><span style="color:var(--text-3);font-size:12px">当前为本地推荐（按标签覆盖度挑选）。配置大模型 Key 后，可按题意关键词智能生成。</span>') +
        '</div>' +
        html +
        '<button class="btn btn-primary btn-block" id="ai-save">存入我的收藏</button>',
      onOpen: function (body) {
        body.querySelector('#ai-save').addEventListener('click', function () {
          const boxes = body.querySelectorAll('.ai-pick:checked');
          let n = 0;
          boxes.forEach(function (b) {
            const m = Store.getMaterial(b.value);
            if (m && !m.collected) {
              Store.updateMaterial(m.id, { collected: true });
              Store.toggleCollection('materials', {
                id: m.id, type: 'materials', title: m.title, sub: m.summary, payload: m
              });
              n++;
            }
          });
          UI.closeSheet();
          UI.toast(n ? '已收藏 ' + n + ' 条素材' : '没有新增收藏');
          renderList();
        });
      }
    });
  }

  global.MaterialsPage = {
    init: init,
    onEnter: onEnter,
    bindListEvents: bindListEvents
  };
})(window);
