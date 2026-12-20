"use strict";
(() => {
  if (window !== window.top || !["chatgpt.com","auth.openai.com"].includes(location.hostname)) return;

  const LIMIT_RE = /(?:you(?:'|’)?ve\s+reached[^.\n]{0,50}limit|reached\s+(?:your|the)\s+(?:usage\s+)?limit|usage\s+cap|rate\s+limit|limit\s+reached|too\s+many\s+requests|лимит\s+исчерпан|вы\s+достигли[^.\n]{0,24}лимита|достигнут\s+лимит|превышен\s+лимит|исчерпан[а-я]*\s+лимит)/i;
  const STOP_SEL = '[data-testid="stop-button"], [data-testid="stop-generating-button"], button[aria-label="Stop response" i], button[aria-label*="Stop streaming" i], button[aria-label*="Stop generating" i], button[aria-label*="Остановить генерацию" i], button[aria-label*="Остановить ответ" i]';
  const PRIMARY = 'button[data-composer-primary-action]';
  const PROMPT_SEL = '#prompt-textarea, textarea[placeholder], [contenteditable="true"][data-placeholder], [data-composer-body] [role="textbox"]';
  let conversation = location.pathname, primaryGeneration = false;

  let lastState = "";
  let lastSent = 0;
  let wasGenerating = false;
  let unreadDone = false;
  let readTimer = null, finishTimer = null, confirmFinish = false;
  function resetGeneration() {
    wasGenerating = false;
    primaryGeneration = false;
    confirmFinish = false;
    clearTimeout(finishTimer);
    finishTimer = null;
  }

  function isVisible(el) {
    if (!el) return false;
    if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    if (el.checkVisibility && !el.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== "hidden";
  }

  function isActivelyViewing() {
    return !document.hidden && document.hasFocus();
  }

  function clearUnreadIfRead() {
    if (!unreadDone) return;
    unreadDone = false;
    if (readTimer) { clearTimeout(readTimer); readTimer = null; }
    sendIfNeeded(true);
  }

  function scheduleReadCheck() {
    if (!unreadDone || !isActivelyViewing()) {
      if (readTimer) { clearTimeout(readTimer); readTimer = null; }
      return;
    }
    if (readTimer) return;
    // Wait 1.2s of active viewing so an accidental alt-tab flash doesn't clear "Готово!"
    readTimer = setTimeout(() => {
      readTimer = null;
      if (isActivelyViewing()) clearUnreadIfRead();
    }, 1200);
  }

  function detectState() {
    const host = location.hostname.toLowerCase();
    const path = location.pathname.toLowerCase();
    if (conversation !== location.pathname) {
      resetGeneration();
      unreadDone = false;
      conversation = location.pathname;
    }

    // 1. Logged out / auth flow
    if (host === "auth.openai.com" || path.startsWith("/auth/login")) {
      resetGeneration(); unreadDone = false;
      return "login";
    }
    const promptEl = [...document.querySelectorAll(PROMPT_SEL)].find(isVisible);
    if (!isVisible(promptEl)) {
      const loginBtn = [...document.querySelectorAll("button, a")].find(
        b => isVisible(b) && /^(log\s*in|sign\s*in|войти)$/i.test((b.innerText || "").trim())
      );
      if (loginBtn) { resetGeneration(); unreadDone = false; return "login"; }
    }

    // 2. Currently generating / streaming answer
    const controls = [...document.querySelectorAll(PRIMARY)].filter(isVisible);
    const stopAction = controls.find(b=>/^(stop|остановить|стоп)$/i.test(b.getAttribute("aria-label")||""));
    const stopBtn = stopAction || [...document.querySelectorAll(STOP_SEL)].find(isVisible);
    if (stopBtn) {
      resetGeneration();
      primaryGeneration = !!stopAction;
      wasGenerating = true;
      unreadDone = false;
      if (readTimer) { clearTimeout(readTimer); readTimer = null; }
      return "generating";
    }

    // 3. Visible rate-limit alert / banner
    const alerts = document.querySelectorAll('[role="alert"], [data-testid*="limit" i], [data-testid*="banner" i], .text-token-text-error');
    for (const a of alerts) {
      if (!isVisible(a)) continue;
      const txt = (a.innerText || "").trim().slice(0, 260);
      if (txt && LIMIT_RE.test(txt)) { resetGeneration(); unreadDone = false; return "limit"; }
    }

    // 4. Transition from generating -> finished: keep "done" sticky until user reads the tab!
    if (wasGenerating) {
      if (primaryGeneration && !controls.some(b=>/^(send|отправить)$/i.test(b.getAttribute("aria-label")||""))) {
        confirmFinish=false;
        if (finishTimer) {clearTimeout(finishTimer);finishTimer=null;}
        return "generating";
      }
      // Ignore a short DOM replacement of the stop button.
      if (!confirmFinish) {
        if (!finishTimer) finishTimer = setTimeout(() => {
          finishTimer = null;
          confirmFinish = true;
          sendIfNeeded();
        }, 650);
        return "generating";
      }
      resetGeneration();
      unreadDone = true;
      scheduleReadCheck();
    }

    if (unreadDone) {
      return "done";
    }
    return "idle";
  }

  function sendIfNeeded(force = false) {
    const state = detectState();
    const now = Date.now();
    if (!force && state === lastState && now - lastSent < 25000) return;
    lastState = state;
    lastSent = now;
    const retry = () => { if (lastSent === now) lastSent = 0; };
    chrome.runtime.sendMessage({ type: "polka_chat_status", state })
      .then(reply => { if (!reply?.ok) retry(); }, retry);
  }

  // Only mark "Готово!" as read once the user switches back / focuses / interacts
  document.addEventListener("visibilitychange", () => {
    scheduleReadCheck();
    sendIfNeeded(true);
  });
  window.addEventListener("focus", () => { scheduleReadCheck(); sendIfNeeded(false); });
  window.addEventListener("blur", () => {
    if (readTimer) { clearTimeout(readTimer); readTimer = null; }
  });
  for (const evt of ["pointerdown", "keydown", "wheel"]) {
    document.addEventListener(evt, e => {
      if (e.isTrusted && unreadDone && isActivelyViewing()) clearUnreadIfRead();
    }, { capture: true, passive: true });
  }

  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; sendIfNeeded(); }, 350);
  });
  observer.observe(document.documentElement, {subtree:true, childList:true,
    attributes:true, attributeFilter:["data-testid","aria-label","aria-hidden","hidden","inert","data-composer-primary-action"]});
  sendIfNeeded(true);
  setInterval(() => sendIfNeeded(false), 3000);
})();
