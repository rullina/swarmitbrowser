const path=require('node:path');
const {openLocal}=require('./local_page.cjs');
const {checkOwnerView}=require('./owner_view_checks.cjs');
const root=path.resolve(__dirname,'..');
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
 try{
  const errors=[];
  async function openRoom(ratio){
    const viewport={width:Math.floor(2560/ratio),height:Math.floor(1440/ratio)};
    const p=await browser.newPage({viewport,deviceScaleFactor:ratio});
    p.setDefaultTimeout(4500);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await p.addInitScript(()=>{
      const profiles=Array.from({length:8},(_,i)=>({id:String(i),character:'Character '+i,photo:'logo.svg',name:'A',role:'Role',group:i===7?1:0,
         place:i<6?i+1:0,open:i<6,started:i<6,state:'idle',service:'ChatGPT',node:''}));
      let state={type:'sync',version:0,group:0,profiles,styles:['six','auto'],custom:[]};
      window.log=[];
      window.chrome.webview={
        addEventListener(event,callback){window.send=data=>callback({data:structuredClone(data)});},
        postMessage(message){
          const m=structuredClone(message);window.log.push(m);
          if(m.type==='ready')setTimeout(()=>window.send(state),0);
          if(m.type==='state'){
            state.profiles=m.profiles.map(x=>({...state.profiles.find(y=>y.id===x.id),...x}));state.styles=m.styles;state.custom=m.custom;state.version++;
            setTimeout(()=>window.send(state),0);
          }
        }
      };
    });
    await openLocal(p,'desk.html');
    await p.waitForFunction(()=>window.log.some(x=>x.views?.length===6));
    const first=await p.evaluate(()=>window.log.find(x=>x.views?.length===6));
    assert.equal(first.ratio,ratio);
    const boxes=first.views.map(v=>({
      x:Math.round(v.left*ratio), y:Math.round(v.top*ratio),
      w:Math.round(v.width*ratio), h:Math.round(v.height*ratio)
    }));
    for(const [i,b] of boxes.entries()){
      assert(b.w>700&&b.h>560&&b.x>=0&&b.y>=0&&b.x+b.w<=2560&&b.y+b.h<=1440);
      for(const a of boxes.slice(0,i))
        assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
    }
    return p;
  }
  for(const ratio of [1,1.5])await (await openRoom(ratio)).close();
  const p=await openRoom(1.25);
  const settled=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
  const last=kind=>p.evaluate(kind=>window.log.filter(x=>x.type===kind).at(-1),kind);
  const initial=await last('layout');
  assert.equal(await p.locator('#compare').isVisible(),false);
  for(const slot of [1,2,3,4,5,6]){
    await p.click('[data-slot="'+slot+'"] [title="Свернуть"]');
    await settled();
    const layout=await last('layout');
    assert.equal(layout.views.length,5);
    const id=String(slot-1),peer=String((slot+2)%6);
    assert(!layout.views.find(v=>v.id===id));
    for(const v of layout.views){
      const o=initial.views.find(x=>x.id===v.id);
      if(v.id===peer){assert(v.height>o.height*1.9);continue;}
      assert.deepEqual(v,o);
    }
    await p.keyboard.press(String(slot));
    await settled();
    assert.deepEqual((await last('layout')).views,initial.views);
  }
  // Folding both panels of the same column leaves two fixed shortcuts.
  for(const slot of [2,5])await p.click('[data-slot="'+slot+'"] [title="Свернуть"]');
  await settled();
  assert.deepEqual((await last('layout')).views,initial.views.filter(v=>!['1','4'].includes(v.id)));
  assert.deepEqual(await p.locator('article.folded').evaluateAll(nodes=>
    nodes.map(el=>[el.dataset.slot,el.getBoundingClientRect().height])),[['2',32],['5',32]]);
  for(const key of ['5','2'])await p.keyboard.press(key);
  await settled();
  assert.deepEqual((await last('layout')).views,initial.views);
  await p.click('[data-slot="3"] .copybar button');
  assert.equal((await last('copy')).text,'Your name is Character 2.');
  await p.click('#all');await p.getByText('Кнопки копирования',{exact:true}).click();
  assert.equal((await last('cover')).hidden,true);await p.fill('.editcopies textarea','123456');
  await p.click('#body .primary');await settled();
  assert.deepEqual((await last('state')).custom,['123456']);
  await p.click('#atlas');await settled();assert.equal((await last('layout')).views[0].id,'atlas');
  await p.evaluate(()=>window.send({type:'atlasOff'}));await settled();assert.equal((await last('layout')).views.length,6);
  await p.click('[data-slot="4"] [title="В группу 2"]');await settled();
  assert.equal((await last('state')).profiles[3].group,1);
  const tall=(await last('layout')).views.find(v=>v.id==='0');
  assert(tall.height>initial.views[0].height*1.9);
  assert.equal(tall.width,initial.views[0].width);
  assert.equal((await p.locator('.vacant').boundingBox()).height,32);
  await p.click('.vacant');await p.locator('#body .list button').last().click();await p.waitForSelector('#topic:has-text("Кто я?")');
  await p.fill('#body input:first-of-type >> nth=0','Build');
  await p.click('#body .primary');await settled();assert.equal((await last('state')).profiles[7].place,4);
  await p.click('#all');await p.locator('#body .list button').first().click();await settled();
  assert.equal((await last('command')).ids.length,6);
  await p.click('#arrange');
  await p.click('[data-layout="balanced"]');
  await settled();
  assert.deepEqual((await last('state')).styles,['balanced','auto']);
  for(const slot of [2,5,4])await p.click('[data-slot="'+slot+'"] [title="Свернуть"]');
  await settled();
  const resized=(await last('layout')).views;
  assert.equal(resized.length,3);
  const first=resized.find(v=>v.id==='0');
  assert(first.width>tall.width&&first.width<=first.height);
  for(const v of resized.filter(v=>v.id!=='0')){
    const prior=initial.views.find(a=>a.id===v.id);
    assert(Math.abs(v.width-prior.width)<1&&Math.abs(v.left-prior.left)<1);
  }
  await p.evaluate(()=>window.send({type:'sync',version:100,group:0,styles:['auto','auto'],
    profiles:[{id:'0',name:'Test',photo:'logo.svg',place:1,group:0,open:true,started:true}]}));
  await settled();
  const single=await p.locator('article').boundingBox();
  assert.equal(single.width,single.height);
  assert(Math.abs(single.x*2+single.width-p.viewportSize().width)<1);
  await p.click('[title="Развернуть"]');
  await settled();
  assert((await p.locator('article').boundingBox()).width>single.width);
  assert.deepEqual(errors,[]);
  console.log('Mock host OK · 6 panels and folded column, 2560×1440 at 100/125/150% · copy · atlas · move · first role · multi-settings');
  const map=await browser.newPage();
  await map.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<section id="live-cards"><button id="live-job-r-first" class="live-card" data-status="Назначено"><strong>Серега · Тест</strong></button></section>'}));
  await map.goto('https://rullina.github.io/kvartal01/#development?worldId=kvartal01&nodeId=r-first');
  const script=fs.readFileSync(path.resolve(root,'SwarmItBrowser/desk/atlas.js'),'utf8');
  assert.equal((await map.evaluate(script+'([])'))[0].node,'r-first');
  for(let i=0;i<2;i++)await map.evaluate(script+'([{labels:["Серёга"],photo:"data:image/png;base64,ABCD"}])');
  assert.equal(await map.locator('#live-cards img').count(),1);
  console.log('Local Atlas DOM OK');
  await checkOwnerView(browser);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
