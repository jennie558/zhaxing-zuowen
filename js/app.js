/**
 * App —— 启动与总调度
 * 负责：数据层初始化、账号登录门禁、各页面初始化、Tab 切换、全局设置
 *
 * 启动流程：
 *   boot() → Store.init()（公共内容）
 *          → 已登录？ enterApp() : showGate()
 *   enterApp() → Store.init()（当前账号数据）→ 页面首次初始化 → 进入主界面
 */

(function (global) {
  'use strict';

  const PAGES = {
    brain: { page: BrainPage, el: 'page-brain' },
    qbank: { page: QuestionBankPage, el: 'page-qbank' },
    materials: { page: MaterialsPage, el: 'page-materials' },
    essays: { page: EssaysPage, el: 'page-essays' },
    intel: { page: IntelPage, el: 'page-intel' }
  };

  let current = 'brain';
  let started = false;   // 页面是否已初始化过（事件只绑一次）

  function switchTab(name) {
    if (!PAGES[name]) return;
    current = name;

    Object.keys(PAGES).forEach(function (k) {
      const el = document.getElementById(PAGES[k].el);
      if (el) el.classList.toggle('active', k === name);
    });

    // 手机端底部 TabBar 与桌面端左侧导航同步高亮
    document.querySelectorAll('.tabbar .tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('.sidebar .side-item').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-tab') === name);
    });

    const p = PAGES[name].page;
    if (p && typeof p.onEnter === 'function') {
      try {
        p.onEnter();
      } catch (e) {
        console.error('[' + name + '] onEnter 出错：', e);
      }
    }
  }

  /* ============================================================
     账号：登录门禁 / 切换 / 退出
     ============================================================ */

  /** 同步侧栏底部的账号显示 */
  function syncAccountUI() {
    const u = Auth.current();
    const nameEl = document.getElementById('side-uname');
    const avEl = document.getElementById('side-avatar');
    if (nameEl) nameEl.textContent = u ? u.name : '未登录';
    if (avEl) avEl.textContent = u ? u.name.slice(0, 1) : '·';
  }

  function showGate() {
    const gate = document.getElementById('auth-gate');
    if (!gate) return;
    gate.hidden = false;
    renderExistingUsers();
    setTimeout(function () {
      const inp = document.getElementById('auth-name');
      if (inp) inp.focus();
    }, 120);
  }

  function hideGate() {
    const gate = document.getElementById('auth-gate');
    if (gate) gate.hidden = true;
  }

  /** 登录页列出本机已有账号，点一下即可一键进入 */
  function renderExistingUsers() {
    const box = document.getElementById('auth-existing');
    if (!box) return;
    const users = Auth.list();
    if (!users.length) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML =
      '<div class="auth-existing-label">本机已有账号</div>' +
      '<div class="auth-existing-row">' +
        users.map(function (u) {
          return '<button class="auth-user-chip" data-uid="' + u.id + '" type="button">' +
            '<span class="auth-user-avatar">' + UI.esc(u.name.slice(0, 1)) + '</span>' +
            '<span class="auth-user-name">' + UI.esc(u.name) + '</span>' +
          '</button>';
        }).join('') +
      '</div>';
  }

  function doSignIn(name) {
    const errEl = document.getElementById('auth-error');
    const res = Auth.signIn(name);
    if (!res.ok) {
      if (errEl) errEl.textContent = res.error || '登录失败';
      return;
    }
    if (errEl) errEl.textContent = '';
    enterApp();
    UI.toast(res.created ? '账号已创建，欢迎 ' + res.user.name : '欢迎回来，' + res.user.name);
  }

  /** 进入主界面（登录成功 / 切换账号后调用） */
  function enterApp() {
    Store.init();      // 初始化当前账号的私有数据
    hideGate();
    startApp();
    syncAccountUI();
  }

  function signOut() {
    Auth.signOut();
    started = false;   // 下次登录重新绑页面（数据已换，onEnter 会重渲染）
    syncAccountUI();
    showGate();
  }

  function showAccountPanel() {
    const u = Auth.current();
    const users = Auth.list();
    const others = users.filter(function (x) { return !u || x.id !== u.id; });

    UI.sheet({
      title: '账号',
      html:
        '<div class="card" style="margin-bottom:14px">' +
          '<div class="card-sub" style="margin-bottom:6px">当前账号</div>' +
          '<div class="acct-current">' +
            '<span class="acct-avatar">' + (u ? UI.esc(u.name.slice(0, 1)) : '·') + '</span>' +
            '<span class="acct-name">' + (u ? UI.esc(u.name) : '未登录') + '</span>' +
          '</div>' +
          '<div class="card-meta" style="margin-top:8px">' +
            (u ? '本机共 ' + users.length + ' 个账号 · 你的数据只有自己可见' : '') +
          '</div>' +
        '</div>' +

        (others.length
          ? '<div class="section-title">切换账号</div>' +
            '<div class="acct-list">' +
              others.map(function (x) {
                return '<button class="acct-item" type="button" data-switch="' + x.id + '">' +
                  '<span class="acct-avatar">' + UI.esc(x.name.slice(0, 1)) + '</span>' +
                  '<span class="acct-name">' + UI.esc(x.name) + '</span>' +
                  '<span class="acct-go">切换 ›</span>' +
                '</button>';
              }).join('') +
            '</div>'
          : '') +

        '<div style="height:10px"></div>' +
        '<button class="btn btn-ghost btn-block btn-sm" id="acct-new">+ 新建 / 换一个账号</button>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn-ghost btn-block btn-sm" id="acct-logout" style="color:var(--danger)">退出登录</button>',

      onOpen: function (body) {
        body.addEventListener('click', function (e) {
          const sw = e.target.closest('[data-switch]');
          if (!sw) return;
          const r = Auth.switchTo(sw.getAttribute('data-switch'));
          if (r.ok) {
            UI.closeSheet();
            enterApp();
            UI.toast('已切换到 ' + r.user.name);
          }
        });

        body.querySelector('#acct-new').addEventListener('click', function () {
          UI.closeSheet();
          signOut();
          const inp = document.getElementById('auth-name');
          if (inp) { inp.value = ''; inp.focus(); }
        });

        body.querySelector('#acct-logout').addEventListener('click', function () {
          UI.closeSheet();
          signOut();
        });
      }
    });
  }

  /** 登录页交互绑定（只绑一次） */
  function bindGate() {
    const inp = document.getElementById('auth-name');
    const go = document.getElementById('auth-go');
    const box = document.getElementById('auth-existing');

    function submit() { doSignIn(inp ? inp.value : ''); }

    if (go) go.addEventListener('click', submit);
    if (inp) {
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
      });
    }
    if (box) {
      box.addEventListener('click', function (e) {
        const chip = e.target.closest('[data-uid]');
        if (!chip) return;
        const r = Auth.switchTo(chip.getAttribute('data-uid'));
        if (r.ok) {
          enterApp();
          UI.toast('欢迎回来，' + r.user.name);
        }
      });
    }
  }

  /* ============================================================
     设置面板
     ============================================================ */

  function showSettings(focusKey) {
    const key = AIProvider.getKey();
    const settings = Store.getSettings();
    const u = Auth.current();

    UI.sheet({
      title: '设置',
      html:
        '<div class="section-title">账号</div>' +
        '<div class="card">' +
          '<div class="card-sub" style="margin-bottom:10px">' +
            '当前账号：<b>' + (u ? UI.esc(u.name) : '未登录') + '</b><br>' +
            '你录入的素材、作文与训练记录，只有自己能看到；默认内容所有人可见。' +
          '</div>' +
          '<button class="btn btn-ghost btn-block btn-sm" id="s-account">切换账号 / 退出登录</button>' +
        '</div>' +

        '<div class="section-title">AI 增强（可选）</div>' +
        '<div class="card">' +
          '<div class="card-sub" style="margin-bottom:10px">' +
            '未配置时，审题评价由<b>本地规则引擎</b>提供，完全离线可用。<br>' +
            '配置 DeepSeek Key 后，会在本地结果之外<b>异步叠加</b>一层大模型精评。' +
          '</div>' +
          '<div class="field">' +
            '<label class="field-label">DeepSeek API Key</label>' +
            '<input class="input" id="s-key" type="password" placeholder="sk-..." value="' + UI.esc(key) + '">' +
          '</div>' +
          '<div class="card-meta" style="margin-bottom:12px">' +
            '当前状态：<span style="color:' + (key ? 'var(--gold)' : 'var(--text-3)') + '">' +
            (key ? '● 已填写（是否有效需实际调用才知道）' : '○ 未配置，使用本地引擎') + '</span>' +
            (key ? '<br>填了 Key 不等于能用——如果 Key 无效，对话苏格会提示"Key 无效"。' : '') +
          '</div>' +
          '<button class="btn btn-primary btn-block btn-sm" id="s-savekey">保存 Key</button>' +
          (key ? '<div style="height:8px"></div><button class="btn btn-ghost btn-block btn-sm" id="s-clearkey">清除 Key</button>' : '') +
        '</div>' +

        '<div class="section-title">训练设置</div>' +
        '<div class="card">' +
          '<div class="field">' +
            '<label class="field-label">每日目标次数</label>' +
            '<input class="input" id="s-goal" type="number" min="1" max="10" value="' + (settings.dailyGoal || 3) + '">' +
          '</div>' +
          '<div class="field">' +
            '<label class="field-label">审题限时（秒）</label>' +
            '<input class="input" id="s-time" type="number" min="60" max="900" step="30" value="' + (settings.timeLimit || 300) + '">' +
          '</div>' +
          '<button class="btn btn-ghost btn-block btn-sm" id="s-saveset">保存训练设置</button>' +
        '</div>' +

        '<div class="section-title">数据</div>' +
        '<div class="card">' +
          '<div class="card-sub" style="margin-bottom:10px">' +
            '当前账号的数据保存在本机浏览器（localStorage），不会上传。' +
            '清除浏览器数据会一并清空；重置只影响<b>当前账号</b>。' +
          '</div>' +
          '<button class="btn btn-ghost btn-block btn-sm" id="s-reset" style="color:var(--danger)">重置当前账号数据</button>' +
        '</div>',

      onOpen: function (body) {
        body.querySelector('#s-account').addEventListener('click', function () {
          UI.closeSheet();
          showAccountPanel();
        });

        // 从错误提示跳过来时，直接聚焦并选中 Key 输入框，省得用户自己找
        if (focusKey) {
          const keyInput = body.querySelector('#s-key');
          if (keyInput) {
            keyInput.scrollIntoView({ block: 'center' });
            setTimeout(function () { keyInput.focus(); keyInput.select(); }, 120);
          }
        }

        const saveBtn = body.querySelector('#s-savekey');
        saveBtn.addEventListener('click', function () {
          const v = body.querySelector('#s-key').value.trim();
          if (!v) {
            AIProvider.setKey('');
            UI.closeSheet();
            UI.toast('已移除 Key');
            return;
          }
          // 先真实调用一次，当场告诉用户这把 Key 能不能用
          const oldText = saveBtn.textContent;
          saveBtn.textContent = '正在验证 Key…';
          saveBtn.disabled = true;
          AIProvider.verifyKey(v).then(function (r) {
            saveBtn.textContent = oldText;
            saveBtn.disabled = false;
            AIProvider.setKey(v);
            if (r.ok) {
              UI.closeSheet();
              UI.toast('Key 验证通过，可以使用');
            } else if (r.reason === 'INVALID_KEY') {
              UI.toast('Key 无效：请检查是否复制完整、是否已被删除');
            } else {
              UI.closeSheet();
              UI.toast('Key 已保存，但网络未能验证（' + r.reason + '）');
            }
          });
        });

        const clearBtn = body.querySelector('#s-clearkey');
        if (clearBtn) {
          clearBtn.addEventListener('click', function () {
            AIProvider.setKey('');
            UI.closeSheet();
            UI.toast('已清除 Key，回到本地引擎');
          });
        }

        body.querySelector('#s-saveset').addEventListener('click', function () {
          const g = parseInt(body.querySelector('#s-goal').value, 10);
          const t = parseInt(body.querySelector('#s-time').value, 10);
          if (g > 0) Store.setSetting('dailyGoal', g);
          if (t > 0) Store.setSetting('timeLimit', t);
          UI.closeSheet();
          UI.toast('训练设置已保存');
          if (current === 'brain') BrainPage.onEnter();
        });

        body.querySelector('#s-reset').addEventListener('click', function () {
          if (confirm('确定要清空当前账号的数据吗？训练记录、我的作文、收藏都会消失，且无法恢复。')) {
            Store.resetAll();
            UI.closeSheet();
            UI.toast('当前账号数据已重置');
            switchTab('brain');
            BrainPage.onEnter();
          }
        });
      }
    });
  }

  /* ============================================================
     启动
     ============================================================ */

  /** 首次进入主界面时初始化各页面（事件只绑一次） */
  function startApp() {
    if (!started) {
      try { BrainPage.init(); } catch (e) { console.error('BrainPage 初始化失败', e); }
      try { QuestionBankPage.init(); } catch (e) { console.error('QuestionBankPage 初始化失败', e); }
      try { MaterialsPage.init(); } catch (e) { console.error('MaterialsPage 初始化失败', e); }
      try { MaterialsPage.bindListEvents(); } catch (e) { console.error(e); }
      try { BrainPage.bindPanelEvents(); } catch (e) { console.error(e); }
      try { EssaysPage.init(); } catch (e) { console.error('EssaysPage 初始化失败', e); }
      try { IntelPage.init(); } catch (e) { console.error('IntelPage 初始化失败', e); }

      // Tab 切换（手机端底部 TabBar + 桌面端左侧导航，共用同一套逻辑）
      const tabbar = document.querySelector('.tabbar');
      if (tabbar) {
        tabbar.addEventListener('click', function (e) {
          const t = e.target.closest('[data-tab]');
          if (t) switchTab(t.getAttribute('data-tab'));
        });
      }
      const side = document.querySelector('.sidebar');
      if (side) {
        side.addEventListener('click', function (e) {
          const t = e.target.closest('[data-tab]');
          if (t) switchTab(t.getAttribute('data-tab'));
        });
      }

      // 设置入口
      const gear = document.getElementById('brain-settings');
      if (gear) gear.addEventListener('click', showSettings);

      started = true;
    }

    switchTab('brain');
  }

  function boot() {
    // 1. 公共内容（真题/评分标准）—— 未登录也可读
    Store.init();

    // 2. 账号入口
    const acctBtn = document.getElementById('side-account');
    if (acctBtn) acctBtn.addEventListener('click', showAccountPanel);
    bindGate();

    // 3. 已登录直接进主界面；否则显示登录门禁
    if (Auth.current()) {
      enterApp();
    } else {
      syncAccountUI();
      showGate();
    }
  }

  global.App = {
    switchTab: switchTab,
    showSettings: showSettings,
    showAccountPanel: showAccountPanel
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
