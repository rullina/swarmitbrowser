/* Local enhancement of the public atlas. Keep GitHub and the site's data unchanged. */
(faces=>{
  if(location.origin!=='https://rullina.github.io'||location.pathname!=='/kvartal01/')return [];
  const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase().replace(/ё/g,'е');
  const found=[];
  for(const card of document.querySelectorAll('#live-cards .live-card')){
    const name=card.querySelector('strong')?.textContent?.split(' · ')[0]||'';
    const node=card.id.replace(/^live-job-/,'');
    if(!name||!/^[a-zA-Z0-9_-]{1,72}$/.test(node))continue;
    const match=faces.find(f=>f.labels.some(t=>t&&norm(t)===norm(name)));
    const status=String(card.dataset.status||'').slice(0,44);
    found.push({name:name.slice(0,64),status,node});
    if(!match)continue;
    const old=card.querySelector('img[data-swarm-face]');
    if(old&&old.alt===name)continue;
    old?.remove();
    const pic=document.createElement('img');pic.alt=name;pic.src=match.photo;pic.width=pic.height=30;
    pic.dataset.swarmFace='1';
    pic.style.cssText='float:left;margin:1px 8px 0 0;object-fit:contain;grid-row:span 2';
    card.prepend(pic);
  }
  return found.slice(0,80);
})
