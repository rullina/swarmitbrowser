// Offline WebView transport. Route every request locally, including the simulated chat origin.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const desk = path.resolve(__dirname,'../SwarmItBrowser/desk');
const pageScript = fs.readFileSync(path.join(desk,'relay-page.js'),'utf8');
const sha = 'a'.repeat(40);
const address = 'https://github.com/example/project/blob/'+sha+'/.swarmit/handoff.json';
const fixture = `<!doctype html><main>
  <div data-message-author-role="user" data-message-id="first">old question</div>
  <div data-message-author-role="assistant" data-message-id="old">old answer</div>
  </main><div contenteditable="true" id="prompt-textarea"></div>
  <button data-testid="send-button">Send</button>
  <script>
    window.sent=[];
    document.querySelector('button').onclick=()=>{
      const input=document.querySelector('#prompt-textarea');
      const text=input.innerText;
      sent.push(text);
      input.innerText='';
      function add(role,content) {
        const item=document.createElement('div');
        item.dataset.messageAuthorRole=role;
        item.dataset.messageId=role+sent.length;
        item.innerText=content;
        document.querySelector('main').append(item);
      }
      add('user',text);
      const stop=document.createElement('button');
      stop.dataset.testid='stop-button';
      stop.innerText='Stop';
      document.body.append(stop);
      setTimeout(()=>{
        stop.remove();
        add('assistant',window.answer);
      },150);
    };
  </script>`;
async function run(browser) {
  const board = await browser.newPage({viewport:{width:1280,height:720}});
  const errors = [];
  board.on('pageerror',e=>errors.push(e.message));
  const chats = new Map();
  const portraits=path.join(desk,'../ui/avatars/64px');
  const photos=fs.readdirSync(portraits).sort();
  const profiles = ['Серёга','Папич','Тайлер'].map((name,i)=>({name,id:String(i),character:name,running:false,
    photo:'data:image/png;base64,'+fs.readFileSync(path.join(portraits,photos[[0,2,5][i]])).toString('base64')}));
  for(const p of profiles) {
    const chat = await browser.newPage();
    await chat.route('**/*',r=>r.fulfill({contentType:'text/html',body:fixture}));
    await chat.goto('https://chatgpt.com/c/'+p.id);
    await chat.evaluate(name=>window.answer='Reply '+name,p.name);
    chats.set(p.id,chat);
  }
  const packet = JSON.stringify({protocol:'swarmit/1',tasks:[
    {id:'A',to:'1',text:'Check the build'},{id:'B',to:'2',text:'Check search'}
  ]});
  const sent = id=>chats.get(id).evaluate(()=>sent);
  const invoke=(id,request)=>chats.get(id).evaluate('('+pageScript+')('+JSON.stringify({url:chats.get(id).url(),...request})+')');
  let plans=0,offline=false;
  let blob='b'.repeat(40);
  let record={schema:'swarmit-handoff/1',stage:'draft',role:'orchestrator',generation:7,goal:'Fixture',
    tasks:[],pendingReview:[],constraints:[],decisions:[],lastEvent:'review',next:'continue'};
  const ops=[];
  await board.exposeFunction('transport',async request=>{
    ops.push(request.op);
    if(request.op==='check')return {state:'check',text:JSON.stringify({message:'Sign in',canLogin:true})};
    if(request.op==='login')return {state:'login',text:JSON.stringify({message:'Codex · Sol Low',canLogin:false})};
    if(request.op.startsWith('handoff_')) {
      if(offline)return {error:'Не синхронизировано.'};
      if(request.op==='handoff_write'){
        assert.equal(request.repo,'example/project');
        assert.equal(request.branch,'task/one');
        if(!request.expectedBlob) return {state:request.op,text:JSON.stringify({review:record,blob})};
        if(request.expectedBlob!==blob) return {error:'Запись в GitHub изменилась.'};
        record=JSON.parse(request.text);
      } else assert.equal(request.url,address);
      return {state:request.op,text:JSON.stringify({url:address,record})};
    }
    if(request.op==='plan') {plans++;return {state:'plan',text:packet};}
    return invoke(request.id,request);
  });
  await board.addInitScript(()=>{
    window.chrome.webview={
      addEventListener(type,fn){window.reply=data=>fn({data});},
      async postMessage(request){
        if(request.type==='agentMode')return window.reply(request);
        if(request.type!=='relay')return;
        const result=await window.transport(request);
        window.reply({type:'relay',request:request.request,result});
      }
    };
  });
  await board.route('**/*',r=>{
    const name=new URL(r.request().url()).pathname.slice(1);
    if(!['board.html','board.js','board.css','relay.js','board.svg','logo.svg'].includes(name))return r.abort();
    return r.fulfill({path:path.join(desk,name)});
  });
  fs.mkdirSync(path.join(__dirname,'output'),{recursive:true});
  async function openBoard() {
    await board.goto('https://swarmit.example/board.html');
    await board.evaluate(profiles=>{
      window.reply({type:'roster',profiles});
      for(const p of profiles) window.reply({type:'page',id:p.id,url:'https://chatgpt.com/c/'+p.id,secure:true,epoch:1});
    },profiles);
    await board.click('#agentMode');
    await board.click('#bridgeToggle');
  }
  board.setDefaultTimeout(12000);
  await openBoard();
  await board.click('#relayCheck');
  await board.click('#relayLogin');
  await board.waitForFunction(()=>document.querySelector('#relayStatus').textContent.includes('Sol Low'));
  assert.deepEqual(ops,['check','login']);
  assert.ok(await board.isHidden('#relayLogin'));
  await board.selectOption('#lead','0');
  await board.click('#relayPrompt');
  assert.match(await board.inputValue('#relayText'),/Серёга/);
  assert.ok(await board.isVisible('#relayInsert'));
  assert.match(await board.inputValue('#relayText'),/^Vodonos v1/);
  await board.selectOption('#relayPolicy','local');
  await board.fill('#relayText',packet.replace('"2"','"1"'));
  await board.click('#relayPlan');
  assert.ok(await board.isHidden('#relaySend'));
  await board.fill('#relayText',packet.replace('"2"','"7"'));
  await board.click('#relayPlan');
  assert.ok(await board.isHidden('#relaySend'));
  assert.equal(plans,0);
  await board.selectOption('#relayPolicy','hybrid');
  await board.fill('#relayText','Assign the work');
  await board.click('#relayPlan');
  await board.waitForSelector('#relaySend');
  assert.equal(plans,1);
  await board.click('#relayPlan');
  assert.equal(plans,1);
  await board.selectOption('#relayPolicy','model');
  await board.click('#relayPlan');
  await board.waitForSelector('#relaySend');
  assert.equal(plans,2);
  await board.selectOption('#relayPolicy','hybrid');
  await board.click('#relayPlan');
  assert.equal(plans,2);
  assert.ok(await board.locator('#relayPanel').evaluate(n=>n.scrollWidth<=n.clientWidth));
  await board.screenshot({path:path.join(__dirname,'output/relay.png'),clip:{x:0,y:0,width:1280,height:305}});
  const second=chats.get('2');
  await second.fill('#prompt-textarea','existing draft');
  await board.click('#relaySend');
  await board.waitForSelector('#relayStatus.problem');
  assert.match(await board.innerText('#relayStatus'),/Тайлер/);
  assert.equal(await second.innerText('#prompt-textarea'),'existing draft');
  assert.deepEqual(await sent('1'),[]);
  await second.fill('#prompt-textarea','');
  await board.check('#relayAutoDraft');
  await board.click('#relayPlan');
  await board.click('#relaySend');
  await board.waitForSelector('#relayReset');
  const report = JSON.parse(await board.inputValue('#relayText'));
  assert.deepEqual(report.results.map(r=>[r.id,r.answer]),[['A','Reply '+profiles[1].name],['B','Reply '+profiles[2].name]]);
  assert.equal((await sent('1')).length,1);
  assert.doesNotMatch((await sent('1'))[0],/Check search/);
  assert.ok((await sent('2'))[0].startsWith('You are '+profiles[2].name+'. Sender: '+profiles[0].name+' (orchestrator). Task B.'));
  await board.waitForFunction(()=>document.querySelector('#relayStatus').innerText.includes('Черновик'));
  assert.deepEqual(await sent('0'),[]);
  assert.ok((await chats.get('0').innerText('#prompt-textarea')).includes('Reply '+profiles[2].name));
  await board.click('#relayReset');
  await chats.get('0').fill('#prompt-textarea','');
  // An inline attachment can arrive after draft without changing the text.
  const draft=await invoke('2',{op:'draft',text:'test'});
  assert.equal(draft.state,'draft');
  await second.locator('#prompt-textarea').evaluate(input=>input.append(document.createElement('img')));
  assert.match((await invoke('2',{op:'submit',text:'test',previous:draft.previous})).error,/вложения/);
  assert.equal((await sent('2')).length,1);
  await second.locator('#prompt-textarea').evaluate(input=>input.replaceChildren());
  // A different profile, custom GPT path or query string does not make a distinct chat.
  const showChat=url=>board.evaluate(url=>window.reply({type:'page',id:'1',url,secure:true,epoch:1}),url);
  const beforeDuplicate=ops.length;
  for(const other of ['0','2']) {
    await showChat('https://chatgpt.com/g/group/c/'+other+'/?v=1#test');
    await board.fill('#relayText',packet);
    await board.click('#relayPlan');
    await board.click('#relaySend');
    await board.waitForSelector('#relayStatus.problem');
    assert.match(await board.innerText('#relayStatus'),/разные чаты/);
  }
  assert.equal(ops.length,beforeDuplicate);
  await showChat(chats.get('1').url());
  // Lose the board after both clicks, before either answer has been collected.
  await board.fill('#relayText',packet);
  await board.click('#relayPlan');
  await board.click('#relaySend');
  for(const id of ['1','2']) await chats.get(id).waitForFunction(()=>sent.length===2);
  const journal=await board.evaluate(()=>localStorage.getItem('swarmit.round.v1'));
  assert.doesNotMatch(journal,/Check|Reply|Тайлер|chatgpt/);
  assert.equal(JSON.parse(journal).jobs.length,2);
  await openBoard();
  assert.ok(await board.isHidden('#relaySend'));
  assert.ok(await board.isDisabled('#lead'));
  const offset=ops.length;
  const route=url=>board.evaluate(url=>window.reply({type:'page',id:'1',url,secure:true,epoch:2}),url);
  await route('https://chatgpt.com/c/another');
  await board.click('#relayResume');
  await board.waitForSelector('#relayStatus.problem');
  assert.match(await board.innerText('#relayStatus'),/прежний диалог/);
  await route(chats.get('1').url());
  await board.click('#relayResume');
  await board.waitForSelector('#relayInsert');
  assert.deepEqual(JSON.parse(await board.inputValue('#relayText')),report);
  assert.deepEqual([...new Set(ops.slice(offset))],['question','watch']);
  assert.equal((await sent('1')).length,2);
  assert.equal((await sent('2')).length,2);
  assert.equal((await chats.get('0').innerText('#prompt-textarea')).trim(),'');
  await board.click('#relayReset');
  // A malformed journal must remain closable without attempting recovery or sending.
  const broken={...JSON.parse(journal),jobs:[null]};
  await board.evaluate(value=>localStorage.setItem('swarmit.round.v1',JSON.stringify(value)),broken);
  await openBoard();
  assert.match(await board.innerText('#relayStatus'),/Не удалось прочитать/);
  assert.ok(await board.isHidden('#relayResume'));
  assert.ok(await board.isHidden('#relaySend'));
  board.once('dialog',dialog=>dialog.accept());
  await board.click('#relayReset');
  assert.equal(await board.evaluate(()=>localStorage.getItem('swarmit.round.v1')),null);
  await board.selectOption('#relayMode','handoff');
  await board.selectOption('#peer','2');
  await board.selectOption('#relayStage','draft');
  await board.click('#relayPrompt');
  assert.match(await board.inputValue('#relayText'),/"stage":"draft"/);
  await board.check('#relayPublish');
  await board.click('#relayPrompt');
  assert.ok(await board.isVisible('#relayInsert'));
  assert.match(await board.inputValue('#relayText'),/Return JSON only/);
  await board.fill('#relayRepo','example/project');
  await board.fill('#relayBranch','task/one');
  const proposed=JSON.stringify({...record,next:'local edit'});
  await board.fill('#relayText',proposed);
  assert.ok(await board.isHidden('#relayInsert'));
  await board.click('#relayGithub');
  const previous=board.getByLabel('Текущая запись в GitHub');
  await previous.waitFor();
  assert.deepEqual(JSON.parse(await previous.inputValue()),record);
  assert.equal(await board.inputValue('#relayText'),proposed);
  assert.ok(await board.isHidden('#relaySend'));
  const beforeConfirmation=ops.length;
  await board.click('#relayGithub');
  await board.waitForSelector('#relayStatus.problem');
  assert.equal(ops.length,beforeConfirmation);
  await board.check('#relayOverwrite');
  await board.fill('#relayBranch','task/other');
  assert.ok(await board.isHidden('#relayOverwrite'));
  await board.fill('#relayBranch','task/one');
  await board.click('#relayGithub');
  await board.check('#relayOverwrite');
  blob='c'.repeat(40);
  record.next='concurrent edit';
  await board.click('#relayGithub');
  await board.waitForFunction(()=>document.querySelector('#relayStatus').textContent.includes('изменилась'));
  assert.equal(await board.inputValue('#relayText'),proposed);
  assert.equal(record.next,'concurrent edit');
  await board.click('#relayGithub');
  await previous.waitFor();
  assert.equal(JSON.parse(await previous.inputValue()).next,'concurrent edit');
  await board.check('#relayOverwrite');
  await board.click('#relayGithub');
  await board.waitForFunction(()=>document.querySelector('#relayStatus').textContent.includes('Предварительная запись'));
  assert.equal(record.next,'local edit');
  assert.equal(await board.inputValue('#relayLink'),address);
  assert.ok(await board.isHidden('#relaySend'));
  await board.selectOption('#relayStage','final');
  await board.fill('#relayLink',address.replace(sha,'main'));
  assert.ok(await board.isHidden('#relaySend'));
  await board.fill('#relayLink',address);
  assert.ok(await board.isHidden('#relaySend'));
  await board.click('#relayGithub');
  await board.waitForSelector('#relayStatus.problem');
  assert.match(await board.innerText('#relayStatus'),/стадия/);
  assert.ok(await board.isHidden('#relaySend'));
  offline=true;
  await board.click('#relayGithub');
  await board.waitForFunction(()=>document.querySelector('#relayStatus').textContent.includes('Не синхронизировано'));
  assert.ok(await board.isHidden('#relaySend'));
  offline=false;
  record.stage='final';
  await board.click('#relayGithub');
  await second.evaluate(()=>window.answer='BLOCKED');
  await board.click('#relaySend');
  await board.waitForSelector('#relayStatus.problem');
  assert.ok(await board.isHidden('#relayAccept'));
  assert.equal(await board.inputValue('#lead'),'0');
  board.once('dialog',dialog=>dialog.accept());
  await board.click('#relayReset');
  await board.fill('#relayLink',address);
  await board.click('#relayGithub');
  await second.evaluate(sha=>window.answer='Task verified.\nSWARMIT_ACCEPT v1 '+sha,sha);
  await board.click('#relaySend');
  await second.waitForFunction(()=>sent.length===4);
  await openBoard();
  const handoffOffset=ops.length;
  await board.click('#relayResume');
  await board.waitForSelector('#relayAccept');
  assert.deepEqual([...new Set(ops.slice(handoffOffset))],['handoff_read','question','watch']);
  assert.equal((await sent('2')).length,4);
  assert.equal(await board.inputValue('#lead'),'0');
  await board.click('#relayAccept');
  assert.equal(await board.inputValue('#lead'),'2');
  assert.equal(await board.evaluate(()=>localStorage.getItem('relayLead')),'2');
  await board.selectOption('#relayMode','handoff');
  await board.fill('#relayLink',address);
  await board.click('#relayGithub');
  await board.waitForSelector('#relayStatus.problem');
  assert.match(await board.innerText('#relayStatus'),/поколение 8/);
  assert.ok(await board.isHidden('#relaySend'));
  assert.equal(plans,2);
  await second.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<dialog open>Login</dialog>'));
  assert.match((await invoke('2',{op:'read'})).error,/окно/);
  assert.ok((await invoke('1',{op:'watch',previous:'first',text:'other question'})).error);
  assert.ok((await invoke('1',{op:'read',url:'https://chatgpt.com/c/wrong'})).error);
  assert.deepEqual(errors,[]);
  console.log('Relay OK: Codex check, routing, draft guard, parallel recovery, GitHub verification and succession');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER||chromium.executablePath()});
  try { await run(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
