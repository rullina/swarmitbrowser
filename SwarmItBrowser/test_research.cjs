"use strict";

const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const {EventEmitter, once} = require("node:events");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const test = require("node:test");
const {publicUrl, redirectUrl, proxyEndpoint, resolveHost, startGateway, errorCode, pageError, inspect} = require("./research.cjs");

test("public URL policy handles canonical addresses, credentials and redirects", () => {
  assert.equal(publicUrl("https://EXAMPLE.com?q=one#part").href, "https://example.com/?q=one#part");
  assert.equal(publicUrl("http://[2606:4700:4700::1111]:8080/").port, "8080");
  assert.equal(redirectUrl("/next", "http://example.com/").href, "http://example.com/next");
  assert.equal(redirectUrl("https://example.net/", "http://example.com/").href, "https://example.net/");
  for (const target of ["file:///synthetic", "data:text/plain,synthetic", "http://user:pw@example.com/",
    "http://localhost/", "http://printer.local/", "http://metadata.google.internal/", "http://home.arpa/",
    "http://127.1/", "http://2130706433/", "http://0x7f000001/", "http://192.168.1.10/", "http://100.64.2.2/",
    "http://169.254.169.254/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://[fc00::1]/",
    "http://[64:ff9b::7f00:1]/", "http://[2002:7f00:1::]/", "http://[2001:db8::1]/"]) {
    assert.throws(() => publicUrl(target), /^Error: blocked$/, target);
    assert.throws(() => redirectUrl(target, "http://example.com/"), /^Error: redirect$/, target);
  }
  assert.throws(() => redirectUrl("http://example.net/", "https://example.com/"), /^Error: redirect$/);
  assert.deepEqual(proxyEndpoint("http://127.0.0.1:80"), {host: "127.0.0.1", port: 80, protocol: "http:"});
  assert.deepEqual(proxyEndpoint("https://proxy.example:443"), {host: "proxy.example", port: 443, protocol: "https:"});
  assert.deepEqual(proxyEndpoint("socks5://127.0.0.1:1080"), {host: "127.0.0.1", port: 1080, protocol: "socks5:"});
  assert.throws(() => proxyEndpoint("socks5://user:secret@127.0.0.1:1080"), /^Error: blocked$/);
});

test("DNS policy rejects any non-public answer and distinguishes absent results", async () => {
  const publicRecords = [{type: 1, data: "1.2.3.4"}, {type: 28, data: "2606:4700:4700::1111"}];
  const replies = records => async (_, type) => ({Status: 0, Answer: records.filter(record => record.type === type)});
  assert.deepEqual(await resolveHost("example.com", replies(publicRecords)), publicRecords.map(record => record.data));
  await assert.rejects(resolveHost("example.com", replies([...publicRecords, {type: 1, data: "10.1.2.3"}])), /blocked/);
  await assert.rejects(resolveHost("example.com", async () => ({Status: 3})), /dns/);
  await assert.rejects(resolveHost("example.com", async () => ({Status: 0, TC: true})), /dns/);
  await assert.rejects(resolveHost("example.com", async () => ({Status: 2})), /dns/);
});

async function openTunnel(endpoint, host, accepted) {
  const sock = net.connect(Number(new URL(endpoint).port), "127.0.0.1");
  try {
    await once(sock, "connect");
    sock.write(Buffer.from([5, 1, 0]));
    assert.deepEqual((await once(sock, "data"))[0], Buffer.from([5, 0]));
    const reply = once(sock, "data");
    sock.write(Buffer.concat([Buffer.from([5, 1, 0, 3, host.length]), Buffer.from(host), Buffer.from([1, 187])]));
    assert.equal((await reply)[0][1], accepted ? 0 : 1);
    if (accepted) {
      const echo = once(sock, "data");
      sock.write("synthetic");
      assert.equal((await echo)[0].toString(), "synthetic");
    }
  } finally { sock.destroy(); }
}

test("gateway sends a pinned public IP to the selected proxy and rejects private destinations", async () => {
  const destinations = [];
  const upstream = http.createServer();
  upstream.on("connect", (request, socket) => {
    destinations.push(request.url);
    socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    socket.on("data", bytes => socket.write(bytes));
    socket.on("end", () => socket.end());
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const queries = [];
  const gateway = await startGateway(proxyEndpoint(`http://127.0.0.1:${upstream.address().port}`), async (host, type) => {
    queries.push([host, type]);
    return {Status: 0, Answer: type === 1 ? [{type, data: host === "example.net" ? "10.1.2.3" : "1.2.3.4"}] : []};
  });

  try {
    await openTunnel(gateway.endpoint, "example.com", true);
    await openTunnel(gateway.endpoint, "example.com", true);
    await openTunnel(gateway.endpoint, "example.net", false);
    await openTunnel(gateway.endpoint, "127.0.0.1", false);
    assert.deepEqual(destinations, ["1.2.3.4:443", "1.2.3.4:443"]);
    assert.deepEqual(queries, [["example.com", 1], ["example.com", 28], ["example.net", 1], ["example.net", 28]]);
    assert.equal(gateway.failure(new URL("https://example.net/")), "blocked");
  } finally {
    await gateway.close();
    const closed = once(upstream, "close");
    upstream.close();
    await closed;
  }
});

test("gateway passes a numeric IPv6 target through the loopback SOCKS relay", async () => {
  const commands = [];
  const upstream = net.createServer(socket => {
    socket.once("data", greeting => {
      commands.push(greeting.toString("hex"));
      socket.write(Buffer.from([5, 0]));
      socket.once("data", destination => {
        commands.push(destination.toString("hex"));
        socket.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]));
        socket.pipe(socket);
      });
    });
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const gateway = await startGateway(proxyEndpoint(`socks5://127.0.0.1:${upstream.address().port}`), async () => {
    throw new Error("IP literals need no DNS");
  });
  try {
    await openTunnel(gateway.endpoint, "2606:4700:4700::1111", true);
    assert.deepEqual(commands, ["050100", "050100042606470047000000000000000000111101bb"]);
  } finally {
    await gateway.close();
    const closed = once(upstream, "close");
    upstream.close();
    await closed;
  }
});

test("classifies access barriers and transport errors without returning diagnostics", () => {
  assert.equal(pageError(429, "", ""), "limited");
  assert.equal(pageError(403, "Just a moment…", ""), "captcha");
  assert.equal(pageError(200, "CAPTCHA - Example", "An article about CAPTCHAs"), null);
  assert.equal(pageError(200, "Вход", "", true), "login");
  assert.equal(pageError(401, "", ""), "login");
  assert.equal(pageError(451, "", ""), "blocked");
  assert.equal(pageError(502, "", ""), "failed");
  assert.equal(errorCode(Error("net::ERR_CERT_AUTHORITY_INVALID at synthetic URL")), "tls");
  assert.equal(errorCode(Error("net::ERR_NAME_NOT_RESOLVED")), "dns");
  assert.equal(errorCode(Error("net::ERR_TIMED_OUT")), "timeout");
  assert.equal(errorCode(Error("net::ERR_TOO_MANY_REDIRECTS")), "redirect");
});

test("isolates the browser, follows a safe redirect and returns the matching final document", async () => {
  const final = "https://example.net/final";
  const page = new EventEmitter();
  const frame = {};
  frame.page = () => page;
  page.mainFrame = () => frame;
  page.url = () => final;
  const session = new EventEmitter();
  const requests = [];
  session.send = async (command, params) => {
    requests.push([command, params]);
    return {frameTree: {frame: {id: "main"}}};
  };
  const navigationRequest = {isNavigationRequest: () => true, frame: () => frame};
  page.goto = async url => {
    session.emit("Fetch.requestPaused", {frameId: "main", resourceType: "Document", requestId: "1",
      request: {url}, responseStatusCode: 302, responseHeaders: [{name: "Location", value: final}]});
    page.emit("response", {status: () => 200, headers: () => ({"content-type": "text/html; charset=UTF-8"}),
      url: () => final, request: () => navigationRequest});
    page.emit("framenavigated", frame);
  };
  page.evaluate = async () => ({title: "Final", text: "x".repeat(2501) + "café\nheading", url: final});
  page.screenshot = async () => Buffer.from("synthetic screenshot");
  let httpRoute;
  let closed = false;
  const chromium = {async launch(options) {
    assert.ok(options.headless && options.chromiumSandbox);
    assert.match(options.proxy.server, /^socks5:\/\/127\.0\.0\.1:\d+$/);
    assert.ok(options.args.includes("--proxy-bypass-list=<-loopback>"));
    assert.ok(options.args.every(arg => !arg.includes("remote-debugging-port")));
    return {async newContext(context) {
      assert.equal(context.serviceWorkers, "block");
      assert.equal(context.acceptDownloads, false);
      return {newPage: async () => page, route: async (_, handler) => { httpRoute = handler; },
        routeWebSocket: async () => {}, newCDPSession: async () => session};
    }, close: async () => { closed = true; }};
  }};
  const {info, png} = await inspect({chromium, exe: "synthetic", proxy: "socks5://127.0.0.1:1",
    url: "http://example.com/", expected: "cafe\u0301 heading"});
  assert.deepEqual(info, {http: 200, title: "Final", text: "x".repeat(2500), url: final});
  assert.equal(png.toString(), "synthetic screenshot");
  assert.ok(requests.some(([command, params]) => command === "Fetch.continueRequest" && params.requestId === "1"));
  assert.equal(closed, true);

  for (const [url, method, action] of [["https://assets.example.com/logo.png", "GET", "accepted"],
    ["https://example.com/form", "POST", "aborted"], ["http://127.0.0.1:85/", "GET", "aborted"]]) {
    const outcome = await httpRoute({request: () => ({url: () => url, method: () => method, isNavigationRequest: () => false}),
      continue: () => "accepted", abort: () => "aborted"});
    assert.equal(outcome, action);
  }
});

test("CLI failure writes only the allowed code", () => {
  const out = fs.mkdtempSync(path.join(__dirname, "research-test-"));
  try {
    const child = spawnSync(process.execPath, [path.join(__dirname, "research.cjs"), "synthetic",
      "socks5://127.0.0.1:1", "http://127.0.0.1/", out], {encoding: "utf8"});
    assert.equal(child.status, 1);
    assert.equal(child.stdout + child.stderr, "");
    assert.deepEqual(fs.readdirSync(out), ["error.txt"]);
    assert.equal(fs.readFileSync(path.join(out, "error.txt"), "utf8"), "blocked");
  } finally {
    fs.rmSync(path.join(out, "error.txt"), {force: true});
    fs.rmdirSync(out);
  }
});

test("public reads distinguish incomplete pages, sign-in and the requested article",()=>{
  const {publicGoal}=require("./research.cjs");
  const goal=(text,extra={},query="")=>publicGoal({url:"https://example.org/",title:"Fixture",text,...extra},query);
  const target="Цель проверки. ".repeat(15);
  assert.equal(goal("Загружается…"+"\u200b".repeat(100)).reason,"empty");
  assert.equal(goal("Ошибка настройки видеопроигрывателя 153 "+target).reason,"player");
  assert.equal(goal(target,{url:"https://example.org/login"}).reason,"login");
  assert.equal(goal(target,{password:true}).reason,"login");
  assert.equal(goal(target,{password:true,publicArticle:true},"Цель проверки").reason,"ok");
  assert.equal(goal(target,{},"нет фразы").reason,"missing");
  assert.ok(goal("x".repeat(6000)+target,{},"Цель проверки").text.includes("Цель проверки"));
});
