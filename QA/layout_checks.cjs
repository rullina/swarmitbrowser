const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {openLocal} = require('./local_page.cjs');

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

(async () => {
  const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror', error=>errors.push(error.message));
    await openLocal(page,'SwarmIt-Layout.html');
    for (const [w,h] of [[2560,1440],[1366,768],[930,640]]) await compare(page,w,h);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
