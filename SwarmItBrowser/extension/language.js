"use strict";
const extensionEnglish = /^en(?:-|$)/i.test(globalThis.chrome?.i18n?.getUILanguage?.() || "");
function extText(english, original) {
  return extensionEnglish ? english : original;
}

// Translate marked labels before loading the profile. Link icons precede the text.
if (extensionEnglish) {
  document.documentElement.lang = "en";
  for (const el of document.querySelectorAll("[data-en]")) {
    el.lastChild.nodeValue = el.dataset.en;
  }
  for (const el of document.querySelectorAll("[data-en-aria]")) {
    el.setAttribute("aria-label", el.dataset.enAria);
  }
}
