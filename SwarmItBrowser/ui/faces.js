/* The pixel portraits are independent PNGs. The animal set uses an atlas.
   A viewBox per drawing keeps irregular ear shapes and margins intact. */
(() => {
  "use strict";
  const atlas = "faces-1.png";
  const boxes = Object.freeze({
    duck:     [0,32,342,294],    frog: [343,24,306,295],     capybara: [651,17,311,308],
    cat:      [965,40,312,281],  axolotl: [1278,22,341,305],
    raccoon:  [0,351,345,285],   bunny: [347,327,283,317],   shiba: [638,347,326,292],
    fox:      [966,340,322,301], owl: [1290,353,329,292],
    octopus:  [0,645,334,326],   panda: [338,668,310,299],   penguin: [649,644,310,320],
    hamster:  [961,685,322,275], bear: [1284,670,335,300]
  });
  const box = id => Object.hasOwn(boxes, id) ? boxes[id] : null;
  function portrait(id, size) {
    if (!/^(?:0[1-9]|1[0-6])-[a-z-]+$/.test(id)) return "";
    const s = Math.min(256, Math.max(12, Number(size) || 32));
    const key = Number(id.slice(0,2)) > 14 ? 'large' : s<=32 && (globalThis.devicePixelRatio || 1)<=1 ? '32px' : s<=64 ? '64px' : '256px';
    const src = globalThis.swarmEmbedded?.[id] || 'avatars/'+key+'/'+id+'.png';
    return `<img alt="" width="${s}" height="${s}" draggable="false" src="${src}">`;
  }
  function svg(id, size) {
    const photo=portrait(id,size);
    if (photo) return photo;
    const rect = box(id);
    if (!rect) return "";
    const s = Math.min(256, Math.max(12, Number(size) || 32));
    const [x,y,w,h] = rect;
    const k = s / Math.max(w,h);
    // Set the viewport to the art's own aspect ratio, so letterboxing doesn't expose neighbours.
    return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" overflow="hidden" width="${w*k}" height="${h*k}" viewBox="${rect.join(" ")}"><image width="1619" height="971" href="${atlas}"/></svg>`;
  }
  function show(node, profile, size) {
    if (profile.portrait && /^[0-9]{2}-[a-z-]+$/.test(profile.mascot)) {
      const img = document.createElement('img');
      img.alt='';
      img.width=img.height=size;
      img.src='face-'+profile.mascot+'.png';
      img.onerror=()=>{ if (node.contains(img)) node.textContent=Array.from(profile.name || '')[0] || "●"; };
      node.replaceChildren(img);
      return;
    }
    const art = svg(profile.mascot, size);
    if (art) node.innerHTML = art;
    else node.textContent = profile.emoji || "🐾";
  }
  globalThis.SwarmFaces = {box, svg, show, atlas};
})();
