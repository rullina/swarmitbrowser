const assert = require('node:assert/strict');
const {createHmac, randomUUID, timingSafeEqual} = require('node:crypto');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');

// Set SWARMIT_TEST_BROWSER to the local Chromium executable and NODE_PATH to
// QA's installed dependencies. An optional argument selects the worker source.
const host = '127.0.0.1';
const port = 38759;
const endpoint = `http://${host}:${port}/navigation`;
const defaultEndpoint = `http://${host}:38749/navigation`;
const activeFixture = {url: 'https://example.net/qa-active', text: 'qa-original-tab-private'};
const jobs = [
  {id: 'first', url: 'https://example.com/qa-first', text: 'qa-first-page-private'},
  {id: 'second', url: 'http://example.org/qa-second', upgradedUrl: 'https://example.org/qa-second',
    text: 'qa-second-page-private'}
];

function controller(binding) {
  const key = createHmac('sha256', binding).update('SwarmIt navigation v1').digest();
  const mac = value => createHmac('sha256', key).update(value).digest();
  const nonces = new Set();
  let pending;
  let failure;
  let extensionId;

  const server = http.createServer(async (request, response) => {
    try {
      assert.equal(request.method, 'POST');
      assert.equal(request.url, '/navigation');
      assert.equal(request.headers.host, `${host}:${port}`);
      assert.equal(request.headers['content-type'], 'application/json');
      request.setEncoding('utf8');
      let body = '';
      for await (const chunk of request) body += chunk;
      const [message, signature] = JSON.parse(body);
      const actualMac = Buffer.from(signature, 'base64');
      const expectedMac = mac(message);
      assert.ok(actualMac.length === expectedMac.length && timingSafeEqual(actualMac, expectedMac),
        'Invalid poll signature');
      const poll = JSON.parse(message);
      assert.equal(poll.length, 5);
      const [ext, nonce, job, status, blob] = poll;
      assert.equal(blob, '', 'A read-disabled poll carried a result payload');
      assert.match(ext, /^[a-p]{32}$/);
      extensionId ??= ext;
      assert.equal(ext, extensionId);
      assert.equal(request.headers.origin, `chrome-extension://${ext}`);
      assert.match(nonce, /^[0-9a-f-]{36}$/);
      assert.ok(!nonces.has(nonce), 'Reused poll nonce');
      nonces.add(nonce);
      for (const value of [binding, activeFixture.text, ...jobs.map(fixture => fixture.text)]) {
        assert.ok(!message.includes(value), 'Poll exposed the binding or fixture content');
      }

      let command = [nonce, '', '', '', false, false];
      if (pending && !pending.sent) {
        pending.sent = true;
        command = [nonce, pending.id, pending.url, '', false, false];
      } else if (pending && job === pending.id) {
        pending.status = status;
      }
      const reply = JSON.stringify(command);
      response.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
      response.end(JSON.stringify([reply, mac(`reply:${reply}`).toString('base64')]));
    } catch (error) {
      failure ??= error;
      response.writeHead(403).end();
    }
  });

  return {
    server,
    async run(job) {
      pending = {...job, sent: false, status: ''};
      const deadline = Date.now() + 20_000;
      while (Date.now() < deadline) {
        if (failure) throw failure;
        if (pending.status === 'done') return;
        assert.ok(['', 'opening', 'opened'].includes(pending.status),
          `${job.id} reported ${pending.status}`);
        await delay(100);
      }
      assert.fail(`${job.id} did not finish. Last status: ${pending.status || '(none)'}, ` +
        `command sent: ${pending.sent}, authenticated polls: ${nonces.size}`);
    }
  };
}

async function prepareExtension(workspace, source, binding) {
  const directory = path.join(workspace, 'extension');
  await fs.mkdir(directory);
  const script = await fs.readFile(source, 'utf8');
  const segments = script.split(defaultEndpoint);
  assert.equal(segments.length, 2, 'Expected one navigation endpoint in the worker');
  await fs.writeFile(path.join(directory, 'navigation.js'),
    `const LOCAL_BINDING = ${JSON.stringify(binding)};\n${segments.join(endpoint)}`);
  await fs.writeFile(path.join(directory, 'manifest.json'), JSON.stringify({
    manifest_version: 3,
    name: 'SwarmIt background QA',
    version: '1.0.0',
    background: {service_worker: 'navigation.js'},
    permissions: ['alarms', 'webNavigation', 'scripting', 'webRequest', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['http://*/*', 'https://*/*']
  }));
  return directory;
}

async function check(context, control) {
  const fixtures = new Map();
  for (const fixture of [activeFixture, ...jobs]) {
    fixtures.set(fixture.url, fixture);
    if (fixture.upgradedUrl) fixtures.set(fixture.upgradedUrl, fixture);
  }
  const navigations = [];
  const documents = [];
  await context.exposeBinding('reportFixtureDom', ({frame}, text) => {
    documents.push({url: frame.url(), text});
  });
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (url === endpoint) return route.continue();
    const fixture = fixtures.get(url);
    if (!fixture || !route.request().isNavigationRequest()) return route.abort();
    navigations.push({url, fixture});
    await route.fulfill({
      contentType: 'text/html',
      body: `<title>SwarmIt QA</title><main><h1>${fixture.text}</h1></main>` +
        `<script>reportFixtureDom(document.querySelector('main > h1').textContent)</script>`
    });
  });

  const original = context.pages()[0];
  await original.goto(activeFixture.url);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', {timeout: 10_000});
  const initial = await worker.evaluate(async () => {
    globalThis.qaEvents = {created: [], activated: [], removed: []};
    chrome.tabs.onCreated.addListener(tab => globalThis.qaEvents.created.push(tab));
    chrome.tabs.onActivated.addListener(({tabId}) => globalThis.qaEvents.activated.push(tabId));
    chrome.tabs.onRemoved.addListener(tabId => globalThis.qaEvents.removed.push(tabId));
    return chrome.tabs.query({active: true});
  });
  assert.equal(initial.length, 1);
  assert.equal(initial[0].url, activeFixture.url);

  for (const [index, job] of jobs.entries()) {
    await control.run(job);
    const navigation = navigations[index + 1];
    assert.equal(navigation?.fixture, job);
    assert.ok(documents.some(document => document.url === navigation.url && document.text === job.text),
      `Missing DOM evidence for ${job.id}`);
    const {tabs, events} = await worker.evaluate(async count => {
      const events = globalThis.qaEvents;
      const deadline = Date.now() + 3000;
      while (events.removed.length < count && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return {tabs: await chrome.tabs.query({}), events};
    }, index + 1);
    assert.deepEqual(tabs.map(tab => [tab.id, tab.active]), [[initial[0].id, true]]);
    assert.ok(events.activated.every(id => id === initial[0].id), 'A background tab became active');
    assert.equal(events.created.length, index + 1);
    const target = events.created[index];
    assert.equal(target.windowId, initial[0].windowId);
    assert.equal(target.active, false);
    assert.deepEqual(events.removed, events.created.map(tab => tab.id));
  }

  assert.equal(original.url(), activeFixture.url);
  assert.equal(await original.locator('main > h1').textContent({timeout: 5000}), activeFixture.text);
  assert.deepEqual(navigations.map(navigation => navigation.fixture), [activeFixture, ...jobs]);
}

async function main() {
  assert.ok(process.env.SWARMIT_TEST_BROWSER, 'Set SWARMIT_TEST_BROWSER to a Chromium executable on D:');
  const browser = await fs.realpath(process.env.SWARMIT_TEST_BROWSER);
  const root = await fs.realpath(path.resolve(__dirname, '..'));
  const source = await fs.realpath(process.argv[2] ?? path.join(root, 'SwarmItBrowser', 'navigation.js'));
  for (const location of [browser, root, source]) assert.match(location, /^D:\\/i);
  const workspace = await fs.mkdtemp(path.join(root, 'qa-web-background-'));
  const binding = randomUUID();
  const control = controller(binding);
  let context;
  try {
    const directory = await prepareExtension(workspace, source, binding);
    await new Promise((resolve, reject) => {
      control.server.once('error', reject);
      control.server.listen(port, host, resolve);
    });
    context = await chromium.launchPersistentContext(path.join(workspace, 'profile'), {
      executablePath: browser,
      headless: true,
      args: [
        `--disable-extensions-except=${directory}`,
        `--load-extension=${directory}`,
        '--proxy-server=http://127.0.0.1:1'
      ],
      env: {...process.env, TEMP: workspace, TMP: workspace, LOCALAPPDATA: workspace,
        APPDATA: workspace, USERPROFILE: workspace},
      timeout: 15_000
    });
    await check(context, control);
  } finally {
    try {
      if (context) await context.close();
    } finally {
      if (control.server.listening) {
        await new Promise(resolve => {
          control.server.close(resolve);
          control.server.closeAllConnections();
        });
      }
      assert.equal(path.dirname(await fs.realpath(workspace)), root);
      await fs.rm(workspace, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
    }
  }
  console.log('PASS: two signed background jobs loaded mocked pages and preserved the active tab');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
