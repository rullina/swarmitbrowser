"use strict";
(() => {
  if (window !== window.top || location.protocol !== "https:" || location.port || !document.body) return;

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
  const toggle = make("button", "toggle", "Вход · SWARM IT");
  const panel = make("div", "panel");
  panel.id = "swarm-it-site-credentials";
  toggle.setAttribute("aria-controls", panel.id);
  const accounts = document.createElement("select");
  accounts.setAttribute("aria-label", "Аккаунт");
  const actions = make("div", "actions");
  const login = make("button", "", "Копировать логин");
  const password = make("button", "", "Копировать пароль");
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  status.hidden = true;
  actions.append(login, password);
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
  }
  function selectAccount() {
    const entry = entries[accounts.selectedIndex];
    login.disabled = copying || !entry?.login;
    password.disabled = copying || !entry?.has_password;
  }
  accounts.onchange = () => {
    status.hidden = true;
    selectAccount();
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
    if (!force && current === page) return;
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
    if (!entries.length) return;
    accounts.replaceChildren(...entries.map(entry => new Option(
      entry.login + (entries.length > 1 ? " · " + entry.site : "")
    )));
    accounts.selectedIndex = 0;
    selectAccount();
    document.body.append(host);
  }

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
      if (!stillHere()) return;
      if (reply?.status !== "ready" || typeof reply.value !== "string") throw Error();
      await navigator.clipboard.writeText(reply.value);
      status.textContent = field === "password" ? "Пароль скопирован" : "Логин скопирован";
    } catch {
      status.textContent = "Не удалось скопировать. Повторите попытку.";
    } finally {
      copying = false;
      selectAccount();
      if (stillHere()) status.hidden = false;
    }
  }
  login.onclick = event => copy(event, "login");
  password.onclick = event => copy(event, "password");

  sync();
  window.addEventListener("pageshow", event => { if (event.persisted) sync(true); });
  document.addEventListener("visibilitychange", () => sync(true));
  // The OpenAI sign-in family can enter or leave its allowed routes in an SPA.
  if (paths.length) window.navigation?.addEventListener("navigatesuccess", () => sync());
})();
