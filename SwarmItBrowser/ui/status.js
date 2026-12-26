"use strict";
const statusTextEnglish = globalThis.document?.documentElement?.lang === 'en';
const statusText = (english, original) => statusTextEnglish ? english : original;
let prevChatStates = new Map();

const CHAT_META = {
  generating: { label: statusText('Generating…', 'Генерирует…'), icon: '⚡' },
  done: { label: statusText('Ready!', 'Готово!'), icon: '✅' },
  limit: { label: statusText('Limit reached!', 'Лимит!'), icon: '🔴' },
  login: { label: statusText('Sign in', 'Нужен вход'), icon: '🔑' },
  idle: { label: statusText('Available', 'Свободен'), icon: '○' },
};

function tone(normal, meme) { return state.rofl ? meme : normal; }
const FUN_LABELS = {generating:statusText('Cooking up AI slop…', 'Варит нейрослоп…'), done:statusText('Slop ready · W', 'Слоп готов · W'), limit:statusText('Limit · L', 'Лимит · L'), login:statusText('Logged out', 'Выкинуло'), idle:statusText('AFK', 'АФК')};
function chatMeta(key) {
  const item = CHAT_META[key];
  return item && state.rofl ? {...item,label:FUN_LABELS[key]} : item;
}

function chatLabel(p) {
  const {state:st,unread=0}=p.chat_status;
  const extra=unread && st!=='done' ? ' · '+chatMeta('done').label+' '+unread :
    unread>1 ? ' ×'+unread : '';
  return (chatMeta(st) || CHAT_META.idle).label + extra;
}

// Recolor the bottom honeycomb cell directly. Do not add bubbles.
function buildHoneyLogoSvg(centerFill, coreFill = '#16181a', coreText = '') {
  const core = coreText
    ? `<text x="32" y="45" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="14" font-weight="900" fill="${coreFill}">${coreText}</text>`
    : `<circle class="core-dot" cx="32" cy="40.5" r="4.2" fill="${coreFill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">`
    + `<path d="M23 11a3 3 0 0 1 1.5.4l9.5 5.5a3 3 0 0 1 1.5 2.6v11a3 3 0 0 1-1.5 2.6l-9.5 5.5a3 3 0 0 1-3 0L12 33.1a3 3 0 0 1-1.5-2.6v-11A3 3 0 0 1 12 16.9l9.5-5.5A3 3 0 0 1 23 11z" fill="#16181a"/>`
    + `<path d="M41 11a3 3 0 0 1 1.5.4l9.5 5.5a3 3 0 0 1 1.5 2.6v11a3 3 0 0 1-1.5 2.6l-9.5 5.5a3 3 0 0 1-3 0L30 33.1a3 3 0 0 1-1.5-2.6v-11A3 3 0 0 1 30 16.9l9.5-5.5A3 3 0 0 1 41 11z" fill="#ffcc1a" stroke="#16181a" stroke-width="2.4" stroke-linejoin="round"/>`
    + `<path d="M32 26.5a3 3 0 0 1 1.5.4l9.5 5.5a3 3 0 0 1 1.5 2.6v11a3 3 0 0 1-1.5 2.6l-9.5 5.5a3 3 0 0 1-3 0L21 48.6a3 3 0 0 1-1.5-2.6V35a3 3 0 0 1 1.5-2.6l9.5-5.5a3 3 0 0 1 1.5-.4z" fill="${centerFill}" stroke="#16181a" stroke-width="2.4" stroke-linejoin="round"/>`
    + core + `</svg>`;
}

function updateDynamicLogo(live) {
  const counts = { done: 0, limit: 0, login: 0, generating: 0 };
  for (const p of live) {
    const s = p.chat_status?.state;
    if (s in counts && s !== 'done') counts[s]++;
    counts.done += p.chat_status?.unread ?? Number(s==='done');
  }
  const brand = el('brandBtn');
  let topState = '';
  let fill = '#ffe44d';
  let core = '#16181a';
  let coreText = '';

  if (counts.limit) {
    topState = 'limit'; fill = '#ef4444'; core = '#ffffff';
    document.title = (statusTextEnglish ? `🔴 Limit reached (${counts.limit}) · SwarmIt Browser` : `🔴 Лимит (${counts.limit}) · SwarmIt Browser`);
  } else if (counts.done) {
    topState = 'done'; fill = '#22c55e'; core = '#ffffff';
    coreText = counts.done > 1 ? String(counts.done > 9 ? '9+' : counts.done) : '';
    document.title = (statusTextEnglish ? `(${counts.done}) Ready · SwarmIt Browser` : `(${counts.done}) Готово · SwarmIt Browser`);
  } else if (counts.login) {
    topState = 'login'; fill = '#f59e0b'; core = '#16181a';
    document.title = (statusTextEnglish ? `🔑 Sign in (${counts.login}) · SwarmIt Browser` : `🔑 Вход (${counts.login}) · SwarmIt Browser`);
  } else if (counts.generating) {
    topState = 'generating'; fill = '#3b82f6'; core = '#ffffff';
    document.title = (statusTextEnglish ? `⚡ Working (${counts.generating}) · SwarmIt Browser` : `⚡ Работает (${counts.generating}) · SwarmIt Browser`);
  } else {
    document.title = 'SwarmIt Browser';
  }

  const svg = buildHoneyLogoSvg(fill, core, coreText);
  if (brand) {
    brand.classList.remove('st-done', 'st-limit', 'st-login', 'st-generating');
    if (topState) brand.classList.add('st-' + topState);
    brand.setAttribute('aria-label', statusText('All profiles · ', 'Все профили · ') + (chatMeta(topState)?.label || statusText('Available', 'Свободен')));
    if (brand.dataset.logo !== svg) {
      brand.innerHTML = svg;
      brand.dataset.logo = svg;
    }
  }

  const link = document.querySelector('link[rel="icon"]');
  if (link) {
    const favicon = svg.replace('viewBox="0 0 64 64"', 'viewBox="8 6 48 48"');
    const href = topState ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(favicon) : '/taskbar.ico';
    if (link.getAttribute('href') !== href) link.href = href;
  }
}

function renderChatDock() {
  const live = state.profiles.filter(p => !p.archived && (p.running || p.chat_status?.state));
  updateDynamicLogo(live);
  // Fire one-shot toast on notable transitions
  for (const p of live) {
    const cur = p.chat_status?.state;
    const prev = prevChatStates.get(p.id);
    if (prev && prev !== cur) {
      if (prev === 'generating' && cur === 'done') message(`${p.name} · ${chatMeta(cur).label}`);
      else if (cur === 'limit') message((statusTextEnglish ? `🔴 ${p.name} hit the limit!` : `🔴 ${p.name} упёрся в лимит!`));
      else if (cur === 'login') message((statusTextEnglish ? `🔑 ${p.name} needs you to sign in to ChatGPT` : `🔑 ${p.name} просит вход в ChatGPT`));
    }
    prevChatStates.set(p.id, cur);
  }
  const activeIds = new Set(live.map(p => p.id));
  for (const k of [...prevChatStates.keys()]) if (!activeIds.has(k)) prevChatStates.delete(k);

  const dock = el('chatDock');
  const root = el('chatDockItems');
  dock.hidden = !live.length;
  document.body.classList.toggle('has-dock', live.length > 0);
  if (!live.length) return;

  // Sort: done & limit & generating first
  const order = { done: 0, limit: 1, generating: 2, login: 3, idle: 4 };
  live.sort((a, b) => (order[a.chat_status?.state] ?? 9) - (order[b.chat_status?.state] ?? 9) || (a.number || 0) - (b.number || 0));

  root.replaceChildren(...live.map(p => {
    const st = p.chat_status?.state || 'browser';
    const label = st === 'browser' ? statusText('Browser', 'Браузер') : chatLabel(p);
    const btn = make('button', 'chat-chip ' + st);
    btn.title = (statusTextEnglish ? `${p.name} · ${label} · Switch to profile window` : `${p.name} · ${label} · Перейти к окну профиля`);
    const face=make('span','chip-face');
    face.innerHTML=mascotSvg(p.mascot,p.color,18);
    btn.append(face, make('span', '', chatMeta(st)?.icon || '▣'), make('span', '', `${p.name} · ${label}`));
    btn.dataset.focusKey='dock-'+p.id;
    btn.onclick = () => focusProfile(p);
    return btn;
  }));
}
