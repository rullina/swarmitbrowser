"use strict";
// Parse only explicit usage labels. A bare percentage without direction is ambiguous.
function readAllowance(text) {
  if (typeof text!=='string') return {five:null,week:null};
  const norm=text.toLowerCase().replace(/\r\n?/g,'\n').replace(/[\u200b\u00ad]/g,'').replace(/[\u00a0\u202f]/g,' ').replace(/[–—‑‐]/g,'-');
  const heads=/(?:^|\n)\s*(?:(?:your|current|remaining)\s+)?(5\s*[- ]?\s*(?:hours?|hrs?|h\b|час(?:ов|а|овой|овое|ового)?|ч(?:\s|$))|(?:five[- ]hour)|weekly\b|week\b|недел(?:я|ю|ьный|ьное|ьная|ьного)|(?:лимит|ограничение|использование|остаток|доступно)[^\n%]{0,40}?(?:5\s*[- ]?\s*(?:час[а-я]*|ч(?![а-я]))|недел[а-я]*)|пятичасов[а-я]*)/g;
  const labels=Array.from(norm.matchAll(heads));
  const result={five:null,week:null};
  const seen=new Set();
  for (let i=0; i<labels.length; i++){
    const label=labels[i];
    const name=/week|недел/.test(label[1])?'week':'five';
    const part=norm.slice(label.index, labels[i+1]?.index).trim().slice(0,210)
      .split(/\n\s*(?:resets?|обнов|сброс|баланс|balance|code review|проверка кода|кредиты|credits)/)[0];
    if(/code review|review limit|проверк[аи] кода|ревью/.test(part))continue;
    const values=[...part.matchAll(/(?:^|[^\d.,-])(\d{1,3}(?:[.,]\d+)?)\s*%/g)];
    if(values.length!==1)continue;
    const n=Number(values[0][1].replace(',','.'));
    if(!Number.isFinite(n)||n>100)continue;
    const left=/\bleft\b|\bremaining\b|\bavailable\b|остал[а-я]*|остаток|ост[а-я]*ся|доступно/.test(part);
    const used=/\bused\b|\bconsumed\b|израсходовано|использован[оыа]?([^а-я]|$)|потрачено/.test(part);
    if (left===used)continue;
    const remaining=Math.round(used?100-n:n);
    if(!seen.has(name)) result[name]=remaining;
    else if(result[name]!==remaining)result[name]=null;
    seen.add(name);
  }
  return result;
}
if(typeof module!=='undefined') module.exports={readAllowance};

// Shared by the isolated MV3 world and the native host. Only numeric fields
// and a fixed state code leave the page. Never scan the conversation.
function webQuotaText(raw, now = Date.now()) {
  const text = raw.toLowerCase().replace(/[\u200b\u00ad]/g,'').replace(/[\u00a0\u202f]/g,' ')
    .replace(/[–—‑‐]/g,'-').replace(/％/g,'%').replace(/\r/g,'');
  if (/codex|code review|ревью|проверк[аи] кода|контекст|context window/.test(text)) return {};
  const windows = [...text.matchAll(/(?:^|[^\d\p{L}])(?:(\d{1,2})\s*[- ]?\s*(?:hours?|hrs?|h|час[а-я]*|ч|horas?|heures?|stunden?)|пятичасов[а-я]*|five[- ]hour|week(?:ly)?|недел[а-я]*|semanal|hebdomadaire|wöchentlich)(?![\p{L}\d])/gu)]
    .filter(m => !/(?:reset(?:s)?(?: in)?|сброс(?: через)?|обнов\p{L}* через)\s*$/u.test(text.slice(0,m.index+1)));
  const out = {}, seen = new Set();
  windows.forEach((m,i) => {
    const weekly = /week|недел|semanal|hebdomadaire|wöchentlich/.test(m[0]);
    const key = weekly ? 'week' : 'short';
    const seconds = weekly ? 604800 : Number(m[1] || 5)*3600;
    if (seconds < 3600 || seconds > 86400 && !weekly) return;
    const part = text.slice(m.index,windows[i+1]?.index).slice(0,220);
    const [value,reset] = part.split(/(?:resets?|сброс[а-я]*|обнов[а-я]*|восстанов[а-я]*|reinicia|réinitialisation|zurücksetzung)/,2);
    const numbers = [...value.matchAll(/(?:^|[^\d.,+-])(\d{1,3}(?:[.,]\d+)?)\s*%/g)];
    if (numbers.length !== 1) return;
    const n = Number(numbers[0][1].replace(',','.'));
    const left = /\b(left|remaining|available|restante[s]?|disponible[s]?|restant[e]?s?|verfügbar|übrig)\b|остал[а-я]*|оста[её]тся|остаток|доступн[а-я]*/.test(value);
    const used = /\b(used|consumed|usado|utilisé|verbraucht)\b|израсходовано|использовано|потрачено/.test(value);
    if (left === used || n > 100) return;
    const reading = {remaining:Math.round((used?100-n:n)*100)/100, durationSeconds:seconds};
    if (reset) {
      const iso = reset.match(/\d{4}-\d\d-\d\dt\d\d:\d\d(?::\d\d)?(?:z|[+-]\d\d:\d\d)/);
      const clock = reset.trim().match(/^(?:at|в)?\s*(\d{1,2}):([0-5]\d)\s*(am|pm)?\s*$/);
      const after = reset.trim().match(/^(?:через|in)\s+(\d{1,4})\s*(min(?:utes?)?|мин[а-я]*|h(?:ours?)?|ч[а-я]*)/);
      let when;
      if (iso) when=Date.parse(iso[0]);
      else if (after) when=now+Number(after[1])*(/^[hч]/.test(after[2])?3600000:60000);
      else if (clock && !weekly && +clock[1]<24 && (!clock[3]||(+clock[1]>0 && +clock[1]<=12))) {
        const date=new Date(now);
        date.setHours(clock[3]?+clock[1]%12+(clock[3]==='pm'?12:0):+clock[1], +clock[2],0,0);
        if (+date < now) date.setDate(date.getDate()+1);
        when=+date;
      }
      if (when>now && when<=now+seconds*1000) reading.resetAt=Math.floor(when/1000);
    }
    if (seen.has(key) && (out[key]?.remaining!==reading.remaining || out[key]?.durationSeconds!==seconds)) delete out[key];
    else out[key]=reading;
    seen.add(key);
  });
  return out;
}

const WEB_SIDEBAR = '#app-shell-sidebar,aside,nav,[role="navigation"],[data-testid*="sidebar" i],#stage-slideover-sidebar';

function readWebQuota() {
  if (location.origin!=='https://chatgpt.com' || /^\/(?:codex(?:\/|$)|settings\/usage)/.test(location.pathname))
    return {status:'unavailable'};
  const visible = node => {
    if (!node || node.closest('[hidden],[inert],[aria-hidden="true"]') ||
        node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true})) return false;
    const box=node.getBoundingClientRect();
    return box.width>0 && box.height>0 && getComputedStyle(node).visibility==='visible';
  };
  if (/^\/auth\/(?:login|logout)/.test(location.pathname) ||
      [...document.querySelectorAll('[data-testid="login-button"],a[href="/auth/login"]')].some(visible)) return {status:'login'};
  const selector = WEB_SIDEBAR;
  const exclude = 'main,article,[role="main"],[data-message-author-role],[contenteditable],a[href*="/c/"]';
  // The collapsed rail can hold a second, stale Usage trigger. Follow only
  // a visible button and its own labelled popup, including React portals.
  const triggers = document.querySelectorAll('button[aria-description],[role="button"][aria-description],button[aria-controls][aria-haspopup="menu"]');
  const usage = [], fallback = [];
  for (const button of triggers) {
    if (!visible(button) || !button.closest(selector) || button.closest(exclude)) continue;
    const desc=button.getAttribute('aria-description')||'';
    const label=button.getAttribute('aria-label')||'';
    if (/codex|code review|ревью/i.test(label) || desc.length>480) continue;
    let values=webQuotaText(desc);
    if (button.getAttribute('aria-expanded')==='true') {
      const menu=document.getElementById(button.getAttribute('aria-controls'));
      if (menu && visible(menu) && menu.getAttribute('role')==='menu' && button.id &&
          menu.getAttribute('aria-labelledby')===button.id && !menu.closest(exclude)) {
        const lines=[...menu.querySelectorAll('[role="menuitem"]')].filter(visible)
          .map(row=>row.innerText.trim()).filter(t=>t.length<=180 && /[%％]/.test(t));
        const open=webQuotaText(lines.join('\n'));
        if (open.short || open.week) values=open;
      }
    }
    if (values.short||values.week) {
      const target = /^(usage|использование)$/i.test(label.trim()) ? usage : fallback;
      target.push(values);
    }
  }
  const found = usage.length ? usage : fallback;
  if (found.length) {
    if (found.some(item=>JSON.stringify(item)!==JSON.stringify(found[0]))) return {status:'error'};
    return {status:'current',...found[0]};
  }
  const specific = '[data-testid*="usage" i],[data-testid*="limit" i],[aria-label*="limit" i],[aria-label*="лимит" i],footer';
  const matches = new Set(document.querySelectorAll(specific));
  for (const root of document.querySelectorAll(selector)) {
    // The lower part of an unlabelled sidebar may contain a small quota widget.
    for (const node of [...root.children].slice(-5)) matches.add(node);
  }
  const out={}, ambiguous=new Set();
  for (const node of matches) {
    if (node.closest(exclude) ||
        node.querySelector('article,[data-message-author-role],a[href*="/c/"]') || !visible(node)) continue;
    if (!node.closest(selector) && !node.matches(specific)) continue;
    let text = (node.innerText||'').trim();
    if (text.length>650) continue;
    if (!text.includes('%') && !text.includes('％')) text=node.getAttribute('aria-label')||text;
    if (text.length>650) continue;
    for (const [key,item] of Object.entries(webQuotaText(text))) {
      if (out[key] && (out[key].remaining!==item.remaining || out[key].durationSeconds!==item.durationSeconds))
        ambiguous.add(key);
      else out[key] = item;
    }
  }
  for (const key of ambiguous) delete out[key];
  return {status:out.short || out.week ? 'current' : 'missing',...out};
}
if(typeof module!=='undefined') module.exports.webQuotaText=webQuotaText;
