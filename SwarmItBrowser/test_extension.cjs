/* Offline MV3 fixtures. No browser, accounts or network required. */
const assert=require('node:assert/strict'), vm=require('node:vm'),fs=require('node:fs');
const script=file=>fs.readFileSync('extension/'+file,'utf8');
const {readAllowance}=require('./extension/parse.js');
let receive,removed,installed,interval,refreshed=false,clock=30000;
const url='https://chatgpt.com/codex/settings/usage';
const sender={tab:{id:5},frameId:0,id:'test',url};
const requests=[],badges=[];
const POLKA_LOGIN_ROUTES={'chatgpt.com':['/auth/login'],'auth.openai.com':['/log-in','/mfa-challenge']};
const chrome={
 action:{async setTitle(){},async setBadgeText({text}){badges.push(text);},async setBadgeBackgroundColor(){}},
 tabs:{onRemoved:{addListener(fn){removed=fn;}}},
 runtime:{onInstalled:{addListener(fn){installed=fn;}},id:'test',getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener(fn){receive=fn;}},
   sendMessage(data){return new Promise(resolve=>receive(data,sender,resolve));}}
};
const fetch=async (target,options)=>{
 requests.push({target,options,body:JSON.parse(options.body)});
 return {ok:true,json:async()=>target.endsWith('/login_totp')?{status:'ready',code:'123456'}:{reload:true}};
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
for(const c of manifest.content_scripts)for(const match of c.matches)
  assert.match(match,/^https:\/\/(?:chatgpt\.com|github\.com|auth\.openai\.com)\//);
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
 const visible={closest(){return null;},getBoundingClientRect(){return {width:20,height:30}}};
 const win={addEventListener(n,f){events[n]=f;}};
 win.top=win;
 const doc={hidden:true,hasFocus:()=>focus,querySelector:()=>visible,documentElement:{},
  querySelectorAll(selector){
    if(selector.includes('stop-button')) return stop?[visible]:[];
    if(selector.includes('role="alert"')) return alert?[{...visible,innerText:alert}]:[];
    return [];
  },addEventListener(n,f){events[n]=f;}};
 const loc={hostname:'chatgpt.com',pathname:'/c/demo'};
 const run=delay=>{
   const key=[...timers.keys()].find(k=>timers.get(k).delay===delay);
   assert(key,'missing timer '+delay);
   const item=timers.get(key);timers.delete(key);item.fn();
 };
 vm.runInNewContext(script('chat_status.js'),{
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
 loc.hostname='auth.openai.com';poll();assert.equal(states.at(-1),'login');
}
(async()=>{
 page.innerText='Private sample\n5 hour limit\n74% remaining\nWeekly limit\n90% used';
 await interval();
 assert.equal(requests[0].target,'http://127.0.0.1:38746/snapshot');
 assert.deepEqual(requests[0].body,{binding:'local-demo',five:74,week:10});
 assert.equal(requests[0].options.credentials,'omit');
 clock+=11000;await interval();assert.equal(requests.length,1);
 ctx.location.pathname='/c/example';
 page.innerText='Weekly limit\n9% remaining';
 clock+=610000;await interval();assert.equal(requests.length,1);assert.equal(refreshed,false);
 ctx.location.pathname='/codex/settings/usage';
 await interval();assert.equal(refreshed,false);
 assert.deepEqual(requests.at(-1).body,{binding:'local-demo',five:null,week:9});
 clock+=610000;await interval();assert.equal(refreshed,true);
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
 console.log('MV3 OK · popup, side panel, snapshots, SPA, tab order, unread, focus, limit, login.');
})().catch(err=>{console.error(err);process.exitCode=1;});
