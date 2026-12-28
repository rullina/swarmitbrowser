"use strict";
(() => {
  if (window !== window.top || location.protocol !== "https:" || location.port || !document.body) return;

  const english = /^en(?:-|$)/i.test(globalThis.chrome?.i18n?.getUILanguage?.() || "");
  const label = (en, original) => english ? en : original;
  const host = document.createElement("div");
  const shadow = host.attachShadow({mode: "closed"});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { all: initial !important; position: fixed !important; right: 18px !important;
      bottom: 84px !important; z-index: 2147483646 !important; }
    button, select { font: inherit; }
    button { padding: 7px 10px; border: 1px solid #dce0e4; border-radius: 8px;
      color: #20262b; background: #fff; cursor: pointer; }
    button:hover { background: #f0f3f5; }
    button:disabled { opacity: .55; cursor: default; }
    .widget { color: #20262b; font: 13px/1.35 system-ui, sans-serif; }
    .toggle { display: block; margin-left: auto; font-weight: 650; box-shadow: 0 3px 14px #0002; }
    .panel { box-sizing: border-box; margin-top: 6px; display: grid; gap: 8px;
      width: min(294px, calc(100vw - 36px));
      padding: 10px; border: 1px solid #dce0e4; border-radius: 10px; background: #fff;
      box-shadow: 0 6px 24px #0002; }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; }
    select { width: 100%; padding: 5px; }
    [hidden] { display: none !important; }
  `);
  shadow.adoptedStyleSheets = [sheet];

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    if (tag === "button") node.type = "button";
    return node;
  };
  const widget = make("div", "widget");
  const toggle = make("button", "toggle", label("Sign in · SWARM IT", "Вход · SWARM IT"));
  const panel = make("div", "panel");
  panel.id = "swarm-it-site-credentials";
  toggle.setAttribute("aria-controls", panel.id);
  const accounts = document.createElement("select");
  accounts.setAttribute("aria-label", label("Account", "Аккаунт"));
  const actions = make("div", "actions");
  const login = make("button", "", label("Copy login", "Копировать логин"));
  const password = make("button", "", label("Copy password", "Копировать пароль"));
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  status.hidden = true;
  const fill = make("button", "", label("Fill GitHub sign-in fields", "Заполнить вход GitHub"));
  const totp = make("button", "", "2FA");
  totp.title = label("Copy current code", "Скопировать текущий код");
  let liveCode = null, nextRead = 0, reading = 0;
  actions.append(fill, login, password, totp);
  panel.append(accounts, actions, status);
  widget.append(toggle, panel);
  shadow.append(widget);

  const paths = Object.hasOwn(POLKA_LOGIN_ROUTES, location.hostname) ? POLKA_LOGIN_ROUTES[location.hostname] : [];
  let page = "", entries = [], retry, generation = 0, copying = false;
  function scope() {
    const route = paths.find(path => location.pathname === path || location.pathname.startsWith(path + "/"));
    return location.origin + (route || "/");
  }
  function expand(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    status.hidden = true;
    if (!open) clearCode();
  }
  function clearCode() {
    ++reading;
    liveCode = null;
    nextRead = 0;
    totp.textContent = "2FA";
  }
  function githubForm() {
    if (location.origin !== "https://github.com" || location.pathname !== "/login") return null;
    const password = document.querySelector('input[name="password"][type="password"]');
    const form = password?.form;
    const login = form?.elements.namedItem("login");
    if (!(login instanceof HTMLInputElement) || form.method !== "post") return null;
    try {
      if (new URL(form.action).origin !== location.origin) return null;
    } catch { return null; }
    return {login, password};
  }
  function selectAccount() {
    const entry = entries[accounts.selectedIndex];
    fill.hidden = !githubForm() || !entry?.has_password;
    fill.disabled = copying;
    totp.hidden = !entry?.has_totp || scope() === location.origin + "/";
    login.disabled = copying || !entry?.login;
    password.disabled = copying || !entry?.has_password;
  }
  accounts.onchange = event => {
    clearCode();
    status.hidden = true;
    selectAccount();
    const entry = entries[accounts.selectedIndex];
    if (event.isTrusted && entry && page === scope() && page !== location.origin + "/") {
      chrome.runtime.sendMessage({type: "polka_select_site_credential", id: entry.id}).catch(() => {});
    }
    refreshCode();
  };
  toggle.onclick = event => {
    if (event.isTrusted) expand(panel.hidden);
  };
  widget.onkeydown = event => {
    if (event.isTrusted && event.key === "Escape" && !panel.hidden) {
      expand(false);
      toggle.focus();
    }
  };
  expand(false);

  async function sync(force = false) {
    if (document.hidden) return;
    const current = scope();
    if (!force && current === page) {
      // An SPA can replace the body or render its form after the vault reply.
      if (entries.length && document.body) {
        if (!host.isConnected) document.body.append(host);
        if (location.hostname === "github.com") selectAccount();
      }
      return;
    }
    const request = ++generation;
    page = current;
    clearTimeout(retry);
    host.remove();
    entries = [];
    accounts.replaceChildren();
    expand(false);
    let reply;
    try { reply = await chrome.runtime.sendMessage({type: "polka_site_credentials"}); } catch {}
    if (generation !== request || current !== scope() || document.hidden) return;
    if (reply?.status !== "ready") {
      retry = setTimeout(() => sync(true), 15000);
      return;
    }
    entries = Array.isArray(reply.entries) ? reply.entries : [];
    if (!entries.length) { retry = setTimeout(() => sync(true), 15000); return; }
    accounts.replaceChildren(...entries.map(entry => new Option(
      entry.login + (entries.length > 1 ? " · " + entry.site : "")
    )));
    accounts.selectedIndex = Math.max(0, entries.findIndex(entry => entry.id === reply.selectedId));
    selectAccount();
    expand(current !== location.origin + "/");
    document.body?.append(host);
    refreshCode();
  }

  async function refreshCode() {
    const entry = entries[accounts.selectedIndex];
    if (totp.hidden || !entry?.has_totp || panel.hidden || document.hidden || page !== scope() || !host.isConnected) return;
    const now = Date.now();
    const seconds = Math.ceil(((liveCode?.expires || 0) * 1000 - now) / 1000);
    if (seconds > 0) {
      totp.textContent = liveCode.value + " · " + seconds + label(" s", " с");
      return;
    }
    totp.textContent = label("2FA · Refreshing…", "2FA · обновление…");
    if (now < nextRead) return;
    nextRead = now + 5000;
    const ticket = ++reading;
    try {
      const reply = await chrome.runtime.sendMessage({type: "polka_copy_site_credential", id: entry.id, field: "totp"});
      if (ticket !== reading || entry !== entries[accounts.selectedIndex] || page !== scope() || document.hidden || panel.hidden) return;
      if (reply?.status !== "ready" || !/^\d{6}$/.test(reply.value) || !(reply.expires * 1000 > Date.now())) throw Error();
      liveCode = reply;
      nextRead = 0;
      refreshCode();
    } catch { if (ticket === reading) totp.textContent = label("2FA · Retry", "2FA · повторить"); }
  }

  fill.onclick = async event => {
    const entry = entries[accounts.selectedIndex];
    if (!event.isTrusted || copying || !entry || panel.hidden || !document.hasFocus() || !githubForm()) return;
    const ticket = generation;
    copying = true;
    selectAccount();
    try {
      const reply = await chrome.runtime.sendMessage({type: "polka_copy_site_credential", id: entry.id, field: "password"});
      const fields = githubForm();
      if (!fields || generation !== ticket || entry !== entries[accounts.selectedIndex] || !document.hasFocus() || panel.hidden) return;
      if (reply?.status !== "ready" || !reply.value) throw Error();
      for (const [input, value] of [[fields.login, entry.login], [fields.password, reply.value]]) {
        input.value = value;
        input.dispatchEvent(new Event("input", {bubbles: true}));
        input.dispatchEvent(new Event("change", {bubbles: true}));
      }
      status.textContent = label("Fields filled. Confirm sign-in on GitHub.", "Поля заполнены. Подтвердите вход на GitHub.");
    } catch { status.textContent = label("Could not fill the fields. Use the copy buttons.", "Не удалось заполнить поля. Используйте кнопки копирования."); }
    finally { copying = false; selectAccount(); status.hidden = false; }
  };

  async function copy(event, field) {
    const entry = entries[accounts.selectedIndex];
    if (!event.isTrusted || !entry || copying || panel.hidden || document.hidden ||
        !document.hasFocus() || page !== scope()) return;
    const request = generation;
    const stillHere = () => request === generation && page === scope() && !document.hidden && document.hasFocus();
    copying = true;
    status.hidden = true;
    selectAccount();
    try {
      const reply = await chrome.runtime.sendMessage({type: "polka_copy_site_credential", id: entry.id, field});
      if (!stillHere() || entry !== entries[accounts.selectedIndex] || panel.hidden) return;
      if (reply?.status !== "ready" || typeof reply.value !== "string") throw Error();
      if (field === "totp" && !(reply.expires * 1000 > Date.now())) throw Error();
      await navigator.clipboard.writeText(reply.value);
      status.textContent = field === "totp" ? label("Code copied", "Код скопирован") : field === "password" ? label("Password copied", "Пароль скопирован") : label("Login copied", "Логин скопирован");
    } catch {
      status.textContent = label("Could not copy. Try again.", "Не удалось скопировать. Повторите попытку.");
    } finally {
      copying = false;
      selectAccount();
      if (stillHere()) status.hidden = false;
    }
  }
  totp.onclick = event => copy(event, "totp");
  login.onclick = event => copy(event, "login");
  password.onclick = event => copy(event, "password");

  sync();
  window.addEventListener("pageshow", event => { if (event.persisted) sync(true); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { ++generation; clearCode(); host.remove(); }
    else sync(true);
  });
  if (paths.length) setInterval(() => { sync(); refreshCode(); }, 500);
  // The OpenAI sign-in family can enter or leave its allowed routes in an SPA.
  if (paths.length) window.navigation?.addEventListener("navigatesuccess", () => sync());
})();
