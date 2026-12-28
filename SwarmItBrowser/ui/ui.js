"use strict";
const managerTextEnglish = globalThis.document?.documentElement?.lang === 'en';
const managerText = (english, original) => managerTextEnglish ? english : original;
const el = id => document.getElementById(id);
const paths = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  swap: 'M4 8h16l-4-4 M20 16H4l4 4',
  settings: 'M4 7h8m4 0h4M4 17h3m4 0h9M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c6 5 6 15 0 20-6-5-6-15 0-20',
  open: 'M13 3h8v8 M21 3 10 14 M11 5H4v15h15v-7',
  layers: 'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  archive: 'M3 4h18v5H3z M5 9v11h14V9 M10 13h4',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.3c-1 .8-2 1-2 2.7 M12 17h.01',
  plus: 'M12 5v14 M5 12h14',
  x: 'M5 5l14 14 M19 5 5 19',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0 M16 16l5 5',
  sort: 'M7 20V4L3 8 M7 4l4 4 M17 4v16l4-4 M17 20l-4-4',
  copy: 'M10 9h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z M4 15H3V5a2 2 0 0 1 2-2h9v2',
  edit: 'M4 16l-1 5 5-1L21 7l-4-4z M14 6l4 4',
  play: 'M7 4l12 8-12 8z',
  stop: 'M6 6h12v12H6z',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
  trash: 'M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14',
  restore: 'M3 10l5-5 M3 10l5 5 M3 10h11a6 6 0 0 1 0 12h-2',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7h.01',
  folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  download: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  sleep: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  chrome: 'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0 M12 8h8.5 M8.5 14l-4.2-7.3 M15.5 14l-4.2 7.3 M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20',
  github: 'M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21'
};

function icon(key, size = 17, fill = 'none') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  Object.entries({
    viewBox: '0 0 24 24', width: size, height: size, fill,
    stroke: fill === 'none' ? 'currentColor' : 'none',
    'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'aria-hidden': 'true'
  }).forEach(([a, b]) => svg.setAttribute(a, b));
  p.setAttribute('d', paths[key] || paths.layers);
  svg.append(p);
  return svg;
}
document.querySelectorAll('[data-i]').forEach(n => n.replaceWith(icon(n.dataset.i)));

const key = location.hash.slice(1) || sessionStorage.getItem('polka');
if (key) { sessionStorage.setItem('polka', key); history.replaceState(null, '', '/'); }

let state = { profiles: [], browsers: [], proxies: [], mascots: [], palette: [] };
let page = 'all', groupFilter = 'all', editing = null, operation = 'create';
let creatingTemplate = false;
let previous = '', timer, pending = false;
const working = new Set();
let bulkRunning = false;
let selected = null, editEntry = null, testing = null;
let subEditing = null;
let selectedIds = new Set(), lastVisibleRows = [], bulkSubMode = false;
const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const make = (tag, css = '', txt = '') => {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (txt !== undefined && txt !== null) node.textContent = txt;
  return node;
};
const reference = p => ({ id: p.id, revision: p.revision });

function mascotSvg(id, colorHex, size = 28) {
  const portrait = window.SwarmFaces?.svg(id, size);
  if (portrait) return portrait;
  if (window.PolkaMascots?.mascotSvg) return window.PolkaMascots.mascotSvg(id, colorHex, size);
  return '🐾';
}
function flagSvg(label) {
  return window.PolkaMascots?.proxyFlagSvg ? window.PolkaMascots.proxyFlagSvg(label, 18) : '🌐';
}
function flagFor(label) {
  return window.PolkaMascots?.proxyFlag ? window.PolkaMascots.proxyFlag(label) : '🌐';
}

function message(s) {
  clearTimeout(timer);
  el('toast').textContent = s;
  el('toast').hidden = false;
  timer = setTimeout(() => { el('toast').hidden = true; }, 4200);
}

// Only known host messages get translated. Never rewrite user text or stored records.
const managerMessageLabels = new Map([
  ["Не найден адрес прокси", "Could not resolve the proxy address."],
  ["Нет соединения", "No connection."],
  ["Время ожидания истекло", "Connection timed out."],
  ["Ошибка TLS", "TLS error."],
  ["Ошибка проверки сертификата", "Certificate check failed."],
  ["Ошибка подключения SOCKS", "SOCKS connection failed."],
  ["Сначала закройте все окна этого профиля и дождитесь остановки браузера.", "Close all windows for this profile and wait for the browser to exit."],
  ["Проверьте длину и символы в полях формы.", "Check the length and characters in the form fields."],
  ["Заполните обязательные поля.", "Complete all required fields."],
  ["Укажите до 10 тегов по 36 символов.", "Enter up to 10 tags of up to 36 characters each."],
  ["Разделяйте теги запятыми.", "Separate tags with commas."],
  ["Введите прокси в формате хост:порт, например proxy.example.com:8080.", "Use host:port, for example proxy.example.com:8080."],
  ["Укажите адрес отдельно от логина и пароля прокси.", "Enter the proxy address separately from its credentials."],
  ["Порт должен быть от 1 до 65535.", "Use a port from 1 to 65535."],
  ["Укажите адрес с https:// или http:// без данных для входа либо оставьте поле пустым.", "Use an https:// or http:// address without credentials, or leave it blank."],
  ["Не удалось безопасно прочитать файл закладок.", "Could not safely read the bookmarks file."],
  ["Неверный номер профиля.", "Invalid profile number."],
  ["Папка профиля недоступна.", "Profile folder unavailable."],
  ["Такого профиля нет. Обновите список.", "Profile missing. Refresh the list."],
  ["Профиль был изменён. Закройте форму и обновите список.", "Profile changed. Close the form and refresh the list."],
  ["Выберите шаблон заново.", "Select the template again."],
  ["Шаблон недоступен. Закройте его окна и выберите заново.", "Template unavailable. Close its windows and select it again."],
  ["Выбранный браузер не установлен.", "Selected browser is not installed."],
  ["Можно скопировать настройки и закладки. Войдите в сайты отдельно.", "You can copy settings and bookmarks. Sign in to sites separately."],
  ["Шаблон можно применить к новому профилю.", "Only new profiles can use a template."],
  ["Сначала верните профиль из архива.", "Restore the profile from the archive first."],
  ["Для смены браузера создайте копию профиля.", "Copy the profile to change browsers."],
  ["Шаблон GitHub изменился. Выберите его заново.", "GitHub template changed. Select it again."],
  ["Заполните логин и пароль вместе или оставьте оба поля пустыми.", "Enter both username and password or leave both blank."],
  ["Такое имя уже есть. Проверьте также архив.", "Name already in use. Check the archive too."],
  ["Связь с шаблоном изменилась. Проверьте настройки профиля.", "Template link changed. Check profile settings."],
  ["Шаблон GitHub изменился. Обновите список и выберите его заново.", "GitHub template changed. Refresh the list and select it again."],
  ["Этот браузер не найден. Установите его или сделайте копию для другого браузера.", "Browser missing. Install it or copy the profile for a different browser."],
  ["Папка профиля отсутствует. Проверьте локальные данные.", "Missing profile folder. Check local data."],
  ["Не удалось обновить настройки Chrome. Проверьте блокировку, Preferences и Local State.", "Could not update Chrome settings. Check file locks, Preferences and Local State."],
  ["Браузер сразу завершил работу. Закройте его фоновые процессы и проверьте установку.", "Browser exited immediately. Close its background processes and check the installation."],
  ["Выберите хотя бы один прокси для завоза.", "Select at least one proxy for the import."],
  ["Выберите один шаблон.", "Choose one template."],
  ["Шаблон передаёт только закладки.", "This template transfers bookmarks only."],
  ["Неверный текст списка.", "Invalid list text."],
  ["Укажите число чистых профилей от 1 до 50 или заполните список.", "Specify 1–50 blank profiles or supply a list."],
  ["За один раз можно добавить до 50 профилей.", "Add up to 50 profiles at a time."],
  ["Неверный шаблон профиля.", "Invalid profile template."],
  ["Шаблон профиля не найден.", "Profile template missing."],
  ["Сначала закройте профиль-шаблон и убедитесь, что он не в архиве.", "Close the template profile and make sure it is outside the archive."],
  ["Выберите хотя бы один профиль.", "Select at least one profile."],
  ["Неверные номера профилей.", "Invalid profile numbers."],
  ["Неверное время паузы.", "Invalid pause duration."],
  ["Неизвестная групповая команда.", "Unknown bulk command."],
  ["Профиль недоступен. Обновите доску.", "Profile unavailable. Refresh the board."],
  ["Введите пароль длиной до 512 символов.", "Enter a password of up to 512 characters."],
  ["Логин уже сохранён. Измените пароль в менеджере профилей.", "Username already saved. Change its password in the profile manager."],
  ["Профиль уже изменился. Повторите переименование.", "Profile changed. Retry the rename."],
  ["Неверная команда.", "Invalid command."],
  ["Профиль недоступен.", "Profile unavailable."],
  ["Откройте ChatGPT на доске или в окне профиля.", "Open ChatGPT on the board or in a profile window."],
  ["Введите целый остаток от 0 до 100%.", "Enter a whole percentage from 0 to 100."],
  ["Выберите режим.", "Choose a mode."],
  ["Профиль не выбран.", "No profile selected."],
  ["Сначала подготовьте расширение этого профиля.", "Prepare this profile’s extension first."],
  ["Выберите архивный профиль со стартовой страницей GitHub.", "Select an archived profile with GitHub as its home page."],
  ["Сначала перенесите профиль в архив.", "Archive the profile first."],
  ["Неизвестная команда.", "Unknown command."],
  ["Не удалось прочитать данные.", "Could not read data."],
  ["Не удалось выполнить действие. Проверьте браузер, доступ к папке и место на диске.", "Action failed. Check the browser, folder access and free disk space."],
  ["Действие недоступно для этой вкладки.", "This action is unavailable for this tab."],
  ["Нет доступа к данным профиля.", "Cannot access profile data."],
  ["Проверьте папку расширения.", "Check the extension folder."],
  ["Введите целые проценты от 0 до 100.", "Enter whole percentages from 0 to 100."],
  ["Приём данных недоступен. Закройте второе окно SwarmIt Browser или используйте ручной ввод.", "Receiver unavailable. Close the second SwarmIt Browser window or enter values manually."],
  ["Для работы с сейфом нужна Windows DPAPI.", "The vault requires Windows DPAPI."],
  ["Не удалось расшифровать секрет (возможно, создан под другим пользователем Windows).", "Cannot decrypt the secret. Another Windows user may have created it."],
  ["Поддерживается TOTP SHA1 с 6 цифрами и периодом 30 секунд.", "Supported TOTP settings are SHA1, six digits and a 30-second period."],
  ["Неверный формат 2FA-ключа (нужен Base32, например JBSWY3DPEHPK3PXP).", "Invalid 2FA key. Use Base32, for example JBSWY3DPEHPK3PXP."],
  ["Некорректная длина Base32.", "Invalid Base32 length."],
  ["Введите 2FA-ключ.", "Enter the 2FA key."],
  ["Запись не защищена DPAPI.", "Entry lacks DPAPI protection."],
  ["Сейф пуст.", "Vault empty."],
  ["Слишком большой сейф для этого формата.", "Vault too large for this format."],
  ["Профиль не найден.", "Profile missing."],
  ["Нужна корректная копия исходного профиля, тот же пользователь Windows и пустой сейф.", "Use a valid backup of the original profile, the same Windows account and an empty vault."],
  ["Запись не выбрана.", "No entry selected."],
  ["Запись не найдена.", "Entry missing."],
  ["2FA-ключ не задан для этой записи.", "No 2FA key for this entry."],
  ["Проверьте длину пароля.", "Check password length."],
  ["Проверьте длину 2FA-ключа.", "Check 2FA key length."],
  ["Неверная запись.", "Invalid entry."],
  ["Введите пароль.", "Enter the password."],
  ["Не найден curl", "curl missing."],
  ["Нет ответа за 12 секунд", "No response within 12 seconds."],
  ["Не удалось запустить curl", "Could not start curl."],
  ["Прокси требует входа. Проверьте через IP в браузере.", "Proxy requires sign-in. Check the IP in the browser."],
  ["Запрос не прошёл через прокси", "Request failed through proxy."],
  ["Сервис проверки не вернул IP", "The check service returned no IP."],
  ["Неожиданный ответ сервиса", "Unexpected response from the service."],
  ["Не удалось открыть сохранённую авторизацию прокси.", "Could not open saved proxy credentials."],
  ["Проверьте пароль прокси.", "Check the proxy password."],
  ["Введите новые данные либо удалите сохранённые.", "Enter new credentials or remove the saved ones."],
  ["Для нового адреса введите данные заново или удалите сохранённые.", "For a new address, reenter credentials or remove the saved ones."],
  ["Введите логин и пароль прокси. До 255 байт на поле.", "Enter both proxy username and password. Maximum 255 bytes per field."],
  ["Логин HTTP-прокси не может содержать двоеточие.", "HTTP proxy usernames cannot contain a colon."],
  ["Для хранения пароля прокси нужна защита Windows DPAPI.", "Storing a proxy password requires Windows DPAPI."],
  ["Выберите сохранённый прокси.", "Select a saved proxy."],
  ["Список прокси изменился. Откройте его заново.", "Proxy list changed. Reopen it."],
  ["Сначала закройте все профили с этим прокси.", "First close every profile using this proxy."],
  ["Для этого адреса авторизация уже сохранена. Изменить её можно во вкладке «Прокси».", "Credentials already saved for this address. Edit them under Proxies."],
  ["Дождитесь завершения предыдущей проверки.", "Wait for the previous check to finish."],
  ["Прокси используется. Сначала измените привязанные профили, включая архив.", "Proxy in use. Update linked profiles first, including archived profiles."],
  ["Такое имя или адрес уже есть в списке.", "Name or address already in the list."],
  ["Выберите сетку.", "Choose a grid."],
  ["Проверьте шаблон и экраны.", "Check the template and displays."],
  ["Выберите от 1 до 100 профилей.", "Choose 1–100 profiles."],
  ["Выберите монитор и рабочий стол.", "Select a monitor and desktop."],
  ["Проверьте ячейки сетки.", "Check the grid cells."],
  ["Проверьте повторяющиеся профили и номер стола.", "Check for duplicate profiles and verify the desktop number."],
  ["Уберите отсутствующие или архивные профили из сетки.", "Remove missing or archived profiles from the grid."],
  ["Сетка изменилась. Откройте её заново.", "Grid changed. Reopen it."],
  ["Для управления окнами запустите SwarmIt на Windows 10 или 11.", "Run SwarmIt on Windows 10 or 11 to manage windows."],
  ["Окно недоступно. Проверьте стол и запустите профиль из этой панели.", "Window unavailable. Check the desktop and start the profile from this panel."],
  ["Неизвестная команда сетки.", "Unknown grid command."],
  ["Выберите разные доступные мониторы или столы. Для второго стола откройте там окно через Win+Tab.", "Select different available monitors or desktops. For a second desktop, open a window there via Win+Tab."],
  ["Ячейки слишком малы. Уменьшите число окон или выберите второй экран.", "Cells too small. Use fewer windows or choose a second screen."],
  ["Приёмник недоступен. Закройте второй менеджер.", "Receiver unavailable. Close the second manager."],
  ["Приём отключён в менеджере.", "Reception disabled in the manager."],
  ["Повреждена папка расширения.", "Extension folder damaged."],
  ["Автозагрузка не поддерживает запятую в пути.", "Automatic loading cannot use paths containing commas."],
  ["Нет недавнего сигнала от расширения.", "No recent signal from the extension."],
  ["Проверьте разрешения расширения в браузере.", "Check extension permissions in the browser."],
  ["Текущий стол", "Current desktop"],
  ["Распакуйте папку Windows целиком.", "Extract the entire Windows folder."],
  ["После сборки отсутствует Windows\\SwarmDesk.exe.", "Windows\\SwarmDesk.exe is missing after the build."],
  ["Доска и группы WebView2 доступны на Windows x64.", "The WebView2 board and groups require Windows x64."],
  ["Проверьте папку групп.", "Check the groups folder."],
  ["Сначала создайте хотя бы один профиль.", "Create at least one profile first."],
  ["Распакуйте архив SwarmIt целиком. Не хватает Windows\\SwarmDesk.exe.", "Extract the entire SwarmIt archive. Windows\\SwarmDesk.exe is missing."],
  ["Не удалось собрать SwarmDesk. Закройте группы, проверьте .NET Framework 4.8 и права на запись. Для диагностики запустите Windows\\Build.cmd.", "Could not build SwarmDesk. Close both groups, check .NET Framework 4.8 and write access, then run Windows\\Build.cmd for diagnostics."],
// @full-only
  ["Данные актуальны", "Up to date"],
  ["Обновление", "Refreshing"],
  ["Последние известные данные", "Last known data"],
  ["Требуется авторизация", "Sign in required"],
  ["Источник недоступен", "Source unavailable"],
  ["Элемент не найден", "Element not found"],
  ["Расширение не подключено", "Extension disconnected"],
  ["Ошибка чтения", "Could not read data"],
  ["Смена аккаунта", "Account changed"],
  ["Введено вручную", "Entered manually"],
  ["Неделя", "Week"],
  ["5 ч", "5 h"],
// @end-full
]);
const managerMessage = text => managerTextEnglish ? managerMessageLabels.get(text) || text : text;

// @full-only
function quotaLabel(text) {
  if (!managerTextEnglish || !text) return text;
  return managerMessage(text).replace(/^(\d+) ч$/, '$1 h');
}

// @end-full
async function request(action, fields = {}) {
  let result;
  try {
    result = await fetch('/local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Polka': key || '' },
      body: JSON.stringify({ action, ...fields }),
      signal: AbortSignal.timeout(['bulk_import','open_groups','open_browser'].includes(action) ? 120000 :
        action==='bulk_action' ? Math.max(17500, (fields.ids?.length || 0)*5500 + 5000) : 17500)
    });
  } catch (_) {
    throw Error(managerText('SwarmIt Browser is disconnected. Restart the manager.', 'Нет связи со SwarmIt Browser. Запустите менеджер снова.'));
  }
  if (result.status === 403) throw Error(managerText('Panel session expired. Restart the manager.', 'Сеанс панели завершён. Запустите менеджер снова.'));
  const obj = await result.json();
  if (!result.ok) throw Error(managerMessage(obj.error) || managerText('Manager error.', 'Ошибка менеджера.'));
  return obj;
}

// Parse ISO and local subscription dates for the expiry label and urgency.
const RU_MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const RU_MONTH_MAP = {
  'янв': 0, 'фев': 1, 'мар': 2, 'апр': 3, 'май': 4, 'мая': 4, 'июн': 5,
  'июл': 6, 'авг': 7, 'сен': 8, 'окт': 9, 'ноя': 10, 'дек': 11
};

function parseSubDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return { label: '', status: 'none', ts: Infinity };
  let d = null;
  let iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (d.getDate()!==Number(iso[3]) || d.getMonth()!==Number(iso[2])-1) d=null;
  } else {
    const ru = s.toLowerCase().match(/^(\d{1,2})\s+([а-яё]{3,})/);
    if (ru) {
      const mKey = ru[2].slice(0, 3);
      if (mKey in RU_MONTH_MAP) {
        const now = new Date();
        d = new Date(now.getFullYear(), RU_MONTH_MAP[mKey], Number(ru[1]));
        if (d.getDate()!==Number(ru[1])) d=null;
      }
    }
  }
  if (!d || isNaN(d.getTime())) return { label: s, status: 'normal', ts: Infinity };
  const label = iso ? `${d.getDate()} ${RU_MONTHS[d.getMonth()]}` : s;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((d - today) / 86400000);
  const status = diffDays < 0 ? 'expired' : diffDays <= 3 ? 'soon' : 'normal';
  return { label, status, ts: d.getTime(), diffDays };
}

function relativeTime(ms) {
  if (!ms) return '';
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return managerText('just now', 'только что');
  const min = Math.floor(sec / 60);
  if (min < 60) return (managerTextEnglish ? `${min} min ago` : `${min} мин назад`);
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return (managerTextEnglish ? `${hrs} h ago` : `${hrs} ч назад`);
  const days = Math.floor(hrs / 24);
  if (days === 1) return managerText('yesterday', 'вчера');
  return (managerTextEnglish ? `${days} d ago` : `${days} дн назад`);
}

// Render welcome art with cute mascots
function paintWelcome() {
  const art = el('welcomeArt');
  if (!art || art.children.length) return;
  const samples = [
    ['01-serega-pirat', '#de529b', '#fcebf4'],
    ['02-lizok-ssk', '#ef7c33', '#fef0e6'],
    ['15-tony', '#8e59d9', '#f3ecfc'],
    ['16-jarvis', '#1fa376', '#e6f7f1'],
  ];
  for (const [m, col, bg] of samples) {
    const b = make('div', 'wa-box');
    b.style.background = bg;
    b.style.borderColor = col;
    b.innerHTML = mascotSvg(m, col, 44);
    art.append(b);
  }
}

const refresh = coalescedRefresh(() => request('list'), (obj, force) => {
  el('banner').hidden = el('loading').hidden = true;
  const json = JSON.stringify(obj) + Math.floor(Date.now() / 60000);
  if (force || json !== previous) {
    state = obj;
    render();
    previous = json;
  }
}, err => {
  el('banner').textContent = err.message;
  el('banner').hidden = false;
  el('loading').hidden = true;
});

function navigate(target) {
  selectedIds.clear();
  page = target;
  groupFilter = 'all';
  el('search').value = '';
  render();
}

function proxyFor(p) {
  return (state.proxies || []).find(q => q.address === p.proxy);
}

function formatCooldown(untilSec) {
  const left = (untilSec || 0) - Math.floor(Date.now() / 1000);
  if (left <= 0) return '';
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  return h > 0 ? (managerTextEnglish ? `${h}h ${m}m` : `${h}ч ${m}м`) : (managerTextEnglish ? `${Math.max(1, m)}m` : `${Math.max(1, m)}м`);
}

function activeQuota(p) {
  if (!p.limits) return p.usage?.source === 'manual' ? p.usage : {};
  if (!p.limits.reliable && p.limits.status !== 'manual') return {};
  return {five:p.limits.short?.remaining,week:p.limits.week?.remaining};
}

function scoreJuicer(p) {
  if (p.archived || p.running) return -1e9;
  const now = Math.floor(Date.now() / 1000);
  if ((p.cooldown_until || 0) > now) return -1e8;
  const sd = parseSubDate(p.sub_date);
  if (sd.status === 'expired') return -1e7;
  const five = activeQuota(p).five;
  const week = activeQuota(p).week;
  // Prefer known high 5h & week limits; unknown gets middle score (50)
  let s = (five == null ? 50 : five * 2.2) + (week == null ? 25 : week * 0.8);
  const entry = proxyFor(p);
  if (entry?.status === 'ok') s += 12;
  else if (entry?.status === 'error') s -= 30;
  // Slight bonus for least-recently used
  if (p.launched) s -= Math.min(20, (Date.now() - p.launched) < 3600000 ? 15 : 0);
  return s;
}

function pickBestJuicer() {
  const candidates = state.profiles.filter(p => !p.archived && !p.running &&
    !working.has(p.id) && parseSubDate(p.sub_date).status !== 'expired' &&
    activeQuota(p).five !== 0 && activeQuota(p).week !== 0 && (p.cooldown_until || 0) <= Math.floor(Date.now() / 1000));
  if (!candidates.length) return null;
  candidates.sort((a, b) => scoreJuicer(b) - scoreJuicer(a) || (a.number || 0) - (b.number || 0));
  return candidates[0];
}

function updateBulkBar() {
  const activeSet = new Set(lastVisibleRows.map(p => p.id));
  for (const id of [...selectedIds]) if (!activeSet.has(id)) selectedIds.delete(id);
  const n = selectedIds.size;
  el('bulkBar').hidden = n === 0 || page === 'proxies' || page === 'archive';
  el('bulkCount').textContent = (managerTextEnglish ? `Selected · ${n}` : `Выбрано: ${n}`);
  const allVisible = lastVisibleRows.length > 0 && lastVisibleRows.every(p => selectedIds.has(p.id));
  el('selAll').checked = allVisible;
  el('selAll').indeterminate = n > 0 && !allVisible;
}

function renderHud(active) {
  const now = Math.floor(Date.now() / 1000);
  el('swarmHud').hidden = page === 'proxies' || !active.length;
  if (!active.length) el('boardError').hidden = true;
  if (el('swarmHud').hidden) return;
  let ready = 0, sleep = 0, exp = 0, poolSum = 0, poolCnt = 0;
  for (const p of active) {
    // @full-only
    const isSleep = (p.cooldown_until || 0) > now;
    const f = activeQuota(p).five;
    if (isSleep || (f != null && f <= 10)) sleep++;
    else if (f != null && f > 20) ready++;
    // @end-full
    const sd = parseSubDate(p.sub_date);
    if (sd.status === 'soon' || sd.status === 'expired') exp++;
    // @full-only
    if (f != null) { poolSum += f; poolCnt++; }
    // @end-full
  }
  el('hudTotal').textContent = active.length;
  // @full-only
  el('hudReady').textContent = ready;
  el('hudSleep').textContent = sleep;
  // @end-full
  el('hudExp').textContent = exp;
  // @full-only
  el('hudPool').textContent = poolCnt ? `${Math.round(poolSum / poolCnt)}%` : '—';
  // @end-full
  const best = pickBestJuicer();
  el('nextJuicer').textContent = tone(managerText('Available profile', 'Свободный профиль'), 'GO AGAIN!');
  el('nextJuicer').title = best ? managerText('Select ', 'Выбрать ') + best.name : managerText('No available profiles', 'Нет свободных профилей');
}

async function launchJuicer() {
  const target = pickBestJuicer();
  if (!target) return message(tone(managerText('No available closed profiles.', 'Нет свободных закрытых профилей.'), managerText('The whole swarm is tapped out · L', 'Весь рой выжжен · L')));
  if (!confirm(managerText('Open ', 'Открыть ') + target.name + '?')) return;
  await action('launch',target);
}

function render() {
  const focusKey = document.activeElement?.dataset?.focusKey;
  renderList();
  if (focusKey) {
    for (const b of document.querySelectorAll('[data-focus-key]')) {
      if (b.dataset.focusKey===focusKey) { b.focus({preventScroll:true}); break; }
    }
  }
  if (el('layoutDialog').open) layoutEditor.refresh();
}

function firstProfileStep(templates) {
  if (!state.proxies.length) return {
    title: managerText('Add your first proxy', 'Добавьте первый прокси'), label: managerText('Add proxy', 'Добавить прокси'), short: managerText('Proxies', 'Прокси'),
    hint: managerText('Save a proxy, then create a template with a GitHub account.', 'Сохраните прокси, затем создайте шаблон с аккаунтом GitHub.'),
    open: () => editProxy(null, true)
  };
  if (!templates.length) return {
    title: managerText('Create a GitHub template', 'Создайте шаблон GitHub'), label: managerText('Create GitHub template', 'Создать шаблон GitHub'), short: managerText('Template', 'Шаблон'),
    hint: managerText('Proxy saved. You can add your GitHub username and password to the template.', 'Прокси уже сохранён. В шаблоне можно добавить логин и пароль GitHub.'),
    open: () => edit('template')
  };
  if (templates.length === 1 && !templates[0].running) return {
    title: managerText('Create a profile for the board', 'Создайте профиль для доски'), label: managerText('Create from template', 'Создать из шаблона'), short: managerText('From template', 'Из шаблона'),
    hint: (managerTextEnglish ? `The profile gets the proxy, bookmarks and access to the GitHub window “${templates[0].name}”.` : `Профиль получит прокси, закладки и доступ к окну GitHub «${templates[0].name}».`),
    open: () => edit('create', null, templates[0])
  };
  return {
    title: managerText('Select a GitHub template', 'Выберите шаблон GitHub'), label: managerText('Open templates', 'Открыть шаблоны'), short: managerText('Templates', 'Шаблоны'),
    hint: managerText('Close the template window and select “Create profile” in its row.', 'Закройте окно нужного шаблона и нажмите «Создать профиль» в его строке.'),
    open: () => navigate('templates')
  };
}

function renderList() {
  el('rofl').checked = !!state.rofl;
  el('chatgptSettings').hidden = !state.chatgpt_available;
  el('chatgptAddon').checked = !!state.chatgpt;
  el('compactChats').checked = state.compact !== false;
  el('bulkLabel').textContent = tone(managerText('Import', 'Импорт'),managerText('Big W import', 'Завоз W'));
  el('totpLabel').textContent = tone('2FA',managerText('Code, bro', 'Код, бро'));
  // @full-only
  el('poolLabel').textContent = tone(managerText('Five-hour average', 'Среднее за 5 ч'),managerText('Slop tank', 'Бак слопа'));
  // @end-full
  // @full-only
  el('addonColumn').textContent = managerText('GPT limits', 'Лимиты GPT');
  el('addonTitle').textContent = managerText('ChatGPT limits and extension', 'Лимиты ChatGPT и расширение');
  // @end-full
  paintWelcome();
  const active = state.profiles.filter(p => !p.archived);
  const running = active.filter(p => p.running);
  const templates = state.profiles.filter(p => p.github_template);
  const templateCount = templates.length;
  const archCount = state.profiles.length - active.length - templateCount;
  el('total').textContent = active.length;
  el('live').textContent = running.length;
  el('archived').textContent = archCount;
  el('templateCount').textContent = templateCount;
  el('pc').textContent = (state.proxies || []).length;
  el('path').textContent = state.location || '';
  el('tileNow').hidden=running.length<2;
  el('tileNow').textContent=managerText('Arrange windows · ', 'Расставить окна · ')+running.length;
  el('liveBadge').textContent = running.length;
  el('liveBadge').hidden = running.length === 0;
  renderHud(active);
  renderChatDock();

  // Sync rail & top tabs
  document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === page));

  const isBook = page === 'proxies';
  const isTemplates = page === 'templates';
  document.querySelectorAll('[data-tab],[data-page]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.tab || b.dataset.page)===page)));
  el('bulkBar').hidden = true;
  el('selAll').hidden = page === 'archive' || isTemplates;
  const searchLabel = isBook ? managerText('Search proxies', 'Поиск прокси') : isTemplates ? managerText('Search templates', 'Поиск шаблонов') : managerText('Search profiles', 'Поиск профилей');
  el('search').setAttribute('aria-label', searchLabel);
  el('book').hidden = !isBook;
  const welcome = !active.length && page === 'all';
  const step = welcome && firstProfileStep(templates);
  const setup = step && !archCount;
  el('add').replaceChildren(icon('plus', 16), make('span', '', isBook ? managerText('New proxy', 'Новый прокси') :
    isTemplates ? managerText('Create template', 'Создать шаблон') : setup ? step.short : tone(managerText('New', 'Новый'),managerText('One more', 'Ещё один'))));
  el('add').title = setup ? step.label : '';
  el('add').onclick = setup ? step.open : () => isBook ? editProxy() : edit(isTemplates ? 'template' : 'create');
  el('search').placeholder = searchLabel + '…';
  el('sort').parentElement.hidden = isBook || isTemplates;
  el('groupChips').hidden = isBook || isTemplates;
  el('list').classList.toggle('template-list', isTemplates);

  // Populate groups datalist & chips
  const groups = new Set();
  active.forEach(p => { if (p.collection) groups.add(p.collection); });
  el('groupList').replaceChildren(...[...groups].sort(collator.compare).map(g => new Option(g, g)));
  const chipRoot = el('groupChips');
  if (!isBook && !isTemplates) {
    const chips = [
      { id: 'all', label: managerText('All', 'Все') },
      { id: 'expiring', label: tone(managerText('Expires soon', 'Истекает скоро'),managerText('Almost toast', 'Скоро отвал')) },
      ...[...groups].sort(collator.compare).map(g => ({ id: 'g:' + g, label: g }))
    ];
    if (!chips.some(c => c.id === groupFilter)) groupFilter = 'all';
    chipRoot.replaceChildren(...chips.map(c => {
      const b = make('button', 'chip' + (groupFilter === c.id ? ' active' : ''), c.label);
      b.setAttribute('aria-pressed',String(groupFilter===c.id));
      b.dataset.focusKey='group-'+c.id;
      b.onclick = () => { groupFilter = c.id; render(); };
      return b;
    }));
  }

  if (el('limits').open && selected) renderUsage();
  if (isBook) {
    el('list').hidden = el('nothing').hidden = el('welcome').hidden = true;
    el('toolbar').hidden = false;
    return renderBook();
  }

  const term = el('search').value.trim().toLowerCase();
  const baseList = state.profiles.filter(p => {
    if (isTemplates) return p.github_template;
    if (p.github_template) return false;
    if (page === 'archive') return p.archived;
    if (p.archived) return false;
    if (page === 'live' && !p.running) return false;
    return true;
  });
  const rows = baseList.filter(p => {
    if (groupFilter === 'expiring') {
      const sd = parseSubDate(p.sub_date);
      if (sd.status !== 'soon' && sd.status !== 'expired') return false;
    } else if (groupFilter.startsWith('g:')) {
      if (p.collection !== groupFilter.slice(2)) return false;
    }
    if (!term) return true;
    return [p.name, p.character, p.badge, '#'+(p.badge||''), '#' + (p.number || ''), p.mascot_name, p.engine, p.proxy, p.collection, p.note, p.sub_date, proxyFor(p)?.label, ...(p.tags || [])]
      .join(' ').toLowerCase().includes(term);
  });

  const sortBy = isTemplates ? 'abc' : el('sort').value;
  if (sortBy === 'num') rows.sort((a, b) => (a.number || 0) - (b.number || 0));
  else if (sortBy === 'abc') rows.sort((a, b) => collator.compare(a.name, b.name));
  else if (sortBy === 'recent') rows.sort((a, b) => (b.launched || 0) - (a.launched || 0));
  else if (sortBy === 'sub') rows.sort((a, b) => parseSubDate(a.sub_date).ts - parseSubDate(b.sub_date).ts);

  el('rowCount').textContent = (managerTextEnglish ? `${rows.length} of ${baseList.length} rows` : `${rows.length} из ${baseList.length} строк`);
  lastVisibleRows = rows;

  el('welcome').hidden = !welcome;
  if (welcome) {
    const hasProxy = !!state.proxies.length;
    el('welcomeTitle').textContent = step.title;
    el('welcomeHint').textContent = step.hint;
    el('firstProxy').hidden = hasProxy;
    el('firstTemplate').hidden = el('first').hidden = !hasProxy;
    el('firstTemplateLabel').textContent = step.label;
    el('firstTemplate').onclick = el('firstProxy').onclick = step.open;
  }
  el('toolbar').hidden = welcome;
  el('list').hidden = !rows.length;
  el('nothing').hidden = rows.length > 0 || welcome;
  el('rows').replaceChildren(...rows.map(renderRow));
  updateBulkBar();

  if (!rows.length && !welcome) {
    const emptyTemplates = isTemplates && !term;
    el('reset').hidden = emptyTemplates;
    el('emptyCreateTemplate').hidden = !emptyTemplates;
    el('emptyTitle').textContent = term ? managerText('No results', 'Ничего не найдено') :
      isTemplates ? managerText('No templates', 'Нет шаблонов') :
      page === 'archive' ? managerText('Archive empty', 'В архиве пусто') :
      page === 'live' ? managerText('No open profiles', 'Нет открытых профилей') : managerText('No matching profiles', 'Нет подходящих профилей');
    el('emptyText').textContent = term ? managerText('Try a different search.', 'Измените поисковый запрос.') :
      isTemplates ? managerText('Create a template to set up a proxy and GitHub sign-in.', 'Создайте шаблон, чтобы настроить прокси и вход в GitHub.') :
      page === 'live' ? managerText('Select ▶ beside a profile.', 'Нажмите ▶ рядом с любым профилем.') :
      managerText('Clear the filter or create a profile.', 'Сбросьте фильтр или создайте новый профиль.');
  }
}

function renderRow(p) {
  const sleepTxt = formatCooldown(p.cooldown_until);
  const isSel = selectedIds.has(p.id);
  const line = make('div', 'drow' + (p.running ? ' running' : '') + (isSel ? ' selected' : '') + (sleepTxt ? ' sleeping' : ''));
  const entry = proxyFor(p);

  // 1) Checkbox + Browser icon + Dolphin-style Start/Stop circle button
  const launchCell = make('div', 'launch-cell');
  const cb = make('input', 'row-check');
  cb.hidden = !!p.archived;
  cb.type = 'checkbox';
  cb.checked = isSel;
  cb.setAttribute('aria-label', managerText('Select ', 'Выбрать ') + p.name);
  cb.onchange = () => {
    if (cb.checked) selectedIds.add(p.id);
    else selectedIds.delete(p.id);
    line.classList.toggle('selected', cb.checked);
    updateBulkBar();
  };
  launchCell.append(cb);
  const bi = make('span', 'b-icon');
  bi.title = p.engine;
  bi.append(icon('chrome', 17));
  launchCell.append(bi);

  if (p.archived && !p.github_template) {
    const rb = make('button', 'play-btn');
    rb.title = managerText('Restore', 'Восстановить');
    rb.append(icon('restore', 14));
    rb.onclick = () => action('restore', p);
    launchCell.append(rb);
  } else if (p.running) {
    const sb = make('button', 'play-btn stop');
    sb.title = tone(managerText('Stop browser', 'Остановить браузер'),managerText('SKIP', 'СКИП'));
    sb.setAttribute('aria-label', managerText('Stop ', 'Остановить ') + p.name);
    sb.append(icon('stop', 11, 'currentColor'));
    sb.onclick = () => action('stop', p);
    launchCell.append(sb);
  } else {
    const pb = make('button', 'play-btn');
    pb.title = p.github_template ? managerText('Open GitHub in template ', 'Открыть GitHub в шаблоне ') + p.name : tone(managerText('Start ', 'Запустить '), 'SWARM IT, DUD · ') + p.name;
    pb.setAttribute('aria-label', p.github_template ? pb.title : managerText('Start ', 'Запустить ') + p.name);
    pb.append(p.github_template ? icon('github', 15) : icon('play', 12, 'currentColor'));
    pb.onclick = () => action(p.github_template ? 'github' : 'launch', p);
    launchCell.append(pb);
  }

  // 2) Identity (clickable mascot avatar + initial + name + last launch)
  const idCell = make('div', 'id-cell');
  const mBtn = make('button', 'mascot-btn');
  mBtn.style.background = p.color_bg || '#f3f4f6';
  mBtn.style.borderColor = p.color || '#1fa376';
  mBtn.innerHTML = mascotSvg(p.mascot, p.color, 32);
  mBtn.title = [p.character,p.mascot_name,managerText('Profile settings', 'Настройки профиля')].filter(Boolean).join(' · ');
  mBtn.setAttribute('aria-label',mBtn.title);
  mBtn.disabled = (!!p.archived && !p.github_template) || !!p.running;
  mBtn.onclick = () => edit('update',p);

  const idText = make('div', 'id-text');
  const idTitle = make('div', 'id-title');
  const numPill = make('span', 'num-pill', p.character?.[0] || p.name[0]);
  numPill.title = p.character || p.name;
  numPill.style.background = p.color_bg || '#f4f6f7';
  numPill.style.color = p.color_fg || '#141414';
  idTitle.append(numPill, make('span', 'prof-name', p.name));
  if (p.running) idTitle.append(make('i', 'live-dot'));
  if (sleepTxt) idTitle.append(make('span', 'sleep-pill', `💤 ${sleepTxt}`));
  idText.append(idTitle);

  const subRow = make('div', 'id-sub-row');
  const subBits = [p.character !== p.name ? p.character : p.mascot_name!==p.name ? p.mascot_name : ''];
  if (p.launched) subBits.push(relativeTime(p.launched));
  if (!p.chat_status?.state || p.chat_status.state==='idle')
    subRow.append(make('span', 'id-sub', subBits.filter(Boolean).join(' · ')));
  if (p.chat_status?.state && p.chat_status.state !== 'idle') {
    const cm = chatMeta(p.chat_status.state);
    if (cm) subRow.append(make('span', 'chat-pill ' + p.chat_status.state, `${cm.icon} ${chatLabel(p)}`));
  }
  idText.append(subRow);
  if (p.tags?.length) {
    const tags = make('div', 'profile-tags');
    tags.setAttribute('aria-label', managerText('Profile tags', 'Теги профиля'));
    tags.append(...p.tags.map(tag => make('span', 'profile-tag', tag)));
    idText.append(tags);
  }
  idCell.append(mBtn, idText);

  // 3) Click the expiry label to edit the subscription.
  const subCell = make('div');
  const sd = parseSubDate(p.sub_date);
  const subPill = make('button', 'sub-pill ' + (sd.status === 'none' ? 'empty' : sd.status), sd.label || '—');
  subPill.title = sd.label ? (managerTextEnglish ? `Subscription ends ${p.sub_date} · Click to edit` : `Подписка до: ${p.sub_date} · Нажмите, чтобы изменить`) : managerText('Set subscription end date', 'Задать дату окончания подписки');
  subPill.setAttribute('aria-label',managerText('Subscription · ', 'Подписка · ')+p.name+' · '+(sd.label || managerText('Set date', 'Задать дату')));
  subPill.onclick = () => openSubDialog(p);
  subCell.append(subPill);

  // 4) Note
  const noteCell = make('div', 'note-cell' + (p.note ? '' : ' empty'), p.note || '—');
  noteCell.title = p.note || '';

  // 5) Proxy (flag + label + green check)
  const proxyCell = make('div', 'proxy-cell');
  const [kind, addr] = p.proxy.split('://');
  const pLabel = entry?.label || kind.toUpperCase();
  const proxyTop = make('div', 'proxy-top');
  const flagEl = make('span', 'proxy-flag');
  flagEl.innerHTML = flagSvg(pLabel);
  proxyTop.append(flagEl);
  proxyTop.append(make('span', 'proxy-name', pLabel));
  if (entry && !p.archived) {
    const chk = make('button', 'proxy-badge ' + (entry.status || ''),
      testing === entry.id ? '…' : entry.status === 'ok' ? '✓' : entry.status === 'auth' ? '!' : entry.status ? '✗' : '○');
    chk.title = detail(entry) + managerText(' · Click to check', ' · Нажмите для проверки');
    chk.onclick = () => testProxy(entry);
    proxyTop.append(chk);
  }
  proxyCell.append(proxyTop, make('span', 'proxy-addr', entry?.ip && entry?.status === 'ok' ? entry.ip : addr));
  proxyCell.title = p.proxy;

  // 6) ChatGPT Usage Limits bars
  const usageCell = allowance(p);

  // 7) Actions
  const tools = make('div', 'tools');
  function act(label, sym, fn, opts = {}) {
    const b = make('button', 'act' + (opts.danger ? ' danger' : ''));
    b.title = label;
    b.setAttribute('aria-label', label + ' · ' + p.name);
    if (opts.text) b.textContent = opts.text;
    else b.append(icon(sym, 15));
    if (opts.badge) b.append(make('em', 'act-badge', opts.badge));
    b.onclick = fn;
    tools.append(b);
    return b;
  }

  if (p.github_template) {
    act(managerText('Usernames, passwords and 2FA', 'Логины, пароли и 2FA'), 'key', () => openCreds(p), { badge: p.creds_count || '' });
    if (!p.running) {
      act(managerText('Create profile from template', 'Создать профиль из шаблона'), 'plus', () => edit('create', null, p), { text: managerText('Create profile', 'Создать профиль') })
        .classList.add('template-use');
      act(managerText('Create multiple profiles from template', 'Создать несколько профилей из шаблона'), 'copy', () => openBulkImport(p));
      act(managerText('Template settings', 'Настройки шаблона'), 'edit', () => edit('update', p));
      act(managerText('Move to profiles', 'Перенести в профили'), 'restore', () => action('restore', p));
      act(managerText('Permanently delete template', 'Удалить шаблон навсегда'), 'trash', () => deleteProfile(p), { danger: true });
    }
  } else if (p.archived) {
    act(managerText('Usernames, passwords and 2FA', 'Логины, пароли и 2FA'), 'key', () => openCreds(p), { badge: p.creds_count || '' });
    act(managerText('Create a copy from the archive', 'Создать копию из архива'), 'copy', () => edit('copy', p));
    act(managerText('Restore', 'Восстановить'), 'restore', () => action('restore', p));
    if (p.home === githubHome) {
      act(managerText('Move to GitHub templates', 'Перенести в шаблоны GitHub'), 'layers', () => action('mark_github_template', p));
    }
    act(managerText('Delete permanently', 'Удалить навсегда'), 'trash', () => deleteProfile(p), { danger: true });
  } else {
    act(managerText('Usernames, passwords and 2FA', 'Логины, пароли и 2FA'), 'key', () => openCreds(p), { badge: p.creds_count ? String(p.creds_count) : '' });
    const workspace = state.profiles.find(t => t.github_template && t.id === p.github_workspace);
    act(workspace ? managerText('GitHub · Template window ', 'GitHub · окно шаблона ') + workspace.name : managerText('Open GitHub', 'Открыть GitHub'), 'github',
      () => action(p.github_workspace ? 'github_workspace' : 'github', p, workspace));
    // @full-only
    act(managerText('ChatGPT limits and diagnostics', 'Лимиты ChatGPT и диагностика'), null, () => openUsage(p), { text: 'GPT' });
    // @end-full
    act(sleepTxt ? tone(managerText('Wake profile', 'Разбудить профиль'),managerText('WAKE UP!', 'ВСТАВАЙ!')) : tone(managerText('Sleep for 5 h', 'Усыпить на 5 ч'),managerText('AFK for 5 h', 'АФК на 5 ч')), 'sleep', () => toggleSleep(p, !sleepTxt));
    if (!p.running) {
      act(managerText('Check IP in browser', 'Проверить IP в браузере'), null, () => action('check', p), { text: 'IP' });
      act(tone(managerText('Copy profile', 'Копировать профиль'),managerText('Clone the goblin', 'Клонировать гоблина')), 'copy', () => edit('copy', p));
      act(managerText('Profile settings', 'Настройки профиля'), 'edit', () => edit('update', p));
      act(managerText('Archive', 'В архив'), 'archive', () => action('archive', p), { danger: true });
    }
  }

  line.append(launchCell, idCell, subCell, noteCell, proxyCell, usageCell, tools);
  line.querySelectorAll('button,input').forEach((b,i) => {
    b.dataset.focusKey = p.id+'-'+i;
    if (b.title && !b.getAttribute('aria-label')) b.setAttribute('aria-label',b.title);
  });
  return line;
}

function deleteProfile(p) {
  if (confirm((managerTextEnglish ? `Permanently delete “${p.name}” and all its profile data?` : `Удалить «${p.name}» и все данные профиля навсегда?`))) action('delete', p);
}

async function toggleSleep(p, putToSleep) {
  try {
    await request('cooldown', { ...reference(p), hours: putToSleep ? 5 : 0 });
    message(putToSleep ? (managerTextEnglish ? `💤 ${p.name} is asleep for 5 h and out of the queue` : `💤 ${p.name} спит 5ч (вышел из очереди)`) : (managerTextEnglish ? `☀ ${p.name} is back!` : `☀ ${p.name} снова в строю!`));
    await refresh(true);
  } catch (e) { message(e.message); }
}

async function action(type, p, workspace) {
  if (working.has(p.id)) return;
  working.add(p.id);
  try {
    const payload = reference(p);
    if (type === 'github_workspace') {
      if (!workspace) throw Error(managerText('Check the GitHub template in profile settings.', 'Проверьте шаблон GitHub в настройках профиля.'));
      Object.assign(payload, {workspace:workspace.id, workspace_revision:workspace.revision});
    }
    const result = await request(type, payload);
    if (type === 'stop' && !result.stopped) throw Error(managerText('Close the profile window manually and check for Chrome prompts.', 'Закройте окно профиля вручную и проверьте запросы Chrome.'));
    if (type === 'mark_github_template') navigate('templates');
    const msgs = {
      github: managerText('Opening GitHub in profile ', 'Открываем GitHub в профиле ') + p.name,
      github_workspace: managerText('Opening GitHub in window ', 'Открываем GitHub в окне ') + workspace?.name,
      // @full-only
      dashboard: managerText('Opening Codex limits', 'Открываем лимиты Codex'),
      // @end-full
      launch: (managerTextEnglish ? `Started ${p.name}` : `Запущен ${p.name}`),
      stop: (managerTextEnglish ? `Stopped profile ${p.name}` : `Профиль ${p.name} остановлен`),
      check: managerText('Opening api64.ipify.org', 'Открываем api64.ipify.org'),
      archive: managerText('Profile archived', 'Профиль перенесён в архив'),
      mark_github_template: managerText('Profile moved to GitHub templates', 'Профиль перенесён в шаблоны GitHub'),
      restore: managerText('Profile restored', 'Профиль восстановлен'),
      delete: managerText('Profile deleted', 'Профиль удалён')
    };
    message(result.leftovers?.length ? managerText('Record deleted. Folders remaining — ', 'Запись удалена. Остались папки — ')+result.leftovers.join(', ') : msgs[type] || managerText('Done', 'Готово'));
  } catch (err) {
    message(err.message);
  } finally {
    working.delete(p.id);
    await refresh(true);
  }
}

// Inline Subscription Tag Dialog
function openSubDialog(p) {
  bulkSubMode = false;
  subEditing = p;
  el('subProfileName').textContent = `${p.name}`;
  el('subPickText').value = p.sub_date || '';
  el('subPickDate').value = /^\d{4}-\d{2}-\d{2}$/.test(p.sub_date || '') ? p.sub_date : '';
  el('subDialog').showModal();
  el('subPickText').focus();
}
el('subPickDate').onchange = () => {
  if (el('subPickDate').value) el('subPickText').value = el('subPickDate').value;
};
document.querySelectorAll('[data-days]').forEach(b => {
  b.onclick = () => {
    const d = new Date();
    d.setDate(d.getDate() + Number(b.dataset.days));
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    el('subPickDate').value = iso;
    el('subPickText').value = iso;
  };
});
el('subClear').onclick = () => { el('subPickDate').value = ''; el('subPickText').value = ''; };
el('subForm').onsubmit = async e => {
  e.preventDefault();
  try {
    if (bulkSubMode) {
      const r = await request('bulk_action', { op: 'set_sub', ids: [...selectedIds], sub_date: el('subPickText').value.trim() });
      el('subDialog').close();
      message((managerTextEnglish ? `Updated subscriptions for ${r.changed} profiles` : `Подписка обновлена у ${r.changed} профилей`));
    } else {
      if (!subEditing) return;
      await request('sub_update', { ...reference(subEditing), sub_date: el('subPickText').value.trim() });
      el('subDialog').close();
      message(managerText('Subscription date updated', 'Дата подписки обновлена'));
    }
    await refresh(true);
  } catch (err) {
    message(err.message);
  }
};

// Profile Editor (Create / Copy / Update)
function characterColor(callsign) {
  return state.character_colors?.[({Тайлер: 'Ф', Тони: 'Э'})[callsign] || callsign?.[0]];
}
function defaultBrowser() {
  return ['Chromium', 'Chrome for Testing'].find(engine => state.browsers.includes(engine)) || state.browsers[0];
}
function paintPicker() {
  const mId = el('mascot').value || 'axolotl';
  const callsign = operation === 'update' ? editing?.character : state.next_character?.name;
  const fixed = characterColor(callsign);
  const color = el('color');
  const badge = el('characterColor');
  color.hidden = color.disabled = !!fixed;
  badge.hidden = !fixed;
  badge.style.background = fixed?.bg || '';
  badge.style.color = fixed?.fg || '';
  const cHex = fixed?.hex || color.value || '#1fa376';
  const pal = fixed || (state.palette || []).find(c => c.hex === cHex);
  el('pickPreview').style.background = pal?.bg || '#f3f4f6';
  el('pickPreview').style.borderColor = cHex;
  el('pickPreview').innerHTML = mascotSvg(mId, cHex, 52);
}
function pickRandomInEditor() {
  const mascots = state.mascots || [];
  const palette = state.palette || [];
  if (mascots.length) el('mascot').value = mascots[Math.floor(Math.random() * mascots.length)].id;
  if (palette.length) el('color').value = palette[Math.floor(Math.random() * palette.length)].hex;
  paintPicker();
}
let profileProxyAddress = '';
function authHint() {
  const endpoint = el('endpoint').value.trim();
  const address = (el('scheme').value + '://' + endpoint).toLowerCase().replace(/\/$/, '');
  const saved = state.proxies.find(q => q.address === address)?.has_auth;
  if (profileProxyAddress !== address || saved) {
    el('profileProxyLogin').value = el('profileProxyPassword').value = '';
    el('profileProxyAuth').open = false;
    profileProxyAddress = address;
  }
  el('profileProxyAuth').hidden = !endpoint || !!saved;
  el('auth').textContent = saved ? managerText('Credentials saved for this proxy.', 'Авторизация сохранена для этого прокси.') :
    endpoint ? managerText('All profiles using this proxy will share these credentials.', 'Эта авторизация будет использоваться всеми профилями с данным прокси.') : managerText('Enter a host and port.', 'Укажите хост и порт.');
}
function parseAddress() {
  const raw = el('endpoint').value.trim();
  const m = raw.match(/^(https?|socks5):\/\/(.+)$/i);
  if (m) { el('scheme').value = m[1].toLowerCase(); el('endpoint').value = m[2]; }
  authHint();
}

function edit(mode, p = null, sourceTemplate = null) {
  if (mode === 'template' && !state.proxies.length) return editProxy(null, true);
  if (pending) return;
  creatingTemplate = mode === 'template';
  if (creatingTemplate) mode = 'create';
  operation = mode;
  editing = p;
  const dup = mode === 'copy';
  const templateEditor = creatingTemplate || (mode === 'update' && p.github_template);
  el('form').reset();
  el('error').hidden = true;
  el('formTitle').textContent = { create: managerText('New profile', 'Новый профиль'), copy: managerText('Profile copy', 'Копия профиля'), update: managerText('Profile settings', 'Настройки профиля') }[mode];
  if (templateEditor) el('formTitle').textContent = creatingTemplate ? managerText('New GitHub template', 'Новый шаблон GitHub') : managerText('GitHub template settings', 'Настройки шаблона GitHub');
  el('save').textContent = { create: managerText('Create', 'Создать'), copy: managerText('Create copy', 'Создать копию'), update: managerText('Save', 'Сохранить') }[mode];
  el('copyInfo').hidden = !dup;
  el('initCredBox').hidden = mode !== 'create';
  el('profileTemplateOption').hidden = mode !== 'create' || creatingTemplate;
  el('workspaceField').hidden = mode !== 'update' || !!templateEditor;
  el('githubWorkspace').replaceChildren(new Option(managerText('In the profile itself', 'В самом профиле'), ''),
    ...state.profiles.filter(t => t.github_template).map(t => new Option(t.name+' · '+t.proxy,t.id)));
  el('githubWorkspace').value = p?.github_workspace || '';
  el('identityPicker').hidden = el('profileSubFields').hidden = el('homeField').hidden = !!templateEditor;
  el('home').readOnly = !!templateEditor;
  el('initSite').value = creatingTemplate ? 'github.com' : '';
  setTemplateButton('profile', null);
  if (dup) {
    el('bookmarks').checked = false;
  }

  el('faceGallery').hidden=true;
  el('pickPreview').setAttribute('aria-expanded','false');
  // Mascot & Color dropdowns
  el('mascot').replaceChildren(...(state.mascots || []).map(m => new Option(`${m.emoji} ${m.name}`, m.id)));
  el('color').replaceChildren(...(state.palette || []).map(c => new Option(c.id.toUpperCase() + ' · ' + c.hex, c.hex)));
  const next=state.next_character;
  if (mode === 'update' && p) {
    el('mascot').value = p.mascot;
    const colors = el('color');
    if (p.color && !(state.palette || []).some(c => c.hex === p.color)) colors.add(new Option(p.color, p.color));
    colors.value = p.color;
    paintPicker();
  } else {
    if (next) {
      el('mascot').value=next.mascot;
      el('color').value=state.palette[(next.number-1)%state.palette.length].hex;
      paintPicker();
    } else pickRandomInEditor();
  }

  el('name').value = mode === 'update' ? p.name : '';
  el('name').required = mode === 'update';
  el('name').placeholder = next?.label || managerText('Character name', 'Имя персонажа');
  el('engine').replaceChildren(...state.browsers.map(e => new Option(e, e)));
  el('engine').value = mode === 'update' && state.browsers.includes(p.engine) ? p.engine : defaultBrowser();
  el('engine').disabled = mode === 'update' && !!p.launched;
  el('home').value = templateEditor ? githubHome : p?.home ?? defaultHome;
  el('collection').value = p?.collection || '';
  el('note').value = p?.note || '';
  el('profileTags').value = (p?.tags || []).join(', ');
  el('subDate').value = p?.sub_date || '';
  el('subCalendar').value = /^\d{4}-\d{2}-\d{2}$/.test(p?.sub_date || '') ? p.sub_date : '';

  const initialProxy = p?.proxy || (creatingTemplate ? state.proxies[0]?.address : '') || '';
  const [kind, address] = (initialProxy || 'http://').split('://');
  el('scheme').value = kind;
  el('endpoint').value = address;
  el('preset').replaceChildren(
    new Option(managerText('Enter address manually', 'Ввести адрес вручную'), ''),
    ...(state.proxies || []).map(q => new Option(`${flagFor(q.label)} ${q.label} · ${q.address}`, q.address))
  );
  el('preset').value = initialProxy;
  if (sourceTemplate) applyProfileTemplate(sourceTemplate);
  authHint();
  el('editor').showModal();
  el('name').focus();
  el('name').select();
}

function choosePortrait(id) {
  el('mascot').value=id;
  el('faceGallery').hidden=true;
  el('pickPreview').setAttribute('aria-expanded','false');
  paintPicker();
}
el('pickPreview').onclick=()=>{
  const gallery=el('faceGallery');
  gallery.hidden=!gallery.hidden;
  el('pickPreview').setAttribute('aria-expanded',String(!gallery.hidden));
  if (gallery.hidden) return;
  gallery.replaceChildren(...state.mascots.filter(m=>m.nickname).map(m=>{
    const b=make('button');
    b.type='button';
    b.title=m.name;
    b.setAttribute('aria-label',m.name);
    b.setAttribute('aria-pressed',String(m.id===el('mascot').value));
    const color=characterColor(m.nickname);
    b.style.background=color?.bg || '';
    b.innerHTML=mascotSvg(m.id,color?.hex || '',32);
    b.onclick=()=>{choosePortrait(m.id);el('pickPreview').focus();};
    return b;
  }));
};
el('mascot').onchange=()=>choosePortrait(el('mascot').value);
el('color').onchange = paintPicker;
el('randBtn').onclick = pickRandomInEditor;
el('subCalendar').onchange = () => {
  if (el('subCalendar').value) el('subDate').value = el('subCalendar').value;
};

function readTags(id) {
  return el(id).value.split(',').map(tag => tag.trim()).filter(Boolean);
}

el('form').onsubmit = async e => {
  e.preventDefault();
  if (pending) return;
  parseAddress();
  const data = editing ? reference(editing) : {};
  for (const id of ['engine', 'collection', 'home', 'note', 'mascot', 'color']) {
    if (id !== 'color' || !el(id).disabled) data[id] = el(id).value.trim();
  }
  if (operation === 'update' || el('name').value.trim()) data.name = el('name').value.trim();
  if (operation === 'update' && !editing.github_template) data.github_workspace = el('githubWorkspace').value;
  data.sub_date = el('subDate').value.trim();
  data.tags = readTags('profileTags');
  data.proxy = el('scheme').value + '://' + el('endpoint').value.trim();
  if (!el('profileProxyAuth').hidden) {
    data.proxy_login = el('profileProxyLogin').value.trim();
    data.proxy_password = el('profileProxyPassword').value;
  }
  if (operation === 'copy') {
    data.bookmarks = el('bookmarks').checked;
  }
  if (operation === 'create') {
    data.github_template = creatingTemplate;
    data.account_template_id = el('profileAccountTemplateId').value;
    data.init_site = el('initSite').value.trim() || (data.github_template ? 'github.com' : 'chatgpt.com');
    data.init_login = el('initLogin').value.trim();
    data.init_password = el('initPassword').value;
  }
  const firstProfile = operation === 'create' && !data.github_template && !state.profiles.some(p => !p.archived);
  el('save').disabled = true;
  pending = true;
  el('error').hidden = true;
  try {
    const res = await request(operation, data);
    el('editor').close();
    navigate(data.github_template || (operation === 'update' && editing.github_template) ? 'templates' : 'all');
    if (operation === 'copy') {
      message(res.copied ? managerText('Copy created with bookmarks', 'Копия создана с закладками') : managerText('Blank profile created', 'Создан чистый профиль'));
    } else {
      message(res.synced===false ? managerText('Profile saved. Update the extension manually.', 'Профиль сохранён. Обновите расширение вручную.') :
        data.github_template ? managerText('Template saved. Open GitHub from its row.', 'Шаблон сохранён. Откройте GitHub в его строке.') :
          firstProfile ? managerText('Profile created. Select “Open board”.', 'Профиль создан. Теперь нажмите «Открыть доску».') :
            operation === 'create' ? managerText('Profile created!', 'Профиль создан!') : managerText('Changes saved', 'Изменения сохранены'));
    }
    await refresh(true);
  } catch (err) {
    el('error').textContent = err.message;
    el('error').hidden = false;
  } finally {
    el('save').disabled = false;
    pending = false;
  }
};

// Proxy Book
const momentOf = t => new Date(t * 1000).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function detail(q) {
  const note = q.status === 'ok' ? (managerTextEnglish ? `Connected · IP ${q.ip} · ${q.ms} ms` : `Работает · IP ${q.ip} · ${q.ms} мс`) : managerMessage(q.reason);
  return q.checked ? `${note} · ${momentOf(q.checked)}` : managerText('Not checked yet', 'Ещё не проверен');
}
function renderBook() {
  const query = el('search').value.toLowerCase().trim();
  const rows = (state.proxies || []).filter(q => [q.label, q.address, q.ip].join(' ').toLowerCase().includes(query));
  el('rowCount').textContent = (managerTextEnglish ? `Proxies · ${rows.length}` : `${rows.length} прокси`);
  const root = el('bookRows');
  root.replaceChildren();
  if (!rows.length) {
    root.append(make('div', 'blank', query ? managerText('No results', 'Ничего не найдено') : managerText('Select “+ New proxy” to add your first proxy', 'Добавьте первый прокси кнопкой «+ Новый прокси»')));
    return;
  }
  for (const q of rows) {
    const line = make('div', 'proxyRow');
    const info = make('div', 'p-info');
    const bEl = make('b', '');
    const bf = make('span', 'proxy-flag');
    bf.innerHTML = flagSvg(q.label);
    bEl.append(bf, document.createTextNode(q.label));
    info.append(bEl, make('code', '', q.address), make('small', q.uses>8 ? 'auth' : '',
      managerText('Profiles · ', `Профилей: `) + `${q.uses}${q.has_auth ? managerText(' · Credentials saved', ' · авторизация сохранена') : ''}${q.uses>8 ? managerText(' · Large group', ' · большая группа') : ''}`));
    const result = make('div', 'probe');
    const lbl = q.status === 'ok' ? managerText('✓ Connected', '✓ Работает') : q.status === 'auth' ? managerText('! Sign-in required', '! Требуется вход') : q.status ? managerText('✗ Error', '✗ Ошибка') : managerText('Unchecked', 'Нет проверки');
    result.append(make('strong', q.status, testing === q.id ? managerText('Checking…', 'Проверяем…') : lbl));
    if (q.checked) result.append(make('small', '', detail(q)));
    const buttons = make('div', 'probeButtons');
    const test = make('button', '', managerText('Check', 'Проверить'));
    test.disabled = testing !== null;
    test.onclick = () => testProxy(q);
    const ed = make('button', 'icon');
    ed.title = managerText('Edit', 'Изменить');
    ed.append(icon('edit', 16));
    ed.onclick = () => editProxy(q);
    const rm = make('button', 'icon');
    rm.title = q.uses ? managerText('Used by profiles', 'Используется в профилях') : managerText('Delete', 'Удалить');
    rm.disabled = !!q.uses;
    rm.append(icon('x', 16));
    rm.onclick = async () => {
      if (!confirm((managerTextEnglish ? `Delete proxy “${q.label}”?` : `Удалить прокси «${q.label}»?`))) return;
      try { await request('proxy_remove', reference(q)); await refresh(true); }
      catch (e) { message(e.message); }
    };
    buttons.append(test, ed, rm);
    line.append(info, result, buttons);
    root.append(line);
  }
}
let templateAfterProxy = false;
function editProxy(q = null, continueToTemplate = false) {
  templateAfterProxy = continueToTemplate;
  editEntry = q;
  el('proxyTitle').textContent = q ? managerText('Proxy settings', 'Настройки прокси') : managerText('New proxy', 'Новый прокси');
  el('proxyLabel').value = q?.label || '';
  const [kind, address] = (q?.address || 'http://').split('://');
  el('proxyInput').value = address;
  el('proxyKind').value = kind;
  el('proxyLogin').value = '';
  el('proxyPassword').value = '';
  el('proxyClear').checked = false;
  el('proxyClearOption').hidden = !q?.has_auth;
  el('proxySavedAuth').hidden = !q?.has_auth;
  el('usedBy').hidden = !q?.uses;
  el('usedBy').textContent = (managerTextEnglish ? `Linked profiles · ${q?.uses || 0}. Changing the address affects all of them.` : `Связано профилей: ${q?.uses || 0}. Изменение адреса применится ко всем.`);
  el('proxyError').hidden = true;
  el('proxyEditor').showModal();
  el('proxyLabel').focus();
}
el('proxyInput').oninput = () => {
  const m = el('proxyInput').value.trim().match(/^(https?|socks5):\/\/(.+)$/i);
  if (m) { el('proxyKind').value = m[1].toLowerCase(); el('proxyInput').value = m[2]; }
};
el('proxyForm').onsubmit = async e => {
  e.preventDefault();
  el('proxySubmit').disabled = true;
  try {
    const data = editEntry ? reference(editEntry) : {};
    data.label = el('proxyLabel').value;
    data.address = el('proxyKind').value + '://' + el('proxyInput').value.trim();
    data.proxy_login = el('proxyLogin').value.trim();
    data.proxy_password = el('proxyPassword').value;
    data.proxy_clear = el('proxyClear').checked;

    await request(editEntry ? 'proxy_update' : 'proxy_new', data);
    el('proxyLogin').value = el('proxyPassword').value = '';
    el('proxyEditor').close();
    el('search').value = '';
    message(managerText('Proxy saved', 'Прокси сохранён'));
    await refresh(true);
    if (templateAfterProxy) edit('template');
  } catch (err) {
    el('proxyError').hidden = false;
    el('proxyError').textContent = err.message;
  } finally {
    el('proxySubmit').disabled = false;
  }
};
async function testProxy(q) {
  if (testing !== null) return message(managerText('Wait for the current check', 'Дождитесь текущей проверки'));
  testing = q.id;
  render();
  try {
    const res = await request('proxy_test', reference(q));
    message(`${q.label} · ${res.status === 'ok' ? managerText('Connected · ', 'Работает · ') + res.ip + ' · ' + res.ms + managerText(' ms', ' мс') : managerMessage(res.reason)}`);
  } catch (e) {
    message(e.message);
  } finally {
    testing = null;
    await refresh(true);
  }
}

// ChatGPT Usage Limits bars & modal
function allowance(p, big = false) {
  const q = p.limits;
  const data = q ? {five:q.short?.remaining,week:q.week?.remaining,stamp:q.updatedAt} : activeQuota(p);
  const item = make(big || p.archived ? 'div' : 'button', big ? 'allowance full' : 'allowance');
  item.textContent = p.extension_online ? managerText('Connected', 'На связи') : p.usage?.disabled ? managerText('Disabled', 'Отключено') : managerText('Set up', 'Настроить');
  item.title = managerText('Extension · ', 'Расширение · ') + p.name;
  // @full-only
  item.textContent = '';
  const old = q?.status === 'cached';
  for (const [f, title] of [['five', quotaLabel(q?.short?.label) || (big ? managerText('Short', 'Кратк.') : managerText('h', 'ч'))], ['week', big ? managerText('Week', 'Неделя') : managerText('wk', 'нед')]]) {
    const n = data[f], line = make('span', 'meter');
    const bar = make('progress', n == null ? 'unknown' : n <= 10 ? 'low' : n <= 25 ? 'mid' : 'normal');
    bar.setAttribute('aria-label', title+' · '+p.name);
    bar.max = 100;
    bar.value = n ?? 0;
    line.append(make('span', '', title), bar, make('b', '', n == null ? '—' : n + '%'));
    item.append(line);
  }
  if (big) {
    for (const [key,label] of [['gemini','Gemini'],['claude','Claude']]) {
      const reading=p.other_limits?.[key];
      if (reading) item.append(make('small','',label+' · '+reading.remaining+'% · '+momentOf(reading.stamp)));
    }
  }
  const note = q?.message || (data.stamp ? momentOf(data.stamp) : managerText('Source unavailable', 'Источник недоступен'));
  if (big && q) {
    const source = {webview:managerText('Board', 'Доска'),extension:managerText('Extension', 'Расширение'),manual:managerText('Manual entry', 'Ручной ввод')}[q.source];
    item.append(make('small','',[source, q.updatedAt && momentOf(q.updatedAt),
      q.error!==note && managerMessage(q.error)].filter(Boolean).join(' · ')));
    for (const w of [q.short,q.week]) if (w?.resetAt)
      item.append(make('small','',quotaLabel(w.label)+managerText(' · Resets ', ' · восстановление ')+new Date(w.resetAt*1000).toLocaleString('ru')));
  }
  item.append(make('small', old ? 'stale' : '', managerMessage(note)));
  if (!big && !p.archived) {
    item.title = (managerTextEnglish ? `ChatGPT limits · ${p.name} · ${managerMessage(note)}` : `Лимиты ChatGPT · ${p.name} · ${note}`);
    for (const w of [q?.short,q?.week]) if (w?.resetAt*1000>Date.now())
      item.title += '\n'+quotaLabel(w.label)+managerText(' · Resets ', ' · восстановление ')+new Date(w.resetAt*1000).toLocaleString('ru');
  }
  // @end-full
  if (!big && !p.archived) item.onclick = () => openUsage(p);
  return item;
}
function renderUsage() {
  const p = state.profiles.find(item => item.id === selected);
  if (!p || p.archived) { el('limits').close(); return; }
  el('whose').textContent = `${p.name}`;
  // @full-only
  el('summary').replaceChildren(allowance(p, true));
  // @end-full
  el('chatgptHelp').textContent = p.auto_extension && state.chatgpt_available
    ? state.chatgpt
      ? managerText('ChatGPT by OpenAI · Open a separate window. Select Extensions → ChatGPT or press Ctrl+Shift+period. Confirm the connection in the extension.', 'ChatGPT от OpenAI · откройте отдельное окно и нажмите «Расширения → ChatGPT» или Ctrl+Shift+точка. Подтвердите подключение в расширении.')
      : managerText('ChatGPT autoload is off in Settings and Help.', 'Автозагрузка ChatGPT отключена в разделе «Настройки и справка».')
    : managerText('To control tabs through ChatGPT, install the ChatGPT extension by OpenAI from the Chrome Web Store in this profile.', 'Чтобы управлять вкладками через ChatGPT, установите расширение ChatGPT от OpenAI из Chrome Web Store в этом профиле.');
  el('revoke').hidden = (!p.usage?.linked && !p.auto_extension) || !!p.usage?.disabled;
  const health=p.extension || {};
  const flag = value => value == null ? managerText('unconfirmed', 'нет подтверждения') : value ? managerText('yes', 'да') : managerText('no', 'нет');
  const errors={receiver:managerText('no reply from the manager', 'нет ответа менеджера'),permission:managerText('insufficient permissions', 'недостаточно разрешений'),content:managerText('page script unavailable', 'скрипт страницы недоступен')};
  el('addonHealth').textContent = managerMessage(health.problem) || (health.connected ? managerText('SWARM IT connected', 'SWARM IT на связи') : managerText('Open the profile to check the connection.', 'Откройте профиль для проверки связи.'));
  el('diagnostics').replaceChildren(...[
    managerText('Files ready · ', 'Файлы готовы · ')+flag(health.prepared),
    managerText('Installed · ', 'Установлено · ')+flag(health.installed)+managerText(' / loaded · ', ' / загружено · ')+flag(health.loaded)+managerText(' / enabled · ', ' / включено · ')+flag(health.enabled),
    managerText('Permissions · ', 'Разрешения · ')+flag(health.permissions),
    managerText('Page script · ', 'Скрипт страницы · ')+flag(health.content)+managerText(' / background worker · ', ' / фоновый обработчик · ')+flag(health.worker || null),
    managerText('Last message · ', 'Последнее сообщение · ')+(health.lastMessage ? momentOf(health.lastMessage) : managerText('no', 'нет')),
    managerText('Last error · ', 'Последняя ошибка · ')+(errors[health.error] || managerMessage(health.problem) || managerText('no', 'нет'))
  ].map(t=>make('p','hint',t)));
  // @full-only
  const codex = p.usage?.source==='page'||p.usage?.source==='webview';
  el('codexReading').textContent=codex && p.usage.stamp ?
    managerText('Codex · 5 h ', 'Codex · 5 ч ')+(p.usage.five==null?'—':p.usage.five+'%')+managerText(' · week ', ' · неделя ')+(p.usage.week==null?'—':p.usage.week+'%')+' · '+momentOf(p.usage.stamp) : '';
  el('refreshLimits').disabled=p.limits?.status==='refreshing';
  el('refreshLimits').onclick=async()=>{
    try { await request('refresh_limits', reference(p)); await refresh(true); }
    catch(e) { umsg(e.message,true); }
  };
  el('dashboard').onclick = () => { el('limits').close(); action('dashboard', p); };
  // @end-full
}
function umsg(text, err = false) {
  const block = el('uMsg');
  block.className = err ? 'warning' : 'notice hint';
  block.hidden = false;
  block.textContent = text;
}
function openUsage(p) {
  selected = p.id;
  el('addonPath').value = '';
  el('pathBox').hidden = el('uMsg').hidden = true;
  // @full-only
  el('five').value = p.usage?.source==='manual' ? p.usage.five ?? '' : '';
  el('week').value = p.usage?.source==='manual' ? p.usage.week ?? '' : '';
  // @end-full
  el('extensionUrl').textContent = p.engine === 'Edge' ? 'edge://extensions' : 'chrome://extensions';
  // @full-only
  el('otherDetails').open = false;
  for (const key of ['gemini','claude']) el(key).value=p.other_limits?.[key]?.remaining ?? '';
  el('manualDetails').open = !state.receiver;
  // @end-full
  el('setupDetails').open = !p.usage?.linked && !!state.receiver;
  el('limits').showModal();
  renderUsage();
}
async function setupAddon(action) {
  const uid=selected;
  const preparing=action==='usage_setup';
  try {
    const obj=await request(action,{id:uid,reload:false});
    if (uid!==selected || !el('limits').open) return;
    el('setupDetails').open=true;
    el('pathBox').hidden=false;
    el('addonPath').value=obj.path;
    umsg(preparing ? managerText('Files updated. Restart the profile. For manual installs, select Update in the extension list.', 'Файлы обновлены. Перезапустите профиль. При ручной установке нажмите «Обновить» в списке расширений.') : managerText('The extension folder path appears below.', 'Путь к папке расширения показан ниже.'));
    await refresh(true);
  } catch(e) { if (uid===selected) umsg(e.message,true); }
}
el('prepare').onclick=()=>setupAddon('usage_setup');
el('openExtFolder').onclick=()=>setupAddon('open_ext_folder');
el('copyPath').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('addonPath').value);
    el('copyPath').textContent = managerText('Copied', 'Скопировано');
    setTimeout(() => { el('copyPath').textContent = managerText('Copy', 'Копировать'); }, 1600);
  } catch (_) {
    el('addonPath').select();
    umsg(managerText('Press Ctrl+C', 'Нажмите Ctrl+C'));
  }
};
el('revoke').onclick = async () => {
  const uid=selected;
  try {
    await request('usage_off', { id: uid });
    if (selected!==uid) return;
    el('pathBox').hidden = true;
    await refresh(true);
    if (uid===selected) umsg(managerText('Receiver disabled.', 'Приём отключён.'));
  } catch (e) { if (uid===selected) umsg(e.message, true); }
};
// @full-only
el('usageForm').onsubmit = async e => {
  e.preventDefault();
  const val = id => el(id).value === '' ? null : Number(el(id).value);
  try {
    await request('usage_save', { id: selected, five: val('five'), week: val('week') });
    el('limits').close();
    await refresh(true);
    message(managerText('Limits updated', 'Лимиты обновлены'));
  } catch (err) { umsg(err.message, true); }
};
// @end-full

const defaultHome = 'https://chatgpt.com/';
const githubHome = 'https://github.com/';
let templateTarget = '';
function setTemplateButton(target, profile) {
  el(target+'AccountTemplateId').value = profile?.id || '';
  el(target+'AccountTemplate').textContent = profile ? managerText('Template · ', 'Шаблон · ')+profile.name : managerText('Choose a template with an account', 'Выбрать шаблон с аккаунтом');
}
function chooseAccountTemplate(target) {
  templateTarget = target;
  const choice = el('accountTemplateChoice');
  const available = state.profiles.filter(p => !p.running && (p.archived || p.creds_count));
  choice.replaceChildren(
    new Option(managerText('No template', 'Без шаблона'),''),
    ...available.map(p => new Option([p.name, ...(p.tags || []), managerText('Sign-in entries · ', 'данных входа: ') + (p.creds_count || 0)].join(' · '), p.id))
  );
  choice.value = el(target+'AccountTemplateId').value;
  el('accountTemplatePicker').showModal();
}
el('profileAccountTemplate').onclick = () => chooseAccountTemplate('profile');
el('bulkAccountTemplate').onclick = () => chooseAccountTemplate('bulk');
el('applyAccountTemplate').onclick = () => {
  const id = el('accountTemplateChoice').value;
  const profile = state.profiles.find(p => p.id === id && !p.running);
  el('accountTemplatePicker').close();
  if (templateTarget === 'bulk') applyBulkAccountTemplate(profile);
  else applyProfileTemplate(profile);
};

function applyProfileTemplate(profile) {
  setTemplateButton('profile', profile);
  el('home').readOnly = !!profile;
  el('profileTags').value = (profile?.tags || []).join(', ');
  if (!profile) return;
  el('home').value = defaultHome;
  const [kind, endpoint] = profile.proxy.split('://');
  el('scheme').value = kind;
  el('endpoint').value = endpoint;
  el('preset').value = profile.proxy;
  el('collection').value = profile.collection || '';
  authHint();
}

function applyBulkAccountTemplate(profile) {
  setTemplateButton('bulk', profile);
  el('bulkTags').value = (profile?.tags || []).join(', ');
  if (profile) {
    el('bulkTemplate').value = '';
    for (const input of el('bulkProxies').querySelectorAll('input')) input.checked = input.value === profile.proxy;
  }
  updateBulkPreview();
}

// Bulk Import / Clone Swarm
function updateBulkPreview() {
  const pack = el('starterPack').checked;
  el('bulkSource').hidden=pack;
  el('packSize').hidden=!pack;
  for (const id of ['bulkAccountTemplate','bulkCloneCount','bulkSite']) el(id).disabled=pack;
  el('bulkTemplate').disabled = pack || !!el('bulkAccountTemplateId').value;
  if (pack) {
    el('bulkPreview').textContent=(el('packSize').value||15)+managerText(' blank profiles with unique call signs. The login list and template are ignored.', ' чистых профилей с уникальными позывными. Список логинов и шаблон не используются.');
    return;
  }
  const lines = el('bulkText').value.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  const valid = lines.filter(l => l.includes(':') || l.includes('|') || l.includes(';') || l.includes('\t'));
  const tpl = el('bulkTemplate').value;
  const account = el('bulkAccountTemplateId').value;
  const cc = Number(el('bulkCloneCount').value || 0);
  if (valid.length) el('bulkPreview').textContent = (managerTextEnglish ? `Rows to check · ${valid.length}. The list overrides the blank profile count.` : `Строк для проверки · ${valid.length}. Список имеет приоритет над числом пустых профилей.`);
  else if (account && cc > 0) el('bulkPreview').textContent = (managerTextEnglish ? `Profiles to create with the template account · ${cc}.` : `Будет создано ${cc} профилей с аккаунтом из шаблона.`);
  else if (tpl && cc > 0) el('bulkPreview').textContent = (managerTextEnglish ? `Blank copies to create with bookmarks · ${cc}.` : `Будет создано ${cc} чистых копий с закладками.`);
  else if (cc > 0) el('bulkPreview').textContent = managerText('Blank profiles · ', 'Пустых профилей · ')+cc;
  else el('bulkPreview').textContent = managerText('Enter a blank profile count or add a list.', 'Укажите число пустых профилей или добавьте список.');
}
function openBulkImport(profile = null) {
  setTemplateButton('bulk', null);
  el('bulkTags').value = '';
  el('bulkError').hidden = true;
  el('bulkEngine').replaceChildren(...state.browsers.map(e => new Option(e, e)));
  el('bulkEngine').value = defaultBrowser();
  const pxRoot = el('bulkProxies');
  pxRoot.replaceChildren();
  if (!(state.proxies || []).length) {
    pxRoot.append(make('p', 'hint', managerText('First add at least one proxy under Proxies.', 'Сначала добавьте хотя бы один прокси во вкладке «Прокси».')));
  } else {
    state.proxies.forEach((q, idx) => {
      const lbl = make('label', 'px-chip');
      const inp = make('input');
      inp.type = 'checkbox';
      inp.value = q.address;
      inp.checked = idx === 0;
      const fl = make('span', 'proxy-flag');
      fl.innerHTML = flagSvg(q.label);
      lbl.append(inp, fl, make('span', '', `${q.label} (${q.uses})`));
      pxRoot.append(lbl);
    });
  }
  el('bulkTemplate').replaceChildren(
    new Option(managerText('Blank profiles', 'Чистые профили'), ''),
    ...state.profiles.filter(p => !p.archived).map(p => new Option(`${p.emoji || ''} ${p.name}${p.running ? managerText(' (close first!)', ' (закройте!)') : ''}`, p.id))
  );
  if (profile) {
    el('starterPack').checked = false;
    el('bulkCloneCount').value = '1';
    applyBulkAccountTemplate(profile);
  } else updateBulkPreview();
  el('bulkDialog').showModal();
  (el('starterPack').checked ? el('starterPack') : el('bulkText')).focus();
}
el('packSize').onchange = el('starterPack').onchange = el('bulkText').oninput = el('bulkCloneCount').oninput = updateBulkPreview;
el('bulkTemplate').onchange = () => {
  const source = state.profiles.find(p => p.id === el('bulkTemplate').value);
  el('bulkTags').value = (source?.tags || []).join(', ');
  updateBulkPreview();
};
el('bulkFileBtn').onclick = () => el('bulkFileInput').click();
el('bulkFileInput').onchange = () => {
  const file = el('bulkFileInput').files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const cur = el('bulkText').value.trim();
    el('bulkText').value = (cur ? cur + '\n' : '') + String(reader.result || '').trim();
    updateBulkPreview();
  };
  reader.readAsText(file, 'utf-8');
  el('bulkFileInput').value = '';
};
el('bulkForm').onsubmit = async e => {
  e.preventDefault();
  if (el('bulkSubmit').disabled) return;
  el('bulkError').hidden = true;
  const pack = el('starterPack').checked;
  const account = pack ? '' : el('bulkAccountTemplateId').value;
  const proxies = [...el('bulkProxies').querySelectorAll('input:checked')].map(i => i.value);
  if (!proxies.length && !account) { el('bulkError').hidden = false; el('bulkError').textContent = managerText('Select at least one proxy.', 'Отметьте хотя бы один прокси.'); return; }
  el('bulkSubmit').disabled = true;
  try {
    const r = await request('bulk_import', {
      engine: el('bulkEngine').value,
      site: el('bulkSite').value.trim() || 'chatgpt.com',
      sub_date: el('bulkSubDefault').value.trim(),
      text: pack?'':el('bulkText').value,
      tags: readTags('bulkTags'),
      proxies,
      template_id: pack?'':el('bulkTemplate').value,
      account_template_id: account,
      clone_count: pack?Number(el('packSize').value):Number(el('bulkCloneCount').value || 0),
      copy_session: false,
    });
    el('bulkDialog').close();
    el('bulkText').value = '';
    el('bulkCloneCount').value = '0';
    el('starterPack').checked=false;
    updateBulkPreview();
    if (page === 'templates') navigate('all');
    message(`${tone(managerText('Created', 'Создано'),managerText('Big W import', 'Завоз W'))} · ${r.created}. ${managerText('Extensions ready', 'Расширений готово')} · ${r.addons_ready}. ${managerText('Errors', 'Ошибок')} · ${r.addon_failures?.length || 0}`);
    await refresh(true);
  } catch (err) {
    el('bulkError').hidden = false;
    el('bulkError').textContent = err.message;
  } finally {
    el('bulkSubmit').disabled = false;
  }
};

// Bulk Action Bar Controls
el('selAll').onchange = () => {
  if (el('selAll').checked) lastVisibleRows.forEach(p => selectedIds.add(p.id));
  else lastVisibleRows.forEach(p => selectedIds.delete(p.id));
  render();
};
el('bulkClear').onclick = () => { selectedIds.clear(); render(); };
el('bulkLaunch').onclick = async () => {
  if (bulkRunning) return;
  const targets = state.profiles.filter(p => selectedIds.has(p.id) && !p.archived && !p.running && !working.has(p.id));
  if (!targets.length) return message(managerText('All selected profiles are already open.', 'Среди выбранных нет закрытых профилей.'));
  bulkRunning = true;
  el('bulkLaunch').disabled = true;
  const failed = [];
  targets.forEach(p=>working.add(p.id));
  try {
    for (const [i,p] of targets.entries()) {
      message(`${tone(managerText('Starting', 'Запускаем'),managerText('Let’s go, chat!', 'Погнали, чат!'))} · ${i+1} / ${targets.length}`);
      try { await request('launch', reference(p)); }
      catch (err) { failed.push(p.name); }
      finally { working.delete(p.id); }
    }
    await refresh(true);
    message((managerTextEnglish ? `Started · ${targets.length-failed.length} of ${targets.length}` : `Запущено · ${targets.length-failed.length} из ${targets.length}`) + (failed.length ? managerText('. Check ', '. Проверьте ')+failed.join(', ') : ''));
  } finally { bulkRunning=false; el('bulkLaunch').disabled=false; }
};
async function runBulkOp(op, extra = {}, doneMsg = managerText('Done', 'Готово')) {
  try {
    const r = await request('bulk_action', { op, ids: [...selectedIds], ...extra });
    message(`${doneMsg} · ${r.changed}${r.skipped ? (managerTextEnglish ? ` · skipped ${r.skipped}` : ` · пропущено ${r.skipped}`) : ''}${r.sync_failed ? (managerTextEnglish ? ` · check extensions (${r.sync_failed})` : ` · проверьте расширения (${r.sync_failed})`) : ''}`);
    await refresh(true);
  } catch (e) { message(e.message); }
}
el('bulkStop').onclick = () => runBulkOp('stop', {}, managerText('Stopped', 'Остановлено'));
el('bulkSleep').onclick = () => runBulkOp('cooldown', { hours: 5 }, managerText('💤 Asleep for 5 h', '💤 Усыплено на 5ч'));
el('bulkWake').onclick = () => runBulkOp('cooldown', { hours: 0 }, managerText('☀ Awake', '☀ Разбужено'));
el('bulkRand').onclick = () => runBulkOp('randomize', {}, managerText('🎲 New mascots', '🎲 Новые маскоты'));
el('bulkArchive').onclick = () => {
  if (!confirm((managerTextEnglish ? `Archive the selected profiles (${selectedIds.size})?` : `Отправить в архив выбранные профили (${selectedIds.size})?`))) return;
  runBulkOp('archive', {}, managerText('Archived', 'В архиве')).then(() => { selectedIds.clear(); render(); });
};
el('bulkSub').onclick = () => {
  bulkSubMode = true;
  el('subProfileName').textContent = (managerTextEnglish ? `For ${selectedIds.size} selected profiles` : `Для ${selectedIds.size} выбранных профилей`);
  el('subPickText').value = '';
  el('subPickDate').value = '';
  el('subDialog').showModal();
};
el('bulkProxy').onclick = () => {
  el('bulkProxySelect').replaceChildren(...(state.proxies || []).map(q => new Option(`${q.label} · ${q.address}`, q.address)));
  el('bulkProxyDialog').showModal();
};
el('bulkProxyForm').onsubmit = async e => {
  e.preventDefault();
  el('bulkProxyDialog').close();
  await runBulkOp('set_proxy', { proxy: el('bulkProxySelect').value }, managerText('Proxy changed', 'Прокси изменён'));
};

// Export backup JSON (non-secret metadata)
el('exportBtn').onclick = async () => {
  try {
    const data = await request('export_backup');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `swarmit-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    message(managerText('Profile list backed up without passwords', 'Резервная копия списка сохранена (без паролей)'));
  } catch (e) { message(e.message); }
};

// Wiring
el('dismissBoardError').onclick = () => {
  el('boardError').hidden = true;
  el('openBrowser').focus();
};
let planChecks=[], planTabs=[], jobTimer;
const planProfiles=()=>state.profiles.filter(p=>!p.archived&&!p.github_template);
function planCount(){
  const count=planChecks.filter(c=>c.checked).length;
  el('planCount').textContent='Чаты · '+count+' из '+planChecks.length;
  el('planLaunch').textContent=count+planTabs.length?'Запустить выбранные ('+(count+planTabs.length)+')':'Сохранить пустой выбор';
}
function planData(){
  return {tiles:planChecks.filter(c=>c.checked).map(c=>c.value),
          tabs:planTabs.map(t=>({editor:t.editor,url:t.url.value.trim(),route:t.route.value,profile:t.profile.value}))};
}
function planChoose(value){for(const c of planChecks)c.checked=value;planCount();}
el('planAll').onclick=()=>planChoose(true);
el('planNone').onclick=()=>planChoose(false);
el('planAppend').onclick=async()=>{
  try{
    const {tabs}=planData();
    if(!tabs.length)return;
    await request('web_append',{tabs});
    el('boardPlan').close();
  }catch(err){el('planStatus').textContent=err.message;}
};
el('planClose').onclick=()=>el('boardPlan').close();
el('planAdd').onclick=()=>addWeb(false);
el('planEditor').onclick=()=>addWeb(true);
function addWeb(editor){
  if(planTabs.length>=24)return;
  const row=make('div','plan-line'),url=make('input'),profile=make('select'),route=make('select'),remove=make('button','','Убрать');
  url.placeholder='https://…';url.setAttribute('aria-label','Адрес вкладки');
  route.setAttribute('aria-label','Маршрут вкладки');profile.setAttribute('aria-label','Профиль прокси');
  for(const [name,value] of [['Прокси профиля','proxy'],['Напрямую','direct'],['Авто','auto']])route.append(new Option(name,value));
  for(const p of planProfiles())profile.append(new Option('№ '+p.number+' · '+p.name,p.id));
  route.onchange=()=>{profile.disabled=route.value==='direct';};
  if(editor){
    row.append(make('b','','Контент-завоз'));
    route.value='direct';route.onchange();
  }
  const tab={url,profile,route,editor};
  remove.onclick=()=>{planTabs=planTabs.filter(t=>t!==tab);row.remove();planCount();};
  const copy=make('button','','Открыть копию');
  copy.title='В новой вкладке открытой доски с выбранным маршрутом. Текущая вкладка останется без изменений.';
  copy.onclick=async()=>{
    try{
      await request('web_append',{tabs:[{editor,url:url.value.trim(),route:route.value,profile:profile.value}]});
      el('planStatus').textContent='Добавлена отдельная вкладка без входа.';
    }catch(e){el('planStatus').textContent=e.message;}
  };
  row.append(url,route,profile,copy,remove);el('planTabs').append(row);
  planTabs.push(tab);planCount();
};
el('openBrowser').onclick=()=>{
  if(el('openBrowser').disabled)return;
  el('planStatus').textContent='';
  const saved=new Set(state.board_tiles||[]);
  el('planTiles').replaceChildren();
  planChecks=planProfiles().map(p=>{
    const c=make('input'),label=make('label');
    c.type='checkbox';c.value=p.id;c.checked=saved.has(p.id);c.onchange=planCount;
    label.append(c,make('span','','№ '+p.number+' · '+p.name+(p.running?' · открыто отдельно':'')));
    el('planTiles').append(label);return c;
  });
  planCount();el('boardPlan').showModal();
  // @full-only
  if(el('planJobs').children.length)loadJobs();
  // @end-full
};
// @full-only
async function enrollment(op){
  const box=el('regActions');
  const site=el('regSite').value.trim();
  const data={op,site};
  if(op==='allow'){
    data.dedicated=el('regMail').value;data.consent=true;el('regMail').value='';
  }
  try{
    const result=await request('enrollment',data);
    if(site!==el('regSite').value.trim())return;
    const state=result.state;
    const names={manual:'Проверьте условия и отправьте форму вручную один раз',pending:'Подтвердите адрес на сайте по письму',paused_manual:'Приостановлено до отправки',paused_pending:'Ожидает подтверждения · пауза',owner_confirmed:'Подтверждено владельцем',verified:'Подтверждено сервисом',off:'Выключено',revoked:'Доступ отозван'};
    box.textContent=result.site+' · '+names[state];
    function add(label,next){const b=make('button','',label);b.onclick=()=>enrollment(next);box.append(b);}
    if(state==='manual')add('Форму отправил','submitted');
    if(state==='pending')add('Подтвердил на сайте','confirmed');
    if(['manual','pending'].includes(state))add('Стоп','stop');
    if(state.startsWith('paused_'))add('Продолжить','resume');
    if(!['revoked','off'].includes(state))add('Отозвать','revoke');
  }catch(e){box.textContent='Проверьте сайт, почту и статус. Повторная регистрация запрещена.';}
}
el('regSite').oninput=()=>el('regActions').replaceChildren();
el('regAllow').onclick=()=>enrollment('allow');
el('regStatus').onclick=()=>enrollment('status');
const reasons={player:'ошибка проигрывателя',ok:'текст найден',route:'маршрут недоступен',login:'нужен вход',captcha:'проверка сайта',limited:'лимит запросов',blocked:'отказ сайта',missing:'нет фразы',empty:'нет содержимого',tls:'ошибка сертификата',redirect:'небезопасный переход',cancelled:'отмена',timeout:'истекло время',network:'сбой сети',dns:'ошибка DNS',failed:'сбой чтения'};
const planStates={partial:'Страница открылась частично',queued:'В очереди',running:'В работе',verified:'Проверено',failed:'Ошибка',blocked:'Требуется действие',cancelled:'Остановлено'};
const planRoutes={direct:'Напрямую',proxy:'Прокси профиля'};
async function loadJobs(action='web_jobs',fields={}){
  clearTimeout(jobTimer);
  if(!el('boardPlan').open)return;
  try{
    const {jobs}=await request(action,fields);
    el('planJobs').replaceChildren();
    for(const j of jobs){
      const row=make('article');
      const attempts=(j.attempts||[]).map(a=>planRoutes[a.route]+' · '+(a.status||'')+' '+(reasons[a.reason]||a.reason)+
        (a.retryAfterSeconds?' · ждать '+a.retryAfterSeconds+' с':'')).join(' → ');
      row.textContent=[j.label+' · '+planStates[j.state],j.url,j.finalUrl!==j.url?j.finalUrl:'',attempts,j.nextAction].filter(Boolean).join('\n');
      if(j.verifiedText){const d=make('details');d.append(make('summary','','Показать текст'),make('p','',j.verifiedText));row.append(d);}
      if(j.state!=='verified'){
        const active=['running','queued'].includes(j.state);
        const button=make('button','',active?'Стоп':'Продолжить эту задачу');
        button.onclick=()=>loadJobs(active?'web_stop':'web_retry',{id:j.id});row.append(button);
      }
      el('planJobs').append(row);
    }
    if(jobs.some(j=>['queued','running'].includes(j.state)))jobTimer=setTimeout(()=>loadJobs(),900);
  }catch(err){el('planStatus').textContent=err.message;}
}
el('planRead').onclick=()=>{
  const data=planData(),url=el('planUrl').value.trim();
  if(data.tiles.length&&!url){el('planStatus').textContent='Введите общий адрес для выбранных чатов.';return;}
  loadJobs('web_submit',{...data,url,expectedText:el('planExpect').value.trim()});
};
// @end-full
el('planLaunch').onclick = async () => {
  const button = el('openBrowser');
  if (button.disabled) return;
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  el('boardLabel').textContent = managerText('Opening…', 'Открываем…');
  el('boardError').hidden = true;
  try {
    const result=await request('open_browser',planData());
    await refresh(true);
    if(result.empty){el('planStatus').textContent='Выбор сохранён. Доска не запускалась.';return;}
    el('boardPlan').close();
    message(managerText('The board is opening in a separate window.', 'Доска запускается в отдельном окне.'));
  } catch (err) {
    el('planStatus').textContent=err.message;
    el('boardErrorText').textContent = err.message;
    el('boardError').hidden = false;
  } finally {
    el('boardLabel').textContent = managerText('Open board', 'Открыть доску');
    button.setAttribute('aria-busy', 'false');
    button.disabled = false;
  }
};
// @full-only
el('openGroups').onclick = async () => {
  const button = el('openGroups');
  button.disabled = true;
  try {
    await request('open_groups');
    message(managerText('Opening two WebView2 groups. Sign in to each profile on first use.', 'Запускаю две группы WebView2. При первом запуске потребуется вход в каждый профиль.'));
  } catch (e) { message(e.message); }
  finally { button.disabled = false; }
};
// @end-full
el('help').onclick = el('helpTop').onclick = () => el('guide').showModal();
el('nextJuicer').onclick = () => launchJuicer();
el('bulkImportBtn').onclick = () => openBulkImport();
el('brandBtn').onclick = el('wordmarkBtn').onclick = () => navigate('all');
el('first').onclick = () => edit('create');
el('emptyCreateTemplate').onclick = () => edit('template');
el('reset').onclick = () => navigate(page === 'templates' ? 'templates' : 'all');
el('scheme').onchange = () => { el('preset').value = ''; authHint(); };
el('endpoint').oninput = () => { el('preset').value = ''; parseAddress(); };
el('preset').onchange = () => { el('endpoint').value = el('preset').value; parseAddress(); };
el('search').oninput = el('sort').onchange = render;
async function focusProfile(p) {
  if (!state.window_control) return message(managerText('Window switching requires the Windows app.', 'Переключение окон доступно в приложении Windows.'));
  try { await request('layout_focus',{id:p.id}); }
  catch (err) { message(err.message); }
}
function jumpTarget(text, rows) {
  const key = text.trim().toUpperCase().replace(/^#/, '');
  if (!key) return null;
  const exact = rows.find(p => p.badge?.toUpperCase()===key || p.character?.[0]===key);
  return exact || (rows.length === 1 ? rows[0] : null);
}
el('search').onkeydown=async event=>{
  if (event.key!=='Enter' || event.repeat || event.isComposing || !['all','live'].includes(page)) return;
  event.preventDefault();
  const p=jumpTarget(el('search').value,lastVisibleRows);
  if (!p) return message(managerText('Refine the search or type the first letter of a call sign.', 'Уточните поиск или введите первую букву позывного.'));
  if (!p.running) return message(managerText('Window ', 'Окно ')+p.name+managerText(' closed.', ' закрыто.'));
  await focusProfile(p);
};
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => navigate(b.dataset.page));
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => navigate(b.dataset.tab));
document.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
  if (event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.target.isContentEditable) return;
  if (event.code === 'KeyG' || event.key.toLowerCase()==='g') { event.preventDefault(); layoutEditor.open(); }
  else if (event.key === '/' || event.code==='Slash') { event.preventDefault(); el('search').focus(); el('search').select(); }
  else if (event.code === 'KeyJ' || event.key.toLowerCase() === 'j') { event.preventDefault(); launchJuicer(); }
  else if (event.code === 'KeyI' || event.key.toLowerCase() === 'i') { event.preventDefault(); openBulkImport(); }
  else if (event.code === 'KeyN' || event.key.toLowerCase() === 'n') { event.preventDefault(); el('add').click(); }
});

el('editor').onclose = () => {
  el('initPassword').value = el('initLogin').value = '';
  el('profileProxyLogin').value = el('profileProxyPassword').value = '';
};
el('bulkDialog').onclose = () => { el('bulkText').value = ''; };
for(const [id,pref] of [['rofl','rofl'],['compactChats','compact'],['chatgptAddon','chatgpt']])el(id).onchange=async e=>{
  const input=e.target;
  input.disabled=true;
  try { await request('set_'+pref,{enabled:input.checked});await refresh(true); }
  catch(err) {input.checked=!!state[pref];message(err.message);}
  finally {input.disabled=false;}
};
// @full-only
el('otherForm').onsubmit=async e=>{
  e.preventDefault();
  const p=state.profiles.find(p=>p.id===selected);
  if (!p) return;
  const data=reference(p);
  for (const service of ['gemini','claude']) {
    const value=el(service).value;
    data[service]=value==='' ? null : Number(value);
  }
  try {
    await request('other_limits',data);
    await refresh(true);
    if (p.id===selected) umsg(managerText('Saved. ChatGPT limits unchanged.', 'Сохранено. Лимиты ChatGPT не изменились.'));
  } catch (err) { if (p.id===selected) umsg(err.message,true); }
};
// @end-full
document.querySelectorAll('dialog').forEach(d=>{
  const h=d.querySelector('h2');
  if (h) { if (!h.id) h.id=d.id+'-heading';d.setAttribute('aria-labelledby',h.id); }
});

refresh();
setInterval(() => { if (!pending) refresh(); }, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !pending) refresh(); });
