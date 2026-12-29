const path=require('node:path');
const {openLocal}=require('./local_page.cjs');
const output=file=>path.resolve(__dirname,'output',file);
require('node:fs').mkdirSync(path.resolve(__dirname,'output'),{recursive:true});
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
try{
 const p=await browser.newPage({viewport:{width:1600,height:960}});
 p.setDefaultTimeout(4000);
 const errors=[];
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.on('pageerror',m=>{errors.push(m.message);console.log(m.message)});
 await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}));
 await openLocal(p,'SwarmIt-Prototype.html');
 const click=s=>p.locator(s).first().click(), n=()=>p.locator('article').count();
 assert.equal(await n(),6);await p.screenshot({path:output('SwarmIt-Workspace.png')});
 await click('#versus');
 assert.equal(await p.locator('#topic').textContent(),'Two groups on a 2560 × 1440 display');
 assert.match(await p.locator('#body .callout').textContent(),/keep Chrome as a backup/);
 await p.screenshot({path:output('versus.png')});await click('#close');
 await p.locator('textarea').first().fill('123456');assert.equal(await n(),6);
 const geometry=()=>p.locator('article').evaluateAll(nodes=>Object.fromEntries(nodes.map(el=>{const {x,y,width,height}=el.getBoundingClientRect();return [el.dataset.slot,{x,y,width,height}]})));
 const initial=await geometry();
 await click('article [title="Свернуть"]');assert.equal(await n(),6);
 const folded=await geometry();assert.equal(folded[1].height,32);
 for(const i of [2,3,5,6])assert.deepEqual(folded[i],initial[i]);
 assert.ok(folded[4].height>initial[4].height*1.6);
 await p.screenshot({path:output('SwarmIt-Folded.png')});
 await p.keyboard.press('1');assert.deepEqual(await geometry(),initial);assert.equal(await n(),6);assert.equal(await p.locator('textarea').first().inputValue(),'123456');
 await click('article .copybar button');
 assert.equal(await p.evaluate(()=>window.copied),'Your name is Тони.');
 assert.equal(await p.locator('textarea').first().inputValue(),'123456');
 await click('#all');await p.getByText('Кнопки копирования',{exact:true}).click();
 await p.getByText('＋ Кнопка',{exact:true}).click();
 await p.locator('.editcopies textarea').last().fill('My role is {роль}');
 await click('#body .primary');
 await p.locator('[data-slot="3"] .copybar button').last().click();
 assert.equal(await p.evaluate(()=>window.copied),'My role is Interface');
 await click('article [title="В группу 2"]');assert.equal(await n(),5);await click('[data-group="1"]');assert.equal(await n(),4);
 assert.match(await p.locator('[data-id="chat-14"] textarea').inputValue(),/123456/);
 await click('[data-mode="chrome"]');assert.equal(await p.locator('.chrome-strip').count(),0);assert(await p.locator('#windowsBar').isVisible());await click('#all');await click('#body .list button');assert.equal(await p.locator('article h2').count(),4);
 const returnPaths=p.locator('article [title="Back to chat"] path');
 assert.equal(await returnPaths.count(),4);
 assert(await returnPaths.evaluateAll(paths=>paths.every(path=>path.getTotalLength()>0)));
 await click('#all');await p.locator('#body .list button').nth(1).click();
 await click('article [title="Развернуть"]');assert.equal(await n(),1);await p.keyboard.press('Escape');assert.equal(await n(),4);
 await click('[data-group="0"]');await click('#add');await click('#close');
 for (const [width,height] of [[2560,1440],[1920,1080],[1366,768],[1280,820],[930,640]]){
   await p.setViewportSize({width,height});
   const grid=await geometry();
   assert.equal(new Set(Object.values(grid).map(v=>v.x)).size,3,'Three columns at '+width);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.equal(await p.locator('article .tab').evaluateAll(tabs=>
     tabs.filter(tab=>tab.scrollWidth>tab.clientWidth+1).length),0,'Header overflow at '+width);
 }
 assert.deepEqual(errors,[]); console.log("Prototype OK");
}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
