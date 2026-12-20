"use strict";

const $ = (id) => document.getElementById(id);
const form = $("profile-form");
const importForm = $("import-form");
const controls = form.elements;
const plans = Object.entries(FunPayProfiles.plans);
const number = new Intl.NumberFormat("ru");
let scope = "web";
let tab;
let state;
let editingId = null;
let stats = null;

function showView(view) {
  for (const name of ["dashboard", "editor", "importer"]) $(name).hidden = name !== view;
  if (view === "editor") controls.name.focus();
  if (view === "importer") importForm.elements.json.focus();
}

function showMessage(id, text = "") {
  const element = $(id);
  element.textContent = text;
  element.hidden = !text;
}

function renderStats() {
  const webPage = /^https?:\/\//.test(tab?.url ?? "");
  const countsReady = stats && !stats.loading && state?.active;
  const canApply = scope === "web" && webPage && state?.active && !stats;
  $("apply").hidden = !canApply;
  $("result-grid").hidden = !countsReady;
  $("result-bar").hidden = !countsReady;

  let message = "";
  if (countsReady) {
    const { kept, rejected, display, enabled } = stats;
    $("kept").textContent = number.format(kept);
    $("rejected").textContent = number.format(rejected);
    $("kept-label").textContent = enabled ? "Подходят" : "В выдаче";
    $("rejected-label").textContent = display === "hide" ? "Скрыто" : "Затемнено";
    $("bar-kept").style.width = `${kept + rejected ? kept * 100 / (kept + rejected) : 0}%`;
    if (!kept && !rejected) message = "На странице пока нет подходящих для проверки блоков.";
  } else if (!webPage) {
    message = "Откройте обычную веб-страницу и нажмите на иконку расширения.";
  } else if (!state?.active) {
    message = "Создайте профиль для этого сайта или импортируйте JSON.";
  } else if (canApply) {
    message = "Запустите выбранный профиль в этой вкладке.";
  } else {
    message = "Откройте или обновите страницу списка.";
  }
  $("result-message").textContent = message;
}

async function refreshStats() {
  if (tab?.id == null) return;
  try {
    stats = await chrome.tabs.sendMessage(tab.id, { type: "funpay:get-stats" }, { frameId: 0 });
  } catch {
    stats = null;
  }
  renderStats();
}

let loadVersion = 0;
async function loadDashboard() {
  const version = ++loadVersion;
  const loaded = await FunPayProfiles.read(scope);
  if (version !== loadVersion) return;

  state = loaded;
  $("enabled").checked = state.enabled;
  document.querySelectorAll('input[name="display"]').forEach((input) => {
    input.checked = input.value === state.display;
  });
  $("profile").replaceChildren(...state.profiles.map(({ id, name }) => new Option(name, id)));
  if (state.active) {
    $("profile").value = state.active.id;
  } else {
    $("profile").add(new Option("Нет профилей"));
  }
  $("profile").disabled = !state.active;
  $("edit").hidden = !state.custom.some(({ id }) => id === state.active?.id);
  renderStats();
}

function updateEditorScope() {
  const funpay = controls.scope.value === "funpay";
  $("selector-field").hidden = funpay;
  $("funpay-fields").hidden = !funpay;
}

function openEditor(profile) {
  editingId = profile?.id ?? null;
  form.reset();
  controls.name.value = profile?.name ?? "";
  controls.scope.value = profile?.scope ?? scope;
  controls.selector.value = profile?.selector ?? "";
  controls.base.value = profile?.base ?? "personal";
  controls.include.value = profile?.include.join("\n") ?? "";
  controls.match.value = profile?.match ?? "all";
  controls.exclude.value = profile?.exclude.join("\n") ?? "";
  for (const input of $("plans").querySelectorAll("input")) {
    input.checked = profile?.plans.includes(input.value) ?? false;
  }

  $("editor-title").textContent = editingId ? "Изменить профиль" : "Новый профиль";
  $("delete").hidden = !editingId;
  showMessage("editor-error");
  updateEditorScope();
  showView("editor");
}

async function save(profile, id) {
  const validated = FunPayProfiles.validate(profile);
  const current = await FunPayProfiles.read(scope);
  const entry = { ...validated, id: id ?? crypto.randomUUID() };
  const index = current.custom.findIndex((item) => item.id === entry.id);
  const custom = [...current.custom];
  if (index < 0) custom.push(entry);
  else custom[index] = entry;

  await chrome.storage.local.set({
    [FunPayProfiles.selectionKey(entry.scope)]: entry.id,
    funpayCustomProfiles: custom
  });
  await loadDashboard();
  showMessage("notice", entry.scope === scope
    ? `Профиль «${entry.name}» сохранён.`
    : `Профиль «${entry.name}» сохранён для ${entry.scope === "funpay" ? "FunPay" : "других сайтов"}.`);
  showView("dashboard");
}

const phrases = (value) => value.split("\n").map((line) => line.trim()).filter(Boolean);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const funpay = controls.scope.value === "funpay";
  try {
    await save({
      name: controls.name.value,
      scope: controls.scope.value,
      selector: funpay ? "" : controls.selector.value,
      base: funpay ? controls.base.value : "all",
      plans: funpay ? new FormData(form).getAll("plan") : [],
      include: phrases(controls.include.value),
      match: controls.match.value,
      exclude: phrases(controls.exclude.value)
    }, editingId);
  } catch (error) {
    showMessage("editor-error", error.message);
  }
});

importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  let raw = importForm.elements.json.value.trim();
  const fenced = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) raw = fenced[1];

  let profile;
  try {
    profile = JSON.parse(raw);
  } catch {
    showMessage("import-error", "JSON не читается. Вставьте объект целиком, включая фигурные скобки.");
    return;
  }
  try {
    await save(profile);
  } catch (error) {
    showMessage("import-error", error.message);
  }
});

$("enabled").addEventListener("change", (event) => chrome.storage.local.set({ funpayEnabled: event.target.checked }));
$("profile").addEventListener("change", (event) => chrome.storage.local.set({ [FunPayProfiles.selectionKey(scope)]: event.target.value }));
for (const input of document.querySelectorAll('input[name="display"]')) {
  input.addEventListener("change", () => chrome.storage.local.set({ funpayDisplay: input.value }));
}
$("apply").addEventListener("click", async () => {
  $("apply").disabled = true;
  try {
    const target = { tabId: tab.id };
    await chrome.scripting.insertCSS({ target, files: ["filter.css"] });
    await chrome.scripting.executeScript({ target, files: ["profiles.js", "quick-panel.js", "manual-start.js", "filter.js"] });
    await refreshStats();
  } catch {
    showMessage("notice", "Браузер не разрешил применить фильтр на этой вкладке.");
  } finally {
    $("apply").disabled = false;
  }
});

$("new").addEventListener("click", () => openEditor());
$("edit").addEventListener("click", () => openEditor(state.active));
$("import").addEventListener("click", () => {
  importForm.reset();
  showMessage("import-error");
  showView("importer");
});
for (const button of document.querySelectorAll("[data-back]")) {
  button.addEventListener("click", () => showView("dashboard"));
}
controls.scope.addEventListener("change", updateEditorScope);

$("delete").addEventListener("click", async () => {
  try {
    const current = await FunPayProfiles.read(scope);
    await chrome.storage.local.set({
      funpayCustomProfiles: current.custom.filter(({ id }) => id !== editingId)
    });
    await loadDashboard();
    showMessage("notice", "Профиль удалён.");
    showView("dashboard");
  } catch (error) {
    showMessage("editor-error", error.message);
  }
});

for (const [id, label] of plans) {
  const chip = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.name = "plan";
  input.value = id;
  const title = document.createElement("span");
  title.textContent = label;
  chip.append(input, title);
  $("plans").append(chip);
}
for (const [id, label] of Object.entries(FunPayProfiles.modes)) {
  controls.base.add(new Option(label, id));
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === "funpay:stats" && sender.tab?.id === tab?.id) {
    stats = message.stats;
    renderStats();
  }
});
FunPayProfiles.watchSettings(loadDashboard);

(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  scope = FunPayProfiles.isFunPay(tab?.url) ? "funpay" : "web";
  if (/^https?:\/\//.test(tab?.url ?? "")) {
    $("site-label").textContent = scope === "funpay" ? "FunPay · ChatGPT" : new URL(tab.url).hostname;
    $("results-title").textContent = scope === "funpay" ? "Лоты в выдаче" : "Блоки на странице";
  }
  await loadDashboard();
  await refreshStats();
})().catch((error) => showMessage("notice", error.message));
