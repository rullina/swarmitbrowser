const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function checkSolBoard(page,profiles,files,send,last,output,multi) {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{
    localStorage.removeItem('board');
    localStorage.removeItem('boardShortcuts');
  });
  await page.reload();

  const prefix = 'Одинаковое начало имени тестового профиля для узкой панели';
  const names = [prefix.padEnd(63,'а')+'А',prefix.padEnd(63,'а')+'Б'];
  assert.ok(names.every(name=>name.length===64));
  const now = Math.floor(Date.now()/1000);
  const limits = {updatedAt:now,short:{label:'5 часов',remaining:0,resetAt:now+10800},week:{remaining:64}};
  const review = profiles.map((p,i)=>i<2?{...p,name:names[i],state:'done',unread:i===0?12:2}:p);
  review[0].character = 'Контур-7';
  if (!multi) review[0].limits = limits;
  await send({type:'roster',profiles:review});
  for (const {id} of review.slice(0,6)) {
    await send({type:'page',id,epoch:1,secure:true,url:'https://example.test/'});
  }
  await page.click('[data-size="6"]');
  const search = page.locator('#filter');
  const sidebar = page.locator('#sidebar');
  const railButton = page.locator('#profile-0');
  const bookmark = page.locator('.agent-bookmark[data-bookmark="0"]');
  const panel = page.locator('article[data-id="0"]');
  const panelName = panel.locator('.name');
  const openPanel = ()=>panel.locator('.panel-toggle').click();
  const viewportBounds = async ()=>(await last('layout')).views.map(({id,left,top,width,height})=>
    ({id,left,top,width,height}));
  const state = panel.locator('.panel-state');
  const tooltip = page.getByRole('tooltip');
  const downloads = page.locator('#downloadButton');
  const folder = path.join(output,'sol-board',multi?'multi':'full');
  fs.mkdirSync(folder,{recursive:true});
  await page.keyboard.press('F9');
  assert.equal(await sidebar.getAttribute('aria-expanded'),'true');
  await bookmark.click();
  assert.equal(await bookmark.getAttribute('aria-pressed'),'true');

  for (const [width,height] of [[1280,720],[2560,1440]]) {
    await page.setViewportSize({width,height});
    const screenshot = name=>page.screenshot({path:path.join(folder,`${width}x${height}-${name}.png`),animations:'disabled'});
    await page.mouse.move(10,10);
    await send({type:'downloads',files,added:true});
    assert.equal(await downloads.getAttribute('aria-label'),'Загрузки · Есть новая загрузка');
    await screenshot('downloads-unread');
    await downloads.click();
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.locator('.downloadRow').count(),4);
    await screenshot('downloads-list');
    await page.keyboard.press('Escape');

    await page.keyboard.press('Control+k');
    await search.fill('Контур-7');
    assert.equal(await page.locator('.current-page .page-count').textContent(),'1 из 6');
    assert.equal(await page.locator('.current-page .separate:visible').count(),1);
    await screenshot('search-and-window-actions');
    await search.press('Escape');
    await search.press('Escape');

    const grid = await viewportBounds();
    assert.equal(grid.length,6);
    assert.ok(await railButton.locator('.agent-name').evaluate(el=>el.scrollWidth>el.clientWidth));
    assert.equal(await railButton.getAttribute('aria-label'),names[0]+' · Готово ×12');
    await railButton.hover();
    await tooltip.waitFor();
    assert.equal(await tooltip.locator('strong').textContent(),names[0]);
    assert.match(await tooltip.innerText(),/Готово ×12/);
    if (multi) assert.deepEqual(await tooltip.locator(':scope > *').allTextContents(),[names[0],'Готово ×12']);
    else assert.match(await tooltip.innerText(),/5 часов\s+0%/);
    await screenshot('profile-details');

    await openPanel();
    await panelName.hover();
    await page.waitForFunction(()=>document.querySelector('article[data-id="0"] .name').hasAttribute('aria-describedby'));
    assert.equal(await tooltip.count(),1);
    assert.equal(await railButton.getAttribute('aria-describedby'),null);
    assert.equal(await panelName.getAttribute('title'),null);
    assert.equal(await state.getAttribute('title'),null);
    assert.deepEqual(await tooltip.locator(':scope > *').allTextContents(),[names[0],'Готово ×12']);
    await page.mouse.move(10,10);
    await panel.locator('.handle').focus();
    await page.keyboard.press('Tab');
    assert.ok(await panelName.evaluate(el=>el===document.activeElement));
    assert.equal(await panelName.getAttribute('aria-describedby'),'agentDetails');
    assert.equal(await panelName.getAttribute('aria-label'),names[0]+' · Переименовать профиль');
    assert.equal(await page.locator('article[data-id="1"] .name').textContent(),names[1]);
    assert.deepEqual(await viewportBounds(),grid);
    assert.equal(await bookmark.getAttribute('aria-pressed'),'true');
    await screenshot('long-panel-name');
    await page.keyboard.press('Escape');
    await tooltip.waitFor({state:'hidden'});
    assert.deepEqual(await viewportBounds(),grid);

    await page.click('#boardKeys');
    await page.getByRole('button',{name:'Atlas Live',exact:true}).click();
    await page.keyboard.press('F7');
    await page.click('#closeKeys');
    await page.keyboard.press('F7');
    await page.locator('#atlasDrawer[open]').waitFor();
    await page.frameLocator('#atlasDrawer iframe').locator('main').waitFor();
    assert.equal(await page.locator('#closeAtlas').textContent(),'Закрыть · Esc / F7');
    await screenshot('atlas-shortcut');
    await page.keyboard.press('F7');
    await page.locator('#atlasDrawer').waitFor({state:'hidden'});
  }

  await page.setViewportSize({width:980,height:720});
  assert.equal(await state.textContent(),'Готово ×12');
  const badgeName = panel.locator('.badge-name');
  assert.ok(await badgeName.evaluate(el=>el.scrollWidth>el.clientWidth));
  await openPanel();
  await panel.locator('.handle').focus();
  await page.keyboard.press('Tab');
  assert.equal(await panelName.getAttribute('aria-describedby'),'agentDetails');
  assert.equal(await tooltip.locator('p').textContent(),'Готово ×12');
  await page.keyboard.press('Escape');
  await page.keyboard.press('F9');
  assert.equal(await sidebar.getAttribute('aria-expanded'),'false');
  await sidebar.focus();
  await page.keyboard.press('Tab');
  await railButton.focus();
  assert.equal(await railButton.getAttribute('aria-describedby'),'agentDetails');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  assert.equal(await sidebar.getAttribute('aria-expanded'),'true');
  assert.ok(await search.evaluate(el=>el===document.activeElement));
  await search.press('Escape');
};
