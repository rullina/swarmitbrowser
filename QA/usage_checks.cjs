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
    await require('./extension_language.cjs')(browser);
    // Optional inputs must be sanitized first. Do not run their scripts, load
    // other resources or log the captured percentages.
    const probe='(()=>{\n'+script('parse')+'\nreturn readWebQuota()})()';
    for (const file of process.argv.slice(2)) {
      const isolated=await browser.newPage({javaScriptEnabled:false,serviceWorkers:'block'});
      const url='https://chatgpt.com/c/local';
      await isolated.route('**/*',r=>r.request().url()===url && r.request().isNavigationRequest()
        ? r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(file,'utf8')}) : r.abort());
      await isolated.goto(url);
      const result=await isolated.evaluate(probe);
      console.log('Offline accessible controls:',result.status,Boolean(result.short),Boolean(result.week));
      await isolated.close();
    }
    const page=await browser.newPage();
    let navigations=0;
    await page.route('**/*',r=>{
      if(!r.request().isNavigationRequest())return r.abort();
      navigations++;
      return r.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
    });
    const read=()=>page.evaluate(probe);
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
    // The countdown is rendered on hover in a separate portal, sometimes
    // between two WebView2 samples. Re-evaluate the script like the host does.
    await page.evaluate(()=>{
      const button=document.querySelector('#quota');
      button.setAttribute('aria-description','5-часовой лимит: Осталось 89%. Недельный лимит: Осталось 98%');
      document.querySelector('#new-menu').innerHTML=
        '<div role="menuitem" id="short" style="width:250px">5-часовой лимит <span>Осталось 89%</span></div>'+
        '<div role="menuitem" id="week" style="width:250px">Недельный лимит <span>Осталось 98%</span></div>'+
        '<div role="menuitem">Кредиты: 0</div>';
      document.body.insertAdjacentHTML('beforeend','<div id="resetHint" role="tooltip" hidden></div>');
      const tip=document.querySelector('#resetHint');
      const short=document.querySelector('#short');
      short.onpointerenter=()=>{
        short.firstElementChild.setAttribute('aria-describedby',tip.id);
        tip.textContent='Сброс через 2 ч 46 мин';
        tip.hidden=false;
      };
      short.onpointerleave=()=>{
        short.firstElementChild.removeAttribute('aria-describedby');
        tip.hidden=true;
      };
    });
    const now=await page.evaluate(()=>Math.floor(Date.now()/1000));
    const expected=now+166*60;
    const short=page.locator('#short');
    await short.hover();
    await page.mouse.move(600,400);
    const hovered=await read();
    assert.ok(Math.abs(hovered.short.resetAt-expected)<=3,JSON.stringify(hovered));
    assert.equal(hovered.week.resetAt,undefined);
    await page.waitForFunction(t=>Math.abs(messages.at(-1)?.sample?.short?.resetAt-t)<=3,expected,{timeout:3000});
    await page.evaluate(()=>{
      const row=document.querySelector('#week');
      const box=row.getBoundingClientRect(), tip=document.querySelector('#resetHint');
      tip.style.cssText='position:fixed;left:'+(box.right+10)+'px;top:'+box.top+'px';
      tip.hidden=false;
      tip.textContent='Сброс через 3 дн. 4 ч 25 мин';
    });
    // An unlinked tooltip must line up with the hovered row.
    await page.locator('#week').hover();
    const weekly=await read();
    assert.equal(weekly.short.resetAt,hovered.short.resetAt);
    assert.ok(Math.abs(weekly.week.resetAt-(now+3*86400+4*3600+25*60))<=5,JSON.stringify(weekly));
    await page.evaluate(()=>{
      document.querySelector('#resetHint').remove();
      document.querySelector('#quota').setAttribute('aria-expanded','false');
    });
    assert.deepEqual(await read(),weekly);
    await page.evaluate(()=>document.querySelector('#quota').setAttribute('aria-description',
      '5-часовой лимит: Осталось 80%. Недельный лимит: Осталось 98%'));
    assert.equal((await read()).short.resetAt,undefined);
    await page.evaluate(()=>{
      document.querySelector('aside').insertAdjacentHTML('beforeend','<button data-testid="profile-button">Fixture</button>');
      document.querySelector('main').insertAdjacentHTML('beforeend','<span role="tooltip" id="other-tip">Сброс через 2 ч</span>');
      document.querySelector('#week').setAttribute('aria-describedby','other-tip');
      document.querySelector('#quota').setAttribute('aria-expanded','true');
    });
    assert.equal((await read()).week.resetAt,undefined);
    await page.evaluate(()=>document.querySelector('#quota').setAttribute('aria-description',
      '5-hour usage: 0% left. Weekly usage: 59% left'));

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
      history.pushState({},'', '/local/fixture');
      document.body.innerHTML=`
        <aside style="width:52px">
          <nav style="pointer-events:none">
            <button aria-label="Использование" aria-haspopup="menu" aria-expanded="false"
              aria-description="5-часовой лимит — осталось 0%. Недельный лимит — осталось 37%"></button>
          </nav>
          <div inert style="opacity:0"><div style="display:none!important">
            <button aria-label="Использование" aria-description="5-часовой лимит — осталось 91%. Недельный лимит — осталось 84%"></button>
          </div></div>
          <button aria-label="Storage" aria-description="Weekly: 43% left"></button>
        </aside>`;
      window.clicks=0;
      document.querySelector('aside').onclick=()=>clicks++;
    });
    assert.deepEqual(await read(),{status:'current',short:{remaining:0,durationSeconds:18000},week:{remaining:37,durationSeconds:604800}});
    const expectWeek=week=>page.waitForFunction(n=>messages.at(-1)?.sample?.week?.remaining===n,week,{timeout:3000});
    await expectWeek(37);
    await page.evaluate(()=>{
      const panel=document.querySelector('aside > div');
      panel.inert=false;
      panel.firstElementChild.style.display='';
      panel.style.opacity='1';
      document.querySelector('nav').style.display='none';
    });
    await expectWeek(84);
    // Only CSS changes. No menu click, content replacement or navigation.
    await page.evaluate(()=>{
      document.querySelector('nav').style.display='';
      document.querySelector('aside > div').style.opacity='0';
    });
    await expectWeek(37);
    await page.evaluate(()=>document.querySelector('aside > div').style.opacity='1');
    assert.equal((await read()).status,'error');
    assert.equal(await page.evaluate(()=>clicks),0);
    assert.equal(navigations,count);
    console.log('Usage OK: RU collapsed rail, CSS switch, conflicting copies, EN menu, login and SPA updates');

    const observer=fs.readFileSync(path.resolve(__dirname,'../SwarmItBrowser/desk/observe.js'),'utf8');
    const activity=()=>page.evaluate('(()=>{\n'+observer+'\nreturn readWebViewActivity()})()');
    // Advance the extension debounce and native sampling with a controlled clock.
    const clockStart=new Date('2026-01-01T12:00:00Z');
    await page.clock.install({time:clockStart});
    await page.clock.pauseAt(new Date(+clockStart+10000));
    await page.evaluate(()=>{
      document.body.innerHTML=`
        <main inert><button data-composer-primary-action aria-label="Send"></button></main>
        <main data-app-shell-active-page="false"><button data-composer-primary-action aria-label="Stop"></button></main>
        <main data-app-shell-active-page="true"><div data-mcp-app-scroll-host data-transcript-hidden="false">
          <div data-turn-key="old"><div data-turn-response="answer">
            <div data-final-response="true" data-completed-response-item="old">fixture</div>
          </div></div>
          <div data-turn-key="latest"><div data-completed-response-item="progress">progress</div></div>
          <div data-codex-composer-root data-composer-placement="thread"><div data-composer-body>
            <div role="textbox" contenteditable="true">draft</div>
            <button data-composer-primary-action id="primary" aria-label="Отправить">x</button>
          </div></div>
        </div></main>`;
      window.messages=[];
      window.finish=(id,label='Отправить')=>{
        document.querySelector('#primary').ariaLabel=label;
        const latest=document.querySelector('[data-turn-key="latest"]');
        if(id) latest.insertAdjacentHTML('beforeend',`<div data-turn-response="answer" data-local-conversation-final-assistant="true">
          <div data-completed-response-item="${id}" data-final-response="true">fixture</div></div>`);
      };
    });
    await page.addScriptTag({content:observer+'\n'+script('chat_status')});
    const states=()=>page.evaluate(()=>messages.filter(m=>m.type==='polka_chat_status').map(m=>m.state));
    const check=async(native,extension=native,ms=400)=>{
      await page.clock.runFor(ms);
      assert.equal(await activity(),native);
      assert.equal((await states()).at(-1),extension);
    };
    const start=async()=>{
      await page.evaluate(()=>document.querySelector('#primary').ariaLabel='Stop');
      await check('generating');
    };
    await check('idle');
    await start();
    await page.evaluate(()=>document.querySelector('#primary').hidden=true);
    await check('generating','generating',1200);
    await page.evaluate(()=>{
      document.querySelector('#primary').hidden=false;
      finish(null);
    });
    await check('generating');
    await check('idle','idle',5500);
    assert.equal((await states()).includes('done'),false);

    await start();
    await page.locator('#primary').click();
    await page.evaluate(()=>finish('cancelled'));
    await check('idle','idle',1200);
    await start();
    await page.evaluate(()=>{
      finish('error');
      document.querySelector('main:last-child').insertAdjacentHTML('beforeend','<div role="alert">Ошибка генерации</div>');
    });
    await check('idle','idle',1200);
    await page.evaluate(()=>document.querySelector('[role=alert]').remove());
    await start();
    await page.evaluate(()=>finish('wrong-page'));
    await check('answer','generating');
    await page.evaluate(()=>{
      history.pushState({},'', '/local/another');
      document.querySelector('#primary').ariaLabel='Send';
    });
    await check('idle','idle',1100);
    await start();
    await page.evaluate(()=>{
      finish('other-editor');
      const old=document.querySelector('[data-codex-composer-root]');
      old.replaceWith(old.cloneNode(true));
    });
    await check('idle','idle',1200);
    assert.equal((await states()).includes('done'),false);

    await start();
    await page.evaluate(()=>finish('valid'));
    await check('answer','generating');
    await check('answer','done',700);
    assert.equal((await states()).filter(s=>s==='done').length,1);
    await page.evaluate(()=>{
      history.pushState({},'', '/c/empty');
      document.querySelector('[contenteditable]').replaceChildren();
      document.querySelector('#primary').setAttribute('aria-disabled','true');
    });
    await check('idle');
    await start();
    await page.evaluate(()=>finish('empty','Send'));
    await check('answer','generating');
    await check('answer','done',700);
    assert.equal(await page.evaluate(()=>messages.filter(m=>m.type==='polka_chat_status').every(
      m=>Object.keys(m).length===2 && ['idle','generating','done'].includes(m.state))),true);
    assert.equal(navigations,count);
    console.log('Activity OK: old answer, hidden controls, Stop click, error, navigation, editor replacement, RU/EN completion');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
