"use strict";

globalThis.FunPayProfiles ??= (() => {
  const plans = {
    "без подписки": "Без подписки",
    go: "Go",
    plus: "Plus",
    pro: "Pro",
    business: "Business",
    trial: "Trial"
  };
  const modes = {
    personal: "Только личные аккаунты",
    noRentalOrShared: "Без явной аренды и общего доступа",
    all: "Все типы лотов"
  };
  const builtIn = [
    { id: "personal", name: "Личные аккаунты", base: "personal", plans: [] },
    { id: "personal-plus", name: "Личные · Plus", base: "personal", plans: ["plus"] },
    { id: "personal-pro", name: "Личные · Pro", base: "personal", plans: ["pro"] }
  ].map((profile) => ({ ...profile, scope: "funpay", selector: "", include: [], match: "all", exclude: [] }));

  function validateList(value, label) {
    if (!Array.isArray(value) || value.length > 30 ||
        value.some((item) => typeof item !== "string" || !/[\p{L}\p{N}]/u.test(item.normalize("NFKC")) || item.trim().length > 100)) {
      throw new Error(`Поле ${label} должно быть списком из 0–30 непустых строк длиной до 100 символов.`);
    }
    return [...new Set(value.map((item) => item.trim()))];
  }

  function validate(profile) {
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
      throw new Error("Вставьте один объект JSON с правилами профиля.");
    }

    const fields = ["name", "scope", "selector", "base", "plans", "include", "match", "exclude"];
    const unknown = Object.keys(profile).find((field) => !fields.includes(field));
    if (unknown) throw new Error(`Неизвестное поле «${unknown}».`);
    if (typeof profile.name !== "string" || !profile.name.trim() || profile.name.trim().length > 48) {
      throw new Error("Введите название профиля длиной от 1 до 48 символов.");
    }
    if (!["web", "funpay"].includes(profile.scope)) throw new Error("Поле scope принимает web или funpay.");
    if (typeof profile.base !== "string" || !Object.hasOwn(modes, profile.base)) {
      throw new Error("Выберите допустимый тип лотов (base).");
    }
    if (!["all", "any"].includes(profile.match)) throw new Error("Поле match принимает all или any.");

    const selectedPlans = validateList(profile.plans, "plans");
    if (selectedPlans.some((plan) => !Object.hasOwn(plans, plan))) {
      throw new Error("В поле plans указан неизвестный тариф. Используйте значения из шаблона промпта.");
    }

    if (typeof profile.selector !== "string" || profile.selector.length > 300) {
      throw new Error("В поле selector нужен CSS-селектор до 300 символов или пустая строка.");
    }
    if (profile.scope === "web") {
      if (profile.base !== "all" || selectedPlans.length) {
        throw new Error("Для других сайтов укажите base: all и пустой список plans.");
      }
      if (profile.selector.trim()) {
        try {
          document.createDocumentFragment().querySelector(profile.selector);
        } catch {
          throw new Error("Поле selector содержит неверный CSS-селектор.");
        }
      }
    } else if (profile.selector.trim()) {
      throw new Error("Для FunPay оставьте поле selector пустым.");
    }

    return {
      name: profile.name.trim(),
      scope: profile.scope,
      selector: profile.selector.trim(),
      base: profile.base,
      plans: selectedPlans,
      include: validateList(profile.include, "include"),
      match: profile.match,
      exclude: validateList(profile.exclude, "exclude")
    };
  }

  async function read(scope) {
    const stored = await chrome.storage.local.get({
      funpayEnabled: true,
      funpaySelectedId: "personal",
      funpayWebId: "",
      funpayDisplay: "dim",
      funpayCustomProfiles: []
    });
    const custom = stored.funpayCustomProfiles;
    const profiles = [...builtIn, ...custom].filter((profile) => profile.scope === scope);
    const selectedId = stored[selectionKey(scope)];
    return {
      enabled: stored.funpayEnabled,
      display: stored.funpayDisplay,
      profiles,
      custom,
      active: profiles.find((profile) => profile.id === selectedId) ?? profiles[0] ?? null
    };
  }

  function selectionKey(scope) {
    return scope === "funpay" ? "funpaySelectedId" : "funpayWebId";
  }

  function isFunPay(url) {
    return /^https:\/\/funpay\.com\/(?:en\/)?lots\/1355\/?(?:[?#]|$)/.test(url ?? "");
  }

  function watchSettings(callback) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && Object.keys(changes).some((key) => key.startsWith("funpay"))) callback();
    });
  }

  async function updateExclusions(scope, change) {
    const state = await read(scope);
    if (!state.active) throw new Error("Сначала выберите профиль.");
    const { id, ...profile } = state.active;
    const updated = validate({ ...profile, exclude: change(profile.exclude) });
    const custom = [...state.custom];
    const index = custom.findIndex((item) => item.id === id);
    const updatedId = index < 0 ? crypto.randomUUID() : id;
    if (index < 0) custom.push({ ...updated, name: `${updated.name.slice(0, 43)} · мой`, id: updatedId });
    else custom[index] = { ...updated, id: updatedId };
    await chrome.storage.local.set({
      funpayCustomProfiles: custom,
      [selectionKey(scope)]: updatedId
    });
  }

  return { plans, modes, validate, read, selectionKey, isFunPay, watchSettings, updateExclusions };
})();
