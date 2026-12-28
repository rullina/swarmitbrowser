const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');
const checkBoardHistory = require('./board_history_checks.cjs');

const multi = process.argv.includes('--browser-only');
const app = path.resolve(__dirname, multi ? 'output/browser-source' : '../SwarmItBrowser');
async function run(browser) {
  const page = await browser.newPage({viewport:{width:1920,height:1080}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const output = path.join(__dirname, 'output');
  fs.mkdirSync(output, {recursive:true});
  let atlasLoads=0, releaseAtlas;
  const firstAtlasLoad = new Promise(resolve=>releaseAtlas=resolve);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://rullina.github.io' && url.pathname === '/kvartal01/') {
      if (!atlasLoads) await firstAtlasLoad;
      return route.fulfill({contentType:'text/html',body:`<main data-load="${++atlasLoads}">Атлас Live</main>`});
    }
    const name = url.pathname.slice(1);
    if (url.origin !== 'https://swarmit.example' || !['board.html','board.js','relay.js','board.css','board.svg','logo.svg'].includes(name))
      return route.abort();
    return route.fulfill({path:path.join(app,'desk',name)});
  });
  const portraits = path.join(app,'ui/avatars/64px');
  const profiles = fs.readdirSync(portraits).sort().map((file,i)=>({
    id:String(i), name:['Серёга','Лизок','Папич','Шваб','Арс','Тайлер','Пашок','Тейт','Босс','Окси','Вячеслав','Ярик','Димас','Никс'][i],
    photo:'data:image/png;base64,'+fs.readFileSync(path.join(portraits,file)).toString('base64'),
    character:'',revision:1,running:i>=10,state:['generating','done','idle',null][i-10]
  }));
  await page.addInitScript(()=>{
    window.requests=[];
    window.chrome.webview={
      postMessage(message){window.requests.push(message);},
      addEventListener(type, receive){window.reply=data=>receive({data});}
    };
  });
  await page.goto('https://swarmit.example/board.html');
  const windowTitle = await page.title();
  const send = data=>page.evaluate(data=>window.reply(data),data);
  await send({type:'roster',profiles});
  for (let i=0;i<6;i++) await send({
    type:'page',id:String(i),epoch:2,secure:true,url:'https://example.test/',extensions:['Fixture'],
    entries:i===2?[]:[{login:'user'+(i+1)+'@example.test',password:true,id:i+100}]
  });
  assert.equal(await page.locator('article').count(),6);
  assert.equal(await page.locator('.chip').count(),4);
  assert.match(await page.locator('.chip').last().textContent(),/Браузер/);
  const last = type=>page.evaluate(type=>window.requests.findLast(m=>m.type===type),type);
  const openPanel = panel=>panel.locator('.panel-toggle').click();
  const firstPanel = page.locator('article').first();
  const address = firstPanel.locator('.address');
  assert.equal(await page.locator('.address:visible').count(),0);
  const before = (await last('layout')).views[0];
  assert.ok(before.badge.left>=before.left && before.badge.top>=before.top);
  assert.ok(before.toggle.left>before.badge.left+before.badge.width);
  await firstPanel.locator('.panel-toggle').hover();
  await address.waitFor({state:'visible'});
  await page.waitForFunction(()=>window.requests.findLast(m=>m.type==='layout').views[0].tools?.height>0);
  const shown = (await last('layout')).views[0];
  assert.deepEqual({left:shown.left,top:shown.top,width:shown.width,height:shown.height},
    {left:before.left,top:before.top,width:before.width,height:before.height});
  await page.mouse.move(12,45);
  await address.waitFor({state:'hidden'});
  await page.keyboard.press('Control+l');
  assert.ok(await address.evaluate(el=>el===document.activeElement));
  await address.fill('https://example.test/changed');
  await address.press('Enter');
  assert.equal((await last('navigate')).text,'https://example.test/changed');
  assert.ok(await address.isHidden());
  await send({type:'window',maximized:true});
  const header = await page.locator('header').boundingBox();
  assert.ok(header.height<=35);
  assert.ok((await page.locator('[data-window=close]').boundingBox()).height>=32);
  await page.mouse.click(5,header.height/2);
  assert.deepEqual(await last('window'),{type:'window',text:'move'});
  await page.locator('[data-window=maximize]').click();
  assert.deepEqual(await last('window'),{type:'window',text:'maximize'});
  const viewsWithoutDock = (await last('layout')).views;
  assert.equal((await last('layout')).dock,undefined);
  await page.mouse.move(950,1079);
  await page.waitForFunction(()=>{
    const {dock,views}=window.requests.findLast(m=>m.type==='layout');
    return dock && views.some(view=>view.top+view.height>dock.top);
  });
  assert.deepEqual((await last('layout')).views,viewsWithoutDock);
  await page.mouse.move(950,400);
  await page.waitForFunction(()=>!window.requests.findLast(m=>m.type==='layout').dock);
  await page.locator('.chip').last().focus();
  await page.waitForFunction(()=>window.requests.findLast(m=>m.type==='layout').dock?.height>=40);
  await page.keyboard.press('Enter');
  assert.equal((await last('external')).id,'13');
  await page.locator('#boardKeys').focus();
  await page.waitForFunction(()=>!window.requests.findLast(m=>m.type==='layout').dock);
  const files=['Home page mockup ✓.png','Estimate.xlsx','Agreement.pdf','Sources.zip','Old.txt'].map((name,i)=>({
    id:'file-'+i,name,profile:profiles[i].name,size:[2464200,46920,341000,12879004,56][i]
  }));
  await page.click('#downloadButton');
  assert.ok(await page.isVisible('#downloadEmpty'));
  assert.equal(await page.locator('#downloads input').count(),0);
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#downloads'));
  await send({type:'downloads',files,added:true});
  assert.ok(await page.isVisible('#downloadButton.unread'));
  assert.equal(await page.title(),windowTitle);
  assert.equal(await page.getByRole('button',{name:'Загрузки · Есть новая загрузка',exact:true}).count(),1);
  assert.equal(await page.getAttribute('#downloadButton','title'),'Загрузки · Есть новая загрузка');
  await page.click('#downloadButton');
  assert.equal(await page.getByRole('button',{name:'Загрузки',exact:true}).count(),1);
  assert.equal(await page.getAttribute('#downloadButton','title'),'Загрузки');
  assert.equal(await page.locator('#downloadButton.unread').count(),0);
  assert.deepEqual(await page.locator('.fileName').allTextContents(),files.slice(0,4).map(f=>f.name));
  const openLayout=await last('layout');
  assert.equal(openLayout.views.length,6);
  assert.ok(openLayout.overlay.width<=360 && openLayout.overlay.height<330);
  await page.waitForTimeout(180);
  await page.screenshot({path:path.join(output,multi?'downloads-multi.png':'downloads.png'),
    clip:{x:Math.floor(openLayout.overlay.left-80),y:0,width:512,height:430}});
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('.file:focus .fileName').textContent(),files[1].name);
  await page.keyboard.press('Enter');
  assert.deepEqual(await last('copyDownload'),{type:'copyDownload',id:'file-1'});
  assert.ok(!(await last('layout')).overlay);
  await page.click('#downloadButton');
  await page.locator('.reveal').nth(2).click();
  assert.deepEqual(await last('revealDownload'),{type:'revealDownload',id:'file-2'});
  await page.click('#downloadButton');
  await page.locator('.file').first().hover();
  await page.mouse.down();
  await page.mouse.move(600,540,{steps:5});
  await page.mouse.up();
  assert.deepEqual(await last('dragDownload'),{type:'dragDownload',id:'file-0'});
  assert.equal((await last('copyDownload')).id,'file-1');
  assert.deepEqual((await last('layout')).views,openLayout.views);
  await page.click('#downloadButton');
  await page.keyboard.press('Control+c');
  assert.equal((await last('copyDownload')).id,'file-0');
  await page.click('#downloadButton');
  await send({type:'focus',id:'0'});
  assert.ok(await page.isHidden('#downloads'));
  await page.click('#downloadButton');
  await page.setViewportSize({width:780,height:520});
  const longName='Very long filename '.repeat(24)+'.pdf';
  await send({type:'downloads',files:[{...files[0],name:longName,profile:'А'.repeat(140)}]});
  assert.equal(await page.locator('.fileName').textContent(),longName);
  assert.ok(await page.locator('#downloads').evaluate(el=>el.scrollWidth===el.clientWidth &&
    el.getBoundingClientRect().right<=innerWidth && el.getBoundingClientRect().bottom<=innerHeight));
  await page.setViewportSize({width:1920,height:1080});
  await page.click('#clearDownloads');
  assert.deepEqual(await last('clearDownloads'),{type:'clearDownloads'});
  await send({type:'downloads',files:[]});
  assert.ok(await page.isVisible('#downloadEmpty'));
  await page.click('header img');
  assert.ok(await page.isHidden('#downloads'));
  await page.focus('#boardKeys');
  await send({type:'downloads',files,added:true});
  assert.equal(await page.locator('#boardKeys:focus').count(),1);
  await page.click('#downloadButton');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('.file:focus .fileName').textContent(),files[3].name);
  await page.locator('.reveal').nth(2).focus();
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator('.file:focus .fileName').textContent(),files[1].name);
  const newFile={...files[1],id:'new-file'};
  await send({type:'downloads',files:[newFile,...files],added:true});
  assert.equal(await page.locator('.file').nth(2).evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Control+c');
  assert.deepEqual(await last('copyDownload'),{type:'copyDownload',id:files[1].id});
  await page.click('#downloadButton');
  await page.locator('.reveal').nth(2).focus();
  const anotherFile={...newFile,id:'another-file'};
  await send({type:'downloads',files:[anotherFile,newFile,...files],added:true});
  assert.equal(await page.locator('.reveal').nth(3).evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Enter');
  assert.deepEqual(await last('revealDownload'),{type:'revealDownload',id:files[1].id});
  await page.click('#downloadButton');
  await page.keyboard.press('ArrowUp');
  const latestFile={...newFile,id:'latest-file'};
  const recentFiles=[latestFile,anotherFile,newFile,...files];
  await send({type:'downloads',files:recentFiles,added:true});
  assert.equal(await page.locator('#downloads:focus').count(),1);
  const commandCount=()=>page.evaluate(()=>window.requests.length);
  const beforeCopy=await commandCount();
  await page.keyboard.press('Control+c');
  assert.equal(await commandCount(),beforeCopy);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.locator('.file').first().evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Control+c');
  assert.deepEqual(await last('copyDownload'),{type:'copyDownload',id:latestFile.id});
  await page.click('#downloadButton');
  await page.focus('#clearDownloads');
  await send({type:'downloads',files:recentFiles.slice(1)});
  assert.equal(await page.locator('#clearDownloads:focus').count(),1);
  await page.keyboard.press('Enter');
  assert.deepEqual(await last('clearDownloads'),{type:'clearDownloads'});
  await send({type:'downloads',files:[]});
  assert.equal(await page.locator('#downloads:focus').count(),1);
  const beforeEmptyKeys=await commandCount();
  for (const key of ['ArrowUp','ArrowDown','Control+c','Enter']) await page.keyboard.press(key);
  assert.equal(await commandCount(),beforeEmptyKeys);
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#downloads'));
  assert.equal(await page.locator('#downloadButton:focus').count(),1);
  await send({type:'downloads',files,added:true});
  await send({type:'downloads',files:[]});
  assert.equal(await page.getByRole('button',{name:'Загрузки',exact:true}).count(),1);
  assert.equal(await page.getAttribute('#downloadButton','title'),'Загрузки');
  assert.equal(await page.locator('#downloadButton.unread').count(),0);
  async function enable() {
    assert.equal(await page.locator('.codex:visible,#agents:visible,#bridgeToggle:visible').count(),0);
    await page.click('#agentMode');
    assert.deepEqual(await last('agentMode'),{type:'agentMode',enabled:true});
    assert.ok(await page.isDisabled('#agentMode'));
    await send({type:'agentMode',enabled:true});
    assert.ok(await page.isVisible('#agents'));
  }
  if (!multi) {
    for(const action of ['jobs','summary','agentMode','relay']) assert.equal(await last(action),undefined);
    await enable();
    await page.click('#bridgeToggle');
    await page.fill('#relayText','Draft');
    await page.click('#agentMode');
    await send({type:'agentMode',enabled:true,error:'Busy'});
    assert.ok(await page.isVisible('#relayPanel'));
    await page.click('#agentMode');
    await send({type:'agentMode',enabled:false});
    assert.ok(await page.isHidden('#relayPanel'));
    await enable();
    await page.click('#bridgeToggle');
    assert.equal(await page.inputValue('#relayText'),'Draft');
    await page.click('#bridgeToggle');
    await page.evaluate(()=>document.querySelector('output').hidden=true);
  }
  await page.hover('#atlasTab');
  await page.mouse.move(400,25);
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#atlasDrawer').isVisible(),false);
  await page.hover('#atlasTab');
  await page.waitForSelector('#atlasDrawer[open]');
  assert.equal((await last('layout')).views.length,0);
  assert.ok(await page.isVisible('#atlasStatus'));
  const frame = page.locator('#atlasView iframe');
  assert.equal(await frame.getAttribute('src'),'https://rullina.github.io/kvartal01/#atlas');
  assert.ok((await frame.boundingBox()).width>1880);
  releaseAtlas();
  await page.frameLocator('#atlasDrawer iframe').locator('main').waitFor();
  await page.waitForSelector('#atlasStatus',{state:'hidden'});
  await send({type:'shortcut',text:'Escape'});
  await page.waitForSelector('#atlasDrawer',{state:'hidden'});
  // Keep the mouse over the trigger for longer than the 350 ms hover delay.
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#atlasDrawer').isVisible(),false);
  assert.equal(atlasLoads,1);
  assert.equal((await last('layout')).views.length,6);
  const keysButton = page.locator('#boardKeys');
  const atlasClose = page.locator('#closeAtlas');
  const searchInput = page.locator('#filter');
  assert.equal(await keysButton.getAttribute('title'),'Настроить горячие клавиши доски');
  assert.equal(await atlasClose.getAttribute('title'),'Закрыть · Esc / F8');
  assert.match(await searchInput.getAttribute('title'),/Ctrl\+K/);
  await page.click('#boardKeys');
  await page.getByRole('button',{name:'Atlas Live',exact:true}).click();
  await page.keyboard.press('F9');
  assert.match(await page.innerText('#keyFeedback'),/уже назначено/);
  await page.keyboard.press('F7');
  await page.click('#closeKeys');
  await page.keyboard.press('F7');
  await page.waitForSelector('#atlasDrawer[open]');
  assert.equal(await atlasClose.getAttribute('title'),'Закрыть · Esc / F7');
  assert.equal(await atlasClose.textContent(),'Закрыть · Esc / F7');
  const atlas=page.frameLocator('#atlasDrawer iframe');
  await atlas.locator('main[data-load="1"]').waitFor();
  await page.click('#reloadAtlas');
  await atlas.locator('main[data-load="2"]').waitFor();
  const failed = {type:'atlasError',name:await frame.getAttribute('name')};
  await send(failed);
  assert.match(await page.innerText('#atlasStatus'),/Не удалось открыть/);
  await page.click('#retryAtlas');
  await atlas.locator('main[data-load="3"]').waitFor();
  await send(failed); // A delayed failure of the old frame cannot cover the new map.
  assert.equal(await frame.count(),1);
  assert.ok(await page.isHidden('#atlasStatus'));
  await page.locator('#atlasGrip').hover();
  await page.mouse.wheel(-16,160);
  assert.ok(await page.isVisible('#atlasDrawer'));
  await page.mouse.wheel(-70,2);
  await page.waitForSelector('#atlasDrawer',{state:'hidden'});
  await page.keyboard.press('F7');
  await page.locator('#atlasGrip').hover();
  const grip = await page.locator('#atlasGrip').boundingBox();
  await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);
  await page.mouse.down();
  await page.mouse.move(grip.x+grip.width/2-95,grip.y+grip.height/2,{steps:6});
  await page.mouse.up();
  await page.waitForSelector('#atlasDrawer',{state:'hidden'});
  await keysButton.click();
  await page.locator('#keyDialog').getByRole('button',{name:'Поиск профиля',exact:true}).click();
  await page.keyboard.press('Control+Shift+k');
  assert.match(await searchInput.getAttribute('title'),/Ctrl\+Shift\+K/);
  await page.getByRole('button',{name:'Снять сочетание · Поиск профиля',exact:true}).click();
  await page.getByRole('button',{name:'Снять сочетание · Atlas Live',exact:true}).click();
  assert.equal(await atlasClose.getAttribute('title'),'Закрыть · Esc');
  assert.equal(await searchInput.getAttribute('placeholder'),'Поиск профиля');
  assert.doesNotMatch(await searchInput.getAttribute('title'),/Ctrl\+/);
  await page.click('#resetKeys');
  assert.equal(await atlasClose.getAttribute('title'),'Закрыть · Esc / F8');
  assert.match(await searchInput.getAttribute('title'),/Ctrl\+K/);
  await page.click('#closeKeys');
  await page.keyboard.press('F8');
  await page.waitForSelector('#atlasDrawer[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#atlasDrawer',{state:'hidden'});
  await page.click('#boardKeys');
  await page.locator('#safeRight').fill('160');
  await page.locator('#safeRight').press('Tab');
  await page.getByRole('button',{name:'Следующая страница',exact:true}).click();
  await page.keyboard.press('Alt+Shift+N');
  await page.click('#closeKeys');
  await page.keyboard.press('Alt+Shift+N');
  assert.equal(await page.innerText('#counter'),'2 / 2');
  await page.keyboard.press('Control+PageUp');
  assert.equal(await page.innerText('#counter'),'1 / 2');
  await send({type:'window',maximized:true});
  await page.click('[data-window=minimize]');
  assert.deepEqual(await last('window'),{type:'window',text:'minimize'});
  const agent = id=>page.locator('.agent-button[data-id="'+id+'"]');
  assert.equal(await page.locator('.agent-button').count(),profiles.length);
  await require('./board_sidebar_checks.cjs')(page,profiles,send,last,output,multi);
  const at = Math.floor(Date.now()/1000);
  const measured=profiles.map(p=>p.id==='0' ? {...p,limits:{updatedAt:at,
    short:{label:'5 часов',durationSeconds:18000,remaining:0,resetAt:at+9960},week:{label:'Неделя',remaining:64}}} :
    p.id==='1' ? {...p,limits:{updatedAt:at-60,staleAt:at-1,week:{remaining:17}}} :
    p.id==='2' ? {...p,limits:{message:'Откройте ChatGPT для замера лимитов'}} :
    ['3','4','5'].includes(p.id) ? {...p,limits:{updatedAt:at,
      short:{durationSeconds:18000,remaining:{3:67,4:12,5:100}[p.id]}}} : p);
  const multiProfiles=profiles.map(p=>p.id==='0'?{...p,state:'done',unread:12}:p);
  await send({type:'roster',profiles:multi?multiProfiles:measured});
  await agent('0').hover();
  const tooltip = page.locator('#agentDetails');
  await tooltip.waitFor();
  const details = await last('layout');
  assert.ok(details.overlay && details.views.length===6);
  if (multi) {
    assert.deepEqual(await tooltip.locator(':scope > *').allTextContents(),[profiles[0].name,'Готово ×12']);
    assert.equal(await tooltip.locator('dl,.quota-stamp').count(),0);
  } else {
    const hint = tooltip.getByText('Наведите на лимит в меню “Использование” ChatGPT',{exact:true});
    assert.match(await tooltip.innerText(),/5 часов\s+0%/);
    assert.match(await tooltip.innerText(),/Восстановление: [\d.]+/);
    assert.match(await tooltip.innerText(),/Сброс через 2 ч 46 мин/);
    assert.match(await tooltip.innerText(),/64%/);
    assert.equal(await hint.count(),1);
    const updateResetTimes = (short,week)=>send({type:'roster',profiles:measured.map(p=>p.id==='0' ?
      {...p,limits:{...p.limits,short:{...p.limits.short,resetAt:short},week:{...p.limits.week,resetAt:week}}} : p)});
    await updateResetTimes(undefined,undefined);
    assert.equal(await hint.count(),1);
    assert.equal(await tooltip.locator('.reset').count(),0);
    await updateResetTimes(at-60,at+86400);
    assert.equal(await hint.count(),0);
    assert.equal(await tooltip.locator('.reset').count(),2);
    await agent('1').hover();
    await page.locator('#agentDetails[data-quota=stale]').waitFor();
    assert.deepEqual(await tooltip.locator('dt').allTextContents(),['Недельный']);
    assert.match(await tooltip.innerText(),/17%[\s\S]*Данные устарели/);
    await agent('2').hover();
    await page.locator('#agentDetails[data-quota=missing]').waitFor();
    assert.equal(await tooltip.locator('dl').count(),0);
    assert.deepEqual(await tooltip.locator('.quota-stamp').allTextContents(),['Откройте ChatGPT для замера лимитов']);
    assert.equal(await agent('2').locator('.agent-meter.unknown').count(),2);
  }
  await page.locator('.agent-bookmark[data-bookmark="2"]').click();
  assert.equal(await page.locator('.agent-bookmark[data-bookmark="2"]').getAttribute('aria-pressed'),'true');
  await page.mouse.move(630,30);
  const firstWidth = await page.locator('article[data-id="0"]').evaluate(node=>node.offsetWidth);
  const secondWidth = await page.locator('article[data-id="1"]').evaluate(node=>node.offsetWidth);
  await send({type:'focus',id:'1'});
  await send({type:'focus',id:'0'});
  await send({type:'focus',id:'1'});
  await page.waitForFunction(()=>document.querySelector('article[data-id="1"]').offsetWidth>
    document.querySelector('article[data-id="0"]').offsetWidth);
  await page.waitForTimeout(220);
  const activeWidth = await page.locator('article.active').evaluate(node=>node.offsetWidth);
  assert.ok(activeWidth>secondWidth*1.05);
  const preserved = await last('layout');
  assert.equal(preserved.views.length,6);
  await send({type:'focus',id:'0'});
  await page.waitForTimeout(220);
  assert.equal(await page.locator('article.active').evaluate(node=>node.offsetWidth),firstWidth);
  await send({type:'roster',profiles});
  const loginPage={type:'page',id:'0',epoch:3,secure:true,url:'https://auth.openai.com/log-in',
    entries:[{login:'first',password:true,id:100,totp:true},{login:'selected',password:true,id:200,totp:true}]};
  const panel=page.locator('article[data-id="0"]');
  const credentials=panel.locator('.credentials'), loginToggle=panel.getByRole('button',{name:'Вход',exact:true});
  const dismiss=panel.getByRole('button',{name:'Скрыть панель входа'});
  const account=panel.locator('select'), otp=panel.locator('[data-action=totp]');
  assert.ok(await credentials.isHidden());
  await send(loginPage);
  assert.ok(await credentials.isHidden());
  await openPanel(panel);
  assert.ok(await credentials.isHidden());
  await loginToggle.click();
  assert.ok(await credentials.isVisible());
  assert.equal((await last('showTotp')).account,100);
  await account.selectOption('200');
  assert.equal((await last('showTotp')).account,200);
  const code={type:'totp',id:'0',account:200,epoch:3,value:'123456',expires:Math.floor(Date.now()/1000)+25};
  await send({...code,account:100,value:'999999'});
  assert.doesNotMatch(await otp.textContent(),/999999/);
  await send(code);
  assert.match(await otp.textContent(),/123456/);
  await dismiss.click();
  assert.ok(await credentials.isHidden());
  assert.ok(await otp.isHidden());
  assert.doesNotMatch(await otp.textContent(),/123456/);
  assert.equal(await loginToggle.getAttribute('aria-expanded'),'false');
  assert.ok(await loginToggle.evaluate(button=>button===document.activeElement));
  const totpRequests = await page.evaluate(()=>window.requests.filter(m=>m.type==='showTotp').length);
  await send(loginPage);
  assert.ok(await credentials.isHidden());
  assert.equal(await page.evaluate(()=>window.requests.filter(m=>m.type==='showTotp').length),totpRequests);
  assert.ok(await page.locator('article[data-id="1"] .credentials').isHidden());
  // NavigationStarting invalidates entries before WebView2 loads the MFA challenge.
  await send({...loginPage,epoch:4,secure:false,loading:true,entries:[]});
  assert.ok(await otp.isHidden());
  await send({...loginPage,epoch:5,url:'https://auth.openai.com/mfa-otp-challenge'});
  assert.ok(await credentials.isHidden());
  await loginToggle.click();
  assert.ok(await credentials.isVisible());
  assert.equal(await account.inputValue(),'200');
  assert.deepEqual(await last('showTotp'),{type:'showTotp',id:'0',account:200,epoch:5});
  await send(code);
  assert.doesNotMatch(await otp.textContent(),/123456/);
  await send({type:'totp',id:'0',account:200,epoch:5,unavailable:true});
  assert.match(await otp.textContent(),/проверьте ключ/);
  await send({...code,epoch:5,value:'012345'});
  assert.match(await otp.textContent(),/012345/);
  await otp.click();
  assert.deepEqual(await last('totp'),{type:'totp',id:'0',account:200,epoch:5});
  const chatPage={...loginPage,url:'https://chatgpt.com/',epoch:6,entries:[{login:'first',id:100,password:true}]};
  await send(chatPage);
  assert.ok(await credentials.isHidden());
  assert.equal(await account.inputValue(),'100');
  assert.ok(await otp.isHidden());
  assert.doesNotMatch(await otp.textContent(),/012345/);
  await loginToggle.click();
  assert.equal(await loginToggle.getAttribute('aria-expanded'),'true');
  assert.ok(await credentials.isVisible());
  await dismiss.click();
  await send({...chatPage,url:'https://chatgpt.com/c/fixture',epoch:7});
  assert.ok(await credentials.isHidden());
  await send({...loginPage,url:'https://github.com/login',epoch:8});
  assert.ok(await credentials.isHidden());
  await send({...chatPage,epoch:9});
  assert.ok(await credentials.isHidden());
  await page.keyboard.press('Escape');
  if (!multi) await send({type:'roster',profiles:measured});
  for (const [width,height] of [[2560,1440],[2048,1152],[1706,960],[1920,1080],[1536,864],[1280,720]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const {views}=await last('layout');
    assert.equal(views.length,6);
    for(const v of views){
      assert.ok(v.width>300 && v.height>200 && v.left>=0 && v.top>=0 && v.left+v.width<=width && v.top+v.height<=height);
      for(const b of views) if (b.id!==v.id) assert.ok(b.left+b.width<=v.left || v.left+v.width<=b.left ||
        b.top+b.height<=v.top || v.top+v.height<=b.top);
    }
    const {center,edge} = await page.evaluate(()=>{
      const atlas = document.querySelector('#atlasTab').getBoundingClientRect();
      const controls = [...document.querySelectorAll('.toolbar-end button')];
      return {center:atlas.left+atlas.width/2,edge:Math.max(...controls.map(node=>node.getBoundingClientRect().right))};
    });
    assert.ok(Math.abs(center-width/2)<1);
    assert.ok(edge<=width-160);
    const overflow = await page.locator('.bar,.access,header').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    assert.deepEqual(overflow,[]);
    for (const selector of ['.profile-badge img','.panel-toggle svg']) {
      assert.equal(await page.locator(selector+':visible').count(),6,selector+' missing at '+width);
    }
    if (!multi) {
      assert.equal(await page.locator('.profile-badge .panel-quota:visible').count(),6);
      assert.ok(await page.locator('.profile-badge').evaluateAll(badges=>badges.every(badge=>{
        const quota = badge.querySelector('.panel-quota').getBoundingClientRect();
        return quota.left>=badge.querySelector('.identity').getBoundingClientRect().right &&
          quota.right<=badge.closest('article').querySelector('.panel-toggle').getBoundingClientRect().left;
      })));
    }
    if(width===1920)await page.screenshot({path:path.join(output,multi ? 'board-multi.png' : 'board.png')});
    if(!multi && width===1280)await page.screenshot({path:path.join(output,'board-1280.png')});
  }
  if (!multi) {
    await send({type:'roster',profiles});
    // At 150% scaling, all six selected panels and a full queue must still be usable.
    await page.locator('.pick').evaluateAll(items=>items.forEach(item=>item.click()));
    await page.click('#prepare');
    const batch = await last('summary');
    assert.equal(batch.selection.length,6);
    const excerpts = batch.selection.map(({id})=>({label:profiles[id].name,text:'Page '+id}));
    await send({type:'summary',request:batch.request,sources:excerpts});
    const fullQueue = Array.from({length:128},(_,i)=>({
      id:'job-'+i,task:'Task '+i,label:profiles[i%6].name,state:'done',result:'Reply '+i
    }));
    await send({type:'jobs',jobs:fullQueue});
    assert.equal(await page.locator('#jobs details').count(),128);
    assert.equal(await page.locator('#sources textarea').count(),6);
    assert.ok(await page.locator('#queue').evaluate(node=>node.scrollWidth<=node.clientWidth));
    await page.click('#job-62 summary');
    await send({type:'jobs',jobs:fullQueue});
    assert.ok(await page.locator('#job-62 p').isVisible());
    assert.ok(await page.locator('#job-62 summary').evaluate(node=>node===document.activeElement));
    await page.click('#closeQueue');
    await page.waitForFunction(()=>window.requests.findLast(m=>m.type==='layout').views.length===6);
  }
  // Keep the entire verification hint visible even with a long login in a six-up layout.
  const first = page.locator('article').first();
  const normalTop = (await last('layout')).views[0].top;
  const navigate = url=>send({type:'page',id:'0',epoch:3,secure:true,url,
    entries:[{login:'long-account-name-for-a-narrow-panel@example.test',id:100,password:true}]});
  for (const [route,expected] of [['email-verification','Код из письма'],['mfa','2FA'],
                                   ['u/mfa-otp-challenge','приложение-аутентификатор']]) {
    await navigate('https://auth.openai.com/'+route);
    await openPanel(first);
    const help = first.locator('.verification');
    assert.ok(await help.isHidden());
    await first.locator('.login-toggle').click();
    assert.match(await help.innerText(),new RegExp(expected));
    assert.ok(await help.evaluate(node=>node.scrollWidth<=node.clientWidth && node.offsetHeight>0));
    if (!multi) assert.ok(await first.locator('[data-action=summary]').isDisabled());
    await page.waitForFunction(()=>window.requests.findLast(m=>m.type==='layout').views[0].top===
      document.querySelector('.view').getBoundingClientRect().top);
    assert.equal((await last('layout')).views[0].top,normalTop);
  }
  await navigate('https://example.test/mfa');
  assert.ok(await first.locator('.verification').isHidden());
  await page.waitForFunction(top=>window.requests.findLast(m=>m.type==='layout').views[0].top===top,normalTop);
  const separate = profiles.map(p=>p.id==='1'?{...p,running:true}:p);
  await send({type:'roster',profiles:separate});
  await openPanel(first);
  await first.locator('.handle').press('Alt+ArrowRight');
  assert.deepEqual((await last('layout')).views.slice(0,2).map(v=>v.id),['2','0']);
  await page.waitForFunction(()=>document.activeElement.matches('article[data-id="0"] .handle'));
  await page.keyboard.press('Alt+ArrowLeft');
  assert.deepEqual((await last('layout')).views.slice(0,2).map(v=>v.id),['0','2']);
  await send({type:'roster',profiles});
  const loginPanel = page.locator('article[data-id="0"]');
  await openPanel(loginPanel);
  const accountToggle = loginPanel.locator('.login-toggle');
  if (await accountToggle.getAttribute('aria-expanded')==='false') await accountToggle.click();
  await loginPanel.locator('[data-action=login]').click();
  assert.equal((await last('login')).account,100);
  const addPanel = page.locator('article[data-id="2"]');
  await openPanel(addPanel);
  await addPanel.locator('.login-toggle').click();
  await addPanel.locator('[data-action=add]').click();
  assert.equal((await last('add')).id,'2');
  await openPanel(page.locator('article').nth(1));
  await page.locator('.expand').nth(1).click();
  assert.deepEqual((await last('layout')).views.map(v=>v.id),['1']);
  await openPanel(first);
  await page.locator('.expand').click();
  await openPanel(first);
  await page.locator('.handle').first().dragTo(page.locator('article').nth(3));
  assert.equal((await last('layout')).views[3].id,'0');
  if (!await page.isVisible('#filter')) await page.click('#sidebar');
  await page.locator('.agent-slot .separate').first().click();
  assert.deepEqual(await last('detach'),{type:'detach',id:'3'});
  const {height} = page.viewportSize();
  await page.mouse.move(300,height-1);
  await page.locator('.chip').last().click();
  assert.equal((await last('external')).id,'13');
  await page.click('[data-size="2"]');
  await page.reload();
  if (!multi) await enable();
  await send({type:'roster',profiles});
  assert.deepEqual((await last('layout')).views.map(v=>v.id),['3','1']);
  assert.equal(await page.locator('.agent-bookmark[data-bookmark="2"]').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#next').getAttribute('title'),/Alt\+Shift\+N/);
  await page.click('#next');
  assert.deepEqual((await last('layout')).views.map(v=>v.id),['2','0']);
  for (const id of ['2','0']) await send({type:'page',id,epoch:7,secure:true,url:'https://example.test/'});
  if (!multi) {
    await openPanel(first);
    await page.locator('.pick').first().check();
    await openPanel(page.locator('article').last());
    await page.locator('.pick').last().check();
    await page.click('#prepare');
    const selection = await last('summary');
    assert.deepEqual(selection.selection,[{id:'2',epoch:7},{id:'0',epoch:7}]);
    const sources = [{label:'Папич',text:'Example page'},{label:'Серёга',text:'Other page'}];
    await send({type:'page',id:'0',epoch:8,secure:true,url:'https://changed.test/'});
    await send({type:'summary',request:selection.request,sources});
    assert.equal(await page.locator('#queue').isVisible(),false);
    assert.equal(await page.locator('.pick:checked').count(),1);
    await openPanel(page.locator('article').last());
    await page.locator('.pick').last().check();
    await page.click('#prepare');
    await send({type:'summary',request:(await last('summary')).request,sources});
    assert.equal(await page.inputValue('#context'),'Example page');
    assert.equal((await last('layout')).views.length, 0);
    await send({type:'jobs',jobs:[],limit:5});
    assert.equal(await page.inputValue('#limit'),'5');
    await page.fill('#tasks','task\n'.repeat(33));
    await page.click('#enqueue');
    assert.match(await page.innerText('#feedback'),/64/);
    assert.ok(!(await last('enqueue')));
    await page.fill('#context','Edited page');
    await page.fill('#tasks','first\nsecond');
    assert.equal(await page.innerText('#feedback'),'');
    await page.click('#enqueue');
    assert.deepEqual((await last('enqueue')).tasks,['first','second']);
    assert.deepEqual((await last('enqueue')).sources,[{label:'Папич',text:'Edited page'},sources[1]]);
    assert.equal(await page.innerText('#total'),'2 × 2 = 4 из 64');
    await send({type:'jobs',jobs:[{id:'one',state:'running',task:'first'}]});
    assert.equal(await page.locator('#sources textarea').count(),0);
    await page.click('#closeQueue');
    await page.waitForFunction(()=>window.requests.findLast(m=>m.type==='layout').views.length===2);
    assert.match(await page.innerText('#agents'),/1$/);
    await send({type:'roster',profiles,outstanding:0});
    assert.equal(await page.innerText('#agents'),'Задачи Codex');
    await page.click('#agents');
    const failed = {id:'one',label:'Серёга',state:'failed',task:'first',result:'error'};
    await send({type:'jobs',jobs:[failed,{id:'two',label:'Папич',state:'queued',task:'first'}]});
    await page.selectOption('#jobFilter','active');
    await page.click('#jobs summary');
    await page.click('#jobs button');
    assert.equal((await last('cancel')).job,'two');
    await send({type:'jobs',jobs:[failed,{id:'two',state:'cancelled',task:'first'}]});
    await page.selectOption('#jobFilter','failed');
    assert.match(await page.innerText('#jobs summary'),/Серёга/);
    await page.selectOption('#jobFilter','all');
    await send({type:'jobs',jobs:[failed]});
    await page.click('#jobs summary');
    await page.click('#jobs button');
    assert.equal((await last('retry')).job,'one');
    await send({type:'jobs',jobs:[{id:'one',state:'done',task:'first',result:'ok'}]});
    assert.equal(await page.innerText('#jobs p'),'ok');
    await page.click('#closeQueue');
    const summaryPanel = page.locator('article[data-id="2"]');
    await openPanel(summaryPanel);
    await summaryPanel.locator('[data-action=summary]').click();
    const single = await last('summary');
    assert.deepEqual(single.selection,[{id:'2',epoch:7}]);
    await send({type:'summary',request:single.request,sources:[sources[0]]});
    assert.equal(await page.locator('#sources textarea').count(),1);
    await page.click('#closeQueue');
  }
  await require('./profile_search_checks.cjs')(page,assert,profiles,send,last);
  await page.setViewportSize({width:1280,height:720});
  await page.click('[data-size="3"]');
  await page.waitForFunction(()=>document.querySelector('main').getAnimations().length===0);
  const vertical = (await last('layout')).views;
  assert.equal(vertical.length,3);
  assert.ok(vertical.every(view=>view.left===vertical[0].left && view.width===vertical[0].width && view.height>=100));
  assert.ok(vertical.every((view,i)=>i===0 || vertical[i-1].top+vertical[i-1].height<=view.top));
  await page.keyboard.press('Control+PageUp');
  assert.equal(await page.innerText('#counter'),'1 / 4');
  await page.reload();
  await send({type:'roster',profiles});
  assert.equal(await page.getAttribute('[data-size="3"]','aria-pressed'),'true');
  await page.setViewportSize({width:1920,height:1080});
  if (!multi) await enable();
  await page.click('[data-size="2"]');
  await require('./sol_board_checks.cjs')(page,profiles,files,send,last,output,multi);
  await require('./handoff_alert_checks.cjs')(page,profiles,send,last,output,multi);
  await require('./board_sidebar_checks.cjs').checkAnswerSound(page,profiles,send,multi);
  await require('./board_sidebar_checks.cjs').checkNotes(page,profiles,send,last);

  if (multi) {
    assert.equal(await page.locator('#agentMode,#queue,#agents,#bridgeToggle,#relayPanel,.pick,.codex,[data-action=summary]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Multi OK: six desktop sizes, move, restore, profile actions, search, no task controls');
    return;
  }
  const fixture = await browser.newPage();
  await fixture.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}));
  await fixture.goto('https://fixture.example/');
  const summary = fs.readFileSync(path.join(app,'desk','summary.js'),'utf8');
  await fixture.setContent('<main><h1>Title</h1><a href="/private?value=hidden">Example</a><p>123456</p><form>omit</form><textarea>omit</textarea></main>');
  const text = await fixture.evaluate(summary);
  assert.match(text,/# Title/);
  assert.match(text,/↗ Example/);
  assert.doesNotMatch(text,/hidden|omit|123456/);
  await fixture.setContent('<main><p style="opacity:0">omit</p><div role="textbox">omit</div><p>Visible</p></main>');
  assert.equal(await fixture.evaluate(summary),'fixture.example\nVisible');
  await fixture.setContent('<main>'+Array.from({length:12},(_,i)=>'<p>'+i+' '+('a '.repeat(215))+'</p>').join('')+'</main>');
  assert.ok((await fixture.evaluate(summary)).length<=3600);
  await fixture.setContent('<input autocomplete="section-verify one-time-code"><p>Private</p>');
  assert.equal(await fixture.evaluate(summary),null);
  await fixture.setContent('<input type=password><p>Private</p>');
  assert.equal(await fixture.evaluate(summary),null);
  assert.deepEqual(errors,[]);
  console.log('Board OK: six desktop sizes, move, expand, restore, profile actions, external dock');
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.SWARMIT_TEST_BROWSER || chromium.executablePath()});
  try {
    await checkBoardHistory(browser,app);
    await run(browser);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
