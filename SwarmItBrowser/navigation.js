// One signed task per extension. Never inspect the user's existing tabs.
(() => {
  function ready(url, expect="", read=false) {
    if (location.href!==url || document.readyState!=="complete") return false;
    const title=document.title.trim();
    const text=(document.querySelector(location.hostname.endsWith(".wikipedia.org")
      ? "#mw-content-text .mw-parser-output" : "main,article") || document.body)?.innerText?.trim() || "";
    const heading=title+" "+text.slice(0,160);
    if (/captcha|just a moment|verify you are human|checking your browser|подтвердите, что вы человек/i.test(heading))
      return "captcha";
    if (/access denied|request blocked|доступ запрещ[её]н/i.test(heading)) return "blocked";
    if (/^(sign in|log in|вход в аккаунт)\b/i.test(title) ||
        document.querySelector('input[type=password]:not([hidden])')?.offsetWidth) return "login";
    if (location.hostname==="phet.colorado.edu" && location.pathname?.startsWith("/sims/html/")) {
      if (document.querySelector("#splash-container") ||
          document.querySelectorAll("svg text,canvas,[role=button]").length<=4) return false;
    } else if (text.length<16 || /^(loading|please wait|загрузка)[.…\s]*$/i.test(text)) return false;
    if (expect && !(title+" "+text).toLowerCase().includes(expect.toLowerCase())) return "missing";
    if (!read) return true;
    if (document.querySelector("input[type=password],input[autocomplete=one-time-code],input[autocomplete^=cc-]"))
      return "sensitive";
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    let result="", count=0;
    while(result.length<6000 && ++count<30000 && walker.nextNode()) {
      const node=walker.currentNode, el=node.parentElement;
      if (!el || !node.data.trim() || el.closest("script,style,noscript,form,textarea,input,select,[contenteditable],[hidden],[aria-hidden=true]") ||
          !el.checkVisibility({visibilityProperty:true,opacityProperty:true})) continue;
      result+=node.data.trim()+" ";
    }
    return result.trim() ? {title:title.slice(0,180),text:result.trim().slice(0,6000)} : false;
  }
  if (typeof module!=="undefined") { module.exports=ready; return; }
  const endpoint="http://127.0.0.1:38749/navigation";
  const encode=s=>new TextEncoder().encode(s);
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
  const keyFor=bytes=>crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
  const sign=(key,s)=>crypto.subtle.sign("HMAC",key,encode(s));
  const key=keyFor(encode(LOCAL_BINDING)).then(k=>sign(k,"SwarmIt navigation v1")).then(keyFor);
  // Keep each RE2 rule small enough for Chromium's compiled size limit.
  const privateHosts=[
    String.raw`[^.:/]+`,
    String.raw`[^/:]*\.(localhost|local|internal|localdomain|lan|home|corp|intranet|arpa|onion|test|invalid|example)`,
    String.raw`(0|10|127|22[4-9]|23[0-9]|24[0-9]|25[0-5]|169\.254|192\.168)\.[0-9.]+`,
    String.raw`(172\.(1[6-9]|2[0-9]|3[01])|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7]))\.[0-9.]+`,
    String.raw`\[(::|f[cdfe]|2002:)[^\]]*\]`
  ];
  const deny=new RegExp("^("+privateHosts.join("|")+")$","i");
  function allowed(value) {
    try {
      const u=new URL(value), name=u.hostname.replace(/\.$/,"");
      return value.length<=8192 && ["http:","https:"].includes(u.protocol) && !u.username && !u.password &&
        (name.includes(".")||name.startsWith("[")) && !deny.test(name);
    } catch {return false;}
  }
  async function seal(id,result) {
    const k=await crypto.subtle.importKey("raw",await sign(await key,"read:"+id),"AES-GCM",false,["encrypt"]);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encode(id)},k,encode(JSON.stringify(result)));
    return b64(new Uint8Array([...iv,...new Uint8Array(bytes)]));
  }
  let task={job:"",status:"",tabId:-1},busy=false;
  const dnr=chrome.declarativeNetRequest;
  function finish(t,status,blob="") {
    if(t!==task || !t.open) return;
    t.open=false;
    t.status=status;
    t.blob=blob;
    clearTimeout(t.timer);
    if(t.tabId>=0) clean(t).catch(()=>{});
    poll();
  }
  async function clean(t) {
    try {
      const tab=await chrome.tabs.get(t.tabId);
      if(!t.keep && !t.touched && !tab.active) await chrome.tabs.remove(t.tabId);
    } finally {
      if(t.rule) await dnr.updateSessionRules({removeRuleIds:t.rule});
    }
  }
  async function start(t) {
    const windows=await chrome.windows.getAll({windowTypes:["normal"]});
    const target=windows.find(w=>!w.incognito && w.focused)||windows.find(w=>!w.incognito);
    if(!target) throw Error();
    const tab=await chrome.tabs.create({windowId:target.id,url:"about:blank",active:false});
    t.tabId=tab.id;
    if(tab.active) {t.touched=true;return finish(t,"unexpected");}
    const rules=privateHosts.map((host,i)=>({
      id:100+(tab.id%100000000)*10+i,priority:1,action:{type:"block"},condition:{tabIds:[tab.id],
      regexFilter:"^https?://"+host+"[.]?(:|/|$)"}
    }));
    t.rule=rules.map(rule=>rule.id);
    await dnr.updateSessionRules({removeRuleIds:t.rule,addRules:rules});
    if(!t.open) return clean(t);
    await chrome.tabs.update(tab.id,{muted:true});
    if(!t.open || (await chrome.tabs.get(tab.id)).active) return finish(t,"unexpected");
    t.status="opened";
    await chrome.tabs.update(tab.id,{url:t.url});
  }
  async function poll() {
    if(busy)return;
    busy=true;
    try {
      const nonce=crypto.randomUUID(), sent=task, delivered=sent.blob;
      const msg=JSON.stringify([chrome.runtime.id,nonce,sent.job,sent.status,sent.blob||""]);
      const mac=b64(await sign(await key,msg)), begin=performance.now();
      const r=await fetch(endpoint,{method:"POST",credentials:"omit",cache:"no-store",redirect:"error",
        referrerPolicy:"no-referrer",signal:AbortSignal.timeout(2500),headers:{"Content-Type":"application/json"},
        body:JSON.stringify([msg,mac])});
      if(!r.ok)return;
      const [reply,signature]=await r.json();
      const bytes=Uint8Array.from(atob(signature),c=>c.charCodeAt(0));
      if(!await crypto.subtle.verify("HMAC",await key,bytes,encode("reply:"+reply)))return;
      const [challenge,id,url,expect="",read=false,keep=false,seconds=65]=JSON.parse(reply);
      if(challenge!==nonce||performance.now()-begin>2500)return;
      if(delivered)sent.blob="";
      if(id===sent.job && url==="stop")return finish(sent,"stopped");
      if(!id || id===sent.job || !allowed(url))return;
      if(task.open)finish(task,"stopped");
      const t=task={job:id,status:"opening",open:true,tabId:-1,url:new URL(url).href,expect,read,keep};
      t.timer=setTimeout(()=>finish(t,"timeout"),Math.min(180,seconds)*1000);
      try { await start(t); } catch {finish(t,"failed");}
    } catch {} finally {busy=false;}
  }
  const owns=e=>task.open && e.tabId===task.tabId && e.frameId===0 && e.url!=="about:blank";
  chrome.tabs.onActivated.addListener(e=>{
    if(e.tabId===task.tabId){task.touched=true;finish(task,"unexpected");}
  });
  chrome.tabs.onRemoved.addListener(id=>{if(id===task.tabId)finish(task,"stopped");});
  chrome.webRequest.onBeforeRequest.addListener(e=>{
    if(owns(e) && task.url.startsWith("http:") && e.url===task.url.replace(/^http:/,"https:"))
      task.upgraded=true;
  },{urls:["https://*/*"],types:["main_frame"]});
  chrome.webRequest.onHeadersReceived.addListener(e=>{
    if(!owns(e))return;
    const code=e.statusCode;
    if(code>=400) finish(task,({401:"login",403:"blocked",407:"route",429:"limited"})[code]||"http");
  },{urls:["http://*/*","https://*/*"],types:["main_frame"]});
  chrome.webNavigation.onCommitted.addListener(e=>{
    if(!owns(e))return;
    if(task.doc && task.doc!==e.documentId) {
      task.touched=true;
      return finish(task,"redirect");
    }
    task.doc=e.documentId;
  });
  chrome.webNavigation.onCompleted.addListener(async e=>{
    if(!owns(e)||task.status!=="opened")return;
    const t=task;
    if(!allowed(e.url))return finish(t,"blocked");
    const a=new URL(t.url),b=new URL(e.url);
    if(a.origin!==b.origin && !(a.protocol==="http:" && b.protocol==="https:" &&
       a.hostname===b.hostname && !a.port && !b.port)) return finish(t,"redirect");
    let last="empty";
    for(let i=0;i<20 && t.open;++i) {
      try {
        if((await chrome.tabs.get(t.tabId)).active)return finish(t,"unexpected");
        const [check]=await chrome.scripting.executeScript({
          target:{tabId:t.tabId,documentIds:[e.documentId]},func:ready,args:[e.url,t.expect,t.read]});
        if(!t.open || (await chrome.tabs.get(t.tabId)).active)return finish(t,"unexpected");
        const result=check?.result;
        if(typeof result==="string" && result!=="missing")return finish(t,result);
        if(result==="missing")last="missing";
        else if(result===true && !t.read)return finish(t,"done");
        else if(t.read && result?.text)return finish(t,"done",await seal(t.job,result));
      } catch {return finish(t,"failed");}
      await new Promise(resolve=>setTimeout(resolve,900));
    }
    finish(t,last);
  });
  chrome.webNavigation.onErrorOccurred.addListener(e=>{
    if(!owns(e))return;
    const error=e.error||"";
    if(e.url.startsWith("http:") && /BLOCKED_BY_CLIENT|ABORTED/.test(error)) {
      // Chromium may replace the request with an HTTPS upgrade.
      const t=task;
      setTimeout(()=>{if(!t.doc && !t.upgraded)finish(t,"blocked");},1500);
      return;
    }
    finish(task,/ERR_(NAME|DNS)/.test(error)?"dns":/ERR_(CERT|SSL|TLS)/.test(error)?"tls":
      /TIMED_OUT/.test(error)?"timeout":/BLOCKED/.test(error)?"blocked":"failed");
  });
  chrome.alarms.onAlarm.addListener(a=>{if(a.name==="navigation")poll();});
  chrome.alarms.create("navigation",{periodInMinutes:0.5});
  setInterval(poll,1500);
  poll();
})();
