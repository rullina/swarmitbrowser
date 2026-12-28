// Local navigation only. Authenticate both directions, never transmit the binding.
(() => {
  // Из страницы возвращается только признак готовности. Не передаём текст рабочего сеанса.
  function ready(url) {
    if (location.href !== url || document.readyState !== "complete" || !document.title.trim() ||
        /captcha|access denied|just a moment|blocked|request rejected/i.test(document.title)) return false;
    if (location.hostname === "phet.colorado.edu")
      return !document.querySelector("#splash-container") &&
        document.querySelectorAll("svg text,canvas,[role=button]").length > 4;
    const article = document.querySelector(location.hostname.endsWith(".wikipedia.org")
      ? "#mw-content-text .mw-parser-output" : "main");
    return (article?.innerText?.trim().length || 0) > 160;
  }
  if (typeof module !== "undefined") { module.exports = ready; return; }
  const endpoint = "http://127.0.0.1:38749/navigation";
  const rules = /*RULES*/[].map(r=>new RegExp("^"+r+"$"));
  const allowed = url => new URL(url).href===url && rules.some(r=>r.test(decodeURI(url)));
  const encode = s => new TextEncoder().encode(s);
  async function keyFor(bytes) {
    return crypto.subtle.importKey("raw", bytes, {name:"HMAC", hash:"SHA-256"}, false, ["sign","verify"]);
  }
  const sign = (key, s) => crypto.subtle.sign("HMAC", key, encode(s));
  const key = keyFor(encode(LOCAL_BINDING)).then(k => sign(k,"SwarmIt navigation v1")).then(keyFor);
  let expected = "", busy = false, job = "", status = "", tabId = -1;
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      const nonce = crypto.randomUUID();
      const msg = JSON.stringify([chrome.runtime.id, nonce, job, status]);
      const mac = btoa(String.fromCharCode(...new Uint8Array(await sign(await key,msg))));
      const start = performance.now();
      const r = await fetch(endpoint, {method:"POST", credentials:"omit", cache:"no-store",
        redirect:"error", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(2500),
        headers:{"Content-Type":"application/json"}, body:JSON.stringify([msg,mac])});
      if (!r.ok) return;
      const [reply,signature] = await r.json();
      const bytes = Uint8Array.from(atob(signature), c=>c.charCodeAt(0));
      if (!await crypto.subtle.verify("HMAC",await key,bytes,encode("reply:"+reply))) return;
      const [challenge,id,url] = JSON.parse(reply);
      if (challenge !== nonce || !id || id === job || !allowed(url) || performance.now()-start>2500) return;
      job = id;
      expected = url;
      status = "opening";
      tabId = -1;
      try {
        const windows = await chrome.windows.getAll({windowTypes:["normal"]});
        const target = windows.find(w=>!w.incognito && w.focused) || windows.find(w=>!w.incognito);
        if (!target) throw Error();
        const tab = await chrome.tabs.create({windowId:target.id, url, active:false});
        tabId = tab.id;
        status = tab.active ? "unexpected" : "opened";
      } catch { status = "failed"; }
    } catch {} finally { busy = false; }
  }
  async function finish(e,state) {
    if (e.tabId !== tabId || e.frameId !== 0 || status !== "opened") return;
    if (e.url !== expected || !allowed(e.url)) state = "redirect";
    if (state === "done") {
      const id = job;
      state = "empty";
      for (let i=0; i<18; ++i) {
        if (id !== job || status !== "opened") return;
        try {
          const [check] = await chrome.scripting.executeScript({
            target:{tabId:e.tabId,documentIds:[e.documentId]},func:ready,args:[expected]});
          if (check?.result === true) { state = "done"; break; }
        } catch { break; }
        await new Promise(resolve=>setTimeout(resolve,1000));
      }
      if (id !== job || status !== "opened") return;
    }
    status = state;
    poll();
  }
  const filter = {url:["phet.colorado.edu","en.wikipedia.org","ru.wikipedia.org","science.nasa.gov"]
    .map(hostEquals=>({schemes:["https"],hostEquals}))};
  chrome.webNavigation.onCompleted.addListener(e=>finish(e,"done"),filter);
  chrome.webNavigation.onErrorOccurred.addListener(e=>finish(e,"failed"),filter);
  chrome.tabs.onRemoved.addListener(id=>{if(id===tabId && status==="opened") {status="failed";poll();}});
  chrome.alarms.onAlarm.addListener(a=>{if(a.name==="navigation") poll();});
  chrome.alarms.create("navigation",{periodInMinutes:0.5});
  setInterval(poll,1500);
  poll();
})();
