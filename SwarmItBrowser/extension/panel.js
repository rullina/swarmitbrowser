"use strict";
const $ = id => document.getElementById(id);

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  setTimeout(() => { t.hidden = true; }, 1700);
}

// @full-only
// The manager sends display strings. Pass through unknown messages unchanged.
const statusLabels = new Map([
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
]);
// @end-full

let currentProfile, templates=[];
function paint(p) {
  currentProfile=p;
  // @full-only
  if($("copybar"))paintCopies();
  // @end-full
  const color = p.color || "#1fa376";
  const bg = p.bg || "#e6f7f1";
  $("hero").style.background = `linear-gradient(135deg, ${bg}, #ffffff)`;
  SwarmFaces.show($("emoji"),p,36);
  $("emoji").style.background = bg;
  $("emoji").style.borderColor = color;
  $("name").textContent = `${p.name || extText("Profile", "Профиль")}`;
  const bits = [p.character && p.character !== p.name ? p.character : p.mascot_name, p.proxy_label, p.sub_date ? extText("until ", "до ") + p.sub_date : ""].filter(Boolean);
  $("sub").textContent = bits.join(" · ") || "SwarmIt Browser";
  // @full-only
  if (!$("fiveVal")) return;
  $("webState").textContent = (extensionEnglish && statusLabels.get(p.status)) || p.status || extText("Source unavailable", "Источник недоступен");
  $("fiveVal").textContent = p.five == null ? "—" : p.five + "%";
  $("fiveBar").value = p.five ?? 0;
  $("weekVal").textContent = p.week == null ? "—" : p.week + "%";
  $("weekBar").value = p.week ?? 0;
  // @end-full
}

$("openGithub").onclick = () => chrome.tabs.create({ url: "https://github.com/" });
// @full-only
$("openUsage").onclick = () => chrome.tabs.create({ url: "https://chatgpt.com/codex/settings/usage" });
$("openChat").onclick = () => chrome.tabs.create({ url: "https://chatgpt.com/" });
// @end-full
$("openIp").onclick = () => chrome.tabs.create({ url: "https://api64.ipify.org/" });
$("openSidepanel")?.addEventListener("click", async () => {
  try {
    const win = await chrome.windows.getCurrent();
    await chrome.sidePanel.open({ windowId: win.id });
    window.close();
  } catch (_) {
    showToast(extText("Side panel unavailable", "Боковая панель недоступна"));
  }
});

chrome.storage?.local.get(["pillHidden"], (res) => {
  $("pillToggle").checked = !res?.pillHidden;
});
$("pillToggle").onchange = () => {
  chrome.storage?.local.set({ pillHidden: !$("pillToggle").checked });
};

if (typeof POLKA_PROFILE !== "undefined") paint(POLKA_PROFILE);

let checking = false;
async function syncProfile() {
  if (checking || document.hidden) return;
  checking = true;
  try {
    const reply = await chrome.runtime.sendMessage({type: "polka_profile"});
    if (!reply?.ok) throw Error();
    paint(reply.profile);
    $("connection").textContent = extText("Connected · ", "На связи · ") + reply.profile.character;
  } catch {
    $("connection").textContent = extText("Disconnected. Check the manager and extension link.", "Нет связи. Проверьте менеджер и привязку расширения.");
    if (typeof POLKA_PROFILE !== "undefined") paint(POLKA_PROFILE);
  } finally { checking = false; }
}
syncProfile();
if ($("fiveVal")) setInterval(syncProfile, 30000);
document.addEventListener("visibilitychange", syncProfile);

// @full-only
// Copies only the explicit text of a button. No content script, paste or send.
function paintCopies(){
  const target=$('copybar');
  target.replaceChildren();
  SwarmPrompts.compact(templates).forEach((value,i)=>{
    const text=SwarmPrompts.fill(value,currentProfile||{});
    const b=document.createElement('button');
    b.title=extText("Copy · ", 'Копировать · ')+text.slice(0,110);b.setAttribute('aria-label',b.title);
    b.textContent=String(i+1);b.disabled=!text;
    b.onclick=async()=>{
      const manual=$('manualCopy');manual.hidden=true;
      try{await navigator.clipboard.writeText(text);showToast(extText("Copied", 'Скопировано'));}
      catch{manual.hidden=false;manual.value=text;manual.focus();manual.select();showToast(extText("Press Ctrl+C", 'Нажмите Ctrl+C'));}
    };
    target.append(b);
  });
}
if($('copybar')){
  chrome.storage.local.get(['swarmCopies'],saved=>{templates=SwarmPrompts.compact(saved?.swarmCopies);paintCopies();});
  $('editCopies').onclick=()=>{
    const panel=$('templates');panel.hidden=!panel.hidden;
    if(!panel.hidden)SwarmPrompts.editor($('clipeditor'),templates,async values=>{
      try{await chrome.storage.local.set({swarmCopies:values});templates=values;paintCopies();panel.hidden=true;}
      catch{showToast(extText("Changes not saved", 'Изменения не сохранены'));}
    },extText);
  };
}
// @end-full
