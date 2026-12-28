"use strict";
const $ = id => document.getElementById(id);

function paint(p) {
  const color = p.color || "#1fa376";
  const bg = p.bg || "#e6f7f1";
  const fg = p.fg || "#0f6346";
  const num = p.character?.[0] || "";
  document.title = `${p.emoji || "🐾"} ${num} ${p.name || extText("Profile", "Профиль")}`;
  $("body").style.background = `radial-gradient(circle at 20% 15%, ${bg} 0%, #f7f8fa 58%)`;
  $("card").style.borderColor = color;
  SwarmFaces.show($("avatar"),p,81);
  $("avatar").style.background = bg;
  $("avatar").style.borderColor = color;
  $("num").textContent = [num, p.character && p.character !== p.name ? p.character : p.mascot_name].filter(Boolean).join(" · ") || extText("Profile", "Профиль");
  $("num").style.background = color;
  $("title").textContent = p.name || extText("Profile", "Профиль");

  const sub = $("sub");
  sub.replaceChildren();
  const addTag = (txt, highlight = false) => {
    const s = document.createElement("span");
    s.className = "pill-tag";
    if (highlight) { s.style.background = bg; s.style.color = fg; }
    s.textContent = txt;
    sub.append(s);
  };
  if (p.proxy_label) addTag("🌐 " + p.proxy_label, true);
  if (p.sub_date) addTag(extText("📅 until ", "📅 до ") + p.sub_date);
  if (p.note) addTag(p.note);

  // @full-only
  if (p.five != null || p.week != null) {
    $("limits").hidden = false;
    $("fiveVal").textContent = p.five == null ? "—" : p.five + "%";
    $("fiveBar").value = p.five ?? 0;
    $("weekVal").textContent = p.week == null ? "—" : p.week + "%";
    $("weekBar").value = p.week ?? 0;
  }
  // @end-full
}

if (typeof POLKA_PROFILE !== "undefined") paint(POLKA_PROFILE);
chrome.runtime.sendMessage({ type: "polka_profile" }).then(r => {
  if (r?.ok && r.profile) paint(r.profile);
}).catch(() => {});
