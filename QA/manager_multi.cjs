// Run the staged manager on loopback with an empty, disposable profile store.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const path = require('node:path');
const readline = require('node:readline');
const {chromium} = require('playwright');

const fixture = `
import sys, threading
from pathlib import Path
from tempfile import TemporaryDirectory
from polka import Panel, Profiles
import proxy_book

proxy_book.adapters = lambda: {"test-adapter": "Wi-Fi"}

with TemporaryDirectory() as root:
    store = Profiles(Path(root), {"Chromium": "fixture"})
    store.receiver = True  # Allow local extension preparation without opening a receiver.
    with Panel(store) as panel:
        thread = threading.Thread(target=panel.serve_forever, daemon=True)
        thread.start()
        print(panel.origin + "/#" + panel.key, flush=True)
        sys.stdin.read()
        panel.shutdown()
        thread.join()
`;

async function run() {
  const panel = spawn(process.env.SWARMIT_TEST_PYTHON || 'python', ['-B', '-c', fixture], {
    cwd: path.join(__dirname, 'output/browser-source'), stdio: ['pipe', 'pipe', 'inherit']
  });
  const exited = once(panel, 'exit');
  const lines = readline.createInterface({input:panel.stdout});
  let browser;
  try {
    const [url] = await Promise.race([
      once(lines, 'line'), exited.then(() => { throw Error('Multi manager failed to start'); })
    ]);
    browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
    const page = await browser.newPage({viewport:{width:1920,height:1080}});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin
      ? route.continue() : route.abort());
    await page.goto(url);
    await page.waitForSelector('#firstProxy');
    await page.keyboard.press('n');
    await page.waitForSelector('#proxyEditor[open]');
    await page.keyboard.press('Escape');
    await page.click('#firstProxy');
    await page.fill('#proxyLabel', 'Fixture');
    await page.fill('#proxyInput', '127.0.0.1:9');
    assert.equal(await page.inputValue('#proxyAdapter'), '');
    await page.selectOption('#proxyAdapter', {label:'Wi-Fi'});
    await page.click('#proxySubmit');
    await page.waitForSelector('#editor[open]');
    assert.equal(await page.inputValue('#endpoint'), '127.0.0.1:9');
    assert.equal(await page.inputValue('#initSite'), 'github.com');
    await page.fill('#name', 'GitHub fixture');
    await page.click('#save');
    await page.waitForSelector('#rows .template-use');
    await page.click('[data-tab="all"]');
    await page.click('#first');
    assert.equal(await page.inputValue('#profileAccountTemplateId'), '');
    await page.keyboard.press('Escape');
    await page.click('#firstTemplate');
    assert.match(await page.inputValue('#profileAccountTemplateId'), /^[a-f0-9]{32}$/);
    assert.equal(await page.inputValue('#endpoint'), '127.0.0.1:9');
    assert.equal(await page.inputValue('#home'), 'https://chatgpt.com/');
    await page.fill('#name', 'Multi fixture');
    await page.click('#save');
    await page.waitForSelector('#openBrowser:enabled');
    assert.equal(await page.locator('#openGroups,#dashboard,#hudPool,#usageForm,#otherForm,#reloadOpt').count(), 0);
    assert.doesNotMatch(await page.locator('body').textContent(), /Codex|Оркестратор|Мост чатов|Лимиты GPT/i);
    await page.click('#rows [title="Настройки профиля"]');
    assert.equal(await page.inputValue('#home'), 'https://chatgpt.com/');
    await page.keyboard.press('Escape');
    await page.click('#rows .allowance');
    await page.waitForSelector('#addonHealth');
    await page.click('#prepare');
    await page.waitForSelector('#addonPath');
    assert.match(await page.inputValue('#addonPath'), /usage-addon[/\\][a-f0-9]{32}$/);
    await page.keyboard.press('Escape');
    await page.click('[data-tab="proxies"]');
    await page.click('#bookRows [title="Изменить"]');
    assert.equal(await page.inputValue('#proxyAdapter'), 'test-adapter');
    assert.deepEqual(errors, []);
    console.log('Multi manager OK: ChatGPT home, board, extension setup, no groups or quotas');
  } finally {
    panel.stdin.end();
    if (browser) await browser.close();
    assert.equal((await exited)[0], 0);
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
