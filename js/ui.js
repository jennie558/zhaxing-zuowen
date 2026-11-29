/**
 * UI —— 通用交互组件（Toast / Sheet / 转义）
 * 所有页面共用，需最先加载
 */

(function (global) {
  'use strict';

  let toastEl = null;
  let toastTimer = null;

  function toast(msg, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.querySelector('.app-shell').appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, ms || 1900);
  }

  /** HTML 转义，防止内容里的尖括号破坏结构 */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** 保留换行的转义（用于材料原文、作文正文） */
  function escNl(s) {
    return esc(s).replace(/\n/g, '<br>');
  }

  let maskEl = null;
  let sheetEl = null;

  function ensureSheet() {
    if (sheetEl) return;
    const shell = document.querySelector('.app-shell');
    maskEl = document.createElement('div');
    maskEl.className = 'sheet-mask';
    maskEl.addEventListener('click', closeSheet);

    sheetEl = document.createElement('div');
    sheetEl.className = 'sheet';
    sheetEl.innerHTML =
      '<div class="sheet-head"><div class="sheet-title"></div>' +
      '<button class="icon-btn" data-close>✕</button></div>' +
      '<div class="sheet-body"></div>';

    sheetEl.querySelector('[data-close]').addEventListener('click', closeSheet);
    shell.appendChild(maskEl);
    shell.appendChild(sheetEl);
  }

  /**
   * 打开底部弹层
   * @param {Object} opt { title, html, onOpen }
   */
  function sheet(opt) {
    ensureSheet();
    sheetEl.querySelector('.sheet-title').textContent = opt.title || '';
    sheetEl.querySelector('.sheet-body').innerHTML = opt.html || '';
    requestAnimationFrame(function () {
      maskEl.classList.add('show');
      sheetEl.classList.add('show');
    });
    if (typeof opt.onOpen === 'function') {
      opt.onOpen(sheetEl.querySelector('.sheet-body'));
    }
  }

  function closeSheet() {
    if (!sheetEl) return;
    maskEl.classList.remove('show');
    sheetEl.classList.remove('show');
  }

  /** 格式化秒为 mm:ss */
  function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  global.UI = {
    toast: toast,
    esc: esc,
    escNl: escNl,
    sheet: sheet,
    closeSheet: closeSheet,
    fmtTime: fmtTime
  };
})(window);
