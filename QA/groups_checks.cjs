// Drive two independent WebView2 shells. Relay state commits between the pages
// explicitly so another window can change the grid while a dialog is open.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {openLocal} = require('./local_page.cjs');

async function check(browser) {
  const errors = [];
  const pages = await Promise.all([0, 1].map(async () => {
    const page = await browser.newPage({viewport: {width: 1600, height: 900}});
    page.setDefaultTimeout(4000);
    page.on('pageerror', err => errors.push(err.message));
    await page.addInitScript(() => {
      window.changes = [];
      window.chrome.webview = {
        addEventListener(event, callback) {
          window.sync = data => callback({data});
        },
        postMessage(message) {
          if (message.type === 'state') window.changes.push(structuredClone(message));
        }
      };
    });
    await openLocal(page, 'desk.html');
    return page;
  }));
  const [left, right] = pages;
  const profiles = Array.from({length: 12}, (_, i) => ({
    id: String(i), name: 'Чат ' + i, character: 'Чат ' + i, role: 'Редактор',
    photo: 'logo.svg', group: i < 6 ? 0 : 1, place: i === 1 ? 0 : i % 6 + 1,
    open: i !== 1, started: i !== 1, service: 'ChatGPT', node: '', state: 'idle'
  }));
  const state = {type: 'sync', version: 0, profiles, styles: ['six','six'], custom: []};
  async function broadcast() {
    await Promise.all(pages.map((page, group) =>
      page.evaluate(data => window.sync(data), {...state, group})));
  }
  async function commit(page) {
    const changes = await page.evaluate(() => window.changes.splice(0));
    assert.equal(changes.length, 1);
    const [change] = changes;
    assert.equal(change.version, state.version);
    for (const row of change.profiles) Object.assign(profiles[Number(row.id)], row);
    state.version++;
    await broadcast();
  }
  async function noChange(page) {
    assert.equal(await page.evaluate(() => window.changes.length), 0,
      'A stale dialog must not overwrite the latest seat assignment');
  }
  const card = (page, id) => page.locator('article[data-id="' + id + '"]');
  const move = (page, id) => card(page, id).locator('[title^="В группу"]').click();
  const dragToGroup = (page, id) => card(page, id).locator('.tab').dragTo(page.locator('#groupDrop'));
  await broadcast();

  // A first-time dialog was opened for empty seat 2. The other group fills it.
  await left.click('.vacant');
  await left.locator('#body .list button').first().click();
  await left.locator('#body input').first().fill('Сборка 123456');
  await dragToGroup(right, 6);
  await commit(right);
  assert.equal(await card(left, 6).getAttribute('data-slot'), '2');
  assert.equal(await card(left, 6).locator('.pane').count(), 1);
  assert.equal(await card(right, 6).count(), 0);
  await left.click('#body .primary');
  await noChange(left);
  assert.equal(await card(left, 6).getAttribute('data-slot'), '2');
  assert.equal(await left.locator('#body input').first().inputValue(), 'Сборка 123456');
  const places = left.getByLabel(/Место изменилось/);
  await places.selectOption('2');
  // The seat changes again before confirmation. Require a new, explicit choice.
  await right.click('.vacant');
  await right.locator('#body .list button').filter({hasText: 'Чат 6'}).click();
  await commit(right);
  await left.click('#body .primary');
  await noChange(left);
  assert.equal(await places.inputValue(), '');
  await places.selectOption('2');
  await left.click('#body .primary');
  await commit(left);
  assert.equal(profiles[1].role, 'Сборка 123456');
  assert.equal(profiles[1].place, 2);

  // In the full group choose a replacement, then change who occupies that seat.
  await dragToGroup(right, 7);
  const target = right.locator('#body .list button').first();
  await card(left, 0).locator('.role').press('Alt+ArrowRight');
  await commit(left);
  await target.click();
  await noChange(right);
  assert.equal(await card(left, 1).getAttribute('data-slot'), '1');
  assert.equal(await card(right, 7).count(), 1);

  // A deliberate replacement still works, even if the host re-sends the same state.
  await move(right, 7);
  await broadcast();
  await target.click();
  await commit(right);
  assert.equal(await card(left, 7).getAttribute('data-slot'), '1');
  assert.equal(profiles[1].place, 0);
  assert.equal(profiles[1].open, false);
  assert.equal(profiles[1].started, true);
  assert.equal(await card(right, 7).count(), 0);

  // A stale empty-seat picker must also reject already-started profiles.
  await right.click('.vacant');
  await move(left, 3);
  await commit(left);
  await right.locator('#body .list button').filter({hasText: /^Чат 1Из/}).click();
  await noChange(right);
  assert.equal(await card(right, 3).getAttribute('data-slot'), '2');

  // An Atlas observation follows the profile to its new group and seat.
  profiles[3].atlasHint = {match:'one',node:'issue-303',waiting:true,seenAt:new Date().toISOString()};
  await broadcast();
  assert.equal(await left.locator('.owner-count').isVisible(), false);
  assert.equal(await right.locator('.owner-count').textContent(), 'От вас · 1');
  await right.click('#atlas');
  await right.click('#ownerChat');
  assert.match(await right.locator('button[data-owner-profile="3"]').textContent(), /issue-303.*Группа 2 · место 2/);
  await right.keyboard.press('Escape');
  await right.keyboard.press('Escape');
  await move(right, 3);
  await commit(right);
  assert.equal(await right.locator('.owner-count').isVisible(), false);
  assert.equal(await left.locator('.owner-count').textContent(), 'От вас · 1');
  assert.equal(await card(left, 3).getAttribute('data-slot'), '4');
  assert.deepEqual(errors, []);
  console.log('Two shells OK · concurrent seat assignment · stale replacement · confirmed transfer · Atlas hint follows the profile');
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
