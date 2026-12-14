// Raquete de verdade vista pela câmera da frente: acha a fita colorida na cabeça da raquete.
// Devolve onde ela está na imagem (0 a 1, sem espelhar) e quantos pontos da cor achou.
const W = 128, H = 96;

export function rgb2hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx / 255];
}
const hueDiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// pixels: RGBA de W x H. color: { h, s, v }. Devolve { ok, nx, ny, n }
export function findColor(px, w, h, color, rad) {
  // "cor viva" = saturação x brilho (croma). Separa a raquete de roupa e sofá escuros do mesmo tom (camiseta azul-marinho)
  const c0 = color.c != null ? color.c : color.s * color.v;
  const minC = Math.max(0.035, c0 * 0.45), tol = 20;
  let sx = 0, sy = 0, n = 0, weak = 0;
  const hit = new Uint8Array(w * h);
  for (let i = 0, k = 0; k < w * h; i += 4, k++) {
    const [hh, ss, vv] = rgb2hsv(px[i], px[i + 1], px[i + 2]);
    if (ss < 0.12 || hueDiff(hh, color.h) > tol) continue;
    if (ss * vv >= minC) { hit[k] = 1; sx += k % w; sy += (k / w) | 0; n++; } else weak++;   // weak: cor parecida, mas fraca ou escura
  }
  if (n < 4) return { ok: 0, n, weak, hit };
  // segunda passada: só os pontos perto do primeiro centro (tira outras coisas da mesma cor longe dali)
  let cx = sx / n, cy = sy / n; const R = rad || Math.max(12, w * 0.18);
  for (let it = 0; it < 2; it++) {
    let tx = 0, ty = 0, m = 0;
    for (let k = 0; k < w * h; k++) if (hit[k]) { const x = k % w, y = (k / w) | 0; if (Math.abs(x - cx) < R && Math.abs(y - cy) < R) { tx += x; ty += y; m++; } }
    if (m < 4) return { ok: 0, n, weak, hit };
    cx = tx / m; cy = ty / m; n = m;
  }
  return { ok: 1, nx: (cx + 0.5) / w, ny: (cy + 0.5) / h, n, weak, hit };
}

// cor no centro da imagem (para gravar a cor da raquete): mediana dos pontos bem coloridos.
// Devolve { h, s, v } ou null; em info fica o que viu (quanto do círculo é colorido e se a cor é uma só)
export const sampleInfo = { frac: 0, R: 0, h: 0, s: 0 };
export function sampleCenter(px, w, h, rFrac = 0.06) {
  const r = Math.max(3, Math.round(w * rFrac)), cx = w >> 1, cy = h >> 1, hs = [], ss = [], vs = [];
  let tot = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    const i = (y * w + x) * 4; tot++;
    const [hh, s2, v2] = rgb2hsv(px[i], px[i + 1], px[i + 2]);
    if (s2 > 0.25 && v2 > 0.15) { hs.push(hh); ss.push(s2); vs.push(v2); }
  }
  sampleInfo.frac = hs.length / tot; sampleInfo.R = 0;
  if (hs.length < tot * 0.35) return null;
  // média circular do matiz e quanto varia
  let c = 0, s = 0; for (const a of hs) { c += Math.cos(a * Math.PI / 180); s += Math.sin(a * Math.PI / 180); }
  const R = Math.hypot(c, s) / hs.length; let h0 = Math.atan2(s, c) * 180 / Math.PI; if (h0 < 0) h0 += 360;
  sampleInfo.R = R; sampleInfo.h = h0;
  if (R < 0.85) return null;   // cores misturadas: não é uma cor só
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  return { h: h0, s: med(ss), v: med(vs) };
}

// acha sozinho a cor viva que ocupa mais espaço na imagem (a raquete), sem precisar de círculo.
// O limite de "viva" se adapta à imagem: a câmera ao vivo pode ser bem mais escura e apagada que uma foto.
// Ignora tons de pele e madeira, branco, cinza e cores escuras. Em diag fica o que viu, para mostrar na tela.
export const diag = { meanV: 0, maxC: 0, thr: 0, center: null, best: null };
export function autoColor(px, w, h) {
  const N = w * h, H = new Float32Array(N), S = new Float32Array(N), V = new Float32Array(N), C = new Float32Array(N);
  let sumV = 0;
  const hist = new Uint32Array(101);
  for (let k = 0, i = 0; k < N; k++, i += 4) {
    const [hh, s2, v2] = rgb2hsv(px[i], px[i + 1], px[i + 2]);
    H[k] = hh; S[k] = s2; V[k] = v2; sumV += v2;
    let c = s2 * v2;
    if ((hh < 50 || hh > 345) && s2 < 0.55) c = 0;   // pele, madeira
    C[k] = c; hist[Math.min(100, Math.round(c * 100))]++;
  }
  // limite: 60% do croma dos 2% de pontos mais vivos, mas nunca abaixo de 0,04
  let acc = 0, p98 = 0; for (let b = 100; b >= 0; b--) { acc += hist[b]; if (acc >= N * 0.02) { p98 = b / 100; break; } }
  let maxC = 0; for (let b = 100; b >= 0; b--) if (hist[b]) { maxC = b / 100; break; }
  const thr = Math.max(0.04, p98 * 0.6);
  const ck = (h >> 1) * w + (w >> 1);
  diag.meanV = sumV / N; diag.maxC = maxC; diag.thr = thr; diag.center = { h: H[ck], s: S[ck], v: V[ck] }; diag.best = null;
  const bins = new Float32Array(36);
  for (let k = 0; k < N; k++) if (C[k] >= thr && S[k] >= 0.15) bins[Math.floor(H[k] / 10) % 36]++;
  let best = -1, bn = 0;
  for (let b = 0; b < 36; b++) { const n = bins[(b + 35) % 36] + bins[b] + bins[(b + 1) % 36]; if (n > bn) { bn = n; best = b; } }
  if (best < 0) return null;
  const c = best * 10 + 5, sel = [];
  for (let k = 0; k < N; k++) if (C[k] >= thr && S[k] >= 0.15 && hueDiff(H[k], c) <= 15) sel.push(k);
  if (!sel.length) return null;
  let cs = 0, sn = 0; for (const k of sel) { cs += Math.cos(H[k] * Math.PI / 180); sn += Math.sin(H[k] * Math.PI / 180); }
  let h0 = Math.atan2(sn, cs) * 180 / Math.PI; if (h0 < 0) h0 += 360;
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  const out = { h: h0, s: med(sel.map((k) => S[k])), v: med(sel.map((k) => V[k])), c: med(sel.map((k) => C[k])), n: sel.length, frac: sel.length / N };
  diag.best = out;
  return out.n >= Math.max(8, N * 0.003) ? out : null;   // pelo menos uns 0,3% da imagem
}
export function colorName(h) {
  return h < 15 || h >= 345 ? 'vermelho' : h < 45 ? 'laranja' : h < 70 ? 'amarelo' : h < 160 ? 'verde' : h < 200 ? 'azul-claro' : h < 255 ? 'azul' : h < 290 ? 'roxo' : 'rosa';
}

export function createRacketCam() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return {
    W, H,
    grab(video) {
      if (!video || !video.videoWidth) return null;
      try { ctx.drawImage(video, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; } catch (e) { return null; }
    },
  };
}
