const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

// Pass the generated Preview directory from the base checkout and an output path.
const [basePreview, output] = process.argv.slice(2);
const changedPreview = path.resolve(__dirname,'../Preview');
const time = '2026-01-15T12:00:00Z';

async function capture(browser, directory, variant) {
  const page = await browser.newPage({viewport:{width:2560,height:1440},deviceScaleFactor:1,locale:'ru-RU',timezoneId:'Europe/Moscow'});
  try {
    await page.clock.install({time:new Date(time)});
    await page.addInitScript(time => {
      let demo;
      Object.defineProperty(window,'SWARM_DEMO',{
        get: () => demo,
        set: rows => {
          demo = rows;
          const examples = [
            ['generating','unknown',null,null,''],
            ['done','one','hz-m2',true,'Результат передан'],
            ['done','one','issue-351',false,'В работе'],
            ['idle','one','issue-350',false,'Результат передан'],
            ['open','many',null,null,''],
            ['limit','one','issue-352',true,'Ждёт вашего ответа']
          ];
          examples.forEach(([state,match,node,waiting,job],i) => {
            const p = rows[i];
            p.state = state;
            p.node = node || '';
            p.job = job ? node+' · '+job : '';
            p.atlasHint = {match,node,waiting,seenAt:i===5?'2026-01-15T11:20:00Z':time};
          });
        }
      });
    },time);
    const url = 'https://swarmit.example/SwarmIt-Prototype.html';
    await page.route('**/*', route => route.request().url() === url
      ? route.fulfill({path:path.resolve(directory,'SwarmIt-Prototype.html')}) : route.abort());
    await page.goto(url);
    const screenshot = name => page.screenshot({path:path.resolve(output,name+'.png'),animations:'disabled'});
    await page.locator('#arrange').click();
    await page.locator('[data-layout="balanced"]').click();
    await page.mouse.move(1,1);
    await screenshot(variant+'-6-chats');
    for (const seat of [2,5,4]) await page.locator(`[data-slot="${seat}"] [title="Свернуть"]`).click();
    await page.mouse.move(1,1);
    await screenshot(variant+'-3-chats');
    if (variant === 'after') {
      await page.locator('#atlas').click();
      await page.locator('.atlas .row button').click();
      await page.locator('.atlas .map button').first().click();
      await page.locator('#ownerChat').click();
      await page.mouse.move(1,1);
      await screenshot('after-atlas-return');
      await page.locator('.owner-options button').first().click();
      await page.locator('[data-slot="2"] .role').click();
      await page.getByLabel('Узел Атласа').fill('М2');
      await page.mouse.move(1,1);
      await screenshot('after-who-am-i');
    }
  } finally { await page.close(); }
}

(async () => {
  if (!basePreview || !output) throw new Error('Usage: node QA/owner_view_screenshots.cjs <base/Preview> <output>');
  await fs.mkdir(output,{recursive:true});
  const browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {
    await capture(browser,basePreview,'before');
    await capture(browser,changedPreview,'after');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
