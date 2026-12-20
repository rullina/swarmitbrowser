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
