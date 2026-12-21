"use strict";
importScripts("local.js", "identity.js", "faces.js", "login_routes.js");

const BASE = "http://127.0.0.1:38746";

function postLocal(path, body, timeout = 4500) {
  return fetch(BASE + path, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({ binding: LOCAL_BINDING, ...body })
  });
}

// Render the local portrait once per worker wake. Chrome owns the text badge.
async function paintIcon() {
  if (typeof SwarmFaces === "undefined" || typeof OffscreenCanvas === "undefined") return;
  const rect = SwarmFaces.box(POLKA_PROFILE.mascot);
  if (!rect) return;
  const blob = await (await fetch(chrome.runtime.getURL(SwarmFaces.atlas))).blob();
  const bitmap = await createImageBitmap(blob, ...rect);
  const imageData = {};
  try {
    for (const size of [16, 24, 32, 48]) {
      const ctx = new OffscreenCanvas(size,size).getContext("2d");
      const k = size / Math.max(bitmap.width,bitmap.height);
      const w=bitmap.width*k, h=bitmap.height*k;
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(bitmap,(size-w)/2,(size-h)/2,w,h);
      imageData[size] = ctx.getImageData(0,0,size,size);
    }
    await chrome.action.setIcon({imageData});
  } finally { bitmap.close(); }
}
if (typeof POLKA_PROFILE !== "undefined") paintIcon().catch(() => {});

function paintToolbarBadge() {
  if (typeof POLKA_PROFILE === "undefined") return;
  const num = Array.from(POLKA_PROFILE.name || "")[0] || "";
  if (num) {
    chrome.action.setBadgeText({ text: num }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ color: POLKA_PROFILE.fg || "#141414" }).catch(() => {});
  }
  const title = `SwarmIt · ${POLKA_PROFILE.emoji || ""} ${POLKA_PROFILE.name || ""}`;
  chrome.action.setTitle({ title }).catch(() => {});
}
paintToolbarBadge();
function announce() {
  paintToolbarBadge();
  // A prepared folder is not proof of installation. Confirm contact even on a blank tab.
  postLocal("/profile", {}).then(r => r.body?.cancel()).catch(() => {});
  reportHealth(false);
}
let lastHealth = 0, previousError = "";
async function reportHealth(content) {
  if (!chrome.permissions || (content && Date.now()-lastHealth < 60000)) return;
  lastHealth = Date.now();
  try {
    const permissions = await chrome.permissions.contains({
      permissions:["storage","sidePanel","clipboardWrite"], origins:["http://127.0.0.1/*"]
    });
    const response = await postLocal("/health", {content,permissions,error:permissions?previousError:"permission"});
    previousError = response.ok ? "" : "receiver";
  } catch { previousError = "receiver"; }
}
chrome.runtime.onInstalled?.addListener(announce);
chrome.runtime.onStartup?.addListener(announce);

// @full-only
// Keep events in tab order. Only browser-issued numeric tab IDs leave the worker.
const queues = new Map();
function sendStatus(tab, state) {
  const prior = queues.get(tab) || Promise.resolve();
  const next = prior.then(() => postLocal("/chat_status", {tab, state}))
    .then(async r => {
      if (r.ok && (await r.json()).readNow && state!=="closed") {
        chrome.tabs.sendMessage(tab,{type:"swarm_read_quota"},{frameId:0}).catch(()=>{previousError="content";});
      }
      return {ok:r.ok};
    }).catch(() => ({ok:false}));
  queues.set(tab, next);
  next.then(() => { if (queues.get(tab) === next) queues.delete(tab); });
  return next;
}
// @end-full

// A login can continue in another document or on auth.openai.com. Keep only
// the selected row ID in the extension session, scoped to one tab and service.
const selectionKey = (tab, service) => `login:${tab}:${service}`;
chrome.tabs.onRemoved.addListener(tab => {
  chrome.storage.session.remove([selectionKey(tab, "github"), selectionKey(tab, "openai")]).catch(() => {});
  // @full-only
  sendStatus(tab, "closed");
  // @end-full
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !message || typeof message !== "object") return;
  const local = sender.url?.startsWith(chrome.runtime.getURL(""));
  const top = sender.frameId === 0 && Number.isInteger(sender.tab?.id);
  const chat = top && /^https:\/\/(?:chatgpt\.com|auth\.openai\.com)\//.test(sender.url || "");
  if (["polka_site_credentials", "polka_copy_site_credential", "polka_select_site_credential"].includes(message.type)) {
    if (!top || sender.documentLifecycle && sender.documentLifecycle !== "active") return;
    let page;
    try { page = new URL(sender.url); } catch { return; }
    if (page.protocol !== "https:" || page.port || page.username || page.password ||
        (sender.origin && sender.origin !== page.origin)) return;
    const paths = Object.hasOwn(POLKA_LOGIN_ROUTES, page.hostname) ? POLKA_LOGIN_ROUTES[page.hostname] : [];
    const login = paths.find(path => page.pathname === path || page.pathname.startsWith(path + "/"));
    const key = login && selectionKey(sender.tab.id, page.hostname === "github.com" ? "github" : "openai");
    if (message.type !== "polka_site_credentials" && (!Number.isSafeInteger(message.id) || message.id <= 0)) return;
    if (message.type === "polka_select_site_credential") {
      if (!key) return;
      chrome.storage.session.set({[key]: message.id}).then(() => respond({ok:true}), () => respond({ok:false}));
      return true;
    }
    // Send only the verified origin and, for known sign-in routes, the route prefix.
    const body = {url: page.origin + (login || "/")};
    if (message.type === "polka_copy_site_credential") {
      if (!(["login", "password"].includes(message.field) || (login && message.field === "totp"))) return;
      Object.assign(body, {id: message.id, field: message.field});
    }
    postLocal("/site_credentials", body).then(async response => {
      if (!response.ok) throw Error();
      const result = await response.json();
      if (key && result.entries) {
        const saved = await chrome.storage.session.get(key).catch(() => ({}));
        if (result.entries.some(entry => entry.id === saved[key])) result.selectedId = saved[key];
      }
      respond({status: "ready", ...result});
    }).catch(() => respond({status: "unavailable"}));
    return true;
  }
  if (message.type === "polka_login_totp") {
    if (!chat || sender.documentLifecycle && sender.documentLifecycle !== "active") return;
    let page;
    try { page = new URL(sender.url); } catch { return; }
    const paths = POLKA_LOGIN_ROUTES[page.hostname] || [];
    if (page.protocol !== "https:" || page.port || page.username || page.password ||
        !paths.some(path => page.pathname === path || page.pathname.startsWith(path + "/"))) return;
    // Ignore client-provided URLs and convey only the browser-verified origin and path.
    postLocal("/login_totp", {url: page.origin + page.pathname}).then(async response => {
      if (!response.ok) throw Error();
      respond(await response.json());
    }).catch(() => respond({status: "unavailable"}));
    return true;
  }
  if (message.type === "polka_profile") {
    if (!local && !chat && !(top && /^https:\/\/github\.com\//.test(sender.url || ""))) return;
    postLocal("/profile", {}).then(async r => {
      if (!r.ok) throw Error();
      const profile = await r.json();
      respond({ok:true, profile});
    }).catch(() => respond({ok:false}));
    return true;
  }
  // @full-only
  if (!chat) return;
  if (message.type === "polka_chat_status") {
    if (!["generating", "done", "idle", "limit", "login", "closed"].includes(message.state)) return;
    reportHealth(true);
    sendStatus(sender.tab.id, message.state).then(respond);
    return true;
  }
  if (message.type === "swarm_web_quota") {
    if (!/^https:\/\/chatgpt\.com\//.test(sender.url) ||
        /^https:\/\/chatgpt\.com\/(?:codex(?:[/?#]|$)|settings\/usage)/.test(sender.url) ||
        (sender.origin && sender.origin!=="https://chatgpt.com") ||
        (sender.documentLifecycle && sender.documentLifecycle!=="active")) return;
    const sample=message.sample;
    if (!sample || !["current","missing","login","switched","error","unavailable"].includes(sample.status)) return;
    const clean={status:sample.status};
    for (const key of ["short","week"]) {
      if (!sample[key]) continue;
      const {remaining,durationSeconds,resetAt}=sample[key];
      if (!Number.isFinite(remaining)||remaining<0||remaining>100||!Number.isInteger(durationSeconds)||
          (resetAt!=null && !Number.isSafeInteger(resetAt))) return;
      clean[key]={remaining,durationSeconds,resetAt};
    }
    postLocal("/web_limits",{sample:clean}).then(r=>respond({ok:r.ok})).catch(()=>{
      previousError="receiver";respond({ok:false});
    });
    return true;
  }
  if (message.type || !/^https:\/\/chatgpt\.com\/(?:codex\/)?settings\/usage\/?(?:\?[^#]*)?$/.test(sender.url || "")) return;
  const { five, week } = message;
  if ([five, week].some(v => v !== null && (!Number.isInteger(v) || v < 0 || v > 100)) || (five === null && week === null)) return;
  postLocal("/snapshot", { five, week })
    .then(async response => {
      if (!response.ok) throw Error();
      const config = await response.json();
      respond({ ok: true, reload: config.reload === true });
    })
    .catch(() => { respond({ ok: false }); });
  return true;
  // @end-full
});
