const path=require('node:path');
const {openLocal}=require('./local_page.cjs');
const output=file=>path.resolve(__dirname,'output',file);
require('node:fs').mkdirSync(path.resolve(__dirname,'output'),{recursive:true});
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
 try {
  const p=await b.newPage({viewport:{width:1200,height:770}});
  p.setDefaultTimeout(3000);
  const errors=[];
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await openLocal(p,'SwarmIt-Grid-Demo.html');
  await p.waitForSelector('.tile-role');
  await p.screenshot({path:output('SwarmIt-Grid.png')});
  await p.locator('.tile-role').first().fill('Главный');
  await p.locator('.tile-handle').first().dragTo(p.locator('.tile').nth(3));
  assert.equal(await p.locator('.tile-role').nth(3).inputValue(),'Главный');
  await p.click('#secondDesk');
  assert.equal(await p.locator('.desk').count(),2);
  const tiles=p.locator('.desk').first().locator('.tile');
  const fullHeight=await tiles.first().boundingBox();
  assert(fullHeight.height>=250);
  await p.locator('.tile-cross').first().click();
  assert.equal(await p.locator('.desk').first().locator('.tile').count(),2);
  const remaining=await tiles.first().boundingBox();
  assert.equal(remaining.width,fullHeight.width);
  assert.equal(remaining.height,fullHeight.height);
  await p.click('#saveLayout');
  await p.selectOption('#planList','demo4');
  assert.equal(await p.locator('.tile').count(),4);
  await p.click('[data-preset=focus]');
  console.log('Demo checks',errors);
  assert.deepEqual(errors,[]);
 }finally {await b.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
