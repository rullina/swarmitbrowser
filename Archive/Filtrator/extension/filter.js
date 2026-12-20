(() => {
  "use strict";

  const isFunPay = FunPayProfiles.isFunPay(location.href);
  if (globalThis.filtratorStarted || (!isFunPay && !globalThis.filtratorManualStart)) return;
  globalThis.filtratorStarted = true;


  const tableSelector = ".showcase-table";
  const offerSelector = "a.tc-item";
  const filteredClass = "funpay-filters-rejected";
  const hideClass = "funpay-filters-hide";
  const dimClass = "funpay-filters-dim";

  // JavaScript's \b doesn't recognize Cyrillic word boundaries.
  const words = (pattern, flags = "u") =>
    new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, flags);

  const notShared = words(
    "не\\s*общ(?:ий|ая|ее)(?:\\s+(?:акк\\p{L}*|доступ|профиль))?|без\\s+общ(?:их|его)\\s+доступ\\p{L}*|(?:not|non)\\s+shared",
    "gu"
  );
  const notRental = words("не\\s+аренд\\p{L}*|без\\s+аренды|no\\s+rental|not\\s+(?:(?:a\\s+)?rental|for\\s+rent)", "gu");
  const rental = words(
    "аренд\\p{L}*|напрокат|прокат|сдам|сдаю|временн(?:ый|ого)\\s+(?:доступ|акк\\p{L}*)|rental|rent|lease|temporary access"
  );
  const shared = words(
    "общ(?:ий|ая|ее)(?!\\s+(?:гаранти\\p{L}*|цен\\p{L}*|числ\\p{L}*|сумм\\p{L}*|спис\\p{L}*))|общак|совместн\\p{L}*\\s+(?:доступ|акк\\p{L}*)|коллективн\\p{L}*\\s+(?:доступ|акк\\p{L}*)|семейн\\p{L}*|шарен\\p{L}*|шаред|(?:на|для)\\s+(?:двоих|троих|(?:нескольких|[2-9]|\\d{2,})\\s+(?:человек\\p{L}*|пользовател\\p{L}*))|shared|sharing"
  );
  const seat = words("слот\\p{L}*|инвайт\\p{L}*|invite|приглашение\\s+(?:в|к)\\s+(?:команду|рабоч\\p{L}*\\s+пространств\\p{L}*|workspace|business)|workspace\\s+seat");
  const personal = words(
    "личн(?:ый|ого|ому|ым|ом)|персональн(?:ый|ого|ому|ым|ом)|индивидуальн(?:ый|ого|ому|ым|ом)|приватн(?:ый|ого|ому|ым|ом)|в\\s+одни\\s+руки|(?:только|лично)\\s+(?:ваш|твой|для\\s+вас|для\\s+тебя)|personal|private\\s+account"
  );
  const buyerAccount = words(
    "на\\s+(?:ваш|твой|свой)\\s+(?:личный\\s+)?(?:акк(?:аунт)?|профиль)|акк(?:аунт)?\\s+(?:\\p{L}+\\s+){0,3}на\\s+(?:вашу|твою)\\s+(?:электронную\\s+)?почту|(?:your|own)\\s+(?:personal\\s+)?account"
  );
  const accountControl = words(
    "новый\\s+(?:чистый\\s+)?(?:акк(?:аунт)?|профиль)|(?:акк(?:аунт)?|профиль)\\s+(?:plus\\s+|chat\\s*gpt\\s+)?(?:с\\s+)?почт\\p{L}*|(?:личная|родная)\\s+почта|почта\\s+в\\s+комплекте|почта\\s+пароль|доступ\\s+к\\s+почте|полн\\p{L}*\\s+доступ\\s+с\\s+почтой|смен\\p{L}*\\s+(?:данных|почты|пароля)|(?:access\\s+to\\s+(?:the\\s+)?email|new\\s+account)"
  );

  const number = "(?:\\d+(?:\\s+\\d+)?|один|одна|одно|два|две|три|one|two|three)";
  const shortUnit = "(?:секунд\\p{L}*|минут\\p{L}*|час(?:а|ов)?|мин|ч|seconds?|minutes?|hours?|hrs?|mins?|h)";
  const longUnit = "(?:дн(?:я|ей)|день|сут(?:ки|ок)|недел\\p{L}*|месяц\\p{L}*|год\\p{L}*|лет|д|мес|days?|weeks?|months?|years?)";
  const shortDuration = `${number}\\s*${shortUnit}`;
  const duration = `${number}\\s*(?:${shortUnit}|${longUnit})`;
  const durationWithContext = `${duration}(?:\\s+${duration})?`;
  const connector = "(?:(?:на|до|за|от|в|течение|по|for|up|to|within)\\s+){0,3}";
  const warranty = "(?:гаранти\\p{L}*|гарантируем|warranty|guarantee)";
  const otherTiming = "(?:автовыдач\\p{L}*|выдач\\p{L}*|доставк\\p{L}*|отлежк\\p{L}*|лимит\\p{L}*|активаци\\p{L}*|delivery)";
  const timedWarranty = words(
    `${warranty}(?:\\s*\\|\\s*|\\s+)(?:(?:доступа|замены|работы)\\s+)?${connector}${durationWithContext}|${durationWithContext}\\s+${warranty}`,
    "gu"
  );
  const timedOther = words(
    `${otherTiming}\\s+${connector}${durationWithContext}|${durationWithContext}\\s+(?:на\\s+)?(?:выдачу|доставку|активацию|отлежки)`,
    "gu"
  );
  const subscriptionTiming = words(
    `(?:подписк\\p{L}*|subscription)\\s+${connector}${durationWithContext}|${durationWithContext}\\s+(?:подписки|subscription)`,
    "gu"
  );
  const veryShortUse = words(shortDuration);
  const accessPeriod = words(
    `(?:срок\\s+)?доступ(?:а)?\\s+(?:только\\s+)?(?:на|до)\\s+${duration}|${duration}\\s+(?:временного\\s+)?доступа|access\\s+(?:for|only\\s+for)\\s+${duration}`
  );

  const lookalikes = { a: "а", b: "в", c: "с", e: "е", h: "н", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у" };

  function normalize(text, preserveClauses = false) {
    return text.normalize("NFKC")
      .toLowerCase()
      .replaceAll("ё", "е")
      .replace(/[\p{Cf}\uFE0E\uFE0F]/gu, "")
      .replace(/\p{L}+/gu, (word) => /\p{Script=Cyrillic}/u.test(word)
        ? word.replace(/[abcehkmoptxy]/g, (letter) => lookalikes[letter])
        : word)
      .replace(/[|•┃│;]/gu, preserveClauses ? " | " : " ")
      .replace(/[^\p{L}\p{N}|]+/gu, " ")
      .trim();
  }

  function inspectOffer(title, text, offerType) {
    const withoutSharedDisclaimer = text.replace(notShared, " ");
    const withoutNegations = withoutSharedDisclaimer.replace(notRental, " ");
    if (rental.test(normalize(offerType)) || rental.test(withoutNegations) ||
        shared.test(withoutNegations) || seat.test(text)) {
      return { restricted: true, personal: false };
    }

    const ownership = accountControl.test(text) || buyerAccount.test(text);
    const offerTiming = normalize(title, true)
      .replace(timedWarranty, " ")
      .replace(timedOther, " ")
      .replace(subscriptionTiming, " ");
    if (veryShortUse.test(offerTiming) || (!ownership && accessPeriod.test(offerTiming))) {
      return { restricted: true, personal: false };
    }

    return { restricted: false, personal: ownership || personal.test(text) || withoutSharedDisclaimer !== text };
  }

  function compileProfile(profile) {
    const include = profile.include.map((phrase) => normalize(phrase));
    const exclude = profile.exclude.map((phrase) => normalize(phrase));
    return ({ text, plan, restricted, personal }) => {
      if (profile.base === "personal" && !personal) return false;
      if (profile.base === "noRentalOrShared" && restricted) return false;
      if (profile.plans.length && !profile.plans.includes(plan)) return false;
      if (exclude.some((phrase) => text.includes(phrase))) return false;
      if (!include.length) return true;
      return profile.match === "any"
        ? include.some((phrase) => text.includes(phrase))
        : include.every((phrase) => text.includes(phrase));
    };
  }

  if (!isFunPay) {
    startWebFilter();
    return;
  }

  const updateQuickPanel = mountFiltratorQuickPanel("funpay");
  const panel = document.createElement("div");
  panel.className = "funpay-filters-panel";
  panel.innerHTML = `
    <div class="funpay-filters-controls">
      <label>
        <span>Фильтр ChatGPT</span>
        <select class="funpay-filters-profile" aria-label="Профиль фильтра"></select>
      </label>
      <label class="funpay-filters-display">
        <span>Неподходящие лоты</span>
        <select aria-label="Вид неподходящих лотов">
          <option value="dim">Затемнять</option>
          <option value="hide">Скрывать</option>
        </select>
      </label>
      <button type="button" aria-pressed="true">Фильтр включён</button>
    </div>
    <div class="funpay-filters-summary" aria-live="polite">
      <span class="funpay-filters-kept"></span>
      <span class="funpay-filters-rejected-count"></span>
    </div>`;

  const profileSelect = panel.querySelector(".funpay-filters-profile");
  const displaySelect = panel.querySelector(".funpay-filters-display select");
  const toggle = panel.querySelector("button");
  const keptLabel = panel.querySelector(".funpay-filters-kept");
  const rejectedLabel = panel.querySelector(".funpay-filters-rejected-count");
  const offerData = new WeakMap();
  let settings;
  let matchesProfile;
  let stats = null;

  function updateLabel(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function filterOffers() {
    const table = document.querySelector(tableSelector);
    if (!table || !settings) return;
    if (panel.nextElementSibling !== table) table.before(panel);

    table.classList.toggle(hideClass, settings.enabled && settings.display === "hide");
    table.classList.toggle(dimClass, settings.enabled && settings.display === "dim");

    let kept = 0;
    let rejected = 0;
    for (const offer of table.querySelectorAll(offerSelector)) {
      let filtered = false;
      if (settings.enabled) {
        const title = offer.querySelector(".tc-desc-text")?.textContent ?? "";
        const type = offer.getAttribute("data-f-type2") ?? "";
        const plan = offer.getAttribute("data-f-type") ?? "";
        let data = offerData.get(offer);
        if (!data || data.title !== title || data.type !== type || data.plan !== plan) {
          const text = normalize(title);
          data = { title, type, plan, text, ...inspectOffer(title, text, type) };
          offerData.set(offer, data);
        }
        filtered = !matchesProfile(data);
      }
      offer.classList.toggle(filteredClass, filtered);
      if (offer.matches(".hidden, .lazyload-hidden, [hidden]") || offer.style.display === "none") continue;
      if (filtered) rejected++;
      else kept++;
    }

    updateLabel(keptLabel, settings.enabled ? `Подходят · ${kept}` : `В выдаче · ${kept}`);
    const treatment = settings.display === "hide" ? "Скрыто" : "Затемнено";
    updateLabel(rejectedLabel, settings.enabled ? `${treatment} · ${rejected}` : "");

    const next = { kept, rejected, enabled: settings.enabled, display: settings.display };
    if (Object.keys(next).some((key) => next[key] !== stats?.[key])) {
      stats = next;
      chrome.runtime.sendMessage({ type: "funpay:stats", stats }).catch(() => {});
    }
  }

  let loadVersion = 0;
  async function loadSettings() {
    const version = ++loadVersion;
    const state = await FunPayProfiles.read("funpay");
    if (version !== loadVersion) return;

    settings = state;
    updateQuickPanel(state);
    matchesProfile = compileProfile(state.active);
    profileSelect.replaceChildren(...state.profiles.map(({ id, name }) => new Option(name, id)));
    profileSelect.value = state.active.id;
    displaySelect.value = state.display;
    toggle.setAttribute("aria-pressed", String(state.enabled));
    toggle.textContent = state.enabled ? "Фильтр включён" : "Фильтр выключен";
    filterOffers();
  }

  profileSelect.addEventListener("change", () => chrome.storage.local.set({ funpaySelectedId: profileSelect.value }));
  displaySelect.addEventListener("change", () => chrome.storage.local.set({ funpayDisplay: displaySelect.value }));
  toggle.addEventListener("click", () => chrome.storage.local.set({ funpayEnabled: !settings.enabled }));

  let framePending = false;
  const observer = new MutationObserver((records) => {
    if (framePending || records.every((record) => panel.contains(record.target))) return;
    framePending = true;
    requestAnimationFrame(() => {
      framePending = false;
      filterOffers();
    });
  });
  observer.observe(document.querySelector(".showcase") ?? document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class", "style", "hidden", "data-f-type2", "data-f-type"]
  });

  FunPayProfiles.watchSettings(loadSettings);
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message.type === "funpay:get-stats") respond(stats);
  });
  loadSettings();
  function startWebFilter() {
    const updateQuickPanel = mountFiltratorQuickPanel("web");
    const dimmed = "filtrator-web-dim";
    const hidden = "filtrator-web-hide";
    const cardSelector = ".product-card, .listing-card, .search-result, .job-card, [data-product-id]";
    const listSelector = "[role=main] article, main article, article, main [role=listitem], main li, main tr:has(td), [role=listitem]";
    let state;
    let matches;
    let stats = null;
    let previous = new Set();
    let revision = 0;
    let pending = false;

    function findBlocks(profile) {
      if (!profile) return [];
      let nodes = document.querySelectorAll(profile.selector || cardSelector);
      if (!profile.selector && !nodes.length) nodes = document.querySelectorAll(listSelector);
      const candidates = new Set([...nodes].filter((node) => node instanceof HTMLElement &&
        !["BODY", "HTML", "SCRIPT", "STYLE", "HEAD"].includes(node.tagName)));
      return [...candidates].filter((node) => {
        for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
          if (candidates.has(parent)) return false;
        }
        return true;
      });
    }

    function apply() {
      if (!state) return;
      const blocks = new Set(findBlocks(state.active));
      for (const block of previous) {
        if (!blocks.has(block)) block.classList.remove(dimmed, hidden);
      }

      let kept = 0;
      let rejected = 0;
      for (const block of blocks) {
        const filtered = state.enabled && !matches({ text: normalize(block.textContent) });
        block.classList.toggle(dimmed, filtered && state.display === "dim");
        block.classList.toggle(hidden, filtered && state.display === "hide");
        if (filtered) rejected++;
        else kept++;
      }
      previous = blocks;
      const next = { kept, rejected, enabled: state.enabled, display: state.display };
      if (Object.keys(next).some((key) => next[key] !== stats?.[key])) {
        stats = next;
        chrome.runtime.sendMessage({ type: "funpay:stats", stats }).catch(() => {});
      }
    }

    async function refresh() {
      const version = ++revision;
      const loaded = await FunPayProfiles.read("web");
      if (version !== revision) return;
      state = loaded;
      updateQuickPanel(state);
      matches = state.active ? compileProfile(state.active) : null;
      apply();
    }

    const webObserver = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        apply();
      });
    });
    webObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
    FunPayProfiles.watchSettings(refresh);
    chrome.runtime.onMessage.addListener((message, _sender, respond) => {
      if (message.type === "funpay:get-stats") respond(stats ?? { loading: true });
    });
    refresh();
  }
})();
