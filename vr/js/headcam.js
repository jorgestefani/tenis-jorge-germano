// Câmera da frente do iPhone: acha a sua cabeça e diz onde ela está, em metros, vista pela câmera.
// a = para a direita da imagem, b = para cima, c = distância até a câmera.
const HEAD_W = 0.15, EYES_W = 0.095;
export const HFOV = 70 * Math.PI / 180;
// pontos do corpo (olhos 2 e 5, cantos dos olhos 3 e 6, orelhas 7 e 8) -> posição da cabeça em metros
export function measure(lm, W, H, flip, filt) {
  const vis = (i) => lm && lm[i] && lm[i][2] > 0.5;
  const px = (i) => [lm[i][0] * W, lm[i][1] * H];
  const L = px(2), R = px(5), u = (L[0] + R[0]) / 2, v = (L[1] + R[1]) / 2;
  let ppm;   // pixels por metro na altura da cabeça
  if (vis(7) && vis(8)) { const a = px(7), b = px(8); ppm = Math.hypot(a[0] - b[0], a[1] - b[1]) / HEAD_W; }
  else { const a = px(3), b = px(6); ppm = Math.hypot(a[0] - b[0], a[1] - b[1]) / EYES_W; }
  if (!(ppm > 2)) return { ok: 0 };
  if (filt) ppm = filt(ppm);
  const f = (Math.max(W, H) / 2) / Math.tan(HFOV / 2);
  let a = (u - W / 2) / ppm; if (flip) a = -a;
  return { ok: 1, a, b: -(v - H / 2) / ppm, c: f / ppm, nx: u / W, ny: v / H };   // nx, ny: onde o rosto está na imagem (0 a 1)
}
export function createHeadCam({ onPos, onStatus, flip }) {
  const st = { running: false, mode: '', busy: false, rot: 0, lastSeen: 0, rotT: 0, hz: 0, n: 0, t0: 0, video: null, stream: null, worker: null, main: null, errs: 0, hist: [] };
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: false });
  const say = (t, cls = '') => { try { onStatus && onStatus(t, cls); } catch (e) {} };
  function handle(lm, W, H) {
    const now = performance.now();
    st.n++; if (now - st.t0 > 1000) { st.hz = st.n * 1000 / (now - st.t0); st.n = 0; st.t0 = now; }
    const vis = (i) => lm && lm[i] && lm[i][2] > 0.5;
    if (!lm || !vis(2) || !vis(5)) {
      onPos({ ok: 0 });
      // ninguém à vista por um tempo: tenta a imagem girada (celular deitado com a imagem de lado)
      if (now - st.lastSeen > 2500 && now - st.rotT > 1500) { st.rot = st.rot === 0 ? 90 : st.rot === 90 ? -90 : 0; st.rotT = now; }
      if (now - st.lastSeen > 1000) say('Procurando você na câmera…', 'bad');
      return;
    }
    st.lastSeen = now;
    const m = measure(lm, W, H, flip && flip(), (p) => {   // mediana das últimas leituras: a distância não pula
      st.hist.push(p); if (st.hist.length > 7) st.hist.shift();
      const o = st.hist.slice().sort((x, y) => x - y); return o[o.length >> 1];
    });
    onPos(m); if (!m.ok) return;
    say('Vendo você', 'on');
  }
  function grab() {
    const vw = st.video.videoWidth, vh = st.video.videoHeight; if (!vw || !vh) return null;
    const s = 384 / Math.max(vw, vh), w = Math.round(vw * s), h = Math.round(vh * s);
    const side = st.rot !== 0;
    canvas.width = side ? h : w; canvas.height = side ? w : h;
    ctx.save();
    if (st.rot === 90) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
    else if (st.rot === -90) { ctx.translate(0, w); ctx.rotate(-Math.PI / 2); }
    ctx.drawImage(st.video, 0, 0, w, h); ctx.restore();
    return { w: canvas.width, h: canvas.height };
  }
  async function tick() {
    if (!st.running) return;
    setTimeout(tick, st.mode === 'worker' ? 66 : 125);   // ~15 vezes por segundo (ou ~8 sem a thread separada)
    if (st.busy || !st.video || st.video.readyState < 2) return;
    const g = grab(); if (!g) return;
    if (st.mode === 'worker') {
      st.busy = true;
      try { const bmp = await createImageBitmap(canvas); st.worker.postMessage({ t: 'frame', bmp, ts: performance.now(), w: g.w, h: g.h }, [bmp]); }
      catch (e) { st.busy = false; }
    } else if (st.mode === 'main' && st.main) {
      try { const r = st.main.detectForVideo(canvas, performance.now()); const p = r && r.landmarks && r.landmarks[0]; handle(p ? p.slice(0, 13).map((q) => [q.x, q.y, q.visibility == null ? 1 : q.visibility]) : null, g.w, g.h); } catch (e) {}
    }
  }
  async function startMain() {
    say('Carregando o detector (modo simples)…');
    const base = new URL('../mp/', import.meta.url).href;
    const { FilesetResolver, PoseLandmarker } = await import('../mp/vision_bundle.js');
    const fs = await FilesetResolver.forVisionTasks(base + 'wasm', false);
    st.main = await PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: base + 'pose_landmarker_lite.task', delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
    st.mode = 'main';
  }
  function startWorker() {
    return new Promise((res, rej) => {
      let w; try { w = new Worker(new URL('./posework.js', import.meta.url), { type: 'module' }); } catch (e) { rej(e); return; }
      const to = setTimeout(() => { try { w.terminate(); } catch (e) {} rej(new Error('demorou')); }, 25000);
      w.onmessage = (e) => {
        const d = e.data;
        if (d.t === 'ready') { clearTimeout(to); st.worker = w; st.mode = 'worker'; res(); }
        else if (d.t === 'error') { clearTimeout(to); try { w.terminate(); } catch (e2) {} rej(new Error(d.msg)); }
        else if (d.t === 'res') {
          st.busy = false;
          if (d.msg) {   // a thread separada não consegue ler a imagem neste aparelho: passa para o modo simples
            if (++st.errs >= 3 && st.mode === 'worker') { st.mode = 'loading'; try { w.terminate(); } catch (e2) {} st.worker = null; startMain().catch((e3) => say('O detector não funcionou: ' + ((e3 && e3.message) || e3), 'bad')); }
            return;
          }
          st.errs = 0; handle(d.lm, d.w, d.h);
        }
      };
      w.onerror = (e) => { clearTimeout(to); try { w.terminate(); } catch (e2) {} rej(new Error((e && e.message) || 'erro')); };
      w.postMessage({ t: 'init' });
    });
  }
  return {
    get running() { return st.running; }, get hz() { return st.hz; }, get mode() { return st.mode; }, get video() { return st.video; }, get rot() { return st.rot; },
    async start() {
      if (st.running) return true;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say('Este navegador não abre a câmera.', 'bad'); return false; }
      say('Abrindo a câmera da frente…');
      try {
        st.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } }, audio: false });
      } catch (e) { say('A câmera não abriu (' + ((e && e.name) || 'erro') + '). Libere a câmera para este site.', 'bad'); return false; }
      const v = st.video || document.createElement('video');
      v.setAttribute('playsinline', ''); v.muted = true; v.autoplay = true; v.srcObject = st.stream; st.video = v;
      try { await v.play(); } catch (e) {}
      st.running = true; st.lastSeen = performance.now(); st.t0 = performance.now();
      say('Carregando o detector…');
      try { await startWorker(); }
      catch (e) { try { await startMain(); } catch (e2) { say('O detector não carregou: ' + ((e2 && e2.message) || e2), 'bad'); st.running = false; this.stop(); return false; } }
      say('Procurando você na câmera…'); tick(); return true;
    },
    stop() {
      st.running = false; st.busy = false;
      try { st.stream && st.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      st.stream = null; if (st.video) st.video.srcObject = null;
      try { st.worker && st.worker.terminate(); } catch (e) {} st.worker = null; st.mode = '';
    },
  };
}
