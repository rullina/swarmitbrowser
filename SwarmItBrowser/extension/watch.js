"use strict";
(()=>{
  const route = () => location.origin==='https://chatgpt.com' &&
      /^\/(?:codex\/)?settings\/usage\/?$/.test(location.pathname) && !location.hash;
  let last='', busy=false, refreshPage=false, lastTry=0;
  let start=0;
  async function observe(){
    if(!route()){last='';start=0;refreshPage=false;return;}
    if(busy||!document.body)return;
    if(!start)start=Date.now();
    const block=document.querySelector('main')||document.body;
    const values=readAllowance(block.innerText);
    if(values.week===null&&values.five===null)return;
    const tag=JSON.stringify(values);
    if(tag!==last && Date.now()-lastTry>9500){
      busy=true;lastTry=Date.now();
      try{
        const reply=await chrome.runtime.sendMessage(values);
        if(route() && reply?.ok){last=tag;refreshPage=!!reply.reload;}
      }catch(_){}
      finally{busy=false;}
    }
    if(refreshPage && Date.now()-start>=600000 && route()
      && !document.querySelector('dialog[open], [role="dialog"]')
      && !document.activeElement?.matches('input,textarea,[contenteditable=true]')){
      refreshPage=false;location.reload();
    }
  }
  observe();setInterval(observe,5000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)observe();});
})();
