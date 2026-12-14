// Trabalhador (thread separada): acha o corpo na imagem da câmera da frente sem travar o desenho da quadra.
import { FilesetResolver, PoseLandmarker } from '../mp/vision_bundle.js';
let lm = null;
self.onmessage = async (e) => {
  const d = e.data;
  if (d.t === 'init') {
    try {
      const fs = await FilesetResolver.forVisionTasks(new URL('../mp/wasm', import.meta.url).href, true);
      lm = await PoseLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: new URL('../mp/pose_landmarker_lite.task', import.meta.url).href, delegate: 'CPU' },
        runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      self.postMessage({ t: 'ready' });
    } catch (err) { self.postMessage({ t: 'error', msg: String((err && err.message) || err) }); }
    return;
  }
  if (d.t === 'frame') {
    let out = null, msg = '';
    try {
      const r = lm.detectForVideo(d.bmp, d.ts);
      if (r && r.landmarks && r.landmarks[0]) out = r.landmarks[0].slice(0, 13).map((p) => [p.x, p.y, p.visibility == null ? 1 : p.visibility]);
    } catch (err) { msg = String((err && err.message) || err); }
    try { d.bmp.close(); } catch (e2) {}
    self.postMessage({ t: 'res', lm: out, w: d.w, h: d.h, msg });
  }
};
