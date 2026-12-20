/* Cute Google-Sheets-style mascot SVGs + proxy country flags (pure inline SVG, zero external assets). */
(function (root) {
  "use strict";

  const MASCOT_SVGS = {
    axolotl: (c) => `
      <g>
        <path d="M9 17c-4-2-5-1-6 1m6 3c-4-1-5 1-5 3m6 2c-3 1-4 3-3 5" stroke="#f06292" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <path d="M39 17c4-2 5-1 6 1m-6 3c4-1 5 1 5 3m-6 2c3 1 4 3 3 5" stroke="#f06292" stroke-width="2.4" stroke-linecap="round" fill="none"/>
        <ellipse cx="24" cy="26" rx="15" ry="13" fill="#ffc4d6" stroke="#c8537c" stroke-width="1.6"/>
        <circle cx="18.5" cy="24" r="2.1" fill="#2d2026"/><circle cx="29.5" cy="24" r="2.1" fill="#2d2026"/>
        <circle cx="19.2" cy="23.2" r="0.7" fill="#fff"/><circle cx="30.2" cy="23.2" r="0.7" fill="#fff"/>
        <path d="M19 30q5 4 10 0" stroke="#9e355b" stroke-width="1.8" stroke-linecap="round" fill="none"/>
        <ellipse cx="14.5" cy="28" rx="2.3" ry="1.3" fill="#f48fb1" opacity=".7"/>
        <ellipse cx="33.5" cy="28" rx="2.3" ry="1.3" fill="#f48fb1" opacity=".7"/>
        <path d="M17 14q7-6 14 0" fill="${c}" stroke="#222" stroke-width="1.3"/>
        <rect x="14" y="13.5" width="20" height="3" rx="1.5" fill="${c}" stroke="#222" stroke-width="1.2"/>
      </g>`,
    bunny: (c) => `
      <g>
        <ellipse cx="16.5" cy="12" rx="4.5" ry="10" transform="rotate(-10 16.5 12)" fill="#fff" stroke="#7d7280" stroke-width="1.6"/>
        <ellipse cx="16.5" cy="12.5" rx="2" ry="6.5" transform="rotate(-10 16.5 12.5)" fill="#f8bbd0"/>
        <ellipse cx="31.5" cy="12" rx="4.5" ry="10" transform="rotate(10 31.5 12)" fill="#fff" stroke="#7d7280" stroke-width="1.6"/>
        <ellipse cx="31.5" cy="12.5" rx="2" ry="6.5" transform="rotate(10 31.5 12.5)" fill="#f8bbd0"/>
        <ellipse cx="24" cy="29" rx="14" ry="12" fill="#fff" stroke="#7d7280" stroke-width="1.6"/>
        <circle cx="19" cy="27" r="2.1" fill="#2d2430"/><circle cx="29" cy="27" r="2.1" fill="#2d2430"/>
        <circle cx="24" cy="30.5" r="1.8" fill="#f48fb1"/>
        <path d="M21 33.5q3 2 3-1 0 3 3 1" stroke="#615263" stroke-width="1.4" stroke-linecap="round" fill="none"/>
        <path d="M19 19q5-4 10 0l-1 2.5H20z" fill="${c}" stroke="#222" stroke-width="1.2"/>
      </g>`,
    capybara: (c) => `
      <g>
        <circle cx="13" cy="17" r="4" fill="#9a6b48" stroke="#573923" stroke-width="1.5"/>
        <circle cx="35" cy="17" r="4" fill="#9a6b48" stroke="#573923" stroke-width="1.5"/>
        <rect x="9" y="16" width="30" height="23" rx="11.5" fill="#b78358" stroke="#573923" stroke-width="1.6"/>
        <ellipse cx="24" cy="30" rx="9" ry="6.5" fill="#8f613d"/>
        <line x1="15.5" y1="24" x2="20" y2="24" stroke="#2e1e12" stroke-width="2" stroke-linecap="round"/>
        <line x1="28" y1="24" x2="32.5" y2="24" stroke="#2e1e12" stroke-width="2" stroke-linecap="round"/>
        <circle cx="21" cy="29" r="1.4" fill="#2e1e12"/><circle cx="27" cy="29" r="1.4" fill="#2e1e12"/>
        <path d="M24 30.5v2.5m-3 0q3 2.5 6 0" stroke="#2e1e12" stroke-width="1.4" stroke-linecap="round" fill="none"/>
        <circle cx="24" cy="12" r="5" fill="#ff9800" stroke="#b25900" stroke-width="1.3"/>
        <path d="M24 7c1-2 3-2 4-1-1 2-3 2-4 1z" fill="#43a047"/>
        <circle cx="24" cy="12" r="0.8" fill="${c}" opacity=".0"/>
      </g>`,
    frog: (c) => `
      <g>
        <circle cx="15" cy="16" r="6" fill="#7bd368" stroke="#356e28" stroke-width="1.6"/>
        <circle cx="33" cy="16" r="6" fill="#7bd368" stroke="#356e28" stroke-width="1.6"/>
        <ellipse cx="24" cy="27" rx="15" ry="12" fill="#84db71" stroke="#356e28" stroke-width="1.6"/>
        <circle cx="15" cy="16" r="2.7" fill="#fff"/><circle cx="33" cy="16" r="2.7" fill="#fff"/>
        <circle cx="15.4" cy="16" r="1.4" fill="#1b2b17"/><circle cx="33.4" cy="16" r="1.4" fill="#1b2b17"/>
        <ellipse cx="14" cy="28" rx="2.7" ry="1.6" fill="#f58fa2" opacity=".75"/>
        <ellipse cx="34" cy="28" rx="2.7" ry="1.6" fill="#f58fa2" opacity=".75"/>
        <path d="M16 30q8 5.5 16 0" stroke="#2b5920" stroke-width="1.8" stroke-linecap="round" fill="none"/>
        <path d="M17 12q7-8 14 0z" fill="${c}" stroke="#222" stroke-width="1.2"/>
        <circle cx="22" cy="9.5" r="1.3" fill="#fff"/><circle cx="27" cy="10.2" r="1" fill="#fff"/>
      </g>`,
    duck: (c) => `
      <g>
        <ellipse cx="24" cy="26" rx="14.5" ry="13.5" fill="#ffe156" stroke="#b58d12" stroke-width="1.6"/>
        <path d="M21 12c1-4 4-4 3 0 2-3 5-2 2 1" fill="#ffe156" stroke="#b58d12" stroke-width="1.3"/>
        <rect x="12" y="21" width="10" height="6" rx="2.5" fill="#222" stroke="#111" stroke-width="1"/>
        <rect x="26" y="21" width="10" height="6" rx="2.5" fill="#222" stroke="#111" stroke-width="1"/>
        <line x1="22" y1="23.5" x2="26" y2="23.5" stroke="#111" stroke-width="1.8"/>
        <line x1="14" y1="23" x2="17" y2="23" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>
        <line x1="28" y1="23" x2="31" y2="23" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>
        <ellipse cx="24" cy="31" rx="7.5" ry="3.8" fill="#ff922b" stroke="#b35300" stroke-width="1.4"/>
        <path d="M18 31q6 2 12 0" stroke="#b35300" stroke-width="1.1" fill="none"/>
        <circle cx="24" cy="14" r="2.2" fill="${c}" opacity=".0"/>
      </g>`,
    penguin: (c) => `
      <g>
        <ellipse cx="24" cy="26" rx="14.5" ry="14" fill="#324152" stroke="#18222d" stroke-width="1.6"/>
        <ellipse cx="24" cy="29.5" rx="10.5" ry="9.5" fill="#fff"/>
        <circle cx="19" cy="25" r="2.1" fill="#18222d"/><circle cx="29" cy="25" r="2.1" fill="#18222d"/>
        <circle cx="19.6" cy="24.4" r="0.7" fill="#fff"/><circle cx="29.6" cy="24.4" r="0.7" fill="#fff"/>
        <polygon points="24,26.5 20,30.5 28,30.5" fill="#ff9e2c" stroke="#a65b00" stroke-width="1.2"/>
        <path d="M12 18q12-13 24 0z" fill="${c}" stroke="#222" stroke-width="1.4"/>
        <rect x="11" y="16" width="26" height="4" rx="2" fill="${c}" stroke="#222" stroke-width="1.2"/>
        <circle cx="24" cy="9.5" r="3" fill="#fff" stroke="${c}" stroke-width="1.5"/>
      </g>`,
    cat: (c) => `
      <g>
        <polygon points="10,20 13,8 22,16" fill="#f7b267" stroke="#8a4f1b" stroke-width="1.5"/>
        <polygon points="38,20 35,8 26,16" fill="#f7b267" stroke="#8a4f1b" stroke-width="1.5"/>
        <polygon points="13,18 14.5,11 19,16" fill="#f8bbd0"/>
        <polygon points="35,18 33.5,11 29,16" fill="#f8bbd0"/>
        <ellipse cx="24" cy="27" rx="14.5" ry="12.5" fill="#f7b267" stroke="#8a4f1b" stroke-width="1.6"/>
        <circle cx="18.5" cy="25" r="2.1" fill="#2f1c0d"/><circle cx="29.5" cy="25" r="2.1" fill="#2f1c0d"/>
        <polygon points="24,27.5 22,29.5 26,29.5" fill="#e57373"/>
        <path d="M21 31.5q3 2 3-1 0 3 3 1" stroke="#5e3210" stroke-width="1.3" stroke-linecap="round" fill="none"/>
        <path d="M10 27h5m-5 3h5m23-3h-5m5 3h-5" stroke="#8a4f1b" stroke-width="1.2" stroke-linecap="round"/>
        <ellipse cx="25" cy="14" rx="9" ry="4" transform="rotate(-12 25 14)" fill="${c}" stroke="#222" stroke-width="1.3"/>
      </g>`,
    fox: (c) => `
      <g>
        <polygon points="9,21 11,7 22,17" fill="#ef6c2d" stroke="#7d2f0e" stroke-width="1.5"/>
        <polygon points="39,21 37,7 26,17" fill="#ef6c2d" stroke="#7d2f0e" stroke-width="1.5"/>
        <ellipse cx="24" cy="26" rx="15" ry="12" fill="#ef6c2d" stroke="#7d2f0e" stroke-width="1.6"/>
        <path d="M10 27q7 13 14 11 7 2 14-11-7 4-14 0-7 4-14 0z" fill="#fff5e9"/>
        <circle cx="18" cy="23.5" r="2.1" fill="#26140a"/><circle cx="30" cy="23.5" r="2.1" fill="#26140a"/>
        <ellipse cx="24" cy="29" rx="2.6" ry="2" fill="#26140a"/>
        <path d="M14 36q10 5 20 0" stroke="${c}" stroke-width="4.5" stroke-linecap="round" fill="none"/>
        <path d="M14 36q10 5 20 0" stroke="#222" stroke-width="1" stroke-linecap="round" fill="none" opacity=".25"/>
      </g>`,
    panda: (c) => `
      <g>
        <circle cx="12" cy="15" r="5" fill="#2a2d33"/>
        <circle cx="36" cy="15" r="5" fill="#2a2d33"/>
        <ellipse cx="24" cy="26" rx="14.5" ry="13" fill="#fff" stroke="#363940" stroke-width="1.6"/>
        <ellipse cx="18" cy="25" rx="4.5" ry="3.8" transform="rotate(-18 18 25)" fill="#2a2d33"/>
        <ellipse cx="30" cy="25" rx="4.5" ry="3.8" transform="rotate(18 30 25)" fill="#2a2d33"/>
        <circle cx="18.3" cy="24.6" r="1.4" fill="#fff"/><circle cx="29.7" cy="24.6" r="1.4" fill="#fff"/>
        <ellipse cx="24" cy="29.5" rx="2.3" ry="1.6" fill="#2a2d33"/>
        <path d="M21 32.5q3 2 6 0" stroke="#2a2d33" stroke-width="1.4" stroke-linecap="round" fill="none"/>
        <path d="M24 13c3-6 8-5 9-1-4 3-7 3-9 1z" fill="${c}" stroke="#222" stroke-width="1.2"/>
      </g>`,
    raccoon: (c) => `
      <g>
        <polygon points="10,20 12,9 21,16" fill="#8b949e" stroke="#424a53" stroke-width="1.5"/>
        <polygon points="38,20 36,9 27,16" fill="#8b949e" stroke="#424a53" stroke-width="1.5"/>
        <ellipse cx="24" cy="26" rx="15" ry="12.5" fill="#9ea7b0" stroke="#424a53" stroke-width="1.6"/>
        <path d="M10 24q7-4 14 2 7-6 14-2l-1 6q-7 2-13-2-6 4-13 2z" fill="#32383f"/>
        <circle cx="18" cy="25.5" r="2" fill="#fff"/><circle cx="30" cy="25.5" r="2" fill="#fff"/>
        <circle cx="18.2" cy="25.5" r="1" fill="#111"/><circle cx="29.8" cy="25.5" r="1" fill="#111"/>
        <ellipse cx="24" cy="30.5" rx="2.4" ry="1.8" fill="#1f2328"/>
        <path d="M14 14h20l-2 4H16z" fill="${c}" stroke="#222" stroke-width="1.2"/>
      </g>`,
    shiba: (c) => `
      <g>
        <polygon points="10,21 12,8 22,17" fill="#e59a4a" stroke="#7c4a14" stroke-width="1.5"/>
        <polygon points="38,21 36,8 26,17" fill="#e59a4a" stroke="#7c4a14" stroke-width="1.5"/>
        <ellipse cx="24" cy="26" rx="14.5" ry="12.5" fill="#e59a4a" stroke="#7c4a14" stroke-width="1.6"/>
        <ellipse cx="24" cy="31" rx="10.5" ry="7" fill="#fff4e0"/>
        <ellipse cx="18" cy="20.5" rx="2.4" ry="1.4" fill="#fff4e0"/>
        <ellipse cx="30" cy="20.5" rx="2.4" ry="1.4" fill="#fff4e0"/>
        <circle cx="18.5" cy="25" r="2" fill="#2d1c0a"/><circle cx="29.5" cy="25" r="2" fill="#2d1c0a"/>
        <ellipse cx="24" cy="29" rx="2.3" ry="1.7" fill="#2d1c0a"/>
        <path d="M21 32q3 3 6 0" stroke="#2d1c0a" stroke-width="1.5" stroke-linecap="round" fill="none"/>
        <polygon points="17,13 19,7 24,11 29,7 31,13" fill="#ffd43b" stroke="${c}" stroke-width="1.4" stroke-linejoin="round"/>
      </g>`,
    owl: (c) => `
      <g>
        <polygon points="11,15 10,7 19,12" fill="#8d6e63" stroke="#4e342e" stroke-width="1.4"/>
        <polygon points="37,15 38,7 29,12" fill="#8d6e63" stroke="#4e342e" stroke-width="1.4"/>
        <ellipse cx="24" cy="25" rx="14" ry="14" fill="#a1887f" stroke="#4e342e" stroke-width="1.6"/>
        <circle cx="18" cy="23" r="6" fill="#fff" stroke="${c}" stroke-width="2.1"/>
        <circle cx="30" cy="23" r="6" fill="#fff" stroke="${c}" stroke-width="2.1"/>
        <line x1="23.5" y1="23" x2="24.5" y2="23" stroke="${c}" stroke-width="2"/>
        <circle cx="18.3" cy="23" r="2.3" fill="#2b1e19"/><circle cx="29.7" cy="23" r="2.3" fill="#2b1e19"/>
        <circle cx="19" cy="22" r="0.8" fill="#fff"/><circle cx="30.4" cy="22" r="0.8" fill="#fff"/>
        <polygon points="24,27 21.5,31.5 26.5,31.5" fill="#ffb300" stroke="#8f5f00" stroke-width="1.2"/>
      </g>`,
    bear: (c) => `
      <g>
        <circle cx="12.5" cy="15" r="5" fill="#9c6f52" stroke="#4d3121" stroke-width="1.5"/>
        <circle cx="35.5" cy="15" r="5" fill="#9c6f52" stroke="#4d3121" stroke-width="1.5"/>
        <ellipse cx="24" cy="26.5" rx="14.5" ry="13" fill="#b07f60" stroke="#4d3121" stroke-width="1.6"/>
        <ellipse cx="24" cy="30.5" rx="7" ry="5" fill="#ecd2ba"/>
        <circle cx="18.5" cy="24" r="2" fill="#2b1a10"/><circle cx="29.5" cy="24" r="2" fill="#2b1a10"/>
        <ellipse cx="24" cy="28.5" rx="2.3" ry="1.7" fill="#2b1a10"/>
        <path d="M21.5 31.8q2.5 2 5 0" stroke="#2b1a10" stroke-width="1.3" stroke-linecap="round" fill="none"/>
        <polygon points="18,15 24,4 30,15" fill="${c}" stroke="#222" stroke-width="1.2"/>
        <circle cx="24" cy="4" r="2" fill="#ffd43b"/>
      </g>`,
    octopus: (c) => `
      <g>
        <path d="M11 32c-2 5 0 8 3 8s4-3 5-5m4 0c0 4 2 6 4 6s4-2 4-6m4 0c1 2 2 5 5 5s5-3 3-8" stroke="#c24e76" stroke-width="3.6" stroke-linecap="round" fill="none"/>
        <ellipse cx="24" cy="22" rx="14" ry="13" fill="#f07ca4" stroke="#8f294d" stroke-width="1.6"/>
        <circle cx="18.5" cy="22" r="2" fill="#2b121c"/>
        <circle cx="29.5" cy="22" r="5" fill="#fff" opacity=".3" stroke="#ffd43b" stroke-width="1.8"/>
        <circle cx="29.5" cy="22" r="2" fill="#2b121c"/>
        <path d="M21 28q3 2 6 0" stroke="#751d3d" stroke-width="1.5" stroke-linecap="round" fill="none"/>
        <path d="M34.5 24l3 6" stroke="#ffd43b" stroke-width="1.2"/>
        <circle cx="24" cy="11" r="2" fill="${c}" opacity=".0"/>
      </g>`,
    hamster: (c) => `
      <g>
        <circle cx="13" cy="15" r="4.6" fill="#e8b885" stroke="#8c5f32" stroke-width="1.5"/>
        <circle cx="35" cy="15" r="4.6" fill="#e8b885" stroke="#8c5f32" stroke-width="1.5"/>
        <path d="M10 25c-4 1-4 11 3 13 4 1 18 1 22 0 7-2 7-12 3-13 0-8-6-13-14-13s-14 5-14 13z" fill="#f3cfa3" stroke="#8c5f32" stroke-width="1.6"/>
        <ellipse cx="14" cy="29" rx="4" ry="2.8" fill="#f8a5a5" opacity=".7"/>
        <ellipse cx="34" cy="29" rx="4" ry="2.8" fill="#f8a5a5" opacity=".7"/>
        <circle cx="18.5" cy="23.5" r="2.1" fill="#2a1b0d"/><circle cx="29.5" cy="23.5" r="2.1" fill="#2a1b0d"/>
        <circle cx="24" cy="27.5" r="1.6" fill="#e57373"/>
        <rect x="22" y="30" width="2" height="2.4" rx="0.5" fill="#fff" stroke="#8c5f32" stroke-width="0.6"/>
        <rect x="24" y="30" width="2" height="2.4" rx="0.5" fill="#fff" stroke="#8c5f32" stroke-width="0.6"/>
        <path d="M18 13q6-4 12 0" stroke="${c}" stroke-width="3" stroke-linecap="round" fill="none"/>
      </g>`,
    alpaca: (c) => `
      <g>
        <ellipse cx="17" cy="10" rx="3.2" ry="6.5" transform="rotate(-12 17 10)" fill="#f7f1e6" stroke="#8a7965" stroke-width="1.4"/>
        <ellipse cx="31" cy="10" rx="3.2" ry="6.5" transform="rotate(12 31 10)" fill="#f7f1e6" stroke="#8a7965" stroke-width="1.4"/>
        <circle cx="20" cy="15" r="4.5" fill="#f7f1e6"/><circle cx="28" cy="15" r="4.5" fill="#f7f1e6"/>
        <ellipse cx="24" cy="25" rx="12" ry="12" fill="#fffaf0" stroke="#8a7965" stroke-width="1.6"/>
        <circle cx="24" cy="14" r="5" fill="#fffaf0"/>
        <circle cx="19" cy="23.5" r="2" fill="#2b2116"/><circle cx="29" cy="23.5" r="2" fill="#2b2116"/>
        <ellipse cx="24" cy="28" rx="4.5" ry="3.3" fill="#e8dcc8"/>
        <circle cx="24" cy="27.2" r="1.4" fill="#5e4b3a"/>
        <polygon points="18,37 24,39 18,41" fill="${c}" stroke="#222" stroke-width="1"/>
        <polygon points="30,37 24,39 30,41" fill="${c}" stroke="#222" stroke-width="1"/>
        <circle cx="24" cy="39" r="1.6" fill="#fff" stroke="#222" stroke-width="0.9"/>
      </g>`,
  };

  function mascotSvg(id, colorHex = "#1fa376", size = 32) {
    const body = (MASCOT_SVGS[id] || MASCOT_SVGS.axolotl)(colorHex);
    return `<svg viewBox="0 0 48 44" width="${size}" height="${Math.round(size * 0.92)}" aria-hidden="true">${body}</svg>`;
  }

  // Country flag helper inferred from proxy label (e.g. "US", "Germany", "DE", "Нидерланды")
  // Text labels are hints, not geolocation. Match full words, including Cyrillic.
  const COUNTRY_FLAGS = [
    ["US","🇺🇸","us usa сша america америка nyc la miami dallas chicago tx"],
    ["DE","🇩🇪","de ger germany германия deutsch deutschland frankfurt berlin munich"],
    ["GB","🇬🇧","gb uk brit britain england англия великобритания london"],
    ["NL","🇳🇱","nl netherlands holland нидерланды голландия amsterdam"],
    ["FR","🇫🇷","fr france франция paris"], ["FI","🇫🇮","fi finland финляндия helsinki"],
    ["SE","🇸🇪","se sweden швеция stockholm"], ["NO","🇳🇴","no norway норвегия oslo"],
    ["PL","🇵🇱","pl poland польша warsaw"], ["LV","🇱🇻","lv latvia латвия riga"],
    ["LT","🇱🇹","lt lithuania литва vilnius"], ["EE","🇪🇪","ee estonia эстония tallinn"],
    ["RU","🇷🇺","ru rus россия moscow spb мск спб москва"], ["UA","🇺🇦","ua ukr ukraine украина kyiv"],
    ["KZ","🇰🇿","kz kazakhstan казахстан almaty astana"], ["TR","🇹🇷","tr turkey türkiye турция istanbul"],
    ["CA","🇨🇦","ca canada канада toronto"], ["JP","🇯🇵","jp japan япония tokyo"],
    ["SG","🇸🇬","sg singapore сингапур"], ["CH","🇨🇭","ch swiss switzerland швейцария zurich"],
    ["ES","🇪🇸","es spain испания madrid"], ["IT","🇮🇹","it italy италия milan rome"],
    ["CZ","🇨🇿","cz czech czechia чехия prague"], ["AT","🇦🇹","at austria австрия vienna"]
  ];
  const byCountryName = new Map();
  for (const row of COUNTRY_FLAGS) for (const word of row[2].split(" ")) byCountryName.set(word,row);

  const FLAG_SVGS = {
    US: `<rect width="20" height="14" rx="2" fill="#fff"/><g fill="#d63a49"><rect width="20" height="1.55" y="0"/><rect width="20" height="1.55" y="3.1"/><rect width="20" height="1.55" y="6.2"/><rect width="20" height="1.55" y="9.3"/><rect width="20" height="1.55" y="12.4"/></g><rect width="9" height="7.75" fill="#2c498d"/><g fill="#fff"><circle cx="2" cy="2" r=".55"/><circle cx="4.5" cy="2" r=".55"/><circle cx="7" cy="2" r=".55"/><circle cx="3.25" cy="3.9" r=".55"/><circle cx="5.75" cy="3.9" r=".55"/><circle cx="2" cy="5.8" r=".55"/><circle cx="4.5" cy="5.8" r=".55"/><circle cx="7" cy="5.8" r=".55"/></g>`,
    DE: `<rect width="20" height="4.7" y="0" fill="#1e1e1e"/><rect width="20" height="4.7" y="4.7" fill="#d92b2b"/><rect width="20" height="4.6" y="9.4" fill="#f5c526"/>`,
    GB: `<rect width="20" height="14" fill="#1f3b82"/><path d="M0 0l20 14M20 0L0 14" stroke="#fff" stroke-width="2.6"/><path d="M0 0l20 14M20 0L0 14" stroke="#d42b38" stroke-width="1.2"/><path d="M10 0v14M0 7h20" stroke="#fff" stroke-width="4.2"/><path d="M10 0v14M0 7h20" stroke="#d42b38" stroke-width="2.4"/>`,
    NL: `<rect width="20" height="4.7" y="0" fill="#c82935"/><rect width="20" height="4.7" y="4.7" fill="#fff"/><rect width="20" height="4.6" y="9.4" fill="#21468b"/>`,
    FR: `<rect width="6.7" height="14" x="0" fill="#234895"/><rect width="6.6" height="14" x="6.7" fill="#fff"/><rect width="6.7" height="14" x="13.3" fill="#d92e3b"/>`,
    FI: `<rect width="20" height="14" fill="#fff"/><rect width="4" height="14" x="5.5" fill="#1c4a8c"/><rect width="20" height="3.8" y="5.1" fill="#1c4a8c"/>`,
    SE: `<rect width="20" height="14" fill="#1b6bb3"/><rect width="3.5" height="14" x="5.5" fill="#f7cb2d"/><rect width="20" height="3.5" y="5.2" fill="#f7cb2d"/>`,
    NO: `<rect width="20" height="14" fill="#ba1f31"/><rect width="4.4" height="14" x="5.2" fill="#fff"/><rect width="20" height="4.4" y="4.8" fill="#fff"/><rect width="2.4" height="14" x="6.2" fill="#1d356e"/><rect width="20" height="2.4" y="5.8" fill="#1d356e"/>`,
    PL: `<rect width="20" height="7" y="0" fill="#fff"/><rect width="20" height="7" y="7" fill="#dc293f"/>`,
    LV: `<rect width="20" height="5.5" y="0" fill="#9e2a39"/><rect width="20" height="3" y="5.5" fill="#fff"/><rect width="20" height="5.5" y="8.5" fill="#9e2a39"/>`,
    LT: `<rect width="20" height="4.7" y="0" fill="#f6bf26"/><rect width="20" height="4.7" y="4.7" fill="#1b7a43"/><rect width="20" height="4.6" y="9.4" fill="#c1272d"/>`,
    EE: `<rect width="20" height="4.7" y="0" fill="#2178c4"/><rect width="20" height="4.7" y="4.7" fill="#1d1f21"/><rect width="20" height="4.6" y="9.4" fill="#fff"/>`,
    RU: `<rect width="20" height="4.7" y="0" fill="#fff"/><rect width="20" height="4.7" y="4.7" fill="#1f53b5"/><rect width="20" height="4.6" y="9.4" fill="#d52b1e"/>`,
    UA: `<rect width="20" height="7" y="0" fill="#2366ba"/><rect width="20" height="7" y="7" fill="#f6cf26"/>`,
    KZ: `<rect width="20" height="14" fill="#1ea7c2"/><circle cx="10" cy="7" r="3.2" fill="#f7c927"/>`,
    TR: `<rect width="20" height="14" fill="#d92027"/><circle cx="8.5" cy="7" r="3.6" fill="#fff"/><circle cx="9.6" cy="7" r="2.9" fill="#d92027"/><circle cx="12.5" cy="7" r="1" fill="#fff"/>`,
    CA: `<rect width="5" height="14" x="0" fill="#d82626"/><rect width="10" height="14" x="5" fill="#fff"/><rect width="5" height="14" x="15" fill="#d82626"/><circle cx="10" cy="7" r="2.4" fill="#d82626"/>`,
    JP: `<rect width="20" height="14" fill="#fff"/><circle cx="10" cy="7" r="4" fill="#d02b38"/>`,
    SG: `<rect width="20" height="7" y="0" fill="#e12937"/><rect width="20" height="7" y="7" fill="#fff"/><circle cx="5.2" cy="3.5" r="2.1" fill="#fff"/><circle cx="6" cy="3.5" r="1.7" fill="#e12937"/>`,
    CH: `<rect width="20" height="14" fill="#d52b1e"/><rect width="3" height="8" x="8.5" y="3" fill="#fff"/><rect width="8" height="3" x="6" y="5.5" fill="#fff"/>`,
    ES: `<rect width="20" height="3.5" y="0" fill="#c62228"/><rect width="20" height="7" y="3.5" fill="#f3c323"/><rect width="20" height="3.5" y="10.5" fill="#c62228"/>`,
    IT: `<rect width="6.7" height="14" x="0" fill="#1e8b47"/><rect width="6.6" height="14" x="6.7" fill="#fff"/><rect width="6.7" height="14" x="13.3" fill="#d42b38"/>`,
    CZ: `<rect width="20" height="7" y="0" fill="#fff"/><rect width="20" height="7" y="7" fill="#d72432"/><polygon points="0,0 10,7 0,14" fill="#1f497d"/>`,
    AT: `<rect width="20" height="4.7" y="0" fill="#d52936"/><rect width="20" height="4.7" y="4.7" fill="#fff"/><rect width="20" height="4.6" y="9.4" fill="#d52936"/>`,
  };

  function country(label) {
    const words=String(label||"").toLowerCase().replace(/new york/g,"nyc").match(/\p{L}+/gu)||[];
    for (const word of words) if (byCountryName.has(word)) return byCountryName.get(word);
    return ["","🌐"];
  }
  function proxyCountryCode(label) { return country(label)[0]; }
  function proxyFlag(label) { return country(label)[1]; }

  function proxyFlagSvg(label, width = 18) {
    const code = proxyCountryCode(label);
    const h = Math.round(width * 0.7);
    if (!code || !FLAG_SVGS[code]) {
      return `<svg viewBox="0 0 20 14" width="${width}" height="${h}" aria-hidden="true"><rect width="20" height="14" fill="#eef1f5"/><circle cx="10" cy="7" r="4.8" fill="none" stroke="#6f7a87" stroke-width="1.2"/><line x1="5.2" y1="7" x2="14.8" y2="7" stroke="#6f7a87" stroke-width="1"/></svg>`;
    }
    return `<svg viewBox="0 0 20 14" width="${width}" height="${h}" aria-hidden="true">${FLAG_SVGS[code]}</svg>`;
  }

  root.PolkaMascots = { mascotSvg, proxyFlag, proxyFlagSvg, proxyCountryCode, keys: Object.keys(MASCOT_SVGS) };
})(typeof window !== "undefined" ? window : globalThis);
