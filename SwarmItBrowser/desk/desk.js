"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
  const paths={atlas:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16m6-14v16', grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z', menu:'M5 11h1v1H5z M12 11h1v1h-1z M19 11h1v1h-1z', expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6', restore:'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6', min:'M4 17h16', prompt:'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6m-6 4h4',move:'M4 8h16l-4-4M20 16H4l4 4',back:'M19 12H4l7-7m-7 7 7 7',close:'M5 5l14 14M19 5L5 19',all:'M5 7h15M5 12h15M5 17h15M2 7h.5M2 12h.5M2 17h.5'};
  function icon(k){
    const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
    n.setAttribute('viewBox','0 0 24 24');n.setAttribute('aria-hidden','true');
    n.innerHTML='<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="'+paths[k]+'"/>';
    return n;
  }
  function btn(label,fn,glyph='',show=false){
    const b=el('button');b.title=label;b.setAttribute('aria-label',label);
    if(glyph)b.append(icon(glyph));if(!glyph||show)b.append(label);
    b.onclick=fn;return b;
  }
  const face=(p,s=28)=>{const a=el('img','face');a.src=p.photo;a.alt='';a.width=a.height=s;a.draggable=false;return a;};
  const chatSignals={
    done:['✦','Новый ответ','Чат сообщил о новом ответе'],
    generating:['↻','Генерация','Чат генерирует ответ'],
    limit:['⊘','Лимит','Чат сообщил об исчерпанном лимите'],
    login:['↪','Вход','Требуется вход в сервис'],
    idle:['·','Чат открыт','Чат ожидает ввода'],
    open:['?','Нет сигнала','Состояние чата недоступно']
  };
  const atlasSignals={
    waiting:['!','От вас'], handed:['↗','Передано'], one:['✓','В Атласе'],
    many:['≋','Несколько'], none:['–','Нет связи'], unknown:['?','Нет данных'],
    stale:['◷','Устарело'], legacy:['?','Без сверки'], mismatch:['?','Сверьте ID']
  };
  // This is the age of the shell's observation of an Atlas card.
  const hintLifetime=5*60*1000;
  const utcStamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)$/;
  const observationTime=new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'medium'});
  const nodeId=/^[A-Za-z0-9_-]{1,72}$/;
  function normalizeNode(input){
    if(input==='')return '';
    const value=input.trim();
    if(/^[mм][0-4]$/i.test(value))return 'hz-m'+value[1];
    return nodeId.test(value)?value.toLowerCase():null;
  }
  const ref='https://rullina.github.io/kvartal01/#development?worldId=kvartal01&nodeId=';
  const native=typeof window.SWARM_DEMO==='undefined' && !!window.chrome?.webview;
  const host=payload=>{ if(native)window.chrome.webview.postMessage(payload); };
  let mode='desk',g=0,atlas=false,zoom='',active='',timer,dragged='',version=0,profiles=[],styles=['auto','auto'],draft={},settings=new Set(),lastFocus=null,custom=[],ready=false;
  let liveDialog=null,expiryTimer,ownerRowsKey,demoActions=false,demoTask='';
  const hintSince=new Map(),scrolls=new Map();
  const at=i=>profiles.filter(p=>p.group===i);
  const members=()=>at(g);
  const byId=id=>profiles.find(p=>p.id===id);
  const opened=()=>members().filter(p=>p.open);
  const titleOf=p=>p.character || p.name;
  const modal=$('modal'),body=$('body');
  if(native)document.body.classList.add('native');
  function atlasInfo(p,now=Date.now()){
    const hint=p.atlasHint;
    if(hint===undefined&&p.job)return {kind:'legacy',detail:'Подпись старого хоста без времени наблюдения · '+p.job};
    const unknown={kind:'unknown',detail:'Данные о связи с Атласом недоступны'};
    if(hint?.match==='none'&&hint.seenAt===null){
      return {kind:'none',detail:'Подходящих карточек нет · время наблюдения не передано'};
    }
    const seen=utcStamp.test(hint?.seenAt)?Date.parse(hint.seenAt):NaN;
    if(!Number.isFinite(seen)||seen>now||seen<(hintSince.get(p.id)??-Infinity))return unknown;
    const observed='Наблюдение в Атласе · '+observationTime.format(seen);
    const expires=seen+hintLifetime;
    if(now>=expires)return {kind:'stale',detail:'Данные о связи устарели · '+observed};
    if(hint.match==='many')return {kind:'many',expires,detail:'Найдено несколько карточек · '+observed};
    if(hint.match==='none')return {kind:'none',expires,detail:'Подходящих карточек нет · '+observed};
    const node=hint.node;
    if(hint.match!=='one'||typeof node!=='string'||!nodeId.test(node)||typeof hint.waiting!=='boolean')return unknown;
    const configured=normalizeNode(p.node||'');
    if(configured&&configured!==node)return {kind:'mismatch',expires,detail:'Атлас показывает '+node+' · в карточке чата указан '+configured+' · '+observed};
    const prefix=node+' · ';
    const job=typeof p.job==='string'&&p.job.startsWith(prefix)?p.job.slice(prefix.length):'';
    const handed=job==='Результат передан'||job==='Передано';
    const kind=hint.waiting?'waiting':handed?'handed':'one';
    const details=[hint.waiting?'Ждёт решения или проверки в «От вас»':'Найдена одна карточка',node,job,observed];
    return {kind,node,expires,handed,detail:details.filter(Boolean).join(' · ')};
  }
  function updateBadge(badge,kind,[glyph,label],detail){
    if(badge.dataset.kind!==kind){
      badge.dataset.kind=kind;
      badge.firstChild.textContent=glyph;
      badge.lastChild.textContent=label;
    }
    if(badge.title!==detail){badge.title=detail;badge.setAttribute('aria-label',detail);}
  }
  function liveSignals(){
    const now=Date.now(),info=new Map(profiles.map(p=>[p.id,atlasInfo(p,now)]));
    $('stage').querySelectorAll('article').forEach(article=>{
      const p=byId(article.dataset.id),item=info.get(p.id);
      const chatKind=Object.hasOwn(chatSignals,p.state)?p.state:'open';
      const chat=chatSignals[chatKind];
      updateBadge(article.querySelector('.chat-state'),chatKind,chat,chat[2]);
      const badge=article.querySelector('.atlas-state');
      updateBadge(badge,item.kind,atlasSignals[item.kind],item.detail);
      badge.toggleAttribute('data-handoff',item.kind==='waiting'&&item.handed);
    });
    const pending=members().filter(p=>info.get(p.id).kind==='waiting').length;
    const badge=$('atlas').querySelector('.owner-count');
    const count=pending?'От вас · '+pending:'';
    if(badge){badge.hidden=!pending;if(badge.textContent!==count)badge.textContent=count;}
    $('atlas').title=atlas?'Вернуться к чатам · A':'Атлас · A'+(pending?' · '+count+' в этой группе':'');
    document.querySelectorAll('[data-group] b').forEach((b,i)=>{
      const n=at(i).filter(p=>p.state==='done').length;
      b.hidden=!n;b.textContent=n||'';b.title=n?'Новые ответы · '+n:'';
    });
    const summary='Группа '+(g+1)+'   ·   открыто '+opened().length+' из '+members().length+
      '   ·   новых ответов '+members().filter(p=>p.state==='done').length;
    if($('summary').textContent!==summary)$('summary').textContent=summary;
    if(modal.open)liveDialog?.(info);
    if(!$('ownerPicker').hidden)updateOwnerPicker(info);
    clearTimeout(expiryTimer);
    const next=Math.min(...[...info.values()].map(item=>item.expires??Infinity));
    if(Number.isFinite(next))expiryTimer=setTimeout(liveSignals,Math.max(1,next-Date.now()));
  }
  function toast(text){$('toast').hidden=false;$('toast').textContent=text;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3600);}
  function publish(){
    if(native)host({type:'state',version,styles,profiles:profiles.map(({id,group,place,open,started,role,service,node})=>({id,group,place,open,started,role,service,node})),custom});
  }
  function commit(){publish();render();}
  function show(title,wide=false){
    liveDialog=null;$('topic').textContent=title;body.replaceChildren();modal.classList.toggle('wide',wide);
    if(!modal.open){lastFocus=document.activeElement;host({type:'cover',hidden:true});modal.showModal();}
  }
  function close(){modal.close();}
  function row(...children){const r=el('div','row');r.append(...children);return r;}
  function primary(text,fn){const b=btn(text,fn);b.className='primary';return b;}
  $('close').onclick=close;
  modal.addEventListener('close',()=>{lastFocus?.isConnected&&lastFocus.focus({preventScroll:true});layout();});
  const slot=p=>p.place;
  const seat=i=>SwarmSlots.seat(members(),i);
  // A sync can replace the entire roster while a dialog is still on screen.
  // Compare the participants, not the global revision (other seats may change).
  function sameSeat(p){
    const now=byId(p.id);
    return now&&now.group===p.group&&now.place===p.place&&now.open===p.open&&now.started===p.started;
  }
  function staleSelection(){
    close();toast('Раскладка изменилась в другой группе. Выберите чат ещё раз.');
  }
  function choosePlace(p,next,callback){
    show('Группа '+(next+1)+' · заняты все места');
    body.append(el('p','','Кого заменить? Прежний чат останется в списке «＋ Чат» вместе с сессией.'));
    const list=el('div','list');
    for(const other of at(next).filter(q=>q.place).sort((a,b)=>a.place-b.place)){
      const b=btn('',()=>{
        if(!sameSeat(p)||!sameSeat(other))return staleSelection();
        callback(other.place);
      });
      b.append(el('kbd','',String(other.place)),face(other),titleOf(other),el('small','',other.role));list.append(b);
    }
    body.append(list);
  }
  function enter(p,ask=true,position=0){
    p=byId(p.id);
    if(!p)return;
    const assigned=p.group===g&&p.place;
    const changed=!assigned||!p.open||(position&&position!==p.place);
    const target=position||assigned||SwarmSlots.available(members());
    if(!target)return choosePlace(p,g,index=>enter(p,ask,index));
    if(ask&&!p.started)return who(p,true,target);
    if(modal.open)close();
    if(!SwarmSlots.move(p,members(),g,target))return;
    p.open=true;p.started=true;zoom='';atlas=false;active=p.id;
    if(p.state==='done'&&!native)p.state='idle';
    if(changed)commit();else render();host({type:'focus',id:p.id});
  }
  function shrink(p){p.open=false;zoom='';if(active===p.id)active='';commit();}
  function full(p){active=p.id;zoom=zoom===p.id?'':p.id;render();}
  function move(p,position=0){
    const other=1-p.group;
    if(!SwarmSlots.move(p,at(other),other,position)){
      return choosePlace(p,other,i=>{close();move(byId(p.id),i);});
    }
    if(zoom===p.id)zoom='';
    commit();toast(titleOf(p)+' → Группа '+(other+1)+' · место '+p.place);
  }
  function swap(src,position){
    if(!src||src.group!==g||!src.place||src.place===position||position<1||position>6)return;
    SwarmSlots.move(src,members(),g,position);
    active=src.id;dragged='';commit();
  }
  function bindDrop(node,position){
    node.ondragover=e=>{if(dragged){e.preventDefault();node.classList.add('over');}};
    node.ondragleave=()=>node.classList.remove('over');
    node.ondrop=e=>{e.preventDefault();swap(byId(dragged),position);};
  }
  function bindGroupDrop(node,group){
    node.ondragover=e=>{
      const profile=byId(dragged);
      if(!profile||profile.group!==g||group===g)return;
      e.preventDefault();e.dataTransfer.dropEffect='move';node.classList.add('over');
    };
    node.ondragleave=e=>{if(!node.contains(e.relatedTarget))node.classList.remove('over');};
    node.ondrop=e=>{
      const profile=byId(dragged);
      node.classList.remove('over');
      if(!profile||profile.group!==g||group===g)return;
      e.preventDefault();dragged='';move(profile);
    };
  }
  function switchGroup(i){if(native)return;g=i;atlas=false;zoom='';active='';render();}
  function chooseLayout(){
    show('Расположение чатов');
    const list=el('div','list');
    for(const [key,name,hint] of [
      ['auto','Авто','По занятым местам'],
      ['column','Столбец','До трёх по вертикали'],
      ['three','Три в ряд','На широком экране'],
      ['four','2 × 2','Четыре окна'],
      ['six','3 × 2 · По высоте','Ширина колонок постоянна'],
      ['balanced','3 × 2 · По высоте и ширине','Расширять только высокие чаты'],
      ['focus','Фокус','Первый чат крупнее']
    ]){
      const b=btn((styles[g]===key?'✓  ':'')+name,()=>{styles[g]=key;zoom='';close();commit();});
      b.dataset.layout=key;
      b.append(el('small','',hint));list.append(b);
    }
    body.append(list,row(btn('Свернуть все',()=>{members().forEach(p=>p.open=false);close();zoom='';commit();})));
  }
  function manualCopy(text){
    show('Выделенный текст · Ctrl+C');
    const t=el('textarea');t.rows=4;t.value=text;t.readOnly=true;
    t.setAttribute('aria-label','Текст для копирования');body.append(t);t.focus();t.select();
  }
  function copyBar(p){
    const bar=el('div','copybar');
    SwarmPrompts.compact(custom).forEach((template,i)=>{
      const text=SwarmPrompts.fill(template,p);
      const b=btn('Копировать · '+text.slice(0,110),async()=>{
        if(native){host({type:'copy',id:p.id,text});return;}
        try{await navigator.clipboard.writeText(text);toast(titleOf(p)+' · скопировано');}
        catch{manualCopy(text);}
      });
      b.textContent='';if(!i)b.append(icon('prompt'));
      b.append(String(i+1));b.disabled=!text;bar.append(b);
    });
    return bar;
  }
  function editCopies(){
    show('Кнопки копирования');
    const form=el('div','editcopies');
    const base=JSON.stringify(custom);
    body.append(el('p','','До четырёх кнопок для обеих групп. Подстановки — {имя}, {роль}, {группа}, {узел}. Оставьте лишнюю строку пустой. Здесь нельзя хранить секреты.'),form);
    SwarmPrompts.editor(form,custom,values=>{
      if(base!==JSON.stringify(custom)){close();toast('Кнопки уже изменены в другой группе. Откройте настройки заново.');return;}
      custom=values;close();commit();
    });
  }
  function who(p,launch=false,position=0){
    show('Кто я?');
    const role=el('input');role.maxLength=48;role.value=p.role;
    const node=el('input');node.value=p.node||'';node.placeholder='Например, М2 или issue-350';node.spellcheck=false;
    node.setAttribute('aria-describedby','node-format node-match');
    const format=el('div','node-note');format.id='node-format';format.setAttribute('aria-live','polite');
    const match=el('div','node-note');match.id='node-match';match.setAttribute('aria-live','polite');
    function explainNode(info=atlasInfo(byId(p.id)||p)){
      const value=normalizeNode(node.value),saved=normalizeNode(p.node||'');
      const invalid=String(value===null);
      if(node.getAttribute('aria-invalid')!==invalid)node.setAttribute('aria-invalid',invalid);
      const rule=value===null
        ?'Введите М0–М4 или ID до 72 знаков из латиницы, цифр, дефиса и подчёркивания. Сохранённый узел — '+(p.node||'пусто')+'.'
        :value?value+' · '+(value===p.node?'допустимый формат ID':'будет сохранён как ID'):'Узел вручную не задан';
      if(format.textContent!==rule)format.textContent=rule;
      const detail=value===null||value===saved?info.detail
        :value&&info.node===value?info.detail:'Сверка новой привязки появится после сохранения и наблюдения в Атласе';
      if(match.textContent!==detail)match.textContent=detail;
    }
    node.oninput=()=>explainNode();
    liveDialog=info=>explainNode(info.get(p.id));
    const service=el('select');
    ['ChatGPT','Claude','Gemini'].forEach(x=>service.append(new Option(x,x)));
    service.value=p.service||'ChatGPT';service.disabled=p.started;
    const label=(title,f)=>{const l=el('label','',title);l.append(f);return l;};
    let expected=launch?seat(position)?.id:null;
    const places=el('select');
    const conflict=label('Место изменилось. Выберите, куда открыть чат',places);
    conflict.hidden=true;
    function pickAgain(){
      position=0;
      const choices=Array.from({length:6},(_,i)=>seat(i+1));
      places.replaceChildren(new Option('Выберите место',''));
      choices.forEach((other,i)=>places.add(new Option(
        (i+1)+' · '+(other?'Заменить чат «'+titleOf(other)+'»':'Свободно'),String(i+1))));
      places.onchange=()=>{
        position=Number(places.value);
        expected=choices[position-1]?.id;
      };
      conflict.hidden=false;
      places.focus();
    }
    function apply(){
      const current=byId(p.id);
      if(!sameSeat(p)||current.role!==p.role||current.node!==p.node||current.service!==p.service){
        close();toast('Другая группа изменила этот чат. Откройте карточку ещё раз.');return;
      }
      const value=normalizeNode(node.value);
      if(value===null){node.focus();return;}
      if(launch&&(!position||seat(position)?.id!==expected))return pickAgain();
      p=current;
      if(launch&&!SwarmSlots.move(p,members(),g,position))return staleSelection();
      p.role=role.value.trim()||'Исполнитель';p.service=service.value;
      if(value!==(p.node||''))hintSince.set(p.id,Date.now());
      p.node=value;
      if(launch){
        p.open=p.started=true;zoom='';atlas=false;active=p.id;
      }
      commit();
      close();
    }
    const intro=row(face(p,58),el('h2','',titleOf(p)),el('span','',p.name!==titleOf(p)?'· '+p.name:''));
    explainNode();
    body.append(intro,label('Роль в проекте',role),label('Узел Атласа',node),format,match,label('Сервис',service),conflict,
      el('p','','Кнопка с буфером в заголовке копирует текст. Вставить его в чат можно через Ctrl+V.'),
      row(primary(launch?'Открыть чат':'Сохранить',apply)));
    if(!launch)body.append(row(btn('Освободить место',()=>{
      const current=byId(p.id);
      if(!sameSeat(p))return staleSelection();
      if(current?.group===g){current.open=false;current.place=0;zoom='';commit();}
      close();
    })));
  }
  function choosePerson(position=0){
    show(position?'Добавить чат · место '+position:'Добавить чат');
    const list=el('div','list');
    for (const p of profiles.filter(p=>p.group!==g||!p.open)){
      const b=btn('',()=>{
        if(!sameSeat(p)||(position&&seat(position)))return staleSelection();
        enter(p,true,position);
      });
      b.append(face(p),titleOf(p),el('small','',p.group!==g?'Из группы '+(p.group+1):p.place?'Свёрнут · '+p.place:p.started?'Открыть':'Кто я?'));
      list.append(b);
    }
    body.append(el('p','','Выберите персонажа. Чат из другой группы переместится сюда. Чтобы освободить место, нажмите на имя в заголовке чата.'),list);
  }
  function command(ids,what){
    if(native)host({type:'command',ids,what});
    else ids.forEach(id=>what==='settings'?settings.add(id):settings.delete(id));
    close();render();toast((what==='settings'?'Открываем настройки':'Назад к чатам')+' · '+ids.length);
  }
  function batch(){
    show('Действия · Группа '+(g+1));
    const all=opened(),ids=all.filter(p=>!atlas&&(!zoom||p.id===zoom)&&p.service==='ChatGPT').map(p=>p.id);
    const list=el('div','list');
    const b=btn('Открыть настройки ChatGPT · '+ids.length,()=>command(ids,'settings'));b.disabled=!ids.length;
    const back=btn('Вернуться к чатам',()=>command(ids,'back'));back.disabled=!ids.length;
    list.append(b,back,btn('Кнопки копирования',editCopies),btn('Свернуть все панели',()=>{all.forEach(p=>p.open=false);zoom='';close();commit();}),
      btn('Развернуть все на сетке',()=>{members().filter(p=>p.place).forEach(p=>p.open=true);zoom='';atlas=false;close();commit();}));
    body.append(el('p','','Настройки откроются только в видимых панелях ChatGPT этой группы. Данные аккаунта не меняются.'),list);
  }
  function setAtlas(open){
    atlas=open;render();
  }
  function switchAtlas(){setAtlas(!atlas);}
  function setOwnerPicker(open){
    $('ownerPicker').hidden=!open;
    $('ownerChat').setAttribute('aria-expanded',String(open));
    if(!open)ownerRowsKey=undefined;
  }
  function toggleOwnerPicker(){
    const open=$('ownerPicker').hidden;
    setOwnerPicker(open);
    if(open){liveSignals();$('ownerNote').focus({preventScroll:true});}
    else{$('ownerChat').focus({preventScroll:true});layout();}
  }
  function updateOwnerPicker(info){
    const list=$('ownerOptions');
    const rows=profiles.filter(p=>info.get(p.id)?.kind==='waiting').sort((a,b)=>
      Number(a.group!==g)-Number(b.group!==g)||(a.place||7)-(b.place||7));
    const key=JSON.stringify(rows.map(p=>[p.id,p.group,p.place,titleOf(p),p.role,info.get(p.id).node]));
    if(ownerRowsKey===key)return;
    ownerRowsKey=key;
    const focused=document.activeElement;
    const focus=focused?.dataset.ownerProfile;
    $('ownerNote').textContent=rows.length?'Сверьте исполнителя и код узла или номер задачи по ссылкам в «От вас».':'Свежих совпадений для «От вас» пока нет. Список вопросов и обновление доступны в Атласе.';
    list.replaceChildren();
    for(const p of rows){
      const node=info.get(p.id).node;
      const place=p.place?'Группа '+(p.group+1)+' · место '+p.place:'Группа '+(p.group+1)+' · без места';
      const here=p.group===g&&p.place;
      const entry=here?btn(titleOf(p)+' · '+node+' · '+place,()=>{
        const current=byId(p.id);
        const item=current&&atlasInfo(current);
        if(!atlas||!current||current.group!==g||current.place!==p.place||item.kind!=='waiting'||item.node!==node)return liveSignals();
        enter(current);
        if(!native)document.querySelector('article.active .role')?.focus();
      }):el('div','owner-location');
      entry.textContent='';entry.dataset.ownerProfile=p.id;
      entry.append(face(p),el('strong','',titleOf(p)),el('span','owner-role',p.role),el('code','',node),el('small','',place));
      list.append(entry);
    }
    const restored=[...list.querySelectorAll('button')].find(b=>b.dataset.ownerProfile===focus&&b.title===focused.title);
    if(restored)restored.focus({preventScroll:true});
    else if(focus)$('ownerNote').focus({preventScroll:true});
    // Resizing the Atlas bounds keeps the existing WebView visible while choosing.
    layout();
  }
  function mapDemo(){
    const box=el('section','atlas');
    const go=el('a','','Открыть оригинал');go.href=ref+'r-first';go.target='_blank';go.rel='noopener noreferrer';
    const actions=btn('От вас',()=>{demoActions=!demoActions;demoTask='';render();});
    actions.setAttribute('aria-pressed',String(demoActions));
    box.append(row(el('h2','','Квартал 01 · Атлас'),el('div','spacer'),actions,go));
    const grid=el('div','map');
    const tasks=['Первый запуск общего проекта','Сборка демо','Прототип комнаты','Импорт моделей','Поведение NPC','Проверка сцен','Локализация','Сверка с планом'];
    members().forEach((p,i)=>{
      const item=atlasInfo(p);
      if(demoActions&&item.kind!=='waiting')return;
      const task=tasks[i%tasks.length];
      const b=btn(task,()=>{demoTask=p.id;render();});
      b.textContent='';b.setAttribute('aria-pressed',String(demoTask===p.id));
      b.append(face(p,48),el('strong','',task),el('small','',[titleOf(p),item.node,atlasSignals[item.kind][1]].filter(Boolean).join(' · ')));
      grid.append(b);
    });
    const selected=byId(demoTask),item=selected&&atlasInfo(selected);
    if(selected?.group===g&&(!demoActions||item.kind==='waiting')){
      box.append(el('p','demo-question',(item.node?item.node+' · ':'')+(selected.hint||selected.question)));
    }
    if(!grid.childElementCount)grid.append(el('p','','В этой группе нет вопросов к вам.'));
    box.append(grid);return box;
  }
  function sample(p){
    const pane=el('div','pane');
    const thread=el('div','thread');
    if(settings.has(p.id)){
      thread.append(el('h2','','Настройки ChatGPT'),el('p','','Учётная запись · Персонализация · Уведомления'),el('p','mockStatus','Демонстрация. Настройки не изменены.'),btn('Вернуться в чат',()=>{settings.delete(p.id);render();},'back',true));
    }else{
      const speak=el('div','speaker');speak.append(el('i'),p.service);
      thread.append(el('div','question',p.question),speak,el('p','',p.answer),el('p','mockStatus',p.hint||''));
      const compose=el('div','compose'),text=el('textarea');
      text.rows=1;text.placeholder='Черновик…';text.id=p.id+'-draft';text.value=draft[p.id]||'';text.spellcheck=false;text.setAttribute('aria-label','Черновик · '+titleOf(p));
      const size=()=>text.rows=Math.min(5,Math.max(1,Math.ceil(text.value.length/47)));
      text.oninput=()=>{draft[p.id]=text.value;size();};size();
      compose.append(text,el('span','draft','Демо'));
      pane.append(thread,compose);return pane;
    }
    pane.append(thread);return pane;
  }
  function card(p){
    const a=el('article',p.id===active?'active':'');a.dataset.id=p.id;
    a.dataset.slot=String(p.place);
    a.classList.toggle('folded',!p.open);
    const tab=el('div','tab');
    if(/^#[0-9a-f]{6}$/i.test(p.color_bg))tab.style.setProperty('--character-bg',p.color_bg);
    if(/^#[0-9a-f]{6}$/i.test(p.color))tab.style.setProperty('--character-color',p.color);
    tab.draggable=true;tab.ondragstart=e=>{
      dragged=p.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','SwarmIt');
    };
    tab.ondragend=()=>{dragged='';document.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));};
    bindDrop(a,p.place);
    function identity(label,fn){
      const b=btn(label+' · '+titleOf(p)+' · '+p.role,fn);
      b.className='role';b.textContent='';
      b.append(face(p,23),el('span','',titleOf(p)),el('small','',p.role));
      return b;
    }
    const signals=el('div','signals');
    for(const type of ['chat','atlas']){
      const badge=el('span','signal '+type+'-state');badge.setAttribute('role','img');
      const glyph=el('span','signal-glyph');glyph.setAttribute('aria-hidden','true');
      badge.append(glyph,el('span'));signals.append(badge);
    }
    const number=el('kbd','',String(slot(p)));number.title='Место в группе';
    const transfer=btn('В группу '+(2-g),()=>move(p),'move');transfer.className='transfer';
    if(!p.open){
      const reopen=identity('Развернуть на месте',()=>enter(p));
      reopen.classList.add('reopen');
      tab.append(number,reopen,signals,transfer,btn('Развернуть на месте',()=>enter(p),'restore'));
      tab.onclick=e=>{if(!e.target.closest('button'))enter(p);};
      a.append(tab);return a;
    }
    const name=identity('Кто я?',()=>who(p));
    name.onkeydown=e=>{
      if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();swap(p,p.place+(e.key==='ArrowRight'?1:-1));document.querySelector('article.active .role')?.focus();
    };
    name.title+=' · Alt + ← или → меняет место';
    const fold=btn('Свернуть',()=>shrink(p),'min');fold.className='fold-tool';
    const expand=btn(zoom?'Вернуть сетку':'Развернуть',()=>full(p),zoom?'restore':'expand');expand.className='full-tool';
    tab.append(number,name,el('div','spacer'),signals,copyBar(p),transfer,fold,expand);
    a.append(tab);
    const view=native?el('div','pane'):sample(p);a.append(view);
    a.onpointerdown=()=>{document.querySelector('article.active')?.classList.remove('active');a.classList.add('active');active=p.id;};
    return a;
  }
  function render(){
    if(!ready)return;
    if(!members().some(p=>p.id===zoom&&p.open))zoom='';
    $('compare').hidden=native;$('privacy').hidden=native;
    $('groups').hidden=native;$('groupName').textContent=native?'Группа '+(g+1):'';
    if(native){
      const target=$('groupDrop');
      target.hidden=false;target.textContent='Перетащить в группу '+(2-g);
      bindGroupDrop(target,1-g);
    }
    $('principle').textContent=mode==='chrome'?'Отдельные окна · входы и расширения Chrome сохраняются':'Общая рамка · отдельный вход один раз на профиль';
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    document.querySelectorAll('[data-group]').forEach((b,i)=>{
      b.textContent='Группа '+(i+1);b.setAttribute('aria-pressed',String(g===i));
      b.append(el('b'));});
    $('atlas').classList.toggle('on',atlas);
    $('atlas').replaceChildren(icon(atlas?'back':'atlas'),atlas?'К чатам':'Атлас');
    if(!atlas)$('atlas').append(el('span','owner-count'));
    $('ownerChat').hidden=!atlas;
    if(!atlas)setOwnerPicker(false);
    $('arrange').replaceChildren(icon('grid'),'Сетка');$('arrange').title='Сетка';
    $('all').replaceChildren(icon('all'),'Группа');$('all').title='Действия со всей группой';
    const stage=$('stage'),style=styles[g];
    const slots=SwarmSlots.columns(members(),style);
    const expanded=zoom&&byId(zoom);
    stage.className=(mode==='chrome'?'chrome ':'')+(!atlas&&!expanded&&style==='focus'&&slots.length>1?'feature':'');
    stage.classList.toggle('balanced',!atlas&&!expanded&&style==='balanced');
    stage.classList.toggle('single',!atlas&&!expanded&&style==='auto'&&slots.length===1);
    stage.style.setProperty('--cols',atlas||expanded?1:Math.max(1,slots.length));
    for(const t of stage.querySelectorAll('article .thread'))scrolls.set(t.closest('article').dataset.id,t.scrollTop);
    if(atlas)stage.replaceChildren(native?el('div','atlas-view'):mapDemo());
    else if(expanded)stage.replaceChildren(card(expanded));
    else if(!slots.length){
      const empty=el('div','empty');
      empty.append(el('h2','','Кого открыть в этой группе?'));
      const choices=el('div','choices');
      members().forEach(p=>{const b=btn('',()=>enter(p));b.append(face(p,36),titleOf(p));choices.append(b);});
      empty.append(choices,btn('＋ Добавить чат',()=>choosePerson()));stage.replaceChildren(empty);
    }else stage.replaceChildren(...slots.map(column=>{
      const stack=el('section','stack');
      for(const position of column){
        const p=seat(position);
        if(p)stack.append(card(p));
        else {
          const vacant=btn('＋  Чат · '+position,()=>choosePerson(position));
          vacant.className='vacant';bindDrop(vacant,position);stack.append(vacant);
        }
      }
      return stack;
    }));
    for(const t of stage.querySelectorAll('article .thread'))t.scrollTop=scrolls.get(t.closest('article').dataset.id)||0;
    $('windowsBar').hidden=mode!=='chrome';
    if(mode==='chrome')$('windowsBar').replaceChildren(el('small','','Окна Windows'),...members().filter(p=>p.started).map(p=>{const b=btn('',()=>enter(p));b.append(face(p,20),titleOf(p));return b;}));
    liveSignals();
    layout();
  }
  function layout(){
    const stage=$('stage');
    if(stage.classList.contains('balanced')){
      const css=getComputedStyle(stage);
      const width=stage.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)
        -(stage.childElementCount-1)*parseFloat(css.columnGap);
      const panes=Array.from(stage.children,stack=>
        Array.from(stack.querySelectorAll('.pane'),pane=>pane.clientHeight));
      const widths=SwarmSlots.balancedWidths(width,panes);
      stage.style.setProperty('--tracks',widths.map(w=>w+'px').join(' '));
    }
    if(!native||!ready||modal.open)return;
    requestAnimationFrame(()=>{
      if(modal.open)return;
      const views=[];
      for(const node of document.querySelectorAll('#stage .pane,#stage .atlas-view')){
        const box=node.getBoundingClientRect();
        const top=$('stage').getBoundingClientRect();
        if(box.top<top.top-1||box.bottom>top.bottom+1)continue;
        views.push({id:node.closest('article')?.dataset.id||'atlas',left:box.left,top:box.top,width:box.width,height:box.height});
      }
      host({type:'layout',version,views,ratio:window.devicePixelRatio || 1});
    });
  }
  function compare(){
    show('Две группы на мониторе 2560 × 1440',true);
    body.innerHTML=`
    <p>Одинаковые чаты и черновики в двух режимах. Раскрытие на месте доступно в приложении в режиме А. Переключите вариант наверху, сверните панель, перенесите её стрелками и откройте Атлас.</p>
    <div class="twocol">
     <div><h2>А · Одна рамка на группу</h2><p>Два окна WebView2, по одному на рабочий стол. Внутри — до шести видимых панелей.</p>
     <h3>Удобно</h3><ul><li>Одно сворачивание прячет всю группу. Свёрнутый чат остаётся тонкой строкой на своём месте. Сосед по вертикали получает свободную высоту.</li><li>Можно работать в соседних панелях, перетаскивать их и раскрывать Атлас поверх сетки.</li><li>Полезная площадь больше, общая строка инструментов.</li></ul>
     <h3>Цена</h3><ul><li>В каждый профиль нужно войти один раз. Перенос между группами сохраняет действующую сессию. Google и другие провайдеры иногда блокируют встроенный вход.</li><li>Расширения и профиль Chrome не переезжают. Нужен Microsoft Edge WebView2 Runtime.</li><li>Шесть тяжёлых страниц расходуют память и в одном окне.</li></ul></div>
     <div><h2>Б · Отдельные окна Chrome</h2><p>Менеджер расставляет окна на двух столах. Внизу прототип показывает их на панели задач.</p>
     <h3>Удобно</h3><ul><li>Уже открытые аккаунты, закладки и расширения остаются в Chrome.</li><li>Можно вернуть обычное окно с вкладками и панелью расширений через настройки.</li><li>Каждое окно можно вынести на отдельный монитор.</li></ul>
     <h3>Цена</h3><ul><li>Windows видит каждое окно. Alt+Tab и ручное сворачивание остаются.</li><li>Компактный режим скрывает строку адреса и вкладки. Остаётся системный заголовок, а для кнопок расширений может потребоваться обычное окно.</li><li>Windows иногда требует вручную перенести окно через Win+Tab.</li></ul></div>
    </div><p class="callout"><b>Мой выбор для твоего сценария — А с запасным Chrome.</b> Сначала проверить вход на одном аккаунте, набор текста, загрузку файлов и возврат из Атласа. Если авторизация не проходит, эту работу оставить в обычном Chrome.</p>
    <p class="fine">Это локальная модель интерфейса. Ответы вымышленные. Режим Б иллюстрирует отдельные окна, сам HTML не управляет Windows. Шаблоны и черновики живут до перезагрузки.</p>`;
    body.append(row(primary('Попробовать А',()=>{mode='desk';close();render();}),btn('Попробовать Б',()=>{mode='chrome';close();render();})));
  }
  $('atlas').onclick=switchAtlas;$('ownerChat').onclick=toggleOwnerPicker;$('arrange').onclick=chooseLayout;$('all').onclick=batch;$('add').onclick=()=>choosePerson();$('versus').onclick=compare;
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;render();});
  document.querySelectorAll('[data-group]').forEach(b=>{
    const group=Number(b.dataset.group);
    b.onclick=()=>switchGroup(group);
    bindGroupDrop(b,group);
  });
  document.addEventListener('keydown',e=>{
    if(modal.open||e.repeat||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||SwarmPrompts.isWriting(e))return;
    if(/^[1-6]$/.test(e.key)){
      const p=seat(Number(e.key));e.preventDefault();if(p){enter(p);document.querySelector('article.active')?.scrollIntoView({block:'nearest'});}else choosePerson(Number(e.key));
    }else if(e.key==='Escape'){
      if(!$('ownerPicker').hidden)toggleOwnerPicker();
      else if(atlas)setAtlas(false);
      else{zoom='';render();}
    }
    else if(e.code==='KeyA'){e.preventDefault();switchAtlas();}
  });
  window.addEventListener('resize',layout);
  window.addEventListener('focus',()=>{if(ready)liveSignals();});
  document.addEventListener('visibilitychange',()=>{if(ready&&!document.hidden)liveSignals();});
  $('stage').addEventListener('scroll',layout);
  if(native){
    window.chrome.webview.addEventListener('message',e=>{
      const m=e.data;
      if(m.type==='sync'){
        for(const next of m.profiles){
          const previous=byId(next.id);
          if(previous&&(previous.node||'')!==(next.node||''))hintSince.set(next.id,Date.now());
        }
        g=m.group;profiles=m.profiles;styles=m.styles;custom=m.custom||[];version=m.version;
        ready=true;render();
      }else if(m.type==='status'){
        const p=byId(m.id);
        if(p){
          p.state=m.state;p.job=m.job;p.atlasHint=m.atlasHint;
          liveSignals();
        }
      }else if(m.type==='info')toast(m.text);
      else if(m.type==='atlas')switchAtlas();
      else if(m.type==='atlasOff')setAtlas(false);
      else if(m.type==='copyFailed')manualCopy(m.text);
      else if(m.type==='focused'&&m.id!=='atlas'){
        active=m.id;
        document.querySelectorAll('article').forEach(n=>n.classList.toggle('active',n.dataset.id===m.id));
      }
    });
    host({type:'ready'});
  }else if(window.SWARM_DEMO){
    profiles=window.SWARM_DEMO;
    const now=Date.now();
    const examples=[['unknown'],['one',true],['none'],['one',false],['many'],['one',false,40]];
    for(const [i,p] of profiles.entries()){
      if(p.atlasHint!==undefined)continue;
      const [match,waiting,age=0]=examples[i%examples.length];
      p.atlasHint={match,waiting:waiting??null,node:match==='one'?p.node:null,seenAt:new Date(now-age*60000).toISOString()};
      if(match==='one')p.job=p.node+' · Результат передан';
      if(age)p.state='limit';
    }
    SwarmSlots.assign(at(0));SwarmSlots.assign(at(1));ready=true;active=profiles[0].id;render();
  }
})();
