// Use real Chromium networking. No Playwright routing or external IP service.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const dgram = require('node:dgram');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const executablePath = process.env.SWARMIT_TEST_BROWSER || chromium.executablePath();
const listen = async (server, port = 0) => {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
};
async function stop(server) {
  if (!server.listening) return;
  const closed = once(server, 'close');
  server.close();
  server.closeAllConnections();
  await closed;
}
function options(proxy, ipc) {
  const code = `
import json, polka, sys
polka.usage.PORT = int(sys.argv[2])
args = polka.browser_args('chrome', 'fixture', sys.argv[1], '')
print(json.dumps([args[2:-1], polka.network_args('http://offline.invalid:80', 'http://127.0.0.1:' + sys.argv[2])]))
`;
  return JSON.parse(execFileSync(process.env.SWARMIT_TEST_PYTHON || 'python',
    ['-c', code, proxy, String(ipc)], { cwd: path.resolve(__dirname, '../SwarmItBrowser') }));
}
async function checkWebRTC(page, port) {
  const candidates = await page.evaluate(async port => {
    const pc = new RTCPeerConnection({iceServers:[{urls:'stun:127.0.0.1:' + port}]});
    const found = [];
    pc.onicecandidate = event => { if (event.candidate) found.push(event.candidate.type); };
    try {
      pc.createDataChannel('probe');
      await pc.setLocalDescription(await pc.createOffer());
      await new Promise(resolve => setTimeout(resolve, 1500));
      return found;
    } finally {
      pc.close();
    }
  }, port);
  assert.deepEqual(candidates, [], 'Unexpected WebRTC candidates');
}
async function main() {
  const direct = [], requests = [], datagrams = [];
  const trap = http.createServer((req,res) => res.end('direct'));
  trap.on('connection', socket => { direct.push(socket.remoteAddress); socket.destroy(); });
  const udp = dgram.createSocket('udp4');
  udp.on('message', packet => datagrams.push(packet.length));
  const ipc = http.createServer((req,res) => res.end('local IPC'));
  const proxy = http.createServer((req,res) => {
    requests.push(req.url);
    res.writeHead(200, {'Content-Type':'text/html','Cache-Control':'no-store',Connection:'close'});
    res.end('proxied');
  });
  proxy.on('connect', (req,socket) => {
    requests.push('CONNECT ' + req.url);
    socket.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n');
  });
  let browser;
  try {
    const trapPort = await listen(trap);
    const ipcPort = await listen(ipc);
    const proxyPort = await listen(proxy);
    udp.bind(0, '127.0.0.1');
    await once(udp, 'listening');
    const upstream = 'http://127.0.0.1:' + proxyPort;
    const site = 'http://127.0.0.1:' + trapPort;
    const local = 'http://127.0.0.1:' + ipcPort;
    const [args, panelArgs] = options(upstream, ipcPort);
    browser = await chromium.launch({executablePath, args});
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    async function read(url, expected) {
      await page.goto(url);
      assert.equal(await page.textContent('body'), expected);
    }
    await read(local, 'local IPC');
    await read(site + '/through-proxy', 'proxied');
    assert.ok(requests.includes(site + '/through-proxy'));
    await checkWebRTC(page, udp.address().port);
    await read('http://only-proxy.example.test/remote-dns', 'proxied');
    await read('http://localhost:' + trapPort + '/implicit', 'proxied');
    await read('http://[::1]:' + trapPort + '/ipv6', 'proxied');
    async function fails(url, expected) {
      const failed = await browser.newPage();
      try { await assert.rejects(failed.goto(url, {timeout:5000}), expected); }
      finally { await failed.close(); }
    }
    await fails('https://127.0.0.1:' + trapPort + '/tls', /ERR_/);
    assert.ok(requests.includes('CONNECT 127.0.0.1:' + trapPort));
    await stop(proxy);
    for (let i = 0; i < 5; i++)
      await fails(site + '/down-' + i, /ERR_PROXY_CONNECTION_FAILED/);
    await read(local, 'local IPC');
    await listen(proxy, proxyPort);
    await read(site + '/restored', 'proxied');
    await browser.close();
    browser = await chromium.launch({executablePath, args:panelArgs});
    const manager = await browser.newPage();
    await manager.goto(local);
    assert.equal(await manager.textContent('body'), 'local IPC');
    await assert.rejects(manager.goto(site), /ERR_PROXY_CONNECTION_FAILED/);
    assert.deepEqual(datagrams, [], 'WebRTC sent a direct packet');
    assert.deepEqual(direct, [], 'Direct TCP connection to the origin');
    console.log('Proxy OK: HTTP, CONNECT, IPv6, WebRTC, 5 outages, recovery and local IPC. No direct TCP or STUN.');
  } finally {
    if (browser) await browser.close();
    udp.close();
    await Promise.all([trap, ipc, proxy].map(stop));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
