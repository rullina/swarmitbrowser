// Offline: all navigations are fulfilled locally. Never click or reload the usage menu.
const {chromium} = require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const script=name=>fs.readFileSync(path.resolve(__dirname,'../SwarmItBrowser/extension',name+'.js'),'utf8');
const fixture='<!doctype html><aside id="app-shell-sidebar"><div inert><nav><button aria-label="Usage" aria-description="5-hour usage: 99% left. Weekly usage: 95% left"></button></nav></div>'+
  '<div><button aria-label="Usage" id="quota" aria-haspopup="menu" aria-description="5-hour usage: 23% left. Weekly usage: 64% left"></button></div></aside>'+
  '<main><article><button aria-label="Usage" aria-description="Weekly usage: 3% left"></button><p data-testid="usage">5h 90% left</p></article></main>';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {
    const page=await browser.newPage();
    let html=fixture;
    let navigations=0;
    await page.route('**/*',r=>{
      if(!r.request().isNavigationRequest())return r.abort();
      navigations++;
      return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
    });
    const read=async()=>page.evaluate('(()=>{\n'+script('parse')+'\nreturn readWebQuota()})()');
    for (const file of process.argv.slice(2)) {
      html=fs.readFileSync(file,'utf8');
      await page.goto('https://chatgpt.com/c/local');
      console.log('Offline accessible controls:',await read());
    }
    html=fixture;
    await page.goto('https://chatgpt.com/c/local');
    const count=navigations;
    const sample=await read();
    assert.equal(sample.short.remaining,23);
    assert.equal(sample.week.remaining,64);
    await page.evaluate(()=>{
      window.messages=[];
      window.chrome.runtime={
        onMessage:{addListener(fn){window.signal=fn}},
        sendMessage:async m=>{messages.push(m);return {ok:true}}
      };
    });
    await page.addScriptTag({content:script('parse')+'\n'+script('watch')});
    await page.evaluate(()=>{
      history.pushState({},'', '/c/second');
      document.querySelector('#quota').setAttribute('aria-description','5-hour usage: 0% left. Weekly usage: 59% left');
    });
    await page.waitForFunction(()=>messages.at(-1)?.sample?.short?.remaining===0,null,{timeout:3000});
    await page.evaluate(()=>{
      const button=document.querySelector('#quota');
      button.setAttribute('aria-expanded','true');
      button.setAttribute('aria-controls','new-menu');
      document.body.insertAdjacentHTML('beforeend','<div role="menu" id="new-menu" aria-labelledby="quota"><div role="menuitem"><span>5-hour limit</span><span>14% left</span></div><div role="menuitem"><span>Weekly limit</span><span>49% left</span></div><div role="menuitem">0 credits</div></div>');
    });
    assert.equal((await read()).week.remaining,49);
    await page.evaluate(()=>document.querySelector('#new-menu').setAttribute('aria-labelledby','other'));
    assert.equal((await read()).week.remaining,59);
    await page.evaluate(()=>document.querySelector('#quota').hidden=true);
    assert.equal((await read()).status,'missing');
    await page.evaluate(()=>document.querySelector('[inert]').removeAttribute('inert'));
    assert.equal((await read()).week.remaining,95);
    await page.evaluate(()=>history.pushState({},'', '/auth/login'));
    assert.equal((await read()).status,'login');
    await page.evaluate(()=>history.pushState({},'', '/codex/settings/usage'));
    assert.equal((await read()).status,'unavailable');
    await page.evaluate(()=>{
      history.pushState({},'', '/c/current');
      document.body.innerHTML='<main inert><button data-composer-primary-action aria-label="Send"></button></main>'+
        '<main><div data-composer-body><div role="textbox" contenteditable="true"></div>'+
        '<button data-composer-primary-action id="primary" aria-label="Stop">■</button></div></main>';
    });
    const activity=()=>page.evaluate(fs.readFileSync(path.resolve(__dirname,'../SwarmItBrowser/desk/observe.js'),'utf8'));
    await page.addScriptTag({content:script('chat_status')});
    const state=()=>page.evaluate(()=>messages.filter(m=>m.type==='polka_chat_status').at(-1)?.state);
    assert.equal(await activity(),'generating');
    assert.equal(await state(),'generating');
    await page.evaluate(()=>document.querySelector('#primary').hidden=true);
    await page.waitForTimeout(1200);
    assert.equal(await state(),'generating');
    await page.evaluate(()=>{
      const node=document.querySelector('#primary');
      node.hidden=false;
      node.setAttribute('aria-label','Send');
      node.setAttribute('aria-disabled','true');
    });
    assert.equal(await activity(),'idle');
    await page.waitForFunction(()=>messages.some(m=>m.state==='done'),null,{timeout:4000});
    await page.evaluate(()=>{
      history.pushState({},'', '/c/other');
      document.querySelector('#primary').setAttribute('aria-label','Отправить');
    });
    await page.waitForFunction(()=>messages.filter(m=>m.type==='polka_chat_status').at(-1)?.state==='idle');
    assert.equal(navigations,count);
    console.log('Usage OK: hidden rail, accessible description, partial DOM, portal, SPA updates, login, source separation, no reload');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
