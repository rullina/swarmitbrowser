const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const origin = 'https://qa.invalid';
const output = path.join(__dirname, 'output');

async function open(browser, workspace, profile) {
  const context = await chromium.launchPersistentContext(path.join(workspace, profile), {
    executablePath: browser,
    headless: true,
    args: ['--proxy-server=http://127.0.0.1:1'],
    env: {...process.env, TEMP: workspace, TMP: workspace,
      LOCALAPPDATA: workspace, APPDATA: workspace, USERPROFILE: workspace},
    serviceWorkers: 'block'
  });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.fulfill({contentType: 'text/html', body: '<title>SwarmIt QA</title>'})
      : route.abort());
    const page = context.pages()[0];
    await page.goto(origin);
    return {context, page};
  } catch (error) {
    await context.close();
    throw error;
  }
}

async function check(browser, workspace) {
  const read = page => page.evaluate(() => localStorage.getItem('qa-profile'));
  const write = (page, value) => page.evaluate(value => localStorage.setItem('qa-profile', value), value);
  const alpha = await open(browser, workspace, 'alpha');
  try {
    const beta = await open(browser, workspace, 'beta');
    try {
      await write(alpha.page, 'alpha');
      assert.equal(await read(beta.page), null);
      await write(beta.page, 'beta');
      assert.equal(await read(alpha.page), 'alpha');
    } finally {
      await beta.context.close();
    }
  } finally {
    await alpha.context.close();
  }
  for (const profile of ['beta', 'alpha']) {
    const reopened = await open(browser, workspace, profile);
    try {
      assert.equal(await read(reopened.page), profile);
    } finally {
      await reopened.context.close();
    }
  }
}

async function main() {
  const browser = fs.realpathSync(process.argv[2]);
  assert.match(browser, /^D:\\/i, 'Укажите Chromium из чистой сборки на D:');
  fs.mkdirSync(output, {recursive: true});
  const workspaceRoot = fs.realpathSync(output);
  assert.match(workspaceRoot, /^D:\\/i, 'Запускайте QA из worktree на D:');
  const workspace = fs.mkdtempSync(path.join(workspaceRoot, 'qa-browser-'));
  try {
    await check(browser, workspace);
    console.log('Chromium сохранил разные значения localStorage двух профилей одного сайта после перезапуска');
  } finally {
    assert.equal(path.dirname(fs.realpathSync(workspace)), workspaceRoot);
    fs.rmSync(workspace, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
