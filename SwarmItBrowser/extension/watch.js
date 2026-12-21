"use strict";
(()=>{
  const dashboard=()=>location.origin==='https://chatgpt.com' &&
    /^\/(?:codex\/)?settings\/usage\/?$/.test(location.pathname) && !location.hash;
  let last='', sent=0, busy=false, timer, again=false, account;
  function schedule() {
    if (!timer) timer=setTimeout(()=>{timer=null;observe();},document.hidden?2500:450);
  }
  async function observe(force=false) {
    if (busy) {again=true;return;}
    if (!document.body || location.origin!=='https://chatgpt.com') return;
    const isDashboard=dashboard();
    let data;
    if (isDashboard) {
      data=readAllowance((document.querySelector('main')||document.body).innerText.slice(0,100000));
      if (data.five===null && data.week===null) return;
    } else {
      if (/^\/codex(?:\/|$)/.test(location.pathname)) return;
      let sample;
      try {
        // A change of the visible account invalidates the old observation.
        // Neither the label nor any account identifier leaves the document.
        const label=document.querySelector('[data-testid="accounts-profile-button"],[data-testid="profile-button"]')?.innerText;
        const changed=account && label && label!==account;
        if (label) account=label;
        sample=changed?{status:'switched'}:readWebQuota();
        if (changed) schedule();
      } catch {sample={status:'error'};}
      data={type:'swarm_web_quota',sample};
    }
    const tag=JSON.stringify(data);
    if (!force && tag===last && Date.now()-sent<60000) return;
    busy=true;
    try {
      const reply=await chrome.runtime.sendMessage(data);
      if (reply?.ok) {last=tag;sent=Date.now();}
    } catch {} finally {
      busy=false;
      if (again) {again=false;schedule();}
    }
  }
  if (typeof MutationObserver!=='undefined') {
    const observer=new MutationObserver(records=>{
      if (records.some(r=>{
        // Collapsing the rail may only change layout, without changing either
        // aria-description. Don't follow style changes in the conversation.
        if (r.attributeName==='style' || r.attributeName==='class')
          return r.target.closest(WEB_SIDEBAR);
        return dashboard() || !r.target.parentElement?.closest('main,article,[data-message-author-role]');
      })) schedule();
    });
    observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,
      attributes:true,attributeFilter:['aria-label','aria-description','aria-describedby','title','aria-expanded','aria-controls',
        'inert','hidden','aria-hidden','aria-valuenow','class','style']});
    chrome.runtime.onMessage.addListener(message=>{
      if (message?.type==='swarm_read_quota') observe(true);
    });
    window.addEventListener('resize',schedule);
    window.addEventListener('pageshow',schedule);
    window.addEventListener('popstate',schedule);
  }
  observe();
  setInterval(observe,15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)observe(true);});
})();
