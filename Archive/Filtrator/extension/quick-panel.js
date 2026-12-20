"use strict";

globalThis.mountFiltratorQuickPanel ??= function (scope) {
  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "closed" });
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    :host {
      all: initial; position: fixed; z-index: 2147483646; top: 14px; right: 14px;
      font: 14px/1.45 system-ui, sans-serif; color: #221a39;
    }
    :host([hidden]) { display: none !important; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button, input, select { font: inherit; color: inherit; }
    button, select { cursor: pointer; }
    button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid #6d4be0; outline-offset: 2px; }
    .launcher {
      border: 1px solid #7458ea; border-radius: 11px; padding: 7px 11px;
      display: flex; align-items: center; gap: 8px; margin-left: auto;
      color: white; background: #5236c4; font-weight: 650; box-shadow: 0 3px 15px #24174436;
    }
    .logo { display: grid; gap: 3px; justify-items: center; }
    .logo i { display: block; background: white; height: 2px; border-radius: 3px; width: 15px; }
    .logo i:nth-child(2) { width: 11px; }
    .logo i:nth-child(3) { width: 6px; background: #b9f1d2; }
    .panel {
      width: min(300px, calc(100vw - 28px)); margin-top: 8px; padding: 12px;
      background: #fcfaff; border: 1px solid #e8def9; border-radius: 12px; box-shadow: 0 12px 36px #24174436;
      max-height: calc(100vh - 66px); overflow: auto;
    }
    .name { margin: 0 0 6px; font-weight: 700; overflow-wrap: anywhere; }
    form { display: flex; align-items: center; gap: 5px; margin-top: 4px; }
    input {
      border: 1px solid #dbd2eb; background: #fff; border-radius: 7px; padding: 5px 7px; width: 100%; min-width: 0;
    }
    .add { border: 0; border-radius: 7px; padding: 6px 8px; background: #eee7ff; color: #3d258d; font-weight: 650; }
    .phrases { display: flex; flex-wrap: wrap; gap: 4px; list-style: none; padding: 0; margin: 7px 0; }
    .phrases:empty { display: none; }
    .phrases button {
      border: 0; border-radius: 7px; padding: 4px 6px; background: #f0ebf8; font-size: 13px; overflow-wrap: anywhere;
    }
    .phrases button:hover, .add:hover { background: #e3d8fb; }
    .muted { color: #645875; font-size: 12px; }
    .display { padding-top: 7px; margin-top: 8px; border-top: 1px solid #e8def9; display: flex; justify-content: space-between; align-items: center; gap: 5px; }
    select { border: 1px solid #dbd2eb; border-radius: 6px; background: white; padding: 3px 4px; }
    .message { margin: 5px 0 0; color: #72406f; font-size: 12px; }
  `);
  shadow.adoptedStyleSheets = [styles];

  const root = document.createElement("div");
  root.innerHTML = `
    <button class="launcher" type="button" aria-expanded="false" aria-controls="quick-rules">
      <span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>Фильтратор
    </button>
    <section class="panel" id="quick-rules" aria-label="Быстрые правила" hidden>
      <p class="name"></p>
      <label class="muted" for="exclude-phrase">Исключить блоки с фразой</label>
      <form>
        <input id="exclude-phrase" placeholder="Например, реклама" maxlength="100" required>
        <button type="submit" class="add">Добавить</button>
      </form>
      <ul class="phrases"></ul>
      <label class="display"><span>Неподходящие</span>
        <select aria-label="Вид неподходящих блоков"><option value="dim">Затемнять</option><option value="hide">Скрывать</option></select>
      </label>
      <p class="message" role="status" hidden></p>
    </section>`;
  shadow.append(root);

  const launcher = shadow.querySelector(".launcher");
  const panel = shadow.querySelector(".panel");
  const form = shadow.querySelector("form");
  const input = shadow.querySelector("input");
  const list = shadow.querySelector(".phrases");
  const notice = shadow.querySelector(".message");
  const display = shadow.querySelector("select");
  let state;

  function showNotice(message = "") {
    notice.textContent = message;
    notice.hidden = !message;
  }

  async function changeExclusions(change) {
    try {
      await FunPayProfiles.updateExclusions(scope, change);
      showNotice();
      return true;
    } catch (error) {
      showNotice(error.message);
      return false;
    }
  }

  function render(current) {
    state = current;
    host.hidden = !state.active;
    if (!state.active) return;

    shadow.querySelector(".name").textContent = state.active.name;
    display.value = state.display;
    list.replaceChildren(...state.active.exclude.map((phrase) => {
      const row = document.createElement("li");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = `${phrase} ×`;
      remove.setAttribute("aria-label", `Убрать из исключений: ${phrase}`);
      remove.addEventListener("click", () => changeExclusions((phrases) => phrases.filter((item) => item !== phrase)));
      row.append(remove);
      return row;
    }));
  }

  launcher.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    launcher.setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) input.focus();
  });
  shadow.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  });
  display.addEventListener("change", () => chrome.storage.local.set({ funpayDisplay: display.value }));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const phrase = input.value.trim();
    if (await changeExclusions((phrases) => [...phrases, phrase])) input.value = "";
  });

  host.hidden = true;
  document.body.append(host);
  return render;
};
