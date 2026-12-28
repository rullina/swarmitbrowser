"use strict";
const layoutTextEnglish = globalThis.document?.documentElement?.lang === 'en';
const layoutText = (english, original) => layoutTextEnglish ? english : original;
function screenLabel(name) {
  if (!layoutTextEnglish) return name;
  return name.replace(/^Основной(?= · \d+×\d+$|$)/, 'Primary')
    .replace(/^Монитор (?=\d+ · \d+×\d+$)/, 'Monitor ')
    .replace(/^Текущий стол$/, 'Current desktop')
    .replace(/^Текущий(?= · [0-9A-F]{5}$|$)/, 'Current')
    .replace(/^Стол(?= · [0-9A-F]{5}$)/, 'Desktop');
}
const layoutEditor = (() => {
  const dialog = el('layoutDialog');
  let info, plan, lastKey, dragged = null, busy = false, dirty = false;
  const byId = id => state.profiles.find(p => p.id === id && !p.archived);
  const notify = (text, problem = false) => {
    el('layoutMsg').textContent = text;
    el('layoutMsg').classList.toggle('problem', problem);
  };
  const button = (label, css, callback, sym) => {
    const b = make('button', css, sym ? '' : label);
    if (sym) b.append(icon(sym, 15));
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.onclick = callback;
    return b;
  };
  function edit() { dirty = true; notify(''); }
  function candidates(scope) {
    const active = state.profiles.filter(p => !p.archived).sort((a,b) => a.number-b.number);
    if (scope === 'marked') return active.filter(p => selectedIds.has(p.id));
    if (scope === 'open') return active.filter(p => p.running);
    return active;
  }
  function fresh(scope) {
    const profiles = candidates(scope);
    const cells = profiles.map((p, i) => ({uid:p.id, role:'Окно '+(i+1), desk:0}));
    // @full-only
    cells.forEach((cell, i) => cell.role = i ? 'Исполнитель '+i : 'Оркестратор');
    // @end-full
    return {name:'Рабочая сетка', preset:'auto', targets:[{display:info.displays[0]?.id || 'primary', desktop:'current'}],
      cells};
  }
  function selectPlan(key) {
    lastKey = key;
    const saved = info.plans.find(p => p.id === key);
    plan = saved ? structuredClone(saved) : fresh(key);
    el('planName').value = plan.name;
    const options = [[layoutText('Open windows', 'Открытые окна'),'open'],[layoutText('All profiles', 'Все профили'),'all']];
    if (selectedIds.size) options.unshift([layoutText('Selected profiles', 'Выбранные профили'),'marked']);
    el('planList').replaceChildren(...options.map(o => new Option(...o)),
      ...info.plans.map(p => new Option(p.name, p.id)));
    el('planList').value = key;
    dirty = false;
    notify(info.available ? '' : layoutText('Preview. Window placement requires Windows.', 'Предпросмотр. Размещение окон доступно в Windows.'));
    renderPlan();
  }
  function changeDesk(cell) {
    cell.desk = 1 - cell.desk;
    edit();
    renderPlan(cell.uid);
  }
  function swap(source, dest) {
    const a=plan.cells.indexOf(source), b=plan.cells.indexOf(dest);
    if (a<0 || b<0 || a===b) return;
    [source.desk, dest.desk] = [dest.desk, source.desk];
    [plan.cells[a], plan.cells[b]] = [dest, source];
    edit();
    renderPlan(source.uid);
  }
  function status(card, cell) {
    const p = byId(cell.uid);
    const st = p?.running ? p.chat_status?.state : '';
    const meta = chatMeta(st);
    card.dataset.state = st || 'off';
    card.querySelector('.tile-state').textContent = !p ? layoutText('Unavailable', 'Недоступен') : !p.running ? layoutText('Closed', 'Закрыт') : meta ? chatLabel(p) : layoutText('Open', 'Открыт');
    card.querySelector('.tile-open').disabled = !p?.running || !info.available;
    // @full-only
    const five = p?.usage?.five, week = p?.usage?.week;
    const details = [];
    if (five != null) details.push(layoutText('5 h ', '5 ч  ')+five+'%');
    if (week != null) details.push(layoutText('wk ', 'нед.  ')+week+'%');
    card.querySelector('.tile-usage').textContent = details.join('  ·  ');
    // @end-full
  }
  function tile(cell, cells, i, cols) {
    const p = byId(cell.uid);
    const card = make('article','tile');
    card.dataset.uid = cell.uid;
    const head = make('div','tile-top');
    const handle = button(layoutText('Move · Alt + arrows', 'Переместить · Alt + стрелки'), 'tile-handle', () => {
      const current = el('boards').querySelector('.marked');
      if (current && current!==card) {
        swap(plan.cells.find(c=>c.uid===current.dataset.uid),cell);
      } else {
        card.classList.toggle('marked');
        notify(card.classList.contains('marked') ? layoutText('Select the handle on another cell to swap.', 'Выберите ручку другой ячейки для обмена.') : '');
      }
    });
    handle.textContent = '⠿';
    handle.draggable = true;
    handle.ondragstart = e => {
      dragged = cell;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'SwarmIt');
      e.dataTransfer.setDragImage(card, 18, 18);
    };
    handle.ondragend = () => { dragged = null; };
    card.ondragover = e => { if (dragged) { e.preventDefault(); card.classList.add('over'); } };
    card.ondragleave = e => { if (!card.contains(e.relatedTarget)) card.classList.remove('over'); };
    card.ondrop = e => {
      e.preventDefault(); card.classList.remove('over');
      if (dragged) swap(dragged,cell);
      dragged = null;
    };
    handle.onkeydown = e => {
      const delta = {ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols}[e.key];
      if (!delta || !e.altKey) return;
      e.preventDefault();
      if (cells[i+delta]) swap(cell, cells[i+delta]);
    };
    const avatar = make('span','tile-avatar');
    if (p) {
      avatar.style.backgroundColor = p.color_bg;
      avatar.innerHTML = mascotSvg(p.mascot,p.color,27);
    }
    const label = p ? p.name : layoutText('No profile', 'Нет профиля');
    const name = make('span','tile-name',label);
    name.title = p?.character && p.character!==p.name ? label+' · '+p.character : label;
    const focus = button(layoutText('Switch to window ', 'Перейти к окну ') + label, 'tile-open', async () => {
      try { await request('layout_focus', {id:cell.uid}); }
      catch (err) { notify(err.message,true); }
    }, 'open');
    head.append(handle, avatar, name, focus);
    if (plan.targets.length === 2) head.append(button(layoutText('Move to another desktop', 'Перенести на другой стол'), 'tile-cross', () => changeDesk(cell), 'swap'));
    head.append(button(layoutText('Remove from grid ', 'Убрать из сетки ') + label,'tile-remove',() => {
      plan.cells = plan.cells.filter(c => c!==cell);
      edit(); renderPlan(); el('addProfile').focus();
    },'x'));
    const role = make('input','tile-role');
    role.placeholder = layoutText('Window label', 'Подпись окна');
    role.maxLength = 48;
    role.value = cell.role;
    role.setAttribute('aria-label',layoutText('Window label ', 'Подпись окна ') + label);
    role.oninput = () => { cell.role=role.value; edit(); };
    const line=make('div','tile-bottom');
    line.append(make('span','tile-state'),make('span','tile-usage'));
    card.append(head,role,line);
    status(card,cell);
    return card;
  }
  function selector(label, options, target, key) {
    const select=make('select','target-picker');
    select.setAttribute('aria-label',label);
    if (!options.some(o => o.id===target[key])) select.append(new Option(layoutText('Unavailable', 'Недоступен'), target[key]));
    for (const opt of options) select.append(new Option(screenLabel(opt.name),opt.id));
    select.value=target[key];
    select.onchange=() => {target[key]=select.value;edit();};
    return select;
  }
  function board(target, desk) {
    const cells = plan.cells.filter(c => c.desk === desk);
    const section = make('section','desk');
    const header = make('div','desk-header');
    header.append(make('strong','',plan.targets.length===2 ? layoutText('Desktop ', 'Стол ')+(desk+1) : layoutText('Windows · ', 'Окна · ')+cells.length),
      selector(layoutText('Monitor ', 'Монитор ')+(desk+1),info.displays,target,'display'),
      selector(layoutText('Desktop ', 'Рабочий стол ')+(desk+1),info.desktops,target,'desktop'));
    const grid=make('div','tile-grid');
    const focus=plan.preset==='focus' && cells.length>1;
    const cols=focus ? Math.ceil((cells.length-1)/3) : ({four:2,six:3}[plan.preset] || Math.ceil(Math.sqrt(cells.length)) || 1);
    const rows=Math.max(['four','six'].includes(plan.preset)?2:1,Math.ceil((cells.length-Number(focus))/cols));
    grid.style.setProperty('--cols',String(focus?cols*2:cols));
    grid.style.setProperty('--rows',String(rows));
    cells.forEach((cell,i) => {
      const card=tile(cell,cells,i,cols);
      if (focus && !i) {
        card.style.gridColumn='1 / span '+cols;
        card.style.gridRow='1 / -1';
      } else {
        // Match workspaces._cells, including the last window above a vacancy.
        const index=i-Number(focus);
        card.style.gridColumn=String(1+index%cols+(focus?cols:0));
        card.style.gridRow=String(1+Math.floor(index/cols))+(i+cols>=cells.length?' / -1':'');
      }
      grid.append(card);
    });
    if (!cells.length) grid.append(make('p','no-tiles',layoutText('Add a profile or move a window from another desktop.', 'Добавьте профиль или перенесите окно с другого стола.')));
    section.append(header,grid);
    return section;
  }
  function renderPlan(focusId) {
    const twice = plan.targets.length === 2;
    el('secondDesk').textContent = twice ? layoutText('One desktop', 'Один стол') : layoutText('+ Second desktop', '+ Второй стол');
    el('secondDesk').setAttribute('aria-pressed',String(twice));
    el('presets').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===plan.preset)));
    el('boards').classList.toggle('double',twice);
    el('boards').replaceChildren(...plan.targets.map(board));
    const extra = candidates('all').filter(p => !plan.cells.some(c=>c.uid===p.id));
    el('addProfile').replaceChildren(new Option(layoutText('+ Add profile', '+ Добавить профиль'),''), ...extra.map(p=>new Option(p.name,p.id)));
    el('addProfile').disabled = !extra.length;
    el('deleteLayout').hidden = el('duplicateLayout').hidden = !plan.id;
    el('undoLayout').hidden = !info.undo;
    el('applyLayout').disabled = !info.available || !plan.cells.length;
    el('saveLayout').disabled = !plan.cells.length;
    if (focusId) el('boards').querySelector('[data-uid="'+focusId+'"] .tile-handle')?.focus();
  }
  async function open(key) {
    if (busy || dialog.open) return;
    busy = true;
    try {
      info=await request('layout_info');
      selectPlan(key || (selectedIds.size?'marked':info.plans[0]?.id || (candidates('open').length?'open':'all')));
      dialog.showModal();
    } catch (e) { message(e.message); }
    finally { busy = false; }
  }
  el('planName').oninput = () => {plan.name=el('planName').value;edit();};
  el('planList').onchange = e => {
    if (dirty && !confirm(layoutText('Open another grid and discard changes?', 'Открыть другую сетку без сохранения изменений?'))) {
      e.target.value=plan.id || lastKey;
      return;
    }
    selectPlan(e.target.value);
  };
  el('presets').querySelectorAll('button').forEach(b=>b.onclick=()=>{plan.preset=b.dataset.preset;edit();renderPlan();});
  el('addProfile').onchange = e => {
    if (!e.target.value) return;
    const desk=plan.targets.length===2 && plan.cells.filter(c=>c.desk===1).length<plan.cells.length/2 ? 1 : 0;
    plan.cells.push({uid:e.target.value,role:'',desk});
    edit();renderPlan(e.target.value);
  };
  el('secondDesk').onclick = () => {
    if (plan.targets.length===2) {
      plan.targets.pop();plan.cells.forEach(c=>c.desk=0);
    } else {
      const one=plan.targets[0];
      const other=info.desktops.find(d=>d.id!=='current' && d.id!==(one.desktop==='current'?info.current:one.desktop));
      const second=info.displays.find(d=>d.id!==one.display);
      if (other && one.desktop==='current' && info.current) one.desktop=info.current;
      plan.targets.push({display:other?one.display:second?.id || one.display, desktop:other?.id || one.desktop});
      plan.cells.forEach((cell,i)=>cell.desk=Number(i>=Math.ceil(plan.cells.length/2)));
    }
    edit();renderPlan();
    if (plan.targets.length===2) notify(layoutText('Choose two different desktops or monitors. If a desktop is missing, move a window there with Win+Tab and reopen Grids.', 'Выберите два разных стола или монитора. Если стол не виден, откройте на нём окно через Win+Tab и заново откройте сетки.'));
  };
  async function locked(fn) {
    if (busy) return;
    busy=true;
    dialog.setAttribute('aria-busy','true');
    dialog.querySelector('.layout-toolbar').inert = true;
    dialog.querySelector('.plan-extras').inert = true;
    el('planList').disabled = true;
    el('boards').inert = true;
    try { await fn(); }
    catch (e) { notify(e.message,true); }
    finally {
      busy=false;
      dialog.removeAttribute('aria-busy');
      dialog.querySelector('.layout-toolbar').inert=false;
      dialog.querySelector('.plan-extras').inert=false;
      el('planList').disabled=false;
      el('boards').inert=false;
    }
  }
  function save(asNew) {
    return locked(async()=>{
      const reply=await request('layout_save',{plan, id:asNew?'':plan.id, revision:plan.revision});
      info.plans=reply.plans;
      selectPlan(reply.id);
      notify(layoutText('Grid saved. Profile names are unchanged.', 'Сетка сохранена. Названия профилей не изменились.'));
    });
  }
  el('saveLayout').onclick=()=>save(false);
  el('duplicateLayout').onclick=()=>save(true);
  el('deleteLayout').onclick=()=>locked(async()=>{
    if (!confirm(layoutText('Delete grid “', 'Удалить сетку «')+plan.name+layoutText('”? Profiles will be kept.', '»? Профили сохранятся.'))) return;
    info.plans=(await request('layout_delete',reference(plan))).plans;
    selectPlan(info.plans[0]?.id || 'open');
  });
  async function apply() {
    const reply=await request('layout_apply',{plan});
    info.undo=reply.undo;el('undoLayout').hidden=!info.undo;
    const reasons={closed:layoutText('start from this panel', 'запустите из этой панели'),window:layoutText('window not responding', 'окно не отвечает'),desktop:layoutText('move via Win+Tab', 'перенесите через Win+Tab'),size:layoutText('Chrome resized the window', 'Chrome изменил размер')};
    const errors=Object.entries(reasons).map(([key,text])=>{
      const ids=reply.failed.filter(f=>f.reason===key).map(f=>state.profiles.find(p=>p.number===f.number)?.name || layoutText('Profile', 'Профиль'));
      return ids.length ? ids.join(', ')+' — '+text : '';
    }).filter(Boolean);
    notify(layoutText('Windows arranged — ', 'Расставлено окон — ')+reply.changed+'. '+errors.join('. '),!!errors.length);
    if (!errors.length && !dirty) { dialog.close();message(layoutText('Windows arranged — ', 'Расставлено окон — ')+reply.changed); }
  }
  el('applyLayout').onclick=()=>locked(apply);
  el('undoLayout').onclick=()=>locked(async()=>{
    const r=await request('layout_undo');
    info.undo=r.undo;el('undoLayout').hidden=!r.undo;
    notify(layoutText('Windows restored — ', 'Возвращено окон — ')+r.changed+layoutText('. Failed — ', '. Не удалось — ')+r.failed+'.',!!r.failed);
  });
  el('layoutBtn').onclick=()=>open();
  el('tileNow').onclick=()=>quick('open');
  el('bulkArrange').onclick=()=>quick('marked');
  async function quick(scope) {
    if (busy || dialog.open) return;
    await open(scope);
    if (dialog.open && info.available && plan.cells.length) await locked(apply);
  };
  dialog.addEventListener('cancel',e=>{if (busy || (dirty && !confirm(layoutText('Close without saving the grid?', 'Закрыть без сохранения сетки?')))) e.preventDefault();});
  dialog.querySelector('[data-close]').onclick=()=>{if (!busy && (!dirty || confirm(layoutText('Close without saving the grid?', 'Закрыть без сохранения сетки?')))) dialog.close();};
  return {open, refresh() {
    if (!dialog.open || !plan) return;
    for (const card of el('boards').querySelectorAll('.tile')) status(card,card.dataset);
  }};
})();
