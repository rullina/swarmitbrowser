"use strict";
const $ = selector => document.querySelector(selector);
const bridge = window.chrome.webview;
const send = data => bridge.postMessage(data);
const icons = {
  rail:'M3 4h18v16H3z M9 4v16', single:'M3 4h18v16H3z', split:'M3 4h18v16H3z M12 4v16',
  grid:'M3 4h18v16H3z M12 4v16 M3 12h18', six:'M2 4h20v16H2z M9 4v16 M15 4v16 M2 12h20',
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
  const views = dragged || $('#queue').open ? [] : [...main.children].map(card => {
    const {left,top,width,height} = card.querySelector('.view').getBoundingClientRect();
    return {id:card.dataset.id,left,top,width,height};
  });
  const body = {type:'layout',views,ratio:devicePixelRatio};
  const key = JSON.stringify(body);
  if (lastLayout !== key) { lastLayout = key; send(body); }
}
// The native views must also follow changes inside a fixed-size card.
const viewSizes = new ResizeObserver(layout);
viewSizes.observe(main);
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
    button.setAttribute('aria-current',p.id===active);
    if (cards.get(p.id)?.isConnected) button.append(document.createElement('i'));
    button.onclick = ()=>p.running ? external(p) : select(p.id);
    if (!p.running) button.ondblclick = ()=>expand(p.id);
    draggable(button,p.id);
  }
  return button;
}
function sidebar() {
  const query = $('#filter').value.toLowerCase().trim();
  const profiles = order.map(id=>roster.get(id));
  const buttons = profiles.filter(p=>(p.name+' '+p.character).toLowerCase().includes(query)).map(p=>{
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
  $('#profiles').replaceChildren(...buttons);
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
  find('select').onchange = ()=>updateCard(id);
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
    const previous = select.value;
    select.replaceChildren(...accounts.map(a=>new Option(a.login,a.id)));
    select.dataset.items = signature;
    if (accounts.some(a=>String(a.id)===previous)) select.value=previous;
  }
  select.hidden = button('login').hidden = button('password').hidden = !accounts.length;
  button('password').disabled = !accounts[select.selectedIndex]?.password;
  button('add').hidden = !page.secure;
  const url = page.url ? new URL(page.url) : null;
  const auth = page.secure && url?.hostname==='auth.openai.com';
  button('summary').disabled = !page.secure || auth;
  const verification = find('.verification');
  const help = auth ? verificationHelp(url.pathname) : '';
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
  visible.forEach(updateCard);
  sidebar();
  highlight(active);
  layout();
}
$('#filter').oninput = sidebar;
$('#sidebar').onclick = ()=>{document.body.classList.toggle('collapsed');save();layout();};
for (const b of document.querySelectorAll('[data-size]')) b.onclick = ()=>{
  size=+b.dataset.size;expanded=false;save();render();
};
document.addEventListener('keydown',e=>{
  if ($('#queue').open) return;
  if (e.key==='Escape'&&expanded&&!e.target.matches('input')) {expanded=false;render();}
  if (e.ctrlKey&&e.key.toLowerCase()==='l') {e.preventDefault();cards.get(active)?.querySelector('.address').focus();}
  if (e.key==='F2') cards.get(active)?.querySelector('.name').click();
});
let previousRoster;
bridge.addEventListener('message',({data})=>{
  if (data.type==='summary') return openQueue(data.text);
  if (data.type==='jobs'||data.type==='jobsError') return showJobs(data);
  if (data.type==='notice') return notice(data.text);
  if (data.type==='focus') return highlight(data.id);
  if (data.type==='page' && roster.has(data.id)) {pages.set(data.id,data);updateCard(data.id);return;}
  if (data.type!=='roster') return;
  if (Number.isInteger(data.outstanding)) showCount(data.outstanding);
  const snapshot = JSON.stringify(data.profiles);
  if (snapshot===previousRoster) return;
  previousRoster = snapshot;
  roster.clear();
  for (const p of data.profiles) roster.set(p.id,p);
  for (const id of cards.keys()) if (!roster.has(id)) {
    viewSizes.unobserve(cards.get(id).querySelector('.view'));
    pages.delete(id);
    cards.delete(id);
  }
  order = [...new Set([...order.filter(id=>roster.has(id)),...roster.keys()])];
  render();
});
send({type:'ready'});

const queue = $('#queue');
let pending = '', poll, initialLimit = true;
function showCount(count) {
  $('#agents').textContent = count ? 'Задачи Codex · '+count : 'Задачи Codex';
}
$('#limit').oninput = ()=>initialLimit=false;
function jobsRequest(type, extra={}) {
  if (pending) return;
  pending = type;
  clearTimeout(poll);
  $('#enqueue').disabled = true;
  $('#tasks').readOnly = $('#context').readOnly = type==='enqueue';
  send({type,...extra});
}
function openQueue(context='') {
  if (queue.open) return;
  $('#context').value = context;
  $('#material').hidden = !context;
  queue.showModal();
  layout();
  $('#tasks').focus();
  jobsRequest('jobs');
}
function showJobs(data) {
  const operation = pending;
  pending = '';
  $('#enqueue').disabled = false;
  $('#tasks').readOnly = $('#context').readOnly = false;
  $('#feedback').textContent = data.text || '';
  if (data.type==='jobsError') return;
  if (initialLimit && data.limit) {
    $('#limit').value = data.limit;
    initialLimit = false;
  }
  if (operation==='enqueue') {
    $('#tasks').value = '';
    $('#context').value = '';
    $('#material').hidden = true;
  }
  const states = {queued:'В очереди', running:'В работе', done:'Готово', failed:'Ошибка'};
  const list = data.jobs || [];
  const active = list.filter(j=>['running','queued'].includes(j.state)).length;
  showCount(active);
  if (!queue.open) return;
  const opened = new Set([...queue.querySelectorAll('details[open]')].map(n=>n.id));
  $('#jobs').replaceChildren(...list.slice().reverse().map(job=>{
    const row = document.createElement('details');
    row.id = job.id;
    row.open = opened.has(job.id);
    const title = document.createElement('summary');
    title.textContent = states[job.state]+' · '+job.task;
    const result = document.createElement('p');
    result.textContent = job.result;
    row.append(title,result);
    if (job.state==='failed') {
      const retry = document.createElement('button');
      retry.textContent='Повторить';
      retry.onclick=()=>jobsRequest('retry',{job:job.id});
      row.append(retry);
    }
    return row;
  }));
  if (active) poll = setTimeout(()=>jobsRequest('jobs'),2000);
}
$('#agents').onclick = ()=>openQueue();
$('#closeQueue').onclick = ()=>queue.close();
queue.onclose = ()=>{
  clearTimeout(poll);
  $('#context').value='';
  layout();
};
$('#clearJobs').onclick = ()=>jobsRequest('clear');
$('#enqueue').onclick = ()=>{
  const tasks = $('#tasks').value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
  if (!tasks.length || tasks.length>64 || tasks.some(t=>t.length>1024)) {
    $('#feedback').textContent='Введите от 1 до 64 задач, до 1024 символов в строке.';
    return;
  }
  if (!$('#limit').reportValidity()) return;
  jobsRequest('enqueue',{tasks,limit:Number($('#limit').value),context:$('#context').value});
};
