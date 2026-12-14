// Treinador VR — Tênis Jorge e Germano
// Quadra 3D em tela dividida (óculos VR Box) + raquete com sensor (Bluetooth / Web Bluetooth no app Bluefy).
import * as THREE from './three.module.min.js';
import { createHeadCam, HFOV } from './headcam.js?v=28';
import { createRacketCam, findColor, autoColor, colorName, diag } from './racketcam.js?v=28';
const APP_V = 28;   // versão: aparece no menu e no quadrinho da raquete
// o Safari pode guardar a página velha: se houver versão nova no site, recarrega sozinho com o número no endereço
fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json()).then((j) => {
  if (j && +j.v > APP_V && !location.search.includes('v=' + j.v)) location.replace(location.pathname + '?v=' + j.v);
}).catch(() => {});

const SVC = '6e7a0001-2c1d-4b3a-9f8e-7a6b5c4d3e2f';
const CHR = '6e7a0002-2c1d-4b3a-9f8e-7a6b5c4d3e2f';
const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const G = 9.81, BALL_R = 0.033;
const PZ = 12.5;            // jogador logo atrás da linha de base (z positivo), olhando para -Z
const PX_PER_MM = 6.04;     // pontos de tela por mm (iPhone Pro Max: 460 ppi / 3)
const Y = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- ajustes
const DEF = { hand: 'D', height: 177, side: 'fh', speed: 60, interval: 3.5, assist: '0.3', ipd: 63, fov: 95, auto: '1', rot: 'auto', eye: 58, voice: '1', spread: '0.12', tripod: 'front', depth: '1', tvIn: 85, tvDist: 2.5, tvH: 1.5, tvRef: 'centro', tvView: 4, tvZoom: 1, tvLift: 0, tvWalk: '5', tvSide: 0.5, tvScale: 'treino', tvVert: 'jogo', racketCam: '0', rcHide: '0', rcSize: 0.6, rcGain: 1, rcSmooth: 0.5, rcLift: 0, callOut: '1', vrRacket: '1', vrSize: 1, vrK: 550, vrCamRot: 0, vrCamMir: '0', vrCamCal: '0', vrPitch: 15, vrRes: '0', eyeY: 0, rcH: null, rcS: null, rcV: null, rcC: null, track: 'frente', faceFlip: '0', v: 2 };
const cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem('tvr_cfg') || '{}'));
if (cfg.v !== 2) { cfg.fov = DEF.fov; cfg.ipd = DEF.ipd; cfg.eye = DEF.eye; cfg.v = 2; }   // ajustes novos do óculos
const saveCfg = () => localStorage.setItem('tvr_cfg', JSON.stringify(cfg));
const cfgUI = [];
function syncUI() { for (const u of cfgUI) { u.el.value = cfg[u.key]; if (u.out) u.out.textContent = u.fmt(cfg[u.key]); } }
function bindCfg(id, key, fmt, num = true) {
  const el = $(id), out = $('v' + key[0].toUpperCase() + key.slice(1));
  el.value = cfg[key];
  const upd = () => { cfg[key] = num && el.type === 'range' ? +el.value : el.value; if (out) out.textContent = fmt(cfg[key]); saveCfg(); onCfg(); };
  el.addEventListener('input', upd); el.addEventListener('change', upd);
  if (out) out.textContent = fmt(cfg[key]);
  cfgUI.push({ el, key, out, fmt });
}
bindCfg('cfgHand', 'hand', (v) => v, false);
bindCfg('cfgHeight', 'height', (v) => (v / 100).toFixed(2).replace('.', ',') + ' m');
bindCfg('cfgSide', 'side', (v) => v, false);
bindCfg('cfgSpeed', 'speed', (v) => v + ' km/h');
bindCfg('cfgInterval', 'interval', (v) => String(v).replace('.', ',') + ' s');
bindCfg('cfgAssist', 'assist', (v) => v, false);
bindCfg('cfgIpd', 'ipd', (v) => v + ' mm');
bindCfg('cfgFov', 'fov', (v) => v + '°');
bindCfg('cfgAuto', 'auto', (v) => v, false);
bindCfg('cfgRot', 'rot', (v) => v, false);
bindCfg('cfgEye', 'eye', (v) => v + ' mm');
bindCfg('cfgVoice', 'voice', (v) => v, false);
bindCfg('cfgSpread', 'spread', (v) => v, false);
bindCfg('cfgTripod', 'tripod', (v) => v, false);
bindCfg('cfgDepth', 'depth', (v) => v, false);
const m2 = (v) => (+v).toFixed(2).replace('.', ',') + ' m';
bindCfg('cfgTvIn', 'tvIn', (v) => v + ' pol.');
bindCfg('cfgTvDist', 'tvDist', m2);
bindCfg('cfgTvH', 'tvH', m2);
bindCfg('cfgTvRef', 'tvRef', (v) => v, false);
bindCfg('cfgTvView', 'tvView', m2);
bindCfg('cfgTvZoom', 'tvZoom', (v) => (+v).toFixed(2).replace('.', ',') + '×');
bindCfg('cfgTvLift', 'tvLift', m2);
bindCfg('cfgTvScale', 'tvScale', (v) => v, false);
bindCfg('cfgTvVert', 'tvVert', (v) => v, false);
bindCfg('cfgRacketCam', 'racketCam', (v) => v, false);
bindCfg('cfgVrRacket', 'vrRacket', (v) => v, false);
bindCfg('cfgTvSide', 'tvSide', (v) => Math.round(+v * 100) + '%');
bindCfg('cfgTvWalk', 'tvWalk', (v) => v, false);
bindCfg('cfgTrack', 'track', (v) => v, false);
bindCfg('cfgFaceFlip', 'faceFlip', (v) => v, false);
function onCfg() { camera.fov = cfg.fov; updatePlayer(); }

// ---------------------------------------------------------------- cena
const canvas = $('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
// no óculos desenha com todos os pontos da tela (o iPhone tem 3 por ponto): a imagem fica mais nítida nas lentes
let curPR = Math.min(window.devicePixelRatio || 1, 2);
function setSharp(on) { curPR = Math.min(window.devicePixelRatio || 1, on ? 3 : 2); renderer.setPixelRatio(curPR); lastW = 0; }
const MAXANI = (() => { try { return Math.max(4, renderer.capabilities.getMaxAnisotropy() || 0); } catch (e) { return 4; } })();   // linhas da quadra nítidas de longe
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd0f5);
scene.fog = new THREE.Fog(0x8fd0f5, 45, 120);
const camera = new THREE.PerspectiveCamera(cfg.fov, 1, 0.03, 200);
const eyeCam = new THREE.PerspectiveCamera(cfg.fov, 1, 0.03, 200);

scene.add(new THREE.HemisphereLight(0xffffff, 0x3d5a3d, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(6, 18, 9); scene.add(sun);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAXANI;
  t.userData = { canvas: c, ctx: g }; return t;
}
function flat(w, d, color, y = 0, x = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m;
}

// céu
{
  const geo = new THREE.SphereGeometry(150, 24, 12);
  const col = [], p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = Math.max(0, p.getY(i) / 150);
    const c = new THREE.Color(0xcfe9fb).lerp(new THREE.Color(0x3d8fd6), Math.pow(t, 0.6));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
}
// chão e quadra (medidas oficiais)
flat(120, 120, 0x4c8a3c, -0.01);
flat(21, 38, 0x2f7a5a, 0.0);                  // área em volta da quadra
flat(10.97, 23.77, 0x2b5f9e, 0.002);          // quadra (duplas)
{
  const lm = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const L = (x1, z1, x2, z2, w = 0.05) => {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len + w, w), lm);
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(dz, dx);
    m.position.set((x1 + x2) / 2, 0.004, (z1 + z2) / 2); scene.add(m);
  };
  const BZ = 11.885, DX = 5.485, SX = 4.115, SZ = 6.4;
  L(-DX, BZ, DX, BZ, 0.1); L(-DX, -BZ, DX, -BZ, 0.1);
  L(-DX, -BZ, -DX, BZ); L(DX, -BZ, DX, BZ); L(-SX, -BZ, -SX, BZ); L(SX, -BZ, SX, BZ);
  L(-SX, SZ, SX, SZ); L(-SX, -SZ, SX, -SZ); L(0, -SZ, 0, SZ);
  L(0, BZ, 0, BZ - 0.1); L(0, -BZ, 0, -BZ + 0.1);
}
// rede
const netH = (x) => 0.914 + (1.07 - 0.914) * Math.min(1, (x / 6.4) ** 2);
{
  const tex = canvasTex(64, 64, (g, w, h) => { g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(320, 26);
  const geo = new THREE.PlaneGeometry(12.8, 1, 64, 1), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) > 0 ? netH(x) : 0.02); }
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
  const pts = []; for (let i = 0; i <= 40; i++) { const x = -6.4 + 12.8 * i / 40; pts.push(new THREE.Vector3(x, netH(x), 0)); }
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.025, 6), new THREE.MeshLambertMaterial({ color: 0xffffff })));
  for (const sx of [-6.4, 6.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 10), new THREE.MeshLambertMaterial({ color: 0x1f2937 }));
    post.position.set(sx, 0.55, 0); scene.add(post);
  }
}
// alambrado e faixa (o de trás some quando a visão da TV fica atrás dele, senão a tela fica toda verde)
let backWall = null;
{
  const fm = new THREE.MeshLambertMaterial({ color: 0x1d4730, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  const wall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.6), fm); m.position.set(x, 1.8, z); m.rotation.y = ry; scene.add(m); return m; };
  wall(21, 0, -19, 0); backWall = wall(21, 0, 19, 0); wall(38, -10.5, 0, Math.PI / 2); wall(38, 10.5, 0, Math.PI / 2);
  const banner = canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = '#0b1120'; g.fillRect(0, 0, w, h); g.fillStyle = '#f59e0b';
    g.font = 'bold 72px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TÊNIS JORGE E GERMANO', w / 2, h / 2 + 4);
  });
  const b = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.25), new THREE.MeshBasicMaterial({ map: banner }));
  b.position.set(0, 1.1, -18.95); scene.add(b);
}
// placar
const board = canvasTex(1024, 300, () => {});
{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.05), new THREE.MeshBasicMaterial({ map: board }));
  m.position.set(0, 4.9, -18.9); scene.add(m);
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4, 0.15), new THREE.MeshLambertMaterial({ color: 0x111827 }));
  pole.position.set(0, 1.9, -19.05); scene.add(pole);
}
// lançador de bolas
const machine = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.6), new THREE.MeshLambertMaterial({ color: 0x374151 }));
  body.position.y = 0.375; machine.add(body);
  const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.3, 14), new THREE.MeshLambertMaterial({ color: 0xf59e0b }));
  hop.position.y = 0.9; machine.add(hop);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 12), new THREE.MeshLambertMaterial({ color: 0x111827 }));
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.6, 0.35); machine.add(barrel);
  machine.position.set(0, 0, -12.6); scene.add(machine);
}

// luz na boca da máquina quando ela lança
const machineLight = new THREE.PointLight(0xfff3a0, 0, 6); machineLight.position.set(0, 0.8, -12.0); scene.add(machineLight);
let flashT = 0; const flashMachine = () => { flashT = 0.5; };
// bola, sombra e marcador
function makeBall() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 18, 12), new THREE.MeshLambertMaterial({ color: 0xe6ff3a, emissive: 0x6b7a00 }));
  m.visible = false; scene.add(m);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.visible = false; scene.add(sh);
  return [m, sh];
}
const [ball, shadow] = makeBall();     // bola que vem
const [ball2, shadow2] = makeBall();   // bola que volta depois da batida
const marker = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 24), new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, depthWrite: false }));
marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);

// ---------------------------------------------------------------- raquete (origem = ponta do cabo, eixo +Y ao longo da raquete)
const HEAD_Y = 0.50;
const racket = new THREE.Group();
{
  const black = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const frameM = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.016, 0.2, 10), black); grip.position.y = 0.1; racket.add(grip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 10), black); cap.position.y = 0.006; racket.add(cap);
  const bar = (a, b, r, m) => {
    const d = new THREE.Vector3().subVectors(b, a), mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m);
    mesh.position.copy(a).addScaledVector(d, 0.5); mesh.quaternion.setFromUnitVectors(Y, d.normalize()); racket.add(mesh);
  };
  bar(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.075, 0.355, 0), 0.008, frameM);
  bar(new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(-0.075, 0.355, 0), 0.008, frameM);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 8, 56), frameM);
  ring.scale.set(0.128, 0.162, 0.14); ring.position.y = HEAD_Y; racket.add(ring);
  const st = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(245,245,245,0.9)'; g.lineWidth = 3;
    for (let i = 8; i < w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  });
  const strings = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: st, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
  strings.scale.set(0.122, 0.156, 1); strings.position.y = HEAD_Y; racket.add(strings);
}
racket.visible = false; scene.add(racket);
// rastro da cabeça da raquete
const TRAIL = 18;
const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 3), 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.6 }));
trail.frustumCulled = false; scene.add(trail);
const trailPts = [];

// ---------------------------------------------------------------- painel na frente dos olhos
const hudTex = canvasTex(768, 256, () => {});
const hud = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.4), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
hud.renderOrder = 10; scene.add(hud);
let hudMsg = { big: '', color: '#fff', small: '', until: 0 };
const showMsgReal = (...a) => showMsg(...a);
function showMsg(big, color = '#ffffff', small = '', secs = 2.2) { hudMsg = { big, color, small, until: performance.now() + secs * 1000 }; drawHud(); }
let hudStatus = '';
function drawHud() {
  const g = hudTex.userData.ctx, w = 768, h = 256; g.clearRect(0, 0, w, h);
  const now = performance.now(); g.textAlign = 'center'; g.textBaseline = 'middle';
  if (tv && (tvCal || camGuide || rc.step)) { hudTex.needsUpdate = true; return; }   // no ajuste da TV nada cobre a quadra: o retorno vai na faixa do canto
  if (now < hudMsg.until) {
    g.fillStyle = 'rgba(2,6,23,0.55)'; roundRect(g, 84, 18, 600, hudMsg.small ? 170 : 120, 26); g.fill();
    g.fillStyle = hudMsg.color; g.font = 'bold 84px system-ui,sans-serif'; g.fillText(hudMsg.big, w / 2, 80);
    if (hudMsg.small) { g.fillStyle = '#e2e8f0'; g.font = '600 40px system-ui,sans-serif'; g.fillText(hudMsg.small, w / 2, 152); }
  }
  if (hudStatus) { g.fillStyle = '#fde68a'; g.font = '600 34px system-ui,sans-serif'; g.fillText(hudStatus, w / 2, 226); }
  if (vr && now < helpUntil) {   // no óculos a lista do que falar aparece no painel, nas duas lentes
    g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(2,6,23,0.82)'; roundRect(g, 8, 4, w - 16, h - 8, 20); g.fill();
    g.textAlign = 'left'; g.font = '600 31px system-ui,sans-serif';
    HELP_VR.forEach((line, i) => { g.fillStyle = i === 0 ? '#22d3ee' : '#f8fafc'; g.fillText(line, 28, 30 + i * 39); });
  }
  hudTex.needsUpdate = true;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// ---------------------------------------------------------------- placar
const stats = { balls: 0, hits: 0, inn: 0, net: 0, out: 0, miss: 0, best: 0, last: 0, streak: 0, bestStreak: 0 };
function drawBoard() {
  const g = board.userData.ctx, w = 1024, h = 300;
  g.fillStyle = '#0b1120'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f59e0b'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#f59e0b'; g.font = 'bold 44px system-ui,sans-serif';
  g.fillText('TREINADOR VR', 36, 52);
  g.textAlign = 'right'; g.fillStyle = '#94a3b8'; g.font = '600 34px system-ui,sans-serif';
  g.fillText(`bolas ${stats.balls}`, w - 36, 52);
  const cell = (x, label, val, col) => {
    g.textAlign = 'center'; g.fillStyle = '#94a3b8'; g.font = '600 30px system-ui,sans-serif'; g.fillText(label, x, 128);
    g.fillStyle = col; g.font = 'bold 76px system-ui,sans-serif'; g.fillText(val, x, 200);
  };
  cell(130, 'acertos', stats.hits, '#e2e8f0'); cell(330, 'dentro', stats.inn, '#10b981'); cell(520, 'rede', stats.net, '#ef4444');
  cell(700, 'fora', stats.out, '#f97316'); cell(880, 'sequência', stats.streak, '#22d3ee');
  g.textAlign = 'center'; g.fillStyle = '#cbd5e1'; g.font = '600 30px system-ui,sans-serif';
  g.fillText(`último golpe ${stats.last} km/h · melhor ${stats.best} km/h · melhor sequência ${stats.bestStreak}`, w / 2, 270);
  board.needsUpdate = true;
}
drawBoard();

// ---------------------------------------------------------------- som
let ac = null;
function ensureAudio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
function tone(f, d, type = 'sine', vol = 0.18, f2 = 0, delay = 0) {
  if (!ac) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, vol = 0.3) {
  if (!ac) return; const n = ac.sampleRate * d, buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800;
  s.buffer = buf; g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start();
}
// ruído curto filtrado (estalos)
function burst(d, vol, freq, q = 1, delay = 0, dest = null) {
  if (!ac) return; const n = Math.max(1, Math.floor(ac.sampleRate * d)), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  s.buffer = buf; g.gain.value = vol; s.connect(f).connect(g).connect(dest || ac.destination); s.start(ac.currentTime + delay);
}
// batida da bola nas cordas: estalo seco e brilhante, o "pong" das cordas, o corpo da bola e um eco curto de quadra.
// k: força da batida (golpe mais rápido, som mais forte e mais agudo)
function racketPock(k = 1) {
  if (!ac) return; k = Math.max(0.5, Math.min(1.4, k));
  const t = ac.currentTime, out = ac.createGain(); out.gain.value = 0.85 * k; out.connect(ac.destination);
  const d = ac.createDelay(); d.delayTime.value = 0.075; const fb = ac.createGain(); fb.gain.value = 0.16; out.connect(d); d.connect(fb); fb.connect(ac.destination);
  burst(0.010, 0.9, 3000 + 600 * k, 0.9, 0, out);   // estalo das cordas
  burst(0.030, 0.4, 1300, 2.5, 0, out);               // ar e feltro da bola
  const ping = (f, f2, dur, vol, type) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  };
  ping(1000 + 150 * k, 850, 0.055, 0.32, 'sine');     // o "pong" das cordas
  ping(520, 420, 0.085, 0.2, 'triangle');              // corpo da bola
  ping(170, 115, 0.07, 0.22, 'sine');                  // pancada no cabo
}
const sfx = {
  launch: () => tone(260, 0.18, 'triangle', 0.12, 120),
  hit: (k = 1) => racketPock(k),
  bounce: () => { burst(0.016, 0.28, 900, 1.4); tone(240, 0.05, 'sine', 0.07, 170); },
  toss: () => tone(330, 0.12, 'sine', 0.05, 480),
  inn: () => { tone(880, 0.12, 'sine', 0.16); tone(1320, 0.18, 'sine', 0.16, 0, 0.11); },
  out: () => tone(220, 0.35, 'sawtooth', 0.08, 150),
  net: () => tone(110, 0.3, 'square', 0.08),
  ok: () => tone(660, 0.12, 'sine', 0.15),
};
// sayUntil: até quando o microfone deve ignorar o que ouve (para não obedecer à própria fala que sai da TV)
let sayUntil = 0;
function say(t) {
  sayUntil = Math.max(sayUntil, performance.now() + 900 + t.length * 75);
  try { const u = new SpeechSynthesisUtterance(t); u.lang = 'pt-BR'; u.rate = 1.05; u.onend = () => { sayUntil = Math.min(sayUntil, performance.now() + 600); }; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}
const speaking = () => performance.now() < sayUntil || (window.speechSynthesis && speechSynthesis.speaking);

// ---------------------------------------------------------------- jogador e cabeça
const player = { eye: new THREE.Vector3(), shoulder: new THREE.Vector3(), shoulder0: new THREE.Vector3(), side: 1 };
function updatePlayer() {
  const h = cfg.height / 100;
  player.side = cfg.hand === 'E' ? -1 : 1;
  player.eye.set(0, h - 0.11, PZ);
  player.shoulder0.set(player.side * 0.19, h - 0.36, PZ);
  player.shoulder.copy(player.shoulder0).add(bodyOff);
}
// ---------------------------------------------------------------- app do iPhone (câmera mede a posição; Bluetooth pelo app)
const NATIVE = !!window.__nativeApp;
const nat = { q: null, p: new THREE.Vector3(), p0: null, track: '', pkts: 0 };
let tvWalkZ = 0, tvWalkY = 0;   // modo TV: quanto você andou na quadra para a frente (negativo) ou para trás
const bodyOff = new THREE.Vector3();   // quanto o corpo andou desde o recentrar (já virado para a quadra)
window.__native = {
  frame(px, py, pz, qx, qy, qz, qw, pkts, track) {
    if (qw !== undefined && qw !== null) {
      nat.q = nat.q || new THREE.Quaternion(); nat.q.set(qx, qy, qz, qw); nat.p.set(px, py, pz);
      if (!nat.p0) nat.p0 = nat.p.clone();
      gotOri = true;
    }
    nat.track = track || '';
    if (pkts) for (const b of pkts) onPacket(new DataView(new Uint8Array(b).buffer));
  },
  bt(state, name) {
    if (state === 'connected') { device = { name: name || 'Raquete' }; sens.connected = true; demo = false; sens.btn = -1; $('btCal').disabled = false; $('btRecenter').disabled = false; sfx.ok(); }
    else if (state === 'searching') setBt('Procurando a raquete… ligue a placa perto do celular.');
    else if (state === 'off') setBt('O Bluetooth do celular está desligado ou sem permissão para o app.');
    else { sens.connected = false; setBt('A raquete desconectou. Tentando de novo…'); }
  },
};
updatePlayer();

let devOri = null, gotOri = false;
window.addEventListener('deviceorientation', (e) => { if (e.alpha != null) { devOri = e; gotOri = true; } });
const headQ = new THREE.Quaternion(), headYaw = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
const qx90 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), zee = new THREE.Vector3(0, 0, 1), eul = new THREE.Euler();
const realAngle = () => (screen.orientation && screen.orientation.angle != null ? screen.orientation.angle : (window.orientation || 0));
// quando a tela está travada em pé, a página mesma gira a imagem (vrRot = 90 ou -90)
let vrRot = 0;
const screenAngle = () => (vrRot ? vrRot : realAngle());
// lado para onde o celular está deitado, pela gravidade: 90 = topo para a esquerda, -90 = topo para a direita
function guessRot() {
  if (cfg.rot === '90') return 90;
  if (cfg.rot === '-90') return -90;
  if (!devOri || devOri.beta == null || devOri.gamma == null) return 90;
  const upx = -Math.sin(devOri.gamma * DEG) * Math.cos(devOri.beta * DEG);
  if (Math.abs(upx) < 0.5) return vrRot || 90;   // celular muito inclinado: mantém como está
  return upx > 0 ? 90 : -90;
}
// ---------------------------------------------------------------- câmera no tripé (iPhone antigo filmando a bola de tênis presa no óculos)
const trip = { src: 'peer', peer: null, conn: null, code: '', connected: false, ok: false, lastT: 0, okT: 0, raw: null, ref: null, sm: null };
const setTrip = (t, cls = '') => { $('tripTxt').textContent = t; $('tripDot').className = 'dot ' + cls; };
// posição vista pela câmera -> quadra (x = sua direita, y = para cima, z = para trás)
function tripToCourt(a, b, c) {
  if (trip.src === 'face') return new THREE.Vector3(-a, b, c);   // câmera da frente: sempre na sua frente
  if (cfg.tripod === 'right') return new THREE.Vector3(-c, b, -a);
  if (cfg.tripod === 'left') return new THREE.Vector3(c, b, a);
  return new THREE.Vector3(-a, b, c);
}
function onTripod(d) {
  if (!d || d.t !== 'pos') return;
  const now = performance.now(); trip.lastT = now;
  if (!d.ok) { trip.ok = false; return; }
  const p = tripToCourt(d.a, d.b, d.c);
  if (!trip.sm) trip.sm = p.clone();
  else {   // suaviza: lados e altura respondem rápido; frente e trás (medidos pelo tamanho da bola) mais devagar
    const ax = 0.6, az = trip.src === 'face' ? 0.12 : 0.18;
    const fr = cfg.tripod === 'front' || trip.src === 'face', kx = fr ? ax : az, kz = fr ? az : ax;
    trip.sm.x += (p.x - trip.sm.x) * kx; trip.sm.y += (p.y - trip.sm.y) * ax; trip.sm.z += (p.z - trip.sm.z) * kz;
  }
  trip.raw = trip.sm.clone(); trip.ok = true; trip.okT = now;
  if (!trip.ref) trip.ref = trip.raw.clone();
}
function connectTripod() {
  const code = ($('tripCode').value || '').replace(/\D/g, '');
  if (code.length !== 4) { setTrip('Digite os 4 números que aparecem no iPhone do tripé.', 'bad'); return; }
  if (typeof Peer === 'undefined') { setTrip('Não carregou a parte de conexão. Recarregue a página.', 'bad'); return; }
  localStorage.setItem('tvr_trip_code', code); trip.code = code;
  try { trip.conn && trip.conn.close(); trip.peer && trip.peer.destroy(); } catch (e) {}
  setTrip('Conectando à câmera ' + code + '…');
  trip.peer = new Peer();
  trip.peer.on('open', () => {
    const c = trip.peer.connect('tenisjg-vr-' + code, { serialization: 'json', reliable: false });
    trip.conn = c;
    c.on('open', () => { trip.src = 'peer'; if (face.cam.running) face.cam.stop(); trip.connected = true; trip.ref = null; trip.sm = null; setTrip('Câmera ' + code + ' conectada', 'on'); sfx.ok(); });
    c.on('data', (d) => { if (trip.src !== 'face') onTripod(d); });
    c.on('close', () => { trip.connected = false; setTrip('A câmera desconectou. Tentando de novo…', 'bad'); setTimeout(() => { if (!trip.connected && trip.code === code) connectTripod(); }, 3000); });
  });
  trip.peer.on('error', (e) => {
    const t = e && e.type === 'peer-unavailable' ? 'Não achei a câmera ' + code + '. Confira o código e se a página da câmera está aberta.' : 'Erro na conexão com a câmera (' + (e && e.type ? e.type : 'erro') + ').';
    trip.connected = false; setTrip(t, 'bad');
  });
}
// ---------------------------------------------------------------- câmera da frente deste iPhone (modo TV, sem tripé)
// A câmera fica logo abaixo da TV. No recentrar ela aprende a sua distância (a marcada no menu) e quanto está inclinada.
const face = { cam: null, last: null, k: 1, tilt: 0, cal: false };
const setFace = (t, cls = '') => { const a = document.getElementById('faceTxt'), b = document.getElementById('faceDot'); if (a) a.textContent = t; if (b) b.className = 'dot ' + cls; };
function faceCamY() { const S = tvScreen(16, 9, true); return S.y - S.h / 2 - 0.05; }
function faceFeed(m) {
  face.raw = m; face.rawT = performance.now(); if (m && m.ok) { face.good = m; face.goodT = face.rawT; } if (camGuide) guideTick();
  if (!m.ok) { onTripod({ t: 'pos', ok: 0 }); return; }
  face.last = m;
  if (!face.cal) { faceCalibrate(); return; }
  const c = Math.cos(face.tilt), s = Math.sin(face.tilt), k = face.k;
  onTripod({ t: 'pos', ok: 1, a: k * m.a, b: k * (m.b * c + m.c * s), c: k * (-m.b * s + m.c * c) });
}
function faceCalibrate() {
  const m = face.last; if (!m) return false;
  const D = +cfg.tvDist || 2.5;
  face.k = Math.max(0.5, Math.min(2, D / Math.max(0.3, m.c)));
  const want = Math.atan2(player.eye.y - faceCamY(), D), seen = Math.atan2(m.b, m.c);
  face.tilt = Math.max(-35 * DEG, Math.min(35 * DEG, want - seen));
  face.cal = true; trip.sm = null; trip.ref = null; faceFeed(m); if (trip.raw) trip.ref = trip.raw.clone();
  return true;
}
async function startFace() {
  if (!face.cam) face.cam = createHeadCam({ onPos: faceFeed, onStatus: setFace, flip: () => cfg.faceFlip === '1' });
  trip.src = 'face'; trip.connected = true; trip.ref = null; trip.sm = null; trip.okT = performance.now(); face.cal = false;
  const ok = await face.cam.start();
  if (!ok) { trip.connected = false; trip.src = 'peer'; return false; }
  const pv = document.getElementById('facePrev'); if (pv && face.cam.video && !pv.contains(face.cam.video)) pv.appendChild(face.cam.video);
  return true;
}
// ---- câmera de trás (no óculos o iPhone fica de frente para a quadra: ela vê a raquete como os seus olhos veriam)
const bc = { video: null, stream: null, running: false, err: '' };
const BACK_HFOV = 65 * DEG;   // campo da câmera de trás do iPhone, no lado comprido da imagem
async function startBackCam() {
  if (bc.running) return true;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { bc.err = 'este navegador não abre a câmera'; return false; }
    bc.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } }, audio: false });
    const v = bc.video || document.createElement('video');
    if (v.setAttribute) v.setAttribute('playsinline', ''); v.playsInline = true; v.muted = true; v.autoplay = true;
    if (v.style) v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1';
    if (!v.parentNode && document.body && document.body.appendChild) document.body.appendChild(v);
    v.srcObject = bc.stream; try { await v.play(); } catch (e) {}
    bc.video = v; bc.running = true; bc.err = ''; return true;
  } catch (e) { bc.err = (e && e.name === 'NotAllowedError') ? 'a câmera não foi liberada' : 'não consegui abrir a câmera de trás'; return false; }
}
function stopBackCam() { try { bc.stream && bc.stream.getTracks().forEach((t) => t.stop()); } catch (e) {} bc.stream = null; bc.running = false; }
function rcOnVR() { return vr && cfg.vrRacket === '1' && cfg.rcH != null && bc.running; }
// ponto na imagem da câmera de trás -> direção no olho (x para a direita, y para cima, -z para a frente).
// Com a tela travada em pé a imagem vem deitada; cr gira 90 graus por vez e mir espelha (acertados sozinhos em "acertar câmera")
function bcDir(nx, ny, vw, vh, gr, cr, mir, out) {
  const x = nx - 0.5, y = ny - 0.5; let ax, ay;
  if (vh > vw) { if (gr > 0) { ax = y * vh; ay = x * vw; } else { ax = -y * vh; ay = -x * vw; } }
  else { ax = x * vw; ay = -y * vh; }
  cr = ((+cr || 0) % 360 + 360) % 360;
  if (cr === 90) [ax, ay] = [-ay, ax]; else if (cr === 180) { ax = -ax; ay = -ay; } else if (cr === 270) [ax, ay] = [ay, -ax];
  if (mir) ax = -ax;
  const f = Math.max(vw, vh) / 2 / Math.tan(BACK_HFOV / 2);
  return (out || new THREE.Vector3()).set(ax / f, ay / f, -1).normalize();
}
// ---- acertar a câmera: raquete parada, cabeça mexendo. O lado certo da imagem é o que deixa a raquete parada no mundo
const oc = { on: false, t0: 0, s: [], lastMsg: 0, lastSay: 0 };
const ocE = new THREE.Euler(), ocQ = new THREE.Quaternion();
function orientStart() {
  if (!vr) return;
  if (!bc.running) { startBackCam().then((ok) => (ok ? orientStart() : say('Não consegui abrir a câmera de trás. ' + bc.err))); return; }
  if (cfg.rcH == null) { colorStart(); return; }
  rc.step = null; paused = true; Object.assign(oc, { on: true, t0: performance.now(), s: [], lastMsg: performance.now(), lastSay: performance.now() });
  showMsg('Acertar a câmera', '#22d3ee', 'raquete parada, mexa só a cabeça', 7);
  say('Vamos acertar a câmera. Segure a raquete parada na sua frente e mexa só a cabeça, devagar, para cima, para baixo e para os lados.');
}
function orientSample(r, v, d) {
  oc.s.push({ nx: r.nx, ny: r.ny, vw: v.videoWidth, vh: v.videoHeight, gr: guessRot(), d, q: camera.quaternion.clone(), p: camera.position.clone() });
  if (oc.s.length > 500) oc.s.splice(1, 1);
}
// quanto a cabeça mexeu durante o acerto, em graus: para cima e para baixo, e para os lados
function orientRange() {
  if (oc.s.length < 2) return { up: 0, side: 0 };
  const q0i = oc.s[0].q.clone().invert(); let a = 0, b = 0, c = 0, e = 0;
  for (const s of oc.s) { ocE.setFromQuaternion(ocQ.copy(q0i).multiply(s.q), 'YXZ'); a = Math.min(a, ocE.x); b = Math.max(b, ocE.x); c = Math.min(c, ocE.y); e = Math.max(e, ocE.y); }
  return { up: (b - a) / DEG, side: (e - c) / DEG };
}
function orientTick(now) {
  if (!oc.on) return;
  const el = (now - oc.t0) / 1000, g = orientRange(), seen = oc.s.length >= 20;
  if (seen && g.up >= 10 && g.side >= 10 && el > 4) { orientFinish(); return; }
  if (el > 25) { orientEnd(false, seen ? 'a cabeça mexeu pouco' : 'não vi a raquete'); return; }
  if (el > 6 && now - oc.lastMsg > 3500) {
    const falta = !seen ? 'raquete no meio da visão' : g.up < 10 ? 'cabeça para cima e para baixo' : 'cabeça para os lados';
    oc.lastMsg = now; showMsg('Acertar a câmera', '#22d3ee', falta, 3.6);
    if (now - oc.lastSay > 7000) { oc.lastSay = now; say(!seen ? 'Não estou vendo a raquete. Deixe ela no meio da visão.' : 'Agora mexa a ' + falta + '.'); }
  }
}
function orientFinish() {
  const m = new THREE.Vector3(), res = [];
  for (let k = 0; k < 8; k++) {
    const cr = (k & 3) * 90, mir = k >= 4;
    const ws = oc.s.map((s) => bcDir(s.nx, s.ny, s.vw, s.vh, s.gr, cr, mir).multiplyScalar(s.d).applyQuaternion(s.q).add(s.p));
    m.set(0, 0, 0); ws.forEach((w) => m.add(w)); m.divideScalar(ws.length);
    let sp = 0; ws.forEach((w) => { sp += w.distanceTo(m); }); res.push({ cr, mir, sp: sp / ws.length });
  }
  res.sort((a, b) => a.sp - b.sp); oc.res = res;
  const b = res[0], b2 = res[1];
  if (b.sp > 0.14 || b2.sp < b.sp * 1.5) { orientEnd(false, 'a raquete mexeu junto'); return; }
  cfg.vrCamRot = b.cr; cfg.vrCamMir = b.mir ? '1' : '0'; cfg.vrCamCal = '1'; saveCfg(); rc.seenT = 0;
  orientEnd(true);
}
function orientEnd(ok, why) {
  if (!oc.on) return; oc.on = false; paused = false;
  if (ok) { sfx.ok(); showMsg('Câmera acertada', '#10b981', 'a raquete fica no lugar', 3); say('Pronto, câmera acertada. Agora a raquete fica parada quando você mexe a cabeça. Diga lançar bola.'); }
  else if (why) { showMsg('Não deu para acertar', '#fde68a', why, 4); say('Não deu para acertar a câmera, ' + why + '. Para tentar de novo, diga acertar câmera.'); }
}
// ---- teste de foco: um quadro com letras nítidas na frente, enquanto você gira a rodinha do óculos e acerta os olhos pela voz
const fm = { on: false, mesh: null };
function focusChart() {
  if (fm.mesh) return fm.mesh;
  const t = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000000'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [[150, 'E F P', 95], [90, 'T O Z L', 225], [56, 'L P E D F C', 320], [36, 'F E L O P Z D', 385], [24, 'D E F P O T E C', 430]].forEach(([sz, txt, y]) => { g.font = 'bold ' + sz + 'px system-ui,sans-serif'; g.fillText(txt, w / 2, y); });
    g.fillStyle = '#000000'; for (let i = 0; i < 12; i++) g.fillRect(60 + i * 8, 40, 3, 420);   // linhas finas: ficam separadas quando está nítido
    for (let i = 0; i < 12; i++) g.fillRect(w - 156 + i * 8, 40, 3, 420);
    g.fillStyle = '#e11d48'; g.fillRect(w / 2 - 2, 470, 4, 36); g.font = '600 26px system-ui,sans-serif'; g.fillStyle = '#334155'; g.fillText('uma linha vermelha só = olhos certos', w / 2, 490 - 64 + 64);
  });
  fm.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: t, depthTest: false, depthWrite: false, fog: false }));
  fm.mesh.renderOrder = 998; fm.mesh.visible = false; scene.add(fm.mesh); return fm.mesh;
}
function focusStart() {
  if (!vr) return; focusChart().visible = true; fm.on = true; paused = true;
  say('Teste de foco. Gire a rodinha de cima do óculos devagar, para um lado e para o outro, até as letras pequenas ficarem nítidas. Se as letras aparecerem dobradas, diga olhos mais juntos ou olhos mais separados. Quando ficar bom, diga pronto.');
}
function focusEnd(keep) {
  if (!fm.on) return; fm.on = false; if (fm.mesh) fm.mesh.visible = false; paused = false;
  if (keep) { saveCfg(); saved = JSON.stringify(cfg); pending = false; sfx.ok(); showMsg('Foco guardado', '#10b981', '', 2); say('Foco guardado. Pode jogar.'); }
  else if (pending && saved) { Object.assign(cfg, JSON.parse(saved)); pending = false; syncUI(); onCfg(); say('Deixei como estava.'); }
}
// no óculos a vista pode olhar um pouco acima da cabeça: você abaixa a cabeça para a câmera ver a raquete e a quadra continua de frente
const viewQ = new THREE.Quaternion(), pitchQ = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0);
function vrPitchDeg() { return vr && cfg.vrRacket === '1' && !sens.connected && !demo ? Math.max(0, Math.min(40, +cfg.vrPitch || 0)) : 0; }
function viewQuat() { return viewQ.copy(camera.quaternion).multiply(pitchQ.setFromAxisAngle(XA, vrPitchDeg() * DEG)); }
// raquete vista pela câmera de trás: direção pelo ponto na imagem, distância pelo tamanho da mancha colorida
function rcDetectVR() {
  if (!(vr && cfg.vrRacket === '1' && bc.running)) return;
  const v = bc.video; if (!v || !v.videoWidth) return;
  const now = performance.now(); if (now - rc.lastT < 30) return; rc.lastT = now;
  if (!rc.cam) rc.cam = createRacketCam();
  const px = rc.cam.grab(v); if (!px) return;
  if (rc.step) { colorTick(px, now); return; }
  if (cfg.rcH == null) return;
  const W = rc.cam.W, H = rc.cam.H;
  const r = findColor(px, W, H, { h: +cfg.rcH, s: +cfg.rcS, v: +cfg.rcV, c: cfg.rcC == null ? null : +cfg.rcC }, W * 0.35);
  if (r.ok && r.n < rcMinN()) { r.ok = false; r.small = true; }
  rc.found = !!r.ok; rc.last = r;
  if (!r.ok) { if (oc.on) orientTick(now); return; }
  if (rc.calN) { cfg.vrK = Math.round(r.n * 0.36); saveCfg(); rc.calN = false; }   // na gravação da cor a raquete estava a um braço (uns 60 cm)
  let d = Math.sqrt((+cfg.vrK || 550) / Math.max(20, r.n)); d = Math.max(0.3, Math.min(1.6, d));
  // raquete cortada na borda da imagem: o tamanho engana, fica a última distância boa
  const edge = Math.min(r.nx, 1 - r.nx, r.ny, 1 - r.ny) < 0.13;
  if (edge) d = rc.d && now - rc.seenT < 600 ? rc.d : 0.65;
  if (oc.on) { if (!edge) orientSample(r, v, d); orientTick(now); }
  rc.d = rc.d && now - rc.seenT < 300 ? rc.d * 0.6 + d * 0.4 : d;   // a distância pelo tamanho treme: suaviza mais
  // ponto na imagem -> direção no olho; o giro do olho (cabeça) leva para a quadra, então levantar a cabeça não leva a raquete junto
  const dir = bcDir(r.nx, r.ny, v.videoWidth, v.videoHeight, guessRot(), +cfg.vrCamRot || 0, cfg.vrCamMir === '1').multiplyScalar(rc.d * (+cfg.rcGain || 1));
  const w = dir.applyQuaternion(camera.quaternion).add(camera.position); w.y += +cfg.rcLift || 0;
  const gapR = (now - rc.seenT) / 1000;
  if (rc.seenT && gapR < 0.3) w.lerp(rc.world, Math.max(0, Math.min(0.9, +cfg.rcSmooth || 0)) * 0.5);   // no óculos a raquete está em tamanho real: treme menos, suaviza menos
  if (rc.seenT && gapR < 0.2 && gapR > 0.005) { rc.vel.subVectors(w, rc.world).divideScalar(gapR).multiplyScalar(0.7).add(rc.vel.multiplyScalar(0.3)); rc.spd = rc.vel.length(); }
  else { rc.vel.set(0, 0, 0); rc.spd = 0; }
  rc.world.copy(w); rc.seenT = now;
}
// ---- raquete de verdade vista pela câmera da frente (cartolina colorida presa nas cordas)
const rc = { cam: null, world: new THREE.Vector3(), vel: new THREE.Vector3(), seenT: 0, lastT: 0, step: null, found: false, last: null, dbgT: 0 };
const rcM = new THREE.Matrix4();
function rcOn() { return tv && cfg.racketCam === '1' && cfg.rcH != null && trip.src === 'face' && !!(face.cam && face.cam.running); }
// ponto visto pela câmera (a, b, c em metros, sem a escala k) -> quadra, relativo à câmera
function camToRoom(a, b, c) {
  const k = face.k, co = Math.cos(face.tilt), si = Math.sin(face.tilt);
  return new THREE.Vector3(-k * a, k * (b * co + c * si), k * (-b * si + c * co));
}
function rcDetect() {
  const on = tv && (cfg.racketCam === '1' || !!rc.step) && face.cam && face.cam.running;
  rcBox(on && !camGuide);
  if (!on) return;
  const v = face.cam.video; if (!v || !v.videoWidth) { rcSay('Raquete: câmera ainda ligando'); return; }
  const now = performance.now(); if (now - rc.lastT < 30) return; rc.lastT = now;   // ~30 vezes por segundo
  if (!rc.cam) rc.cam = createRacketCam();
  const px = rc.cam.grab(v); if (!px) { rcSay('Raquete: não consegui ler a câmera'); return; }
  if (rc.step) { colorTick(px, now); return; }
  if (cfg.rcH == null) { rcDraw(px, null); rcSay('Raquete: cor não gravada. Diga "cor" ou toque em Cor da raquete'); return; }
  const r = findColor(px, rc.cam.W, rc.cam.H, { h: +cfg.rcH, s: +cfg.rcS, v: +cfg.rcV, c: cfg.rcC == null ? null : +cfg.rcC });
  // o rosto pode sumir atrás da raquete: usa o último que viu (até 3 s)
  const m = face.raw && face.raw.ok ? face.raw : (face.good && now - face.goodT < 3000 ? face.good : null);
  // a câmera da cabeça pode estar girando a imagem: põe o ponto na mesma posição da imagem girada
  const rot = face.cam.rot || 0;
  let u = r.nx, w2 = r.ny, vw = v.videoWidth, vh = v.videoHeight;
  if (rot === 90) { [u, w2] = [1 - r.ny, r.nx]; [vw, vh] = [vh, vw]; }
  else if (rot === -90) { [u, w2] = [r.ny, 1 - r.nx]; [vw, vh] = [vh, vw]; }
  const fpx = Math.max(vw, vh) / 2 / Math.tan(HFOV / 2);
  // não conta como raquete: um pedacinho pequeno, ou um pedaço não muito grande no rosto, pescoço ou gola da camisa
  if (r.ok && r.n < rcMinN()) { r.ok = false; r.small = true; }
  if (r.ok && m && r.n < rcMinN() * 2.5) {
    const hp = 0.15 * fpx / m.c;   // largura da cabeça na imagem, em pixels do vídeo
    const dx = Math.abs(u - m.nx) * vw / hp, dy = (w2 - m.ny) * vh / hp;
    if (dx < 1.5 && dy > -1 && dy < 2.5) { r.ok = false; r.body = true; }
  }
  rc.found = !!r.ok; rc.last = r;
  rcSeen(now, r.ok);
  rcDraw(px, r);
  const pct = Math.round(r.n / (rc.cam.W * rc.cam.H) * 1000) / 10;
  if (now - (rc.diagT || 0) > 500) { rc.diagT = now; autoColor(px, rc.cam.W, rc.cam.H); rcDiag(r); }
  if (!r.ok) { rcSay(r.body ? 'Raquete: não achada (ignorei um pedaço perto do rosto)' : r.weak > 30 ? 'Raquete: vejo a cor, mas fraca. Acenda mais luz' : 'Raquete: não achada'); return; }
  if (!m) { rcSay('Raquete achada (' + pct + '%), mas não vejo seu rosto'); return; }
  rcSay('Raquete achada (' + pct + '%)');
  const c = Math.max(0.4, m.c - 0.15 / face.k);   // a raquete fica mais ou menos na distância do corpo
  let a = (u - 0.5) * vw * c / fpx; const b = -(w2 - 0.5) * vh * c / fpx;
  if (cfg.faceFlip === '1') a = -a;
  // posição da raquete em relação à cabeça; rcGain diminui o quanto ela anda, rcSmooth tira o tremido
  // A TV mostra pouco espaço perto do corpo. Então a raquete é desenhada no plano onde a bola chega,
  // e a largura da TV inteira vale uns 1,8 m de movimento de verdade (0,9 m para cada lado da cabeça).
  // A raquete uns 50 cm abaixo dos olhos fica um pouco abaixo do meio da tela, onde a bola chega.
  const rel = camToRoom(a, b, c).sub(camToRoom(m.a, m.b, m.c));
  const zc = rcPlaneZ(), kk = rcScale(zc) * (+cfg.rcGain || 1);
  // velocidade de verdade do golpe (em metros por segundo), para a força da batida não depender do tamanho da tela
  const gapR = (now - rc.seenT) / 1000;
  if (rc.relPrev && gapR < 0.2 && gapR > 0.005) rc.spd = rc.spd * 0.3 + rel.distanceTo(rc.relPrev) / gapR * 0.7; else rc.spd = 0;
  rc.relPrev = (rc.relPrev || new THREE.Vector3()).copy(rel);
  tvPoint(0, RC_NY, zc, rcA);
  const w = new THREE.Vector3(rcA.x + rel.x * kk, rcA.y + (rel.y + 0.5) * kk + (+cfg.rcLift || 0), zc + (rel.z + 0.15 / face.k) * kk);
  const gap = (now - rc.seenT) / 1000;
  if (rc.seenT && gap < 0.3) w.lerp(rc.world, Math.max(0, Math.min(0.9, +cfg.rcSmooth || 0)));
  if (rc.seenT && gap < 0.2 && gap > 0.005) rc.vel.subVectors(w, rc.world).divideScalar(gap).multiplyScalar(0.7).add(rc.vel.multiplyScalar(0.3)); else rc.vel.set(0, 0, 0);
  rc.world.copy(w); rc.seenT = now;
}
// números do que a câmera vê, para o Jorge mandar uma foto e a gente saber o motivo
function rcDiag(r) {
  const e = $('rcNum'); if (!e) return;
  const v = face.cam && face.cam.video, c = diag.center, b = diag.best, f = (x) => Math.round(x * 100);
  let t = 'versão ' + APP_V + ' | vídeo ' + (v ? v.videoWidth + 'x' + v.videoHeight : '?') + ' | brilho médio ' + f(diag.meanV) + '%';
  if (c) t += '\ncentro: matiz ' + Math.round(c.h) + ' sat ' + f(c.s) + ' bri ' + f(c.v);
  t += '\nmais viva ' + f(diag.maxC) + ' limite ' + f(diag.thr);
  if (b) t += '\nmaior pedaço: ' + colorName(b.h) + ' ' + Math.round(b.h) + ', ' + Math.round(b.frac * 1000) / 10 + '%';
  if (cfg.rcH != null) t += '\ngravada: matiz ' + cfg.rcH + (r ? ' | achados ' + r.n + ' fracos ' + r.weak : '');
  if (e.textContent !== t) e.textContent = t;
}
// quadrinho no canto: o que a câmera vê, com a cor da raquete pintada de amarelo
let rcImg = null;
function rcMinN() { return Math.max(32, Math.round((rc.cam ? rc.cam.W * rc.cam.H : 12288) * 0.0026)); }
function rcBox(show) { const b = $('rcBox'); if (b) { const d = show && cfg.rcHide !== '1' ? 'block' : 'none'; if (b.style.display !== d) b.style.display = d; } }
// quadrinho pequeno: a imagem só aparece quando a raquete some por um tempo, ou quando ele toca no quadro
function rcSeen(now, ok) {
  if (ok) { if (!rc.okT) rc.okT = now; rc.missT = 0; } else { if (!rc.missT) rc.missT = now; rc.okT = 0; }
  const b = $('rcBox'); if (!b) return;
  const pic = b.classList.contains('full') || (rc.missT && now - rc.missT > 1500) || !(rc.okT && now - rc.okT > 2000) && b.classList.contains('pic');
  b.classList.toggle('pic', !!pic);
}
function rcToggle(mode) {
  const b = $('rcBox'); if (!b) return;
  if (mode === 'hide') { cfg.rcHide = '1'; saveCfg(); say('quadro escondido. Para ver de novo, diga mostra quadro'); }
  else if (mode === 'show') { cfg.rcHide = '0'; saveCfg(); b.classList.add('full'); say('quadro com os números'); }
  else b.classList.toggle('full');
}
function rcSay(t) { const e = $('rcTxt'); if (e && e.textContent !== t) e.textContent = t; }
function rcDraw(px, r) {
  const cv = $('rcCv'); if (!cv || !cv.getContext) return;
  const now = performance.now(); if (now - rc.dbgT < 100) return; rc.dbgT = now;   // 10 vezes por segundo basta
  const W = rc.cam.W, H = rc.cam.H, g = cv.getContext('2d'); if (!g || !g.createImageData) return;
  if (!rcImg) rcImg = g.createImageData(W, H);
  const d = rcImg.data;
  for (let k = 0, i = 0; k < W * H; k++, i += 4) {
    if (r && r.hit && r.hit[k]) { d[i] = 255; d[i + 1] = 230; d[i + 2] = 0; } else { d[i] = px[i] * 0.6; d[i + 1] = px[i + 1] * 0.6; d[i + 2] = px[i + 2] * 0.6; }
    d[i + 3] = 255;
  }
  g.putImageData(rcImg, 0, 0);
  if (r && r.ok) { g.strokeStyle = '#22d3ee'; g.lineWidth = 2; g.beginPath(); g.arc(r.nx * W, r.ny * H, 7, 0, 7); g.stroke(); }
}
setInterval(() => { rcDetect(); rcDetectVR(); }, 15);
// pontos da tela da TV: (nx, ny) de -1 a 1, levados até a profundidade z da quadra
const RC_NY = -0.25, rcA = new THREE.Vector3(), rcRay = new THREE.Vector3(), rcB = new THREE.Vector3();
function tvPoint(nx, ny, z, out) {
  camera.updateMatrixWorld();
  rcRay.set(nx, ny, 0.5).unproject(camera).sub(camera.position);
  const t = Math.abs(rcRay.z) > 1e-6 ? (z - camera.position.z) / rcRay.z : 0;
  return out.copy(camera.position).addScaledVector(rcRay, t);
}
function rcPlaneZ() { return Math.min(player.shoulder.z - 0.15, camera.position.z - 1.5); }   // com a câmera do jogo muito perto, o encontro fica mais à frente
function rcScale(z) { return Math.max(0.05, Math.abs(tvPoint(1, 0, z, rcB).x - tvPoint(0, 0, z, rcA).x) / 0.9); }
// a cabeça da raquete nunca sai da tela da TV: se passar da borda, fica na borda
const rcP = new THREE.Vector3();
function rcKeepOnScreen(p) {
  if (!tv) return;
  camera.updateMatrixWorld(); rcP.copy(p).project(camera);
  if (!(rcP.z > -1 && rcP.z < 1)) return;
  const x = Math.max(-0.9, Math.min(0.9, rcP.x)), y = Math.max(-0.85, Math.min(0.75, rcP.y));
  if (x === rcP.x && y === rcP.y) return;
  rcP.x = x; rcP.y = y; p.copy(rcP.unproject(camera));
}
function rcPose(now) {
  const age = Math.min(0.12, Math.max(0, (now - rc.seenT) / 1000)) * (1 - Math.min(0.9, +cfg.rcSmooth || 0));   // entre um quadro e outro, segue o movimento (menos quando está suavizando)
  headNow.copy(rc.world).addScaledVector(rc.vel, age);
  // a câmera vê bem o movimento para os lados e para cima, mas mal o para a frente:
  // a velocidade do golpe vira um golpe para a frente, com um pouco da direção que a raquete foi
  const sp = rc.vel.length();
  const spR = rc.spd || 0;
  vHead.set(rc.vel.x * 0.3, rc.vel.y * 0.3, -Math.max(15, Math.min(30, spR * 1.4)));   // mesmo um golpe que a câmera vê pouco passa a rede
  dLong.subVectors(headNow, player.shoulder); dLong.z = Math.max(-0.3, Math.min(0.3, dLong.z)); dLong.y += 0.1;   // a raquete pode estar desenhada à frente do corpo: o cabo continua de lado if (dLong.lengthSq() < 1e-4) dLong.set(0, 1, 0); dLong.normalize();
  nNow.copy(vHead); nNow.z -= 2; nNow.addScaledVector(dLong, -nNow.dot(dLong));
  if (nNow.lengthSq() < 1e-6) nNow.set(0, 0, -1); nNow.normalize();
  rcM.makeBasis(tmpV2.crossVectors(dLong, nNow).normalize(), dLong, nNow); R.setFromRotationMatrix(rcM);
  rcKeepOnScreen(headNow);
  const sz = vr ? Math.max(0.5, Math.min(1.5, +cfg.vrSize || 1)) : Math.max(0.2, Math.min(1.5, +cfg.rcSize || 0.6));   // tamanho da raquete na tela (no óculos, 1 = tamanho de verdade)
  butt.copy(headNow).addScaledVector(dLong, -HEAD_Y * sz);
  racket.position.copy(butt); racket.quaternion.copy(R); racket.scale.setScalar(sz);
  if (sp > swingPeak || now - swingPeakT > 500) { swingPeak = sp; swingPeakT = now; }
  trailPts.push(headNow.clone()); if (trailPts.length > TRAIL) trailPts.shift();
  const arr = trailGeo.attributes.position.array;
  for (let i = 0; i < TRAIL; i++) { const p = trailPts[Math.min(i, trailPts.length - 1)]; arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; }
  trailGeo.attributes.position.needsUpdate = true; trail.visible = sp > 5;
}
// gravar a cor da cartolina da raquete: segure a cabeça da raquete dentro do círculo, perto do iPhone
function colorStart() {
  if (vr) {   // no óculos: a câmera de trás olha para onde você olha
    if (!bc.running) { startBackCam().then((ok) => (ok ? colorStart() : say('Não consegui abrir a câmera de trás. ' + bc.err))); return; }
    if (cfg.vrRacket !== '1') { cfg.vrRacket = '1'; saveCfg(); syncUI(); }
    paused = true; rc.step = { okSince: 0, h: null, lastSay: 0, t0: performance.now(), cand: null, done: false };
    showMsg('Cor da raquete', '#22d3ee', 'raquete na sua frente, no meio da visão', 6);
    say('Segure a raquete na sua frente, no meio da visão, com o braço esticado, e fique parado.'); return;
  }
  if (!tv || !(face.cam && face.cam.running)) { say('Ligue a câmera da frente primeiro'); return; }
  tvCal = false; calButtons(false); paused = true; hudMsg.until = 0; $('tvbar').style.display = 'none';
  // gravar a cor da raquete já liga a raquete de verdade (no menu: "Raquete no modo TV")
  if (cfg.racketCam !== '1') { cfg.racketCam = '1'; saveCfg(); syncUI(); }
  rc.step = { okSince: 0, h: null, lastSay: 0, t0: performance.now(), cand: null, done: false };
  $('cgDot').style.display = 'none';
  const g = $('camguide'); g.style.display = 'flex'; g.className = 'color';
  $('cgTitle').textContent = 'Cor da raquete (versão ' + APP_V + ')'; $('cgOk').textContent = 'Gravar esta cor';
  $('cgTxt').textContent = 'Do seu lugar, mostre a raquete para o iPhone e segure parada uns 2 segundos.';
  const v = face.cam.video, box = $('cgVid'); if (v && box && !box.contains(v)) box.insertBefore(v, box.firstChild);
  say('Mostre a raquete para o iPhone e segure parada.');
}
function colorEnd(ok) {
  if (!rc.step) return; rc.step = null;
  const g = $('camguide'); g.style.display = 'none'; g.className = ''; $('cgTitle').textContent = 'Posicione a câmera'; $('cgOk').textContent = 'Já está bom';
  const v = face.cam && face.cam.video, pv = $('facePrev'); if (v && pv) pv.appendChild(v);
  if (vr) { paused = false; if (ok && cfg.vrCamCal !== '1') setTimeout(() => { if (vr && !rc.step && !oc.on) orientStart(); }, 2800); return; }
  startCal();
}
// grava a cor achada e mostra a confirmação na tela por 2,5 s
function colorSave(c) {
  const st = rc.step; if (!st || st.done) return;
  cfg.rcH = Math.round(c.h); cfg.rcS = Math.round(c.s * 100) / 100; cfg.rcV = Math.round(c.v * 100) / 100; cfg.rcC = Math.round(c.c * 1000) / 1000;
  saveCfg(); saved = JSON.stringify(cfg); st.done = true; sfx.ok();
  const nome = colorName(c.h);
  $('cgTitle').textContent = 'Cor gravada: ' + nome; $('cgTxt').textContent = 'Pronto! A raquete ' + nome + ' fica marcada de amarelo no quadrinho do canto.';
  $('camguide').className = 'color ok'; stripNote('Cor da raquete gravada: ' + nome);
  say('Cor da raquete gravada, ' + nome);
  if (vr) { rc.calN = true; showMsg('Cor gravada: ' + nome, '#10b981', 'pode jogar', 2.5); }
  setTimeout(() => colorEnd(true), 2500);
}
function colorTick(px, now) {
  const st = rc.step; if (st.done) return;
  const c = autoColor(px, rc.cam.W, rc.cam.H);
  rcDraw(px, c ? findColor(px, rc.cam.W, rc.cam.H, c) : null);   // o quadrinho mostra em amarelo o que seria a raquete
  const near = c && st.h != null && Math.abs(((c.h - st.h + 540) % 360) - 180) < 12;
  if (c && near) { if (!st.okSince) st.okSince = now; } else st.okSince = 0;
  st.h = c ? c.h : null; st.cand = c;
  if (vr && now - (st.hudT || 0) > 600) { st.hudT = now; showMsg(c ? 'Achei ' + colorName(c.h) : 'Procurando…', c ? '#10b981' : '#fde68a', c ? 'segure parado' : 'raquete no meio da visão', 1.5); }
  if (c) { rcSay('Achei ' + colorName(c.h) + ' (' + Math.round(c.frac * 1000) / 10 + '% da imagem)'); $('cgTxt').textContent = 'Achei ' + colorName(c.h) + '. Segure parado…'; }
  else if (diag.meanV < 0.03) { rcSay('A imagem da câmera chega preta para o app'); $('cgTxt').textContent = 'A imagem da câmera chega preta para o app. Mande uma foto desta tela.'; }
  else { rcSay('Procurando a raquete…'); $('cgTxt').textContent = 'Do seu lugar, mostre a parte azul da raquete para o iPhone e segure parada uns 2 segundos.'; }
  rcDiag();
  if (st.okSince && now - st.okSince > 1500) { colorSave(c); return; }
  if (!c && now - st.lastSay > 9000 && now - st.t0 > 5000) { say(vr ? 'Ainda não vejo a raquete. Segure a parte colorida bem na sua frente. Veja se a tampa da frente do óculos está aberta.' : 'Ainda não vejo a raquete. Mostre a parte colorida para o iPhone.'); st.lastSay = now; }
}
function colorNow() {   // voz "pronto" ou o botão: grava a cor que está vendo agora
  const st = rc.step; if (!st || st.done) return;
  if (st.cand) colorSave(st.cand); else if (diag.best && diag.best.n >= 8) colorSave(diag.best); else say('Não achei nenhuma cor na imagem');
}

// ---- guia da câmera da frente: diz como posicionar o iPhone e onde ficar, e centraliza sozinho
let camGuide = null;
function guideStart() {
  if (!tv || cfg.track !== 'frente') { startCal(); return; }
  if (!(face.cam && face.cam.running) && trip.src !== 'face') startFace();
  tvCal = false; calButtons(false); paused = true; hudMsg.until = 0; $('tvbar').style.display = 'none';
  camGuide = { okSince: 0, lastSay: 0, lastTxt: '', t0: performance.now(), done: false };
  $('camguide').style.display = 'flex'; stripNote('Ajuste da câmera'); guideTick();
}
function guideEnd(center) {
  if (!camGuide) return; camGuide = null; $('camguide').style.display = 'none';
  const v = face.cam && face.cam.video, pv = $('facePrev'); if (v && pv) pv.appendChild(v);
  if (center) { recenterHead(); sfx.ok(); }
  if (center && cfg.racketCam === '1' && cfg.rcH == null && face.cam && face.cam.running) { colorStart(); return; }
  startCal();
}
function guideTick() {
  const g = camGuide; if (!g || g.done) return;
  const now = performance.now(), D = +cfg.tvDist || 2.5, m = face.raw, running = face.cam && face.cam.running;
  const v = face.cam && face.cam.video, box = $('cgVid'); if (v && box && !box.contains(v)) box.insertBefore(v, box.firstChild);
  if (trip.src !== 'face' && now - g.t0 > 4000) { say('Não consegui ligar a câmera da frente'); guideEnd(false); return; }
  const seen = running && m && m.ok && now - face.rawT < 900;
  const dot = $('cgDot');
  if (dot) { dot.style.display = seen && m.nx != null ? 'block' : 'none'; if (seen && m.nx != null) { dot.style.left = (100 - m.nx * 100) + '%'; dot.style.top = (m.ny * 100) + '%'; } }
  let txt, ok = false;
  const Dtxt = String(D).replace('.', ',');
  if (!running) txt = 'Ligando a câmera do iPhone…';
  else if (!seen) txt = `Não estou vendo você. Fique de frente para a TV, a ${Dtxt} metros dela.`;
  else if (m.ny < 0.18) txt = 'Seu rosto está no alto da imagem: incline o iPhone um pouco para trás, com a câmera olhando mais para cima.';
  else if (m.ny > 0.6) txt = 'Seu rosto está baixo na imagem: incline o iPhone um pouco para a frente, ou coloque ele mais baixo.';
  else if (-m.a > 0.3) txt = 'Dê um passo para a esquerda.';
  else if (-m.a < -0.3) txt = 'Dê um passo para a direita.';
  else if (m.c > D + 0.7) txt = 'Dê um passo à frente, na direção da TV.';
  else if (m.c < D - 0.7) txt = 'Dê um passo para trás.';
  else { ok = true; txt = 'Ótimo. Fique parado, olhando para a TV…'; }
  if (ok) { if (!g.okSince) g.okSince = now; } else g.okSince = 0;
  if (ok && now - g.okSince > 2000) {
    g.done = true; $('cgTxt').textContent = 'Centralizado!'; say('Centralizado.');
    setTimeout(() => guideEnd(true), 900); return;
  }
  $('cgTxt').textContent = txt; $('camguide').className = ok ? 'ok' : '';
  if ((txt !== g.lastTxt && now - g.lastSay > 2500) || now - g.lastSay > 7000) { say(txt.replace('…', '')); g.lastSay = now; g.lastTxt = txt; }
}
setInterval(() => { if (camGuide) guideTick(); }, 500);
function stopFace() { if (face.cam) face.cam.stop(); if (trip.src === 'face') { trip.connected = false; trip.src = 'peer'; trip.raw = trip.ref = trip.sm = null; } setFace('Câmera da frente desligada'); }
function readHead(out) {
  if (nat.q) { out.copy(nat.q); return; }
  if (!devOri) { out.setFromEuler(eul.set(-8 * DEG, 0, 0, 'YXZ')); return; }
  eul.set(devOri.beta * DEG, devOri.alpha * DEG, -devOri.gamma * DEG, 'YXZ');
  out.setFromEuler(eul).multiply(qx90).multiply(tmpQ.setFromAxisAngle(zee, -screenAngle() * DEG));
}
// ângulo para girar em volta do eixo vertical e levar a direção v para a frente (-Z)
const yawTo = (v) => Math.PI - Math.atan2(v.x, v.z);
function recenterHead() {
  readHead(headQ); const f = new THREE.Vector3(0, 0, -1).applyQuaternion(headQ);
  headYaw.setFromAxisAngle(Y, yawTo(f));
  if (nat.q) nat.p0 = nat.p.clone();
  if (trip.src === 'face' && face.last && face.cam && face.cam.running) faceCalibrate();
  else if (trip.raw) trip.ref = trip.raw.clone();
}

// ---------------------------------------------------------------- sensor da raquete
const Cq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2); // Terra (Z p/ cima) -> cena (Y p/ cima)
const sens = { q: new THREE.Quaternion(), gyro: new THREE.Vector3(), acc: 1, btn: -1, bat: 255, connected: false, pk: 0, hz: 0, lastT: 0, still: 0 };
const cal = (() => { try { return JSON.parse(localStorage.getItem('tvr_cal')) || {}; } catch (e) { return {}; } })();
const M = new THREE.Quaternion(); if (cal.M) M.fromArray(cal.M);
const racketYaw = new THREE.Quaternion(); if (cal.yaw != null) racketYaw.setFromAxisAngle(Y, cal.yaw);
let yawAngle = cal.yaw || 0;
function setRacketYaw(a) { yawAngle = a; racketYaw.setFromAxisAngle(Y, a); cal.yaw = a; localStorage.setItem('tvr_cal', JSON.stringify(cal)); }

function onPacket(dv) {
  if (dv.byteLength < 18) return;
  const w = dv.getInt16(0, true) / 16384, x = dv.getInt16(2, true) / 16384, y = dv.getInt16(4, true) / 16384, z = dv.getInt16(6, true) / 16384;
  sens.q.set(x, y, z, w).normalize();
  sens.gyro.set(dv.getInt16(8, true), dv.getInt16(10, true), dv.getInt16(12, true)).multiplyScalar(0.1 * DEG);
  sens.acc = dv.getUint8(14) / 10;
  const b = dv.getUint8(15);
  if (sens.btn >= 0 && b !== sens.btn) onBoardButton();
  sens.btn = b; sens.bat = dv.getUint8(17); sens.pk++; sens.lastT = performance.now();
}
function onBoardButton() { recenterAll(); }

// pose da raquete no mundo: R = yaw * C * S * M
const R = new THREE.Quaternion(), Rprev = new THREE.Quaternion(), omega = new THREE.Vector3();
function sensorPose(outR, outW) {
  tmpQ.copy(racketYaw).multiply(Cq).multiply(sens.q);      // sensor -> mundo
  outW.copy(sens.gyro).applyQuaternion(tmpQ);              // velocidade angular no mundo (rad/s)
  outR.copy(tmpQ).multiply(M);
}
function longAxisNoYaw(q) { return new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().copy(Cq).multiply(q).multiply(M)); }
function recenterRacket() {
  if (!sens.connected) return false;
  const v = longAxisNoYaw(sens.q);
  if (Math.hypot(v.x, v.z) < 0.35) return false;           // raquete muito em pé
  setRacketYaw(yawTo(v)); return true;
}
function recenterAll() { recenterHead(); const ok = recenterRacket(); sfx.ok(); showMsg('Recentrado', '#22d3ee', ok || !sens.connected ? '' : 'aponte a raquete para a frente', 1.4); }

// calibração em 2 passos
function waitStill(ms, timeout = 20000) {
  return new Promise((res, rej) => {
    let t0 = performance.now(), since = 0;
    const iv = setInterval(() => {
      const now = performance.now();
      if (!sens.connected) { clearInterval(iv); rej(new Error('raquete desconectada')); return; }
      if (sens.gyro.length() < 0.25 && now - sens.lastT < 300) { if (!since) since = now; if (now - since > ms) { clearInterval(iv); res(sens.q.clone()); } }
      else since = 0;
      if (now - t0 > timeout) { clearInterval(iv); rej(new Error('a raquete não ficou parada')); }
    }, 40);
  });
}
async function calibrate() {
  const msg = $('calmsg'); ensureAudio();
  try {
    msg.textContent = 'Passo 1 de 2: aponte a raquete para cima, com o cabo embaixo, e segure parada.';
    say('Passo um. Aponte a raquete para cima, com o cabo embaixo, e segure parada.');
    await new Promise((r) => setTimeout(r, 1800));
    const S1 = await waitStill(1200); sfx.ok();
    const up = new THREE.Vector3(0, 0, 1);
    const a = up.clone().applyQuaternion(S1.clone().invert()).normalize();     // eixo do cabo no sensor
    msg.textContent = 'Passo 2 de 2: aponte a raquete para a frente, na horizontal, com as cordas em pé (como na hora de bater), e olhe para a frente.';
    say('Passo dois. Aponte a raquete para a frente, deitada, com as cordas em pé, e segure parada.');
    await new Promise((r) => setTimeout(r, 2200));
    const S2 = await waitStill(1200);
    const wv = up.clone().applyQuaternion(S2.clone().invert());
    wv.addScaledVector(a, -wv.dot(a));
    if (wv.length() < 0.5) throw new Error('no passo 2 a raquete precisa estar deitada, apontando para a frente');
    wv.normalize(); const n = new THREE.Vector3().crossVectors(wv, a).normalize();
    M.setFromRotationMatrix(new THREE.Matrix4().makeBasis(wv, a, n));
    cal.M = M.toArray(); cal.a = a.toArray();
    const v = longAxisNoYaw(S2); setRacketYaw(yawTo(v)); recenterHead();
    sfx.inn(); say('Pronto. Raquete calibrada.');
    msg.textContent = 'Pronto, raquete calibrada. Se ela sair do lugar no óculos, toque na tela ou aperte o botão da placa com a raquete apontando para a frente.';
  } catch (e) { sfx.out(); msg.textContent = 'Não deu certo: ' + e.message + '. Tente de novo.'; say('Não deu certo. Tente de novo.'); }
}

// ---------------------------------------------------------------- Bluetooth
let device = null, chr = null, demo = false;
const setBt = (t, cls = '') => { $('btTxt').innerHTML = t; $('btDot').className = 'dot ' + cls; };
async function connectBT() {
  ensureAudio();
  if (NATIVE) { window.webkit?.messageHandlers?.tvr?.postMessage({ cmd: 'connect' }); setBt('Procurando a raquete…'); return; }
  if (!navigator.bluetooth) {
    setBt('Este navegador não tem Bluetooth para páginas. No iPhone, abra este mesmo endereço no app <b>Bluefy</b>.'); return;
  }
  try {
    device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SVC] }, { namePrefix: 'Raquete' }], optionalServices: [SVC] });
    device.addEventListener('gattserverdisconnected', onDisconnect);
    await connectGatt();
  } catch (e) { setBt('Não conectou: ' + e.message); }
}
async function connectGatt() {
  setBt('Conectando a <b>' + (device.name || 'raquete') + '</b>…');
  const server = await device.gatt.connect();
  const svc = await server.getPrimaryService(SVC);
  chr = await svc.getCharacteristic(CHR);
  chr.addEventListener('characteristicvaluechanged', (e) => onPacket(e.target.value));
  await chr.startNotifications();
  sens.connected = true; demo = false; sens.btn = -1;
  $('btCal').disabled = false; $('btRecenter').disabled = false; sfx.ok();
}
function onDisconnect() {
  sens.connected = false; setBt('A raquete desconectou. Tentando de novo…');
  const retry = () => device && connectGatt().catch(() => setTimeout(retry, 3000));
  setTimeout(retry, 1500);
}
setInterval(() => {
  sens.hz = sens.pk; sens.pk = 0;
  if (sens.connected) {
    const bat = sens.bat <= 100 ? ` · bateria ${sens.bat}%` : '';
    setBt(`Raquete <b>${device ? device.name : ''}</b> conectada · ${sens.hz} leituras/s${bat}${cal.M ? '' : ' · <b>falta calibrar</b>'}`, 'on');
  } else if (demo) setBt('Modo demonstração: a raquete se mexe sozinha.', 'demo');
  const trackMsg = NATIVE && nat.track && nat.track !== 'normal' ? 'a câmera não está vendo bem o lugar'
    : trip.connected && performance.now() - trip.okT > 1000 ? (trip.src === 'face' ? 'a câmera da frente não está vendo você' : 'a câmera do tripé não está vendo a bola') : '';
  calMsg();
  hudStatus = trackMsg || (sens.connected ? (sens.hz < 15 ? 'sinal da raquete fraco' : '') : (demo ? 'demonstração' : (rcOn() ? (rc.found ? '' : 'raquete pela câmera: não achada') : vr && cfg.vrRacket === '1' ? (!bc.running ? 'câmera de trás desligada' : cfg.rcH == null ? 'diga cor para gravar a raquete' : performance.now() - rc.seenT > 4000 ? 'olhe para a raquete' : '') : 'conecte a raquete no menu')));
}, 1000);

// ---------------------------------------------------------------- demonstração (raquete virtual automática)
const demoS = { phase: 'ready', t0: 0, dur: 0.55, mirror: false };
function swingPose(theta, pitch, mirror, out) {
  const s = mirror ? -1 : 1;
  const d = new THREE.Vector3(s * Math.sin(theta) * Math.cos(pitch), Math.sin(pitch), -Math.cos(theta) * Math.cos(pitch));
  const n = new THREE.Vector3(-s * Math.cos(theta), 0.16, -Math.sin(theta)).normalize();   // face um pouco aberta
  n.addScaledVector(d, -n.dot(d)).normalize();
  const x = new THREE.Vector3().crossVectors(d, n);
  out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, n));
}
const ease = (u) => u * u * (3 - 2 * u);
function demoPose(now, out) {
  const t = (now - demoS.t0) / 1000;
  if (demoS.phase === 'ready') swingPose(15 * DEG, -12 * DEG, demoS.mirror, out);
  else if (demoS.phase === 'back') { const u = Math.min(1, t / 0.45); swingPose((15 + 185 * ease(u)) * DEG, (-12 - 3 * u) * DEG, demoS.mirror, out); }
  else if (demoS.phase === 'swing') {
    const u = Math.min(1, t / demoS.dur);
    swingPose((200 - 270 * ease(u)) * DEG, (-28 + 75 * u * u) * DEG, demoS.mirror, out);
    if (u >= 1) { demoS.phase = 'finish'; demoS.t0 = now; }
  } else { const u = Math.min(1, t / 0.6); swingPose((-70 + 85 * ease(u)) * DEG, (45 - 57 * ease(u)) * DEG, demoS.mirror, out); if (u >= 1) demoS.phase = 'ready'; }
}
const SWING_CONTACT = 0.437; // fração do golpe em que a raquete passa de lado (contato)

// ---------------------------------------------------------------- bola
const B = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), state: 'idle', bounces: 0, next: 0, hit: false, stroke: 'fh', alt: 0, mesh: ball, sh: shadow };
const F = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), state: 'idle', bounces: 0, mesh: ball2, sh: shadow2 };
function nextStroke() {
  if (cfg.side === 'alt') return (B.alt++ % 2) ? 'bh' : 'fh';
  if (cfg.side === 'rnd') return Math.random() < 0.5 ? 'fh' : 'bh';
  return cfg.side;
}
function contactPoint(stroke) {
  const sideSign = (stroke === 'fh' ? 1 : -1) * player.side;   // lado do corpo em que a bola passa
  const sh = demo && !sens.connected ? player.shoulder : player.shoulder0;   // na demonstração a bola vai onde o corpo está
  const z = tv ? player.shoulder.z : sh.z;   // na TV a bola vem até onde você está na quadra (no fundo ou na rede)
  // raquete pela câmera: a bola chega num ponto que aparece na TV, onde a raquete consegue ir
  if (tv && rcOn() && !sens.connected && !demo) return tvPoint(sideSign * 0.5, RC_NY, rcPlaneZ(), new THREE.Vector3());
  // óculos com a câmera de trás: a bola chega um pouco mais na frente, onde você olha e a câmera vê a raquete
  if (rcOnVR() && !sens.connected && !demo) return new THREE.Vector3(sh.x + sideSign * 0.6, sh.y - 0.3, z - 0.6);
  return new THREE.Vector3(sh.x + sideSign * 1.0, sh.y - 0.27, z - 0.15);
}
function launch(now, force) {
  B.serve = 0; B.g = 0;
  B.stroke = force === 'rnd' ? (Math.random() < 0.5 ? 'fh' : 'bh') : nextStroke(); demoS.mirror = (B.stroke === 'bh') !== (player.side < 0);
  const start = new THREE.Vector3(machine.position.x, 0.62, machine.position.z + 0.5);
  const C = contactPoint(B.stroke); C.x += (Math.random() - 0.5) * 2 * (+cfg.spread || 0.12);
  const total = Math.hypot(C.x - start.x, C.z - start.z);
  let vh = cfg.speed / 3.6, best = null;
  for (let tries = 0; tries < 30; tries++, vh *= 0.95) {   // bola muito rápida não sobe até a altura do golpe: diminui um pouco
    best = null;
    for (let f = 0.5; f <= 0.96; f += 0.01) {            // procura o ponto do quique que deixa a bola na altura certa
      const d1 = total * f, d2 = total - d1, T1 = d1 / vh, vy0 = (-start.y + 0.5 * G * T1 * T1) / T1;
      const vyb = -0.72 * (vy0 - G * T1), T2 = d2 / (vh * 0.85), yC = vyb * T2 - 0.5 * G * T2 * T2;
      const err = Math.abs(yC - C.y); if (!best || err < best.err) best = { err, f, vy0 };
    }
    if (best.err < 0.1) break;
  }
  if (C.z < 7) {   // você está perto da rede: voleio, a bola chega sem quicar
    vh = cfg.speed / 3.6; const T = total / vh; best = { vy0: (C.y - start.y + 0.5 * G * T * T) / T };
  }
  const dir = new THREE.Vector3(C.x - start.x, 0, C.z - start.z).normalize();
  B.pos.copy(start); B.vel.set(dir.x * vh, best.vy0, dir.z * vh);
  B.state = 'in'; B.bounces = 0; B.hit = false; stats.balls++;
  ball.visible = shadow.visible = true; sfx.launch(); flashMachine(); drawBoard();
  if (demo) { demoS.phase = 'back'; demoS.t0 = now; }
}
// fala o resultado (dentro, fora, rede), menos na demonstração. "silêncio" desliga, "volta a falar" liga
function callOut(t) { if (!demo && cfg.callOut !== '0') say(t); }
// toss do saque: a bola sobe na sua frente, um pouco para o lado da raquete, num ponto um pouco diferente a cada vez.
// Com a raquete pela câmera na TV, ela sobe e desce dentro da tela, devagar, para dar tempo de bater.
function toss(now) {
  const s = player.side, r = () => Math.random() - 0.5;
  let st, top, tUp = 0;
  if (tv && rcOn() && !sens.connected && !demo) {
    const zc = rcPlaneZ(), nx = s * 0.15 + r() * 0.24;
    st = tvPoint(nx, -0.75, zc, new THREE.Vector3()); top = tvPoint(nx + r() * 0.1, 0.45 + r() * 0.2, zc, new THREE.Vector3()); tUp = 0.85;
  } else {
    const sh = demo && !sens.connected ? player.shoulder : player.shoulder0, z = tv ? player.shoulder.z : sh.z;
    st = new THREE.Vector3(sh.x + s * 0.3 + r() * 0.15, sh.y - 0.15, z - 0.5 + r() * 0.2);
    top = new THREE.Vector3(st.x + r() * 0.1, sh.y + 1.15 + r() * 0.2, st.z - 0.1);
    if (rcOnVR() && !sens.connected) tUp = 0.75;   // óculos com câmera: sobe um pouco mais devagar, para a câmera acompanhar
  }
  const h = Math.max(0.05, top.y - st.y), g = tUp ? 2 * h / (tUp * tUp) : G, vy = Math.sqrt(2 * g * h), T = vy / g;
  B.pos.copy(st); B.vel.set((top.x - st.x) / T, vy, (top.z - st.z) / T);
  B.g = tUp ? g : 0; B.serve = st.x >= -0.05 ? 1 : -1; B.tossY0 = st.y; B.tossHitY = st.y + 0.45 * h;   // só vale bater depois que a bola subiu um pouco
  B.state = 'in'; B.bounces = 0; B.hit = false; B.stroke = 'fh'; stats.balls++;
  ball.visible = shadow.visible = true; marker.visible = false; sfx.toss(); drawBoard();
}
function result(o, kind, extra = '') {
  const sv = !!o.serve;
  // no óculos o resultado é só falado: a frase na frente atrapalha a visão ("mostra o resultado" volta a mostrar)
  const showMsg = (vr && cfg.vrRes !== '1') ? () => {} : showMsgReal;
  if (o === B) { B.state = 'done'; B.next = performance.now() + 1100; B.g = 0; }
  else { o.state = 'done'; o.until = performance.now() + 1100; }
  if (kind === 'in') { stats.inn++; stats.streak++; stats.bestStreak = Math.max(stats.bestStreak, stats.streak); sfx.inn(); showMsg(sv ? 'SAQUE DENTRO!' : 'DENTRO!', '#10b981', extra); callOut(sv ? 'saque dentro' : 'dentro'); }
  else if (kind === 'net') { stats.net++; stats.streak = 0; sfx.net(); showMsg(sv ? 'SAQUE NA REDE' : 'REDE', '#ef4444', extra); callOut(sv ? 'saque na rede' : 'rede'); }
  else if (kind === 'out') { stats.out++; stats.streak = 0; sfx.out(); showMsg(sv ? 'SAQUE FORA' : 'FORA', '#f97316', extra); callOut(extra === 'não passou da rede' ? 'não passou da rede' : (sv ? 'saque fora' : 'fora') + (extra ? ', ' + extra : '')); }
  else { stats.miss++; stats.streak = 0; showMsg('PASSOU', '#94a3b8', sv ? 'a bola caiu sem você bater' : 'a bola passou da raquete', 1.6); if (vr && cfg.vrRes !== '1') callOut('passou'); }
  drawBoard();
}
const headNow = new THREE.Vector3(), headPrev = new THREE.Vector3(), nNow = new THREE.Vector3(), nPrev = new THREE.Vector3();
const vHead = new THREE.Vector3(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
let swingPeak = 0, swingPeakT = 0;
function stepBall(o, dt, frac) {
  const p = o.pos, v = o.vel, prevZ = p.z;
  if (o.state === 'out') v.addScaledVector(v, -DRAG * v.length() * dt);   // resistência do ar na volta
  v.y -= (o.g || G) * dt; p.addScaledVector(v, dt);
  // rede
  if (prevZ > 0 && p.z <= 0 && Math.abs(p.x) < 6.4 && p.y < netH(p.x) + BALL_R) {
    p.z = 0.05; v.z = Math.abs(v.z) * 0.15; v.x *= 0.3; v.y = Math.min(v.y, 0);
    if (o.state === 'out') result(o, 'net'); return;
  }
  // chão
  if (p.y < BALL_R && v.y < 0) {
    p.y = BALL_R; v.y = -v.y * 0.72; v.x *= 0.85; v.z *= 0.85; o.bounces++; if (v.y > 0.6) sfx.bounce();
    if (o.state === 'out' && o.bounces === 1) {
      let inside, where;
      if (o.serve) {   // saque: vale a área de saque na diagonal (do lado direito, a área da esquerda do outro lado)
        const bx = -o.serve * p.x;
        inside = bx >= -BALL_R && bx <= 4.115 + BALL_R && p.z <= 0 && p.z >= -6.40 - BALL_R;
        where = inside ? '' : (p.z > 0 ? 'não passou da rede' : p.z < -6.40 - BALL_R ? 'passou da linha de saque' : bx > 4.115 ? 'na lateral' : 'no lado errado');
      } else {
        inside = Math.abs(p.x) <= 4.115 + BALL_R && p.z <= 0 && p.z >= -11.885 - BALL_R;
        where = inside ? (p.z < -6.4 ? 'no fundo' : 'curta') : (p.z > 0 ? 'não passou da rede' : (Math.abs(p.x) > 4.115 ? 'na lateral' : 'no fundo'));
      }
      marker.position.set(p.x, 0.006, p.z); marker.material.color.set(inside ? 0x10b981 : 0xf97316); marker.visible = true;
      result(o, inside ? 'in' : 'out', where);
    }
  }
  // raquete
  if (o === B && B.state === 'in' && !B.hit && racket.visible && (B.serve ? p.y > B.tossHitY : v.z > 0)) {
    const hc = tmpV.lerpVectors(headPrev, headNow, frac);
    if (p.distanceTo(hc) < ((rcOn() || rcOnVR()) && !sens.connected && !demo ? Math.max(+cfg.assist, 0.35) : +cfg.assist)) hitBall(hc, frac);
  }
  if (o === B && B.state === 'in' && B.serve && (B.bounces >= 1 || v.y < 0 && p.y < B.tossY0 - 0.25)) result(B, 'miss');
  if (o === B && B.state === 'in' && (p.z > PZ + 4 || B.bounces >= 2 && p.z > PZ)) result(B, 'miss');
  if (o === F && o.state === 'out' && (p.z < -30 || Math.abs(p.x) > 25)) result(F, 'out', 'no fundo');
}
function hitBall(hc, frac) {
  B.hit = true; stats.hits++;
  const n = tmpV2.lerpVectors(nPrev, nNow, frac).normalize();
  if (n.z > 0) n.negate();                                      // face virada para o lado do adversário
  const vrel = B.vel.clone().sub(vHead), vn = vrel.dot(n);    // vn < 0: bola entrando nas cordas
  const vt = vrel.clone().addScaledVector(n, -vn);
  const e = 0.42;                                               // coeficiente aparente raquete-bola (a raquete recua no impacto)
  const out = vHead.clone().addScaledVector(n, Math.abs(vn) * e).addScaledVector(vt, 0.4);
  // ajuda: puxa a direção para um bom alvo, conforme o nível
  const help = +cfg.assist >= 0.45 ? 0.7 : +cfg.assist >= 0.3 ? 0.4 : 0;
  let speed = Math.min(out.length(), 45);
  if (out.z > -2) { out.set(0, 3, -8); speed = Math.max(speed, 10); }
  if (help > 0) {
    const target = B.serve ? new THREE.Vector3(-B.serve * 2.0, 0, -4.6) : new THREE.Vector3(-B.pos.x * 0.25, 0, -8.5);
    const ideal = ballisticDir(B.pos, target, Math.max(12, Math.min(speed, 32)));
    out.normalize().lerp(ideal, help).normalize(); speed = speed * (1 - help) + ideal.userSpeed * help;
    for (let i = 0; i < 20 && !clearsNet(B.pos, out, speed); i++) {   // nos níveis com ajuda, a bola sempre passa a rede
      const hl = Math.hypot(out.x, out.z), a = Math.atan2(out.y, hl) + DEG;
      out.set(out.x / hl * Math.cos(a), Math.sin(a), out.z / hl * Math.cos(a));
    }
  }
  // a bola batida segue sozinha; a próxima já pode sair da máquina enquanto ela voa
  F.pos.copy(B.pos); F.vel.copy(out.normalize().multiplyScalar(speed)); F.state = 'out'; F.bounces = 0; F.serve = B.serve; F.g = 0; B.serve = 0; B.g = 0;
  ball2.visible = shadow2.visible = true; marker.visible = false;
  B.state = 'wait'; B.next = performance.now() + Math.max(700, cfg.interval * 1000 - 2600);
  ball.visible = shadow.visible = false;
  const kmh = Math.round(swingPeak * 3.6); stats.last = kmh; stats.best = Math.max(stats.best, kmh);
  sfx.hit(0.5 + swingPeak / 25); showMsg(`${kmh} km/h`, '#22d3ee', 'velocidade da raquete', 1.2); drawBoard();
}
// direção de saída para chegar no alvo com velocidade s: testa vários ângulos com gravidade e ar, passando a rede com folga
const DRAG = 0.014;
function clearsNet(from, dir, s) {
  const p = from.clone(), v = dir.clone().normalize().multiplyScalar(s), dt = 1 / 120;
  for (let i = 0; i < 480 && p.y > BALL_R; i++) {
    const pz = p.z; v.addScaledVector(v, -DRAG * v.length() * dt); v.y -= G * dt; p.addScaledVector(v, dt);
    if (pz > 0 && p.z <= 0) return p.y > netH(p.x) + BALL_R + 0.08;
  }
  return false;
}
function ballisticDir(from, to, s) {
  const h = new THREE.Vector3(to.x - from.x, 0, to.z - from.z).normalize();
  let best = null;
  for (let ang = -3 * DEG; ang <= 30 * DEG; ang += 0.5 * DEG) {
    const p = from.clone(), v = new THREE.Vector3(h.x * Math.cos(ang), Math.sin(ang), h.z * Math.cos(ang)).multiplyScalar(s);
    let ok = true; const dt = 1 / 120;
    for (let i = 0; i < 480 && p.y > BALL_R; i++) {
      const pz = p.z; v.addScaledVector(v, -DRAG * v.length() * dt); v.y -= G * dt; p.addScaledVector(v, dt);
      if (pz > 0 && p.z <= 0 && p.y < netH(p.x) + BALL_R + 0.12) { ok = false; break; }
    }
    if (!ok) continue;
    const err = Math.abs(p.z - to.z) + 0.5 * Math.abs(p.x - to.x);
    if (!best || err < best.err) best = { err, ang };
  }
  const ang = best ? best.ang : 12 * DEG;
  const v = new THREE.Vector3(h.x * Math.cos(ang), Math.sin(ang), h.z * Math.cos(ang)); v.userSpeed = s; return v;
}

// ---------------------------------------------------------------- laço principal
let vr = false, tv = false, lastT = performance.now(), stillT = 0, lastHud = 0;
const hand = new THREE.Vector3(), butt = new THREE.Vector3(), dLong = new THREE.Vector3();
function updateRacket(now, dt) {
  const camR = !sens.connected && !demo && (rcOn() || rcOnVR());
  const active = sens.connected || demo || camR;
  racket.visible = active && (!camR || now - rc.seenT < (vr ? 2000 : 400));   // no óculos, fora da câmera a raquete fica onde estava por 2 s
  if (!active) return;
  headPrev.copy(headNow); nPrev.copy(nNow); Rprev.copy(R);
  if (camR) { rcPose(now); return; }
  if (racket.scale.x !== 1) racket.scale.setScalar(1);
  if (sens.connected) {
    sensorPose(R, omega);
    // recentrar sozinho: raquete parada apontando mais ou menos para a frente
    if (cfg.auto === '1' && cal.M) {
      if (sens.gyro.length() < 0.2) stillT += dt; else stillT = 0;
      const v = longAxisNoYaw(sens.q), hl = Math.hypot(v.x, v.z);
      if (stillT > 1.2 && hl > 0.8 && B.state !== 'in') {
        const target = yawTo(v); let diff = Math.atan2(Math.sin(target - yawAngle), Math.cos(target - yawAngle));
        if (Math.abs(diff) < 30 * DEG && Math.abs(diff) > 0.5 * DEG) setRacketYaw(yawAngle + diff * Math.min(1, dt * 0.8));
      }
    }
  } else {
    // demo: começa o golpe na hora certa
    if (demoS.phase === 'back' && B.state === 'in' && (now - demoS.t0) > 450) {
      const eta = (player.shoulder.z - 0.15 - B.pos.z) / Math.max(1, B.vel.z);
      if (eta < demoS.dur * SWING_CONTACT + 0.01) { demoS.phase = 'swing'; demoS.t0 = now; }
    }
    demoPose(now, R);
    if (dt > 0) { tmpQ.copy(R).multiply(Rprev.clone().invert()); if (tmpQ.w < 0) { tmpQ.x *= -1; tmpQ.y *= -1; tmpQ.z *= -1; tmpQ.w *= -1; }
      const ang = 2 * Math.acos(Math.min(1, tmpQ.w)), s = Math.sqrt(1 - tmpQ.w * tmpQ.w);
      omega.set(tmpQ.x, tmpQ.y, tmpQ.z).multiplyScalar(s > 1e-6 ? ang / s / dt : 0); }
  }
  // modelo do braço: mão em volta do ombro, seguindo a direção da raquete
  dLong.set(0, 1, 0).applyQuaternion(R);
  hand.set(dLong.x, dLong.y - 0.35, dLong.z).normalize().multiplyScalar(0.58).add(player.shoulder);
  butt.copy(hand).addScaledVector(dLong, -0.06);
  racket.position.copy(butt); racket.quaternion.copy(R);
  headNow.copy(butt).addScaledVector(dLong, HEAD_Y);
  nNow.set(0, 0, 1).applyQuaternion(R);
  vHead.crossVectors(omega, tmpV.subVectors(headNow, player.shoulder));
  const sp = vHead.length();
  if (sp > swingPeak || now - swingPeakT > 500) { swingPeak = sp; swingPeakT = now; }
  // rastro
  trailPts.push(headNow.clone()); if (trailPts.length > TRAIL) trailPts.shift();
  const arr = trailGeo.attributes.position.array;
  for (let i = 0; i < TRAIL; i++) { const p = trailPts[Math.min(i, trailPts.length - 1)]; arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; }
  trailGeo.attributes.position.needsUpdate = true; trail.visible = sp > 5;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  try { frameBody(now, dt); } catch (e) { showErr(e); }
}
let errShown = false;
function showErr(e) {
  if (errShown) return; errShown = true;
  const d = $('err'); if (d) { d.textContent = 'Erro: ' + (e && e.message ? e.message : e) + ' (toque para fechar)'; d.style.display = 'block'; }
}
function frameBody(now, dt) {
  updateRacket(now, dt);
  if (vr || tv || demo) {
    if (onDemand) {   // bola só quando você pede ("lançar bola" ou "saque")
      if (B.state === 'wait' || (B.state === 'done' && now > B.next)) { B.state = 'idle'; ball.visible = false; shadow.visible = false; }
      if (B.queue && B.state !== 'in') { const q = B.queue; B.queue = null; if (q === 'toss') toss(now); else launch(now, 'rnd'); }
    } else {
      if (B.state === 'idle' || (B.state === 'done' && now > B.next)) { B.state = 'wait'; B.next = now + cfg.interval * 1000 - 1100; ball.visible = false; shadow.visible = false; }
      if (B.state === 'wait' && now > B.next) { if (paused) B.next = now + 500; else launch(now); }
    }
  }
  const N = 10;
  for (const o of [B, F]) {
    if (o.state === 'in' || o.state === 'out' || o.state === 'done') {
      for (let i = 1; i <= N; i++) stepBall(o, dt / N, i / N);
      o.mesh.position.copy(o.pos); o.sh.position.set(o.pos.x, 0.003, o.pos.z);
      // de longe a bola fica maior na tela, para dar para ver de onde ela vem
      const d = o.pos.distanceTo(camera.position); o.mesh.scale.setScalar(Math.max(1, d / 3.5));
    }
  }
  if (F.state === 'done' && performance.now() > F.until) { F.state = 'idle'; ball2.visible = shadow2.visible = false; }
  if (flashT > 0) { flashT -= dt; machineLight.intensity = Math.max(0, flashT) * 8; }
  // câmera (com modelo de pescoço)
  if (tv) {
    // modo TV: a tela é uma janela parada; o olho anda com a bola do boné vista pelo tripé
    camera.quaternion.identity();
    // lados e altura: janela de verdade. Frente e trás: você anda na quadra (cada passo vale tvWalk passos), e a janela vai junto,
    // então a quadra chega mais perto sem "abrir" a imagem
    if (trip.connected && trip.raw && trip.ref) {
      bodyOff.subVectors(trip.raw, trip.ref);
      const real = cfg.tvScale === 'real';   // escala real: 1 m seu = 1 m na quadra, para a frente e para os lados
      bodyOff.z = Math.max(1.5 - PZ, Math.min(5, bodyOff.z * (cfg.depth === '0' ? 0 : real ? 1 : (+cfg.tvWalk || 0))));   // da rede até perto do alambrado
      bodyOff.x *= real ? 1 : cfg.tvSide == null ? 0.5 : +cfg.tvSide;   // para os lados: quanto a quadra acompanha o passo (1 = janela de verdade)
      if (cfg.tvVert === '0') bodyOff.y = 0;
    } else if (!trip.connected) bodyOff.set(0, 0, 0);
    tvWalkZ = bodyOff.z;
    // altura: "jogo" leva a janela junto (pulou, vê a quadra de mais alto e ela desce na tela); "janela" é a janela de verdade
    tvWalkY = cfg.tvVert === 'janela' ? 0 : bodyOff.y;
    camera.position.copy(player.eye).add(bodyOff); camera.position.z += +cfg.tvView || 0;
    player.shoulder.copy(player.shoulder0).add(bodyOff);
  } else {
  readHead(headQ); camera.quaternion.copy(headYaw).multiply(headQ);
  if (nat.q && nat.p0) {
    // posição medida pela câmera: o corpo anda junto na quadra
    bodyOff.subVectors(nat.p, nat.p0).applyQuaternion(headYaw);
    camera.position.copy(player.eye).add(bodyOff);
    player.shoulder.copy(player.shoulder0).add(bodyOff);
  } else {
    const neck = new THREE.Vector3(0, 0.07, -0.08);
    camera.position.copy(player.eye).sub(neck).add(neck.clone().applyQuaternion(camera.quaternion));
    if (trip.connected && trip.raw && trip.ref) {
      // câmera do tripé: o corpo anda na quadra (se a bola some, fica onde estava)
      bodyOff.subVectors(trip.raw, trip.ref);
      if (cfg.depth === '0') bodyOff.z = 0;
      camera.position.add(bodyOff);
      player.shoulder.copy(player.shoulder0).add(bodyOff);
    }
  }
  }
  // painel na frente (no modo TV fica colado na parte de baixo da tela)
  if (tv) {
    const S = tvScreen(lastW || innerWidth, lastH || innerHeight), k = S.w / 1.9;
    hud.scale.setScalar(k); hud.quaternion.identity();
    hud.position.set(S.x, S.y - S.h / 2 + 0.24 * k, S.z + 0.01);
  } else {
    hud.scale.setScalar(1);
    const vq = viewQuat();
    if (fm.on && fm.mesh) { fm.mesh.position.copy(camera.position).add(new THREE.Vector3(0, 0, -2.2).applyQuaternion(vq)); fm.mesh.quaternion.copy(vq); }
    hud.position.copy(camera.position).add(new THREE.Vector3(0, -0.32, -1.6).applyQuaternion(vq));
    hud.quaternion.copy(vq);
  }
  if (now - lastHud > 250 || now < hudMsg.until + 50) { drawHud(); lastHud = now; }
  if (marker.visible) marker.material.opacity = Math.max(0, marker.material.opacity - dt * 0.25); else marker.material.opacity = 1;
  render();
}
let lastW = 0, lastH = 0, vrRotT = 0;
let lastRot = 0;
// zoom da página: tela física (pontos) dividida pela largura que a página enxerga
function pageZoom(sw, sh) {
  const a = Math.min(screen.width || 0, screen.height || 0), b = Math.max(screen.width || 0, screen.height || 0);
  if (!a || !sw) return 1;
  let z = (sh >= sw ? a : b) / sw;
  if (!(z > 0.5 && z < 3.5) || Math.abs(z - 1) < 0.06) z = 1;
  return z;
}
function scrInfo() {
  const el = document.getElementById('scrInfo'); if (!el) return;
  const z = pageZoom(innerWidth, innerHeight);
  el.textContent = `Tela ${innerWidth}×${innerHeight}, zoom ${Math.round(z * 100)}%` + (z !== 1 ? ' (já compensado)' : '');
}
setInterval(scrInfo, 2000); scrInfo();
function applyRot(rot, sw, sh) {
  const st = canvas.style;
  if (!rot) { st.width = '100%'; st.height = '100%'; st.transformOrigin = ''; st.transform = ''; return; }
  st.width = sh + 'px'; st.height = sw + 'px'; st.transformOrigin = '0 0';
  st.transform = rot > 0 ? `translate(${sw}px,0) rotate(90deg)` : `translate(0,${sh}px) rotate(-90deg)`;
}
// modo TV: tamanho e lugar da tela de verdade, no mundo da quadra
function tvScreen(W, H, real) {
  const d = (+cfg.tvIn || 85) * 0.0254, tw = d * 16 / Math.sqrt(337), th = d * 9 / Math.sqrt(337);
  let w = tw, h = tw * H / W;                    // imagem espelhada mais larga que 16:9 fica com faixas pretas
  if (h > th) { h = th; w = th * W / H; }
  const y = cfg.tvRef === 'base' ? +cfg.tvH + th / 2 : +cfg.tvH;
  if (real) return { w, h, x: 0, y, z: PZ - (+cfg.tvDist || 2.5) };
  // ajustes de gosto: "maior" põe a janela mais longe do olho; "mais alto" desce a janela (a quadra sobe na tela)
  return { w, h, x: 0, y: y - (+cfg.tvLift || 0) + tvWalkY, z: PZ + tvWalkZ + (+cfg.tvView || 0) - (+cfg.tvDist || 2.5) * (+cfg.tvZoom || 1) };
}
// projeção fora do centro: o olho olha pela tela como por uma janela
function tvProjection(W, H) {
  const S = tvScreen(W, H), E = camera.position, n = camera.near;
  const dist = Math.max(0.3, E.z - S.z), k = n / dist;
  const l = (S.x - S.w / 2 - E.x) * k, r = (S.x + S.w / 2 - E.x) * k;
  const b = (S.y - S.h / 2 - E.y) * k, t = (S.y + S.h / 2 - E.y) * k;
  camera.projectionMatrix.makePerspective(l, r, t, b, n, camera.far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function render() {
  const sw = window.innerWidth, sh = window.innerHeight;
  // no óculos com a tela em pé (rotação travada), desenha deitado e gira o quadro
  if (vr && sh > sw) { if (!vrRot || (cfg.rot === 'auto' && performance.now() - vrRotT > 1500)) { vrRot = guessRot(); vrRotT = performance.now(); } } else vrRot = 0;
  const W = vrRot ? sh : sw, H = vrRot ? sw : sh;
  if (W !== lastW || H !== lastH || vrRot !== lastRot) { renderer.setSize(W, H, false); applyRot(vrRot, sw, sh); lastW = W; lastH = H; lastRot = vrRot; }
  if (tv) {
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
    tvProjection(W, H); if (backWall) backWall.visible = camera.position.z < 18.7; renderer.render(scene, camera); if (backWall) backWall.visible = true; return;
  }
  if (!vr) {
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix(); renderer.render(scene, camera); return;
  }
  // fundo preto e um quadro para cada olho, centrado na lente
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.setScissorTest(true);
  const pxmm = PX_PER_MM / pageZoom(sw, sh);   // zoom da página (aA) muda o tamanho do ponto
  const half = W / 2, lensPx = cfg.ipd * pxmm;
  const S = Math.floor(Math.min(cfg.eye * pxmm, H, half * 2 - lensPx, lensPx));
  const eyeSep = 0.064, y0 = Math.max(0, Math.min(H - S, Math.floor((H - S) / 2 + (+cfg.eyeY || 0) * pxmm)));   // "imagem para cima/baixo": acerta a altura do centro da lente
  const vq = viewQuat();
  for (const side of [-1, 1]) {
    eyeCam.fov = cfg.fov; eyeCam.aspect = 1; eyeCam.updateProjectionMatrix();
    eyeCam.quaternion.copy(vq);
    eyeCam.position.copy(camera.position).add(new THREE.Vector3(side * eyeSep / 2, 0, 0).applyQuaternion(vq));
    eyeCam.updateMatrixWorld();
    const x = Math.round(half + side * lensPx / 2 - S / 2);
    renderer.setViewport(x, y0, S, S); renderer.setScissor(x, y0, S, S); renderer.render(scene, eyeCam);
  }
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- comando de voz (no óculos)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, voiceOn = false, paused = false, saved = null, pending = false;
const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const adjHist = [];
function adj(key, delta, min, max, label, unit, mult) {
  const old = +cfg[key];
  adjHist.push({ key, old, label }); if (adjHist.length > 30) adjHist.shift();
  cfg[key] = Math.round(Math.max(min, Math.min(max, mult ? old * mult : old + delta)) * 100) / 100; pending = true; syncUI(); onCfg();
  if (cfg[key] === old) { if (tv) stripNote(`${label} no limite`); else showMsg('No limite', '#fde68a', `${label} já está no ${delta > 0 || mult > 1 ? 'máximo' : 'mínimo'}`, 2); say('no limite'); calShortly(); return; }
  const v = String(cfg[key]).replace('.', ',');
  if (tv) stripNote(`${label} ${v}${unit}`); else showMsg(`${label}: ${v}${unit}`, '#22d3ee', 'diga "esta opção" para guardar', 2.5);
  say(`${label} ${v}`); calShortly();
}
// quanto a quadra anda num passo para o lado: 100%, 70%, 50%, 35%, 25%, 15%, 0%
const SIDES = [0, 0.15, 0.25, 0.35, 0.5, 0.7, 1, 1.5];
function sideAdj(dir) {
  const cur = cfg.tvSide == null ? 0.5 : +cfg.tvSide; let i = SIDES.findIndex((v) => v >= cur - 0.001); if (i < 0) i = SIDES.length - 1;
  if (dir < 0 && SIDES[i] > cur + 0.001) i--;   // valor no meio de dois: desce para o de baixo
  const j = Math.max(0, Math.min(SIDES.length - 1, i + dir));
  if (SIDES[j] === cur) { if (tv) stripNote('Lados no limite'); say('no limite'); calShortly(); return; }
  cfg.tvSide = SIDES[j]; pending = true; syncUI(); onCfg();
  const p = Math.round(SIDES[j] * 100) + '%'; if (tv) stripNote('Lados ' + p); else showMsg('Lados: ' + p, '#22d3ee', 'diga "esta opção" para guardar', 2.5);
  say('Lados ' + Math.round(SIDES[j] * 100) + ' por cento'); calShortly();
}
// modo TV: ajuste antes de jogar (quadra mais perto ou longe, maior ou menor, mais alta ou mais baixa)
let tvCal = false;
// botões do ajuste: aparecem ao entrar e ao tocar na tela, e somem sozinhos para a quadra ficar livre
let calBtnT = null;
function calButtons(show, secs = 4) {
  clearTimeout(calBtnT); $('tvcal').style.display = show && tvCal ? 'flex' : 'none';
  if (show && tvCal) calBtnT = setTimeout(() => calButtons(false), secs * 1000);
}
function calShortly() { if (tvCal && $('tvcal').style.display !== 'none') calButtons(true, 2.5); }
function calMsg() {}
function startCal() { if (!tv) return; tvCal = true; paused = true; hudMsg.until = 0; $('tvbar').style.display = 'none'; calButtons(true, 5); stripNote('Ajuste: fale ou toque na tela'); say('Ajuste a quadra pela voz ou pelos botões. Quando ficar bom, confirme.'); }
function endCal() {
  tvCal = false; paused = false; calButtons(false); if (tv) $('tvbar').style.display = 'flex'; stripNote('');
  saveCfg(); saved = JSON.stringify(cfg); pending = false; sfx.ok(); showMsg('Vamos jogar', '#10b981', 'ajuste guardado', 2); say('ajuste guardado, vamos jogar');
}
const TVVOICE = [
  [/menos (?:para o )?lado|lados? menos|anda menos para o lado/, () => sideAdj(-1)],
  [/mais (?:para o )?lado|lados? mais/, () => sideAdj(1)],
  // perto/longe mexe na distância; se ela já está no limite, aumenta ou diminui o tamanho, para sempre mudar algo
  [/mais perto|aproxima|perto|chega/, () => (+cfg.tvView <= 0 ? adj('tvZoom', 1, 0.4, 3, 'Tamanho', '', 1.2) : adj('tvView', -1.5, 0, 12, 'Distância', ' metros'))],
  [/mais longe|afasta|longe|recua/, () => (+cfg.tvView >= 12 ? adj('tvZoom', -1, 0.4, 3, 'Tamanho', '', 1 / 1.2) : adj('tvView', 1.5, 0, 12, 'Distância', ' metros'))],
  [/maior|aumenta|grande|amplia/, () => adj('tvZoom', 1, 0.4, 3, 'Tamanho', '', 1.2)],
  [/menor|diminui|pequen|reduz/, () => adj('tvZoom', -1, 0.4, 3, 'Tamanho', '', 1 / 1.2)],
  [/mais alto|mais alta|sobe|subir|alto|alta|cima/, () => adj('tvLift', 0.1, -1.5, 1.5, 'Altura', ' metro')],
  [/mais baixo|mais baixa|desce|descer|baixo|baixa/, () => adj('tvLift', -0.1, -1.5, 1.5, 'Altura', ' metro')],
  [/(?:esconde|tira|fecha|some)(?: o)? quadro/, () => rcToggle('hide')],
  [/(?:mostra|abre|volta)(?: o)? quadro|numeros/, () => rcToggle('show')],
  [/grava|registra|regista/, () => { if (cfg.rcH != null && cfg.racketCam === '1') { sfx.ok(); showMsg('Cor já gravada', '#10b981', 'é só jogar. Para gravar de novo, diga cor', 3); say('A cor da raquete já está gravada. É só jogar. Para gravar de novo, diga cor.'); } else colorStart(); }],
  [/esta opcao|essa opcao|pronto|confirma|salva|guarda|comeca|comecar/, () => { if (tvCal) endCal(); else { saveCfg(); saved = JSON.stringify(cfg); pending = false; sfx.ok(); showMsg('Guardado', '#10b981', 'ajuste salvo', 2); say('ajuste guardado'); } }],
  [/camera/, () => guideStart()],
  [/\b(?:cor|pano|fita)\b/, () => colorStart()],
  [/escala real|tamanho real|um para um|1 para 1/, () => { cfg.tvScale = 'real'; pending = true; syncUI(); stripNote('Escala real: 1 m = 1 m'); say('Escala real'); calShortly(); }],
  [/escala (?:de )?treino|modo treino/, () => { cfg.tvScale = 'treino'; pending = true; syncUI(); stripNote('Escala de treino'); say('Escala de treino'); calShortly(); }],
  [/ajusta|calibra/, () => startCal()],
  [/comando|ajuda/, () => say('Diga: mais perto, mais longe, maior, menor, mais alto, mais baixo, recentrar, pausa, continuar, ajustar, e no fim, esta opção.')],
];
const VOICE = [
  [/mais longe|afasta/, () => adj('fov', 5, 60, 120, 'Campo', '°')],
  [/mais perto|aproxima/, () => adj('fov', -5, 60, 120, 'Campo', '°')],
  [/imagem maior|aumenta/, () => adj('eye', 3, 40, 75, 'Imagem', ' mm')],
  [/imagem menor|diminui/, () => adj('eye', -3, 40, 75, 'Imagem', ' mm')],
  [/abre|abrir|separa/, () => adj('ipd', 1, 50, 75, 'Lentes', ' mm')],
  [/fecha|fechar|junta/, () => adj('ipd', -1, 50, 75, 'Lentes', ' mm')],
  [/mais rapido|rapida/, () => adj('speed', 10, 30, 110, 'Bola', ' km/h')],
  [/devagar|mais lento|lenta/, () => adj('speed', -10, 30, 110, 'Bola', ' km/h')],
  [/esta opcao|essa opcao|pronto|confirma|salva|guarda/, () => { saveCfg(); saved = JSON.stringify(cfg); pending = false; sfx.ok(); showMsg('Guardado', '#10b981', 'ajuste salvo', 2); say('ajuste guardado'); }],
  [/recentra|centro|frente/, () => { recenterAll(); say('recentrado'); }],
  [/pausa|parar|para a bola/, () => { paused = true; showMsg('Pausa', '#fde68a', 'diga "continuar"', 2); say('pausa'); }],
  [/continua|jogar|volta/, () => { if (tvCal) { endCal(); return; } paused = false; showMsg('Jogando', '#10b981', '', 1.5); say('continuando'); }],
  [/menu|sair/, () => exitAny()],
  [/comando|ajuda/, () => talk('comandos')],
];
// conversa durante o jogo: frases curtas e naturais para a raquete, a bola e a quadra.
// Se ele não disser de quem é, vale o último assunto ("raquete" e depois só "abaixe").
let talkSubj = 'quadra';
const HELP_VR = ['Jogo: lançar bola, saque, automático, silêncio', 'Raquete: abaixe, suba, menor, maior, mais suave, cor', 'Bola: mais rápida, mais devagar', 'Imagem: foco, olhos mais juntos, olhos mais separados', 'Está bom, está ruim, recentrar, pausa, menu', 'Acertar câmera, cabeça mais baixa, mais alta'];
let helpUntil = 0;
const HELP = ['Jogo: lançar bola, saque (ou toss), automático, silêncio, volta a falar', 'Raquete: abaixe, suba, menor, maior, mais lenta, mais rápida, mais suave', 'Bola: mais rápida, mais devagar', 'Quadra: mais perto, mais longe, maior, menor, suba, abaixe',
  'Está bom: guarda. Está ruim: volta como estava', 'Esconde quadro, mostra quadro, cor, câmera, menu'];
function talk(t) {
  const has = (re) => re.test(t);
  if (has(/\b(?:o que (?:eu )?(?:posso|devo) (?:falar|dizer)|o que (?:eu )?falo|comandos|ajuda)/)) {
    const hb = $('vozHelp');
    if (vr) { helpUntil = performance.now() + 15000; drawHud(); }
    else if (hb) { hb.innerHTML = '<b>O que você pode falar</b>' + HELP.map((x) => '<div>' + x + '</div>').join(''); hb.style.display = 'block'; clearTimeout(talk.t); talk.t = setTimeout(() => { hb.style.display = 'none'; }, 15000); }
    else showMsg('Pode falar', '#22d3ee', HELP[0], 8);
    say('Fale raquete, bola ou quadra, e depois: abaixe, suba, maior, menor, mais rápida ou mais devagar. Está bom guarda, está ruim desfaz.'); return true;
  }
  if (has(/\b(?:(?:esta|ta|ficou|assim) (?:bom|boa|otimo|otima|certo|perfeito)|gostei|perfeito|beleza)/)) {
    saveCfg(); saved = JSON.stringify(cfg); pending = false; adjHist.length = 0; sfx.ok(); showMsg('Guardado', '#10b981', '', 1.5); say('guardado'); return true;
  }
  if (has(/\b(?:(?:esta|ta|ficou) (?:ruim|pior)|piorou|desfaz|desfazer|volta como (?:estava|era)|nao gostei)/)) {
    const h = adjHist.pop();
    if (!h) { say('não tenho nada para voltar'); return true; }
    cfg[h.key] = h.old; pending = true; syncUI(); onCfg();
    const v = String(h.old).replace('.', ',');
    if (tv) stripNote('Voltei: ' + h.label + ' ' + v); else showMsg('Voltei', '#fde68a', h.label + ' ' + v, 2);
    say('voltei ' + h.label.toLowerCase()); return true;
  }
  const subj = has(/\braquete/) ? 'raquete' : has(/\b(?:bola|lancamento)/) ? 'bola' : has(/\b(?:quadra|imagem|tela|campo)/) ? 'quadra' : null;
  if (subj) talkSubj = subj;
  const who = subj || talkSubj;
  const down = has(/\b(?:abaix|desc|baix)/), up = has(/\b(?:sob|sub|suba|levant|alt[ao]|cima|ergu)/);
  const small = has(/\b(?:menor|pequen|diminu|reduz)/), big = has(/\b(?:maior|grand|aument|amplia)/);
  const slow = has(/\b(?:devagar|lent|calm|menos rapid)/), fast = !slow && has(/\b(?:rapid|ligeir|depressa|veloz)/);
  const loose = has(/\b(?:menos suave|solt)/), steady = !loose && has(/\b(?:suave|trem|firme|estavel)/);
  if (who === 'raquete') {
    if (down) { adj('rcLift', -0.1, -1, 1, 'Altura da raquete', ' metro'); return true; }
    if (up) { adj('rcLift', 0.1, -1, 1, 'Altura da raquete', ' metro'); return true; }
    if (small) { if (vr) adj('vrSize', -1, 0.5, 1.5, 'Raquete', '', 1 / 1.15); else adj('rcSize', -1, 0.2, 1.5, 'Raquete', '', 1 / 1.2); return true; }
    if (big) { if (vr) adj('vrSize', 1, 0.5, 1.5, 'Raquete', '', 1.15); else adj('rcSize', 1, 0.2, 1.5, 'Raquete', '', 1.2); return true; }
    if (slow) { adj('rcGain', -0.1, 0.3, 1.5, 'Movimento da raquete', ''); return true; }
    if (fast) { adj('rcGain', 0.1, 0.3, 1.5, 'Movimento da raquete', ''); return true; }
    if (loose) { adj('rcSmooth', -0.1, 0, 0.9, 'Suavidade', ''); return true; }
    if (steady) { adj('rcSmooth', 0.1, 0, 0.9, 'Suavidade', ''); return true; }
    if (subj) { say('Raquete: diga abaixe, suba, menor, maior, mais lenta, mais rápida ou mais suave'); return true; }
    return false;
  }
  if (who === 'bola') {
    if (slow) { adj('speed', -10, 30, 110, 'Bola', ' quilômetros por hora'); return true; }
    if (fast) { adj('speed', 10, 30, 110, 'Bola', ' quilômetros por hora'); return true; }
    if (subj) { say('Bola: diga mais rápida ou mais devagar'); return true; }
    return false;
  }
  if (subj === 'quadra' && tv) {   // "quadra" mais um verbo simples: altura e tamanho da quadra
    if (down) { adj('tvLift', -0.1, -1.5, 1.5, 'Altura', ' metro'); return true; }
    if (up) { adj('tvLift', 0.1, -1.5, 1.5, 'Altura', ' metro'); return true; }
    if (small) { adj('tvZoom', -1, 0.4, 3, 'Tamanho', '', 1 / 1.2); return true; }
    if (big) { adj('tvZoom', 1, 0.4, 3, 'Tamanho', '', 1.2); return true; }
  }
  // tremendo sem dizer de quem: é a raquete
  if (steady && (cfg.racketCam === '1' || vr && cfg.vrRacket === '1')) { talkSubj = 'raquete'; adj('rcSmooth', 0.1, 0, 0.9, 'Suavidade', ''); return true; }
  return false;
}
// comandos de jogo: lançar bola (forehand ou backhand ao acaso), toss do saque, bolas automáticas, falar ou não o resultado
let onDemand = false;
function queuePlay(kind) {
  if (!(vr || tv || demo)) return;
  if (tvCal) endCal();
  const first = !onDemand; onDemand = true; paused = false; B.queue = kind;
  if (first) showMsg(kind === 'toss' ? 'Saque' : 'Lançar bola', '#22d3ee', 'cada bola sai quando você pedir. Para voltar, diga automático', 3);
}
function playCmd(t) {
  const has = (re) => re.test(t);
  if (has(/\b(?:automatic\w*|bolas? sozinh\w*|sozinho)/)) { onDemand = false; B.queue = null; paused = false; showMsg('Bolas automáticas', '#10b981', '', 2); say('bolas automáticas'); return true; }
  if (has(/\b(?:silencio|cala a boca|nao (?:fala|fale)|par[ae] de falar)/)) { cfg.callOut = '0'; saveCfg(); showMsg('Sem falar', '#fde68a', 'diga volta a falar', 2); say('certo, não falo mais o resultado'); return true; }
  if (has(/\b(?:volta a falar|pode falar|fala (?:dentro|fora|se|o resultado))/)) { cfg.callOut = '1'; saveCfg(); say('certo, vou falar dentro e fora'); return true; }
  if (has(/\b(?:toss\w*|tos|tosse|tosso|tose|saque|sacar|saca|saco|servir|servico)\b|\b(?:joga|jogar|lanca|lancar|lance|bola) (?:a bola )?(?:pra|para) cima/) && !has(/\b(?:mais|menos) (?:rapid|devagar|lent)/)) { queuePlay('toss'); return true; }
  if (has(/\b(?:lanc\w*|jog(?:a|e|ar)|mand(?:a|e|ar)|solt(?:a|e|ar)|tac(?:a|ar))(?: a| uma| outra| mais uma)? bolas?\b|\b(?:outra|mais uma|nova|proxima) bola\b|^(?:lanc\w*|uma bola|bola|outra|mais uma|proxima)$/) && !has(/\b(?:mais|menos) (?:rapid|devagar|lent)/)) { queuePlay('ball'); return true; }
  return false;
}
function voiceCmd(text) {
  const t = norm(text);
  if (rc.step) {   // gravando a cor da raquete: gravar, pular e menu
    if (/\b(?:pula|pular|cancela)/.test(t)) { colorEnd(false); return true; }
    if (/\b(?:pronto|grava|registra|regista|ajusta|ok|esta opcao|essa opcao|confirma|salva)/.test(t)) { colorNow(); return true; }
    if (/\b(?:menu|sair)/.test(t)) { exitAny(); return true; }
    return false;
  }
  if (camGuide) {   // durante o guia da câmera só valem: pular, pronto/recentrar, menu
    if (/\b(?:pula|pular)/.test(t)) { guideEnd(false); return true; }
    if (/\b(?:pronto|esta opcao|essa opcao|recentra|centraliza)/.test(t)) { guideEnd(true); return true; }
    if (/\b(?:menu|sair)/.test(t)) { exitAny(); return true; }
    return false;
  }
  if (oc.on) {   // acertando a câmera: cancelar, sair, ou pedir bola (deixa como estava e joga)
    if (/\b(?:pula|pular|cancela|para)\b/.test(t)) { orientEnd(false, ''); say('Deixei como estava.'); return true; }
    if (/\b(?:menu|sair)/.test(t)) { exitAny(); return true; }
    if (playCmd(t)) { orientEnd(false, ''); paused = false; return true; }
  }
  if ((vr || tv || demo) && playCmd(t)) return true;
  if (fm.on) {   // teste de foco aberto
    if (/\b(?:pronto|esta bom|ta bom|esta opcao|essa opcao|guarda|confirma|salva)\b/.test(t)) { focusEnd(true); return true; }
    if (/\b(?:cancela|esta ruim|desiste)\b/.test(t)) { focusEnd(false); return true; }
    if (/\bfoco\b|nitid/.test(t)) { say('O foco de verdade é na rodinha de cima do óculos: ela aproxima ou afasta as lentes da tela. Gire devagar até as letras pequenas ficarem nítidas.'); return true; }
  }
  if (vr && /\bfoco\b|desfocad|embacad|nitid|\bborrad/.test(t)) { focusStart(); return true; }
  if (vr && /\b(?:olhos?|lentes?) mais junt/.test(t)) { adj('ipd', -1, 50, 75, 'Olhos', ' mm'); return true; }
  if (vr && /\b(?:olhos?|lentes?) mais separ/.test(t)) { adj('ipd', 1, 50, 75, 'Olhos', ' mm'); return true; }
  if (vr && /\bimagem (?:mais )?(?:para )?cima|\bimagem mais alta|\bsobe a imagem/.test(t)) { adj('eyeY', 1, -10, 10, 'Altura da imagem', ' mm'); return true; }
  if (vr && /\bimagem (?:mais )?(?:para )?baixo|\bimagem mais baixa|\bdesce a imagem/.test(t)) { adj('eyeY', -1, -10, 10, 'Altura da imagem', ' mm'); return true; }
  if (vr && /\b(?:mostra|mostrar|volta)\w* (?:o |a )?(?:resultado|frase|texto)/.test(t)) { cfg.vrRes = '1'; saveCfg(); say('Vou mostrar o resultado na frente.'); return true; }
  if (vr && /\b(?:esconde|tira|tirar|some)\w* (?:o |a )?(?:resultado|frase|texto)/.test(t)) { cfg.vrRes = '0'; saveCfg(); say('Resultado só falado.'); return true; }
  if (vr && /\b(?:acert|calibr|ajust|arrum)\w* (?:a )?camera/.test(t)) { orientStart(); return true; }
  if (vr && /\bespelh\w* (?:a )?(?:camera|imagem)/.test(t)) { cfg.vrCamMir = cfg.vrCamMir === '1' ? '0' : '1'; saveCfg(); showMsg('Câmera espelhada', '#22d3ee', '', 1.5); say('espelhei a imagem da câmera'); return true; }
  if (vr && /\b(?:cabeca|olhar|olho|olhando) mais (?:baixo|baixa)|\binclina(?:r|cao)? mais\b/.test(t)) { adj('vrPitch', 5, 0, 40, 'Cabeça baixa', ' graus'); return true; }
  if (vr && /\b(?:cabeca|olhar|olho|olhando) mais (?:alto|alta)|\binclina(?:r|cao)? menos\b/.test(t)) { adj('vrPitch', -5, 0, 40, 'Cabeça baixa', ' graus'); return true; }
  if (vr && /\b(?:cor|pano|fita)\b/.test(t)) { colorStart(); return true; }
  if (vr && /\b(?:grava|gravar|registra|regista)\b/.test(t)) { if (cfg.rcH != null && bc.running) { sfx.ok(); showMsg('Cor já gravada', '#10b981', 'para gravar de novo, diga cor', 3); say('A cor da raquete já está gravada. É só jogar. Para gravar de novo, diga cor.'); } else colorStart(); return true; }
  if (vr && /\b(?:camera|raquete|imagem) (?:invertida|ao contrario|de cabeca para baixo)|\bdesvira/.test(t)) { cfg.vrCamRot = ((+cfg.vrCamRot || 0) + 180) % 360; saveCfg(); showMsg('Câmera virada', '#22d3ee', '', 1.5); say('virei a imagem da câmera'); return true; }
  if (vr && /\bgir(?:a|e|ar) a camera/.test(t)) { cfg.vrCamRot = ((+cfg.vrCamRot || 0) + 90) % 360; saveCfg(); showMsg('Câmera girada', '#22d3ee', cfg.vrCamRot + ' graus', 1.5); say('girei a câmera um quarto de volta'); return true; }
  if (talk(t)) return true;
  for (const [re, fn] of (tv ? TVVOICE.concat(VOICE) : VOICE)) if (new RegExp('\\b(?:' + re.source + ')').test(t)) { fn(); return true; }   // só no começo da palavra
  return false;
}
// indicador do microfone (modo TV): ouvindo / parado, e as últimas palavras ouvidas
let micLast = '', micNote = '';
function stripNote(t) { micNote = t; const el = $('micpill'); if (el && el.className === 'on') micState('ok'); }
function micState(st) {
  const el = $('micpill'); if (!el) return;
  if (st === 'off') { el.className = 'off'; el.textContent = '● Microfone parado. Toque aqui para ligar'; return; }
  if (st !== 'ok') { el.className = 'off'; el.textContent = st; return; }
  el.className = 'on'; el.textContent = '● Ouvindo' + (micLast ? ': "' + micLast + '"' : '') + (micNote ? ' · ' + micNote : '');
}
function micHeard(t) { micLast = String(t).trim().slice(-40); if (voiceOn) micState('ok'); }
function startVoice() {
  if (cfg.voice !== '1' || voiceOn) return;
  if (!SR) { setTimeout(() => showMsg('Sem voz aqui', '#fde68a', 'este navegador não reconhece comandos de voz', 3), 4200); return; }
  try {
    rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = true;
    // cada frase ouvida: age logo pelos resultados parciais, uma vez por palavra nova;
    // o que começou enquanto o próprio app falava é ignorado (é o som da TV, não você)
    let seen = [];
    rec.onresult = (e) => {
      for (let i = e.resultIndex || 0; i < e.results.length; i++) {
        const r = e.results[i]; if (!r || !r[0]) continue;
        if (!seen[i]) seen[i] = { done: '', echo: speaking(), fin: false };
        const s = seen[i], txt = norm(r[0].transcript).trim();
        if (s.fin) continue;                       // frase já tratada (o iPhone às vezes manda de novo)
        if (r.isFinal) s.fin = true;
        if (s.echo) continue;
        const fresh = txt.startsWith(s.done) ? txt.slice(s.done.length).trim() : txt;
        if (fresh) { micHeard(r[0].transcript); if (voiceCmd(fresh)) s.done = txt; }
      }
    };
    rec.onstart = () => { seen = []; micState('ok'); };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed') { voiceOn = false; micState('Microfone bloqueado: Ajustes > Safari > Microfone'); showMsg('Microfone bloqueado', '#fde68a', 'libere o microfone para usar a voz', 3); }
      else if (e.error === 'service-not-allowed') { voiceOn = false; micState('Voz desligada: ative o Ditado em Ajustes > Geral > Teclado'); showMsg('Voz desligada', '#fde68a', 'ative o Ditado do iPhone', 3); }
    };
    rec.onend = () => { if (voiceOn && (vr || tv)) setTimeout(() => { try { rec.start(); } catch (e) { micState('off'); } }, 250); else micState('off'); };
    voiceOn = true; rec.start();
  } catch (e) { voiceOn = false; micState('off'); }
}
function stopVoice() { voiceOn = false; try { rec && rec.stop(); } catch (e) {} }

// ---------------------------------------------------------------- entrar / sair do óculos
let wakeLock = null;
async function enterVR() {
  ensureAudio(); startVoice();   // antes de qualquer espera: o iPhone só libera câmera e microfone no toque
  const camP = cfg.vrRacket === '1' && !sens.connected ? startBackCam() : null;
  try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch (e) {}
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {}
  try { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); } catch (e) {}
  vr = true; setSharp(true); $('menu').classList.add('hide'); $('exitbtn').style.display = 'block';
  saved = JSON.stringify(cfg); pending = false; paused = false; startVoice();
  if (camP) {
    camP.then((ok) => {
      if (!vr) return;
      if (!ok) { showMsg('Sem câmera de trás', '#fde68a', bc.err, 4); say('Não consegui abrir a câmera de trás, ' + bc.err); return; }
      if (cfg.rcH == null) setTimeout(() => { if (vr) colorStart(); }, 1500);
      else if (cfg.vrCamCal !== '1') setTimeout(() => { if (vr && !rc.step && !oc.on) orientStart(); }, 1500);
      else { showMsg('Raquete pela câmera', '#22d3ee', 'olhe para a raquete. Diga lançar bola', 4); say('Raquete pela câmera de trás. Diga lançar bola ou saque.'); }
    });
  } else if (!sens.connected && !demo) showMsg('Sem raquete', '#fde68a', 'conecte no menu ou use a demonstração', 3);
  setTimeout(() => { recenterHead(); if (!gotOri) showMsg('Visão fixa', '#fde68a', 'o celular não liberou o sensor de movimento', 3); }, 700);
  checkRot();
}
function exitVR() {
  if (fm.on) { fm.on = false; if (fm.mesh) fm.mesh.visible = false; } stopVoice(); stopBackCam(); if (rc.step) { rc.step = null; } oc.on = false; setSharp(false); if (pending && saved) { Object.assign(cfg, JSON.parse(saved)); pending = false; syncUI(); onCfg(); }
  vr = false; $('menu').classList.remove('hide'); $('exitbtn').style.display = 'none'; $('rot').style.display = 'none';
  try { wakeLock?.release(); } catch (e) {} wakeLock = null;
  try { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); } catch (e) {}
}
async function enterTV() {
  ensureAudio(); startVoice();   // antes de qualquer espera: o iPhone só libera o microfone no toque
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {}
  try { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); } catch (e) {}
  tv = true; $('menu').classList.add('hide'); $('exitbtn').style.display = 'block';
  saved = JSON.stringify(cfg); pending = false; paused = false; startVoice();
  $('micpill').style.display = 'block';
  if (cfg.voice !== '1') micState('Voz desligada no menu (Comando de voz)'); else if (!SR) micState('Este navegador não ouve comandos de voz'); else micState(voiceOn ? 'ok' : 'off');
  if (cfg.track === 'frente' && !(face.cam && face.cam.running)) startFace();
  if (cfg.track === 'frente') guideStart(); else startCal();
  if (!sens.connected && !demo) showMsg('Sem raquete', '#fde68a', 'conecte no menu ou use a demonstração', 3);
  else if (cfg.track === 'nenhum' || (cfg.track === 'tripe' && !trip.connected)) showMsg('Modo TV', '#22d3ee', 'sem câmera a quadra não acompanha a cabeça', 3);
  if (cfg.track !== 'frente') setTimeout(() => { recenterHead(); }, 700);
}
function exitAny() { if (tv) exitTV(); else exitVR(); }
function exitTV() {
  stopVoice(); if (pending && saved) { Object.assign(cfg, JSON.parse(saved)); pending = false; syncUI(); onCfg(); }
  if (rc.step) { rc.step = null; $('camguide').className = ''; $('cgTitle').textContent = 'Posicione a câmera'; $('cgOk').textContent = 'Já está bom'; }
  if (camGuide) { camGuide = null; $('camguide').style.display = 'none'; const v = face.cam && face.cam.video, pv = $('facePrev'); if (v && pv) pv.appendChild(v); }
  tv = false; tvCal = false; $('menu').classList.remove('hide'); $('exitbtn').style.display = 'none'; $('tvbar').style.display = 'none'; $('tvcal').style.display = 'none'; $('micpill').style.display = 'none'; hudMsg.until = 0;
  if (trip.src === 'face') stopFace();
  camera.quaternion.identity(); camera.updateProjectionMatrix();
  try { wakeLock?.release(); } catch (e) {} wakeLock = null;
  try { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); } catch (e) {}
}
window.addEventListener('keydown', (e) => {
  if (!vr && !tv) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); recenterAll(); }
  else if (e.key === 'Escape') exitAny();
  else if (e.key === 'p' || e.key === 'P') { paused = !paused; showMsg(paused ? 'Pausa' : 'Jogando', paused ? '#fde68a' : '#10b981', '', 1.5); }
});
function checkRot() { $('rot').style.display = 'none'; }
window.addEventListener('resize', checkRot);
let pressT = 0, pressTimer = null;
canvas.addEventListener('pointerdown', () => { if (!vr && !tv) return; pressT = performance.now(); pressTimer = setTimeout(() => { pressTimer = null; exitAny(); }, 900); });
canvas.addEventListener('pointerup', () => { if ((!vr && !tv) || !pressTimer) return; clearTimeout(pressTimer); pressTimer = null; if (tv && tvCal) calButtons($('tvcal').style.display === 'none', 6); else recenterAll(); });

$('btConnect').onclick = connectBT;
$('btTrip').onclick = connectTripod;
$('tripCode').value = localStorage.getItem('tvr_trip_code') || '';
$('btDemo').onclick = () => { ensureAudio(); demo = !demo; if (demo) { sens.connected = false; demoS.phase = 'ready'; } $('btDemo').textContent = demo ? 'Parar demonstração' : 'Modo demonstração (sem placa)'; };
$('btCal').onclick = calibrate;
$('btRecenter').onclick = () => { const ok = recenterRacket(); recenterHead(); $('calmsg').textContent = ok ? 'Recentrado.' : 'Aponte a raquete para a frente, deitada, e tente de novo.'; };
$('btEnter').onclick = enterVR;
$('btDemoVR').onclick = () => {
  if (!demo) { ensureAudio(); demo = true; sens.connected = false; demoS.phase = 'ready'; $('btDemo').textContent = 'Parar demonstração'; }
  enterVR();
};
$('exitbtn').onclick = exitAny;
$('btTV').onclick = enterTV;
$('rcBox').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); rcToggle(); });
$('btFace').onclick = () => { if (face.cam && face.cam.running) { stopFace(); $('btFace').textContent = 'Testar a câmera da frente'; } else { startFace(); $('btFace').textContent = 'Desligar a câmera da frente'; } };
$('tvRecenter').onclick = (e) => { e.stopPropagation(); recenterAll(); };
if ($('tvLaunch')) $('tvLaunch').onclick = (e) => { e.stopPropagation(); queuePlay('ball'); };
if ($('tvToss')) $('tvToss').onclick = (e) => { e.stopPropagation(); queuePlay('toss'); };
$('tvMenu').onclick = (e) => { e.stopPropagation(); exitAny(); };
$('micpill').onclick = (e) => { e.stopPropagation(); if (cfg.voice !== '1') { cfg.voice = '1'; syncUI(); saveCfg(); } if (voiceOn) { try { rec.stop(); } catch (x) {} } else startVoice(); };
$('tvAdjust').onclick = (e) => { e.stopPropagation(); if (tvCal) endCal(); else startCal(); };
for (const b of (document.querySelectorAll ? document.querySelectorAll('#tvcal button') : [])) b.onclick = (e) => { e.stopPropagation(); voiceCmd(b.dataset.cmd); };
$('cgSkip').onclick = (e) => { e.stopPropagation(); if (rc.step) colorEnd(false); else guideEnd(false); };
$('cgOk').onclick = (e) => { e.stopPropagation(); if (rc.step) colorNow(); else guideEnd(true); };
$('btDemoTV').onclick = () => {
  if (!demo) { ensureAudio(); demo = true; sens.connected = false; demoS.phase = 'ready'; $('btDemo').textContent = 'Parar demonstração'; }
  enterTV();
};

// para testes
window.__tvr = { get hudStatus() { return hudStatus; }, headNow, camera, tvPoint, rcScale, rcPlaneZ, RC_NY, rcDraw, rc, rcDetect, rcOn, colorStart, get camGuide() { return camGuide; }, guideStart, guideTick, voiceCmd, F, camera, player, nat, trip, onTripod, get paused() { return paused; }, onPacket, sens, cal, B, stats, cfg, get demo() { return demo; }, set demo(v) { demo = v; }, enterVR, exitVR, enterTV, exitTV, tvScreen, get tv() { return tv; }, get tvCal() { return tvCal; }, face, faceFeed, faceCalibrate, R, racket, recenterAll, launch: () => launch(performance.now()), toss: () => toss(performance.now()), bc, rcOnVR, rcDetectVR, startBackCam, get helpUntil() { return helpUntil; }, queuePlay, playCmd, orientStart, orientFinish, oc, bcDir, viewQuat, fm, focusStart, get hudMsg() { return hudMsg; }, get pr() { return curPR; }, get paused2() { return paused; }, get onDemand() { return onDemand; }, set onDemand(v) { onDemand = v; }, result, setConnected: (v) => { sens.connected = v; $('btCal').disabled = !v; $('btRecenter').disabled = !v; }, calibrate };
