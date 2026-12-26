module.exports = async function(page,assert,profiles,send,last) {
  const search = page.locator('#filter');
  const match = page.locator('#profiles .match');
  if (await search.isVisible()) await page.click('#sidebar');
  const active = await page.locator('article.active').getAttribute('data-id');
  // On a Russian keyboard, the physical K key types Cyrillic El.
  await page.dispatchEvent('body','keydown',{code:'KeyK',key:'л',ctrlKey:true,bubbles:true});
  assert.ok(await search.evaluate(node=>node===document.activeElement));
  await page.keyboard.insertText('т');
  assert.equal(await match.locator('.agent-name').innerText(),'Тайлер');
  await search.press('ArrowDown');
  assert.equal(await match.locator('.agent-name').innerText(),'Тейт');
  await send({type:'roster',profiles:profiles.map(p=>p.id==='10'?{...p,state:'done'}:p)});
  assert.equal(await match.locator('.agent-name').innerText(),'Тейт');
  assert.equal(await page.locator('article.active').getAttribute('data-id'),active);
  await search.press('ArrowUp');
  await search.press('Enter');
  assert.equal(await page.locator('article.active').getAttribute('data-id'),'5');
  await page.keyboard.press('Control+k');
  await search.fill('NONEXISTENT');
  assert.ok(await page.locator('#boardSidebar .no-match').isVisible());
  await search.press('Enter');
  assert.equal(await page.locator('article.active').getAttribute('data-id'),'5');
  await search.press('Escape');
  assert.equal(await search.inputValue(),'');
  assert.equal(await page.locator('#profiles .agent-button').count(),profiles.length);
  const count = page.locator('.profile-page').filter({has:page.locator('#profile-0')}).locator('.page-count');
  const headingHeight = await count.evaluate(node=>node.parentElement.offsetHeight);
  const total = await count.textContent();
  for (const query of ['серега','серёга']) {
    await search.fill(query);
    assert.equal(await match.locator('.agent-name').innerText(),'Серёга');
    assert.equal(await count.textContent(),'1 из '+total);
    assert.ok(await count.evaluate((node,height)=>node.parentElement.offsetHeight===height &&
      getComputedStyle(node).whiteSpace==='nowrap',headingHeight));
  }
  const withCallsign = profiles.map(p=>['0','11'].includes(p.id)?{...p,character:'Контур-7'}:p);
  await send({type:'roster',profiles:withCallsign});
  await search.fill('контур-7');
  assert.equal(await match.getAttribute('data-id'),'0');
  await search.press('ArrowDown');
  assert.equal(await match.getAttribute('data-id'),'11');
  await send({type:'roster',profiles:withCallsign.map(p=>p.id==='11'?{...p,state:'done',unread:12}:p)});
  assert.equal(await match.getAttribute('data-id'),'11');
  assert.equal(await match.locator('.agent-status').textContent(),'Готово ×12');
  assert.equal(await count.textContent(),'1 из '+total);
  await search.press('Escape');
  assert.equal(await count.textContent(),total);
  await search.fill('ярик');
  await search.press('Enter');
  assert.equal((await last('external')).id,'11');
  await page.keyboard.press('Control+k');
  await search.press('Escape');
  await search.press('Escape');
  await send({type:'roster',profiles});
};
