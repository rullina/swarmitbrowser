"use strict";

const list = document.getElementById("demo-list");
const summary = document.getElementById("demo-stat");

for (const radio of document.querySelectorAll('input[name="demo-mode"]')) {
  radio.addEventListener("change", () => {
    list.dataset.mode = radio.value;
    summary.textContent = radio.value === "hide" ? "1 подходит · 2 скрыты" : "1 подходит · 2 затемнены";
  });
}
