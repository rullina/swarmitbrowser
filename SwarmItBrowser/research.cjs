"use strict";
// The helper only launches a fresh headless browser. No attachment to owner sessions.
const {chromium} = require(require.resolve("playwright-core",{paths:[__dirname+"/vendor/research",__dirname]}));
const rules = require("./research-rules.json").map(r=>new RegExp("^"+r+"$"));
const fs = require("node:fs");
const [exe, proxy, url, out] = process.argv.slice(2);
async function inspect() {
  if (!rules.some(r=>r.test(decodeURI(url))) || new URL(url).href!==url ||
      !/^socks5:\/\/127\.0\.0\.1:\d+$/.test(proxy)) throw Error();
  const browser = await chromium.launch({executablePath:exe, headless:true, chromiumSandbox:true,
    proxy:{server:proxy},args:["--disable-background-networking","--disable-sync","--disable-quic",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"]});
  try {
    const ctx = await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:false,
      serviceWorkers:"block",locale:"ru-RU"});
    const page = await ctx.newPage();
    const origin = new URL(url).origin;
    const allowed = new Set([origin]);
    if (origin.endsWith(".wikipedia.org")) allowed.add("https://upload.wikimedia.org");
    await ctx.routeWebSocket("**/*",ws=>ws.close());
    await ctx.route("**/*",async route=>{
      const request=route.request(), target=new URL(request.url());
      if (request.method()!=="GET" || !allowed.has(target.origin) ||
          (request.isNavigationRequest() && (request.url()!==url || request.frame()!==page.mainFrame())))
        return route.abort();
      return route.continue();
    });
    // Intercept every redirect before the next network request, including subresources.
    const session=await ctx.newCDPSession(page);
    await session.send("Fetch.enable",{patterns:[{urlPattern:"*",requestStage:"Response"}]});
    session.on("Fetch.requestPaused",event=>{
      const requestId=event.requestId;
      const redirect=event.responseStatusCode>=300 && event.responseStatusCode<400;
      session.send(redirect?"Fetch.failRequest":"Fetch.continueRequest",
        redirect?{requestId,errorReason:"BlockedByClient"}:{requestId}).catch(()=>{});
    });
    const response = await page.goto(url,{timeout:40000,waitUntil:"domcontentloaded"});
    if (!response || !response.ok() || response.url()!==url ||
        !response.headers()["content-type"]?.includes("text/html")) throw Error();
    await page.waitForFunction(()=>document.body &&
      (document.body.innerText.trim().length>20 || document.querySelector("canvas,svg")),null,{timeout:12000});
    if (origin==="https://phet.colorado.edu") {
      await page.waitForFunction(()=>document.querySelectorAll("svg text, canvas, [role=button]").length>4 &&
        !document.querySelector("#splash-container"),null,{timeout:17000});
    }
    await page.waitForTimeout(1000);
    const info=await page.evaluate(()=>({title:document.title.slice(0,180),
      text:(document.body.innerText.trim() || Array.from(document.querySelectorAll('svg text,button,h1,h2'),e=>e.textContent.trim()).filter(Boolean).join(' · ')).slice(0,2500),url:location.href}));
    if (info.url!==url || !info.title || !info.text.trim() || /access denied|captcha|just a moment|blocked/i.test(info.title)) throw Error();
    const png=await page.screenshot({timeout:8000});
    if (page.url()!==url || png.length<3000) throw Error();
    fs.writeFileSync(out+"/page.png",png);
    fs.writeFileSync(out+"/page.json",JSON.stringify({http:response.status(),...info},null,2));
  } finally { await browser.close(); }
}
inspect().catch(()=>{process.exitCode=1;});
