// From QA after npm ci: node atlas_match.cjs. Chromium only, no network or accounts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const script = fs.readFileSync(path.join(__dirname, '../SwarmItBrowser/desk/atlas.js'), 'utf8');

// python QA/atlas_match.py --browser runs this bridge with the compiled host code.
async function shells(browser, snapshots) {
  const [exe, ...args] = process.argv.slice(2);
  const input = snapshots.map(item=>typeof item==='string'?item:JSON.stringify(item)).join('\n');
  const stdout = require('node:child_process').execFileSync(exe,args,{input,encoding:'utf8',timeout:15000});
  const messages = stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const lastSighting = Math.max(...messages.filter(m=>m.atlasHint?.seenAt).map(m=>Date.parse(m.atlasHint.seenAt)));
  const pages = await Promise.all([0,1].map(async () => {
    const page = await browser.newPage({viewport:{width:1600,height:900}});
    await page.clock.install({time:new Date(lastSighting+1000)});
    await page.addInitScript(()=>{
      window.chrome.webview = {
        addEventListener(_,callback){ window.sync=data=>callback({data}); },
        postMessage(){}
      };
    });
    await require('./local_page.cjs').openLocal(page,'desk.html');
    return page;
  }));
  const log = [];
  const target = 'article[data-id="0"]';
  for(const message of messages){
    if(message.type==='sync'){
      const page = pages[message.group];
      await page.evaluate(m=>window.sync(m),message);
      assert.equal(message.profiles.length,20);
      if(message.profiles[0].group===message.group){
        const colors = await page.locator(target+' .tab').evaluate(el=>
          ['--character-color','--character-bg'].map(key=>el.style.getPropertyValue(key)));
        assert.deepEqual(colors,['#2468ac','#e8f0ff']);
      }
      if(message.profiles[0].group===1 && message.group===1){
        assert.equal(message.profiles[0].atlasHint.node,'issue-352');
        const signal = page.locator(target+' .atlas-state');
        assert.equal(await signal.getAttribute('data-kind'),'waiting');
        assert.match(await signal.getAttribute('title'),/issue-352 · Ждёт вашего ответа/);
      }
      continue;
    }
    await Promise.all(pages.map(p=>p.evaluate(m=>window.sync(m),message)));
    if(message.id!=='0')continue;
    log.push(message.atlasHint.match);
    if(log.length===1){
      assert.equal(await pages[0].locator(target+' .atlas-state').getAttribute('data-kind'),'handed');
      await pages[0].focus(target+' .role');
    }
    if(log.length===2){
      assert.equal(message.atlasHint.waiting,true);
      assert.equal(await pages[0].locator(target+' .role:focus').count(),1);
      assert.equal(await pages[0].locator(target+' .atlas-state').getAttribute('data-handoff'),'');
    }
    if(log.length===5)assert.equal(await pages[1].locator(target+' .atlas-state').getAttribute('data-kind'),'unknown');
  }
  assert.deepEqual(log,['one','one','many','one','unknown']);
  console.log('Two shells OK · 20 profiles, six open chats, transfer, focus and invalidation');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER});
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8',
      body:'<section id="live-dock"><span id="live-time" data-error="false">Журнал · 10:15</span>' +
           '<div id="live-cards"></div></section>'}));
    await page.goto('https://rullina.github.io/kvartal01/');
    const read = (request=null) => page.evaluate(script+'('+JSON.stringify(request)+')');
    const set = html => page.locator('#live-cards').evaluate((list,text)=>list.innerHTML=text, html);
    const first = '<button class="live-card" id="live-job-hz-m2" data-status="Результат передан">' +
      '<strong>Гуслик 2 · Issue #350 · PR #351</strong><small>Отчёт готов</small></button>';
    const second = '<button class="live-card" id="live-job-issue-352" data-status="Ждёт вашего ответа" data-waiting>' +
      '<strong>Гуслик 2 · Другая работа</strong><small>От вас · Проверить</small></button>';
    const card = first.replace('class=', 'title="Issue #350 · PR #351 · Отчёт готов" class=');
    assert.equal(await read(), null);
    if(process.argv.includes('--bridge')){
      const capture = async html=>{await set(html);return read();};
      await shells(browser,['sync',await capture(card),await capture(card.replace('class=','data-waiting class=')),
        await capture(card+second),await capture(second+card),await capture(second),'move',await capture('')]);
    }
    await set(card+second);
    const jobs = await read();
    assert.deepEqual(jobs.map(j=>[j.node,j.status,j.waiting]),[
      ['hz-m2','Результат передан',false],['issue-352','Ждёт вашего ответа',true]]);
    await set(second+card);
    assert.deepEqual(await read(), [...jobs].reverse());
    const faces = [{name:'Гуслик 2',node:'hz-m2',photo:'data:image/png;base64,ABCD'}];
    // An unpinned chat was unique during the host's first read. By the
    // picture pass a second task for the same callsign has appeared.
    const expected = jobs.map(({node,name})=>({node,name}));
    const changed = await read({faces,expected:expected.slice(0,1)});
    assert.equal(changed.length,2);
    assert.equal(await page.locator('img').count(),0,'stale portrait after assignment change');
    await page.focus('#live-job-hz-m2');
    // The same two cards in a different order still allow an explicit pin.
    await read({faces,expected});
    await read({faces,expected});
    assert.equal(await page.locator('img').count(),1);
    assert.equal(await page.locator('#live-job-hz-m2:focus img').count(),1);
    await page.locator('#live-job-hz-m2').evaluate(el=>el.toggleAttribute('data-waiting',true));
    const updated = (await read())[1];
    assert.equal(updated.waiting,true);
    assert.equal(updated.status,'Результат передан');
    await page.locator('#live-job-hz-m2 strong').evaluate(el=>el.textContent='Другой · Issue #350 · PR #351');
    const reassigned=await read({faces,expected});
    assert.equal(reassigned.find(j=>j.node==='hz-m2').name,'Другой');
    assert.equal(await page.locator('img').count(),0);
    await set(card.replace('Гуслик 2','Тони · инженер'));
    assert.equal((await read())[0].name,'Тони · инженер');
    await set(card.replace('Результат передан','Принято'));
    assert.equal((await read())[0].status,'Принято');
    await set(card.replace('Результат передан','Передано').replace('Отчёт готов</small>', 'Передано · чат не указан</small>'));
    assert.deepEqual(await read(),[]);
    await set('<span>Активных работ по журналу нет.</span>');
    assert.deepEqual(await read(),[]);
    for (const invalid of [card+card,card+'<button>?</button>',card.replace('live-job-',''),card.repeat(81)])
      {await set(invalid);assert.equal(await read(),null);}
    await set(card);
    for(const text of ['Нет связи · Журнал','Лимит GitHub до 10:33','Подключение…','Обновляю…']){
      await page.locator('#live-time').evaluate((el,t)=>{el.textContent=t;el.dataset.error='true';},text);
      assert.equal(await read(),null);
    }
    await page.locator('#live-time').evaluate(el=>{
      el.textContent='Нет связи · CI';el.title='Журнал 10:15   /   PR 10:10   /   CI — · GitHub 500';
    });
    assert.equal((await read())[0].node,'hz-m2');
    await page.locator('#live-dock').evaluate(el=>el.hidden=true);
    assert.equal(await read(),null);
    await page.locator('#live-dock').evaluate(el=>el.replaceWith(el.querySelector('#live-cards')));
    assert.equal(await read(),null);
    console.log('Atlas dock OK · readiness, status, waiting, reassignment, portraits and focus');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
