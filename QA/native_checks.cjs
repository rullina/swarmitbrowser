const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const url=file=>pathToFileURL(path.resolve(root,file)).href;
const output=file=>path.resolve(__dirname,'output',file);
require('node:fs').mkdirSync(path.resolve(__dirname,'output'),{recursive:true});
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
 try{
  const p=await browser.newPage({viewport:{width:2560,height:1440},deviceScaleFactor:1.25});
  p.setDefaultTimeout(4500);
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.addInitScript(()=>{
    const profiles=Array.from({length:8},(_,i)=>({id:String(i),character:'Персонаж '+i,photo:'logo.svg',name:'А',role:'Роль',group:i===7?1:0,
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
  await p.goto(url('SwarmItBrowser/desk/desk.html'));
  const settled=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
  const last=kind=>p.evaluate(kind=>window.log.filter(x=>x.type===kind).at(-1),kind);
  await p.waitForFunction(()=>window.log.some(x=>x.views?.length===6));
  const initial=await last('layout');
  assert.equal(initial.ratio,1.25);
  assert(initial.views.every(v=>v.width>700&&v.height>560));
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
  await p.click('[data-slot="3"] .copybar button');
  assert.equal((await last('copy')).text,'Твоё имя — Персонаж 2.');
  await p.click('#all');await p.getByText('Кнопки копирования',{exact:true}).click();
  assert.equal((await last('cover')).hidden,true);await p.fill('.editcopies textarea','123456');
  await p.click('#body .primary');await settled();
  assert.deepEqual((await last('state')).custom,['123456']);
  await p.click('#atlas');await settled();assert.equal((await last('layout')).views[0].id,'atlas');
  await p.evaluate(()=>window.send({type:'atlasOff'}));await settled();assert.equal((await last('layout')).views.length,6);
  await p.click('[data-slot="4"] [title="В группу 2"]');await settled();
  assert.equal((await last('state')).profiles[3].group,1);
  await p.click('.vacant');await p.locator('#body .list button').last().click();await p.waitForSelector('#topic:has-text("Кто я?")');
  await p.fill('#body input:first-of-type >> nth=0','Сборка');
  await p.click('#body .primary');await settled();assert.equal((await last('state')).profiles[7].place,4);
  await p.click('#all');await p.locator('#body .list button').first().click();await settled();
  assert.equal((await last('command')).ids.length,6);
  assert.deepEqual(errors,[]);
  console.log('Mock host OK · 6 native layout round trips, 2K, 125% · copy · atlas · move · first role · multi-settings');
  const map=await browser.newPage();
  await map.route('**/*',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<section id="live-cards"><button id="live-job-r-first" class="live-card" data-status="Назначено"><strong>Серега · Тест</strong></button></section>'}));
  await map.goto('https://rullina.github.io/kvartal01/#development?worldId=kvartal01&nodeId=r-first');
  const script=fs.readFileSync(path.resolve(root,'SwarmItBrowser/desk/atlas.js'),'utf8');
  assert.equal((await map.evaluate(script+'([])'))[0].node,'r-first');
  for(let i=0;i<2;i++)await map.evaluate(script+'([{labels:["Серёга"],photo:"data:image/png;base64,ABCD"}])');
  assert.equal(await map.locator('#live-cards img').count(),1);
  console.log('Local Atlas DOM OK');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
