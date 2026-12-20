/* Offline invariants of the two group windows, editable templates and DOM adapters. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const script=name=>fs.readFileSync('desk/'+name+'.js','utf8');
require('./desk/prompts.js');
require('./desk/slots.js');
const {assign,move,columns,available}=globalThis.SwarmSlots;
const team=Array.from({length:6},(_,id)=>({group:0,id,open:true}));
assign(team);
assert.deepEqual(columns(team,'six'),[[1,4],[2,5],[3,6]]);
assert.deepEqual(columns(team.slice(0,4),'four'),[[1,3],[2,4]]);
assert.deepEqual(columns(team.slice(0,3),'column'),[[1,2,3]]);
for(const style of ['auto','three','four','six','focus','column']){
  const base=columns(team,style);
  for(let state=0;state<64;state++){
    team.forEach((p,i)=>p.open=!!(state&(1<<i)));
    assert.deepEqual(columns(team,style),base);
    assert.equal(available(team),0);
  }
}
team[0].open=false;
assert(move(team[0],team,0,4));
assert.equal(team[3].place,1);
assert.equal(team[0].place,4);
const extra={id:99,place:1,open:true,group:1};
assert.equal(move(extra,team,0),false);
assert.equal(extra.group,1);
assert.equal(extra.place,1);
assert(move(extra,team,0,2));
assert.equal(team[1].place,0);
assert(!team[1].open);
assert.equal(extra.place,2);
assert.equal(extra.group,0);
const {fill,isWriting,compact}=globalThis.SwarmPrompts;
assert.equal(compact([]).length,1);
assert.deepEqual(compact([' ','A',null,'B','C','D','E']),['A','B','C','D']);
assert.equal(fill(compact([])[0],{character:'Лизок'}),'Твоё имя — Лизок.');
assert.equal(fill('{имя} · {роль} · {группа} · {узел}',{character:'Лизок',role:'Вёрстка',group:1,node:'r-first'}),'Лизок · Вёрстка · 2 · r-first');
for(const tagName of ['INPUT','TEXTAREA','SELECT','WEBVIEW','IFRAME'])assert(isWriting({target:{tagName}}));
assert(isWriting({composedPath:()=>[{}, {isContentEditable:true}]}));
assert(isWriting({target:{getAttribute:()=> 'textbox'}}));
assert(!isWriting({target:{tagName:'DIV'}}));
const location={origin:'https://chatgpt.com',pathname:'/'},window={};
window.top=window;
const input={getBoundingClientRect:()=>({width:200}),closest:()=>false};
const document={querySelector:()=>input,querySelectorAll:()=>[]};
const ctx={location,window,document};
assert.equal(vm.runInNewContext(script('observe'),ctx),'idle');
location.origin='https://auth.openai.com';
assert.equal(vm.runInNewContext(script('observe'),ctx),'login');

let photo;
const card={id:'live-job-r-first',dataset:{status:'Передано'},querySelector:q=>q==='strong'?{textContent:'Серега · Задача'}:photo,prepend:pic=>{photo=pic;}};
const atlas=vm.runInNewContext(script('atlas'), {location,document:{querySelectorAll:()=>[card],createElement:()=>({dataset:{},style:{}})}});
assert.equal(atlas([]).length,0);
location.origin='https://rullina.github.io';location.pathname='/kvartal01/';
const jobs=atlas([]);assert.equal(jobs[0].node,'r-first');assert.equal(jobs[0].status,'Передано');
assert(!photo);
atlas([{labels:['Серёга'],photo:'local-image'}]);
assert.equal(photo.src,'local-image');
console.log('Desk OK · 384 folding states · assignments · templates · keyboard · copy · Atlas');
