/* WebView2 reads only the public Live dock. null = unavailable, [] = verified empty.
   The optional second pass reconciles pictures selected locally by the host. */
(request=>{
  if(location.origin!=='https://rullina.github.io'||location.pathname!=='/kvartal01/')return null;
  const dock=document.querySelector('#live-dock'), list=document.querySelector('#live-cards');
  const unavailable=()=>{
    list?.querySelectorAll('img[data-swarm-face]').forEach(pic=>pic.remove());
    return null;
  };
  if(document.hidden||!list)return unavailable();

  // Older callers pass an array and can read isolated card fragments without a dock.
  // The Windows host always requires a verified journal, including on the picture pass.
  const legacy=Array.isArray(request);
  if(!legacy||dock){
    const clock=dock?.querySelector('#live-time');
    if(!clock||!dock.contains(list)||list.closest('[hidden]'))return unavailable();
    // The page retains old cards during a failed fetch. PR/CI can fail independently.
    const ready=clock.dataset.error==='false'&&/^Журнал · \d{1,2}:\d{2}$/.test(clock.textContent);
    const otherError=clock.dataset.error==='true'&&/^Нет связи · (PR|CI|PR, CI)$/.test(clock.textContent)
      &&/^Журнал \d{1,2}:\d{2}\s+\//.test(clock.title);
    if(!ready&&!otherError)return unavailable();
  }
  if(list.childElementCount===1&&list.firstElementChild.matches('span')&&
      list.textContent.trim()==='Активных работ по журналу нет.')return [];
  if(!list.childElementCount||list.childElementCount>80)return unavailable();

  const jobs=[], seen=new Set();
  for(const card of list.children){
    const node=/^live-job-([a-zA-Z0-9_-]{1,72})$/.exec(card.id)?.[1];
    const status=card.dataset.status;
    if(!node||seen.has(node)||!card.matches('button.live-card')||!status?.trim()||status.length>44)
      return unavailable();
    seen.add(node);
    const old=card.querySelector('img[data-swarm-face]');
    // Static assignments have a title instead of a chat, even when it contains " · ".
    if(status==='Передано'&&card.querySelector('small')?.textContent==='Передано · чат не указан'){
      old?.remove();
      continue;
    }
    const heading=card.querySelector('strong')?.textContent||'';
    // renderLive repeats the task title at the start of title. A separator may
    // also occur inside the chat name or inside the title.
    const parts=heading.split(' · ');
    const splits=parts.slice(1).map((_,i)=>i+1).filter(i=>
      !card.title||(card.title+' · ').startsWith(parts.slice(i).join(' · ')+' · '));
    if(splits.length!==1)return unavailable();
    const name=parts.slice(0,splits[0]).join(' · ').trim();
    if(!name||name.length>64||!parts.slice(splits[0]).join('').trim())return unavailable();
    const decorated=!!old&&old.alt===name&&old.dataset.swarmFace===node;
    if(old&&!decorated)old.remove();
    jobs.push({name,status,node,waiting:card.hasAttribute('data-waiting'),decorated});
  }
  let faces=legacy?request:request?.faces;
  if(!faces)return jobs;
  // The dock may have changed while WebView2 was waiting for the local match.
  // Clear old pictures and return the new snapshot instead of applying stale choices.
  if(request.expected){
    const expected=new Map(request.expected.map(j=>[j.node,j.name]));
    if(expected.size!==jobs.length||jobs.some(j=>expected.get(j.node)!==j.name))faces=[];
  }
  const fold=s=>s.trim().replace(/\s+/g,' ').toLowerCase().replace(/ё/g,'е');
  for(const job of jobs){
    const {name,node}=job;
    const card=list.querySelector('#live-job-'+node);
    let face=faces.find(f=>f.node===node&&f.name===name);
    if(legacy&&!face&&jobs.filter(j=>fold(j.name)===fold(name)).length===1){
      const choices=faces.filter(f=>f.labels?.some(t=>t&&fold(t)===fold(name)));
      if(choices.length===1)face=choices[0];
    }
    if(!face&&job.decorated)card.querySelector('img[data-swarm-face]').remove();
    if(job.decorated||!face?.photo)continue;
    const pic=document.createElement('img');
    pic.alt=name;pic.src=face.photo;pic.width=pic.height=30;
    pic.dataset.swarmFace=node;
    pic.style.cssText='float:left;margin:1px 8px 0 0;object-fit:contain;grid-row:span 2';
    card.prepend(pic);
  }
  return jobs;
})
