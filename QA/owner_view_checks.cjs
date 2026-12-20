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
    await page.clock.install({time: new Date('2026-01-15T12:00:00Z')});
    await page.addInitScript(() => {
      window.requests = [];
      window.chrome.webview = {
        addEventListener(event, read) { window.send = data => read({data}); },
        postMessage(message) { window.requests.push(structuredClone(message)); }
      };
    });
    await openLocal(page, 'desk.html');
    const now = () => page.evaluate(() => Date.now());
    const observed = await now();
    const hint = (match, node = null, waiting = null, at = observed) => ({
      match, node, waiting, seenAt: at === null ? null : new Date(at).toISOString()
    });
    const profiles = Array.from({length: 8}, (_, i) => ({
      id: String(i), name: 'Чат ' + i, character: 'Персонаж ' + i, role: 'Проверка сборки',
      photo: 'logo.svg', group: i === 6 ? 1 : 0, place: i === 6 ? 1 : i === 7 ? 0 : i + 1,
      open: [0,2,5,6].includes(i), started: true, service: i === 5 ? 'Claude' : 'ChatGPT',
      state: ['generating','done','done','limit','idle','open','idle','idle'][i],
      node: i < 3 ? 'hz-m' + i : '', job: '', atlasHint: hint('unknown', null, null, null)
    }));
    profiles[1].atlasHint = hint('one','hz-m1',false);
    profiles[1].job = 'hz-m1 · Результат передан';
    profiles[2].atlasHint = hint('one','hz-m2',true);
    profiles[2].job = 'hz-m2 · Результат передан';
    profiles[3].atlasHint = hint('many');
    profiles[4].atlasHint = hint('none',null,null,null);
    profiles[5].atlasHint = hint('one','issue-510',true,observed-40*60*1000);
    profiles[6].atlasHint = hint('one','issue-511',true);
    profiles[7].atlasHint = hint('one','issue-512',true);
    const send = data => page.evaluate(data => window.send(data),data);
    const status = (i, atlasHint, job = profiles[i].job) => send({
      type: 'status', id: String(i), state: profiles[i].state, job, atlasHint
    });
    const count = type => page.evaluate(type => window.requests.filter(m => m.type === type).length,type);
    const last = type => page.evaluate(type => window.requests.findLast(m => m.type === type),type);
    const card = i => page.locator(`article[data-id="${i}"]`);
    const atlasLabel = i => card(i).locator('.atlas-state');
    const check = async (i, kind, label) => {
      assert.equal(await atlasLabel(i).getAttribute('data-kind'),kind);
      assert.equal(await atlasLabel(i).locator('span').last().textContent(),label);
    };
    await send({type: 'sync', group: 0, version: 1, profiles, styles: ['balanced','auto'], custom: ['1','2','3','4']});
    await checkHeaders(page);
    const chatLabels = await page.locator('.chat-state').evaluateAll(nodes => Object.fromEntries(
      nodes.map(n => [n.closest('article').dataset.id,n.lastChild.textContent])));
    assert.deepEqual(chatLabels, {'0':'Генерация','1':'Новый ответ','2':'Новый ответ','3':'Лимит','4':'Чат открыт','5':'Нет сигнала'});
    await check(0,'unknown','Нет данных');
    await check(1,'handed','Передано');
    await check(2,'waiting','От вас');
    assert.equal(await atlasLabel(2).getAttribute('data-handoff'),'');
    assert.match(await atlasLabel(2).getAttribute('title'),/hz-m2 · Результат передан/);
    await check(3,'many','Несколько');
    await check(4,'none','Нет связи');
    await check(5,'stale','Устарело');
    assert.equal(await page.locator('.owner-count').textContent(),'От вас · 2');
    const geometry = () => page.locator('article').evaluateAll(cards => cards.map(a => [a.dataset.id,a.dataset.slot,a.getBoundingClientRect().toJSON()]));
    const initial = await geometry();
    await card(1).evaluate(node => window.savedHeader = node.querySelector('.role'));
    await status(1,hint('one','hz-m1',true)); // state and job are identical
    await check(1,'waiting','От вас');
    assert(await card(1).evaluate(node => window.savedHeader === node.querySelector('.role')));
    assert.equal(await page.locator('.owner-count').textContent(),'От вас · 3');
    await status(1,undefined); // legacy message with the same state and cached label
    await check(1,'legacy','Без сверки');
    assert.match(await atlasLabel(1).getAttribute('title'),/hz-m1/);
    await status(0,undefined);
    await check(0,'unknown','Нет данных');
    await status(1,hint('one','issue-99',true));
    await check(1,'mismatch','Сверьте ID');
    await status(1,hint('one','hz-m1',true));
    await status(5,hint('one','issue-510',true,observed)); // only the observation time changed
    await check(5,'waiting','От вас');
    await status(5,hint('one','issue-510',true,observed-40*60*1000));
    await check(5,'stale','Устарело');
    assert.deepEqual(await geometry(),initial);

    await page.keyboard.press('a');
    await page.waitForFunction(() => window.requests.at(-1)?.views?.[0]?.id === 'atlas');
    const atlasTop=(await last('layout')).views[0].top;
    await send({type:'focused',id:'atlas'});
    assert.equal(await count('focus'),0);
    await page.locator('#ownerChat').click();
    await page.waitForFunction(prior => {
      const view=window.requests.findLast(m=>m.type==='layout')?.views?.[0];
      return view?.id==='atlas'&&view.top>prior;
    },atlasTop);
    assert.equal(await count('cover'),0,'Choosing an executor must keep the native Atlas visible');
    const picker = page.locator('.owner-options');
    const target = picker.locator('button[data-owner-profile="2"]');
    assert.equal(await picker.locator('button').count(),2);
    assert.match(await picker.locator('[data-owner-profile="6"]').textContent(),/Группа 2 · место 1/);
    assert.match(await picker.locator('[data-owner-profile="7"]').textContent(),/без места/);
    assert.match(await target.textContent(),/Персонаж 2.*hz-m2.*место 3/);
    await status(5,hint('one','issue-510',true));
    const reassigned=picker.locator('button[data-owner-profile="5"]');
    await reassigned.focus();
    await status(5,hint('one','issue-513',true));
    assert.match(await reassigned.textContent(),/issue-513/);
    assert(await page.locator('#ownerNote').evaluate(node => document.activeElement===node));
    await status(5,hint('one','issue-510',true,observed-40*60*1000));
    await target.focus();
    await status(2,hint('one','hz-m2',true,await now()));
    assert(await target.evaluate(node => document.activeElement === node));
    await target.press('Enter');
    assert.equal((await last('focus')).id,'2');
    assert.equal(await count('state'),0);
    assert.deepEqual(await geometry(),initial);
    assert.equal(await card(2).getAttribute('class'),'active');
    await page.keyboard.press('a');
    await page.keyboard.press('Escape');
    assert.deepEqual(await geometry(),initial);
    assert.equal(await card(2).getAttribute('class'),'active');

    // At 40 minutes cached observations cannot route decisions. A fresh poll restores the choice.
    await page.clock.fastForward(40*60*1000);
    await check(2,'stale','Устарело');
    assert.equal(await page.locator('.owner-count').isVisible(),false);
    await page.keyboard.press('a');
    await page.locator('#ownerChat').click();
    assert.equal(await picker.locator('button').count(),0);
    await status(2,hint('one','hz-m2',true,await now()));
    assert.equal(await picker.locator('button').count(),1);
    await status(2,hint('many',null,null,await now()));
    assert.equal(await picker.locator('button').count(),0);
    await send({type:'atlasOff'});
    assert.equal(await page.locator('#ownerPicker').isVisible(),false);
    assert.deepEqual(await geometry(),initial);

    const who = () => card(2).locator('.role').click();
    const node = page.getByLabel('Узел Атласа');
    await who();
    assert.match(await page.locator('#node-match').textContent(),/несколько карточек/);
    const states = await count('state');
    await node.fill('неизвестный узел!');
    await status(2,hint('one','hz-m2',true,await now()));
    assert.equal(await node.inputValue(),'неизвестный узел!');
    await page.getByRole('button',{name:'Сохранить',exact:true}).click();
    assert.equal(await count('state'),states);
    assert.equal(await node.getAttribute('aria-invalid'),'true');
    assert.match(await page.locator('#node-format').textContent(),/Сохранённый узел — hz-m2/);
    await node.fill('x'.repeat(73));
    await page.locator('#body .primary').click();
    assert.equal(await count('state'),states);
    for (const alphabet of ['М','M']) {
      for (const i of [0,1,2,3,4]) {
        await node.fill(alphabet+i);
        assert.match(await page.locator('#node-format').textContent(),new RegExp('hz-m'+i));
        await page.locator('#body .primary').press('Enter');
        const saved = (await last('state')).profiles[2];
        assert.equal(saved.node,'hz-m'+i);
        assert.equal(Object.hasOwn(saved,'atlasHint'),false);
        await who();
        assert.equal(await node.inputValue(),'hz-m'+i);
      }
    }
    for (const id of ['r-first','issue-350','Custom_ID-9','M5','']) {
      await node.fill(id);
      await page.locator('#body .primary').click();
      assert.equal((await last('state')).profiles[2].node,id.toLowerCase());
      await who();
      assert.equal(await node.inputValue(),id.toLowerCase());
    }
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);
    console.log('Owner view OK · old/new host · same-state Atlas changes · 40-minute expiry · explicit return by ID · М0–М4 and existing IDs');
  } finally { await page.close(); }
}

module.exports = {checkHeaders, checkOwnerView};

if (require.main === module) (async () => {
  const browser = await chromium.launch({executablePath: process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try { await checkOwnerView(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
