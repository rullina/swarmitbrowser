const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {publicGoal,renderedDocument}=require('../SwarmItBrowser/research.cjs');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.SWARMIT_TEST_BROWSER});
  try {
    const page=await browser.newPage();
    await page.setContent('<main>Public card with enough visible information. '.repeat(4)+
      '<div style="opacity:0"><span>PRIVATE</span></div><p hidden>PRIVATE</p>'+
      '<input hidden type=password><textarea>PRIVATE</textarea><span style="visibility:hidden">PRIVATE</span>');
    const sample=await page.evaluate(renderedDocument);
    assert.equal(sample.password,false);
    assert.ok(!sample.text.includes('PRIVATE'));
    assert.equal(publicGoal(sample,'PRIVATE').reason,'missing');
    assert.equal(publicGoal(sample,'Public card').reason,'ok');
    console.log('PASS: public visible content, transparent and hidden controls');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
