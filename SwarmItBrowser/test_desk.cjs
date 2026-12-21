/* Offline invariants of the two group windows, editable templates and DOM adapters. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const script=name=>fs.readFileSync('desk/'+name+'.js','utf8');
require('./desk/prompts.js');
require('./desk/slots.js');
const {assign,move,columns,available,balancedWidths}=globalThis.SwarmSlots;
const team=Array.from({length:6},(_,id)=>({group:0,id,open:true}));
assign(team);
assert.deepEqual(columns(team,'six'),[[1,4],[2,5],[3,6]]);
assert.deepEqual(columns(team.slice(0,4),'four'),[[1,3],[2,4]]);
assert.deepEqual(columns(team.slice(0,4),'auto'),[[1,4],[2],[3]]);
assert.deepEqual(columns(team.slice(0,3),'column'),[[1,2,3]]);
for(const style of ['auto','three','four','six','balanced','focus','column']){
  const base=columns(team,style);
  for(let state=0;state<64;state++){
    team.forEach((p,i)=>p.open=!!(state&(1<<i)));
    assert.deepEqual(columns(team,style),base);
    assert.equal(available(team),0);
  }
}
assert.deepEqual(columns([], 'balanced'), [[1,4],[2,5],[3,6]]);
assert.deepEqual(balancedWidths(2400, [[620,620],[],[620,620]]), [800,800,800]);
assert.deepEqual(balancedWidths(2400, [[1300],[],[620,620]]), [1200,400,800]);
assert.deepEqual(balancedWidths(2400, [[1300],[],[1300]]), [1088,224,1088]);
assert.deepEqual(balancedWidths(2400, [[],[1120],[]]), [640,1120,640]);
for (let mask=0;mask<64;mask++) {
  const panes=[[0,3],[1,4],[2,5]].map(pair=>pair.filter(n=>mask&(1<<n)));
  for (const width of [910,1348,2542,3422]) {
    const base=width/3;
    const widths=balancedWidths(width,panes.map(col=>col.map(()=>col.length===1?1200:600)));
    assert(Math.abs(widths.reduce((a,b)=>a+b,0)-width)<0.001);
    widths.forEach((w,i)=>{
      assert(w>=224-0.001);
      if (panes[i].length===2)assert.equal(w,base);
      if (w>base) {
        assert.equal(panes[i].length,1);
        assert(w<=1200.001 && w<=base*1.5+0.001);
        assert(panes.some((col,j)=>!col.length&&Math.abs(i-j)===1));
      }
    });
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
assert.equal(fill(compact([])[0],{name:'Лизок',character:'Старое имя'}),'Твоё имя — Лизок.');
assert.equal(fill('{имя} · {роль} · {группа} · {узел}',{name:'Лизок',character:'Старое имя',role:'Вёрстка',group:1,node:'r-first'}),'Лизок · Вёрстка · 2 · r-first');
for(const tagName of ['INPUT','TEXTAREA','SELECT','WEBVIEW','IFRAME'])assert(isWriting({target:{tagName}}));
assert(isWriting({composedPath:()=>[{}, {isContentEditable:true}]}));
assert(isWriting({target:{getAttribute:()=> 'textbox'}}));
assert(!isWriting({target:{tagName:'DIV'}}));
const location={origin:'https://chatgpt.com',pathname:'/'},window={};
window.top=window;
const input={getBoundingClientRect:()=>({width:200,height:30}),closest:()=>false};
const document={querySelectorAll:sel=>sel.includes('#prompt-textarea')?[input]:[],addEventListener(){}};
const ctx={location,window,document,getComputedStyle:()=>({visibility:'visible'})};
const observe=script('observe')+'\nreadWebViewActivity()';
assert.equal(vm.runInNewContext(observe,ctx),'idle');
location.origin='https://auth.openai.com';
assert.equal(vm.runInNewContext(observe,ctx),'login');

let photo,waiting=false;
const clock={dataset:{error:'false'},textContent:'Журнал · 10:30'};
const card={id:'live-job-r-first',dataset:{status:'Результат передан'},
  matches:q=>q==='button.live-card',hasAttribute:q=>q==='data-waiting'&&waiting,
  querySelector:q=>q==='strong'?{textContent:'Серега · Задача'}:photo,
  prepend:pic=>{photo=pic;}};
const list={children:[card],childElementCount:1,firstElementChild:card,closest:()=>null,
  querySelector:()=>card,querySelectorAll:()=>photo?[photo]:[]};
const dock={querySelector:()=>clock,contains:x=>x===list};
const atlas=vm.runInNewContext(script('atlas'),{location,document:{
  querySelector:q=>q==='#live-dock'?dock:list,
  createElement:()=>({dataset:{},style:{},remove(){photo=null;}})
}});
assert.equal(atlas(null),null);
location.origin='https://rullina.github.io';location.pathname='/kvartal01/';
const jobs=atlas(null);
assert.equal(jobs[0].node,'r-first');
assert.equal(jobs[0].status,'Результат передан');
assert.equal(jobs[0].waiting,false);
waiting=true;
assert.equal(atlas(null)[0].waiting,true);
const face={name:'Серега',node:'r-first',photo:'local-image'};
atlas({faces:[{...face,node:'issue-350'},{...face,name:'Серёга'}]});
assert(!photo);
atlas({faces:[face]});
assert.equal(photo.src,'local-image');
const saved=photo;
atlas({faces:[face]});
assert.equal(photo,saved);
atlas({faces:[]});
assert(!photo);
clock.dataset.error='true';clock.textContent='Нет связи · Журнал';
assert.equal(atlas(null),null);
console.log('Desk OK · 448 folding states · balanced widths · assignments · templates · keyboard · copy · Atlas');
