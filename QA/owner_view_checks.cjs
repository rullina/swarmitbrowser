const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {openLocal} = require('./local_page.cjs');

async function checkHeaders(page) {
  const failures = await page.locator('article .tab').evaluateAll(tabs => tabs.flatMap(tab => {
    const area = tab.getBoundingClientRect();
    const visible = node => node.getClientRects().length > 0;
    const elements = [...tab.querySelectorAll(':scope > :not(.spacer,.signals), .signal')].filter(visible);
    const bounds = elements.map(node => node.getBoundingClientRect());
    const failures = [];
    bounds.forEach((rect, i) => {
      if (rect.left < area.left - 1 || rect.right > area.right + 1 ||
          rect.top < area.top - 1 || rect.bottom > area.bottom + 1) failures.push('clipped ' + elements[i].className);
      for (const prior of bounds.slice(0, i)) {
        if (Math.min(rect.right, prior.right) - Math.max(rect.left, prior.left) > 1 &&
            Math.min(rect.bottom, prior.bottom) - Math.max(rect.top, prior.top) > 1) failures.push('overlap');
      }
    });
    const role = tab.querySelector('.role small');
    if (!role.textContent || role.getBoundingClientRect().width < 12 || !visible(role)) failures.push('missing role');
    for (const label of tab.querySelectorAll('.signal > span:last-child')) {
      if (!label.textContent || !visible(label) || label.getBoundingClientRect().width < 12 ||
          parseFloat(getComputedStyle(label).fontSize) < 10) failures.push('missing signal text');
    }
    return failures.map(failure => 'Seat ' + tab.closest('article').dataset.slot + ' · ' + failure);
  }));
  assert.deepEqual(failures, []);
}

async function checkOwnerView(browser) {
  const page = await browser.newPage({viewport: {width: 1706, height: 960}, deviceScaleFactor: 1.5});
  try {
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const remote = [];
    page.on('request', request => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== 'https://swarmit.example') remote.push(url.origin);
    });
    await page.addInitScript(() => {
      window.requests = [];
      window.chrome.webview = {
        addEventListener(event, read) { window.send = data => read({data}); },
        postMessage(message) { window.requests.push(structuredClone(message)); }
      };
    });
    await openLocal(page, 'desk.html');
    const profiles = Array.from({length: 8}, (_, i) => ({
      id: String(i), name: 'Chat ' + i, character: 'Character ' + i, role: 'Build check',
      photo: 'logo.svg', group: i === 6 ? 1 : 0, place: i === 6 ? 1 : i === 7 ? 0 : i + 1,
      open: [0,2,5,6].includes(i), started: true, service: i === 5 ? 'Claude' : 'ChatGPT',
      state: ['generating','done','done','limit','idle','open','idle','idle'][i]
    }));
    const send = data => page.evaluate(data => window.send(data),data);
    const status = (i, state) => send({type: 'status', id: String(i), state});
    const count = type => page.evaluate(type => window.requests.filter(m => m.type === type).length,type);
    const last = type => page.evaluate(type => window.requests.findLast(m => m.type === type),type);
    const card = i => page.locator(`article[data-id="${i}"]`);
    await send({type: 'sync', group: 0, version: 1, profiles, styles: ['balanced','auto'], custom: ['1','2','3','4']});
    await checkHeaders(page);
    const chatLabels = await page.locator('.chat-state').evaluateAll(nodes => Object.fromEntries(
      nodes.map(n => [n.closest('article').dataset.id,n.lastChild.textContent])));
    assert.deepEqual(chatLabels, {'0':'Генерация','1':'Новый ответ','2':'Новый ответ','3':'Лимит','4':'Чат открыт','5':'Нет сигнала'});
    assert.equal(await page.locator('.signal').count(),6);
    const geometry = () => page.locator('article').evaluateAll(cards => cards.map(a => [a.dataset.id,a.dataset.slot,a.getBoundingClientRect().toJSON()]));
    const initial = await geometry();
    await card(1).evaluate(node => window.savedHeader = node.querySelector('.role'));
    await status(1,'login');
    assert(await card(1).evaluate(node => window.savedHeader === node.querySelector('.role')));
    assert.equal(await card(1).locator('.chat-state').getAttribute('data-kind'),'login');
    assert.match(await page.locator('#summary').textContent(),/новых ответов 1/);
    await status(2,'generating');
    assert.match(await page.locator('#summary').textContent(),/новых ответов 0/);
    assert.deepEqual(await geometry(),initial);

    await page.keyboard.press('3');
    assert.equal((await last('focus')).id,'2');
    assert.equal(await count('state'),0);
    assert.deepEqual(await geometry(),initial);
    assert.equal(await card(2).getAttribute('class'),'active');
    const who = () => card(2).locator('.role').click();
    await who();
    assert.equal(await page.locator('#body input').count(),1);
    const role = page.getByLabel('Роль в проекте');
    await role.fill('Test lead');
    await status(2,'done');
    assert.equal(await role.inputValue(),'Test lead');
    const states = await count('state');
    await page.getByRole('button',{name:'Сохранить',exact:true}).click();
    assert.equal(await count('state'),states+1);
    const saved = (await last('state')).profiles[2];
    assert.equal(saved.role,'Test lead');
    assert.deepEqual(Object.keys(saved).sort(),['group','id','open','place','role','service','started']);
    await who();
    assert.equal(await role.inputValue(),'Test lead');
    await page.keyboard.press('Escape');
    assert.deepEqual(remote,[]);
    assert.deepEqual(errors,[]);
    console.log('Owner view OK · chat updates · stable focus · role editing · local shell only');
  } finally { await page.close(); }
}

module.exports = {checkHeaders, checkOwnerView};

if (require.main === module) (async () => {
  const browser = await chromium.launch({executablePath: process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try { await checkOwnerView(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
