"use strict";

const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const net = require("node:net");
const tls = require("node:tls");
const path = require("node:path");
const {once} = require("node:events");

class ResearchError extends Error {}

const privateV4 = new net.BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
]) privateV4.addSubnet(address, bits);

const globalV6 = new net.BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const privateV6 = new net.BlockList();
for (const [address, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]])
  privateV6.addSubnet(address, bits, "ipv6");

function publicAddress(host) {
  if (net.isIPv4(host)) return !privateV4.check(host);
  return net.isIPv6(host) && globalV6.check(host, "ipv6") && !privateV6.check(host, "ipv6");
}

function hostName(host) {
  return host.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
}

function publicHost(host) {
  if (net.isIP(host)) return publicAddress(host);
  const label = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
  return host.length <= 253 && new RegExp(`^(?:${label}\\.)+${label}$`).test(host) &&
    !/(^|\.)(localhost|local|internal|lan|home|home\.arpa|corp|onion|invalid|test|example)$/.test(host);
}

function publicUrl(value, base) {
  try {
    const url = new URL(value, base);
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password && publicHost(hostName(url.hostname)))
      return url;
  } catch {}
  throw new ResearchError("blocked");
}

function redirectUrl(location, from) {
  try {
    const target = publicUrl(location, from);
    if (new URL(from).protocol === "https:" && target.protocol === "http:") throw new Error();
    return target;
  } catch {
    throw new ResearchError("redirect");
  }
}

function proxyEndpoint(value) {
  if (!/^(?:https?|socks5):\/\/(?:\[[a-f0-9:.]+\]|[a-z0-9.-]+):\d{1,5}\/?$/i.test(value))
    throw new ResearchError("blocked");
  const url = new URL(value);
  const port = Number(url.port || {"http:": 80, "https:": 443}[url.protocol]);
  if (!(port > 0 && port <= 65535)) throw new ResearchError("blocked");
  return {host: hostName(url.hostname), port, protocol: url.protocol};
}

function readSocket(socket, size) {
  return new Promise((resolve, reject) => {
    function cleanup() {
      socket.off("readable", read);
      socket.off("close", closed);
      socket.off("end", closed);
    }
    function closed() {
      cleanup();
      reject(new ResearchError("failed"));
    }
    function read() {
      const bytes = socket.read(size);
      if (!bytes) return;
      cleanup();
      resolve(bytes);
    }
    socket.on("readable", read);
    socket.once("close", closed);
    socket.once("end", closed);
    if (socket.destroyed || socket.readableEnded) closed();
    else read();
  });
}

async function readSocksHost(socket, type) {
  if (type === 1) return (await readSocket(socket, 4)).join(".");
  if (type === 3) {
    const [size] = await readSocket(socket, 1);
    if (!size) throw new ResearchError("blocked");
    return (await readSocket(socket, size)).toString("latin1");
  }
  if (type !== 4) throw new ResearchError("blocked");
  const bytes = await readSocket(socket, 16);
  return Array.from({length: 8}, (_, i) => bytes.readUInt16BE(i * 2).toString(16)).join(":");
}

function socksTarget(address, port) {
  const target = Buffer.alloc(net.isIPv4(address) ? 7 : 19);
  if (target.length === 7) {
    target.set([1, ...address.split(".").map(Number)]);
  } else {
    target[0] = 4;
    const [head, tail] = new URL(`http://[${address}]/`).hostname.slice(1, -1).split("::");
    const words = head.split(":");
    if (tail !== undefined) {
      const suffix = tail ? tail.split(":") : [];
      words.push(...Array(8 - words.length - suffix.length).fill("0"), ...suffix);
    }
    words.forEach((word, i) => target.writeUInt16BE(parseInt(word, 16), 1 + i * 2));
  }
  target.writeUInt16BE(port, target.length - 2);
  return target;
}

function track(socket, sockets) {
  sockets.add(socket);
  socket.on("error", () => socket.destroy());
  socket.once("close", () => sockets.delete(socket));
  return socket;
}

async function connectSocks(proxy, address, port, sockets) {
  const socket = track(net.connect(proxy.port, proxy.host), sockets);
  socket.setTimeout(7000, () => socket.destroy(new ResearchError("timeout")));
  try {
    await once(socket, "connect");
    socket.write(Buffer.from([5, 1, 0]));
    if (!(await readSocket(socket, 2)).equals(Buffer.from([5, 0]))) throw new ResearchError("failed");
    socket.write(Buffer.concat([Buffer.from([5, 1, 0]), socksTarget(address, port)]));
    const [version, result, , type] = await readSocket(socket, 4);
    if (version !== 5 || result) throw new ResearchError("failed");
    await readSocksHost(socket, type);
    await readSocket(socket, 2);
    socket.setTimeout(0);
    return socket;
  } catch (error) {
    socket.destroy();
    throw error;
  }
}

function connector(proxy, sockets) {
  return (address, port) => {
    if (!publicAddress(address)) throw new ResearchError("blocked");
    if (proxy.protocol === "direct:") return new Promise((resolve,reject)=>{
      const socket=track(net.connect(port,address),sockets);
      socket.setTimeout(8000,()=>socket.destroy(new ResearchError("timeout")));
      socket.once("error",reject);
      socket.once("connect",()=>{socket.setTimeout(0);resolve(socket);});
    });
    if (proxy.protocol === "socks5:") return connectSocks(proxy, address, port, sockets);

    const authority = `${net.isIPv6(address) ? `[${address}]` : address}:${port}`;
    const transport = proxy.protocol === "https:" ? https : http;
    return new Promise((resolve, reject) => {
      const req = transport.request({hostname: proxy.host, port: proxy.port, agent: false,
        method: "CONNECT", path: authority, headers: {host: authority}});
      req.once("socket", socket => track(socket, sockets));
      req.once("error", reject);
      req.once("response", response => {
        response.destroy();
        reject(new ResearchError("failed"));
      });
      req.once("connect", (response, socket, head) => {
        if (response.statusCode !== 200) {
          socket.destroy();
          reject(new ResearchError("failed"));
          return;
        }
        socket.setTimeout(0);
        if (head.length) socket.unshift(head);
        resolve(socket);
      });
      req.setTimeout(7000, () => req.destroy(new ResearchError("timeout")));
      req.end();
    });
  };
}

function dohQuery(connect, sockets, host, type) {
  // Pin the resolver too. Destination lookups stay inside the selected proxy.
  const resolver = "cloudflare-dns.com";
  const agent = new https.Agent();
  agent.createConnection = (_, callback) => {
    connect("1.1.1.1", 443).then(socket => {
      callback(null, track(tls.connect({socket, servername: resolver}), sockets));
    }, callback);
  };
  return new Promise((resolve, reject) => {
    const req = https.get({hostname: resolver, agent, path: `/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
      headers: {accept: "application/dns-json"}}, response => {
      if (response.statusCode !== 200) {
        response.destroy();
        reject(new ResearchError("blocked"));
        return;
      }
      let data = "";
      response.setEncoding("utf8");
      response.on("error", reject);
      response.on("data", chunk => {
        data += chunk;
        if (data.length > 65536) req.destroy(new ResearchError("dns"));
      });
      response.on("end", () => {
        try { resolve(JSON.parse(data)); } catch { reject(new ResearchError("dns")); }
      });
    });
    req.on("error", reject);
    const timer = setTimeout(() => req.destroy(new ResearchError("timeout")), 8000);
    req.once("close", () => { clearTimeout(timer); agent.destroy(); });
  });
}

async function resolveHost(host, query) {
  if (!publicHost(host)) throw new ResearchError("blocked");
  if (net.isIP(host)) return [host];

  const replies = await Promise.all([query(host, 1), query(host, 28)]);
  if (replies.some(reply => ![0, 3].includes(reply?.Status) || reply.TC)) throw new ResearchError("dns");
  const addresses = [...new Set(replies.flatMap(reply => (reply.Answer || [])
    .filter(record => record.type === 1 || record.type === 28).map(record => record.data)))];
  if (!addresses.length) throw new ResearchError("dns");
  if (!addresses.every(publicAddress)) throw new ResearchError("blocked");
  return addresses;
}

async function startGateway(proxy, query) {
  const sockets = new Set();
  const dns = new Map();
  const failures = new Map();
  const connect = connector(proxy, sockets);
  const lookup = query || (proxy.protocol==="direct:" ? async (host,type)=>{
    try {
      const ips=await require("node:dns").promises.resolve(host,type===1?"A":"AAAA");
      return {Status:0,Answer:ips.map(data=>({type,data}))};
    } catch (e) {
      if (["ENODATA","ENOTFOUND"].includes(e.code)) return {Status:3};
      throw new ResearchError("dns");
    }
  } : (host,type)=>dohQuery(connect,sockets,host,type));
  const server = net.createServer(socket => {
    if (sockets.size >= 256) { socket.destroy(); return; }
    track(socket, sockets);
    socket.setTimeout(25000, () => socket.destroy());
    let destination;
    (async () => {
      const [version, size] = await readSocket(socket, 2);
      if (version !== 5 || !size || !(await readSocket(socket, size)).includes(0)) throw new ResearchError("failed");
      socket.write(Buffer.from([5, 0]));
      const [protocol, command, reserved, type] = await readSocket(socket, 4);
      if (protocol !== 5 || command !== 1 || reserved) throw new ResearchError("blocked");
      const host = hostName(await readSocksHost(socket, type));
      const port = (await readSocket(socket, 2)).readUInt16BE();
      destination = `${host}:${port}`;
      if (!port) throw new ResearchError("blocked");
      if (!dns.has(host)) {
        if (dns.size >= 256) throw new ResearchError("limited");
        dns.set(host, resolveHost(host, lookup));
      }
      const addresses = await dns.get(host);
      let upstream;
      let error;
      for (const address of addresses) {
        if (socket.destroyed) return;
        try { upstream = await connect(address, port); break; } catch (failure) { error = failure; }
      }
      if (!upstream) throw error;
      if (socket.destroyed) { upstream.destroy(); return; }
      failures.delete(destination);
      socket.setTimeout(0);
      socket.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
      upstream.once("close", () => socket.destroy());
      socket.once("close", () => upstream.destroy());
      socket.pipe(upstream).pipe(socket);
    })().catch(error => {
      if (destination && failures.size < 256) failures.set(destination, errorCode(error));
      if (!socket.destroyed) socket.end(Buffer.from([5, 1, 0, 1, 0, 0, 0, 0, 0, 0]));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    endpoint: `socks5://127.0.0.1:${server.address().port}`,
    failure(url) {
      return failures.get(`${hostName(url.hostname)}:${url.port || (url.protocol === "https:" ? 443 : 80)}`);
    },
    async close() {
      const closed = once(server, "close");
      server.close();
      for (const socket of sockets) socket.destroy();
      await closed;
    },
  };
}

function errorCode(error) {
  if (error instanceof ResearchError) return error.message;
  const detail = `${error?.code || ""} ${error?.message || ""}`;
  if (/^(ECONNREFUSED|ENETUNREACH|EHOSTUNREACH) /.test(detail)) return "network";
  if (/ERR_(CONNECTION_(REFUSED|RESET|CLOSED)|PROXY_CONNECTION_FAILED|SOCKS_CONNECTION_FAILED|NETWORK_CHANGED)/i.test(detail)) return "network";
  if (/TOO_MANY_REDIRECTS|UNSAFE_REDIRECT/i.test(detail)) return "redirect";
  if (/INVALID_AUTH_CREDENTIALS|MISSING_AUTH_CREDENTIALS/i.test(detail)) return "login";
  if (/NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN/i.test(detail)) return "dns";
  if (/(?:ERR_)?(?:CERT|SSL|TLS)[_A-Z]+|UNABLE_TO_VERIFY_LEAF_SIGNATURE/i.test(detail)) return "tls";
  if (/TIMEOUT|TIMED_?OUT/i.test(detail)) return "timeout";
  if (/BLOCKED_BY_CLIENT|BLOCKED_BY_ADMINISTRATOR|ACCESS_DENIED/i.test(detail)) return "blocked";
  return "failed";
}

function pageError(status, title, body, password, challenge) {
  const heading = title.trim();
  const start = body.trim().slice(0, 400);
  if (status === 429 || /^(too many requests|rate limit)/i.test(heading)) return "limited";
  if (challenge || /^(captcha verification|just a moment|verify (?:you are|that you are) human|checking your browser)/i.test(heading) ||
      /^(?:please )?verify (?:you are|that you are) (?:a )?human\b/i.test(start)) return "captcha";
  if (status === 401 || status === 407 || (password && /(?:\b(?:log[ -]?in|sign[ -]?in)\b|вход)/iu.test(heading))) return "login";
  if ([403, 451].includes(status) || /^(access denied|forbidden|request blocked|доступ запрещ[её]н)/i.test(heading)) return "blocked";
  if (status >= 300 && status < 400) return "redirect";
  if (status < 200 || status >= 300) return "failed";
  return null;
}

function normalize(text) {
  return text.normalize("NFC").replace(/\s+/gu, " ").trim();
}

function renderedDocument() {
  const visible=el=>!!el && el.getClientRects().length &&
    el.checkVisibility({opacityProperty:true,visibilityProperty:true}) &&
    !el.closest('[hidden],[aria-hidden="true"],textarea,select,[contenteditable]');
  const any=selector=>Array.from(document.querySelectorAll(selector)).some(visible);
  const lines=[];
  let articleChars=0;
  if(document.body){
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    for(let n=walker.nextNode();n;n=walker.nextNode()){
      const el=n.parentElement;
      if(!n.data.trim()||!visible(el))continue;
      const range=new Range();
      range.selectNodeContents(n);
      if(!Array.from(range.getClientRects()).some(r=>r.width>0&&r.height>0))continue;
      lines.push(n.data.trim());
      if(el.closest('article,main,[role=main]'))articleChars+=n.data.trim().length;
    }
  }
  return {title:document.title.trim(),text:lines.join(" "),url:location.href,
    password:any('input[type="password"]'),publicArticle:articleChars>=100,
    challenge:any("#challenge-form, #cf-challenge-running"),
    loading:any("#splash-container") && location.hostname==="phet.colorado.edu"};
}

function publicGoal(content, wanted) {
  const body=normalize(content.text.replace(/[\p{Cf}\u2800\u034f\ufe00-\ufe0f]/gu,""));
  const idx=body.toLowerCase().indexOf(wanted.toLowerCase());
  if (/^(?:\/[a-z]{2})?\/(?:login|sign[-_]?in|auth|account\/login)(?:\/|$)/i.test(new URL(content.url).pathname) ||
      /^(?:log in|sign in|авторизация|вход)(?:$| [|–-] | в аккаунт)/iu.test(content.title) ||
      /^(?:войдите в аккаунт|вход в личный кабинет|sign in to continue)/iu.test(body))return {reason:"login"};
  if (/ошибка настройки видеопроигрывателя|video player configuration error|видео недоступно|video unavailable|playback error/iu.test(body))
    return {reason:"player"};
  if (content.loading || body.length<32 || /^(?:загружается|загрузка|loading|подождите|please wait)[.…\s]*$/iu.test(body) ||
      (body.length<300 && /(?:загружается|loading)[.…]{1,3}/iu.test(body)))return {reason:"empty"};
  if(idx<0)return {reason:"missing"};
  if(content.password && (!wanted || !content.publicArticle))return {reason:"login"};
  const offset=Math.max(0,idx-500);
  return {reason:"ok",text:body.slice(offset,offset+4000)};
}

async function inspect({chromium, exe, proxy, url, expected, publicRead=false, trace={}}) {
  const initial = publicUrl(url);
  const gateway = await startGateway(publicRead && proxy==="direct" ? {protocol:"direct:"} : proxyEndpoint(proxy));
  let browser;
  let target = initial;
  let unsafeRedirect = false;
  try {
    browser = await chromium.launch({executablePath: exe, headless: true, chromiumSandbox: true, timeout: 12000,
      proxy: {server: gateway.endpoint}, args: ["--proxy-bypass-list=<-loopback>", "--disable-background-networking",
        "--disable-sync", "--disable-quic", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    const ctx = await browser.newContext({viewport: {width: 1440, height: 900}, acceptDownloads: false,
      serviceWorkers: "block", locale: "ru-RU"});
    const page = await ctx.newPage();
    await ctx.routeWebSocket("**/*", socket => socket.close());
    await ctx.route("**/*", async route => {
      const request = route.request();
      let main = false;
      try {
        if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) throw new ResearchError("blocked");
        if (request.isNavigationRequest()) {
          const frame = request.frame();
          if (frame.page() !== page) throw new ResearchError("blocked");
          main = frame === page.mainFrame();
        }
        const next = publicUrl(request.url());
        if (main) target = redirectUrl(next.href, page.url() === "about:blank" ? initial : page.url());
      } catch {
        if (main) unsafeRedirect = true;
        return route.abort();
      }
      return route.continue();
    });
    page.on("popup", popup => popup.close().catch(() => {}));

    const session = await ctx.newCDPSession(page);
    const {frameTree} = await session.send("Page.getFrameTree");
    const topFrame = frameTree.frame.id;
    session.on("Fetch.requestPaused", event => {
      const params = {requestId: event.requestId};
      const main = event.frameId === topFrame && event.resourceType === "Document";
      const location = event.responseHeaders?.find(header => header.name.toLowerCase() === "location")?.value;
      let command = "Fetch.continueRequest";
      try {
        const source = publicUrl(event.request.url);
        if (main) target = source;
        if ([301, 302, 303, 307, 308].includes(event.responseStatusCode) && location) {
          const next = redirectUrl(location, source);
          if (main) target = next;
        }
      } catch {
        if (main) unsafeRedirect = true;
        command = "Fetch.failRequest";
        params.errorReason = "BlockedByClient";
      }
      session.send(command, params).catch(() => {});
    });
    await session.send("Fetch.enable", {patterns: [{urlPattern: "*", requestStage: "Response"}]});

    let response;
    let documentVersion = 0;
    page.on("framenavigated", frame => { if (frame === page.mainFrame()) documentVersion++; });
    page.on("response", candidate => {
      const request = candidate.request();
      if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) return;
      if (candidate.status() < 300 || candidate.status() >= 400) {
        response = candidate;
        if(publicRead)trace.status=candidate.status();
      }
    });
    const loaded = await page.goto(initial.href, {timeout: 30000, waitUntil: "domcontentloaded"});
    response ||= loaded;
    await new Promise(resolve => setTimeout(resolve, 500));
    const wanted = normalize(expected || "");
    const deadline = Date.now() + 12000;
    let info;
    do {
      if (unsafeRedirect) throw new ResearchError("redirect");
      const version = documentVersion;
      const current = response;
      if (!current) throw new ResearchError("failed");
      const status = current.status();
      trace.status=status;
      if (status===429) {
        const value=current.headers()["retry-after"] || "";
        const delay=/^[0-9]+$/.test(value)?Number(value):Math.ceil((Date.parse(value)-Date.now())/1000);
        if (Number.isFinite(delay)) trace.retryAfterSeconds=Math.max(0,Math.min(86400,delay));
      }
      if (!/^(text\/[^;]+|application\/(?:[^;]+\+)?(?:json|xml)|image\/svg\+xml)(?:;|$)/i.test(current.headers()["content-type"] || ""))
        throw new ResearchError(pageError(status, "", "") || "empty");
      const content = await page.evaluate(renderedDocument);
      if(publicRead && (version!==documentVersion || current!==response))continue;
      if(publicRead){
        const candidate=publicUrl(content.url);
        redirectUrl(candidate.href,initial);
        if(candidate.origin!==new URL(current.url()).origin)throw new ResearchError("redirect");
        trace.finalUrl=candidate.href;
      }
      const failure = pageError(status, content.title, content.text, content.password, content.challenge);
      if (failure) throw new ResearchError(failure);
      const final = publicUrl(content.url);
      redirectUrl(final.href, initial);
      if (final.origin !== new URL(current.url()).origin) throw new ResearchError("redirect");
      trace.finalUrl=final.href;
      if (publicRead) {
        info=publicGoal(content,wanted);
        if(info.reason==="login"||info.reason==="player")throw new ResearchError(info.reason);
        if(info.reason==="ok")return {info:{http:status,text:info.text,url:final.href}};
        await new Promise(resolve=>setTimeout(resolve,300));
        continue;
      }
      info = {http: status, title: content.title.slice(0, 180), text: content.text.slice(0, 2500), url: final.href};
      if (!content.loading && content.text && (!wanted || normalize(content.title+" "+content.text).toLowerCase().includes(wanted.toLowerCase()))) {
        const png = await page.screenshot({timeout: 8000});
        if (!unsafeRedirect && version === documentVersion && response === current && page.url() === info.url) return {info, png};
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    } while (Date.now() < deadline);
    if(publicRead)throw new ResearchError(info?.reason||"empty");
    throw new ResearchError(info?.text ? (wanted ? "missing" : "timeout") : "empty");
  } catch (error) {
    if (unsafeRedirect) throw new ResearchError("redirect");
    const failure = gateway.failure(target);
    if (!(error instanceof ResearchError) && failure)
      throw new ResearchError(failure === "blocked" && target.href !== initial.href ? "redirect" : failure);
    throw error;
  } finally {
    try { await browser?.close(); } finally { await gateway.close(); }
  }
}

async function main([exe, proxy, url, out, expected]) {
  try {
    publicUrl(url);
    const {chromium} = require(require.resolve("playwright-core", {paths: [path.join(__dirname, "vendor/research"), __dirname]}));
    const {info, png} = await inspect({chromium, exe, proxy, url, expected});
    fs.writeFileSync(path.join(out, "page.png"), png);
    fs.writeFileSync(path.join(out, "page.json"), JSON.stringify(info, null, 2));
    fs.rmSync(path.join(out, "error.txt"), {force: true});
  } catch (error) {
    process.exitCode = 1;
    if (!out) return;
    try {
      for (const name of ["page.png", "page.json"]) fs.rmSync(path.join(out, name), {force: true});
      fs.writeFileSync(path.join(out, "error.txt"), errorCode(error));
    } catch {}
  }
}

async function readPublic() {
  const trace={};
  try {
    const {exe,proxy,url,expected}=JSON.parse(fs.readFileSync(0,"utf8"));
    const {chromium}=require(require.resolve("playwright-core",{paths:[path.join(__dirname,"vendor/research"),__dirname]}));
    const {info}=await inspect({chromium,exe,proxy,url,expected,publicRead:true,trace});
    process.stdout.write(JSON.stringify({...trace,reason:"ok",text:info.text}));
  } catch (e) { process.stdout.write(JSON.stringify({...trace,reason:errorCode(e)})); }
}
if (require.main===module) {
  if(process.argv[2]==="--public-read")readPublic();
  else main(process.argv.slice(2));
}
module.exports = {publicUrl, redirectUrl, proxyEndpoint, resolveHost, startGateway, errorCode, pageError, inspect, publicGoal, renderedDocument};
