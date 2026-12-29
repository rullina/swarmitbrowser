// Standalone Linux comparison. Offline Chromium processes vs isolated browser contexts.
// PSS includes shared libraries proportionally. CPU is % of one logical core.
const {chromium}=require('playwright');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const launch=()=>chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER||chromium.executablePath()});
const source=path.join(__dirname,'../SwarmItBrowser');
const read=file=>fs.readFileSync(path.join(source,file),'utf8');
const content='<!doctype html><aside><button aria-label="Usage" aria-description="5-hour usage: 55% left. Weekly usage: 77% left"></button></aside><main>'+
  '<article><p>Offline message with a short answer</p></article>'.repeat(80)+'</main><textarea id="prompt-textarea"></textarea>';
const round=x=>Math.round(x*10)/10;
async function memory(sessions) {
  const processes=(await Promise.all(sessions.map(s=>s.send('SystemInfo.getProcessInfo')))).flatMap(r=>r.processInfo);
  let kib=0, measured=0;
  for (const proc of processes) {
    try {
      kib+=Number(/^Pss:\s+(\d+)/m.exec(fs.readFileSync('/proc/'+proc.id+'/smaps_rollup','utf8'))[1]);
      measured++;
    } catch {}
  }
  return {processes:processes.length, measured, pssMiB:round(kib/1024),
    cpu:processes.reduce((a,p)=>a+p.cpuTime,0),gpuProcesses:processes.filter(x=>x.type==='GPU').length};
}
async function scale(model) {
  const browsers=[],sessions=[],pages=[],start=performance.now();
  let blocked=0;
  try {
    for(const count of [5,10,20,30]) {
      while(pages.length<count) {
        if (!browsers.length || model==='separate') {
          const browser=await launch();
          browsers.push(browser);
          sessions.push(await browser.newBrowserCDPSession());
        }
        const context=await browsers.at(-1).newContext({viewport:{width:760,height:600}});
        const page=await context.newPage();
        await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:content}));
        await page.goto('https://chatgpt.com/c/local');
        assert.equal(await page.evaluate(i=>{
          const previous=localStorage.getItem('isolated');
          localStorage.setItem('isolated',String(i));
          window.chrome.runtime={onMessage:{addListener(){}},sendMessage:async()=>({ok:true})};
          return previous;
        },pages.length),null);
        await page.addScriptTag({content:['parse','watch','chat_status'].map(n=>read('extension/'+n+'.js')).join('\n')});
        pages.push(page);
      }
      const startup=performance.now()-start-blocked, t=performance.now();
      await wait(800);
      const a=await memory(sessions), begin=performance.now();
      await wait(3400);
      const b=await memory(sessions);
      const cpu=round((b.cpu-a.cpu)*100000/(performance.now()-begin));
      const timings=[];
      for (let i=0;i<20;i++) {
        const page=pages[i%count], now=performance.now();
        await page.bringToFront();
        assert.equal(await page.evaluate(()=>localStorage.getItem('isolated')),String(i%count));
        timings.push(performance.now()-now);
      }
      timings.sort((a,b)=>a-b);
      console.log(JSON.stringify({model,count,startupMs:round(startup),idleCPU:cpu,processes:b.processes,
        gpuProcesses:b.gpuProcesses,measured:b.measured,pssMiB:b.pssMiB,focusP50Ms:round(timings[9]),focusP95Ms:round(timings[18])}));
      blocked+=performance.now()-t;
    }
  }finally{await Promise.allSettled(browsers.map(b=>b.close()))}
}
(async()=>{
 if(process.platform!=='linux')throw Error('PSS measurement requires Linux /proc');
 for(const model of ['contexts','separate'])await scale(model);
})().catch(e=>{console.error(e);process.exitCode=1});
