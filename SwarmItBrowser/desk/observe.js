(() => {
  // Local read-only page signal. No conversation or account text in the return value.
  if (location.origin==='https://auth.openai.com' || location.pathname.startsWith('/auth/login')) return 'login';
  if(location.origin!=='https://chatgpt.com')return 'open';
  const visible=n=>!!(n && !n.closest('[hidden],[inert],[aria-hidden=true]') && n.getBoundingClientRect().width>5 && (!n.checkVisibility || n.checkVisibility({opacityProperty:true,visibilityProperty:true})));
  const controls=[...document.querySelectorAll('button[data-composer-primary-action]')].filter(visible);
  if(controls.some(b=>/^(stop|остановить|стоп)$/i.test(b.getAttribute('aria-label')||'')))return 'generating';
  if([...document.querySelectorAll('[data-testid="stop-button"],[data-testid="stop-generating-button"],button[aria-label*="Stop generating" i],button[aria-label*="Остановить ответ" i]')].some(visible))return 'generating';
  if([...document.querySelectorAll('[role=alert],[data-testid*="limit" i]')].some(n=>visible(n)&&/лимит исчерпан|достигли.{0,30}лимит|reached.{0,25}limit|rate limit/i.test(n.innerText.slice(0,240))))return 'limit';
  if(controls.some(b=>/^(send|отправить)$/i.test(b.getAttribute('aria-label')||'')))return 'idle';
  if(!visible(document.querySelector('#prompt-textarea')) && [...document.querySelectorAll('button,a')].some(n=>visible(n)&&/^(log in|sign in|войти)$/i.test(n.innerText.trim())))return 'login';
  return visible(document.querySelector('#prompt-textarea'))?'idle':'open';
})()
