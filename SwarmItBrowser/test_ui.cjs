/* Offline logic test with mock rendering primitives. Does not control a browser. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
class MockNode {
  constructor(tag=''){
    this.tagName=tag;
    this.hidden=false;this.attrs={};this.children=[];this.value='';this.textContent='';this.dataset={};
    this.classList={toggle(){},add(){},remove(){}};
    this.style={setProperty(){}};this.className='';
    this.title='';this.checked=false;this.open=false;
  }
  querySelectorAll(){return []}
  getAttribute(k){return this.attrs[k]}
  byClass(key){return this.children.find(ch=>ch.className?.split(' ').includes(key))}
  setAttribute(k,v){this.attrs[k]=v}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=[...items]}
  reset(){} focus(){} select(){} showModal(){this.open=true} close(){this.open=false} scrollIntoView(){}
}
const nodes={};
const html=fs.readFileSync('ui/index.html','utf8');
for(const id of html.matchAll(/\bid="([^"]+)"/g)) nodes[id[1]]=new MockNode();
nodes.sort.parentElement=new MockNode();
let list=[],serial=0;
const proxies=[{id:11,label:'Test',revision:1,address:'socks5://192.0.2.7:1080',status:'ok',ip:'192.0.2.4',checked:Date.now()/1000,uses:0,ms:160}];
const act=async (url,o)=>{
 const payload=JSON.parse(o.body);
 let resp={};
 if(payload.action==='list')resp={proxies,receiver:true,browsers:['Chrome','Edge'],profiles:[...list].reverse().map(x=>({...x})),location:'local'};
 else if(payload.action==='create'||payload.action==='copy'){
   assert(payload.proxy.includes('://'));assert(payload.engine);
   assert(!Object.hasOwn(payload,'character'));
   if (payload.action==='copy')assert.equal(payload.id,1);
   list.push({...payload,name:payload.name || 'Лизок',id:++serial,number:serial,revision:1,usage:{},archived:!!payload.github_template});resp={id:serial};
 }else if(payload.action==='usage_save'){
    list.find(x=>x.id===payload.id).usage={five:payload.five,week:payload.week,stamp:Date.now()/1000,source:'manual'};
 }else if(payload.action==='proxy_new'){
    proxies.push({...payload,id:12,revision:1,uses:0});
 }else if(payload.action==='usage_setup'){
    resp={path:'demo/extension'};
 }else if(['archive','restore'].includes(payload.action))list.find(x=>x.id===payload.id).archived=payload.action==='archive';
 return {status:200,ok:true,json:async()=>resp};
};
const context={
 window:{},document:{body:new MockNode(),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:(tag)=>new MockNode(tag),
   createTextNode:txt=>txt,createElementNS:(ns,tag)=>new MockNode(tag),getElementById:id=>nodes[id]},
 sessionStorage:{setItem(){}},location:{hash:'#demonstration'},history:{replaceState(){}},setInterval(){},setTimeout(){},clearTimeout(){},
 Option:class {constructor(k,v){this.value=v??k}},fetch:act,AbortSignal,assert,nodes
};
const testScript=String.raw`
(async()=>{
 await refresh(true);assert(!nodes.welcome.hidden);assert(nodes.swarmHud.hidden);
 const savedProxies=state.proxies;
 state.proxies=[];render();
 assert(!nodes.firstProxy.hidden && nodes.first.hidden && nodes.firstTemplate.hidden);
 nodes.add.onclick();assert(nodes.proxyEditor.open && !nodes.editor.open);nodes.proxyEditor.close();
 state.proxies=savedProxies;render();
 nodes.add.onclick();assert.equal(nodes.initSite.value,'github.com');
 assert.equal(nodes.preset.value,savedProxies[0].address);nodes.editor.close();
 const seed={id:'seed',name:'GitHub',github_template:true,archived:true,proxy:savedProxies[0].address};
 state.profiles=[seed];render();
 nodes.firstTemplate.onclick();assert.equal(nodes.profileAccountTemplateId.value,seed.id);
 assert.equal(nodes.preset.value,seed.proxy);nodes.editor.close();
 state.profiles=[{...seed,running:true}];render();
 nodes.firstTemplate.onclick();assert.equal(page,'templates');assert(!nodes.editor.open);
 state.profiles=[seed,{...seed,id:'other'}];navigate('all');
 nodes.add.onclick();assert.equal(page,'templates');assert(!nodes.editor.open);
 state.profiles=[];navigate('all');
 nodes.first.onclick();assert(nodes.editor.open);
 assert.equal(nodes.profileAccountTemplateId.value,'');
 assert.equal(nodes.character,undefined);
 assert.equal(nodes.profileTags.value,'');
 nodes.name.value='Cozy';nodes.engine.value='Chrome';nodes.endpoint.value='socks5://192.0.2.7:1080';nodes.collection.value='Home';
 nodes.endpoint.oninput();assert.equal(nodes.scheme.value,'socks5');
 await nodes.form.onsubmit({preventDefault(){}});
 assert.equal(nodes.total.textContent,1);assert.equal(nodes.rows.children.length,1);
 assert.equal(state.profiles[0].proxy,'socks5://192.0.2.7:1080');
 assert.equal(nodes.editor.open,false);
 assert(nodes.welcome.hidden && !nodes.swarmHud.hidden);
 assert.match(nodes.toast.textContent,/Открыть доску/);
 const originalFetch=fetch, launches=[];
 fetch=(url,opts)=>{
   if(JSON.parse(opts.body).action!=='open_browser')return originalFetch(url,opts);
   return new Promise(resolve=>launches.push(resolve));
 };
 nodes.openBrowser.onclick();assert(nodes.boardPlan.open);nodes.planAll.onclick();
 const opening=nodes.planLaunch.onclick();
 assert.equal(nodes.openBrowser.getAttribute('aria-busy'),'true');
 assert.equal(nodes.boardLabel.textContent,'Открываем…');
 await refresh(true);
 assert(nodes.openBrowser.disabled);
 await nodes.openBrowser.onclick();
 assert.equal(launches.length,1);
 launches.shift()({status:400,ok:false,json:async()=>({error:'Check WebView2'})});
 await opening;
 assert(!nodes.boardError.hidden && !nodes.openBrowser.disabled);
 assert.equal(nodes.boardErrorText.textContent,'Check WebView2');
 assert.equal(nodes.boardLabel.textContent,'Открыть доску');
 const retry=nodes.planLaunch.onclick();
 assert(nodes.boardError.hidden);
 launches.shift()({status:200,ok:true,json:async()=>({})});
 await retry;
 assert.equal(nodes.openBrowser.getAttribute('aria-busy'),'false');
 assert(!nodes.openBrowser.disabled && nodes.boardError.hidden);
 assert.match(nodes.toast.textContent,/отдельном окне/);
 fetch=originalFetch;
 const letter=nodes.rows.children[0].byClass('id-cell').byClass('id-text').byClass('id-title').byClass('num-pill');
 assert.match(letter.textContent,/^[А-ЯЁA-Z]$/);
 const tools=nodes.rows.children[0].byClass('tools').children;
 tools.find(b=>b.title==='Копировать профиль').onclick();
 assert(!nodes.copyInfo.hidden);assert.equal(nodes.name.value,'');assert.equal(nodes.collection.value,'Home');
 nodes.endpoint.value='proxy.example.com:8070';nodes.scheme.value='https';nodes.bookmarks.checked=false;
 await nodes.form.onsubmit({preventDefault(){}});
 assert.equal(nodes.rows.children.length,2);assert.equal(state.profiles[0].proxy,'https://proxy.example.com:8070');
 nodes.search.value='192.0.';nodes.search.oninput();assert.equal(nodes.rows.children.length,1);
 nodes.search.value='';render();
 await action('archive',state.profiles[0]);assert.equal(nodes.rows.children.length,1);
 navigate('archive');assert.equal(nodes.rows.children.length,1);
 await action('restore',state.profiles[0]);navigate('all');
 assert.equal(nodes.rows.children.length,2);
 navigate('proxies'); assert.equal(nodes.bookRows.children.length,1);
 nodes.add.onclick();assert(nodes.proxyEditor.open);nodes.proxyLabel.value='Name';nodes.proxyInput.value='http://second.example:8080';
 nodes.proxyInput.oninput();await nodes.proxyForm.onsubmit({preventDefault(){}});
 assert.equal(nodes.bookRows.children.length,2);
 navigate('all');nodes.add.onclick();assert.equal(nodes.formTitle.textContent,'Новый профиль');
 nodes.preset.value=state.proxies[0].address;nodes.preset.onchange();
 assert.equal(nodes.endpoint.value,'192.0.2.7:1080');nodes.editor.close();
 const allowanceCell=nodes.rows.children[0].byClass('allowance');allowanceCell.onclick();assert(nodes.limits.open);
 await nodes.prepare.onclick();assert.equal(nodes.addonPath.value,'demo/extension');
 nodes.five.value='0';nodes.week.value='98';await nodes.usageForm.onsubmit({preventDefault(){}});
 const bars=nodes.rows.children[0].byClass('allowance');
 assert.equal(bars.children[0].children[1].value,0);assert.equal(bars.children[1].children[1].value,98);
 assert.equal(bars.children[0].children[2].textContent,'0%');
 const selectedRow=nodes.rows.children[0].byClass('launch-cell').children[0];
 selectedRow.checked=true;selectedRow.onchange();
 assert.equal(selectedIds.size,1);
 nodes.search.value='no-result';render();assert.equal(selectedIds.size,0);
 assert(nodes.bulkBar.hidden);
 assert.equal(chatMeta('done').label,'Готово!');
 state.rofl=true;assert.match(chatMeta('done').label,/Слоп/);
 updateDynamicLogo([{chat_status:{state:'done',unread:2}}]);
 assert.match(nodes.brandBtn.innerHTML,/#22c55e/);
 assert.match(nodes.brandBtn.innerHTML,/>2<\/text>/);
 assert.equal(pickBestJuicer().id,1);
 assert.equal(typeof nodes.openGroups.onclick,'function');
 assert.match(SwarmFaces.svg('01-serega-pirat',32),/avatars\/32px\/01-serega-pirat/);
 assert.match(SwarmFaces.svg('16-jarvis',64),/avatars\/large\/16-jarvis/);
 const team=[{id:1,character:'Гузлик',badge:'1Г'},{id:2,character:'Жабка',badge:'2Ж'}];
 assert.equal(jumpTarget(' #2ж ',team).id,2);
 assert.equal(jumpTarget('ж',team).id,2);
 assert.equal(jumpTarget('1Г',team).id,1);
 assert.equal(jumpTarget('no match',team),null);
 assert.equal(jumpTarget('',team.slice(0,1)),null);
 const flags=window.PolkaMascots;
 assert.equal(flags.proxyCountryCode('Нидерланды · 3'),'NL');
 assert.equal(flags.proxyCountryCode('CA 01'),'CA');
 assert.equal(flags.proxyCountryCode('США'),'US');
 assert.equal(flags.proxyCountryCode('UK'),'GB');
 assert.match(flags.proxyFlagSvg('Лондон UK'),/#1f3b82/);
 assert.equal(flags.proxyCountryCode('Компьютер'),'');
 const portraitIds=['duck','frog','capybara','cat','axolotl','raccoon','bunny','shiba','fox','owl','octopus','panda','penguin','hamster','bear'];
 const views=portraitIds.map(id=>SwarmFaces.svg(id,26));
 assert.equal(new Set(views).size,15);
 assert(views.every(v=>v.includes('faces-1.png')));
 for(const id of portraitIds) {
   const [x,y,w,h]=SwarmFaces.box(id);
   assert(x>=0&&y>=0&&w>0&&h>0&&x+w<=1619&&y+h<=971);
 }
 const template=state.profiles[0];template.creds_count=1;
 edit('create');
 nodes.profileAccountTemplate.onclick();assert(nodes.accountTemplatePicker.open);
 nodes.accountTemplateChoice.value=template.id;
 nodes.applyAccountTemplate.onclick();
 assert.equal(nodes.profileAccountTemplateId.value,template.id);
 assert.equal(nodes.home.value,'https://chatgpt.com/');
 nodes.editor.close();
 nodes.bulkAccountTemplate.onclick();assert(nodes.accountTemplatePicker.open);
 nodes.accountTemplateChoice.value=template.id;
 nodes.applyAccountTemplate.onclick();
 assert.equal(nodes.bulkAccountTemplateId.value,template.id);
 assert(nodes.bulkTemplate.disabled);
 setTemplateButton('bulk',null);
 nodes.starterPack.checked=true;nodes.starterPack.onchange();
 assert(nodes.bulkSource.hidden && nodes.bulkTemplate.disabled);
 nodes.starterPack.checked=false;nodes.starterPack.onchange();
 assert(!nodes.bulkSource.hidden);
 navigate('templates');assert(!nodes.emptyCreateTemplate.hidden);
 nodes.emptyCreateTemplate.onclick();assert(nodes.editor.open);
 assert.equal(nodes.profileTags.value,'');
 nodes.name.value='GitHub';nodes.engine.value='Chrome';nodes.endpoint.value='proxy.example:8080';
 nodes.profileTags.value='Бизнес';
 await nodes.form.onsubmit({preventDefault(){}});
 assert.equal(nodes.templateCount.textContent,1);assert.equal(nodes.archived.textContent,0);
 assert.equal(nodes.rows.children.length,1);
 nodes.search.value='бизнес';nodes.search.oninput();assert.equal(nodes.rows.children.length,1);
 const templateTools=nodes.rows.children[0].byClass('tools').children;
 templateTools.find(b=>b.title==='Создать профиль из шаблона').onclick();
 assert.equal(nodes.profileTags.value,'Бизнес');assert.equal(nodes.endpoint.value,'proxy.example:8080');
 nodes.editor.close();
 templateTools.find(b=>b.title==='Создать несколько профилей из шаблона').onclick();
 assert.equal(nodes.bulkTags.value,'Бизнес');assert.equal(nodes.bulkCloneCount.value,'1');
 nodes.bulkDialog.close();
 const pendingReads=[],applied=[];
 const fire=coalescedRefresh(()=>new Promise(r=>pendingReads.push(r)),v=>applied.push(v),e=>{throw e});
 const first=fire();
 fire();fire(true);fire(true);
 assert.equal(pendingReads.length,1);
 pendingReads.shift()('stale');await Promise.resolve();
 assert.equal(pendingReads.length,1);
 pendingReads.shift()('fresh');await first;
 assert.deepEqual(applied,['fresh']);
 return 'OK: first board launch, retry, refresh, unread logo, mode, selection,  proxies, usage bars, extension form, new, edit form, pasted proxy parsing, copy dialog, search, archive, restore.'
})()`;
vm.runInNewContext(['mascots','faces','refresh','status','ui','vault'].map(f=>fs.readFileSync('ui/'+f+'.js','utf8')).join('\n')+'\n'+testScript,context).then(console.log).then(checkProxyMessages).catch(e=>{console.error(e);process.exitCode=1});
async function checkProxyMessages() {
  for (const lang of ['en','ru']) {
    const reason = "Не найден адрес прокси";
    const expected = lang === 'en' ? "Could not resolve the proxy address." : reason;
    const script = ['mascots','faces','refresh','status','ui','vault'].map(f=>fs.readFileSync('ui/'+f+'.js','utf8')).join('\n');
    const api = vm.runInNewContext(script + '\n({detail, testProxy, managerMessage})', {
      ...context,document:{...context.document,documentElement:{lang}},
      fetch:(url,opts)=>JSON.parse(opts.body).action === 'proxy_test'
        ? Promise.resolve({status:200,ok:true,json:async()=>({status:'error',reason})})
        : act(url,opts)
    });
    const q={...proxies[0], status:'error', reason};
    assert(api.detail(q).startsWith(expected+' · '));
    await api.testProxy(q);
    assert.equal(nodes.toast.textContent,q.label+' · '+expected);
    assert.equal(q.reason,reason);
    assert.equal(api.managerMessage('Unknown reason'),'Unknown reason');
  }
}
