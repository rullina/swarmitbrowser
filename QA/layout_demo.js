// A desktop comparison using the same six seats, drafts and renderer as desk.js.
(() => {
  const team = window.SWARM_DEMO;
  team.splice(6);
  const titles = [
    ['Как лучше показать несколько чатов на одном экране?',
     `Я бы начал с трёх колонок. В каждой можно держать два диалога. За счёт коротких заголовков помещается больше переписки, а для переключения хватает цифр от 1 до 6.

Когда освобождается место

Сверните нижний чат в первой колонке. Верхняя панель займёт почти всю высоту окна. Заголовок свёрнутого чата останется на месте, поэтому вернуться в него можно одним щелчком.

Если целая колонка свободна

Сравните «Только высота» и «Высота и ширина» в верхней строке. При трёх открытых чатах расширится только первый. Два окна справа сохранят свои размеры. В режиме с четырьмя чатами свободная ширина останется между колонками, поскольку все четыре окна занимают по половине высоты.

На что посмотреть

Попробуйте прокрутить этот ответ, вписать несколько строк в черновик и сменить режим. Проверьте, удобно ли глазами находить следующую строку и возвращаться к полю ввода. Длинный текст в этом примере ограничен по ширине.

Разворот на весь экран

Для длинной таблицы или кода можно нажать значок в правом верхнем углу чата. Клавиша Esc возвращает прежнюю сетку. Текст черновика остаётся в панели до перезагрузки страницы.`],
    ['Как вернуться к предыдущему окну?', 'Нажмите цифру места на клавиатуре. Если сейчас набираете текст, сначала щёлкните по заголовку.'],
    ['Что проверить после переноса?', 'Откройте чат на втором столе. Сверьте последнюю строку ответа и черновик. Верните чат в первую группу и убедитесь, что страница сохранила содержимое.'],
    ['Сохранятся ли места при сворачивании?', 'Да. Номер места остаётся в заголовке, а сосед в той же колонке получает свободную высоту.'],
    ['Как сравнить две раскладки?', 'Выберите два или три чата. Переключайте режим вверху. Состав группы и пример текста останутся прежними.'],
    ['Когда полезно больше ширины?', 'Когда вы сравниваете таблицу, код или длинные пути к файлам. Для обычной переписки ширину текста часто ограничивает сам сайт.']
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
  document.title = 'SwarmIt · Сравнение размеров окон';
  const brand = $('.brand');
  toolbar.innerHTML = `
    <div class="switch" aria-label="Размер панелей">
      <button data-fit="six">Только высота</button>
      <button data-fit="balanced">Высота и ширина</button>
    </div>
    <span>Открыто чатов</span>
    <div class="switch" id="sizes"></div>
    <span class="spacer"></span>
    <output></output>
    <span id="principle" hidden></span>`;
  toolbar.prepend(brand);
  $('#privacy').textContent = 'Демо · вымышленные ответы и локальные черновики';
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
      ? 'Окно '+first.dataset.slot+' · '+first.offsetWidth+' × '+first.offsetHeight+' px'
      : 'Выберите чат';
  }
  new MutationObserver(measure).observe(stage, {childList:true});
  window.addEventListener('resize', measure);
  scenario(presets[2]);
})();
