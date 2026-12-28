const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function checkBoardHistory(browser, app) {
  const page = await browser.newPage({
    viewport:{width:1280,height:720}, deviceScaleFactor:1.5, reducedMotion:'reduce'
  });
  try {
    await page.route('**/*', route=>{
      const url = new URL(route.request().url());
      if (url.origin!=='https://swarmit.example' ||
          !/^\/(board\.(html|js|css|svg)|relay\.js|logo\.svg)$/.test(url.pathname)) return route.abort();
      return route.fulfill({path:path.join(app,'desk',url.pathname.slice(1))});
    });
    await page.addInitScript(()=>{
      localStorage.setItem('boardShortcuts', JSON.stringify({back:'F6',forward:'F7'}));
      window.commands = [];
      window.chrome.webview = {
        postMessage(command) { window.commands.push(command); },
        addEventListener(type,receive) { window.reply = data=>receive({data}); }
      };
    });
    await page.goto('https://swarmit.example/board.html');
    const reply = data=>page.evaluate(data=>window.reply(data),data);
    const profiles = Array.from({length:7},(_,index)=>({
      id:String(index), name:'Профиль '+index, photo:'', revision:1
    }));
    await reply({type:'roster',profiles});
    await page.locator('[data-size="6"]').click();
    const state = (id,epoch,history={})=>reply({
      type:'page',id,epoch,url:'https://fixture.test/'+id,...history
    });
    await state('0',2);
    await state('1',5,{back:true,secure:true,popup:true});
    const tile = page.locator('article[data-id="1"]');
    const back = tile.locator('[data-action=back]');
    const forward = tile.locator('[data-action=forward]');
    const assertCommands = async expected=>{
      const actual = await page.evaluate(()=>window.commands
        .filter(({type})=>type==='back'||type==='forward')
        .map(({type,id,epoch})=>({type,id,epoch})));
      assert.deepEqual(actual,expected);
    };

    await page.locator('#sidebar').click();
    for (const width of [780,910,1280,1920]) {
      await page.setViewportSize({width,height:720});
      await tile.locator('.panel-toggle').click();
      assert.ok(await back.isVisible(), 'Кнопка «Назад» скрыта при ширине '+width);
      assert.ok(await forward.isVisible(), 'Кнопка «Вперёд» скрыта при ширине '+width);
      const {x,width:tileWidth} = await tile.boundingBox();
      for (const button of [back,forward]) {
        const bounds = await button.boundingBox();
        assert.ok(bounds.width>=16 && bounds.x>=x && bounds.x+bounds.width<=x+tileWidth);
      }
      const expand = await tile.locator('.expand').boundingBox();
      assert.ok(expand.x+expand.width<=x+tileWidth);
      const layout = await page.evaluate(()=>window.commands.findLast(({type})=>type==='layout'));
      assert.equal(layout.ratio,1.5);
      await page.keyboard.press('Escape');
    }

    await page.mouse.move(25,45);
    await reply({type:'focus',id:'0'});
    // Tab переносит фокус в другую плитку без щелчка.
    await tile.locator('.panel-toggle').hover();
    await tile.locator('.address').waitFor();
    await tile.locator('.address').focus();
    await page.keyboard.press('F6');
    const expected = [{type:'back',id:'1',epoch:5}];
    await assertCommands(expected);
    await back.focus();
    await page.mouse.move(25,45);
    await state('0',3,{back:true,forward:true});
    assert.ok(await back.evaluate(button=>document.activeElement===button));
    await state('1',7,{forward:true});
    assert.ok(await forward.evaluate(button=>document.activeElement===button));
    await page.keyboard.press('Enter');
    expected.push({type:'forward',id:'1',epoch:7});
    await assertCommands(expected);
    await state('1',9,{loading:true,back:true});
    assert.ok(await back.evaluate(button=>document.activeElement===button));
    await back.click();
    expected.push({type:'back',id:'1',epoch:9});
    await assertCommands(expected);
    await state('1',11);
    assert.ok(await tile.locator('.panel-toggle').evaluate(button=>document.activeElement===button));
    await page.keyboard.press('F6');
    await page.keyboard.press('F7');
    await assertCommands(expected);

    await page.locator('#next').click();
    await state('6',12,{forward:true});
    await reply({type:'shortcut',text:'F7'});
    expected.push({type:'forward',id:'6',epoch:12});
    await assertCommands(expected);
  } finally {
    await page.close();
  }
};
