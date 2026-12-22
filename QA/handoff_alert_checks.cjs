const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function checkHandoffAlerts(page,profiles,send,last,output,multi) {
  await page.evaluate(()=>localStorage.clear());
  await page.setViewportSize({width:1920,height:1080});
  await page.clock.install();
  await page.reload();
  const now = Math.floor(Date.now()/1000);
  const sample = (remaining,extras={})=>({
    source:'webview',connected:true,reliable:true,status:'current',updatedAt:now,staleAt:now+150,
    short:{remaining,durationSeconds:18000},week:{remaining:3,durationSeconds:604800},...extras
  });
  const items = profiles.slice(0,9).map(p=>({...p,running:false,state:'idle',limits:sample(64)}));
  const target = items[1], other = items[7];
  const publish = ()=>send({type:'roster',profiles:items});
  const chimes = ()=>page.evaluate(()=>window.requests.filter(m=>m.type==='quotaChime').length);
  const alert = page.locator('#handoffAlert');
  const panel = page.locator('article[data-id="1"] .panel-state');
  const quota = page.locator('article[data-id="1"] .panel-quota');
  const status = page.locator('#profile-1 .agent-status');

  Object.assign(target,{state:'generating',generation:1,limits:sample(11)});
  if (multi) {
    await publish();
    assert.equal(await page.locator('#handoffAlert,#quotaSound,.low-quota,.panel-quota').count(),0);
    assert.equal(await chimes(),0);
    return;
  }
  for (const state of ['idle','done','limit','login',null]) {
    target.state = state;
    await publish();
    assert.ok(await alert.isHidden());
    assert.equal(await quota.locator('span').last().textContent(),'11%');
    assert.equal(await quota.getAttribute('data-level'),'low');
  }
  for (const [limits,value,level] of [
    [sample(25),'25%','ready'],
    [sample(0),'0%','empty'],
    [sample(0.5),'<1%','low'],
    [sample(50,{short:{durationSeconds:10800,remaining:50}}),'—','unknown'],
    [sample(50,{short:null}),'—','unknown'],
    [sample(50,{status:'cached'}),'—','unknown'],
    [sample(50,{staleAt:now-1}),'—','unknown']
  ]) {
    target.limits = limits;
    await publish();
    assert.equal(await quota.locator('span').last().textContent(),value);
    assert.equal(await quota.getAttribute('data-level'),level);
  }
  assert.match(await quota.getAttribute('aria-label'),/пятичасовой лимит: данные устарели/i);
  target.state = 'generating';
  target.generation = 0; // No active Stop control in the native view.
  await publish();
  assert.ok(await alert.isHidden());
  target.generation = 1;
  for (const limits of [null,sample(25),sample(32),sample(null),sample(-1),sample(12,{short:null}),
      sample(12,{short:{durationSeconds:10800,remaining:12}}),sample(12,{status:'cached'}),
      sample(12,{reliable:false}),sample(12,{connected:false}),sample(12,{source:'manual'}),
      sample(12,{source:'extension'}),sample(12,{staleAt:now-1})]) {
    target.limits = limits;
    await publish();
    assert.ok(await alert.isHidden());
  }
  assert.equal(await chimes(),0);
  await send({type:'window',maximized:true});
  for (const {id} of items) await send({type:'page',id,url:'https://chatgpt.com/',epoch:1,secure:true});
  const grid = (await last('layout')).views;
  await page.locator('article .panel-toggle').first().click();
  const address = page.locator('article .address').first();
  await address.fill('unsaved');
  target.limits = sample(24.99);
  await publish();
  assert.ok(await alert.isVisible());
  assert.equal(await chimes(),1);
  assert.ok(await address.evaluate(el=>el===document.activeElement && el.value==='unsaved'));
  assert.equal(await page.innerText('#handoffRemaining'),'24,99%');
  assert.equal(await page.innerText('#handoffProfile'),target.name);
  assert.equal(await page.locator('#profile-1.low-quota').count(),1);
  assert.match(await page.getAttribute('#profile-1','aria-label'),/Осталось 24,99% пятичасового лимита/);
  assert.equal(await panel.textContent(),'Генерирует');
  assert.equal(await status.textContent(),'24,99% · Генерирует');
  assert.equal(await quota.locator('span').last().textContent(),'24%');
  assert.match(await quota.getAttribute('aria-label'),/осталось 24,99%/);
  assert.equal((await last('layout')).views.length,6);
  assert.ok((await last('layout')).views[0].top>grid[0].top);
  await address.blur();
  await publish();
  target.generation = 0;
  await publish();
  assert.ok(await alert.isHidden());
  target.generation = 1;
  target.limits = sample(23);
  await publish();
  await page.mouse.move(10,10);
  for (const [width,height,size] of [[2560,1440,6],[2048,1152,6],[1707,960,6],[1280,720,4]]) {
    await page.setViewportSize({width,height});
    await page.click('[data-size="'+size+'"]');
    await page.mouse.move(10,10);
    const views = (await last('layout')).views;
    assert.equal(views.length,size);
    const {y,height:h} = await alert.boundingBox();
    assert.ok(views.every(view=>view.top>=y+h && view.top+view.height<=height));
    assert.ok(await alert.evaluate(el=>el.scrollWidth<=el.clientWidth));
    if (width===1280) await page.click('#sidebar');
    await page.screenshot({path:path.join(output,'handoff-'+width+'.png'),animations:'disabled'});
  }
  await page.click('[data-size="6"]');
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth && getComputedStyle(el,'::before').content!=='none'));
  await page.locator('#profile-1').hover();
  await page.locator('#agentDetails').waitFor();
  assert.match(await page.innerText('#agentDetails'),/Генерирует · Осталось 23% пятичасового лимита/);
  await page.mouse.move(7,5);
  await page.click('[data-size="4"]');
  assert.equal(await chimes(),1);
  await page.click('#dismissHandoff');
  assert.ok(await alert.isHidden());
  assert.equal(await status.textContent(),'23% · Генерирует');
  for (const limits of [sample(23,{status:'refreshing'}),sample(25),sample(0)]) {
    target.limits = limits;
    await publish();
    assert.ok(await alert.isHidden());
  }
  assert.equal(await chimes(),1);
  assert.equal(await panel.textContent(),'Генерирует');
  assert.equal(await quota.getAttribute('data-level'),'empty');

  // Two new requests in one poll make one sound and keep the current page in place.
  target.generation++;
  Object.assign(other,{state:'generating',generation:1,limits:sample(14)});
  await publish();
  assert.equal(await chimes(),2);
  assert.equal(await page.innerText('#handoffRemaining'),'0%');
  assert.equal(await page.locator('.agent-button.low-quota').count(),2);
  assert.equal(await page.innerText('#nextHandoff'),'Ещё 1');
  await page.click('#nextHandoff');
  assert.equal(await page.innerText('#handoffProfile'),other.name);
  assert.equal(await page.innerText('#counter'),'1 / 3');
  await page.click('#showHandoff');
  assert.equal(await page.innerText('#counter'),'2 / 3');
  assert.equal(await page.getAttribute('article.active','data-id'),other.id);
  assert.equal(await last('relay'),undefined);
  assert.equal(await last('external'),undefined);
  other.state = 'done';
  await publish();
  assert.equal(await page.innerText('#handoffProfile'),target.name);
  target.state = 'idle';
  await publish();
  assert.ok(await alert.isHidden());
  assert.equal(await page.locator('.low-quota').count(),0);

  await page.keyboard.press('Control+PageUp');
  assert.equal(await page.innerText('#counter'),'1 / 3');
  target.state = 'generating';
  target.limits = sample(8,{staleAt:await page.evaluate(()=>Date.now()/1000+2)});
  await publish();
  assert.equal(await chimes(),3);
  assert.equal(await quota.locator('span').last().textContent(),'8%');
  await page.clock.fastForward(3000);
  assert.ok(await alert.isHidden());
  assert.equal(await status.textContent(),'Генерирует');
  assert.equal(await quota.locator('span').last().textContent(),'—');
  target.limits = sample(6);
  await publish();
  assert.ok(await alert.isVisible());
  assert.equal(await chimes(),3);
  await page.click('#boardKeys');
  await page.uncheck('#quotaSound');
  await page.click('#closeKeys');
  await page.reload();
  await publish();
  assert.ok(await alert.isVisible());
  assert.equal(await chimes(),0);
  await page.click('#boardKeys');
  await page.check('#quotaSound');
  await page.click('#closeKeys');
  await publish();
  assert.equal(await chimes(),0);
  await send({type:'roster',profiles:[]});
  assert.ok(await alert.isHidden());
  console.log('Handoff alerts OK: fresh five-hour reading, one chime, dismissal, expiry, multi-page navigation and mute');
};
