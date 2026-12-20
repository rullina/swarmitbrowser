"use strict";
(() => {
  if (window !== window.top) return;

  function isLoginPage() {
    const paths = POLKA_LOGIN_ROUTES[location.hostname] || [];
    return location.protocol === "https:" && !location.port &&
      paths.some(path => location.pathname === path || location.pathname.startsWith(path + "/"));
  }

  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "closed" });
  const css = new CSSStyleSheet();
  css.replaceSync(`
    :host { all: initial; position: fixed; right: 18px; bottom: 18px; z-index: 2147483646; }
    .box { display: grid; gap: 7px; max-width: min(270px, calc(100vw - 36px));
      padding: 10px; border: 1px solid #ddd; border-radius: 12px; background: #fff;
      color: #181818; box-shadow: 0 6px 24px #0002; font: 13px/1.35 system-ui, sans-serif; }
    button { padding: 9px 12px; border: 0; border-radius: 7px;
      background: #182124; color: #fff; cursor: pointer; font: inherit; font-weight: 600; }
    button:disabled { opacity: .65; cursor: wait; }
    [hidden] { display: none; }
  `);
  shadow.adoptedStyleSheets = [css];
  const box = document.createElement("div");
  box.className = "box";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Скопировать код 2FA";
  const status = document.createElement("div");
  status.setAttribute("role", "status");
  status.hidden = true;
  box.append(copy, status);
  shadow.append(box);

  function sync() {
    if (!isLoginPage()) {
      host.remove();
      status.hidden = true;
    } else if (!host.isConnected && document.body) {
      document.body.append(host);
    }
  }

  copy.addEventListener("click", async event => {
    if (!event.isTrusted || !isLoginPage() || document.hidden || !document.hasFocus()) return;
    const page = location.origin + location.pathname;
    copy.disabled = true;
    status.hidden = true;
    try {
      const response = await chrome.runtime.sendMessage({type: "polka_login_totp"});
      if (!isLoginPage() || page !== location.origin + location.pathname || document.hidden || !document.hasFocus()) return;
      if (response?.status === "missing") {
        status.textContent = "В сейфе этого профиля нет ключа 2FA для ChatGPT.";
      } else if (response?.status === "ambiguous") {
        status.textContent = "В сейфе несколько ключей ChatGPT. Выберите запись в менеджере.";
      } else {
        if (response?.status !== "ready" || !/^\d{6}$/.test(response.code)) throw Error();
        await navigator.clipboard.writeText(response.code);
        status.textContent = "Код скопирован";
      }
      status.hidden = false;
    } catch {
      if (isLoginPage() && page === location.origin + location.pathname) {
        status.textContent = "Код недоступен. Проверьте, что менеджер открыт и расширение подключено.";
        status.hidden = false;
      }
    } finally {
      copy.disabled = false;
    }
  });

  sync();
  window.addEventListener("popstate", sync);
  window.addEventListener("pageshow", sync);
  // Auth pages can replace history state without a navigation event.
  setInterval(sync, 300);
})();
