// A desktop comparison using the same six seats, drafts and renderer as desk.js.
(() => {
  const team = window.SWARM_DEMO;
  team.splice(6);
  const titles = [
    ['How can I fit several chats on one screen?',
     `I’d start with three columns and two chats in each. Short headers leave more room for the conversation. Use the number keys 1 through 6 to switch chats.

When a slot opens up

Collapse the bottom chat in the first column. The top panel will take up nearly the full height of the window. The collapsed header stays in place so you can return with one click.

When a whole column is free

Compare “Height only” with “Height and width” in the top bar. With three chats open, only the first gets wider. Both windows on the right keep their size. With four chats, the extra width stays between the columns because all four windows are half as tall as the workspace.

What to look for

Scroll through this reply, type a few lines in the draft and switch modes. See how easily you can find the next line with your eyes and return to the input field. This example limits the line width for long passages.

Full screen

For a long table or a block of code, click the icon in the upper right of the chat. Press Esc to return to the previous grid. Your draft stays in the panel until you reload the page.`],
    ['How do I get back to the previous window?', 'Press its slot number. If you are typing, click the header first.'],
    ['What should I check after a move?', 'Open the chat on the second desktop. Check the last line of the reply and the draft. Move it back to the first group and verify that the page kept its contents.'],
    ['Will I keep my slot if I collapse a chat?', 'Yes. Its number stays in the header. The other chat in that column gains the extra height.'],
    ['How do I compare layouts?', 'Choose two or three chats. Switch modes at the top. The group and sample text stay the same.'],
    ['When does extra width help?', 'When comparing tables, code or long file paths. For ordinary conversation the site itself often limits the line width.']
  ];
  team.forEach((p,i) => {
    [p.question,p.answer] = titles[i];
    p.hint = '';
  });
  const $ = selector => document.querySelector(selector);
  const stage = $('#stage');
  const toolbar = $('#compare');
  const css = document.createElement('style');
  css.textContent = `
    header,.tab [title^="В группу"] {display:none}
    .prototype {min-height:54px;gap:14px}
    .prototype .brand {font-size:17px;letter-spacing:-.6px}
    .prototype button {font-size:13px;min-height:31px}
    .prototype output {font-variant-numeric:tabular-nums;color:#f4f5f6;white-space:nowrap}
    .prototype #sizes button {min-width:33px}
    .thread p {white-space:pre-line}
  `;
  document.head.append(css);
  document.title = 'SwarmIt · Compare window sizes';
  const brand = $('.brand');
  toolbar.innerHTML = `
    <div class="switch" aria-label="Panel size">
      <button data-fit="six">Height only</button>
      <button data-fit="balanced">Height and width</button>
    </div>
    <span>Open chats</span>
    <div class="switch" id="sizes"></div>
    <span class="spacer"></span>
    <output></output>
    <span id="principle" hidden></span>`;
  toolbar.prepend(brand);
  $('#privacy').textContent = 'Demo · Fictional replies and local drafts';
  const presets = [[1], [1,3], [1,3,6], [1,3,4,6], [1,2,3,5,6], [1,2,3,4,5,6]];
  let style = 'six';
  function apply(next) {
    style = next;
    $('#arrange').click();
    $('[data-layout="'+style+'"]').click();
    toolbar.querySelectorAll('[data-fit]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.fit===style));
  }
  function scenario(slots) {
    team.forEach((p,i) => {
      p.group = 0;
      p.place = i+1;
      p.open = slots.includes(p.place);
    });
    $('[data-group="0"]').click();
    apply(style);
  }
  for (const slots of presets) {
    const b = document.createElement('button');
    b.textContent = slots.length;
    b.onclick = () => scenario(slots);
    $('#sizes').append(b);
  }
  toolbar.querySelectorAll('[data-fit]').forEach(b=>b.onclick=()=>apply(b.dataset.fit));
  function measure() {
    const panels = [...stage.querySelectorAll('article:not(.folded)')];
    const slots = panels.map(a=>Number(a.dataset.slot));
    const first = panels.sort((a,b)=>Number(a.dataset.slot)-Number(b.dataset.slot))[0];
    $('#sizes').querySelectorAll('button').forEach((b,i) => {
      const matches = presets[i].length === slots.length && slots.every(n=>presets[i].includes(n));
      b.setAttribute('aria-pressed', matches);
    });
    $('output').textContent = first
      ? 'Window '+first.dataset.slot+' · '+first.offsetWidth+' × '+first.offsetHeight+' px'
      : 'Select a chat';
  }
  new MutationObserver(measure).observe(stage, {childList:true});
  window.addEventListener('resize', measure);
  scenario(presets[2]);
})();
