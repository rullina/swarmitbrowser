"use strict";
const boardTextEnglish = globalThis.document?.documentElement?.lang === 'en';
const boardText = (english, original) => boardTextEnglish ? english : original;
// Only known host messages get translated. Never rewrite user text or stored records.
const boardMessageLabels = new Map([
  ["Нет связи с менеджером SWARM IT.", "SWARM IT manager disconnected."],
  ["Не удалось выполнить команду доски.", "Board command failed."],
  ["Введите адрес с HTTPS или HTTP.", "Enter an HTTPS or HTTP address."],
  ["Не удалось переключить режим. Проверьте связь с менеджером.", "Mode switch failed. Check the manager connection."],
  ["Не удалось обновить профили. Проверьте связь с менеджером.", "Could not refresh profiles. Check the manager connection."],
  ["Не удалось открыть окно.", "Could not open window."],
  ["Имя профиля сохранено.", "Profile name saved."],
  ["Не удалось сохранить имя профиля.", "Could not save profile name."],
  ["У профиля указан недоступный домашний адрес.", "Profile home address unavailable."],
  ["Проверьте прокси профиля.", "Check the profile proxy."],
  ["Профиль не открылся. Проверьте WebView2 и папку профиля.", "Profile failed to open. Check WebView2 and the profile folder."],
  ["Не удалось добавить файл в загрузки.", "Could not add file to downloads."],
  ["Файл перемещён, изменён или удалён.", "File moved, modified or deleted."],
  ["Файл скопирован. Вставьте его с помощью Ctrl+V.", "File copied. Paste with Ctrl+V."],
  ["Не удалось передать файл. Попробуйте ещё раз.", "File transfer failed. Try again."],
  ["Страница не загрузилась. Проверьте адрес и прокси.", "Page failed to load. Check the address and proxy."],
  ["Ошибка WebView2. Обновите страницу.", "WebView2 error. Refresh the page."],
  ["Не удалось открыть новое окно.", "Could not open a new window."],
  ["Сейф недоступен. Проверьте связь с менеджером.", "Vault unavailable. Check the manager connection."],
  ["Не удалось скопировать данные.", "Could not copy data."],
  ["Страница изменилась. Откройте вход заново.", "Page changed. Reopen sign-in."],
  ["Не удалось сохранить данные входа.", "Could not save sign-in details."],
// @full-only
  ["Данные актуальны", "Up to date"],
  ["Обновление", "Refreshing"],
  ["Последние известные данные", "Last known data"],
  ["Требуется авторизация", "Sign in required"],
  ["Источник недоступен", "Source unavailable"],
  ["Элемент не найден", "Element not found"],
  ["Расширение не подключено", "Extension disconnected"],
  ["Ошибка чтения", "Could not read data"],
  ["Смена аккаунта", "Account changed"],
  ["Введено вручную", "Entered manually"],
  ["Неделя", "Week"],
  ["5 ч", "5 h"],
  ["Очередь недоступна.", "Queue unavailable."],
  ["Не удалось прочитать страницы. Повторите выбор.", "Could not read pages. Select them again."],
// @end-full
]);
function boardMessage(text) {
  if (!boardTextEnglish || typeof text !== 'string') return text;
  if (boardMessageLabels.has(text)) return boardMessageLabels.get(text);
  return text
    .replace(/^Сочетание (.+) занято в Windows\. Выберите другое в настройках доски\.$/, 'Windows already uses $1. Choose another shortcut in board settings.')
    .replace(/ · Код 2FA скопирован$/, ' · 2FA code copied')
    .replace(/ · Логин скопирован$/, ' · Login copied')
    .replace(/ · Пароль скопирован$/, ' · Password copied')
    .replace(/ · Данные сохранены в сейфе$/, ' · Details saved in vault')
    .replace(/ · Проверьте страницу\. Формы входа недоступны\.$/, ' · Check the page. Sign-in forms are unavailable.');
}

// @full-only
function quotaLabel(text) {
  if (!boardTextEnglish || !text) return text;
  return boardMessage(text).replace(/^(\d+) ч$/, '$1 h');
}

// @end-full
const $ = selector => document.querySelector(selector);
const bridge = window.chrome.webview;
const send = data => bridge.postMessage(data);
const framePath='M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z';
const icons = {
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  keys:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12.2h.1M10 12.2h.1M14 12.2h.1M18 12.2h.1M8 15.5h8',
  download:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6.5v11m-4.5-4.6 4.5 4.6 4.5-4.6',
  reveal:'M2 8V6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8h20',
  bridge:'M20 4H4v10h4v4l5-4h7V4ZM8 8h8m-8 3h5',
  checklist:'M9 6h11M9 12h11M9 18h11M3.5 6l1 1L6.5 5m-3 7 1 1 2-2m-3 7 1 1 2-2',
  map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
  bookmark:'M6 4h12v17l-6-4-6 4z', note:'M5 3h14v13l-5 5H5zM19 16h-5v5M8 8h8M8 12h6', minus:'M5 12h14',
  rail:framePath+' M9 4v16 M5.3 8h.6m-.6 3h.6m-.6 3h.6',
  single:framePath, split:framePath+' M12 4v16', grid:framePath+' M12 4v16 M2 12h20',
  stack:framePath+' M2 9.3h20 M2 14.7h20',
  six:framePath+' M9 4v16 M15 4v16 M2 12h20',
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', close:'M6 6l12 12M6 18L18 6',
  grip:'M9 5v1m0 5v1m0 5v1M15 5v1m0 5v1m0 5v1', plus:'M5 12h14M12 5v14',
  reload:'M20 5v6h-6 M20 11a8 8 0 1 0-1 6', home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  addon:'M4 4h5a3 3 0 1 1 6 0h4v5a3 3 0 1 1 0 6v5h-5a3 3 0 1 0-6 0H4z',
  expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6', restore:'M10 4v6H4m10-6v6h6M10 20v-6H4m10 6v-6h6',
  key:'M13 11a5 5 0 1 0-1-2L3 18v3h4v-3h3v-3z', copy:'M9 9h11v12H9zM15 6V3H4v12h2',
  outside:'M14 3h7v7M21 3L10 14M10 5H4v15h15v-6',
  detach:'M8 8h12v12H8zM8 16H4V4h12v4M8 12h12',
  menu:'M5 7h14M5 12h14M5 17h14',
  check:'m5 12 4 4L19 6', alert:'M12 5v8m0 5h.01',
  progress:'M12 4a8 8 0 1 1-8 8', idle:'M12 12h.01', dots:'M5 12h.01m7 0h.01m7 0h.01'
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.innerHTML = '<path stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="'+icons[name]+'"/>';
  return svg;
}
function decorate(root) {
  for (const button of root.querySelectorAll('[data-icon]')) button.prepend(icon(button.dataset.icon));
}
decorate(document);
const labels = {generating:boardText('Generating', 'Генерирует'),done:boardText('Ready', 'Готово'),limit:boardText('Limit reached', 'Лимит'),idle:boardText('Available', 'Свободен'),login:boardText('Sign in', 'Нужен вход'),
  browser:boardText('Browser', 'Браузер'),open:boardText('Open', 'Открыт'),loading:boardText('Loading', 'Загрузка'),waiting:boardText('Not open', 'Не открыт'),error:boardText('Load error', 'Ошибка загрузки')};
const activityIcons = {generating:'progress',done:'check',limit:'alert',idle:'idle',login:'key',
  browser:'outside',open:'single',loading:'dots',waiting:'minus',error:'alert'};
let order = [], active, dragged, columns, timer, lastLayout, expanded = false;
let bookmarks = new Set(), safeRight = 144;
let size = innerWidth >= 1800 ? 6 : 4;
try {
  const saved = JSON.parse(localStorage.getItem('board'));
  if (Array.isArray(saved?.order)) order = [...new Set(saved.order)];
  if ([1,2,3,4,6].includes(saved?.size)) size = saved.size;
  if (Array.isArray(saved?.bookmarks)) bookmarks = new Set(saved.bookmarks.filter(id=>typeof id==='string'));
  if (Number.isInteger(saved?.safeRight) && saved.safeRight>=0 && saved.safeRight<=320) safeRight = saved.safeRight;
  document.body.classList.toggle('collapsed', saved?.collapsed ?? true);
} catch {}
const roster = new Map(), pages = new Map(), cards = new Map();
const main = $('main'), dock = $('footer'), dockClip = $('.dock-clip'), dockList = $('.dock-list');
let rows = [];
let openTools = null;
function box(node) {
  const {left,top,width,height} = node.getBoundingClientRect();
  return {left,top,width,height};
}
function notice(text) {
  clearTimeout(timer);
  $('output').textContent = text;
  $('output').hidden = false;
  timer = setTimeout(()=> $('output').hidden = true, 3300);
}
function save() {
  try { localStorage.setItem('board', JSON.stringify({size,order,bookmarks:[...bookmarks],safeRight,collapsed:document.body.classList.contains('collapsed')})); }
  catch { notice(boardText('Could not save layout', 'Не удалось сохранить раскладку')); }
}
function layout() {
  const modal = $('dialog[open]');
  const views = dragged || modal ? [] : [...main.children].map(card => ({
    id:card.dataset.id,...box(card.querySelector('.view')),
    badge:box(card.querySelector('.profile-badge')),
    toggle:box(card.querySelector('.panel-toggle')),
    tools:card===openTools ? box(card.querySelector('.panel-tools')) : undefined
  }));
  const body = {type:'layout',views,ratio:devicePixelRatio};
  const overlayAnchor = noteAnchor || detailAnchor;
  if (overlayAnchor) {
    const panel = noteAnchor ? notePanel : agentDetails;
    const anchor = (overlayAnchor.closest('.identity') || overlayAnchor).getBoundingClientRect();
    const rail = agentRail.contains(overlayAnchor) ? agentRail.getBoundingClientRect() : null;
    if (dragged || modal || !anchor.width || !anchor.height ||
        (rail && (anchor.bottom<=rail.top || anchor.top>=rail.bottom))) {
      if (noteAnchor) closeNote(false);
      else closeAgentDetails(false);
    } else {
      const x = rail ? rail.right+8 : anchor.left;
      const y = rail ? Math.max(anchor.top,rail.top) : anchor.bottom+6;
      panel.style.left = Math.round(Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,x)))+'px';
      panel.style.top = Math.round(Math.max(8,Math.min(innerHeight-panel.offsetHeight-8,y)))+'px';
      body.overlay = box(panel);
    }
  }
  if (!downloadPanel.hidden) {
    const anchor=downloadButton.getBoundingClientRect();
    downloadPanel.style.left=Math.max(8,Math.min(innerWidth-downloadPanel.offsetWidth-8,
      anchor.left+(anchor.width-downloadPanel.offsetWidth)/2))+'px';
    downloadPanel.style.top=(anchor.bottom+6)+'px';
    const {left,top,width,height}=downloadPanel.getBoundingClientRect();
    body.overlay={left,top,width,height};
  }
  if (!dock.hidden) {
    const {left,top,width,height}=dockClip.getBoundingClientRect();
    if (height>0) body.dock={left,top,width,height};
  }
  const key = JSON.stringify(body);
  if (lastLayout !== key) { lastLayout = key; send(body); }
}
const downloadPanel = $('#downloads'), downloadButton = $('#downloadButton');
const clearDownloads = $('#clearDownloads');
let copyNewestDownload = true;
function setDownloadsUnread(unread) {
  downloadButton.classList.toggle('unread',unread);
  const label=unread?boardText('Downloads · New download', 'Загрузки · Есть новая загрузка'):boardText('Downloads', 'Загрузки');
  downloadButton.setAttribute('aria-label',label);
  downloadButton.title=label;
}
function closeDownloads(focus=false) {
  if (downloadPanel.hidden) return;
  downloadPanel.hidden=true;
  downloadButton.setAttribute('aria-expanded','false');
  if (focus) downloadButton.focus({preventScroll:true});
  layout();
}
downloadButton.onclick = ()=>{
  if (!downloadPanel.hidden) return closeDownloads(true);
  closeAgentDetails(false);
  closeNote(false);
  downloadPanel.hidden=false;
  downloadButton.setAttribute('aria-expanded','true');
  copyNewestDownload=true;
  setDownloadsUnread(false);
  layout();
  send({type:'downloads'});
  downloadPanel.focus({preventScroll:true});
};
clearDownloads.onclick = ()=>send({type:'clearDownloads'});
document.addEventListener('pointerdown',event=>{
  if (!event.target.closest('#downloads,#downloadButton')) closeDownloads();
},true);
document.addEventListener('focusin',event=>{
  if (!event.target.closest('#downloads,#downloadButton')) closeDownloads();
});
downloadPanel.onkeydown = event=>{
  if (event.key==='Escape') {
    event.stopPropagation();
    event.preventDefault();
    closeDownloads(true);
  }
  if (event.key==='ArrowDown' || event.key==='ArrowUp') {
    event.preventDefault();
    const files=[...downloadPanel.querySelectorAll('.file')];
    const current=files.indexOf(event.target.closest('.downloadRow')?.querySelector('.file'));
    const next=event.key==='ArrowDown' ? current+1 : current<0 ? files.length-1 : current-1;
    files[Math.max(0,Math.min(next,files.length-1))]?.focus();
  }
  if (event.ctrlKey && event.code==='KeyC') {
    event.preventDefault();
    const row=event.target.closest('.downloadRow') ||
      (copyNewestDownload && event.target===downloadPanel ? downloadPanel.querySelector('.downloadRow') : null);
    row?.querySelector('.file').click();
  }
};
const fileSize = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
function formatBytes(bytes) {
  let index=0;
  while (bytes>=1024 && index<3) {bytes/=1024;index++;}
  return fileSize.format(bytes)+' '+[boardText('B', 'Б'),boardText('KB', 'КБ'),boardText('MB', 'МБ'),boardText('GB', 'ГБ')][index];
}
function downloadRow(file) {
  const row=$('#downloadItem').content.firstElementChild.cloneNode(true);
  row.dataset.id=file.id;
  decorate(row);
  const button=row.querySelector('.file'), reveal=row.querySelector('.reveal');
  const label=file.name.replace(/[\u202a-\u202e\u2066-\u2069]/g,'');
  const ext=label.match(/\.([a-z0-9]{1,5})$/i)?.[1].toUpperCase();
  const badge=row.querySelector('.fileBadge');
  badge.textContent=ext || 'FILE';
  badge.dataset.kind=ext==='PDF'?'pdf':/^(ZIP|RAR|7Z|GZ)$/.test(ext)?'archive':
    /^(PNG|JPG|JPEG|HEIC|GIF|WEBP|SVG)$/.test(ext)?'image':/^(XLSX?|CSV)$/.test(ext)?'sheet':'other';
  const name=row.querySelector('.fileName');
  const prefix=document.createElement('span');
  const split=ext ? Math.max(1,label.length-ext.length-1) : label.length;
  prefix.textContent=label.slice(0,split);
  name.append(prefix,label.slice(split));
  row.querySelector('small').textContent=formatBytes(file.size)+' · '+file.profile;
  button.title=label+boardText(' · Drag or copy', ' · Перетащить или скопировать');
  button.setAttribute('aria-label',boardText('Copy file ', 'Скопировать файл ')+label);
  reveal.setAttribute('aria-label',boardText('Show in File Explorer · ', 'Показать в Проводнике · ')+label);
  function transfer(type) {
    closeDownloads(true);
    send({type,id:file.id});
  }
  button.onclick=()=>transfer('copyDownload');
  reveal.onclick=()=>transfer('revealDownload');
  // A DOM drag carries a string, while a native OLE drag carries the actual file.
  let start;
  button.onpointerdown=e=>{
    if (e.button!==0 || !e.isPrimary) return;
    start=e;
    button.setPointerCapture(e.pointerId);
  };
  button.onlostpointercapture=()=>start=null;
  button.onpointermove=e=>{
    if (!start || !(e.buttons&1) || e.pointerId!==start.pointerId ||
        Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<5) return;
    start=null;
    button.releasePointerCapture(e.pointerId);
    transfer('dragDownload');
  };
  return row;
}
let lastFiles;
function showDownloads({files,added}) {
  const recent=files.slice(0,4);
  if (!recent.length) setDownloadsUnread(false);
  else if (added && downloadPanel.hidden) setDownloadsUnread(true);
  const key=JSON.stringify(recent);
  if (key===lastFiles) return;
  lastFiles=key;
  const active=document.activeElement;
  const focusedRow=active.closest('.downloadRow');
  const rows=recent.map(downloadRow);
  $('#downloadList').replaceChildren(...rows);
  $('#downloadEmpty').hidden=!!recent.length;
  $('#downloadHint').hidden=clearDownloads.hidden=!recent.length;
  if (downloadPanel.hidden) return;
  if (focusedRow) {
    const row=rows.find(row=>row.dataset.id===focusedRow.dataset.id);
    const action=active.matches('.reveal') ? '.reveal' : '.file';
    if (!row) copyNewestDownload=false;
    (row?.querySelector(action) || downloadPanel).focus({preventScroll:true});
  } else if (active===clearDownloads && clearDownloads.hidden) {
    downloadPanel.focus({preventScroll:true});
  }
  layout();
}
// The native views must also follow changes inside a fixed-size card.
const header = $('header'), windowControls = $('#windowControls');
function fitToolbar() {
  document.body.style.setProperty('--safe-right',safeRight+'px');
  const width = header.clientWidth;
  const right = header.querySelector('.board-tools').offsetWidth + windowControls.offsetWidth;
  header.classList.toggle('compact',right+safeRight+24>(width-112)/2);
}
window.addEventListener('resize',fitToolbar);
for (const button of windowControls.querySelectorAll('button')) {
  button.onclick = ()=>send({type:'window',text:button.dataset.window});
}
header.addEventListener('pointerdown',event=>{
  if (windowControls.hidden || event.button!==0 || event.pointerType!=='mouse' ||
      event.target.closest('button,#downloads')) return;
  send({type:'window',text:'move'});
});
const viewSizes = new ResizeObserver(layout);
viewSizes.observe(main);
viewSizes.observe(downloadPanel);
viewSizes.observe(header);
viewSizes.observe(dockClip);
window.addEventListener('resize',layout);
function external(p) { send({type:'external',id:p.id,epoch:p.revision}); }
const agentRail = $('#profiles'), agentDetails = $('#agentDetails');
const notesMode = $('#notesMode'), notePanel = $('#agentNote'), noteText = $('#noteText'), noteTitle = $('#noteTitle');
const railItems = new Map();
const dateTime = new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short'});
let detailId, detailAnchor, detailTimer;
let notesEnabled = false, noteAnchor, noteHoverTimer, noteLeaveTimer;
viewSizes.observe(notePanel);
const quotaWindows = [['short',boardText('Short-term', 'Краткосрочный')],['week',boardText('Weekly', 'Недельный')]];
function quotaWindow(profile,key) {
  const window = profile.limits?.[key];
  return window && Number.isFinite(window.remaining) && window.remaining>=0 && window.remaining<=100 ? window : null;
}
function quotaState(profile) {
  if (!quotaWindows.some(([key])=>quotaWindow(profile,key))) return 'missing';
  const {updatedAt,staleAt} = profile.limits;
  const expiry = staleAt ?? (updatedAt>0 ? updatedAt+3600 : 0);
  return expiry>0 && Date.now()>=expiry*1000 ? 'stale' : 'current';
}
function activity(profile) {
  const page = pages.get(profile.id);
  if (profile.state && Object.hasOwn(labels,profile.state)) return profile.state;
  if (profile.running) return 'browser';
  return page?.error ? 'error' : page?.loading ? 'loading' : page ? 'open' : 'waiting';
}
function activityLabel(state,p,details=false) {
  // @full-only
  const left = handoffAlerts.get(p.id)?.left;
  if (state==='generating' && left!=null) return details
    ? labels[state]+boardText(' · Remaining ', ' · Осталось ')+left+boardText('% of the five-hour quota', '% пятичасового лимита')
    : left+'% · '+labels[state];
  // @end-full
  if (state==='done' && p.unread>1) return boardText('Ready ×', 'Готово ×')+p.unread;
  if (state==='limit' && p.unread>0) return boardText('Limit · ✓ ', 'Лимит · ✓ ')+p.unread;
  return labels[state];
}
// @full-only
const fiveHourWindow = 5 * 60 * 60;
const lowQuotaThreshold = 25;
const handoffAlerts = new Map();
const answerSound = $('#answerSound'), quotaSound = $('#quotaSound'), handoffAlert = $('#handoffAlert');
let handoffId, handoffExpiry;
for (const toggle of [answerSound,quotaSound]) {
  const key = 'board.'+toggle.id;
  try { toggle.checked = localStorage.getItem(key)!=='off'; } catch {}
  toggle.onchange = ()=>{
    try { localStorage.setItem(key,toggle.checked?'on':'off'); }
    catch { notice(boardText('Could not save sound setting', 'Не удалось сохранить настройку звука')); }
  };
}
function checkHandoffs() {
  const now = Date.now();
  let expires = Infinity, chime = false;
  // Keep acknowledgement for this request even if a reading goes missing or recovers.
  for (const [id,alert] of handoffAlerts) {
    const p = roster.get(id);
    if (p?.state!=='generating' || (p.generation && p.generation!==alert.generation)) handoffAlerts.delete(id);
    else alert.left = null;
  }
  for (const p of roster.values()) {
    const limits = p.limits, short = quotaWindow(p,'short');
    if (p.state!=='generating' || !p.generation || limits?.source!=='webview' ||
        limits.status!=='current' || !limits.connected || !limits.reliable || !(limits.staleAt*1000>now) ||
        short?.durationSeconds!==fiveHourWindow || short.remaining>=lowQuotaThreshold) continue;
    if (!handoffAlerts.has(p.id)) {
      handoffAlerts.set(p.id,{generation:p.generation,dismissed:false});
      chime = true;
    }
    handoffAlerts.get(p.id).left = short.remaining.toLocaleString('ru-RU');
    expires = Math.min(expires,limits.staleAt*1000);
  }
  clearTimeout(handoffExpiry);
  if (Number.isFinite(expires)) handoffExpiry = setTimeout(refreshQuotaAge,expires-now);
  showHandoffAlert();
  if (chime && quotaSound.checked) send({type:'quotaChime'});
}
function showHandoffAlert(next=false) {
  const ids = [...handoffAlerts].filter(([,alert])=>alert.left!=null && !alert.dismissed).map(([id])=>id);
  handoffAlert.hidden = !ids.length;
  if (!ids.length) { handoffId = null; return; }
  if (!ids.includes(handoffId)) handoffId = ids[0];
  else if (next) handoffId = ids[(ids.indexOf(handoffId)+1)%ids.length];
  const p = roster.get(handoffId), percent = handoffAlerts.get(handoffId).left+'%';
  const name = $('#handoffProfile'), remaining = $('#handoffRemaining');
  if (name.textContent!==p.name) name.textContent = name.title = p.name;
  if (remaining.textContent!==percent) remaining.textContent = percent;
  handoffAlert.style.setProperty('--left',p.limits.short.remaining+'%');
  $('#showHandoff').setAttribute('aria-label',boardText('Go to task · ', 'К задаче · ')+p.name);
  $('#nextHandoff').hidden = ids.length<2;
  $('#nextHandoff').textContent = boardText('More · ', 'Ещё ')+(ids.length-1);
}
$('#nextHandoff').onclick = ()=>showHandoffAlert(true);
$('#showHandoff').onclick = ()=>{
  const p = roster.get(handoffId);
  if (p.running) external(p);
  else select(p.id);
};
$('#dismissHandoff').onclick = ()=>{
  handoffAlerts.get(handoffId).dismissed = true;
  showHandoffAlert();
  layout();
};
function quotaTime(value) {
  return Number.isFinite(value) && value>0 && value<=8640000000000 ? dateTime.format(value*1000) : '—';
}
function quotaCountdown(value) {
  const minutes = Math.ceil((value*1000-Date.now())/60000);
  if (!Number.isFinite(minutes) || minutes<=0) return '';
  const parts = [Math.floor(minutes/1440)+boardText(' d', ' дн'),Math.floor(minutes/60)%24+boardText(' h', ' ч'),minutes%60+boardText(' min', ' мин')];
  return boardText('Resets in ', 'Сброс через ')+parts.filter(part=>!part.startsWith('0 ')).join(' ');
}
// @end-full
function closeAgentDetails(updateLayout=true) {
  clearTimeout(detailTimer);
  if (!detailAnchor) return;
  detailAnchor.removeAttribute('aria-describedby');
  detailId = detailAnchor = null;
  agentDetails.hidden = true;
  if (updateLayout) layout();
}
function showAgentDetails(id,anchor) {
  const p = roster.get(id);
  if (!p || !anchor.offsetWidth || !downloadPanel.hidden || $('dialog[open]') || dragged ||
      noteAnchor || (notesEnabled && agentRail.contains(anchor))) return;
  if (detailAnchor!==anchor) closeAgentDetails(false);
  detailId = id;
  detailAnchor = anchor;
  const node = (tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
  agentDetails.replaceChildren(node('strong',p.name),node('p',activityLabel(activity(p),p,true)));
  // @full-only
  delete agentDetails.dataset.quota;
  if (agentRail.contains(anchor)) {
    const state = quotaState(p);
    const readings = document.createElement('dl');
    let needsResetHint = false;
    for (const [key,title] of quotaWindows) {
      const window = quotaWindow(p,key);
      if (!window) continue;
      readings.append(node('dt',quotaLabel(window.label) || title),node('dd',window.remaining+'%'));
      const time = quotaTime(window.resetAt);
      if (time==='—') {
        needsResetHint = true;
        continue;
      }
      const reset = node('dd',boardText('Resets at ', 'Восстановление: ')+time);
      const countdown = quotaCountdown(window.resetAt);
      reset.className = 'reset';
      if (countdown) reset.append(node('span',countdown));
      readings.append(reset);
    }
    if (readings.childElementCount) agentDetails.append(readings);
    if (needsResetHint) agentDetails.append(node('p',boardText('Hover over the limit in the ChatGPT Usage menu', 'Наведите на лимит в меню “Использование” ChatGPT')));
    const stamp = node('p',state==='missing' ? (boardMessage(p.limits?.message) || boardText('No quota data', 'Данные о лимитах отсутствуют')) :
      (state==='stale' ? boardText('Stale data · ', 'Данные устарели · ') : boardText('Updated · ', 'Обновлено · '))+quotaTime(p.limits?.updatedAt));
    stamp.className = 'quota-stamp';
    agentDetails.append(stamp);
    agentDetails.dataset.quota = state;
  }
  // @end-full
  agentDetails.hidden = false;
  anchor.setAttribute('aria-describedby','agentDetails');
  layout();
}
function bindAgentDetails(id,anchor,hoverTarget=anchor) {
  hoverTarget.onpointerenter = ()=>{
    if (notesEnabled && agentRail.contains(anchor)) {
      if (noteAnchor===anchor) clearTimeout(noteLeaveTimer);
      else noteHoverTimer = setTimeout(()=>{
        if (!notePanel.contains(document.activeElement)) showNote(anchor);
      },220);
      return;
    }
    clearTimeout(detailTimer);
    detailTimer = setTimeout(()=>showAgentDetails(id,anchor),400);
  };
  hoverTarget.onpointerleave = ()=>{
    if (notesEnabled && agentRail.contains(anchor)) {
      clearTimeout(noteHoverTimer);
      if (noteAnchor===anchor) scheduleNoteClose();
      return;
    }
    clearTimeout(detailTimer);
    if (detailAnchor===anchor && !anchor.matches(':focus-visible')) closeAgentDetails();
  };
  anchor.onfocus = ()=>{if (anchor.matches(':focus-visible')) showAgentDetails(id,anchor);};
  anchor.onblur = ()=>{if (detailAnchor===anchor) closeAgentDetails();};
}
function readNote(id) {
  try {return localStorage.getItem('board.note.'+id) || '';}
  catch {return '';}
}
function closeNote(updateLayout=true) {
  clearTimeout(noteHoverTimer);
  clearTimeout(noteLeaveTimer);
  if (!noteAnchor) return;
  noteAnchor.removeAttribute('aria-expanded');
  noteAnchor.removeAttribute('aria-controls');
  noteAnchor = null;
  notePanel.hidden = true;
  if (updateLayout) layout();
}
function scheduleNoteClose() {
  clearTimeout(noteLeaveTimer);
  noteLeaveTimer = setTimeout(()=>{
    if (!notePanel.contains(document.activeElement)) closeNote();
  },260);
}
function showNote(anchor,focus=false) {
  const p = roster.get(anchor.dataset.id);
  if (!notesEnabled || !p || !anchor.offsetWidth || !downloadPanel.hidden || $('dialog[open]') || dragged) return;
  clearTimeout(noteLeaveTimer);
  if (noteAnchor!==anchor) {
    closeNote(false);
    closeAgentDetails(false);
    noteAnchor = anchor;
    noteTitle.textContent = boardText('Note · ', 'Заметка · ')+p.name;
    noteText.value = readNote(p.id);
    notePanel.hidden = false;
    anchor.setAttribute('aria-expanded','true');
    anchor.setAttribute('aria-controls','agentNote');
    layout();
  }
  if (focus && noteAnchor) noteText.focus({preventScroll:true});
}
notesMode.onclick = ()=>{
  closeNote(false);
  closeAgentDetails(false);
  notesEnabled = !notesEnabled;
  notesMode.setAttribute('aria-pressed',notesEnabled);
  layout();
};
notePanel.onpointerenter = ()=>clearTimeout(noteLeaveTimer);
notePanel.onpointerleave = scheduleNoteClose;
notePanel.onfocusout = event=>{
  if (event.relatedTarget!==noteAnchor && !notePanel.matches(':hover')) closeNote();
};
noteText.oninput = ()=>{
  const value = noteText.value;
  const key = 'board.note.'+noteAnchor.dataset.id;
  try {
    if (value.trim()) localStorage.setItem(key,value);
    else localStorage.removeItem(key);
    noteAnchor.classList.toggle('has-note',!!value.trim());
  } catch {notice(boardText('Could not save note', 'Не удалось сохранить заметку'));}
};
function setBookmark(button,id) {
  const marked = bookmarks.has(id);
  const label = (marked ? boardText('Remove flag', 'Убрать флажок') : boardText('Add flag', 'Поставить флажок'))+' · '+roster.get(id).name;
  button.setAttribute('aria-pressed',marked);
  button.setAttribute('aria-label',label);
  button.title = label;
}
function toggleBookmark(id) {
  if (!roster.has(id)) return;
  if (bookmarks.has(id)) bookmarks.delete(id);
  else bookmarks.add(id);
  save();
  setBookmark(railItems.get(id).bookmark,id);
}
function createAgent(id) {
  const slot = $('#profileItem').content.firstElementChild.cloneNode(true);
  decorate(slot);
  const button = slot.querySelector('.agent-button'), bookmark = slot.querySelector('.agent-bookmark');
  const separate = slot.querySelector('.separate');
  const face = button.querySelector('.agent-face');
  button.dataset.id = bookmark.dataset.bookmark = id;
  button.id = 'profile-'+id;
  button.classList.toggle('has-note',!!readNote(id));
  button.onclick = ()=>{
    if (notesEnabled) return showNote(button,true);
    closeAgentDetails();
    if (roster.get(id).running) external(roster.get(id));
    else select(id);
  };
  button.ondblclick = ()=>{if (!notesEnabled && !roster.get(id).running) expand(id);};
  draggable(button,id);
  bookmark.onclick = ()=>toggleBookmark(id);
  separate.onclick = ()=>send({type:'detach',id});
  bindAgentDetails(id,button);
  return {slot,button,bookmark,separate,face,img:face.querySelector('img'),badge:face.querySelector('.agent-dot'),
    name:button.querySelector('.agent-name'),status:button.querySelector('.agent-status'),
    meters:button.querySelectorAll('.agent-meter')};
}
function updateAgent(id) {
  const item = railItems.get(id), p = roster.get(id);
  if (!item || !p) return;
  const state = activity(p), text = activityLabel(state,p);
  item.name.textContent = p.name;
  if (item.button===noteAnchor) noteTitle.textContent = boardText('Note · ', 'Заметка · ')+p.name;
  item.status.textContent = text;
  item.button.setAttribute('aria-label',p.name+' · '+activityLabel(state,p,true));
  item.button.setAttribute('aria-current',id===active);
  item.face.firstElementChild.textContent = p.name.trim().slice(0,1).toUpperCase();
  if (p.photo && item.img.getAttribute('src')!==p.photo) item.img.src = p.photo;
  item.img.hidden = !p.photo;
  if (item.button.dataset.activity!==state) {
    item.button.dataset.activity = state;
    item.badge.replaceChildren(icon(activityIcons[state]));
  }
  // @full-only
  item.button.classList.toggle('low-quota',handoffAlerts.get(id)?.left!=null);
  // @end-full
  item.button.dataset.quota = quotaState(p);
  item.separate.hidden = !!p.running;
  item.separate.title = boardText('Open the same session in a separate window', 'Открыть в отдельном окне с тем же сеансом');
  item.separate.setAttribute('aria-label',item.separate.title+' · '+p.name);
  setBookmark(item.bookmark,id);
  quotaWindows.forEach(([key],i)=>{
    const remaining = quotaWindow(p,key)?.remaining;
    const meter = item.meters[i];
    meter.classList.toggle('unknown',remaining==null);
    meter.classList.toggle('low',remaining!=null && remaining<=10);
    meter.firstChild.style.width = (remaining ?? 0)+'%';
  });
}
function profilePage(ids,number) {
  const section = document.createElement('section');
  section.className = 'profile-page';
  const heading = document.createElement('div');
  heading.className = 'page-heading';
  const label = !number ? boardText('Separate windows', 'Отдельные окна') : size===1 ? boardText('Profiles', 'Профили') : boardText('Page ', 'Страница ')+number;
  const caption = document.createElement('span');
  caption.textContent = label;
  const count = document.createElement('span');
  count.className = 'page-count';
  heading.append(icon(!number?'outside':({1:'single',2:'split',3:'stack',4:'grid',6:'six'})[size]),caption,count);
  if (number && size>1) heading.dataset.page = number;
  heading.title = label;
  section.setAttribute('aria-label',label);
  section.append(heading,...ids.map(id=>railItems.get(id).slot));
  return section;
}
let groupKey;
function renderRail() {
  for (const id of railItems.keys()) if (!roster.has(id)) {
    if (detailId===id) closeAgentDetails(false);
    railItems.delete(id);
  }
  const externalIds = order.filter(id=>roster.get(id).running);
  for (const id of order) {
    if (!railItems.has(id)) railItems.set(id,createAgent(id));
    updateAgent(id);
  }
  // Keep focus, scroll, drag targets and search selection stable on live updates.
  const key = JSON.stringify([size,rows,externalIds]);
  const changed = key!==groupKey;
  if (changed) {
    groupKey = key;
    closeAgentDetails(false);
    closeNote(false);
    const groups = [], stride = size===1 ? rows.length : size;
    for (let i=0;i<rows.length;i+=stride) groups.push(profilePage(rows.slice(i,i+stride),groups.length+1));
    if (externalIds.length) groups.push(profilePage(externalIds));
    agentRail.replaceChildren(...groups);
  }
  const current = railItems.get(active)?.slot.parentElement;
  const previous = agentRail.querySelector('.current-page');
  previous?.classList.remove('current-page');
  if (current && size>1 && !expanded) current.classList.add('current-page');
  filterProfiles();
  if (!filter.value && (changed || previous!==current) && !expanded && size>1) revealPage();
  if (detailAnchor) showAgentDetails(detailId,detailAnchor);
  renderDock(externalIds);
  const states = new Set(order.map(id=>roster.get(id).state));
  const priority = ['limit','done','login','generating'].find(s=>states.has(s));
  const brand = $('#boardBrand');
  brand.dataset.activity = priority || '';
  brand.querySelector('i').hidden = !priority;
  brand.title = priority ? 'SWARM IT · '+labels[priority] : 'SWARM IT';
}
function revealPage() {
  const page = agentRail.querySelector('.current-page');
  const target = page && page.offsetHeight<=agentRail.clientHeight ? page : railItems.get(active)?.slot;
  target?.scrollIntoView({block:'nearest'});
}
function refreshQuotaAge() {
  // @full-only
  checkHandoffs();
  for (const card of main.children) updatePanelState(card,roster.get(card.dataset.id));
  renderDock(order.filter(id=>roster.get(id)?.running));
  // @end-full
  for (const id of railItems.keys()) updateAgent(id);
  if (detailAnchor) showAgentDetails(detailId,detailAnchor);
}
agentRail.addEventListener('scroll',()=>layout());
document.addEventListener('pointerdown',event=>{
  if (!event.target.closest('#profiles,.identity')) closeAgentDetails();
  if (!notePanel.contains(event.target) && !noteAnchor?.contains(event.target)) closeNote();
},true);
window.addEventListener('blur',()=>closeNote());
setInterval(refreshQuotaAge,30000);

let dockKey;
function renderDock(ids) {
  const profiles = ids.map(id=>roster.get(id));
  const key = JSON.stringify(profiles.map(p=>[p.id,p.name,p.photo,p.state,activityLabel(activity(p),p)]));
  if (key===dockKey) return;
  dockKey = key;
  const focused = dockList.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  const scroll = dockList.scrollLeft;
  dock.hidden = !ids.length;
  dockList.replaceChildren(...profiles.map(p=>{
    const button = document.createElement('button');
    button.className = 'chip';
    button.dataset.id = p.id;
    button.title = p.name;
    const face = document.createElement('img');
    face.alt = '';
    face.src = p.photo;
    const name = document.createElement('span');
    name.textContent = p.name;
    const signal = document.createElement('strong');
    signal.textContent = activityLabel(activity(p),p);
    signal.className = activity(p);
    button.append(face,name,signal);
    button.onclick = event=>{
      if (event.detail) button.blur();
      external(roster.get(p.id));
    };
    return button;
  }));
  dockList.scrollLeft = scroll;
  if (focused) [...dockList.children].find(button=>button.dataset.id===focused)?.focus({preventScroll:true});
}
function filterProfiles(event) {
  const normalize = text=>text.toLowerCase().replaceAll('ё','е').trim();
  const query = normalize(filter.value);
  const previous = event ? null : $('#profiles .match');
  agentRail.classList.toggle('filtering',!!query);
  for (const [id,item] of railItems) {
    const p = roster.get(id);
    item.slot.hidden = !normalize(p.name+' '+(p.character||'')).includes(query);
  }
  for (const page of agentRail.children) {
    const total = page.querySelectorAll('.agent-slot').length;
    const matches = page.querySelectorAll('.agent-slot:not([hidden])').length;
    page.querySelector('.page-count').textContent = query ? (boardTextEnglish ? `${matches} of ${total}` : `${matches} из ${total}`) : total;
    page.hidden = !matches;
  }
  const first = firstMatch();
  $('.no-match').hidden = !query || !!first;
  if (filter===document.activeElement) markMatch(previous && !previous.parentElement.hidden ? previous : first);
}
function select(id) {
  setPanelTools(openTools,false);
  active = id;
  filter.value = '';
  render();
  revealPage();
}
function expand(id) {
  expanded = !expanded;
  select(id);
}
function move(id, target) {
  const from = order.indexOf(id), to = order.indexOf(target);
  if (from<0 || to<0 || from===to) return;
  [order[from],order[to]] = [target,id];
  active = id;
  save();
  render();
}
function finishDrag() {
  dragged = null;
  document.body.classList.remove('dragging');
  document.querySelectorAll('.over').forEach(n=>n.classList.remove('over'));
  layout();
}
function draggable(node,id,handle=node) {
  handle.draggable = true;
  handle.ondragstart = event=>{
    dragged = id;
    event.dataTransfer.setData('text/plain',id);
    requestAnimationFrame(()=>{
      if (!dragged) return;
      document.body.classList.add('dragging');
      closeAgentDetails(false);
      layout();
    });
  };
  handle.ondragend = finishDrag;
  node.ondragover = event=>{
    if (!dragged) return;
    event.preventDefault();
    node.classList.add('over');
  };
  node.ondragleave = ()=>node.classList.remove('over');
  node.ondrop = event=>{
    event.preventDefault();
    const source = dragged;
    finishDrag();
    move(source,id);
  };
  handle.onkeydown = event=>{
    const offset = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[event.key];
    if (!event.altKey || !offset) return;
    event.preventDefault();
    const items = handle===node ? order : rows;
    move(id,items[items.indexOf(id)+offset]);
    cards.get(id)?.querySelector('.handle').focus();
  };
}
function setPanelTools(card, visible) {
  if (!card || (card===openTools)===visible) return;
  if (visible) setPanelTools(openTools,false);
  openTools = visible ? card : null;
  card.querySelector('.panel-tools').hidden = !visible;
  card.querySelector('.panel-toggle').setAttribute('aria-expanded',String(visible));
  if (!visible && card.dataset.loginOpen==='true') {
    card.dataset.loginOpen = 'false';
    updateCard(card.dataset.id);
  }
  layout();
}
document.addEventListener('pointerdown',event=>{
  if (openTools && !openTools.querySelector('.panel-chrome').contains(event.target)) setPanelTools(openTools,false);
});
function createCard(id) {
  const card = $('#panel').content.firstElementChild.cloneNode(true);
  const find = s=>card.querySelector(s);
  card.dataset.id = id;
  decorate(card);
  draggable(card,id,find('.handle'));
  const action = (type,extra={})=>send({type,id,epoch:pages.get(id)?.epoch||0,...extra});
  find('.expand').onclick = ()=>expand(id);
  const chrome = find('.panel-chrome'), toggle = find('.panel-toggle'), tools = find('.panel-tools');
  tools.id = 'panel-tools-'+id;
  toggle.setAttribute('aria-controls',tools.id);
  let leaveTimer;
  toggle.onpointerenter = event=>{
    if (event.pointerType!=='mouse' || event.buttons) return;
    // A tile can move under a stationary pointer during keyboard reordering.
    if (openTools?.querySelector('.panel-chrome').matches(':focus-within')) return;
    setPanelTools(card,true);
  };
  chrome.onpointerenter = ()=>clearTimeout(leaveTimer);
  chrome.onpointerleave = ()=>{
    leaveTimer = setTimeout(()=>{
      if (!chrome.matches(':focus-within')) setPanelTools(card,false);
    },160);
  };
  chrome.onfocusout = event=>{
    if (!chrome.contains(event.relatedTarget) && !chrome.matches(':hover')) setPanelTools(card,false);
  };
  toggle.onclick = ()=>{
    if (tools.hidden) setPanelTools(card,true);
    find('.address').focus();
  };
  chrome.onkeydown = event=>{
    if (event.key==='Escape' && !tools.hidden && !event.target.matches('.rename')) {
      event.preventDefault();
      event.stopPropagation();
      toggle.focus({preventScroll:true});
      setPanelTools(card,false);
    }
  };
  const title = find('.name');
  bindAgentDetails(id,title);
  title.onclick = ()=>{
    setPanelTools(card,true);
    closeAgentDetails();
    const p = roster.get(id);
    const input = document.createElement('input');
    input.className = 'rename';
    input.value = p.name;
    input.maxLength = 64;
    title.hidden = true;
    title.after(input);
    input.onblur = ()=>{ input.remove(); title.hidden=false; };
    input.onkeydown = e=>{
      if (e.key==='Enter' && input.value.trim()) action('rename',{epoch:p.revision,text:input.value});
      if (e.key==='Enter'||e.key==='Escape') input.blur();
    };
    input.focus();
    input.select();
  };
  const address = find('.address');
  address.onfocus = ()=>{address.value=pages.get(id)?.url||'';address.select();};
  address.onblur = ()=>address.value=pages.get(id)?.url||'';
  address.onkeydown = event=>{
    if (event.key!=='Enter') return;
    event.preventDefault();
    action('navigate',{text:address.value});
    toggle.focus({preventScroll:true});
    setPanelTools(card,false);
  };
  for (const button of card.querySelectorAll('[data-action]')) {
    button.onclick = ()=>action(button.dataset.action,{account:Number(find('select').value)});
  }
  const credentials = find('.credentials'), loginToggle = find('.login-toggle');
  credentials.id = 'credentials-'+id;
  loginToggle.setAttribute('aria-controls',credentials.id);
  loginToggle.onclick = ()=>{
    card.dataset.loginOpen = String(credentials.hidden);
    updateCard(id);
  };
  find('.login-dismiss').onclick = ()=>{
    card.dataset.loginOpen = 'false';
    updateCard(id);
    loginToggle.focus({preventScroll:true});
  };
  // @full-only
  find('.pick').onchange = updateSelection;
  find('[data-action=summary]').onclick = ()=>preparePages([id]);
  // @end-full
  find('select').onchange = event=>{
    // WebView2 clears entries between sign-in steps. Remember only the explicit choice.
    event.target.dataset.preferredAccount = event.target.value;
    updateCard(id);
  };
  find('.addons').onclick = ()=>action('addons');
  card.onclick = ()=>highlight(id);
  viewSizes.observe(find('.view'));
  viewSizes.observe(find('.profile-badge'));
  viewSizes.observe(tools);
  cards.set(id,card);
  return card;
}
function highlight(id) {
  if (!cards.get(id)?.isConnected) return;
  active = id;
  for (const card of main.children) card.classList.toggle('active',card.dataset.id===id);
  for (const item of agentRail.querySelectorAll('.agent-button')) item.setAttribute('aria-current',item.dataset.id===id);
  const tiles = [...main.children];
  const index = tiles.indexOf(cards.get(id));
  const rowCount = Math.ceil(tiles.length/columns);
  // Allocate real grid space. Native WebViews follow the resized viewports at 1:1 scale.
  const tracks = (count,selected)=>Array.from({length:count},(_,i)=>{
    const fraction = count===1 ? 1 : i===selected ? 1.04 : 1-.04/(count-1);
    return 'minmax(0,'+fraction+'fr)';
  }).join(' ');
  main.style.gridTemplateColumns = tracks(columns,index%columns);
  main.style.gridTemplateRows = tracks(rowCount,Math.floor(index/columns));
}
const otpStates = new Map();
function updateOtp(id) {
  const card = cards.get(id);
  const page = pages.get(id);
  const account = Number(card.querySelector('select').value);
  const row = card.querySelector('.otp-row');
  const allowed = card===openTools && card.isConnected && !card.querySelector('.credentials').hidden && !document.hidden && !$('dialog[open]') && page?.secure &&
    page.entries?.some(entry => entry.id === account && entry.totp);
  row.hidden = !allowed;
  const button = row.firstElementChild;
  if (!allowed) { otpStates.delete(id); button.textContent = '2FA'; return; }
  let state = otpStates.get(id);
  if (!state || state.account !== account || state.epoch !== page.epoch) {
    state = {account,epoch:page.epoch,next:0,expires:0};
    otpStates.set(id,state);
  }
  const now = Date.now(), seconds = Math.ceil((state.expires*1000-now)/1000);
  button.textContent = seconds > 0 ? '2FA · '+state.code+' · '+seconds+boardText(' s', ' с') :
    state.unavailable ? boardText('2FA unavailable · Check the key', '2FA недоступен · проверьте ключ') : boardText('2FA · Refreshing…', '2FA · обновление…');
  if (seconds <= 0 && now >= state.next) {
    state.next = now + 5000;
    send({type:'showTotp',id,account,epoch:page.epoch});
  }
}
setInterval(()=>{for (const id of cards.keys()) updateOtp(id);},500);
document.addEventListener('visibilitychange',()=>{for (const id of cards.keys()) updateOtp(id);});
function verificationHelp(path) {
  if (/^\/(u\/)?email-verification(\/|$)/i.test(path))
    return boardText('Email code · Check the inbox for this account', 'Код из письма · проверьте почту этого аккаунта');
  if (/^\/(u\/)?mfa[-/]otp[-/]challenge(\/|$)/i.test(path))
    return boardText('2FA · Open your authenticator app', '2FA · откройте приложение-аутентификатор');
  if (/^\/(u\/)?mfa([-\/]|$)/i.test(path))
    return boardText('2FA · Check the method on the page. For Authenticator app, open the app.', '2FA · проверьте способ на странице. Для Authenticator app откройте приложение.');
  return '';
}
// @full-only
function updatePanelQuota(card,p) {
  const indicator = card.querySelector('.panel-quota');
  const short = quotaWindow(p,'short');
  const hasFiveHours = short?.durationSeconds===fiveHourWindow;
  const stale = quotaState(p)==='stale' || p.limits?.status==='cached';
  let label = boardText('Five-hour quota · No data', 'Пятичасовой лимит: нет данных');
  let value = '—', level = 'unknown', fill = 0;
  if (hasFiveHours && stale) label = boardText('Five-hour quota · Stale data', 'Пятичасовой лимит: данные устарели');
  if (hasFiveHours && !stale) {
    fill = short.remaining;
    value = fill>0 && fill<1 ? '<1%' : Math.floor(fill)+'%';
    level = fill===0 ? 'empty' : fill<lowQuotaThreshold ? 'low' : 'ready';
    label = boardText('Five-hour quota remaining · ', 'Пятичасовой лимит: осталось ')+fill.toLocaleString('ru-RU')+'%';
  }
  indicator.dataset.level = level;
  indicator.style.setProperty('--remaining',fill+'%');
  indicator.lastElementChild.textContent = value;
  indicator.setAttribute('aria-label',label);
  indicator.title = label;
}
// @end-full
function updatePanelState(card,p) {
  const signal = card.querySelector('.panel-state');
  signal.hidden = !p.state || !Object.hasOwn(labels,p.state);
  const identity = card.querySelector('.identity');
  identity.dataset.activity = signal.hidden ? '' : p.state;
  // @full-only
  updatePanelQuota(card,p);
  const left = handoffAlerts.get(p.id)?.left;
  identity.classList.toggle('low-quota',left!=null);
  if (left!=null) {
    const label = document.createElement('span');
    label.textContent = labels.generating;
    signal.replaceChildren(label);
    return;
  }
  // @end-full
  signal.textContent = signal.hidden ? '' : activityLabel(p.state,p);
}
// Match the native host's original status before translating its tooltip.
function extensionLabel(text) {
  if (!boardTextEnglish) return text;
  // @full-only
  if (text === 'SWARM IT · Лимиты (встроено)') return 'SWARM IT · Limits (built in)';
  // @end-full
  if (text === 'Расширения недоступны · проверьте WebView2 Runtime') return 'Extensions unavailable · Check WebView2 Runtime';
  if (text === 'Расширения недоступны') return 'Extensions unavailable';
  const prefix = 'Не загружено · ';
  return text.startsWith(prefix) ? 'Not loaded · ' + text.slice(prefix.length) : text;
}

function updateCard(id) {
  const card = cards.get(id), p = roster.get(id);
  if (!card || !p) return;
  const find = s=>card.querySelector(s);
  const button = action=>find('[data-action="'+action+'"]');
  const page = pages.get(id) || {loading:true};
  const accounts = page.entries || [];
  const addons = page.extensions || [];
  const address = find('.address');
  find('.profile-badge img').src = p.photo;
  find('.badge-name').textContent = p.name;
  card.setAttribute('aria-label',p.name);
  const title = find('.name');
  title.textContent = p.name;
  title.setAttribute('aria-label',p.name+boardText(' · Rename profile', ' · Переименовать профиль'));
  updatePanelState(card,p);
  find('.view').textContent = boardMessage(page.error) || (page.loading?boardText('Opening profile…', 'Открываем профиль…'):'');
  if (document.activeElement!==address) address.value=page.url||'';
  address.title = page.url || boardText('Address', 'Адрес');
  const back = button('back'), forward = button('forward');
  const focused = document.hasFocus() ? document.activeElement : null;
  back.disabled = !page.back;
  forward.disabled = !page.forward;
  if ((focused===back || focused===forward) && focused.disabled) {
    const next = [back,forward].find(button=>!button.disabled) || find('.panel-toggle');
    next.focus({preventScroll:true});
  }
  button('close').hidden = !page.popup;
  button('detach').disabled = !page.url || page.loading;
  const extensions = find('.addons');
  extensions.classList.toggle('installed',!!addons.length);
  extensions.classList.toggle('failed',addons.some(a=>a.startsWith('Не загружено')||a.startsWith('Расширения недоступны')));
  extensions.title = [boardText('Extensions', 'Расширения'),...addons.map(extensionLabel)].join('\n');
  const select = find('select');
  const signature = JSON.stringify(accounts);
  if (select.dataset.items!==signature) {
    const preferred = select.dataset.preferredAccount;
    const previous = accounts.some(a=>String(a.id)===preferred) ? preferred : select.value;
    select.replaceChildren(...accounts.map(a=>new Option(a.login,a.id)));
    select.dataset.items = signature;
    if (accounts.some(a=>String(a.id)===previous)) select.value=previous;
  }
  select.hidden = button('login').hidden = button('password').hidden = !accounts.length;
  button('password').disabled = !accounts[select.selectedIndex]?.password;
  button('add').hidden = !page.secure;
  const url = page.url ? new URL(page.url) : null;
  const auth = page.secure && url?.hostname==='auth.openai.com';
  const signIn = auth || (page.secure && (
    (url?.hostname==='github.com' && /^\/(login|sessions\/two-factor)(\/|$)/.test(url.pathname)) ||
    (url?.hostname==='chatgpt.com' && /^\/auth\/login(\/|$)/.test(url.pathname))));
  // Ignore transient WebView2 updates while a page loads or the vault refreshes.
  if (page.secure) {
    const scope = signIn ? url.origin+url.pathname : url?.origin || '';
    if (scope!==card.dataset.loginScope) {
      card.dataset.loginScope = scope;
      card.dataset.loginOpen = 'false';
    }
  } else if (url?.protocol==='http:' && !page.loading) {
    delete card.dataset.loginScope;
  }
  const credentials = find('.credentials'), loginToggle = find('.login-toggle');
  credentials.hidden = !page.secure || card.dataset.loginOpen!=='true';
  loginToggle.hidden = !page.secure;
  loginToggle.setAttribute('aria-expanded',String(!credentials.hidden));
  // @full-only
  const pick = find('.pick');
  pick.setAttribute('aria-label',boardText('Select for Codex · ', 'Выбрать для Codex · ')+p.name);
  pick.disabled = button('summary').disabled = !page.secure || auth;
  if (pick.disabled || pick.dataset.epoch!==String(page.epoch)) pick.checked=false;
  pick.dataset.epoch = String(page.epoch);
  // @end-full
  const verification = find('.verification');
  updateOtp(id);
  const help = auth && !accounts[select.selectedIndex]?.totp ? verificationHelp(url.pathname) : '';
  if (verification.textContent!==help) verification.textContent = help;
  verification.hidden = credentials.hidden || !help;
  button('add').replaceChildren(icon('plus'),accounts.length?'':boardText('Username and password', 'Логин и пароль'));
  let hint = '';
  if (page.error) hint = boardMessage(page.error);
  else if (page.loading) hint = boardText('Loading…', 'Загрузка…');
  else if (!page.secure) hint = boardText('Vault requires HTTPS', 'Сейф доступен на HTTPS');
  find('.hint').textContent = hint;
  find('.hint').title = hint;
  const toggle = find('.expand');
  toggle.title = expanded?boardText('Return to board', 'Вернуться на доску'):boardText('Expand', 'Развернуть');
  toggle.replaceChildren(icon(expanded?'restore':'expand'));
}
function render() {
  rows = order.filter(id=>!roster.get(id).running);
  if (!rows.includes(active)) active = rows[0];
  const bar=$('#webTabs');
  const web=rows.filter(id=>roster.get(id).web);
  if(bar){
    bar.hidden=!web.length;
    const tab=(label,pressed,click)=>{
      const b=document.createElement('button');
      b.textContent=label;b.setAttribute('aria-pressed',String(pressed));b.onclick=click;return b;
    };
    if(web.length)bar.replaceChildren(tab(boardText('Grid','Сетка'),!expanded,()=>{expanded=false;select(active);}),
      ...web.map(id=>tab(roster.get(id).name,expanded&&active===id,()=>{expanded=true;select(id);})));
  }
  const count = expanded ? 1 : size;
  const index = Math.max(0,Math.floor(rows.indexOf(active)/count));
  const visible = rows.slice(index*count,(index+1)*count);
  columns = count===3 ? 1 : visible.length<=2 ? visible.length || 1 : count===6 && visible.length>=5 ? 3 : 2;
  if (!visible.length) main.style.gridTemplateRows = main.style.gridTemplateColumns = '';
  $('#counter').textContent = (rows.length?index+1:0)+' / '+Math.ceil(rows.length/count);
  $('#prev').disabled = index===0;
  $('#next').disabled = (index+1)*count>=rows.length;
  $('#prev').onclick = ()=>select(rows[(index-1)*count]);
  $('#next').onclick = ()=>select(rows[(index+1)*count]);
  $('#empty').hidden = !!rows.length;
  $('#empty').textContent = order.length?boardText('All profiles are open separately', 'Все профили открыты отдельно'):boardText('Create a profile in the manager', 'Создайте профиль в менеджере');
  main.classList.toggle('vertical',count===3);
  for (const b of document.querySelectorAll('[data-size]')) b.setAttribute('aria-pressed',+b.dataset.size===count);
  const nodes = visible.map(id=>cards.get(id)||createCard(id));
  if (openTools && !nodes.includes(openTools)) setPanelTools(openTools,false);
  if (main.children.length!==nodes.length || nodes.some((n,i)=>main.children[i]!==n)) main.replaceChildren(...nodes);
  // @full-only
  for (const card of cards.values()) if (!card.isConnected) card.querySelector('.pick').checked=false;
  // @end-full
  visible.forEach(updateCard);
  // @full-only
  if (agentEnabled) relay.refresh();
  updateSelection();
  // @end-full
  renderRail();
  highlight(active);
  layout();
}
const matchSelector = '.agent-slot:not([hidden]) .agent-button';
const firstMatch = ()=>agentRail.querySelector(matchSelector);
const filter = $('#filter');
filter.oninput = filterProfiles;
filter.setAttribute('aria-controls','profiles');
function markMatch(button) {
  $('#profiles .match')?.classList.remove('match');
  if (!button) {
    filter.removeAttribute('aria-activedescendant');
    return;
  }
  button.classList.add('match');
  filter.setAttribute('aria-activedescendant',button.id);
  button.scrollIntoView({block:'nearest'});
}
filter.onfocus = ()=>markMatch(firstMatch());
filter.onblur = ()=>markMatch(null);
filter.onkeydown = event=>{
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !['ArrowDown','ArrowUp','Enter','Escape'].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key==='Escape') {
    if (!filter.value) return filter.blur();
    filter.value = '';
    filterProfiles(event);
    return;
  }
  const match = $('#profiles .match');
  if (!match) return;
  if (event.key==='Enter') {
    filter.blur();
    match.click();
    return;
  }
  const matches = [...agentRail.querySelectorAll(matchSelector)];
  const next = matches[matches.indexOf(match)+(event.key==='ArrowDown' ? 1 : -1)];
  if (next) markMatch(next);
};
function focusSearch() {
  if (document.body.classList.contains('collapsed')) $('#sidebar').click();
  filter.focus();
  filter.select();
}
const sidebarButton = $('#sidebar');
$('#quickSearch').onclick = focusSearch;
function syncSidebar() {
  const collapsed = document.body.classList.contains('collapsed');
  const label = (collapsed ? boardText('Expand', 'Развернуть') : boardText('Collapse', 'Свернуть'))+boardText(' profile sidebar', ' панель профилей');
  sidebarButton.setAttribute('aria-expanded',!collapsed);
  sidebarButton.setAttribute('aria-label',label);
  sidebarButton.title = label+(shortcuts.sidebar ? ' · '+chordLabel(shortcuts.sidebar) : '');
}
sidebarButton.onclick = ()=>{
  closeAgentDetails(false);
  closeNote(false);
  document.body.classList.toggle('collapsed');
  if (filter.value) {
    filter.value = '';
    filterProfiles();
  }
  syncSidebar();
  revealPage();
  save();
  layout();
};
for (const b of document.querySelectorAll('[data-size]')) b.onclick = ()=>{
  size=+b.dataset.size;expanded=false;save();render();
};
document.addEventListener('keydown',e=>{
  if ($('dialog[open]')) return;
  if (e.key==='Escape' && noteAnchor) {
    e.preventDefault();
    dismissNote();
    return;
  }
  if (e.key==='Escape' && detailAnchor) {closeAgentDetails();return;}
  // @full-only
  if (e.target.closest('#relayPanel')) return;
  if (e.key==='Escape'&&!$('#selection').hidden) {resetPages();return;}
  // @end-full
  if (e.key==='Escape'&&expanded&&!e.target.matches('input')) {expanded=false;render();}
});
function dismissNote() {
  const anchor = noteAnchor;
  const editing = notePanel.contains(document.activeElement);
  closeNote();
  if (editing) anchor.focus({preventScroll:true});
}
const atlasUrl = 'https://rullina.github.io/kvartal01/#atlas';
const atlasDrawer = $('#atlasDrawer'), atlasTab = $('#atlasTab');
const atlasGrip = $('#atlasGrip'), keyDialog = $('#keyDialog');
const atlasStatus = $('#atlasStatus'), atlasView = $('#atlasView');
let atlasHover, atlasTimeout, atlasAttempt = 0, hoverBlockedUntil = 0, atlasClosing = false;
function cancelAtlasHover() {
  clearTimeout(atlasHover);
}
function atlasState(state) {
  clearTimeout(atlasTimeout);
  atlasView.dataset.state = state;
  atlasView.setAttribute('aria-busy',state==='loading' || state==='slow');
  atlasStatus.hidden = state==='ready';
  atlasStatus.querySelector('strong').textContent = {
    loading:boardText('Opening Atlas…', 'Открываем Atlas…'),slow:boardText('Atlas is taking longer than usual', 'Atlas загружается дольше обычного'),
    error:boardText('Could not open Atlas', 'Не удалось открыть Atlas'),ready:''
  }[state];
  $('#retryAtlas').hidden = state==='loading' || state==='ready';
}
function loadAtlas() {
  const frame = $('#atlasFrame').content.firstElementChild.cloneNode(true);
  frame.name = 'atlas-'+(++atlasAttempt);
  frame.onload = ()=>{
    // Chromium can also fire load on an error document. The WebView2
    // navigation result is authoritative, even if it arrives first.
    if (frame.isConnected && atlasView.dataset.state!=='error') atlasState('ready');
  };
  frame.src = atlasUrl;
  if (document.activeElement===$('#retryAtlas')) $('#reloadAtlas').focus();
  atlasState('loading');
  atlasTimeout = setTimeout(()=>atlasState('slow'),8000);
  atlasView.querySelector('iframe')?.remove();
  atlasView.prepend(frame);
}
function openAtlas() {
  cancelAtlasHover();
  if ($('dialog[open]') || dragged) return;
  closeDownloads();
  closeAgentDetails(false);
  atlasDrawer.showModal();
  layout();
  if (!atlasAttempt || ['error','slow'].includes(atlasView.dataset.state)) loadAtlas();
  atlasDrawer.getBoundingClientRect();
  atlasDrawer.classList.add('visible');
  atlasTab.setAttribute('aria-expanded','true');
  syncKeys();
}
async function hideAtlas() {
  if (!atlasDrawer.open || atlasClosing) return;
  atlasClosing = true;
  atlasDrawer.classList.remove('visible');
  await Promise.allSettled(atlasDrawer.getAnimations().map(animation=>animation.finished));
  atlasDrawer.close();
}
atlasTab.onpointerenter = event=>{
  if (event.pointerType!=='mouse' || event.buttons || performance.now()<hoverBlockedUntil) return;
  cancelAtlasHover();
  atlasHover = setTimeout(()=>{
    if (downloadPanel.hidden && !document.hidden && atlasTab.matches(':hover')) openAtlas();
  },360);
};
atlasTab.onpointerleave = cancelAtlasHover;
atlasTab.onpointerdown = cancelAtlasHover;
window.addEventListener('blur',cancelAtlasHover);
atlasTab.onclick = openAtlas;
$('#reloadAtlas').onclick = $('#retryAtlas').onclick = loadAtlas;
$('#closeAtlas').onclick = hideAtlas;
atlasDrawer.oncancel = event=>{event.preventDefault();hideAtlas();};
atlasDrawer.onclose = ()=>{
  if (atlasDrawer.open) return;
  atlasClosing = false;
  hoverBlockedUntil = performance.now()+450;
  cancelAtlasHover();
  atlasDrawer.classList.remove('visible');
  atlasTab.setAttribute('aria-expanded','false');
  syncKeys();
  layout();
  atlasTab.focus({preventScroll:true});
};
let gestureStart, wheelX = 0, wheelAt = 0;
atlasGrip.onpointerdown = event=>{
  if (!event.isPrimary || event.button!==0 || event.target.closest('button')) return;
  gestureStart = {id:event.pointerId,x:event.clientX,y:event.clientY};
  atlasGrip.setPointerCapture(event.pointerId);
};
atlasGrip.onlostpointercapture = ()=>gestureStart=null;
atlasGrip.onpointerup = event=>{
  if (gestureStart?.id!==event.pointerId) return;
  const dx = gestureStart.x-event.clientX, dy = Math.abs(gestureStart.y-event.clientY);
  gestureStart = null;
  if (dx>=56 && dx>dy*1.5) hideAtlas();
};
atlasGrip.addEventListener('wheel',event=>{
  const scale = event.deltaMode===1 ? 16 : event.deltaMode===2 ? atlasGrip.clientWidth : 1;
  const left = -event.deltaX*scale;
  if (event.ctrlKey || event.shiftKey || left<=Math.abs(event.deltaY)*scale*1.5) {wheelX=0;return;}
  event.preventDefault();
  if (performance.now()-wheelAt>180) wheelX = 0;
  wheelAt = performance.now();
  wheelX += left;
  if (wheelX>=56) {wheelX=0;hideAtlas();}
},{passive:false});
function stepProfile(offset) {
  const index = rows.indexOf(active)+offset;
  if (rows[index]) select(rows[index]);
}
const clickCard = selector=>cards.get(active)?.querySelector(selector)?.click();
function stepHistory(action) {
  const focused = document.hasFocus() ? document.activeElement?.closest('main article') : null;
  const card = focused || cards.get(active);
  if (card?.isConnected) card.querySelector('[data-action="'+action+'"]').click();
}
const keyActions = {
  atlas:['Atlas Live',openAtlas,'F8',true],
  sidebar:[boardText('Profile sidebar', 'Панель профилей'),()=>$('#sidebar').click(),'F9',true],
  prev:[boardText('Previous page', 'Предыдущая страница'),()=>$('#prev').click(),'Ctrl+PageUp',true],
  next:[boardText('Next page', 'Следующая страница'),()=>$('#next').click(),'Ctrl+PageDown',true],
  prevProfile:[boardText('Previous profile', 'Предыдущий профиль'),()=>stepProfile(-1)],
  nextProfile:[boardText('Next profile', 'Следующий профиль'),()=>stepProfile(1)],
  flag:[boardText('Profile flag', 'Флажок профиля'),()=>toggleBookmark(active)],
  search:[boardText('Find profile', 'Поиск профиля'),focusSearch,'Ctrl+KeyK'],
  address:[boardText('Address bar', 'Строка адреса'),()=>{
    const card = cards.get(active);
    setPanelTools(card,true);
    card?.querySelector('.address').focus();
  },'Ctrl+KeyL'],
  rename:[boardText('Rename profile', 'Переименовать профиль'),()=>clickCard('.name'),'F2'],
  enlarge:[boardText('Expand or restore panel', 'Развернуть или вернуть панель'),()=>clickCard('.expand')],
  stack:[boardText('Three stacked panels', 'Три панели столбиком'),()=>document.querySelector('[data-size="3"]').click()],
  downloads:[boardText('Downloads', 'Загрузки'),()=>downloadButton.click()],
  back:[boardText('Go back', 'Назад по истории'),()=>stepHistory('back')],
  forward:[boardText('Go forward', 'Вперёд по истории'),()=>stepHistory('forward')],
  reload:[boardText('Reload page', 'Обновить страницу'),()=>clickCard('[data-action=reload]')],
  home:[boardText('Home page', 'Домашняя страница'),()=>clickCard('[data-action=home]')]
};
const defaultKeys = Object.fromEntries(Object.entries(keyActions).map(([id,action])=>[id,action[2] || '']));
let shortcuts = {...defaultKeys};
const modifiers = ['Ctrl','Alt','Shift','Win'];
function readChord(chord) {
  if (typeof chord!=='string') return null;
  const parts = chord.split('+'), raw = parts.pop();
  const code = /^[0-9]$/.test(raw) ? 'Digit'+raw : raw;
  if (!/^[A-Za-z][A-Za-z0-9]{0,31}$/.test(code) || code==='Escape' ||
      /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(code) ||
      parts.some((part,index)=>!modifiers.includes(part)||parts.indexOf(part)!==index)) return null;
  return {code,parts,key:[...modifiers.filter(part=>parts.includes(part)),code].join('+')};
}
try {
  const stored = JSON.parse(localStorage.getItem('boardShortcuts'));
  // Existing custom bindings take priority over defaults added in this release.
  const assigned = new Set();
  for (const action of Object.keys(keyActions)) {
    const saved = stored?.[action];
    const chord = readChord(saved);
    if (saved==='') shortcuts[action] = '';
    else if (chord && !assigned.has(chord.key)) {
      shortcuts[action] = chord.key;
      assigned.add(chord.key);
    }
  }
  for (const action of Object.keys(keyActions))
    if (stored?.[action]==null && assigned.has(shortcuts[action])) shortcuts[action] = '';
} catch {}
const keyNames = {
  ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Space:boardText('Space', 'Пробел'),Backquote:'`',
  Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",
  Comma:',',Period:'.',Slash:'/',IntlBackslash:'\\ (ISO)'
};
function chordLabel(key) {
  const chord = readChord(key);
  if (!chord) return '';
  const {parts,code} = chord;
  return [...parts,keyNames[code] || code.replace(/^(Key|Digit)(?=.$)/,'').replace(/^Numpad/,'Num ')].join('+');
}
function virtualKey(code) {
  if (/^(Key[A-Z]|Digit[0-9])$/.test(code)) return code.at(-1).charCodeAt(0);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return 111+Number(code.slice(1));
  if (/^Numpad[0-9]$/.test(code)) return 96+Number(code.at(-1));
  return {Backspace:8,Tab:9,Enter:13,Pause:19,Space:32,PageUp:33,PageDown:34,End:35,Home:36,
    ArrowLeft:37,ArrowUp:38,ArrowRight:39,ArrowDown:40,Insert:45,Delete:46,NumpadMultiply:106,
    NumpadAdd:107,NumpadSubtract:109,NumpadDecimal:110,NumpadDivide:111,Semicolon:186,Equal:187,
    Comma:188,Minus:189,Period:190,Slash:191,Backquote:192,BracketLeft:219,Backslash:220,
    BracketRight:221,Quote:222,IntlBackslash:226}[code];
}
function syncKeys() {
  const keys = Object.entries(shortcuts).flatMap(([action,key])=>{
    const chord = readChord(key);
    if (!chord || (key===defaultKeys[action] && !keyActions[action][3])) return [];
    const {code,parts} = chord, vk = virtualKey(code);
    // Unmodified typing and editing keys are handled only in the board shell.
    if (!vk || (!parts.some(part=>part==='Ctrl'||part==='Alt'||part==='Win') && !/^F[0-9]+$/.test(code)) ||
        (parts.includes('Ctrl') && parts.includes('Alt'))) return [];
    return [{key,label:chordLabel(key),vk,modifiers:parts.reduce((mask,part)=>
      mask|{Alt:1,Ctrl:2,Shift:4,Win:8}[part],0)}];
  });
  send({type:'shortcuts',keys:keyDialog.open ? [] : keys,drawer:atlasDrawer.open});
  const title = (id,label)=>label+(shortcuts[id] ? ' · '+chordLabel(shortcuts[id]) : '');
  $('#boardKeys').title = boardText('Set board shortcuts', 'Настроить горячие клавиши доски');
  atlasTab.title = title('atlas',boardText('Open Atlas Live', 'Открыть Atlas Live'));
  const atlasClose = $('#closeAtlas');
  const atlasKey = chordLabel(shortcuts.atlas);
  atlasClose.title = atlasClose.textContent = boardText('Close · Esc', 'Закрыть · Esc')+(atlasKey ? ' / '+atlasKey : '');
  $('#prev').title = title('prev',boardText('Previous page', 'Предыдущая страница'));
  $('#next').title = title('next',boardText('Next page', 'Следующая страница'));
  const searchTitle = title('search',boardText('Find profile', 'Поиск профиля'));
  filter.placeholder = $('#quickSearch').title = searchTitle;
  filter.title = searchTitle+boardText(' · ↑ ↓ Select · Enter Open · Esc Clear', ' · ↑ ↓ выбрать · Enter открыть · Esc очистить');
  syncSidebar();
}
function boardShortcut(key,event) {
  if (atlasDrawer.open) {
    if (key==='Escape' || key===shortcuts.atlas) {event?.preventDefault();hideAtlas();}
    return;
  }
  if ($('dialog[open]')) return;
  if (noteAnchor && key==='Escape') {dismissNote();return;}
  if (notePanel.contains(document.activeElement)) return;
  const action = Object.keys(shortcuts).find(id=>shortcuts[id] && shortcuts[id]===key);
  if (!action) return;
  if (event?.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])') &&
      (event.target.matches('.rename') || (!event.ctrlKey && !event.altKey && !event.metaKey &&
       !/^F[0-9]+$/.test(event.code)))) return;
  event?.preventDefault();
  keyActions[action][1]();
}
function eventChord(event) {
  if (event.isComposing || event.getModifierState('AltGraph')) return null;
  const code = event.code || event.key;
  return readChord([event.ctrlKey && 'Ctrl',event.altKey && 'Alt',event.shiftKey && 'Shift',
    event.metaKey && 'Win',code].filter(Boolean).join('+'));
}
const keyFeedback = $('#keyFeedback');
const keyHint = keyFeedback.textContent;
let recording;
function saveKeys() {
  try {localStorage.setItem('boardShortcuts',JSON.stringify(shortcuts));}
  catch {keyFeedback.textContent=boardText('Could not save shortcuts.', 'Не удалось сохранить горячие клавиши.');}
  syncKeys();
}
function stopRecording() {
  recording?.setAttribute('aria-pressed','false');
  recording = null;
}
function renderKeys() {
  $('#keyChoices').replaceChildren(...Object.entries(keyActions).map(([action,[title]])=>{
    const row = document.createElement('div'), label = document.createElement('span');
    const record = document.createElement('button'), clear = document.createElement('button');
    row.className = 'key-row';
    label.textContent = title;
    record.className = 'record-key';
    record.setAttribute('aria-pressed','false');
    record.setAttribute('aria-label',title);
    record.textContent = chordLabel(shortcuts[action]) || boardText('Assign', 'Назначить');
    record.onclick = ()=>{
      if (recording===record) {stopRecording();keyFeedback.textContent=keyHint;return;}
      stopRecording();
      recording = record;
      record.setAttribute('aria-pressed','true');
      keyFeedback.textContent=boardText('Press the shortcut for “', 'Нажмите сочетание для действия «')+title+boardText('”. Press Esc to cancel.', '». Esc отменяет запись.');
      record.focus();
    };
    record.onkeydown = event=>{
      if (recording!==record) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key==='Escape') {stopRecording();keyFeedback.textContent=keyHint;return;}
      if (event.repeat) return;
      const chord = eventChord(event);
      if (!chord) return;
      const conflict = Object.keys(shortcuts).find(id=>id!==action && shortcuts[id]===chord.key);
      if (conflict) {keyFeedback.textContent=boardText('Shortcut already assigned to ', 'Сочетание уже назначено: ')+keyActions[conflict][0];return;}
      shortcuts[action] = chord.key;
      stopRecording();
      record.textContent = chordLabel(chord.key);
      clear.disabled = false;
      keyFeedback.textContent = keyHint;
      saveKeys();
    };
    record.onblur = ()=>{if (recording===record) {stopRecording();keyFeedback.textContent=keyHint;}};
    clear.className = 'clear-key';
    clear.append(icon('close'));
    clear.title = boardText('Remove shortcut · ', 'Снять сочетание · ')+title;
    clear.setAttribute('aria-label',clear.title);
    clear.disabled = !shortcuts[action];
    clear.onclick = ()=>{
      shortcuts[action] = '';
      record.textContent = boardText('Assign', 'Назначить');
      record.focus();
      clear.disabled = true;
      saveKeys();
    };
    row.append(label,record,clear);
    return row;
  }));
}
$('#boardKeys').onclick = ()=>{
  keyFeedback.textContent = keyHint;
  $('#safeRight').value = safeRight;
  closeAgentDetails(false);
  renderKeys();
  keyDialog.showModal();
  syncKeys();
  layout();
};
$('#safeRight').onchange = event=>{
  const input = event.target;
  if (!Number.isInteger(input.valueAsNumber) || !input.validity.valid) {input.value=safeRight;return;}
  safeRight = input.valueAsNumber;
  fitToolbar();
  save();
};
$('#resetKeys').onclick = ()=>{
  shortcuts = {...defaultKeys};
  renderKeys();
  saveKeys();
};
$('#closeKeys').onclick = ()=>keyDialog.close();
keyDialog.onclose = ()=>{stopRecording();syncKeys();layout();$('#boardKeys').focus();};
document.addEventListener('keydown',event=>{
  if (event.defaultPrevented || event.repeat) return;
  const chord = eventChord(event);
  if (chord || event.key==='Escape') boardShortcut(chord?.key || 'Escape',event);
});
let previousRoster;
bridge.addEventListener('message',({data})=>{
  // @full-only
  if(data.type==='visibleAgent'){
    sharedTabs=new Set(data.ids);
    const ids=data.ids||[];
    $('#visibleStop').hidden=!ids.length;
    $('#visibleControls').classList.toggle('sharing',!!ids.length);
    $('#visibleState').textContent=ids.map(id=>(roster.get(id)?.name||'')+' · '+data.actions[id]).join(' / ')||'Агент отключён';
    $('#visibleState').title=$('#visibleState').textContent;
    return;
  }
  if (data.type==='agentMode') return applyMode(data);
  if (!agentEnabled && ['relay','summary','jobs','jobsError'].includes(data.type)) return;
  if (data.type==='relay') return relay.receive(data);
  if (data.type==='summary') return receivePages(data);
  if (data.type==='jobs'||data.type==='jobsError') return showJobs(data);
  // @end-full
  if (data.type==='totp') {
    const state = otpStates.get(data.id);
    if (!state || state.account !== data.account || state.epoch !== data.epoch) return;
    if (data.unavailable) {
      state.unavailable = true;
      updateOtp(data.id);
    } else if (/^\d{6}$/.test(data.value) && data.expires*1000 > Date.now()) {
      Object.assign(state,{code:data.value,expires:data.expires,next:0,unavailable:false});
      updateOtp(data.id);
    }
    return;
  }
  if (data.type==='atlasError') {
    if (data.name===atlasView.querySelector('iframe')?.name && data.name) atlasState('error');
    return;
  }
  if (data.type==='shortcut') { boardShortcut(data.text); return; }
  if (data.type==='window') {
    windowControls.hidden = false;
    const button = windowControls.querySelector('[data-window=maximize]');
    const label = data.maximized ? boardText('Restore window', 'Восстановить окно') : boardText('Maximize window', 'Развернуть окно');
    button.title = label;
    button.setAttribute('aria-label',label);
    button.replaceChildren(icon(data.maximized ? 'restore' : 'expand'));
    fitToolbar();
    return;
  }
  if (data.type==='notice') return notice(boardMessage(data.text));
  if (data.type==='floating' && roster.has(data.id)) {
    // Apply the move immediately, even if a manager poll is still in flight.
    roster.get(data.id).running = data.running;
    previousRoster = null;
    lastLayout = null;
    if (data.running) render();
    else select(data.id);
    return;
  }
  if (data.type==='downloads') return showDownloads(data);
  if (data.type==='focus') {
    closeDownloads();
    setPanelTools(openTools,false);
    return highlight(data.id);
  }
  if (data.type==='page' && roster.has(data.id)) {
    pages.set(data.id,data);
    updateCard(data.id);
    updateAgent(data.id);
    if (detailId===data.id) showAgentDetails(data.id,detailAnchor);
    // @full-only
    updateSelection();
    if (agentEnabled) relay.refresh();
    // @end-full
    return;
  }
  if (data.type!=='roster') return;
  // @full-only
  if (agentEnabled && Number.isInteger(data.outstanding)) showCount(data.outstanding);
  // @end-full
  const snapshot = JSON.stringify(data.profiles);
  if (snapshot===previousRoster) return;
  previousRoster = snapshot;
  // @full-only
  if (answerSound.checked && data.profiles.some(p=>p.answers>roster.get(p.id)?.answers))
    send({type:'answerChime'});
  // @end-full
  roster.clear();
  for (const p of data.profiles) roster.set(p.id,p);
  for (const id of cards.keys()) if (!roster.has(id)) {
    const card = cards.get(id);
    if (card===openTools) setPanelTools(card,false);
    for (const node of card.querySelectorAll('.view,.profile-badge,.panel-tools')) viewSizes.unobserve(node);
    pages.delete(id);
    cards.delete(id);
    otpStates.delete(id);
  }
  order = [...new Set([...order.filter(id=>roster.has(id)),...roster.keys()])];
  // @full-only
  checkHandoffs();
  // @end-full
  render();
});
// @full-only
const queue = $('#queue');
let pending = '', poll, initialLimit = true, jobs = [];
let sequence = 0, reading;
function selectedIds() {
  return [...main.querySelectorAll('.pick:checked')].map(node=>node.closest('article').dataset.id);
}
function updateSelection() {
  const count = selectedIds().length;
  $('#selection').hidden = !count;
  $('#prepare').textContent = boardText('To Codex · ', 'В Codex · ')+count;
  $('#prepare').dataset.count = count;
  $('#prepare').setAttribute('aria-label',boardText('Send selected pages to Codex · ', 'Передать выбранные страницы в Codex · ')+count);
}
function resetPages() {
  for (const pick of main.querySelectorAll('.pick')) pick.checked=false;
  updateSelection();
}
$('#resetPages').onclick = resetPages;
$('#prepare').onclick = ()=>preparePages(selectedIds());
function preparePages(ids) {
  if (!agentEnabled || modeSwitch.disabled || !ids.length || reading || queue.open) return;
  const selection = ids.map(id=>({id,epoch:pages.get(id).epoch}));
  const request = ++sequence;
  const timeout = setTimeout(()=>{
    reading = null;
    notice(boardText('Pages did not respond. Select them again.', 'Страницы не ответили. Повторите выбор.'));
  },10000);
  reading = {request,selection,timeout};
  send({type:'summary',request,selection});
}
function receivePages(data) {
  if (!reading || reading.request!==data.request) return;
  const {selection,timeout} = reading;
  clearTimeout(timeout);
  reading = null;
  if (data.error) return notice(boardMessage(data.error));
  if (data.sources?.length!==selection.length || selection.some(({id,epoch})=>
      !cards.get(id)?.isConnected || pages.get(id)?.epoch!==epoch))
    return notice(boardText('Page changed. Select it again.', 'Страница изменилась. Повторите выбор.'));
  resetPages();
  openQueue(data.sources);
}
function showCount(count) {
  const title=count ? boardText('Codex tasks · ', 'Задачи Codex · ')+count : boardText('Codex tasks', 'Задачи Codex');
  $('#agents span').textContent=title;
  $('#agents').title=title;
  $('#agents').setAttribute('aria-label',title);
  $('#agents').dataset.count=count || '';
  fitToolbar();
}
$('#limit').oninput = ()=>initialLimit=false;
function jobsRequest(type, extra={}) {
  if (!agentEnabled || pending) return;
  pending = type;
  clearTimeout(poll);
  $('#enqueue').disabled = true;
  $('#tasks').readOnly = type==='enqueue';
  for (const field of $('#sources').querySelectorAll('textarea')) field.readOnly = type==='enqueue';
  send({type,...extra});
}
function tasks() {
  return $('#tasks').value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
}
function updateTotal() {
  const lines = tasks().length, count = $('#sources').childElementCount;
  const total = lines*Math.max(1,count);
  $('#total').textContent = (count>1 ? lines+' × '+count+' = ' : '') + total+boardText(' of 64', ' из 64');
  $('#total').classList.toggle('excess',total>64);
}
$('#tasks').oninput = updateTotal;
queue.addEventListener('input',()=>$('#feedback').textContent='');
function setSources(sources) {
  $('#sources').replaceChildren(...sources.map(({label,text},i)=>{
    const item = document.createElement('label');
    item.textContent = item.title = label;
    const field = document.createElement('textarea');
    if (!i) field.id = 'context';
    field.rows = 4;
    field.maxLength = 4000;
    field.value = text;
    field.dataset.label = label;
    item.append(field);
    return item;
  }));
  $('#material').hidden = !sources.length;
  updateTotal();
}
function openQueue(sources=[]) {
  if (!agentEnabled || modeSwitch.disabled || queue.open || pending==='enqueue') return;
  if (reading) {clearTimeout(reading.timeout);reading=null;}
  setSources(sources);
  $('#jobFilter').value = 'all';
  queue.showModal();
  layout();
  $('#tasks').focus();
  queue.scrollTop = 0;
  jobsRequest('jobs');
}
const states = {queued:boardText('Queued', 'В очереди'), running:boardText('In progress', 'В работе'), done:boardText('Ready', 'Готово'), failed:boardText('Error', 'Ошибка'), cancelled:boardText('Canceled', 'Отменено')};
const unfinished = job=>job.state==='running'||job.state==='queued';
function renderJobs() {
  $('#history').hidden = !jobs.length;
  const filter = $('#jobFilter').value;
  const list = jobs.filter(job=>filter==='all'||(filter==='active'?unfinished(job):job.state===filter));
  const container = $('#jobs');
  const kept = new Set(list.map(job=>job.id));
  for (const row of [...container.children]) if (!kept.has(row.id)) row.remove();
  // Preserve expanded results, text selection and keyboard focus during polling.
  let index = 0;
  for (const job of list.reverse()) {
    let row = document.getElementById(job.id);
    if (!row) {
      row = document.createElement('details');
      row.id = job.id;
    }
    if (container.children[index]!==row) container.insertBefore(row,container.children[index]||null);
    index++;
    if (row.dataset.state===job.state) continue;
    row.dataset.state = job.state;
    const title = document.createElement('summary');
    const badge = document.createElement('span');
    badge.textContent = states[job.state];
    title.append(badge,(job.label?job.label+' · ':'')+job.task);
    const result = document.createElement('p');
    result.textContent = (job.state === 'failed' ? displayError(job.result) : job.result) || '';
    row.replaceChildren(title,result);
    if (job.state==='failed'||job.state==='queued') {
      const button = document.createElement('button');
      const retry = job.state==='failed';
      button.textContent = retry?boardText('Retry', 'Повторить'):boardText('Cancel', 'Отменить');
      button.onclick = ()=>jobsRequest(retry?'retry':'cancel',{job:job.id});
      row.append(button);
    }
  }
  if (!list.length) container.textContent = boardText('No tasks with this status', 'Нет задач с таким статусом');
  else if (container.firstChild?.nodeType===Node.TEXT_NODE) container.firstChild.remove();
}
$('#jobFilter').onchange = renderJobs;
function showJobs(data) {
  const operation = pending;
  pending = '';
  $('#enqueue').disabled = false;
  $('#tasks').readOnly = false;
  for (const field of $('#sources').querySelectorAll('textarea')) field.readOnly = false;
  $('#feedback').textContent = displayError(boardMessage(data.text)) || '';
  if (data.type==='jobsError') {
    if (queue.open && operation!=='jobs') poll = setTimeout(()=>jobsRequest('jobs'),2000);
    return;
  }
  if (initialLimit && data.limit) {
    $('#limit').value = data.limit;
    initialLimit = false;
  }
  if (operation==='enqueue') {
    $('#tasks').value = '';
    setSources([]);
    $('#jobFilter').value = 'all';
  }
  jobs = data.jobs || [];
  const count = jobs.filter(unfinished).length;
  showCount(count);
  if (!queue.open) return;
  renderJobs();
  if (count) poll = setTimeout(()=>jobsRequest('jobs'),2000);
}
$('#agents').onclick = ()=>openQueue();
$('#closeQueue').onclick = ()=>queue.close();
queue.onclose = ()=>{
  clearTimeout(poll);
  setSources([]);
  layout();
};
$('#clearJobs').onclick = ()=>jobsRequest('clear');
$('#enqueue').onclick = ()=>{
  const lines = tasks();
  const sources = [...$('#sources').querySelectorAll('textarea')].map(field=>({
    label:field.dataset.label,text:field.value
  }));
  if (!lines.length || lines.some(t=>t.length>1024)) {
    $('#feedback').textContent=boardText('Enter a task. Use up to 1024 characters per line.', 'Введите задачу. До 1024 символов в строке.');
    return;
  }
  if (lines.length*Math.max(1,sources.length)>64) {
    $('#feedback').textContent=boardText('You can run up to 64 tasks at once, counting all pages.', 'С учётом страниц можно запустить до 64 задач за раз.');
    return;
  }
  if (sources.some(s=>!s.text.trim())) {
    $('#feedback').textContent=boardText('Check empty page excerpts.', 'Проверьте пустые фрагменты страниц.');
    return;
  }
  if (!$('#limit').reportValidity()) return;
  jobsRequest('enqueue',{tasks:lines,limit:Number($('#limit').value),sources:sources.length?sources:null});
};
let sharedTabs=new Set();
$('#secondScreen').onclick=()=>send({type:'secondScreen'});
$('#visibleGrant').onclick=()=>{
  if(!active)return;
  if(sharedTabs.has(active)||confirm('Открыть локальному агенту видимый текст и ссылки плитки «'+roster.get(active).name+'»? Разрешены прокрутка и переходы внутри сайта. Повторное нажатие отключит плитку.'))
    send({type:'visibleGrant',id:active});
};
$('#visibleBatch').onclick=()=>{
  const ids=[...main.children].map(c=>c.dataset.id).filter(id=>roster.has(id)&&!sharedTabs.has(id));
  if(ids.length&&confirm('Разрешить чтение текста, прокрутку и переходы внутри сайта для видимых плиток?\n'+ids.map(id=>roster.get(id).name).join('\n')))
    for(const id of ids)send({type:'visibleGrant',id});
};
$('#visibleStop').onclick=()=>send({type:'visibleStop'});
const modeSwitch=$('#agentMode');
let agentEnabled=false, relay;
modeSwitch.onclick=()=>{
  if (relay?.busy() || pending || reading) return notice(boardText('Wait for the Codex operation to finish.', 'Дождитесь завершения операции Codex.'));
  modeSwitch.disabled=true;
  $('#relayPanel').inert=true;
  send({type:'agentMode',enabled:!agentEnabled});
};
function applyMode({enabled,error}) {
  modeSwitch.disabled=false;
  $('#relayPanel').inert=false;
  if (error) notice(boardMessage(error));
  if (agentEnabled===enabled) return;
  agentEnabled=enabled;
  modeSwitch.setAttribute('aria-checked',String(enabled));
  document.body.classList.toggle('agent',enabled);
  $('#agents').hidden=$('#bridgeToggle').hidden=!enabled;
  if (enabled) {
    showCount(0);
    relay ??= setupRelay({$,main,pages,roster,send,layout});
  } else {
    clearTimeout(poll);
    clearTimeout(reading?.timeout);
    reading=null;
    resetPages();
    relay.hide();
    showCount(0);
  }
  fitToolbar();
  layout();
}
// @end-full
fitToolbar();
send({type:'ready'});
syncKeys();
