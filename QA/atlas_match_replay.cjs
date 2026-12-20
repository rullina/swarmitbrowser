// Offline regression for #218. Supply the saved gh-pages HTML and GitHub REST
// pages of issue #203 comments in ascending order. No API calls or writes.
// node QA/atlas_match_replay.cjs index.html page1.json page2.json
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const [file,...pages] = process.argv.slice(2);
const html = fs.readFileSync(file,'utf8');
const entries = pages.flatMap(page=>JSON.parse(fs.readFileSync(page,'utf8')));
assert.equal(entries[134]?.id,7883455454,'Expected the first 135 journal entries in order');
const adapter = fs.readFileSync(path.join(__dirname,'../SwarmItBrowser/desk/atlas.js'),'utf8');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    let snapshot;
    await page.route('**/*',route=>{
      const request = route.request();
      const url = new URL(request.url());
      if(request.resourceType()==='document')
        return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(url.pathname.endsWith('/issues/203/comments')){
        const start = (Number(url.searchParams.get('page'))-1)*100;
        const headers = start+100<snapshot.length?{'access-control-expose-headers':'link',link:'<https://example.invalid/>; rel="next"'}:{};
        return route.fulfill({headers,json:snapshot.slice(start,start+100)});
      }
      // PR and CI are independent of the journal assignment being tested.
      if(url.hostname==='api.github.com')
        return route.fulfill({json:url.pathname.endsWith('/runs')?{workflow_runs:[]}:[]});
      return route.abort();
    });
    async function read(data){
      snapshot=data;
      if(page.url()!=='about:blank')await page.reload();
      else await page.goto('https://rullina.github.io/kvartal01/#development?worldId=kvartal01&nodeId=r-first');
      await page.waitForFunction(()=>document.querySelector('#live-time')?.textContent.startsWith('Журнал · '));
      const jobs=await page.evaluate(adapter+'(null)');
      assert.ok(Array.isArray(jobs),'Journal unavailable');
      return jobs.find(job=>job.node==='issue-218');
    }
    for(const count of new Set([135,entries.length])){
      const log=entries.slice(0,count);
      assert.equal(await read(log),undefined);
      const control=log.map(c=>c.id===7883047199?{...c,body:c.body.replace('Узел: I-13','')}:c);
      const job=await read(control);
      assert.equal(job?.name,'лайм');
      if(count===135)assert.equal(job.status,'В работе');
      console.log(count,'entries · #218 missing · control',job.name,job.status,job.waiting);
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
