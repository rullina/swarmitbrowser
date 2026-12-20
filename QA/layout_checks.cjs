const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {openLocal} = require('./local_page.cjs');
const {checkHeaders} = require('./owner_view_checks.cjs');

async function compare(page, width, height) {
  await page.setViewportSize({width, height});
  const first = page.locator('[data-slot="1"]');
  const sample = async () => first.evaluate(el => {
    const thread = el.querySelector('.thread');
    const text = thread.querySelector('p');
    return {
      width: el.offsetWidth, height: el.offsetHeight,
      text: text.clientWidth, scroll: thread.scrollHeight - thread.clientHeight
    };
  });
  const setCount = n => page.locator('#sizes button').nth(n-1).click();
  const mode = key => page.locator('[data-fit="'+key+'"]').click();
  await mode('six');
  await setCount(6);
  const full = await sample();
  await first.locator('textarea').fill('Черновик 123456');
  await setCount(5);
  const tall = await sample();
  assert.equal(tall.width, full.width);
  assert(tall.height > full.height * 1.8);
  assert(tall.scroll < full.scroll);
  await setCount(4);
  await mode('balanced');
  assert.deepEqual(await sample(), full);
  await setCount(3);
  const wide = await sample();
  assert.equal(wide.height, tall.height);
  assert(wide.width > tall.width && wide.width <= wide.height);
  assert(wide.scroll <= tall.scroll);
  assert.equal(await first.locator('textarea').inputValue(), 'Черновик 123456');
  const peer = page.locator('[data-slot="3"]');
  const before = await peer.boundingBox();
  await mode('six');
  const after = await peer.boundingBox();
  for (const key of ['x','y','height','width']) assert(Math.abs(after[key]-before[key]) < 1);
  assert.deepEqual(await sample(), tall);
  await mode('balanced');
  for (const n of [2,1]) {
    await setCount(n);
    const box = await sample();
    assert(box.width > tall.width && box.width <= box.height);
    assert.equal(await page.locator('.folded').count(), 6-n);
  }
  await first.locator('[title="Развернуть"]').click();
  assert((await sample()).width > wide.width);
  await page.keyboard.press('Escape');
  assert.equal(await first.locator('textarea').inputValue(), 'Черновик 123456');
  assert(await page.evaluate(() => ['#stage','#compare'].every(id => {
    const node=document.querySelector(id);
    return node.scrollWidth <= node.clientWidth + 1;
  })));
  console.log(width+' × '+height, {full, tall, wide});
}

async function checkOwnerLayout(browser) {
  for (const ratio of [1,1.25,1.5]) {
    const viewport = {width: Math.floor(2560/ratio), height: Math.floor(1440/ratio)};
    const page = await browser.newPage({viewport,deviceScaleFactor:ratio});
    try {
      await openLocal(page,'SwarmIt-Prototype.html');
      const arrange = async key => {
        await page.locator('#arrange').click();
        await page.locator(`[data-layout="${key}"]`).click();
      };
      const expanded = () => page.locator('article:not(.folded)').count();
      await arrange('balanced');
      assert.equal(await expanded(),6);
      await checkHeaders(page);
      for (const position of [2,5,4]) await page.locator(`[data-slot="${position}"] .fold-tool`).click();
      assert.equal(await expanded(),3);
      await checkHeaders(page);
      for (const position of [2,5]) {
        const folded = page.locator(`[data-slot="${position}"]`);
        const {height,width} = await folded.boundingBox();
        assert.equal(height,32);
        assert(width>=224&&width<455);
      }
      if (ratio===1.5) {
        const draft = page.locator('[data-slot="3"] textarea');
        await draft.fill('Черновик для проверки ');
        await draft.press('End');
        await draft.press('2');
        await draft.press('a');
        assert.equal(await draft.inputValue(),'Черновик для проверки 2a');
        assert.equal(await expanded(),3);
        await page.locator('#atlas').click();
        await page.locator('.atlas .row button').click();
        await page.locator('.atlas .map button').first().click();
        const question = await page.locator('.demo-question').textContent();
        await page.locator('#ownerChat').click();
        await page.locator('.owner-options button').first().click();
        assert.equal(await expanded(),4);
        assert.equal(await page.locator('article.active').getAttribute('data-slot'),'2');
        assert.equal(await draft.inputValue(),'Черновик для проверки 2a');
        await page.keyboard.press('a');
        assert.equal(await page.locator('.demo-question').textContent(),question);
        await page.keyboard.press('Escape');
        await page.locator('[data-slot="2"] .fold-tool').click();
      }
      await arrange('six');
      assert.equal(await expanded(),3);
      await checkHeaders(page);
      for (const position of [2,5,4]) await page.keyboard.press(String(position));
      assert.equal(await expanded(),6);
      await checkHeaders(page);
    } finally { await page.close(); }
  }
  console.log('Owner layout OK · 3/6 chats · 100/125/150% · labels and controls · draft and return to question');
}

(async () => {
  const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror', error=>errors.push(error.message));
    await openLocal(page,'SwarmIt-Layout.html');
    for (const [w,h] of [[2560,1440],[1366,768],[930,640]]) await compare(page,w,h);
    assert.deepEqual(errors,[]);
    await checkOwnerLayout(browser);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
