// Run only in the explicitly shared main document. Treat all page data as untrusted.
(q => {
  const visible = el => !!el && el.getClientRects().length && !el.closest('[hidden],[aria-hidden=true],[contenteditable]') &&
    el.checkVisibility({opacityProperty:true,visibilityProperty:true});
  if (!document.body || document.readyState === 'loading') return {error:'loading'};
  const lines=[];
  const blocks=new Map();
  const label=el=>(blocks.get(el)||[]).join(' ');
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    if(!n.data.trim() || n.parentElement.closest('input,textarea,select,script,style,[hidden],[aria-hidden=true],[contenteditable]'))continue;
    let hidden=false;
    for(let el=n.parentElement;el;el=el.parentElement){
      const style=getComputedStyle(el);
      if(style.visibility!=='visible'||style.display==='none'||style.opacity==='0'){hidden=true;break;}
    }
    if(hidden)continue;
    const range=new Range();range.selectNodeContents(n);
    if(![...range.getClientRects()].some(r=>r.width && r.height))continue;
    lines.push(n.data.trim());
    for(const tag of ['h1','a','[role=status],[aria-live=polite]']){
      const el=n.parentElement.closest(tag);
      if(el){if(!blocks.has(el))blocks.set(el,[]);blocks.get(el).push(n.data.trim());}
    }
  }
  const text = lines.join(' ');
  if (visible(document.querySelector('input[type=password]')) ||
      document.querySelector('#challenge-form, #cf-challenge-running') ||
      /^(captcha|verify you are human|just a moment|access denied|too many requests|sign in|log in|вход|доступ запрещён)/i.test(document.title))
    return {error:'owner_required'};
  const links = Array.from(document.links).filter(a => a instanceof HTMLAnchorElement && visible(a) && !a.download && !a.hasAttribute('download'));
  const status = Array.from(document.querySelectorAll('[role=status], [aria-live=polite]')).filter(visible)
    .map(label).join(' ').slice(0,200);
  let hash = 2166136261;
  const mix = s => {for(let i=0;i<s.length;i++) hash=Math.imul(hash^s.charCodeAt(i),16777619);};
  mix(location.href);mix(document.title);mix(text);mix(status);
  for (const a of links) mix(a.href);
  const version = q.page+'-'+(hash>>>0).toString(36);
  const start = Math.max(0,q.start|0);
  if (q.op==='snapshot') {
    if (version===q.version) return {version,unchanged:true};
    if(text.length<=240)return {version,title:document.title.slice(0,120),text,links:links.length,length:text.length,status};
    return {version,title:document.title.slice(0,120),status,length:text.length,links:links.length,
      heading:label(Array.from(document.querySelectorAll('h1')).find(visible)).slice(0,120)};
  }
  if(version!==q.version)return {error:'stale'};
  if(q.op==='fragment')return {version,start,text:text.slice(start,start+1200),length:text.length};
  if(q.op==='links')return {version,start,links:links.slice(start,start+10).map((a,i)=>{
    const u=new URL(a.href);
    return {index:start+i,label:label(a).slice(0,120),
      path:u.protocol.startsWith('http')?(u.origin+u.pathname).slice(0,300):'',sameSite:u.origin===location.origin};
  })};
  if(q.op==='follow'){
    const a=links[q.index];
    if(!a || a.closest('form,[contenteditable=true]') || a.hasAttribute('onclick'))return {error:'link'};
    return {version,href:a.href};
  }
  if(q.op==='scroll'){
    window.scrollBy(0,Math.max(-800,Math.min(q.amount|0,800)));
    return {version,top:window.scrollY};
  }
  return {error:'command'};
})
