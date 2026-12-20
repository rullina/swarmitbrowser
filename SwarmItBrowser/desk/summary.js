(() => {
  if (location.protocol !== 'https:' || location.hostname === 'auth.openai.com' ||
      /\/(login|log-in|auth|signin|sign-in|verify|mfa(?:-[a-z-]+)?|email-verification)(\/|$)/i.test(location.pathname) ||
      document.querySelector('input[type=password],input[autocomplete~=one-time-code i]')) return null;
  const root = document.querySelector('main,[role=main],article') || document.body;
  if (!root) return null;
  const skip = 'input,textarea,select,script,style,noscript,form,[role=textbox],[contenteditable],[hidden],[aria-hidden=true],iframe';
  const lines = [location.hostname];
  const seen = new Set();
  let length = lines[0].length;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(), n = 0; node && n < 4000; node = walker.nextNode(), n++) {
    const parent = node.parentElement;
    if (!parent || parent.closest(skip) || !node.textContent.trim() || !parent.getClientRects().length ||
        getComputedStyle(parent).visibility !== 'visible') continue;
    if (parent.checkVisibility && !parent.checkVisibility({opacityProperty:true})) continue;
    const label = node.textContent.trim().replace(/\s+/g,' ')
      .replace(/\b\d{6,8}\b/g,'[…]')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,'[…]')
      .replace(/[A-Za-z0-9_-]{30,}/g,'[…]');
    if (seen.has(label)) continue;
    seen.add(label);
    const role = parent.closest('h1,h2,h3,a,button')?.tagName;
    let prefix = '';
    if (role === 'A') prefix = '↗ ';
    else if (role === 'BUTTON') prefix = '• ';
    else if (role) prefix = '# ';
    const line = (prefix + label).slice(0, Math.min(420, 3599-length));
    lines.push(line);
    length += line.length + 1;
    if (length >= 3599 || lines.length >= 70) break;
  }
  return lines.join('\n');
})()
