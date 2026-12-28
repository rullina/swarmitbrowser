/* Shared by the local shell and the Chrome side panel. Never reads the clipboard. */
(() => {
  const identity = 'Your name is {имя}.';
  function compact(values) {
    const list=Array.isArray(values)?values.filter(v=>typeof v==='string'&&v.trim()).slice(0,4).map(s=>s.trim().slice(0,1500)):[];
    return list.length?list:[identity];
  }
  function fill(text,p) {
    const values={'имя':p.character||p.name||'','группа':Number.isInteger(p.group)?String(p.group+1):'',
      'роль':p.role||'исполнитель','узел':p.node||''};
    return text.replace(/\{(имя|группа|роль|узел)\}/g,(_,k)=>values[k]).trim();
  }
  function isWriting(e) {
    return (e.composedPath?.()||[e.target]).some(n=>n?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|IFRAME|WEBVIEW)$/.test(n?.tagName) || n?.getAttribute?.('role')==='textbox');
  }
  function editor(box,items,save,wording=(_en,original)=>original) {
    const inputs=[],fields=document.createElement('div'),plus=document.createElement('button'),done=document.createElement('button');
    function add(value=''){
      if(inputs.length>=4)return;
      const text=document.createElement('textarea');
      text.value=value;text.rows=2;text.maxLength=1500;text.placeholder=wording("Leave blank to remove this button", 'Пустая строка уберёт кнопку');
      inputs.push(text);
      const label=document.createElement('label');
      label.textContent=wording("Button ", 'Кнопка ')+inputs.length;
      label.append(text);fields.append(label);plus.hidden=inputs.length===4;
      return text;
    }
    compact(items).forEach(add);
    plus.textContent=wording("＋ Button", '＋ Кнопка');plus.onclick=()=>add()?.focus();
    done.className='primary';done.textContent=wording("Save", 'Сохранить');
    done.onclick=()=>save(compact(inputs.map(t=>t.value)));
    box.replaceChildren(fields,done,plus);
  }
  globalThis.SwarmPrompts={compact,fill,isWriting,editor,identity};
})();
