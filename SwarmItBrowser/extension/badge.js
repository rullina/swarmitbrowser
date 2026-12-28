"use strict";
(() => {
  if (window !== window.top) return;
  if (typeof POLKA_PROFILE === "undefined") return;

  const english = /^en(?:-|$)/i.test(globalThis.chrome?.i18n?.getUILanguage?.() || "");
  const hint = english ? " · Drag to move or click to collapse" : " · Перетащи или нажми чтобы свернуть";
  const collapse = english ? "Collapse" : "Свернуть";
  let profile = { ...POLKA_PROFILE };
  let pillHidden = false;
  let collapsed = false;
  let titlePrefix = "";

  function makePrefix(p) {
    const num = p.character?.[0] || "";
    const em = p.emoji || "";
    return [em, num].filter(Boolean).join("") + " ";
  }

  function applyTitlePrefix() {
    if (!document.title) return;
    const next = makePrefix(profile);
    if (!next.trim()) return;
    if (titlePrefix && document.title.startsWith(titlePrefix)) {
      if (titlePrefix === next) return;
      document.title = next + document.title.slice(titlePrefix.length);
    } else if (!document.title.startsWith(next)) {
      document.title = next + document.title;
    }
    titlePrefix = next;
  }

  // Keep prefix even when SPAs (ChatGPT, GitHub) update document.title
  const titleObs = new MutationObserver(applyTitlePrefix);
  function watchTitle() {
    applyTitlePrefix();
    const head = document.querySelector("head");
    if (head) titleObs.observe(head, { childList: true, subtree: true, characterData: true });
  }
  watchTitle();

  // Floating pill rendered in isolated Shadow DOM (zero CSS collision)
  const HOST_ID = "__polka_identity_pill__";
  let hostEl = null;
  let shadow = null;

  function renderPill() {
    if (pillHidden || !document.documentElement) {
      if (hostEl) hostEl.remove();
      hostEl = null;
      return;
    }
    if (!hostEl) {
      hostEl = document.createElement("div");
      hostEl.id = HOST_ID;
      hostEl.style.cssText = "all:initial;position:fixed;top:8px;right:12px;z-index:2147483646;pointer-events:none;";
      shadow = hostEl.attachShadow({ mode: "closed" });
      document.documentElement.appendChild(hostEl);
    }
    const color = profile.color || "#1fa376";
    const bg = profile.bg || "#e6f7f1";
    const fg = profile.fg || "#0f6346";
    const num = profile.character?.[0] || "";

    shadow.innerHTML = `
      <style>
        .pill{
          pointer-events:auto;
          display:inline-flex;align-items:center;gap:6px;
          height:28px;padding:${collapsed ? "0 8px" : "0 10px 0 6px"};
          border-radius:999px;
          background:${bg};color:${fg};
          border:1.5px solid ${color};
          box-shadow:0 3px 12px rgba(0,0,0,.14);
          font:600 12px/1 "Segoe UI",system-ui,sans-serif;
          letter-spacing:-.1px;
          cursor:grab;user-select:none;
          opacity:.94;transition:opacity .15s,transform .15s;
          max-width:260px;white-space:nowrap;
        }
        .pill:hover{opacity:1;transform:translateY(-1px)}
        .num{
          display:inline-flex;align-items:center;justify-content:center;
          min-width:20px;height:20px;padding:0 5px;border-radius:999px;
          background:${color};color:#fff;font-size:11px;font-weight:700;
        }
        .txt{overflow:hidden;text-overflow:ellipsis;max-width:155px}
        .em{font-size:14px;line-height:1}
        .x{
          border:0;background:transparent;color:${fg};opacity:.6;
          cursor:pointer;font-size:13px;padding:0 0 0 2px;line-height:1;
        }
        .x:hover{opacity:1}
      </style>
      <div class="pill" title="${(profile.mascot_name || "") + hint}">
        <span class="em">${profile.emoji || "🐾"}</span>
        ${collapsed ? `<span class="num">${num || "•"}</span>` : `<span class="num">${num || "•"}</span><span class="txt">${escapeHtml(profile.name || "")}</span><button class="x" aria-label="${collapse}" title="${collapse}">–</button>`}
      </div>`;

    const pill = shadow.querySelector(".pill");
    const closeBtn = shadow.querySelector(".x");
    if (closeBtn) {
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        collapsed = true;
        renderPill();
      });
    }
    if (collapsed) {
      pill.addEventListener("click", (e) => {
        if (moved) return;
        e.stopPropagation();
        collapsed = false;
        renderPill();
      });
    }

    // Draggable
    let moved = false;
    pill.addEventListener("mousedown", (e) => {
      if (e.target === closeBtn) return;
      moved = false;
      const sx = e.clientX, sy = e.clientY;
      const rect = hostEl.getBoundingClientRect();
      const ox = rect.left, oy = rect.top;
      pill.style.cursor = "grabbing";
      const onMove = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        hostEl.style.left = Math.max(4, Math.min(window.innerWidth - 40, ox + dx)) + "px";
        hostEl.style.top = Math.max(4, Math.min(window.innerHeight - 36, oy + dy)) + "px";
        hostEl.style.right = "auto";
      };
      const onUp = () => {
        pill.style.cursor = "grab";
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  chrome.storage?.local.get(["pillHidden"], (res) => {
    pillHidden = !!res?.pillHidden;
    renderPill();
  });
  chrome.storage?.onChanged.addListener((changes) => {
    if (changes.pillHidden) {
      pillHidden = !!changes.pillHidden.newValue;
      renderPill();
    }
  });

  // Fetch freshest profile name/color/mascot from local Polka if running
  chrome.runtime.sendMessage({ type: "polka_profile" }).then((reply) => {
    if (reply?.ok && reply.profile) {
      profile = { ...profile, ...reply.profile };
      applyTitlePrefix();
      renderPill();
    }
  }).catch(() => {});
})();
