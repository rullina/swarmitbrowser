"use strict";

// Shared by the extension's isolated world and the WebView2 host. Only the
// active free-text question is eligible, never a message in the transcript.
function installNameAnswer(getName) {
  if (window !== window.top || location.origin !== "https://chatgpt.com") return;
  const token = "[K01_CHAT_NAME_REQUIRED_V1]";
  const allowed = new Set([token, "Какое имя исполнителя использовать в этом чате? " + token]);
  const composer = "[data-thread-find-composer]";
  const selector = "[data-question-open=true] [data-composer-request-card]";
  const submitted = new Set();
  const seen = new WeakSet();
  let stopped = false, pending = null;

  function only(root, query) {
    const nodes = root.querySelectorAll(query);
    return nodes.length === 1 ? nodes[0] : null;
  }
  function visible(node) {
    return node && !node.closest('[hidden],[inert],[aria-hidden=true],[data-app-shell-active-page=false]') &&
      node.getClientRects().length &&
      (!node.checkVisibility || node.checkVisibility({visibilityProperty:true}));
  }
  function target() {
    const id = /^\/local\/([\w-]+)\/?$/.exec(location.pathname)?.[1];
    if (stopped || !id || submitted.has(id)) return;
    const card = only(document, selector);
    if (!visible(card)) return;
    const root = card.closest(composer);
    const conversation = root && only(root, "[data-above-composer-conversation-id]");
    if (conversation?.dataset.aboveComposerConversationId !== id) return;
    const title = only(card, '[data-markdown-text-style="inherit"]');
    const field = only(card, '[data-question-transcript] [role=textbox][contenteditable=true]');
    const button = only(card, "button[data-request-input-submit=true]");
    if (!visible(title) || !allowed.has(title.innerText.trim()) || !visible(field) || !visible(button) ||
        !field.isContentEditable || field.matches('[aria-disabled=true],[aria-readonly=true]') ||
        field.querySelector('[contenteditable=false],img,video') ||
        card.querySelector('input,textarea,[role=radio],[role=checkbox],[role=option],[aria-pressed]') ||
        [...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].some(visible)) return;
    return {id, card, field, button};
  }
  const enabled = button => !button.matches(':disabled,[aria-disabled=true]');
  const empty = t => !t.field.textContent && !t.field.innerText.trim() && !enabled(t.button);
  const same = (a,b) => a && a.id === b.id && a.card === b.card && a.field === b.field && a.button === b.button;
  async function fill(t) {
    const name = await getName();
    if (typeof name !== "string" || !name.trim() || name !== name.trim() ||
        [...name].length > 64 || /[\u0000-\u001f\u007f]/.test(name)) return;
    if (!same(target(),t) || !empty(t)) return;
    t.field.focus({preventScroll:true});
    if (document.activeElement !== t.field || !same(target(),t) || !empty(t)) return;
    // Chromium routes insertText through the editor's input handling.
    if (!document.execCommand("insertText",false,name) || t.field.innerText.trim() !== name) return;
    pending = {...t, name, expires:performance.now() + 2000};
    check();
  }
  function check() {
    const t = target();
    if (pending) {
      const p = pending;
      if (!same(t,p) || t.field.innerText.trim() !== p.name || performance.now() > p.expires) {
        pending = null;
      } else {
        if (!enabled(t.button)) return;
        pending = null;
        submitted.add(t.id); // Mark before the click, including a synchronous remount.
        t.button.click();
        return;
      }
    }
    if (!t || seen.has(t.card)) return;
    seen.add(t.card);
    if (empty(t)) fill(t).catch(() => {}); // Offline or incompatible editor: leave it to the user.
  }
  function relevant(record) {
    const element = record.target.nodeType === 1 ? record.target : record.target.parentElement;
    if (element?.closest(composer)) return true;
    return [...record.addedNodes].some(n => n.nodeType === 1 &&
      (n.matches(composer) || n.querySelector(composer)));
  }
  const observer = new MutationObserver(records => {
    if (pending || records.some(relevant)) check();
  });
  observer.observe(document, {subtree:true, childList:true, characterData:true, attributes:true,
    attributeFilter:["data-question-open","data-above-composer-conversation-id","disabled","aria-disabled",
      "hidden","aria-hidden","contenteditable"]});
  check();
  return () => { observer.disconnect(); stopped = true; pending = null; };
}
