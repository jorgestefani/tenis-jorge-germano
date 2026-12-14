// Câmera do tripé: acha uma bola de tênis (cor forte) na imagem e calcula onde ela está.
// Script comum (funciona no Safari 15 do iPhone 6s). Também roda no Node para teste.
(function (root) {
  function rgbToHsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d > 0) {
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h, s: mx ? d / mx : 0, v: mx / 255 };
  }
  // cor da bola de tênis amarelo-limão; pode ser trocada tocando na bola na tela
  const DEFAULT_TARGET = { h: 66, s: 0.6, v: 0.75 };
  function makeMatcher(t, tolH) {
    tolH = tolH || 18;
    const sMin = Math.max(0.28, t.s * 0.55), vMin = Math.max(0.22, t.v * 0.45);
    return function (r, g, b) {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (mx < vMin * 255 || d < sMin * mx || d === 0) return false;
      let h;
      if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
      let dh = Math.abs(h - t.h); if (dh > 180) dh = 360 - dh;
      return dh <= tolH;
    };
  }
  // procura a bola; roi = {x, y, r} da última posição (ou null para procurar na imagem toda)
  function detect(px, W, H, match, roi) {
    let cx, cy, rad;
    if (roi) { cx = roi.x; cy = roi.y; rad = roi.r; }
    else {
      const C = 12, gw = Math.ceil(W / C), gh = Math.ceil(H / C), cnt = new Uint16Array(gw * gh);
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        if (match(px[i], px[i + 1], px[i + 2])) cnt[((y / C) | 0) * gw + ((x / C) | 0)]++;
      }
      let best = -1, bi = 0;
      for (let k = 0; k < cnt.length; k++) {
        // soma a célula com as vizinhas para achar o miolo da bola
        const gx = k % gw, gy = (k / gw) | 0; let s = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const x2 = gx + ox, y2 = gy + oy; if (x2 >= 0 && y2 >= 0 && x2 < gw && y2 < gh) s += cnt[y2 * gw + x2];
        }
        if (s > best) { best = s; bi = k; }
      }
      if (best < 6) return null;
      cx = (bi % gw) * C + C / 2; cy = ((bi / gw) | 0) * C + C / 2; rad = 2.5 * C;
    }
    let res = null;
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(W - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(H - 1, Math.ceil(cy + rad));
      let n = 0, sx = 0, sy = 0, minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = (y * W + x) * 4;
        if (match(px[i], px[i + 1], px[i + 2])) {
          n++; sx += x; sy += y;
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      if (n < 6) return null;
      const mx = sx / n, my = sy / n;
      // diâmetro: o maior entre a largura da mancha e o que a área dá (a parte de baixo da bola fica na sombra)
      const dArea = 2 * Math.sqrt(n / Math.PI), dBox = maxX - minX + 1;
      const d = Math.max(dArea, Math.min(dBox, dArea * 1.6));
      res = { x: mx, y: my, d, n };
      cx = mx; cy = my; rad = Math.max(10, d * 1.6);
    }
    return res;
  }
  // posição da bola em metros, vista da câmera: a = para a direita da câmera, b = para cima, c = distância
  function toMeters(det, W, H, hfovDeg, ballM) {
    const f = (W / 2) / Math.tan((hfovDeg * Math.PI / 180) / 2), mpp = ballM / det.d;
    return { a: (det.x - W / 2) * mpp, b: -(det.y - H / 2) * mpp, c: f * ballM / det.d };
  }
  // da câmera para a quadra (x = sua direita, y = para cima, z = para trás), conforme onde está o tripé
  function toCourt(p, where) {
    if (where === 'right') return { x: -p.c, y: p.b, z: -p.a };
    if (where === 'left') return { x: p.c, y: p.b, z: p.a };
    return { x: -p.a, y: p.b, z: p.c };   // tripé na sua frente
  }
  const api = { rgbToHsv, makeMatcher, detect, toMeters, toCourt, DEFAULT_TARGET };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TVRTrack = api;
})(typeof window !== 'undefined' ? window : globalThis);
