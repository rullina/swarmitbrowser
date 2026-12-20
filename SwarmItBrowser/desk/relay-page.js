// Executed in one WebView by the native host. No storage, clipboard or network access.
function relayPage({url,op,text,previous}) {
  const error = message=>({error:message});
  if (location.href!==url || location.origin!=='https://chatgpt.com' ||
      !/^\/(?:g\/[\w-]+\/)?c\/[\w.-]+\/?$/.test(location.pathname))
    return error('Откройте существующий диалог ChatGPT.');
  const visible = n=>n && !n.closest('[hidden],[aria-hidden=true]') && n.getClientRects().length &&
    (!n.checkVisibility || n.checkVisibility({opacityProperty:true,visibilityProperty:true}));
  const any = selector=>Array.from(document.querySelectorAll(selector)).some(visible);
  if (any('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],input[type=password],input[autocomplete~=one-time-code]'))
    return error('Разберите открытое окно или запрос входа и повторите действие.');
  const input = document.querySelector('#prompt-textarea');
  const busy = any('[data-testid=stop-button],[data-testid=stop-generating-button],button[aria-label*="Stop generating" i],button[aria-label*="Остановить ответ" i],button[data-composer-primary-action]:is([aria-label="Stop" i],[aria-label="Остановить"],[aria-label="Стоп"]),.result-streaming');
  if (busy) return ['watch','question'].includes(op)?{state:'generating'}:error('Дождитесь окончания ответа.');
  if (!visible(input) || !(input.isContentEditable || input instanceof HTMLTextAreaElement) ||
      input.disabled || input.readOnly || input.getAttribute('aria-disabled')==='true')
    return error('Поле ввода недоступно. Проверьте страницу.');
  const messages = Array.from(document.querySelectorAll('main [data-message-author-role]')).filter(visible);
  const questions = messages.filter(n=>n.dataset.messageAuthorRole==='user');
  const user = questions.at(-1);
  const key = user?.dataset.messageId || '';
  const clean = s=>(s||'').replace(/\s+/g,' ').trim();
  const value = ()=>input.isContentEditable ? input.innerText : input.value;
  const form=input.closest('form')||input.parentElement;
  if (['submit','draft','probe'].includes(op)) {
    const attachments=form.querySelectorAll('[data-testid="remove-file-button"],[data-testid="attachment"],input[type=file]');
    if (input.querySelector('img,video,[contenteditable=false]') ||
        [...attachments].some(n=>n.type==='file'?n.files?.length:visible(n)))
      return error('Уберите вложения перед отправкой.');
  }
  if (op==='draft' || op==='probe') {
    if (!text?.trim() || text.length>12000) return error('Проверьте длину сообщения.');
    if (value().trim())
      return error('Сохраните или очистите текущий черновик и вложения.');
    if (op==='probe') return key?{state:'ready'}:error('Не найден номер предыдущего вопроса.');
    input.focus();
    if (document.activeElement!==input || location.href!==url || value().trim())
      return error('Поле изменилось. Проверьте черновик.');
    if (input.isContentEditable) {
      document.execCommand('insertText',false,text);
    } else {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,text);
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    if (clean(value())!==clean(text)) return error('Проверьте вставленный текст в чате.');
    return {state:'draft',previous:key};
  }
  if (op==='submit') {
    if (!key || key!==previous || !text?.trim() || clean(value())!==clean(text))
      return error('Черновик изменился. Отправка остановлена.');
    // Sending is a separate, explicit user action. Never retry a click on a timeout.
    const button = (input.closest('form')||document).querySelector('[data-testid=send-button],#composer-submit-button');
    if (!visible(button) || button.disabled || button.getAttribute('aria-disabled')==='true' ||
        location.href!==url || any('dialog[open],[role=dialog],[aria-modal=true]'))
      return error('Текст вставлен. Проверьте его и отправьте вручную.');
    button.click();
    return {state:'sent',previous:key};
  }
  if (op==='watch'||op==='question') {
    if (!user || !key || key===previous) return {state:'waiting'};
    if (!previous || questions.at(-2)?.dataset.messageId!==previous)
      return error('Последовательность вопросов изменилась. Проверьте диалог.');
    if (op==='question') return {state:'question',message:key,text:user.innerText};
    if (clean(user.innerText)!==clean(text)) return error('Появился другой вопрос. Проверьте диалог.');
  } else if (op!=='read') return error('Неизвестное действие.');
  const last = messages.at(-1);
  if (last?.dataset.messageAuthorRole!=='assistant' || !last.dataset.messageId) {
    return op==='watch'?{state:'waiting'}:error('Завершённый ответ не найден.');
  }
  const body = last.querySelector('.markdown') || last;
  const code = body.querySelector('pre code');
  const answer = (op==='read' && code && /^\s*\{\s*"(protocol|schema)"/.test(code.innerText)
    ? code.innerText : body.innerText).trim();
  if (!answer) return {state:'waiting'};
  if (answer.length>12000) return error('Ответ длиннее 12 000 знаков. Попросите краткую сводку или ссылку на GitHub.');
  return {state:'answer',message:last.dataset.messageId,text:answer};
}
