const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');

async function run(browser) {
  const page = await browser.newPage({viewport:{width:1920,height:1080}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const app = path.resolve(__dirname, '../SwarmItBrowser');
  const output = path.join(__dirname, 'output');
  fs.mkdirSync(output, {recursive:true});
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(1);
    if (url.origin !== 'https://swarmit.example' || !['board.html','board.js','board.css','logo.svg'].includes(name))
      return route.abort();
    return route.fulfill({path:path.join(app,'desk',name)});
  });
  const portraits = path.join(app,'ui/avatars/64px');
  const profiles = fs.readdirSync(portraits).sort().map((file,i)=>({
    id:String(i), name:['Серёга','Лизок','Папич','Шваб','Арс','Тайлер','Пашок','Тейт','Босс','Окси','Вячеслав','Ярик','Димас','Никс'][i],
    photo:'data:image/png;base64,'+fs.readFileSync(path.join(portraits,file)).toString('base64'),
    character:'',revision:1,running:i>=10,state:['generating','done','idle',null][i-10]
  }));
  await page.addInitScript(()=>{
    window.requests=[];
    window.chrome.webview={
      postMessage(message){window.requests.push(message);},
      addEventListener(type, receive){window.reply=data=>receive({data});}
    };
  });
  await page.goto('https://swarmit.example/board.html');
  const send = data=>page.evaluate(data=>window.reply(data),data);
  await send({type:'roster',profiles});
  for (let i=0;i<6;i++) await send({
    type:'page',id:String(i),epoch:2,secure:true,url:'https://example.test/',extensions:['Fixture'],
    entries:i===2?[]:[{login:'user'+(i+1)+'@example.test',password:true,id:i+100}]
  });
  assert.equal(await page.locator('article').count(),6);
  assert.equal(await page.locator('.chip').count(),4);
  assert.match(await page.locator('.chip').last().textContent(),/Браузер/);
  const last = type=>page.evaluate(type=>window.requests.findLast(m=>m.type===type),type);
  for (const [width,height] of [[2560,1440],[2048,1152],[1706,960],[1920,1080],[1536,864],[1280,720]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const {views}=await last('layout');
    assert.equal(views.length,6);
    for(const v of views){
      assert.ok(v.width>300 && v.height>200 && v.left>=0 && v.top>=0 && v.left+v.width<=width && v.top+v.height<=height);
      for(const b of views) if (b.id!==v.id) assert.ok(b.left+b.width<=v.left || v.left+v.width<=b.left ||
        b.top+b.height<=v.top || v.top+v.height<=b.top);
    }
    const overflow = await page.locator('.bar,.access,header').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    assert.deepEqual(overflow,[]);
    if(width===1920)await page.screenshot({path:path.join(output,'board.png')});
  }
  await page.locator('[data-action=login]').first().click();
  assert.equal((await last('login')).account,100);
  await page.locator('[data-action=add]').nth(2).click();
  assert.equal((await last('add')).id,'2');
  await page.locator('.expand').nth(1).click();
  assert.deepEqual((await last('layout')).views.map(v=>v.id),['1']);
  await page.locator('.expand').click();
  await page.locator('.handle').first().dragTo(page.locator('article').nth(3));
  assert.equal((await last('layout')).views[3].id,'0');
  await page.locator('.row>button:last-child').first().click();
  assert.equal((await last('external')).id,'3');
  await page.locator('.chip').last().click();
  assert.equal((await last('external')).id,'13');
  await page.click('[data-size="2"]');
  await page.reload();
  await send({type:'roster',profiles});
  assert.deepEqual((await last('layout')).views.map(v=>v.id),['3','1']);
  await page.click('#next');
  assert.deepEqual((await last('layout')).views.map(v=>v.id),['2','0']);
  await page.click('#agents');
  assert.equal((await last('layout')).views.length, 0);
  await send({type:'jobs',jobs:[]});
  await page.fill('#tasks','first\nsecond');
  await page.click('#enqueue');
  assert.deepEqual((await last('enqueue')).tasks,['first','second']);
  await send({type:'jobs',jobs:[{id:'one',state:'done',task:'first',result:'ok'}]});
  await page.click('#closeQueue');
  await page.waitForFunction(()=>window.requests.findLast(m=>m.type==='layout').views.length===2);
  const fixture = await browser.newPage();
  await fixture.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await fixture.goto('https://fixture.example/');
  const summary = fs.readFileSync(path.join(app,'desk','summary.js'),'utf8');
  await fixture.setContent('<main><h1>Title</h1><a href="/private?value=hidden">Example</a><p>123456</p><form>omit</form><textarea>omit</textarea></main>');
  const text = await fixture.evaluate(summary);
  assert.match(text,/# Title/);
  assert.match(text,/↗ Example/);
  assert.doesNotMatch(text,/hidden|omit|123456/);
  await fixture.setContent('<input type=password><p>Private</p>');
  assert.equal(await fixture.evaluate(summary),null);
  assert.deepEqual(errors,[]);
  console.log('Board OK: six desktop sizes, move, expand, restore, profile actions, external dock');
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {await run(browser);} finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
