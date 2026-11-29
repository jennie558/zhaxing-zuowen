/**
 * Auth —— 账号层（开发期：本地适配器）
 *
 * 设计要点：
 * 1. 开发期用 localStorage 模拟账号，零成本、离线可测。
 *    将来接腾讯云开发 CloudBase 时，只需替换本文件内部的实现，
 *    对外接口（list / current / uid / signIn / switchTo / signOut）保持不变，
 *    Store 与各页面代码都不用动。
 * 2. 方式：仅用户名、一键切换 —— 输入昵称即登录，不存在则自动创建。
 * 3. 账号表 zxx_users 与登录态 zxx_session 是本机全局的，不按用户分区；
 *    真正的用户数据分区在 Store 层（按 uid 拼 key）。
 */

(function (global) {
  'use strict';

  const PREFIX = 'zxx_';
  const K_USERS = PREFIX + 'users';      // 账号表：[{ id, name, createdAt }]
  const K_SESSION = PREFIX + 'session';  // 当前登录账号 id
  const NAME_MAX = 16;

  /* ---------- 底层读写 ---------- */

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[Auth] 读取失败：', key, e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('[Auth] 写入失败：', key, e);
      return false;
    }
  }

  /* ---------- 账号查询 ---------- */

  function list() {
    const arr = read(K_USERS, []);
    return Array.isArray(arr) ? arr : [];
  }

  function current() {
    const id = read(K_SESSION, null);
    if (!id) return null;
    return list().filter(function (u) { return u.id === id; })[0] || null;
  }

  /** 当前账号 id；未登录返回 null */
  function uid() {
    const u = current();
    return u ? u.id : null;
  }

  /* ---------- 登录 / 切换 / 退出 ---------- */

  function validName(name) {
    const n = String(name || '').trim().replace(/\s+/g, ' ');
    if (!n) return { ok: false, error: '请输入昵称' };
    if (n.length > NAME_MAX) return { ok: false, error: '昵称最多 ' + NAME_MAX + ' 个字' };
    return { ok: true, name: n };
  }

  /**
   * 登录：昵称已存在则进入该账号，否则创建新账号并进入。
   * @returns {{ok:boolean, user?:Object, created?:boolean, error?:string}}
   */
  function signIn(name) {
    const v = validName(name);
    if (!v.ok) return v;

    const users = list();
    let user = users.filter(function (u) { return u.name === v.name; })[0];
    let created = false;

    if (!user) {
      user = {
        id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: v.name,
        createdAt: Date.now()
      };
      users.push(user);
      write(K_USERS, users);
      created = true;
    }

    write(K_SESSION, user.id);
    return { ok: true, user: user, created: created };
  }

  /** 切换到已有账号（按 id，一键切换） */
  function switchTo(id) {
    const u = list().filter(function (x) { return x.id === id; })[0];
    if (!u) return { ok: false, error: '账号不存在' };
    write(K_SESSION, u.id);
    return { ok: true, user: u };
  }

  function signOut() {
    try { localStorage.removeItem(K_SESSION); } catch (e) { /* 忽略 */ }
  }

  global.Auth = {
    list: list,
    current: current,
    uid: uid,
    signIn: signIn,
    switchTo: switchTo,
    signOut: signOut,
    NAME_MAX: NAME_MAX
  };
})(window);
