const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Serve only local files. Use a fresh context per language and no real extension storage.
module.exports = async function checkLanguage(browser, root = path.resolve(__dirname, '../SwarmItBrowser')) {
  const ext = path.join(root, 'extension');
  const full = fs.existsSync(path.join(root, 'desk/prompts.js'));
  const profile = {name:'Test <A>', character:'Ω', note:'Keep <note>', five:0, week:100, sub_date:'2030-01-01'};
  const files = new Map(['popup.html','sidepanel.html','newtab.html','ext.css','language.js',
    'panel.js','newtab.js','badge.js','site_credentials.js'].map(file => [file, fs.readFileSync(path.join(ext, file), 'utf8')]));
  files.set('identity.js', 'const POLKA_PROFILE = '+JSON.stringify(profile)+';');
  files.set('faces.js', 'const SwarmFaces = {show(){}};');
  if (full) files.set('prompts.js', fs.readFileSync(path.join(root, 'desk/prompts.js'), 'utf8'));
  for (const locale of ['en-US', 'en', 'ru', 'de', null]) {
    const english = locale === 'en-US' || locale === 'en';
    const page = await browser.newPage({serviceWorkers:'block', viewport:{width:1280, height:900}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = url.pathname.slice(1);
      if (url.origin !== 'https://extension.test' || !files.has(file)) return route.abort();
      const type = file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
      return route.fulfill({body:files.get(file), contentType:type+'; charset=utf-8'});
    });
    await page.addInitScript(({locale, profile}) => {
      if (locale) chrome.i18n = {getUILanguage: () => locale};
      chrome.storage = {local:{get(keys, done){done({swarmCopies:['Keep <text>']});}}, onChanged:{addListener(){}}};
      chrome.runtime = {sendMessage:async () => ({ok:true, profile})};
    }, {locale, profile});
    const text = selector => page.locator(selector).textContent({timeout:2000});
    for (const view of ['popup', 'newtab', 'sidepanel']) {
      await page.goto('https://extension.test/'+view+'.html');
      assert.deepEqual(errors, []);
      assert.equal(await page.locator('html').getAttribute('lang'), english ? 'en' : 'ru');
      assert.equal(await text('h1'), profile.name);
      assert.equal((await text('#sub')).includes('until '), english);
      if (view === 'newtab') {
        assert.ok((await text('#sub')).includes(profile.note));
        assert.equal(await text('.nt-link:last-child span'), '🌐');
        assert.equal((await text('.nt-link:last-child')).includes('My IP'), english);
      } else {
        assert.equal((await text('#connection')).startsWith('Connected · '), english);
        assert.equal(await text('#openIp') === (view === 'popup' ? 'Check IP' : 'My IP'), english);
      }
      if (view !== 'popup' && full) {
        assert.equal(await text('#fiveVal'), '0%');
        assert.equal(await text('#weekVal'), '100%');
        assert.equal(await page.locator('#weekBar').getAttribute('aria-label') === 'Weekly quota remaining', english);
      }
    }
    if (full) {
      await page.click('#editCopies', {timeout:2000});
      assert.equal(await page.locator('#clipeditor textarea').inputValue(), 'Keep <text>');
      assert.equal(await text('#clipeditor .primary') === 'Save', english);
      assert.ok(await page.evaluate(() => document.querySelector('#templates p').textContent.includes(
        SwarmPrompts.identity.match(/\{[^}]+\}/)[0])));
      await page.evaluate(() => {
        for (let i=0; i<5; ++i) document.querySelector('#clipeditor button:last-child').click();
        paint({status:'Unknown status'});
      });
      assert.equal(await page.locator('#clipeditor textarea').count(), 4);
      assert.equal(await text('#webState'), 'Unknown status');
      const statuses = await page.evaluate(() => Array.from(statusLabels, ([status, label]) => {
        paint({status});
        return document.getElementById('webState').textContent === (extensionEnglish ? label : status);
      }));
      assert.equal(statuses.length, 10);
      assert.ok(statuses.every(Boolean));
    }
    await page.evaluate(async () => {
      chrome.runtime.sendMessage = async () => ({ok:false});
      await syncProfile();
    });
    assert.equal((await text('#connection')).startsWith('Disconnected.'), english);
    // Capture closed shadow roots in this offline fixture only.
    await page.evaluate(() => {
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function(options) {
        return window.fixtureRoot = attach.call(this, options);
      };
    });
    await page.addScriptTag({url:'https://extension.test/badge.js'});
    assert.equal(await page.evaluate(() => fixtureRoot.querySelector('.x').title === 'Collapse'), english);
    // Render a closed sign-in panel. No site, credentials or clipboard access.
    await page.evaluate(() => {
      window.POLKA_LOGIN_ROUTES = {};
      window.requests = [];
      chrome.runtime.sendMessage = async ({type}) => {
        requests.push(type);
        return {status:'ready', entries:[{id:1, login:'Test account'}]};
      };
    });
    await page.addScriptTag({url:'https://extension.test/site_credentials.js'});
    const panel = await page.evaluate(() => ({
      name: fixtureRoot.querySelector('select').getAttribute('aria-label'),
      account: fixtureRoot.querySelector('option').textContent,
      closed: fixtureRoot.querySelector('.panel').hidden,
      toggle: fixtureRoot.querySelector('.toggle').textContent,
      requests
    }));
    assert.equal(panel.name === 'Account', english);
    assert.equal(panel.toggle === 'Sign in · SWARM IT', english);
    assert.equal(panel.account, 'Test account');
    assert.equal(panel.closed, true);
    assert.deepEqual(panel.requests, ['polka_site_credentials']);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Extension language OK', full ? 'Full' : 'Multi');
};
