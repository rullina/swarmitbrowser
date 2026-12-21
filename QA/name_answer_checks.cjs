// No remote traffic. A synthetic free-text question and a separate normal composer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const extension = path.join(__dirname,'../SwarmItBrowser/extension');
const source = name => fs.readFileSync(path.join(extension,name),'utf8');
const token = '[K01_CHAT_NAME_REQUIRED_V1]';
const question = 'Какое имя исполнителя использовать в этом чате? '+token;
const markup = `<div data-question-open=true><div data-composer-request-card>
  <div data-markdown-text-style="inherit"><p>${question}</p></div>
  <div data-question-transcript><div contenteditable=true role=textbox><p><br></p></div></div>
  <button data-request-input-submit=true disabled>Отправить</button>
</div></div>`;
(async () => {
  const entry = JSON.parse(source('manifest.json')).content_scripts.find(c=>c.js.includes('name_answer.js'));
  assert.deepEqual(entry.matches,['https://chatgpt.com/*']);
  const browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e));
    await page.route('**/*',r=>r.request().isNavigationRequest()
      ? r.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><main>${question}</main>
        <div data-thread-find-composer><div data-above-composer-conversation-id="start"></div>
        <section></section><div contenteditable=true role=textbox id=main>Черновик</div>
        <button id=other>Отправить</button></div>`}) : r.abort());
    await page.goto('https://chatgpt.com/local/start');
    await page.evaluate(({markup,token})=>{
      window.clicks=[];
      window.requests=[];
      const slot=document.querySelector('section');
      window.chrome.runtime={sendMessage:async msg=>{
        requests.push(msg);
        if(window.mode==='offline') throw Error('Offline');
        if(window.mode==='race') document.querySelector('section [role=textbox]').textContent='Мой текст';
        return {ok:true,profile:{name:'Инкогнито',nameAnswer:window.mode!=='off'}};
      }};
      document.addEventListener('click',e=>{
        const field=slot.querySelector('[role=textbox]');
        clicks.push([e.target.dataset.requestInputSubmit,field?.innerText.trim()]);
        slot.innerHTML=markup;
      });
      slot.addEventListener('input',()=>{
        const button=slot.querySelector('button');
        if(window.mode==='edited') slot.querySelector('[role=textbox]').textContent='Правка';
        if(window.mode==='blocked') return;
        if(window.mode==='delayed') setTimeout(()=>button.disabled=false,20);
        else button.disabled=false;
      });
      window.show=mode=>{
        window.mode=mode;
        history.replaceState({},'',(mode==='outside'?'/c/':'/local/')+mode);
        document.querySelector('[data-above-composer-conversation-id]').dataset.aboveComposerConversationId=
          mode==='previous'?'old':mode;
        slot.innerHTML=mode==='history'?'':mode==='double'?markup+markup:markup;
        if(mode==='unknown') slot.querySelector('p').innerText='Разрешить? '+token;
        if(mode==='code') slot.querySelector('p').innerText=token;
        if(mode==='hidden') slot.firstChild.hidden=true;
        if(mode==='draft') slot.querySelector('[role=textbox]').textContent='Черновик';
      };
    },{markup,token});
    for(const file of entry.js) await page.addScriptTag({content:source(file)});
    for(const mode of ['history','previous','outside','unknown','hidden','double','draft','off','offline',
                        'race','edited','blocked','normal','code','delayed']) {
      const result = await page.evaluate(async mode=>{
        clicks.length=requests.length=0;
        show(mode);
        if(mode==='delayed') await new Promise(resolve=>setTimeout(resolve,60));
        return new Promise(resolve=>setTimeout(()=>resolve({
          clicks,requests,main:document.getElementById('main').innerText,
          field:document.querySelector('section [role=textbox]')?.innerText.trim()
        }),0));
      },mode);
      const valid=['normal','code','delayed'].includes(mode);
      assert.deepEqual(result.clicks,valid?[['true','Инкогнито']]:[],mode);
      assert.equal(result.main,'Черновик',mode);
      const expected={race:'Мой текст',draft:'Черновик',edited:'Правка',blocked:'Инкогнито'};
      assert.equal(result.field || '',expected[mode] || '',mode);
      const query=valid || ['race','edited','blocked','offline','off'].includes(mode);
      assert.deepEqual(result.requests,query?[{type:'polka_profile'}]:[],mode);
    }
    await page.goto('https://chatgpt.com/local/start');
    await page.evaluate(markup=>{document.querySelector('section').innerHTML=markup},markup);
    await page.evaluate(()=>{
      window.sent=[];
      document.querySelector('section').oninput=e=>document.querySelector('section button').disabled=false;
      document.querySelector('section button').onclick=()=>sent.push(document.querySelector('section [role=textbox]').innerText);
    });
    await page.addScriptTag({content:source('name_answer.js')});
    await page.evaluate(()=>{window.stopAnswer=installNameAnswer(()=>'Левый «браузер»')});
    assert.deepEqual(await page.evaluate(()=>sent),['Левый «браузер»']);
    await page.evaluate(()=>stopAnswer());
    assert.deepEqual(errors,[]);
    console.log('K01 OK: opt-in, active question, isolated drafts, SPA, rename, one click, delayed submit');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
