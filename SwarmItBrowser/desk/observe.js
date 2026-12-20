"use strict";
// Shared by the MV3 isolated world and WebView2. Only a state code leaves
// the document. Do not read messages, editor text or account details.
function createChatObserver() {
  const primary = 'button[data-composer-primary-action]';
  const stop = '[data-testid="stop-button"],[data-testid="stop-generating-button"],' +
    'button[aria-label="Stop response" i],button[aria-label*="Stop streaming" i],' +
    'button[aria-label*="Stop generating" i],button[aria-label*="Остановить генерацию" i],button[aria-label*="Остановить ответ" i]';
  const prompt = '#prompt-textarea,textarea[placeholder],[contenteditable="true"][data-placeholder],[data-composer-body] [role="textbox"]';
  const hidden = '[hidden],[inert],[aria-hidden="true"],[data-app-shell-active-page="false"],[data-transcript-hidden="true"]';
  const limit = /(?:you(?:'|’)?ve\s+reached[^.\n]{0,50}limit|reached\s+(?:your|the)\s+(?:usage\s+)?limit|usage\s+cap|rate\s+limit|limit\s+reached|too\s+many\s+requests|лимит\s+исчерпан|вы\s+достигли[^.\n]{0,24}лимита|достигнут\s+лимит|превышен\s+лимит|исчерпан[а-я]*\s+лимит)/i;
  let path, generation;
  function visible(node) {
    if (!node || node.closest(hidden) ||
        (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true}))) return false;
    const box = node.getBoundingClientRect();
    return box.width > 4 && box.height > 4 && getComputedStyle(node).visibility === 'visible';
  }
  const label = node => (node.getAttribute('aria-label') || '').trim();
  const isStop = node => /^(stop|остановить|стоп)$/i.test(label(node));
  const editor = node => node.closest('[data-codex-composer-root]') || node.closest('[data-composer-body],form');
  const reset = state => {generation = null; return state;};

  // Remember a real Stop click before React replaces the button. Never handle
  // the event or trigger a click ourselves.
  document.addEventListener('click', event => {
    if (!event.isTrusted || !generation) return;
    const button = event.target.closest?.('button');
    if (button && editor(button) === generation.editor &&
        (button.matches(stop) || (button.matches(primary) && isStop(button)))) generation.cancelled = true;
  }, {capture:true, passive:true});

  const finalSelector = '[data-turn-response="answer"] [data-final-response="true"][data-completed-response-item]';
  function latestAnswer(root, structured, baseline=false) {
    if (structured) {
      // Intermediate progress items also have data-completed-response-item.
      // An older turn must never stand in for the latest one.
      const turn = baseline ? root : [...root.querySelectorAll('[data-turn-key]')].findLast(visible);
      const final = turn && [...turn.querySelectorAll(finalSelector)].findLast(visible);
      return final?.getAttribute('data-completed-response-item');
    }
    // Classic ChatGPT shows the response actions once streaming ends.
    const last = [...root.querySelectorAll('[data-message-author-role]')].findLast(
      n => visible(n) && (!baseline || n.getAttribute('data-message-author-role') === 'assistant'));
    if (last?.getAttribute('data-message-author-role') !== 'assistant') return null;
    const turn = last.closest('article,[data-testid^="conversation-turn-"]') || last;
    if (!turn.querySelector('[data-testid="copy-turn-action-button"]') || turn.querySelector('.result-streaming')) return null;
    return last.getAttribute('data-message-id');
  }

  function waitForAnswer() {
    // React can briefly remove the button or restore Send ahead of the answer.
    // A stable Send without a new result is idle, never an unread notification.
    generation.candidate = null;
    if (!generation.waiting) generation.waiting = Date.now();
    return Date.now() - generation.waiting < 2500 ? 'generating' : reset('idle');
  }

  return function readChatActivity() {
    if (path !== location.pathname) {path = location.pathname; generation = null;}
    if (location.origin === 'https://auth.openai.com' || /^\/auth\/(login|logout)/.test(path)) return reset('login');
    if (location.origin !== 'https://chatgpt.com') return reset('open');

    const controls = [...document.querySelectorAll(primary)].filter(visible);
    const thread = controls.filter(b => b.closest('[data-composer-placement="thread"],[data-thread-find-composer]'));
    const actions = thread.length ? thread : controls;
    const stopping = actions.find(isStop) || [...document.querySelectorAll(stop)].find(visible);
    const control = stopping || (actions.length === 1 ? actions[0] : null);
    const field = !control && [...document.querySelectorAll(prompt)].find(visible);
    if (!control && !field && [...document.querySelectorAll('button,a')].some(
        b => visible(b) && /^(log\s*in|sign\s*in|войти)$/i.test((b.innerText || '').trim()))) return reset('login');

    for (const a of document.querySelectorAll('[role="alert"],[data-testid*="limit" i],[data-testid*="banner" i],.text-token-text-error,[data-testid="error-message"]')) {
      if (!visible(a) || a.closest('[data-message-author-role],[data-final-response]')) continue;
      const text = (a.innerText || '').trim().slice(0,260);
      if (limit.test(text)) return reset('limit');
      if (a.matches('.text-token-text-error,[data-testid="error-message"]') ||
          /something went wrong|error generating|network error|generation (?:failed|stopped)|response stopped|ошибк[аи]|что-то пошло не так|ответ остановлен|генерация остановлена/i.test(text))
        return reset('idle');
    }

    if (!stopping && generation?.cancelled) return reset('idle');
    if (!stopping && generation?.finished) return 'answer';
    if (!control && !field) return generation ? waitForAnswer() : 'open';
    if (!generation && !stopping) return 'idle';
    const current = control || field;
    const owner = editor(current);
    const root = current.closest('[data-mcp-app-scroll-host],[data-transcript-hidden],main') || document;
    if (stopping) {
      if (!generation || generation.editor !== owner || generation.finished || generation.candidate) {
        const structured = !!current.closest('[data-codex-composer-root]') || !!root.querySelector('[data-turn-key]');
        generation = {editor:owner, primary:current.matches(primary), structured,
          previous:latestAnswer(root, structured, true)};
      }
      generation.waiting = 0;
      return 'generating';
    }
    if (owner !== generation.editor) return reset('idle');
    if (generation.primary && (!control || !/^(send|отправить)$/i.test(label(control)))) return waitForAnswer();
    const answer = latestAnswer(root, generation.structured);
    if (!answer || answer === generation.previous) return waitForAnswer();
    if (generation.candidate && generation.candidate !== answer) return reset('idle');
    // Recheck the same result on the confirmation poll. After that it can
    // scroll out of the virtualized transcript while the badge is unread.
    generation.finished = generation.candidate === answer;
    generation.candidate = answer;
    return 'answer';
  };
}

// WebView2 executes the script afresh on every poll. Keep the closure only
// for this document, without DOM attributes, persistent storage or host IDs.
function readWebViewActivity() {
  const key = Symbol.for('swarmit.chat.observer.v1');
  if (!Object.hasOwn(document,key)) Object.defineProperty(document,key,{value:createChatObserver()});
  return document[key]();
}
