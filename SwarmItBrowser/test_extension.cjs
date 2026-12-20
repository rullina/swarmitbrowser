/* Offline MV3 fixtures. No browser, accounts or network required. */
const assert=require('node:assert/strict'), vm=require('node:vm'),fs=require('node:fs');
const script=file=>fs.readFileSync('extension/'+file,'utf8');
const {readAllowance}=require('./extension/parse.js');
let receive,removed,installed,interval,refreshed=false,clock=30000;
const url='https://chatgpt.com/codex/settings/usage';
const sender={tab:{id:5},frameId:0,id:'test',url};
const requests=[],badges=[];
const POLKA_LOGIN_ROUTES={'github.com':['/login','/sessions/two-factor'],'chatgpt.com':['/auth/login'],'auth.openai.com':['/log-in','/mfa-challenge']};
const session={};
const chrome={
 storage:{session:{
   async set(values){Object.assign(session,values);},
   async get(key){return {[key]:session[key]};},
   async remove(keys){for(const key of keys)delete session[key];}
 }},
 action:{async setTitle(){},async setBadgeText({text}){badges.push(text);},async setBadgeBackgroundColor(){}},
 tabs:{onRemoved:{addListener(fn){removed=fn;}}},
 runtime:{onInstalled:{addListener(fn){installed=fn;}},id:'test',getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener(fn){receive=fn;}},
   sendMessage(data){return new Promise(resolve=>receive(data,sender,resolve));}}
};
const fetch=async (target,options)=>{
 const body=JSON.parse(options.body);
 requests.push({target,options,body});
 return {ok:true,json:async()=>{
   if(target.endsWith('/login_totp')) return {status:'ready',code:'123456'};
   if(target.endsWith('/site_credentials')) {
     const {field}=body;
     if(field) return {value:field==='password'?'test-password':'test-login'};
     return {entries:[{id:18,login:'test-login',site:'demo.example',has_password:true}]};
   }
   return {reload:true};
 }};
};
vm.runInNewContext(script('worker.js'),{chrome,fetch,AbortSignal,URL,POLKA_LOGIN_ROUTES,LOCAL_BINDING:'local-demo',POLKA_PROFILE:{number:15,character:'Усач',badge:'15У'},importScripts(){},setTimeout(){}});
assert.deepEqual(badges,['У']);
assert.match(script('sidepanel.html'),/id="copybar"/);
assert.match(script('sidepanel.html'),/src="prompts.js"/);
assert.doesNotMatch(script('panel.js'),/clipboard\.read|execCommand/);
for(const page of ['popup.html','sidepanel.html','newtab.html']) assert.match(script(page),/src="faces.js"/);
const manifest=JSON.parse(script('manifest.json'));
assert.equal(manifest.action.default_popup,'popup.html');
assert.equal(manifest.side_panel.default_path,'sidepanel.html');
for (const c of manifest.content_scripts) {
  if (c.js.includes('site_credentials.js')) {
    assert.deepEqual(c.matches,['https://*/*']);
    assert.equal(c.all_frames,undefined);
    assert.equal(c.world,undefined);
  } else {
    for (const match of c.matches) assert.match(match,/^https:\/\/(?:chatgpt\.com|github\.com|auth\.openai\.com)\//);
  }
}
for(const bad of [{...sender,url:'https://chatgpt.com/'},{...sender,frameId:22},{...sender,id:'other'}]){
 assert.equal(receive({five:1,week:2},bad,()=>{}),undefined);
}
assert.equal(receive({five:108,week:12},sender,()=>{}),undefined);
assert.equal(requests.length,0);
installed();
assert.equal(requests[0].target,'http://127.0.0.1:38746/profile');
assert.deepEqual(requests.shift().body,{binding:'local-demo'});
const page={innerText:''};
const ctx={chrome,readAllowance,location:{origin:'https://chatgpt.com',pathname:'/codex/settings/usage',hash:'',reload(){refreshed=true;}},
 document:{body:page,querySelector(selector){return selector==='main'?page:null;},addEventListener(){}},
 setInterval(fn){interval=fn;},Date:{now:()=>clock}};
vm.runInNewContext(script('watch.js'),ctx);
function checkChat() {
 const events={},timers=new Map(), states=[];
 let poll, focus=false, stop=true, alert='', serial=0;
 const visible={closest(){return null;},matches(){return false;},getBoundingClientRect(){return {width:20,height:30}}};
 const answer={...visible,querySelector:sel=>sel.includes('copy-turn-action')?visible:null,
  getAttribute:key=>key==='data-message-author-role'?'assistant':'fixture'};
 const win={addEventListener(n,f){events[n]=f;}};
 win.top=win;
 const doc={hidden:true,hasFocus:()=>focus,querySelector:()=>null,documentElement:{},
  querySelectorAll(selector){
    if(selector.includes('#prompt-textarea')) return [visible];
    if(selector==='[data-message-author-role]') return stop?[]:[answer];
    if(selector.includes('stop-button')) return stop?[visible]:[];
    if(selector.includes('role="alert"')) return alert?[{...visible,innerText:alert}]:[];
    return [];
  },addEventListener(n,f){events[n]=f;}};
 const loc={origin:'https://chatgpt.com',hostname:'chatgpt.com',pathname:'/c/demo'};
 const run=delay=>{
   const key=[...timers.keys()].find(k=>timers.get(k).delay===delay);
   assert(key,'missing timer '+delay);
   const item=timers.get(key);timers.delete(key);item.fn();
 };
 vm.runInNewContext(fs.readFileSync('desk/observe.js','utf8')+'\n'+script('chat_status.js'),{
  window:win,document:doc,location:loc,MutationObserver:class{observe(){}},
  getComputedStyle:()=>({visibility:'visible'}),Date:{now:()=>clock},
  chrome:{runtime:{async sendMessage(m){states.push(m.state);return {ok:true};}}},
  setTimeout(fn,delay){timers.set(++serial,{fn,delay});return serial;},
  clearTimeout(id){timers.delete(id);},setInterval(fn){poll=fn;}
 });
 assert.equal(states.at(-1),'generating');
 stop=false;poll();stop=true;poll();assert.equal(timers.size,0);
 stop=false;poll();run(650);assert.equal(states.at(-1),'done');
 clock+=150000;poll();assert.equal(states.at(-1),'done');
 doc.hidden=false;focus=true;events.focus();events.blur();assert.equal(timers.size,0);
 events.focus();events.wheel({isTrusted:false});assert.equal(states.at(-1),'done');
 run(1200);assert.equal(states.at(-1),'idle');
 stop=true;poll();stop=false;alert='Вы достигли лимита';poll();assert.equal(states.at(-1),'limit');
 alert='';poll();assert.equal(states.at(-1),'idle');
 loc.origin='https://auth.openai.com';poll();assert.equal(states.at(-1),'login');
}
(async()=>{
 page.innerText='Private sample\n5 hour limit\n74% remaining\nWeekly limit\n90% used';
 await interval();
 assert.equal(requests[0].target,'http://127.0.0.1:38746/snapshot');
 assert.deepEqual(requests[0].body,{binding:'local-demo',five:74,week:10});
 assert.equal(requests[0].options.credentials,'omit');
 clock+=11000;await interval();assert.equal(requests.length,1);
 ctx.location.pathname='/c/example';sender.url='https://chatgpt.com/c/example';
 ctx.readWebQuota=()=>({status:'missing'});
 page.innerText='Weekly limit\n9% remaining';
 clock+=610000;await interval();assert.equal(requests.length,2);assert.equal(refreshed,false);
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',sample:{status:'missing'}});
 assert.equal(requests.at(-1).target,'http://127.0.0.1:38746/web_limits');
 ctx.location.pathname='/codex/settings/usage';sender.url=url;
 await interval();assert.equal(refreshed,false);
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',five:null,week:9});
 clock+=610000;await interval();assert.equal(refreshed,false);
 await Promise.all(['generating','done','idle'].map(state=>chrome.runtime.sendMessage({type:'polka_chat_status',state})));
 assert.deepEqual(requests.slice(-3).map(r=>r.body.state),['generating','done','idle']);
 removed(5);await new Promise(setImmediate);
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',tab:5,state:'closed'});
 checkChat();
 const login = {...sender,url:'https://auth.openai.com/mfa-challenge?challengeId=synthetic'};
 const count = requests.length;
 for(const source of [sender,{...login,frameId:3},{...login,id:'other'},
   {...login,documentLifecycle:'prerender'},{...login,url:'https://auth.openai.com/log-in-elsewhere'}]) {
   assert.equal(receive({type:'polka_login_totp',url:login.url},source,()=>{}),undefined);
 }
 assert.equal(requests.length,count);
 const response=await new Promise(resolve=>receive({type:'polka_login_totp',url:'https://chatgpt.com/c/ignored'},login,resolve));
 assert.equal(response.code,'123456');
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',url:'https://auth.openai.com/mfa-challenge'});
 const site={...sender,url:'https://demo.example/account?token=ignored#ignored',origin:'https://demo.example',
   documentLifecycle:'active'};
 const list={type:'polka_site_credentials',url:'https://forged.example/'};
 const copy={type:'polka_copy_site_credential',id:18,field:'password',url:list.url};
 const before=requests.length;
 for(const source of [{...site,id:'other'},{...site,frameId:2},{...site,documentLifecycle:'prerender'},
   {...site,origin:'null'},{...site,url:'http://demo.example/'},{...site,url:'https://demo.example:8443/'},
   {...site,url:'https://user@demo.example/'}]) {
   assert.equal(receive(list,source,()=>{}),undefined);
 }
 for(const message of [{...copy,id:'18'},{...copy,id:0},{...copy,field:'totp'}])
   assert.equal(receive(message,site,()=>{}),undefined);
 assert.equal(requests.length,before);
 const send=(message,source)=>new Promise(resolve=>receive(message,source,resolve));
 const accounts=await send(list,site);
 assert.equal(accounts.status,'ready');
 assert.deepEqual(accounts.entries,[{id:18,login:'test-login',site:'demo.example',has_password:true}]);
 assert.equal(accounts.value,undefined);
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',url:'https://demo.example/'});
 assert.equal((await send(copy,site)).value,'test-password');
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',url:'https://demo.example/',id:18,field:'password'});
 await send(list,{...login,url:'https://auth.openai.com/mfa-challenge/ignored?challengeId=ignored'});
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',url:'https://auth.openai.com/mfa-challenge'});
 await send(list,{...site,url:'https://constructor/',origin:'https://constructor'});
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',url:'https://constructor/'});
 const github={...sender,url:'https://github.com/login'};
 const challenge={...sender,url:'https://github.com/sessions/two-factor/app'};
 const choose={type:'polka_select_site_credential',id:18};
 for (const src of [site,sender,{...github,frameId:2},{...github,id:'other'}])
   assert.equal(receive(choose,src,()=>{}),undefined);
 assert.equal(receive({...choose,id:'18'},github,()=>{}),undefined);
 assert.deepEqual(session,{});
 assert.equal((await send(choose,github)).ok,true);
 assert.deepEqual(Object.values(session),[18]);
 assert.equal((await send(list,challenge)).selectedId,18);
 assert.equal((await send(list,{...challenge,tab:{id:6}})).selectedId,undefined);
 assert.equal((await send(list,login)).selectedId,undefined);
 await send(choose,{...sender,url:'https://chatgpt.com/auth/login'});
 assert.equal((await send(list,login)).selectedId,18);
 await send({...choose,id:42},github);
 assert.equal((await send(list,challenge)).selectedId,undefined);
 removed(5);await new Promise(setImmediate);
 assert.deepEqual(session,{});
 console.log('MV3 OK · popup, side panel, snapshots, SPA, tab order, unread, focus, limit, login, site credentials.');
})().catch(err=>{console.error(err);process.exitCode=1;});
