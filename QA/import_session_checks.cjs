const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require('playwright');

const executablePath = process.env.SWARMIT_TEST_BROWSER || chromium.executablePath();
const accounts = new Map([['first@example.test', 'fixture-first'], ['second@example.test', 'fixture-second']]);

function signInSite(req, res) {
  const user = Array.from(accounts.keys()).find(email => req.headers.cookie === 'session=' + encodeURIComponent(email));
  if (req.method === 'POST') {
    let raw = '';
    req.setEncoding('utf8').on('data', data => { raw += data; }).on('end', () => {
      const form = new URLSearchParams(raw);
      const email = form.get('email');
      if (!accounts.has(email) || accounts.get(email) !== form.get('password')) {
        res.writeHead(403).end('Sign-in failed');
        return;
      }
      res.writeHead(303, {
        'Set-Cookie': 'session=' + encodeURIComponent(email) + '; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax',
        Location: '/auth/login',
      }).end();
    });
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(user
      ? '<p id="account">' + user + '</p>'
      : '<form method="post"><label>Email<input name="email"></label>' +
        '<label>Password<input name="password" type="password"></label><button>Sign in</button></form>');
  }
}

const python = process.env.SWARMIT_TEST_PYTHON || 'python';
const helper = path.join(__dirname, 'import_session_panel.py');
async function startPanel(root, login, previous = false) {
  const proc = spawn(python, [helper, ...(previous ? ['--previous'] : []), root, executablePath, login],
    { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = readline.createInterface({ input: proc.stdout });
  const exited = once(proc, 'exit');
  const ready = await Promise.race([
    once(lines, 'line').then(([line]) => JSON.parse(line)),
    exited.then(([code]) => { throw new Error('Manager exited before startup (' + code + ')'); }),
  ]);
  return {
    url: ready.url,
    close: async () => {
      proc.stdin.end();
      const [code] = await exited;
      assert.equal(code, 0, 'Manager exited cleanly');
    },
  };
}

async function browserPort(file) {
  for (let i = 0; i < 100; i++) {
    try {
      const port = Number((await fs.readFile(file, 'utf8')).split('\n')[0]);
      if (port > 0) return port;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await delay(100);
  }
  throw new Error('Profile browser did not start');
}

async function checkProfile(manager, root, profile, email, password, firstRun) {
  const row = manager.locator('.drow').filter({ has: manager.getByText(profile.name, { exact: true }) });
  await row.getByRole('button', { name: 'Запустить ' + profile.name }).click();
  // The running state confirms the launcher removed the previous debug port file.
  await row.getByRole('button', { name: 'Остановить ' + profile.name }).waitFor();
  const activePort = path.join(root, 'profiles', profile.id, 'DevToolsActivePort');
  const port = await browserPort(activePort);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
  try {
    const [context] = browser.contexts();
    const [page] = context.pages();
    page.setDefaultTimeout(8000);
    if (firstRun) {
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Sign in' }).click();
    }
    await page.locator('#account').waitFor();
    assert.equal(await page.locator('#account').textContent(), email);
  } finally {
    const stopped = once(browser, 'disconnected');
    const session = await browser.newBrowserCDPSession();
    await session.send('Browser.close').catch(error => {
      if (browser.isConnected()) throw error;
    });
    await stopped;
    await manager.waitForFunction(async id => {
      const { profiles } = await request('list');
      return profiles.some(current => current.id === id && !current.running);
    }, profile.id, { polling: 200 });
  }
}

async function main() {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'swarmit-session-check-'));
  let root = path.join(base, 'old', 'profiles');
  const login = 'http://session.example.test/auth/login';
  let signIns = 0;
  const site = http.createServer((req, res) => {
    if (req.url !== login) return res.writeHead(404).end();
    if (req.method === 'POST') signIns++;
    signInSite(req, res);
  }).listen(0, '127.0.0.1');
  site.on('connect', (_, socket) => socket.destroy());
  await once(site, 'listening');
  const proxy = 'http://127.0.0.1:' + site.address().port;
  let panel, manager;
  try {
    panel = await startPanel(root, login, true);
    manager = await chromium.launch({ executablePath });
    const page = await manager.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(panel.url);
    await page.waitForFunction(() => state.browsers.includes('Chrome'));
    // Create the shared template via the same local command used by the form.
    await page.evaluate(proxy => request('create', {
      name: 'Template for import', engine: 'Chrome', proxy,
      github_template: true, init_site: 'github.com', init_login: 'template-user', init_password: 'fixture',
    }), proxy);
    await page.evaluate(() => refresh(true));
    const [template] = await page.evaluate(() => state.profiles);
    await page.locator('#bulkImportBtn').click();
    await page.locator('#bulkAccountTemplate').click();
    await page.locator('#accountTemplateChoice').selectOption(template.id);
    await page.locator('#applyAccountTemplate').click();
    await page.locator('#bulkText').fill(Array.from(accounts, entry => entry.join(':')).join('\n'));
    await page.locator('#bulkSubmit').click();
    await page.locator('#bulkDialog').waitFor({state: 'hidden'});
    await page.waitForFunction(() => state.profiles.filter(profile => !profile.archived).length === 2);
    const profiles = (await page.evaluate(() => state.profiles.filter(profile => !profile.archived)))
      .sort((a, b) => a.number - b.number);
    const users = Array.from(accounts);
    for (const [i, profile] of profiles.entries()) {
      const data = await page.evaluate(async id => {
        const { credentials } = await request('cred_list', { id });
        const chat = credentials.find(credential => credential.site === 'chatgpt.com');
        const { password } = await request('cred_reveal', { id, cred_id: chat.id });
        return { github: credentials.filter(c => c.site === 'github.com').map(c => c.login),
          chat: credentials.filter(c => c.site === 'chatgpt.com').map(c => c.login), password };
      }, profile.id);
      assert.equal(profile.github_workspace, template.id);
      assert.deepEqual(data, { github: [], chat: [users[i][0]], password: users[i][1] });
      await checkProfile(page, root, profile, ...users[i], true);
    }
    await manager.close();
    manager = null;
    await panel.close();
    panel = null;
    execFileSync(python, [helper, '--upgrade', base], { stdio: 'inherit' });
    root = path.join(base, 'installed', 'profiles');
    panel = await startPanel(root, login);
    manager = await chromium.launch({ executablePath });
    const reopened = await manager.newPage();
    reopened.setDefaultTimeout(8000);
    await reopened.goto(panel.url);
    for (const [i, profile] of profiles.entries()) {
      await checkProfile(reopened, root, profile, ...users[i], false);
    }
    assert.equal(signIns, 2, 'Exactly one login per account including migration and restore');
    console.log('Both isolated Chromium sessions survived portable migration, backup and restore through the HTTP proxy.');
  } finally {
    if (manager) await manager.close();
    if (panel) await panel.close();
    await new Promise(resolve => site.close(resolve));
    await fs.rm(base, { recursive: true, force: true, maxRetries: 3 });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
