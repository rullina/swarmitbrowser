"use strict";
const $ = selector => document.querySelector(selector);
const bridge = window.chrome.webview;
const send = data => bridge.postMessage(data);
const framePath='M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z';
const icons = {
  keys:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12.2h.1M10 12.2h.1M14 12.2h.1M18 12.2h.1M8 15.5h8',
  download:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6.5v11m-4.5-4.6 4.5 4.6 4.5-4.6',
  reveal:'M2 8V6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8h20',
  down:'M5 9l7 7 7-7',
  rail:framePath+' M9 4v16 M5.3 8h.6m-.6 3h.6m-.6 3h.6',
  single:framePath, split:framePath+' M12 4v16', grid:framePath+' M12 4v16 M2 12h20',
  six:framePath+' M9 4v16 M15 4v16 M2 12h20',
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7', close:'M6 6l12 12M6 18L18 6',
  grip:'M9 5v1m0 5v1m0 5v1M15 5v1m0 5v1m0 5v1', plus:'M5 12h14M12 5v14',
  reload:'M20 5v6h-6 M20 11a8 8 0 1 0-1 6', home:'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  addon:'M4 4h5a3 3 0 1 1 6 0h4v5a3 3 0 1 1 0 6v5h-5a3 3 0 1 0-6 0H4z',
  expand:'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6', restore:'M10 4v6H4m10-6v6h6M10 20v-6H4m10 6v-6h6',
  key:'M13 11a5 5 0 1 0-1-2L3 18v3h4v-3h3v-3z', copy:'M9 9h11v12H9zM15 6V3H4v12h2',
  outside:'M14 3h7v7M21 3L10 14M10 5H4v15h15v-6'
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
const labels = {generating:'◌ Генерирует',done:'✓ Готово',limit:'! Лимит',idle:'○ Свободен',login:'⚿ Вход',browser:'▣ Браузер'};
let order = [], active, dragged, columns, timer, lastLayout, expanded = false;
let size = innerWidth >= 1800 ? 6 : 4;
try {
  const saved = JSON.parse(localStorage.getItem('board'));
  if (Array.isArray(saved?.order)) order = [...new Set(saved.order)];
  if ([1,2,4,6].includes(saved?.size)) size = saved.size;
  document.body.classList.toggle('collapsed', saved?.collapsed ?? innerWidth < 1150);
} catch {}
const roster = new Map(), pages = new Map(), cards = new Map();
const main = $('main');
let rows = [];
function notice(text) {
  clearTimeout(timer);
  $('output').textContent = text;
  $('output').hidden = false;
  timer = setTimeout(()=> $('output').hidden = true, 3300);
}
function save() {
  try { localStorage.setItem('board', JSON.stringify({size,order,collapsed:document.body.classList.contains('collapsed')})); }
  catch { notice('Не удалось сохранить раскладку'); }
}
function layout() {
  const views = dragged || $('dialog[open]') ? [] : [...main.children].map(card => {
    const {left,top,width,height} = card.querySelector('.view').getBoundingClientRect();
    return {id:card.dataset.id,left,top,width,height};
  });
  const body = {type:'layout',views,ratio:devicePixelRatio};
  if (!downloadPanel.hidden) {
    const anchor=downloadButton.getBoundingClientRect();
    downloadPanel.style.left=Math.max(8,Math.min(innerWidth-downloadPanel.offsetWidth-8,
      anchor.left+(anchor.width-downloadPanel.offsetWidth)/2))+'px';
    downloadPanel.style.top=(anchor.bottom+6)+'px';
    const {left,top,width,height}=downloadPanel.getBoundingClientRect();
    body.overlay={left,top,width,height};
  }
  const key = JSON.stringify(body);
  if (lastLayout !== key) { lastLayout = key; send(body); }
}
const downloadPanel = $('#downloads'), downloadButton = $('#downloadButton');
function closeDownloads(focus=false) {
  if (downloadPanel.hidden) return;
  downloadPanel.hidden=true;
  downloadButton.setAttribute('aria-expanded','false');
  if (focus) downloadButton.focus({preventScroll:true});
  layout();
}
downloadButton.onclick = ()=>{
  if (!downloadPanel.hidden) return closeDownloads(true);
  downloadPanel.hidden=false;
  downloadButton.setAttribute('aria-expanded','true');
  downloadButton.classList.remove('unread');
  layout();
  send({type:'downloads'});
  downloadPanel.focus({preventScroll:true});
};
$('#clearDownloads').onclick = ()=>send({type:'clearDownloads'});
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
    const row=event.target.closest('.downloadRow') || $('.downloadRow');
    if (row) {event.preventDefault();row.querySelector('.file').click();}
  }
};
const fileSize = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
function formatBytes(bytes) {
  let index=0;
  while (bytes>=1024 && index<3) {bytes/=1024;index++;}
  return fileSize.format(bytes)+' '+['Б','КБ','МБ','ГБ'][index];
}
function downloadRow(file) {
  const row=$('#downloadItem').content.firstElementChild.cloneNode(true);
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
  button.title=label+' · Перетащить или скопировать';
  button.setAttribute('aria-label','Скопировать файл '+label);
  reveal.setAttribute('aria-label','Показать в Проводнике · '+label);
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
  if (!recent.length) downloadButton.classList.remove('unread');
  else if (added && downloadPanel.hidden) downloadButton.classList.add('unread');
  const key=JSON.stringify(recent);
  if (key===lastFiles) return;
  lastFiles=key;
  const restore=downloadPanel.contains(document.activeElement);
  $('#downloadList').replaceChildren(...recent.map(downloadRow));
  $('#downloadEmpty').hidden=!!recent.length;
  $('#downloadHint').hidden=$('#clearDownloads').hidden=!recent.length;
  if (restore) downloadPanel.focus({preventScroll:true});
  if (!downloadPanel.hidden) layout();
}
// The native views must also follow changes inside a fixed-size card.
const viewSizes = new ResizeObserver(layout);
viewSizes.observe(main);
viewSizes.observe(downloadPanel);
viewSizes.observe(document.querySelector("header"));
window.addEventListener('resize',layout);
function external(p) { send({type:'external',id:p.id,epoch:p.revision}); }
function person(p, dock) {
  const button = document.createElement('button');
  button.className = dock ? 'chip' : 'person';
  const face = document.createElement('img');
  face.alt = '';
  face.src = p.photo;
  const name = document.createElement('span');
  name.textContent = p.name;
  button.append(face,name);
  button.dataset.id = p.id;
  button.title = p.name;
  if (dock) {
    const signal = document.createElement('strong');
    signal.textContent = labels[p.state] || labels.browser;
    signal.className = p.state || 'browser';
    button.append(signal);
    button.onclick = ()=>external(p);
  } else {
    button.id = 'profile-'+p.id;
    button.setAttribute('aria-current',p.id===active);
    if (cards.get(p.id)?.isConnected) button.append(document.createElement('i'));
    button.onclick = ()=>p.running ? external(p) : select(p.id);
    if (!p.running) button.ondblclick = ()=>expand(p.id);
    draggable(button,p.id);
  }
  return button;
}
function sidebar(event) {
  const normalize = text=>text.toLowerCase().replaceAll('ё','е').trim();
  const query = normalize(filter.value);
  const target = event?.type==='input' ? null : $('#profiles .match')?.id;
  const profiles = order.map(id=>roster.get(id));
  const buttons = profiles.filter(p=>normalize(p.name+' '+(p.character||'')).includes(query)).map(p=>{
    const row = document.createElement('div');
    row.className = 'row';
    const separate = document.createElement('button');
    separate.append(icon('outside'));
    separate.title = p.running ? 'Перейти к отдельному окну' : 'Открыть отдельно · сеанс обычного браузера';
    separate.setAttribute('aria-label',separate.title+' · '+p.name);
    separate.onclick = ()=>external(p);
    row.append(person(p,false),separate);
    return row;
  });
  if (!buttons.length && query) {
    const empty = document.createElement('div');
    empty.className = 'no-match';
    empty.setAttribute('role','status');
    empty.textContent = 'Профиль не найден';
    buttons.push(empty);
  }
  $('#profiles').replaceChildren(...buttons);
  if (filter===document.activeElement) {
    const previous = target && document.getElementById(target);
    markMatch(previous || $('#profiles .person'));
  }
  const externalWindows = profiles.filter(p=>p.running);
  $('footer').hidden = !externalWindows.length;
  $('footer').replaceChildren(...externalWindows.map(p=>person(p,true)));
}
function select(id) {
  active = id;
  render();
  $('#profiles [aria-current=true]')?.scrollIntoView({block:'nearest'});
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
function createCard(id) {
  const card = $('#panel').content.firstElementChild.cloneNode(true);
  const find = s=>card.querySelector(s);
  card.dataset.id = id;
  decorate(card);
  draggable(card,id,find('.handle'));
  const action = (type,extra={})=>send({type,id,epoch:pages.get(id)?.epoch||0,...extra});
  find('.expand').onclick = ()=>expand(id);
  const title = find('.name');
  title.onclick = ()=>{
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
    if (event.key==='Enter') action('navigate',{text:address.value});
    if (['Enter','Escape'].includes(event.key)) address.blur();
  };
  for (const button of card.querySelectorAll('[data-action]')) {
    button.onclick = ()=>action(button.dataset.action,{account:Number(find('select').value)});
  }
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
  card.onpointerdown = ()=>highlight(id);
  viewSizes.observe(find('.view'));
  cards.set(id,card);
  return card;
}
function highlight(id) {
  if (!cards.get(id)?.isConnected) return;
  active = id;
  for (const card of main.children) card.classList.toggle('active',card.dataset.id===id);
  for (const item of document.querySelectorAll('.person')) item.setAttribute('aria-current',item.dataset.id===id);
}
const otpStates = new Map();
function updateOtp(id) {
  const card = cards.get(id);
  const page = pages.get(id);
  const account = Number(card.querySelector('select').value);
  const row = card.querySelector('.otp-row');
  const allowed = card.isConnected && !document.hidden && !$('dialog[open]') && page?.secure &&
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
  button.textContent = seconds > 0 ? '2FA · '+state.code+' · '+seconds+' с' :
    state.unavailable ? '2FA недоступен · проверьте ключ' : '2FA · обновление…';
  if (seconds <= 0 && now >= state.next) {
    state.next = now + 5000;
    send({type:'showTotp',id,account,epoch:page.epoch});
  }
}
setInterval(()=>{for (const id of cards.keys()) updateOtp(id);},500);
document.addEventListener('visibilitychange',()=>{for (const id of cards.keys()) updateOtp(id);});
function verificationHelp(path) {
  if (/^\/(u\/)?email-verification(\/|$)/i.test(path))
    return 'Код из письма · проверьте почту этого аккаунта';
  if (/^\/(u\/)?mfa[-/]otp[-/]challenge(\/|$)/i.test(path))
    return '2FA · откройте приложение-аутентификатор';
  if (/^\/(u\/)?mfa([-\/]|$)/i.test(path))
    return '2FA · проверьте способ на странице. Для Authenticator app откройте приложение.';
  return '';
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
  find('img').src = p.photo;
  card.setAttribute('aria-label',p.name);
  find('.name').textContent = p.name;
  find('.name').title = p.name+' · Переименовать';
  find('.view').textContent = page.error || (page.loading?'Открываем профиль…':'');
  if (document.activeElement!==address) address.value=page.url||'';
  address.title = page.url || 'Адрес';
  button('back').disabled = !page.back;
  button('forward').disabled = !page.forward;
  button('close').hidden = !page.popup;
  const extensions = find('.addons');
  extensions.classList.toggle('installed',!!addons.length);
  extensions.classList.toggle('failed',addons.some(a=>a.startsWith('Не загружено')||a.startsWith('Расширения недоступны')));
  extensions.title = ['Расширения',...addons].join('\n');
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
  // @full-only
  const pick = find('.pick');
  pick.setAttribute('aria-label','Выбрать для Codex · '+p.name);
  pick.disabled = button('summary').disabled = !page.secure || auth;
  if (pick.disabled || pick.dataset.epoch!==String(page.epoch)) pick.checked=false;
  pick.dataset.epoch = String(page.epoch);
  // @end-full
  const verification = find('.verification');
  updateOtp(id);
  const help = auth && !accounts[select.selectedIndex]?.totp ? verificationHelp(url.pathname) : '';
  if (verification.textContent!==help) verification.textContent = help;
  verification.hidden = !help;
  button('add').replaceChildren(icon('plus'),accounts.length?'':'Логин и пароль');
  let hint = '';
  if (page.error) hint = page.error;
  else if (page.loading) hint = 'Загрузка…';
  else if (!page.secure) hint = 'Сейф доступен на HTTPS';
  find('.hint').textContent = hint;
  find('.hint').title = hint;
  const toggle = find('.expand');
  toggle.title = expanded?'Вернуться на доску':'Развернуть';
  toggle.replaceChildren(icon(expanded?'restore':'expand'));
}
function render() {
  rows = order.filter(id=>!roster.get(id).running);
  if (!rows.includes(active)) active = rows[0];
  const count = expanded ? 1 : size;
  const index = Math.max(0,Math.floor(rows.indexOf(active)/count));
  const visible = rows.slice(index*count,(index+1)*count);
  columns = visible.length<=2 ? visible.length || 1 : count===6 && visible.length>=5 ? 3 : 2;
  main.style.gridTemplateColumns='repeat('+columns+',minmax(0,1fr))';
  $('#counter').textContent = (rows.length?index+1:0)+' / '+Math.ceil(rows.length/count);
  $('#prev').disabled = index===0;
  $('#next').disabled = (index+1)*count>=rows.length;
  $('#prev').onclick = ()=>select(rows[(index-1)*count]);
  $('#next').onclick = ()=>select(rows[(index+1)*count]);
  $('#empty').hidden = !!rows.length;
  $('#empty').textContent = order.length?'Все профили открыты отдельно':'Создайте профиль в менеджере';
  for (const b of document.querySelectorAll('[data-size]')) b.setAttribute('aria-pressed',+b.dataset.size===count);
  const nodes = visible.map(id=>cards.get(id)||createCard(id));
  if (main.children.length!==nodes.length || nodes.some((n,i)=>main.children[i]!==n)) main.replaceChildren(...nodes);
  // @full-only
  for (const card of cards.values()) if (!card.isConnected) card.querySelector('.pick').checked=false;
  // @end-full
  visible.forEach(updateCard);
  // @full-only
  if (agentEnabled) relay.refresh();
  updateSelection();
  // @end-full
  sidebar();
  highlight(active);
  layout();
}
$('#filter').oninput = sidebar;
const filter = $('#filter');
filter.placeholder = 'Поиск профиля · Ctrl+K';
filter.title = 'Ctrl+K · ↑ ↓ выбрать · Enter открыть · Esc очистить';
filter.setAttribute('aria-keyshortcuts','Control+k');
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
filter.onfocus = ()=>markMatch($('#profiles .person'));
filter.onblur = ()=>markMatch(null);
filter.onkeydown = event=>{
  if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !['ArrowDown','ArrowUp','Enter','Escape'].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key==='Escape') {
    if (!filter.value) return filter.blur();
    filter.value = '';
    sidebar();
    return;
  }
  const match = $('#profiles .match');
  if (!match) return;
  if (event.key==='Enter') {
    filter.blur();
    match.click();
    return;
  }
  const next = event.key==='ArrowDown' ? match.parentElement.nextElementSibling : match.parentElement.previousElementSibling;
  if (next) markMatch(next.querySelector('.person'));
};
document.addEventListener('keydown',event=>{
  if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.isComposing ||
      event.code!=='KeyK' || $('dialog[open]') || event.target.matches('.rename')) return;
  event.preventDefault();
  if (document.body.classList.contains('collapsed')) $('#sidebar').click();
  filter.focus();
  filter.select();
});
$('#sidebar').onclick = ()=>{document.body.classList.toggle('collapsed');save();layout();};
for (const b of document.querySelectorAll('[data-size]')) b.onclick = ()=>{
  size=+b.dataset.size;expanded=false;save();render();
};
document.addEventListener('keydown',e=>{
  if ($('dialog[open]')) return;
  // @full-only
  if (e.target.closest('#relayPanel')) return;
  if (e.key==='Escape'&&!$('#selection').hidden) {resetPages();return;}
  // @end-full
  if (e.key==='Escape'&&expanded&&!e.target.matches('input')) {expanded=false;render();}
  if (e.ctrlKey&&e.key.toLowerCase()==='l') {e.preventDefault();cards.get(active)?.querySelector('.address').focus();}
  if (e.key==='F2') cards.get(active)?.querySelector('.name').click();
});
const atlasUrl = 'https://rullina.github.io/kvartal01/#development?worldId=kvartal01&nodeId=r-first';
const atlasDrawer = $('#atlasDrawer'), keyDialog = $('#keyDialog');
const keyActions = {atlas:'Атлас Live',sidebar:'Список профилей',prev:'Предыдущая страница',next:'Следующая страница'};
const keyOptions = ['', 'F6','F7','F8','F9','F10', ...Array.from({length:9},(_,i)=>'Ctrl+Shift+'+(i+1))];
let shortcuts = {atlas:'F8',sidebar:'F9',prev:'',next:''};
try {
  const stored = JSON.parse(localStorage.getItem('boardShortcuts'));
  for (const action of Object.keys(keyActions)) if (keyOptions.includes(stored?.[action])) shortcuts[action]=stored[action];
} catch {}
function syncKeys() {
  send({type:'shortcuts',keys:Object.values(shortcuts).filter(Boolean),drawer:atlasDrawer.open});
  $('#atlasTab').title = 'Открыть Атлас Live' + (shortcuts.atlas ? ' · '+shortcuts.atlas : '');
}
function openAtlas() {
  if ($('dialog[open]')) return;
  closeDownloads();
  atlasDrawer.showModal();
  layout();
  atlasDrawer.querySelector('iframe').src = atlasUrl;
  syncKeys();
}
function boardShortcut(key) {
  if (atlasDrawer.open) {
    if (key==='Escape'||key===shortcuts.atlas) atlasDrawer.close();
    return;
  }
  if ($('dialog[open]')) return;
  const action = Object.keys(shortcuts).find(a=>shortcuts[a]===key);
  if (action==='atlas') openAtlas();
  else if (action) $('#'+action).click();
}
let atlasHover;
// Closing a modal can fire pointerenter on the tab under a stationary cursor.
$('#atlasTab').onpointermove = e=>{
  if (downloadPanel.hidden && e.pointerType==='mouse' && !atlasHover) atlasHover=setTimeout(openAtlas,350);
};
$('#atlasTab').onpointerleave = ()=>{clearTimeout(atlasHover);atlasHover=null;};
$('#atlasTab').onclick = openAtlas;
$('#reloadAtlas').onclick = ()=>{
  // Assigning the same URL with a fragment only navigates within the document.
  const frame=atlasDrawer.querySelector('iframe');
  frame.replaceWith(frame.cloneNode(false));
};
$('#closeAtlas').onclick = ()=>atlasDrawer.close();
atlasDrawer.onclose = ()=>{
  if (atlasDrawer.open) return;
  atlasDrawer.querySelector('iframe').removeAttribute('src');
  syncKeys(); layout(); $('#atlasTab').focus();
};
$('#boardKeys').onclick = ()=>{
  const choices = $('#keyChoices');
  choices.replaceChildren();
  for (const [action,title] of Object.entries(keyActions)) {
    const label=document.createElement('label'), select=document.createElement('select');
    label.textContent=title;
    select.setAttribute("aria-label",title);
    select.replaceChildren(...keyOptions.map(key=>new Option(key || 'Без клавиши',key)));
    select.value=shortcuts[action];
    select.onchange=()=>{
      const conflict=Object.keys(shortcuts).find(other=>other!==action && select.value && shortcuts[other]===select.value);
      if (conflict) {select.value=shortcuts[action];select.setCustomValidity('Клавиша уже назначена');select.reportValidity();select.setCustomValidity('');return;}
      shortcuts[action]=select.value;
      try {localStorage.setItem('boardShortcuts',JSON.stringify(shortcuts));} catch {notice('Не удалось сохранить клавиши');}
      syncKeys();
    };
    label.append(select);choices.append(label);
  }
  keyDialog.showModal();layout();
};
$('#closeKeys').onclick=()=>keyDialog.close();
keyDialog.onclose=()=>{layout();$('#boardKeys').focus();};
document.addEventListener('keydown',event=>{
  if(event.repeat || event.altKey || event.metaKey) return;
  const key=event.ctrlKey && event.shiftKey ? 'Ctrl+Shift+'+event.code.replace('Digit','') :
    !event.ctrlKey && !event.shiftKey ? event.key : '';
  if (key && Object.values(shortcuts).includes(key) && !keyDialog.open) {
    event.preventDefault();boardShortcut(key);
  }
});
let previousRoster;
bridge.addEventListener('message',({data})=>{
  // @full-only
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
  if (data.type==='shortcut') { boardShortcut(data.text); return; }
  if (data.type==='notice') return notice(data.text);
  if (data.type==='downloads') return showDownloads(data);
  if (data.type==='focus') {closeDownloads();return highlight(data.id);}
  if (data.type==='page' && roster.has(data.id)) {
    pages.set(data.id,data);
    updateCard(data.id);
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
  roster.clear();
  for (const p of data.profiles) roster.set(p.id,p);
  for (const id of cards.keys()) if (!roster.has(id)) {
    viewSizes.unobserve(cards.get(id).querySelector('.view'));
    pages.delete(id);
    cards.delete(id);
    otpStates.delete(id);
  }
  order = [...new Set([...order.filter(id=>roster.has(id)),...roster.keys()])];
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
  $('#prepare').textContent = 'В Codex · '+count;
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
    notice('Страницы не ответили. Повторите выбор.');
  },10000);
  reading = {request,selection,timeout};
  send({type:'summary',request,selection});
}
function receivePages(data) {
  if (!reading || reading.request!==data.request) return;
  const {selection,timeout} = reading;
  clearTimeout(timeout);
  reading = null;
  if (data.error) return notice(data.error);
  if (data.sources?.length!==selection.length || selection.some(({id,epoch})=>
      !cards.get(id)?.isConnected || pages.get(id)?.epoch!==epoch))
    return notice('Страница изменилась. Повторите выбор.');
  resetPages();
  openQueue(data.sources);
}
function showCount(count) {
  const title=count ? 'Задачи Codex · '+count : 'Задачи Codex';
  $('#agents').textContent=title;
  $('#agents').title=title;
  $('#agents').dataset.short=count ? 'Задачи · '+count : 'Задачи';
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
  $('#total').textContent = (count>1 ? lines+' × '+count+' = ' : '') + total+' из 64';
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
const states = {queued:'В очереди', running:'В работе', done:'Готово', failed:'Ошибка', cancelled:'Отменено'};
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
    result.textContent = job.result || '';
    row.replaceChildren(title,result);
    if (job.state==='failed'||job.state==='queued') {
      const button = document.createElement('button');
      const retry = job.state==='failed';
      button.textContent = retry?'Повторить':'Отменить';
      button.onclick = ()=>jobsRequest(retry?'retry':'cancel',{job:job.id});
      row.append(button);
    }
  }
  if (!list.length) container.textContent = 'Нет задач с таким статусом';
  else if (container.firstChild?.nodeType===Node.TEXT_NODE) container.firstChild.remove();
}
$('#jobFilter').onchange = renderJobs;
function showJobs(data) {
  const operation = pending;
  pending = '';
  $('#enqueue').disabled = false;
  $('#tasks').readOnly = false;
  for (const field of $('#sources').querySelectorAll('textarea')) field.readOnly = false;
  $('#feedback').textContent = data.text || '';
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
    $('#feedback').textContent='Введите задачу. До 1024 символов в строке.';
    return;
  }
  if (lines.length*Math.max(1,sources.length)>64) {
    $('#feedback').textContent='С учётом страниц можно запустить до 64 задач за раз.';
    return;
  }
  if (sources.some(s=>!s.text.trim())) {
    $('#feedback').textContent='Проверьте пустые фрагменты страниц.';
    return;
  }
  if (!$('#limit').reportValidity()) return;
  jobsRequest('enqueue',{tasks:lines,limit:Number($('#limit').value),sources:sources.length?sources:null});
};
const modeSwitch=$('#agentMode');
let agentEnabled=false, relay;
modeSwitch.onclick=()=>{
  if (relay?.busy() || pending || reading) return notice('Дождитесь завершения операции Codex.');
  modeSwitch.disabled=true;
  $('#relayPanel').inert=true;
  send({type:'agentMode',enabled:!agentEnabled});
};
function applyMode({enabled,error}) {
  modeSwitch.disabled=false;
  $('#relayPanel').inert=false;
  if (error) notice(error);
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
  layout();
}
// @end-full
send({type:'ready'});
syncKeys();
