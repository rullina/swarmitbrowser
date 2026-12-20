const path = require('node:path');
const origin = 'https://swarmit.example';
const desk = path.resolve(__dirname, '../SwarmItBrowser/desk');
const preview = path.resolve(__dirname, '../Preview');

// Match the WebView2 shell's virtual origin and serve only local fixtures.
async function openLocal(page, entry) {
  const files = entry === 'desk.html'
    ? ['desk.html', 'logo.svg', 'desk.css', 'slots.js', 'prompts.js', 'desk.js']
    : [entry];
  const folder = entry === 'desk.html' ? desk : preview;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const name = url.pathname.slice(1);
    if (url.origin !== origin || !files.includes(name)) return route.abort();
    return route.fulfill({path: path.join(folder, name)});
  });
  await page.goto(origin + '/' + entry);
}

module.exports = {openLocal};
