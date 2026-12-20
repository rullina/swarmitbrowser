"use strict";
(() => {
  if (window !== window.top || !["chatgpt.com","auth.openai.com"].includes(location.hostname)) return;

  const observe = createChatObserver();
  let conversation = location.pathname;

  let lastState = "";
  let lastSent = 0;
  let wasGenerating = false;
  let unreadDone = false;
  let readTimer = null, finishTimer = null, confirmFinish = false;
  function resetGeneration() {
    wasGenerating = false;
    confirmFinish = false;
    clearTimeout(finishTimer);
    finishTimer = null;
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
    const state = observe();
    if (conversation !== location.pathname || state === "login" || state === "limit") {
      resetGeneration();
      unreadDone = false;
      conversation = location.pathname;
      if (readTimer) {clearTimeout(readTimer); readTimer = null;}
    }
    if (state === "login" || state === "limit") return state;
    if (state === "generating") {
      resetGeneration();
      wasGenerating = true;
      unreadDone = false;
      if (readTimer) {clearTimeout(readTimer); readTimer = null;}
      return state;
    }
    if (state !== "answer") resetGeneration();
    if (wasGenerating) {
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
    attributes:true, attributeFilter:["data-testid","aria-label","aria-hidden","hidden","inert","data-composer-primary-action",
      "data-final-response","data-completed-response-item","data-turn-response","data-app-shell-active-page","data-transcript-hidden"]});
  sendIfNeeded(true);
  setInterval(() => sendIfNeeded(false), 3000);
})();
