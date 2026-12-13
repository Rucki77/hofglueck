import { MAP, cropById, treeById, animalById, buildingById, decoById, ITEMS, EXPANSIONS, activeEvent } from './data';
import { S, Entity, LAKE, isWater, landBounds, entAt, doneJobs, penReady, isRipe, now, PATHS, nextExpansion, inMap, weather, season, fmtClock } from './game';
import {
  TW, TH, SS, Sprite, grassTile, soilTile, pathTile, cropSprite, treeSprite, obstacleSprite, buildingSprite, houseSprite,
  penSprite, animalSprite, decoSprite, emojiCanvas, forestTree, signSprite, iso, petSprite, farmerSprite, SEASON, farmShopSprite,
} from './sprites';
import { shopBubble, shopCustomersWaiting } from './shop';
import { bizBackground } from './biz';

export const cam = { x: 0, y: 0, z: 0.6 };
let W = 0, H = 0, DPR = 1;
let canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D;

export function initRender(c: HTMLCanvasElement) {
  canvas = c; ctx = c.getContext('2d')!;
  resize(); window.addEventListener('resize', resize);
  const b = landBounds();
  centerOn((b.x0 + b.x1 + 1) / 2, (b.y0 + b.y1 + 1) / 2);
  cam.z = Math.min(innerWidth, innerHeight) < 700 ? 0.5 : 0.75;
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
}
export const toWorld = (fx: number, fy: number) => ({ x: (fx - fy) * TW / 2, y: (fx + fy) * TH / 2 });
export function centerOn(fx: number, fy: number) { const w = toWorld(fx, fy); cam.x = w.x; cam.y = w.y; }
export function worldToScreen(wx: number, wy: number) { return { x: (wx - cam.x) * cam.z + W / 2, y: (wy - cam.y) * cam.z + H / 2 }; }
export function tileToScreen(fx: number, fy: number) { const w = toWorld(fx, fy); return worldToScreen(w.x, w.y); }
export function screenToTile(sx: number, sy: number) {
  const wx = (sx - W / 2) / cam.z + cam.x, wy = (sy - H / 2) / cam.z + cam.y;
  const a = wx / (TW / 2), b = wy / (TH / 2);
  const fx = (a + b) / 2, fy = (b - a) / 2;
  return { fx, fy, x: Math.floor(fx), y: Math.floor(fy) };
}
export function clampCam() {
  const c = toWorld(MAP / 2, MAP / 2);
  const rx = MAP * TW / 2 + 200, ry = MAP * TH / 2 + 200;
  cam.x = Math.max(c.x - rx, Math.min(c.x + rx, cam.x));
  cam.y = Math.max(c.y - ry, Math.min(c.y + ry, cam.y));
  cam.z = Math.max(0.25, Math.min(1.7, cam.z));
}

// ── Effekte ────────────────────────────────────────────────
interface Float { x: number; y: number; text: string; color: string; t0: number }
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; kind: 'dot' | 'smoke' | 'star' | 'leaf' | 'heart' }
const floats: Float[] = [];
const parts: Part[] = [];
export function addFloat(fx: number, fy: number, text: string, color = '#ffffff') {
  const w = toWorld(fx, fy);
  // Überlappung vermeiden
  const t = performance.now();
  let off = 0; for (const f of floats) if (Math.abs(f.x - w.x) < 30 && Math.abs(f.y - w.y + off) < 20 && t - f.t0 < 400) off += 18;
  floats.push({ x: w.x, y: w.y - off, text, color, t0: t });
}
export function addBurst(fx: number, fy: number, color: string, n = 10) {
  const w = toWorld(fx, fy);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 120;
    parts.push({ x: w.x, y: w.y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - 120, life: 0, max: 0.6 + Math.random() * 0.5, color, size: 2 + Math.random() * 3.5, kind: Math.random() < 0.3 ? 'star' : Math.random() < 0.5 ? 'leaf' : 'dot' });
  }
}
// Ernte fliegt ins Lager
const flyers: { e: string; sx: number; sy: number; t0: number; dur: number }[] = [];
export function addFlyer(fx: number, fy: number, emoji: string, n: number) {
  if (flyers.length > 30) return;
  const s = tileToScreen(fx, fy);
  for (let i = 0; i < Math.min(n, 3); i++) flyers.push({ e: emoji, sx: s.x + (i - 1) * 8, sy: s.y - 30 * cam.z, t0: performance.now() + i * 70, dur: 650 + Math.random() * 150 });
}
export function addHearts(fx: number, fy: number) {
  const w = toWorld(fx, fy);
  for (let i = 0; i < 6; i++) parts.push({ x: w.x + (Math.random() - 0.5) * 80, y: w.y - 20 - Math.random() * 30, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 30, life: 0, max: 1.2 + Math.random() * 0.5, color: '#ff4d6d', size: 7, kind: 'heart' });
}
function smoke(wx: number, wy: number) {
  parts.push({ x: wx + (Math.random() - 0.5) * 4, y: wy, vx: 8 + Math.random() * 10, vy: -22 - Math.random() * 10, life: 0, max: 2.4 + Math.random(), color: '#ffffff', size: 5 + Math.random() * 3, kind: 'smoke' });
}

// ── Tiersimulation ─────────────────────────────────────────
interface Ani { u: number; v: number; tu: number; tv: number; wait: number; flip: boolean; step: number }
const anis = new Map<number, Ani[]>();
function penArea(id: string) { return id === 'duck' || id === 'fish' ? { u0: -0.6, u1: 1.1, v0: -0.6, v1: 1.1 } : { u0: -1.05, u1: 1.1, v0: -1.05, v1: 1.1 }; }
function okSpot(id: string, u: number, v: number) { return id === 'bee' || id === 'fish' || id === 'duck' ? true : !(u < -0.05 && v < -0.05); }
function randSpot(id: string) {
  const a = penArea(id);
  for (let i = 0; i < 20; i++) { const u = a.u0 + Math.random() * (a.u1 - a.u0), v = a.v0 + Math.random() * (a.v1 - a.v0); if (okSpot(id, u, v)) return { u, v }; }
  return { u: 0.6, v: 0.6 };
}
function updateAnimals(e: Entity, dt: number) {
  let list = anis.get(e.id);
  const n = e.animals || 0;
  if (!list) { list = []; anis.set(e.id, list); }
  while (list.length < n) { const p = randSpot(e.def); list.push({ ...p, tu: p.u, tv: p.v, wait: Math.random() * 3, flip: Math.random() < 0.5, step: 0 }); }
  if (list.length > n) list.length = n;
  const active = !!e.fed;
  const speed = e.def === 'fish' ? 0.5 : e.def === 'duck' ? 0.3 : 0.22;
  for (const a of list) {
    if (a.wait > 0) { a.wait -= dt * (active ? 1.6 : 1); continue; }
    const du = a.tu - a.u, dv = a.tv - a.v, d = Math.hypot(du, dv);
    if (d < 0.03) { a.wait = 1 + Math.random() * 4; const p = randSpot(e.def); a.tu = p.u; a.tv = p.v; continue; }
    const s = Math.min(d, speed * dt);
    a.u += du / d * s; a.v += dv / d * s; a.step += dt * 8;
    a.flip = (du - dv) < 0;
  }
  return list;
}

// ── Bäuerin & Haustiere ───────────────────────────────────
interface Actor { kind: 'pet' | 'farmer'; id: string; fx: number; fy: number; tx: number; ty: number; wait: number; flip: boolean; step: number }
const actors: Actor[] = [];
function randOwned() { const b = landBounds(); for (let i = 0; i < 30; i++) { const x = b.x0 + Math.random() * (b.x1 - b.x0 + 1), y = b.y0 + Math.random() * (b.y1 - b.y0 + 1); if (!isWater(Math.floor(x), Math.floor(y))) { const e = entAt(Math.floor(x), Math.floor(y)); if (!e || e.kind === 'plot' || e.kind === 'deco') return { x, y }; } } return { x: b.x0 + 4.5, y: b.y0 + 4.5 }; }
export function resetActors() { actors.length = 0; anis.clear(); }
export function farmerGoTo(fx: number, fy: number) { const f = actors.find(a => a.kind === 'farmer'); if (f && Math.hypot(f.fx - fx, f.fy - fy) < 12) { f.tx = fx + 0.6; f.ty = fy + 0.6; f.wait = 0; } }
function updateActors(dt: number) {
  if (!actors.some(a => a.kind === 'farmer')) { const b = landBounds(); actors.push({ kind: 'farmer', id: 'farmer', fx: b.x0 + 4.5, fy: b.y0 + 4.8, tx: b.x0 + 4.5, ty: b.y0 + 4.8, wait: 2, flip: false, step: 0 }); }
  for (const p of S.pets) if (!actors.some(a => a.kind === 'pet' && a.id === p.id)) { const r = randOwned(); actors.push({ kind: 'pet', id: p.id, fx: r.x, fy: r.y, tx: r.x, ty: r.y, wait: 1, flip: false, step: 0 }); }
  const farmer = actors.find(a => a.kind === 'farmer')!;
  for (const a of actors) {
    if (a.wait > 0) { a.wait -= dt; continue; }
    const dx = a.tx - a.fx, dy = a.ty - a.fy, d = Math.hypot(dx, dy);
    const sp = a.kind === 'farmer' ? 1.1 : a.id === 'dog' ? 1.6 : a.id === 'cat' ? 1.0 : 0.6;
    if (d < 0.05) {
      a.wait = a.kind === 'farmer' ? 1.5 + Math.random() * 4 : 1 + Math.random() * 3;
      if (a.id === 'dog' && Math.random() < 0.6) { a.tx = farmer.fx + (Math.random() - 0.5) * 1.6; a.ty = farmer.fy + (Math.random() - 0.5) * 1.6; }
      else { const r = randOwned(); a.tx = r.x; a.ty = r.y; }
      continue;
    }
    const st = Math.min(d, sp * dt);
    a.fx += dx / d * st; a.fy += dy / d * st; a.step += dt * (a.kind === 'farmer' ? 6 : 9);
    a.flip = (dx - dy) < 0;
  }
}
function drawActor(a: Actor) {
  const w = toWorld(a.fx, a.fy);
  const s = worldToScreen(w.x, w.y);
  const moving = a.wait <= 0;
  const frame = a.kind === 'farmer' ? (moving ? 1 + (Math.floor(a.step) % 2) : 0) : (moving ? Math.floor(a.step) % 2 : 0);
  const sp = a.kind === 'farmer' ? farmerSprite(frame) : petSprite(a.id, frame);
  const k = cam.z / SS * 1.15;
  ctx.save(); ctx.translate(s.x, s.y - (moving ? Math.abs(Math.sin(a.step * 1.5)) * 2 * cam.z : 0)); if (a.flip) ctx.scale(-1, 1);
  ctx.drawImage(sp.c, -sp.ax * k, -sp.ay * k, sp.c.width * k, sp.c.height * k);
  ctx.restore();
}
export function hitActor(sx: number, sy: number) {
  let best: Actor | null = null, bd = 34;
  for (const a of actors) { const s = tileToScreen(a.fx, a.fy); const d = Math.hypot(s.x - sx, s.y - 25 * cam.z - sy); if (d < bd) { bd = d; best = a; } }
  return best ? { kind: best.kind, id: best.id, fx: best.fx, fy: best.fy } : null;
}

// ── Schmetterlinge & Wolken ───────────────────────────────
const butterflies = Array.from({ length: 7 }, (_, i) => ({ fx: 0, fy: 0, tx: 0, ty: 0, c: ['#ffffff', '#ffeb3b', '#ff8a65', '#ba68c8', '#4fc3f7', '#fff59d', '#f48fb1'][i], ph: Math.random() * 6, init: false }));
const clouds = Array.from({ length: 5 }, (_, i) => ({ fx: Math.random() * MAP * 1.5 - 10, fy: Math.random() * MAP, r: 4 + Math.random() * 4, sp: 0.15 + Math.random() * 0.12, i }));

const blotches = (() => {
  let seed = 99; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  return Array.from({ length: 70 }, () => ({ fx: -6 + r() * (MAP + 12), fy: -6 + r() * (MAP + 12), r: 2.5 + r() * 4.5, c: r() < 0.5 ? 'rgba(255,255,220,0.07)' : 'rgba(40,70,60,0.06)' }));
})();
// ── Wald-Rand ─────────────────────────────────────────────
const forest: { fx: number; fy: number; k: number }[] = [];
(() => {
  let seed = 4242; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let y = -7; y < MAP + 7; y++) for (let x = -7; x < MAP + 7; x++) {
    if (x >= 0 && y >= 0 && x < MAP && y < MAP) continue;
    const front = x >= MAP || y >= MAP;
    const dist = Math.max(-x, -y, x - MAP + 1, y - MAP + 1);
    const p = front ? (dist > 2 ? 0.35 : 0.08) : 0.5 + dist * 0.06;
    if (r() < p) forest.push({ fx: x + 0.2 + r() * 0.6, fy: y + 0.2 + r() * 0.6, k: Math.floor(r() * 6) });
  }
})();

// ── Countdowns ─────────────────────────────────────────────
interface Timer { x: number; y: number; sec: number; p: number; kind: 'pill' | 'bar'; extra?: string }
const timers: Timer[] = [];
function queueTimer(wx: number, wy: number, sec: number, p: number, kind: Timer['kind'], extra?: string) { timers.push({ x: wx, y: wy, sec, p: Math.max(0, Math.min(1, p)), kind, extra }); }
function drawTimers() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const tm of timers) {
    const s = worldToScreen(tm.x, tm.y);
    if (s.x < -80 || s.x > W + 80 || s.y < -40 || s.y > H + 40) continue;
    const txt = fmtClock(tm.sec) + (tm.extra || '');
    if (tm.kind === 'pill') {
      const fs = Math.round(Math.max(10, Math.min(13, 11 * cam.z * 1.5)));
      ctx.font = `700 ${fs}px Fredoka, sans-serif`;
      const tw = ctx.measureText(txt).width, h = fs + 6, r = h / 2 - 2.5;
      const w = tw + h + 6, x = s.x - w / 2, y = s.y - h / 2;
      ctx.fillStyle = 'rgba(45,30,18,0.72)'; rr(x, y, w, h, h / 2); ctx.fill();
      const cx = x + h / 2 + 1, cy = s.y;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#8ee05a'; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + tm.p * Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(txt, x + h + 2 + tw / 2, cy + 0.5);
    } else {
      const w = 74 * Math.max(0.72, Math.min(1.1, cam.z * 1.2)), h = 16;
      const x = s.x - w / 2, y = s.y;
      ctx.fillStyle = 'rgba(40,30,20,0.6)'; rr(x - 2, y - 2, w + 4, h + 4, 9); ctx.fill();
      ctx.fillStyle = '#fffaf0'; rr(x, y, w, h, 8); ctx.fill();
      const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#9be36a'); g.addColorStop(1, '#4caf50');
      ctx.fillStyle = g; rr(x, y, Math.max(h, w * tm.p), h, 8); ctx.fill();
      ctx.font = '700 11px Fredoka, sans-serif';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.strokeText('⏱ ' + txt, s.x, y + h / 2 + 0.5);
      ctx.fillStyle = '#2f2418'; ctx.fillText('⏱ ' + txt, s.x, y + h / 2 + 0.5);
    }
  }
}

// ── Hilfen ─────────────────────────────────────────────────
function draw(sp: Sprite, wx: number, wy: number, alpha = 1, skew = 0, scale = 1) {
  const k = cam.z / SS * scale;
  const s = worldToScreen(wx, wy);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (skew) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.transform(1, 0, skew, 1, 0, 0);
    ctx.drawImage(sp.c, -sp.ax * k, -sp.ay * k, sp.c.width * k, sp.c.height * k);
    ctx.restore();
  } else ctx.drawImage(sp.c, s.x - sp.ax * k, s.y - sp.ay * k, sp.c.width * k, sp.c.height * k);
  if (alpha !== 1) ctx.globalAlpha = 1;
}
function grassVariant(x: number, y: number) {
  const n = Math.sin(x * 0.37 + 1.3) + Math.sin(y * 0.41 + 0.7) + Math.sin((x + y) * 0.21) + Math.sin((x - y) * 0.29);
  const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
  return (Math.floor((n / 4 + 1) * 3) + (h % 3)) % 8;
}
function bubble(wx: number, wy: number, emoji: string, t: number, sub?: string, faded = false) {
  const s = worldToScreen(wx, wy);
  const bob = Math.sin(t * 3 + wx) * 3;
  const r = Math.max(13, 20 * Math.min(1, cam.z * 1.4));
  const x = s.x, y = s.y + bob;
  ctx.save();
  ctx.globalAlpha = faded ? 0.85 : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x + 2, y + 3, r, r, 0, 0, 7); ctx.fill();
  ctx.fillStyle = faded ? '#fff6e6' : '#ffffff'; ctx.strokeStyle = faded ? '#e0a96d' : '#7cc04b'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 5, y + r - 1); ctx.lineTo(x, y + r + 7); ctx.lineTo(x + 5, y + r - 1); ctx.fill();
  const ec = emojiCanvas(emoji, 48);
  const es = r * 1.45;
  ctx.drawImage(ec, x - es / 2, y - es / 2, es, es);
  if (sub) {
    ctx.font = `700 ${Math.round(r * 0.6)}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = faded ? '#c0392b' : '#2e7d32'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.strokeText(sub, x + r * 0.8, y + r * 0.7); ctx.fillText(sub, x + r * 0.8, y + r * 0.7);
  }
  ctx.restore();
}

// ── Platzierungs-Vorschau ──────────────────────────────────
export const ghost: { on: boolean; x: number; y: number; w: number; h: number; ok: boolean; sprite: (() => Sprite) | null; path?: string } = { on: false, x: 0, y: 0, w: 1, h: 1, ok: false, sprite: null };
export const hover = { x: -1, y: -1, t: 0 };
export let gridOn = false;
export const setGrid = (v: boolean) => { gridOn = v; };

// ── Haupt-Zeichnen ─────────────────────────────────────────
let lastT = performance.now();
export function frame() {
  const tNow = performance.now();
  const dt = Math.min(0.05, (tNow - lastT) / 1000); lastT = tNow;
  const t = tNow / 1000;
  const wall = now();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // Hintergrund
  const bgc = SEASON === 'winter' ? ['#dfe9ee', '#d3e0e7'] : SEASON === 'autumn' ? ['#93a845', '#869b3d'] : ['#6aa84a', '#5d9a40'];
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, bgc[0]); bg.addColorStop(1, bgc[1]);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // Sichtbarer Kachelbereich
  const c1 = screenToTile(0, 0), c2 = screenToTile(W, 0), c3 = screenToTile(0, H), c4 = screenToTile(W, H);
  const minX = Math.floor(Math.min(c1.fx, c2.fx, c3.fx, c4.fx)) - 2, maxX = Math.ceil(Math.max(c1.fx, c2.fx, c3.fx, c4.fx)) + 2;
  const minY = Math.floor(Math.min(c1.fy, c2.fy, c3.fy, c4.fy)) - 2, maxY = Math.ceil(Math.max(c1.fy, c2.fy, c3.fy, c4.fy)) + 4;
  const visible = (fx: number, fy: number, m = 2) => fx >= minX - m && fx <= maxX + m && fy >= minY - m && fy <= maxY + m;
  const screenOk = (fx: number, fy: number) => { const s = tileToScreen(fx, fy); return s.x > -260 * cam.z - 50 && s.x < W + 260 * cam.z + 50 && s.y > -80 && s.y < H + 420 * cam.z + 80; };

  // 1) Boden
  const x0 = Math.max(-8, minX), x1 = Math.min(MAP + 8, maxX), y0 = Math.max(-8, minY), y1 = Math.min(MAP + 8, maxY);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const s = tileToScreen(x + 0.5, y + 0.5);
    if (s.x < -TW * cam.z || s.x > W + TW * cam.z || s.y < -TH * cam.z || s.y > H + TH * cam.z) continue;
    const w = toWorld(x + 0.5, y + 0.5);
    if (inMap(x, y)) {
      const gi = S.ground[y * MAP + x];
      const e = entAt(x, y);
      if (e && e.kind === 'plot') { draw(grassTile(grassVariant(x, y)), w.x, w.y); draw(soilTile(!!e.crop), w.x, w.y); continue; }
      if (gi) {
        const pm = (inMap(x, y - 1) && S.ground[(y - 1) * MAP + x] ? 1 : 0) | (inMap(x + 1, y) && S.ground[y * MAP + x + 1] ? 2 : 0) | (inMap(x, y + 1) && S.ground[(y + 1) * MAP + x] ? 4 : 0) | (inMap(x - 1, y) && S.ground[y * MAP + x - 1] ? 8 : 0);
        draw(pathTile(gi, PATHS[gi - 1].color!, pm), w.x, w.y); continue;
      }
    }
    draw(grassTile(grassVariant(x, y)), w.x, w.y);
  }
  // Großflächige Farbvariation der Wiese
  for (const bl of blotches) {
    const s = tileToScreen(bl.fx, bl.fy);
    const rx = bl.r * TW / 2 * cam.z;
    if (s.x < -rx || s.x > W + rx || s.y < -rx || s.y > H + rx) continue;
    const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rx);
    gr.addColorStop(0, bl.c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, rx * 0.5, 0, 0, 7); ctx.fill();
  }
  // 2) See
  drawLake(t);
  // Raster
  if (gridOn) {
    const b = landBounds();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = b.x0; i <= b.x1 + 1; i++) { const a = tileToScreen(i, b.y0), c = tileToScreen(i, b.y1 + 1); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); }
    for (let j = b.y0; j <= b.y1 + 1; j++) { const a = tileToScreen(b.x0, j), c = tileToScreen(b.x1 + 1, j); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); }
    ctx.stroke();
  }
  // Wolkenschatten (auf dem Boden)
  for (const c of clouds) {
    c.fx += c.sp * dt; c.fy -= c.sp * dt * 0.3;
    if (c.fx > MAP + 15) { c.fx = -15; c.fy = Math.random() * MAP; }
    const s = tileToScreen(c.fx, c.fy);
    const rx = c.r * TW / 2 * cam.z;
    const gr = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rx);
    gr.addColorStop(0, 'rgba(20,40,60,0.10)'); gr.addColorStop(1, 'rgba(20,40,60,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, rx * 0.5, 0, 0, 7); ctx.fill();
  }
  // Hover-Markierung
  if (hover.x >= 0 && performance.now() - hover.t < 600) diamondOutline(hover.x, hover.y, 1, 1, 'rgba(255,255,255,0.8)');

  // 3) Objekte sortieren
  type Item = { d: number; f: () => void };
  const items: Item[] = [];
  for (const e of S.ents) {
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    if (!visible(cx, cy, e.w + 2) || !screenOk(cx, cy)) continue;
    items.push({ d: cx + cy, f: () => drawEnt(e, t, dt, wall) });
  }
  for (const f of forest) if (visible(f.fx, f.fy, 3) && screenOk(f.fx, f.fy)) items.push({ d: f.fx + f.fy, f: () => { const w = toWorld(f.fx, f.fy); draw(forestTree(f.k), w.x, w.y); } });
  const nx = nextExpansion();
  if (nx) { const b = landBounds(); const sx = b.x1 + 1.5, sy = b.y1 + 1.5; if (visible(sx, sy)) items.push({ d: sx + sy, f: () => { const w = toWorld(sx, sy); draw(signSprite(), w.x, w.y); } }); }
  // Bäuerin & Haustiere
  updateActors(dt);
  for (const a of actors) if (visible(a.fx, a.fy)) items.push({ d: a.fx + a.fy + 0.3, f: () => drawActor(a) });
  // Schmetterlinge
  const b = landBounds();
  for (const bf of butterflies) {
    if (!bf.init || Math.hypot(bf.tx - bf.fx, bf.ty - bf.fy) < 0.2) { bf.tx = b.x0 + Math.random() * (b.x1 - b.x0); bf.ty = b.y0 + Math.random() * (b.y1 - b.y0); if (!bf.init) { bf.fx = bf.tx; bf.fy = bf.ty; bf.init = true; } }
    const dx = bf.tx - bf.fx, dy = bf.ty - bf.fy, d = Math.hypot(dx, dy) || 1;
    bf.fx += dx / d * dt * 0.8 + Math.sin(t * 3 + bf.ph) * dt * 0.6; bf.fy += dy / d * dt * 0.8 + Math.cos(t * 2.4 + bf.ph) * dt * 0.6;
    if (visible(bf.fx, bf.fy)) items.push({ d: bf.fx + bf.fy + 3, f: () => drawButterfly(bf, t) });
  }
  timers.length = 0;
  items.sort((a, b2) => a.d - b2.d);
  for (const it of items) it.f();

  // 4) Partikel
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    if (p.life > p.max) { parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'heart') { p.vy *= 0.98; }
    else if (p.kind !== 'smoke') p.vy += 420 * dt; else { p.size += dt * 6; }
    const s = worldToScreen(p.x, p.y);
    const a = 1 - p.life / p.max;
    ctx.globalAlpha = p.kind === 'smoke' ? a * 0.45 : a;
    ctx.fillStyle = p.color;
    const sz = p.size * cam.z * (p.kind === 'smoke' ? 1.6 : 1.2);
    if (p.kind === 'heart') { const hs = (14 + 10 * cam.z) * (0.6 + Math.min(1, p.life * 4) * 0.4); ctx.drawImage(emojiCanvas('❤️', 48), s.x - hs / 2, s.y - hs / 2 + Math.sin(p.life * 6) * 3, hs, hs); }
    else if (p.kind === 'star') { star(s.x, s.y, sz * 1.4, sz * 0.6, p.life * 6); }
    else if (p.kind === 'leaf') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(p.life * 8); ctx.beginPath(); ctx.ellipse(0, 0, sz * 1.3, sz * 0.6, 0, 0, 7); ctx.fill(); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(s.x, s.y, sz, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;

  // 5) Fremdes Land abdunkeln
  {
    const p = [tileToScreen(b.x0, b.y0), tileToScreen(b.x1 + 1, b.y0), tileToScreen(b.x1 + 1, b.y1 + 1), tileToScreen(b.x0, b.y1 + 1)];
    ctx.fillStyle = 'rgba(25,45,15,0.30)';
    ctx.beginPath(); ctx.rect(-10, -10, W + 20, H + 20);
    ctx.moveTo(p[0].x, p[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(p[i].x, p[i].y); ctx.closePath();
    ctx.fill('evenodd');
    ctx.setLineDash([10 * cam.z, 8 * cam.z]); ctx.strokeStyle = 'rgba(255,250,220,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(p[i].x, p[i].y); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  }

  // 6) Vorschau beim Bauen
  if (ghost.on) {
    diamondOutline(ghost.x, ghost.y, ghost.w, ghost.h, ghost.ok ? 'rgba(120,255,120,0.95)' : 'rgba(255,90,90,0.95)', ghost.ok ? 'rgba(120,255,120,0.25)' : 'rgba(255,80,80,0.25)');
    if (ghost.sprite) { const w = toWorld(ghost.x + ghost.w / 2, ghost.y + ghost.h / 2); draw(ghost.sprite(), w.x, w.y, 0.75); }
  }

  // 7) Tageszeit & Wetter
  if (S.settings.daynight) dayNight(wall, t);
  drawWeather(dt, t, wall);
  drawFlyers(tNow);

  // Countdowns (über allem gut lesbar)
  drawTimers();

  // 8) Schwebende Texte
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    const age = (tNow - f.t0) / 1000;
    if (age > 1.6) { floats.splice(i, 1); continue; }
    const s = worldToScreen(f.x, f.y);
    const y = s.y - 30 - age * 50;
    const sc = age < 0.15 ? 0.6 + age / 0.15 * 0.5 : 1.1 - Math.min(0.1, (age - 0.15));
    ctx.globalAlpha = age > 1.1 ? 1 - (age - 1.1) / 0.5 : 1;
    ctx.font = `700 ${Math.round(20 * sc)}px Fredoka, sans-serif`;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,30,20,0.85)'; ctx.strokeText(f.text, s.x, y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, s.x, y);
  }
  ctx.globalAlpha = 1;
}

function star(x: number, y: number, R: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, rr = i % 2 ? r : R; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function diamondOutline(x: number, y: number, w: number, h: number, stroke: string, fill?: string) {
  const p = [tileToScreen(x, y), tileToScreen(x + w, y), tileToScreen(x + w, y + h), tileToScreen(x, y + h)];
  ctx.beginPath(); ctx.moveTo(p[0].x, p[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(p[i].x, p[i].y); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.strokeStyle = stroke; ctx.lineWidth = 2.5; ctx.stroke();
}

function drawLake(t: number) {
  const s = tileToScreen(LAKE.cx, LAKE.cy);
  if (s.x < -2000 || s.x > W + 2000 || s.y < -1500 || s.y > H + 1500) return;
  ctx.save();
  // Iso-Matrix: Kachelraum → Bildschirm
  const z = cam.z;
  const o = worldToScreen(0, 0);
  ctx.transform(TW / 2 * z, TH / 2 * z, -TW / 2 * z, TH / 2 * z, o.x, o.y);
  const { cx, cy, rx, ry } = LAKE;
  ctx.fillStyle = '#d9c48f'; ctx.beginPath(); ctx.ellipse(cx, cy, rx + 0.35, ry + 0.35, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#c7ae73'; ctx.beginPath(); ctx.ellipse(cx, cy, rx + 0.12, ry + 0.12, 0, 0, 7); ctx.fill();
  const frozen = SEASON === 'winter';
  const gr = ctx.createRadialGradient(cx - 1, cy - 1, 0.3, cx, cy, Math.max(rx, ry));
  if (frozen) { gr.addColorStop(0, '#f2fbff'); gr.addColorStop(0.7, '#c4e4f2'); gr.addColorStop(1, '#a6d2e8'); }
  else { gr.addColorStop(0, '#7fd6f2'); gr.addColorStop(0.7, '#3d9bcc'); gr.addColorStop(1, '#2a77a8'); }
  ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.fill();
  if (frozen) {
    ctx.strokeStyle = 'rgba(120,170,200,0.5)'; ctx.lineWidth = 0.04;
    for (let i = 0; i < 7; i++) { const a = i * 0.9; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 0.5, cy + Math.sin(a) * 0.4); ctx.lineTo(cx + Math.cos(a + 0.3) * rx * 0.6, cy + Math.sin(a + 0.2) * ry * 0.6); ctx.lineTo(cx + Math.cos(a) * rx * 0.85, cy + Math.sin(a) * ry * 0.85); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(cx - 2 + i, cy - 1 + (i % 2) * 1.5, 0.8, 0.3, 0.4, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  // Glitzern
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.05;
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996, d = (i % 5) / 5 * 0.8;
    const px = cx + Math.cos(a) * rx * d, py = cy + Math.sin(a) * ry * d;
    const len = 0.3 + 0.2 * Math.sin(t * 1.3 + i);
    const off = Math.sin(t * 0.8 + i) * 0.15;
    ctx.beginPath(); ctx.moveTo(px - len + off, py + off); ctx.lineTo(px + len + off, py + off); ctx.stroke();
  }
  // Seerosen
  for (let i = 0; i < 6; i++) {
    const a = i * 1.7 + 0.4, d = 0.55 + (i % 3) * 0.12;
    const px = cx + Math.cos(a) * rx * d, py = cy + Math.sin(a) * ry * d;
    ctx.fillStyle = '#5aa84a'; ctx.beginPath(); ctx.arc(px, py, 0.22, 0.3, Math.PI * 2 - 0.1); ctx.lineTo(px, py); ctx.fill();
    if (i % 2 === 0) { ctx.fillStyle = '#f8bbd0'; ctx.beginPath(); ctx.arc(px + 0.05, py - 0.05, 0.08, 0, 7); ctx.fill(); }
  }
  ctx.restore();
  // Steg
}

function drawButterfly(bf: { fx: number; fy: number; c: string; ph: number }, t: number) {
  const s = tileToScreen(bf.fx, bf.fy);
  const y = s.y - 40 * cam.z - Math.sin(t * 2 + bf.ph) * 8 * cam.z;
  const flap = Math.abs(Math.sin(t * 14 + bf.ph));
  const sz = 6 * cam.z + 2;
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, sz * 0.8, sz * 0.3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = bf.c;
  ctx.beginPath(); ctx.ellipse(s.x - sz * 0.5 * flap, y, sz * 0.6 * flap + 0.5, sz * 0.8, -0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(s.x + sz * 0.5 * flap, y, sz * 0.6 * flap + 0.5, sz * 0.8, 0.4, 0, 7); ctx.fill();
  ctx.fillStyle = '#3e2723'; ctx.fillRect(s.x - 0.8, y - sz * 0.6, 1.6, sz * 1.2);
}

// ── Entitäten ──────────────────────────────────────────────
const smokeT = new Map<number, number>();
function chimneySmoke(id: number, wx: number, wy: number, rate = 0.5) {
  const last = smokeT.get(id) || 0;
  const t = performance.now() / 1000;
  if (t - last > rate) { smokeT.set(id, t); smoke(wx, wy); }
}
function maskFor(e: Entity) {
  let m = 0;
  const same = (x: number, y: number) => { const o = entAt(x, y); return !!o && o.kind === 'deco' && decoById.get(o.def)?.kind === decoById.get(e.def)?.kind; };
  if (same(e.x, e.y - 1)) m |= 1; if (same(e.x + 1, e.y)) m |= 2; if (same(e.x, e.y + 1)) m |= 4; if (same(e.x - 1, e.y)) m |= 8;
  return m;
}
function drawEnt(e: Entity, t: number, dt: number, wall: number) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const w = toWorld(cx, cy);
  switch (e.kind) {
    case 'plot': {
      if (!e.crop) return;
      const c = cropById.get(e.crop.id)!;
      const p = (wall - e.crop.t0) / (e.crop.t1 - e.crop.t0);
      const st = p >= 1 ? 3 : p > 0.6 ? 2 : p > 0.25 ? 1 : 0;
      const sway = Math.sin(t * 1.6 + e.x * 0.7 + e.y * 0.4) * 0.05;
      draw(cropSprite(c.id, st), w.x, w.y, 1, sway);
      if (st === 3 && Math.sin(t * 2 + e.x * 1.3 + e.y * 2.1) > 0.93) sparkle(w.x, w.y - 30, t + e.x);
      const tapped = hover.x === e.x && hover.y === e.y && performance.now() - hover.t < 4000;
      if (st < 3 && S.settings.timers && (cam.z >= 0.42 || tapped)) queueTimer(w.x, w.y - 4, (e.crop.t1 - wall) / 1000, p, 'pill');
      break;
    }
    case 'tree': {
      const tr = treeById.get(e.def)!;
      const young = wall < (e.t0 || 0) + tr.grow * 1000;
      const st = young ? 0 : wall >= (e.ready || 0) ? 2 : 1;
      const sway = Math.sin(t * 1.1 + e.x + e.y) * 0.015;
      draw(treeSprite(tr.id, st as 0 | 1 | 2), w.x, w.y, 1, sway);
      if (st === 2 && Math.sin(t * 2.2 + e.x * 1.7) > 0.9) sparkle(w.x + 10, w.y - 90, t);
      if (st < 2 && S.settings.timers && cam.z >= 0.35) {
        const t0 = young ? (e.t0 || 0) : (e.ready || 0) - tr.cycle * 1000;
        queueTimer(w.x, w.y + 14, ((e.ready || 0) - wall) / 1000, (wall - t0) / ((e.ready || 0) - t0), 'pill');
      }
      break;
    }
    case 'obstacle': draw(obstacleSprite(e.def, !!e.flip), w.x, w.y); break;
    case 'shop': {
      draw(farmShopSprite(), w.x, w.y);
      const bb = shopBubble();
      if (bb) bubble(w.x, w.y - 190, bb, t, bb === '🛎️' ? '×' + shopCustomersWaiting() : undefined, bb === '📦');
      break;
    }
    case 'house': {
      draw(houseSprite(), w.x, w.y);
      chimneySmoke(e.id, w.x + 12, w.y - 92, 0.55);
      if (activeEvent()?.id === 'xmas') fairyLights(w.x, w.y, t);
      if (cam.z > 0.35 && S.farmName) {
        const sp = worldToScreen(w.x, w.y + 78);
        ctx.font = `700 ${Math.round(Math.max(11, 15 * cam.z))}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(S.farmName).width + 16;
        ctx.fillStyle = 'rgba(255,248,232,0.9)'; ctx.strokeStyle = '#a87b4f'; ctx.lineWidth = 2;
        rr(sp.x - tw / 2, sp.y - 11, tw, 22, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5d3a1d'; ctx.fillText(S.farmName, sp.x, sp.y + 1);
      }
      break;
    }
    case 'building': {
      const b = buildingById.get(e.def)!;
      draw(buildingSprite(b.id), w.x, w.y);
      const busy = (e.queue || []).some(j => j.t0 <= wall && j.t1 > wall) || bizBackground(e);
      if (b.style === 'mill') millBlades(w.x, w.y - 150, t * (busy ? 1.6 : 0.4));
      if (b.style === 'watermill') waterWheel(w.x + 70, w.y - 22, t * (busy ? 1.5 : 0.5));
      if (busy && ['bakery', 'house', 'smokehouse'].includes(b.style)) chimneySmoke(e.id, w.x + 8, w.y - 70, 0.35);
      if (b.style === 'tower') chimneySmoke(e.id, w.x - 20, w.y - 100, busy ? 0.6 : 99);
      // Level-Sterne
      if ((e.lvl || 1) > 1) { const s = worldToScreen(w.x - 60, w.y + 18); ctx.font = `${Math.round(12 * Math.max(0.7, cam.z * 1.3))}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('⭐'.repeat((e.lvl || 1) - 1), s.x, s.y); }
      const done = doneJobs(e);
      if (done.length) bubble(w.x, w.y - 200, ITEMS.get(done[0].r)!.icon, t, done.length > 1 ? '×' + done.length : undefined);
      else if (bizBackground(e)) bubble(w.x, w.y - 190, '⚙️', t, undefined, true);
      else if (!busy && !(e.queue || []).length) bubble(w.x, w.y - 190, '💤', t, undefined, true);
      // Fortschrittsbalken
      const cur = (e.queue || []).find(j => j.t0 <= wall && j.t1 > wall);
      if (cur) {
        const waiting = (e.queue || []).filter(j => j.t0 > wall).length;
        if (S.settings.timers) queueTimer(w.x, w.y + 36, (cur.t1 - wall) / 1000, (wall - cur.t0) / (cur.t1 - cur.t0), 'bar', waiting ? `  +${waiting}` : '');
        else progressBar(w.x, w.y + 40, (wall - cur.t0) / (cur.t1 - cur.t0));
      }
      break;
    }
    case 'pen': {
      const a = animalById.get(e.def)!;
      draw(penSprite(a.id, 'back'), w.x, w.y);
      const list = updateAnimals(e, dt).slice().sort((p, q) => p.u + p.v - q.u - q.v);
      if (a.id === 'bee') {
        const n = (e.animals || 0) * 2;
        for (let i = 0; i < n; i++) {
          const ph = i * 1.9, rr = 0.5 + (i % 3) * 0.25;
          const fu = Math.cos(t * (0.8 + (i % 4) * 0.2) + ph) * rr, fv = Math.sin(t * (1.1 + (i % 3) * 0.2) + ph) * rr;
          const s = tileToScreen(cx + fu, cy + fv);
          const yy = s.y - (24 + Math.sin(t * 5 + i) * 8) * cam.z;
          ctx.fillStyle = '#fdd835'; ctx.beginPath(); ctx.ellipse(s.x, yy, 2.6 * cam.z + 1, 1.8 * cam.z + 0.8, 0, 0, 7); ctx.fill();
          ctx.fillStyle = '#222'; ctx.fillRect(s.x - 0.5, yy - 1.5, 1, 3);
          ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(s.x, yy - 2.5, 1.8 * cam.z + 0.6, 1 * cam.z + 0.4, 0, 0, 7); ctx.fill();
        }
      } else for (const an of list) {
        const ww = toWorld(cx + an.u, cy + an.v);
        const frame = Math.floor(an.step) % 2;
        const sp = animalSprite(a.id, frame);
        const k = cam.z / SS;
        const s = worldToScreen(ww.x, ww.y);
        const swim = a.id === 'fish' || a.id === 'duck';
        const bob = swim ? Math.sin(t * 2 + an.u * 5) * 1.5 : 0;
        if (a.id === 'fish') { ctx.globalAlpha = 0.75; }
        ctx.save(); ctx.translate(s.x, s.y + bob * cam.z); if (an.flip) ctx.scale(-1, 1);
        ctx.drawImage(sp.c, -sp.ax * k, -sp.ay * k, sp.c.width * k, sp.c.height * k);
        ctx.restore(); ctx.globalAlpha = 1;
        if (swim) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(s.x, s.y, 10 * cam.z + 2, 4 * cam.z + 1, 0, 0, 7); ctx.stroke(); }
      }
      draw(penSprite(a.id, 'front'), w.x, w.y);
      if (penReady(e)) bubble(w.x, w.y - 150, a.productIcon, t, '×' + e.fed!.n);
      else if (bizBackground(e)) bubble(w.x, w.y - 150, '⚙️', t, undefined, true);
      else if (!e.fed) bubble(w.x, w.y - 140, ITEMS.get(a.feed)!.icon, t, undefined, true);
      else if (S.settings.timers) queueTimer(w.x, w.y + 66, (e.fed.t1 - wall) / 1000, (wall - e.fed.t0) / (e.fed.t1 - e.fed.t0), 'bar');
      else progressBar(w.x, w.y + 70, (wall - e.fed.t0) / (e.fed.t1 - e.fed.t0));
      break;
    }
    case 'deco': {
      const d = decoById.get(e.def)!;
      if (d.path) return;
      const m = d.kind === 'fence' || d.kind === 'hedge' || d.kind === 'stonewall' ? maskFor(e) : 0;
      if (d.kind === 'balloon') { balloon(w.x, w.y, t); break; }
      draw(decoSprite(d.id, m), w.x, w.y, 1, d.kind === 'willow' || d.kind === 'sakura' ? Math.sin(t + e.x) * 0.012 : 0);
      if (d.kind === 'windwheel') windRotor(w.x, w.y - 78, t * 2.5);
      if (d.kind === 'fountain' || d.kind === 'unicornfountain') fountainSpray(w.x, w.y - (d.kind === 'fountain' ? 90 : 110), t, d.kind === 'unicornfountain');
      if (d.kind === 'lighthouse') beam(w.x, w.y - 98, t);
      break;
    }
  }
}
function fairyLights(wx: number, wy: number, t: number) {
  const pts: [number, number][] = [[-176, -60], [0, 28], [88, -70]];
  const cols = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#e040fb'];
  ctx.save();
  for (let seg = 0; seg < 2; seg++) {
    const [ax, ay] = pts[seg], [bx, by] = pts[seg + 1];
    const n = 14;
    ctx.strokeStyle = 'rgba(40,40,40,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) { const tt = i / n; const s = worldToScreen(wx + ax + (bx - ax) * tt, wy + ay + (by - ay) * tt + Math.sin(tt * Math.PI * n / 2) * 3 + 4); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }
    ctx.stroke();
    for (let i = 0; i <= n; i++) {
      const tt = i / n; const s = worldToScreen(wx + ax + (bx - ax) * tt, wy + ay + (by - ay) * tt + Math.sin(tt * Math.PI * n / 2) * 3 + 6);
      const on = Math.sin(t * 3 + i * 1.7 + seg) > -0.3;
      ctx.fillStyle = cols[(i + seg) % 5]; ctx.globalAlpha = on ? 1 : 0.35;
      ctx.beginPath(); ctx.arc(s.x, s.y, 2.6 * cam.z + 1, 0, 7); ctx.fill();
      if (on) { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(s.x, s.y, 6 * cam.z + 2, 0, 7); ctx.fill(); }
    }
  }
  ctx.restore();
}
function sparkle(wx: number, wy: number, t: number) {
  const s = worldToScreen(wx, wy);
  ctx.fillStyle = 'rgba(255,255,220,0.95)';
  star(s.x, s.y, 7 * cam.z + 2, 2 * cam.z + 1, t);
}
function progressBar(wx: number, wy: number, p: number) {
  const s = worldToScreen(wx, wy);
  const w = 60 * Math.max(0.6, cam.z), h = 7;
  ctx.fillStyle = 'rgba(40,30,20,0.6)'; rr(s.x - w / 2 - 1.5, s.y - 1.5, w + 3, h + 3, 5); ctx.fill();
  ctx.fillStyle = '#ffffff'; rr(s.x - w / 2, s.y, w, h, 4); ctx.fill();
  const g = ctx.createLinearGradient(s.x - w / 2, 0, s.x + w / 2, 0); g.addColorStop(0, '#8bd35a'); g.addColorStop(1, '#4caf50');
  ctx.fillStyle = g; rr(s.x - w / 2, s.y, Math.max(4, w * Math.min(1, p)), h, 4); ctx.fill();
}
function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function millBlades(wx: number, wy: number, a: number) {
  const s = worldToScreen(wx, wy), z = cam.z;
  ctx.save(); ctx.translate(s.x + 4 * z, s.y); ctx.scale(z, z);
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.rotate(a + i * Math.PI / 2);
    ctx.fillStyle = '#6d4c33'; ctx.fillRect(-2, -4, 4, -82);
    ctx.fillStyle = 'rgba(250,245,230,0.95)'; ctx.strokeStyle = '#8d6e4a'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.rect(2, -18, 16, -64); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for (let k = 1; k < 5; k++) { ctx.moveTo(2, -18 - k * 13); ctx.lineTo(18, -18 - k * 13); } ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
  ctx.restore();
}
function waterWheel(wx: number, wy: number, a: number) {
  const s = worldToScreen(wx, wy), z = cam.z;
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z * 0.5, z);
  ctx.strokeStyle = '#6d4c33'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.stroke();
  for (let i = 0; i < 8; i++) { const b = a + i * Math.PI / 4; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(b) * 30, Math.sin(b) * 30); ctx.stroke(); ctx.fillStyle = '#8d6e4a'; ctx.save(); ctx.translate(Math.cos(b) * 32, Math.sin(b) * 32); ctx.rotate(b); ctx.fillRect(-4, -7, 8, 14); ctx.restore(); }
  ctx.restore();
  ctx.fillStyle = 'rgba(200,235,255,0.6)';
  for (let i = 0; i < 3; i++) { const yy = s.y + 30 * z + ((performance.now() / 8 + i * 20) % 40) * z * 0.5; ctx.beginPath(); ctx.arc(s.x + (i - 1) * 6 * z, yy, 2.5 * z, 0, 7); ctx.fill(); }
}
function windRotor(wx: number, wy: number, a: number) {
  const s = worldToScreen(wx, wy), z = cam.z;
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z, z);
  for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(a + i * Math.PI * 2 / 3); ctx.fillStyle = '#fafafa'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -18, 2, -40); ctx.lineTo(-2, -38); ctx.quadraticCurveTo(-2, -16, 0, 0); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = '#b0bec5'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, 7); ctx.fill();
  ctx.restore();
}
function fountainSpray(wx: number, wy: number, t: number, magic: boolean) {
  const s = worldToScreen(wx, wy), z = cam.z;
  for (let i = 0; i < 16; i++) {
    const ph = ((t * 0.9 + i / 16) % 1);
    const a = (i / 16) * Math.PI * 2;
    const x = s.x + Math.cos(a) * ph * 34 * z, y = s.y - Math.sin(ph * Math.PI) * 26 * z + ph * 40 * z + Math.sin(a) * ph * 14 * z;
    ctx.fillStyle = magic ? `hsla(${(i * 40 + t * 80) % 360},90%,80%,${1 - ph})` : `rgba(220,245,255,${0.9 - ph * 0.7})`;
    ctx.beginPath(); ctx.arc(x, y, (2.2 - ph) * z + 0.8, 0, 7); ctx.fill();
  }
}
function beam(wx: number, wy: number, t: number) {
  const night = nightFactor(now());
  if (night < 0.15) return;
  const s = worldToScreen(wx, wy), z = cam.z;
  const a = t * 1.2;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const len = 220 * z;
  const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, len);
  g.addColorStop(0, `rgba(255,240,180,${0.5 * night})`); g.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.arc(s.x, s.y, len, a - 0.18, a + 0.18); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function balloon(wx: number, wy: number, t: number) {
  const z = cam.z;
  const lift = 60 + Math.sin(t * 0.6) * 10;
  const g0 = worldToScreen(wx, wy);
  ctx.fillStyle = 'rgba(20,30,10,0.18)'; ctx.beginPath(); ctx.ellipse(g0.x, g0.y, 40 * z, 16 * z, 0, 0, 7); ctx.fill();
  const s = worldToScreen(wx + Math.sin(t * 0.4) * 6, wy - lift - 90);
  ctx.strokeStyle = '#6d4c33'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g0.x, g0.y); ctx.lineTo(s.x, s.y + 70 * z); ctx.stroke();
  ctx.save(); ctx.translate(s.x, s.y); ctx.scale(z, z);
  const cols = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa'];
  for (let i = 0; i < 6; i++) { ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.moveTo(0, 46); ctx.bezierCurveTo(-52 + i * 17.3, 20, -52 + i * 17.3, -55, -26 + i * 8.6 + 4, -60); ctx.lineTo(-26 + (i + 1) * 8.6 - 4, -60); ctx.bezierCurveTo(-52 + (i + 1) * 17.3, -55, -52 + (i + 1) * 17.3, 20, 0, 46); ctx.fill(); }
  const hg = ctx.createRadialGradient(-15, -30, 5, 0, -10, 60); hg.addColorStop(0, 'rgba(255,255,255,0.35)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(0, -10, 50, 58, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-10, 46); ctx.lineTo(-9, 62); ctx.moveTo(10, 46); ctx.lineTo(9, 62); ctx.stroke();
  ctx.fillStyle = '#8d6e4a'; ctx.fillRect(-11, 60, 22, 14);
  ctx.restore();
}

// ── Wetter ────────────────────────────────────────────────
const drops = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 0.6, ph: Math.random() * 6 }));
const fireflies = Array.from({ length: 26 }, () => ({ u: Math.random(), v: Math.random(), ph: Math.random() * 6 }));
let wetAlpha = 0, cloudAlpha = 0, rainbowA = 0;
function drawWeather(dt: number, t: number, wall: number) {
  const k = weather.kind;
  const targetWet = k === 'rain' || k === 'snow' ? 1 : 0;
  wetAlpha += (targetWet - wetAlpha) * Math.min(1, dt * 0.8);
  cloudAlpha += ((k === 'cloud' ? 1 : targetWet) - cloudAlpha) * Math.min(1, dt * 0.6);
  if (cloudAlpha > 0.01) { ctx.fillStyle = `rgba(50,60,85,${0.13 * cloudAlpha})`; ctx.fillRect(0, 0, W, H); }
  if (wetAlpha > 0.02) {
    const snow = k === 'snow' || (k !== 'rain' && season() === 'winter');
    if (snow) {
      ctx.fillStyle = `rgba(255,255,255,${0.9 * wetAlpha})`;
      for (const d of drops) {
        d.y += dt * 0.06 * d.s; d.x += Math.sin(t + d.ph) * dt * 0.01;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
        ctx.beginPath(); ctx.arc(((d.x % 1) + 1) % 1 * W, d.y * H, 1.5 + d.s * 1.8, 0, 7); ctx.fill();
      }
    } else {
      ctx.strokeStyle = `rgba(210,225,255,${0.55 * wetAlpha})`; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of drops) {
        d.y += dt * 1.4 * d.s; d.x -= dt * 0.12 * d.s;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random() * 1.2; }
        const x = d.x * W, y = d.y * H;
        ctx.moveTo(x, y); ctx.lineTo(x - 4 * d.s, y + 16 * d.s);
      }
      ctx.stroke();
    }
  }
  if ((SEASON === 'autumn' || SEASON === 'spring') && wetAlpha < 0.5) {
    const cols = SEASON === 'autumn' ? ['#e07a2f', '#c94f2a', '#e8b23a'] : ['#f8bbd0', '#ffffff', '#f48fb1'];
    for (let i = 0; i < 18; i++) {
      const d = drops[i];
      d.y += dt * 0.05 * d.s; d.x += (Math.sin(t * 1.3 + d.ph) * 0.02 + 0.015) * dt;
      if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
      const x = (((d.x % 1) + 1) % 1) * W, y = d.y * H;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 + d.ph); ctx.fillStyle = cols[i % 3]; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.6, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  // Regenbogen
  const rbTarget = wall < weather.rainbowUntil ? 1 : 0;
  rainbowA += (rbTarget - rainbowA) * Math.min(1, dt * 0.5);
  if (rainbowA > 0.01) {
    const cx = W * 0.7, cy = H * 0.55, R = Math.max(W, H) * 0.55;
    const cols = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#5856d6', '#af52de'];
    ctx.save(); ctx.globalAlpha = 0.22 * rainbowA; ctx.lineWidth = R * 0.035;
    cols.forEach((c, i) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(cx, cy, R - i * R * 0.035, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); });
    ctx.restore();
  }
  // Glühwürmchen
  const n = nightFactor(wall);
  if (n > 0.3 && season() !== 'winter') {
    const b = landBounds();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of fireflies) {
      const fx = b.x0 + f.u * (b.x1 - b.x0 + 1) + Math.sin(t * 0.3 + f.ph) * 0.6, fy = b.y0 + f.v * (b.y1 - b.y0 + 1) + Math.cos(t * 0.25 + f.ph) * 0.6;
      const s = tileToScreen(fx, fy);
      const a = (0.5 + 0.5 * Math.sin(t * 2.5 + f.ph * 3)) * n;
      const yy = s.y - (30 + Math.sin(t + f.ph) * 10) * cam.z;
      const g = ctx.createRadialGradient(s.x, yy, 0, s.x, yy, 9);
      g.addColorStop(0, `rgba(255,255,150,${a})`); g.addColorStop(1, 'rgba(255,255,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, yy, 9, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
}
let invBtn: HTMLElement | null = null;
function drawFlyers(tNow: number) {
  if (!flyers.length) return;
  if (!invBtn || !invBtn.isConnected) invBtn = document.querySelector('[data-act=inv]');
  const r = invBtn?.getBoundingClientRect();
  const tx = r ? r.left + r.width / 2 : W / 2, ty = r ? r.top + r.height / 2 : H - 40;
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    const p = (tNow - f.t0) / f.dur;
    if (p < 0) continue;
    if (p >= 1) { flyers.splice(i, 1); if (invBtn) { invBtn.classList.remove('bump'); void invBtn.offsetWidth; invBtn.classList.add('bump'); } continue; }
    const e = p * p * (3 - 2 * p);
    const cx = (f.sx + tx) / 2, cy = Math.min(f.sy, ty) - 120;
    const x = (1 - e) * (1 - e) * f.sx + 2 * (1 - e) * e * cx + e * e * tx;
    const y = (1 - e) * (1 - e) * f.sy + 2 * (1 - e) * e * cy + e * e * ty;
    const sz = 30 * (1 - e * 0.4);
    ctx.drawImage(emojiCanvas(f.e, 48), x - sz / 2, y - sz / 2, sz, sz);
  }
}

// ── Tag & Nacht ───────────────────────────────────────────
const DAY = 16 * 60 * 1000;
const phase = (wall: number) => (((wall - (S?.created || 0) + DAY * 0.12) % DAY) + DAY) % DAY / DAY;
export function nightFactor(wall: number) {
  const p = phase(wall); // 0..1
  // 0-0.55 Tag, 0.55-0.68 Abend, 0.68-0.9 Nacht, 0.9-1 Morgen
  if (p < 0.55) return 0;
  if (p < 0.68) return (p - 0.55) / 0.13;
  if (p < 0.9) return 1;
  return 1 - (p - 0.9) / 0.1;
}
export function timeOfDayLabel(wall = now()) {
  const p = phase(wall);
  return p < 0.08 ? '🌅' : p < 0.55 ? '☀️' : p < 0.68 ? '🌇' : p < 0.9 ? '🌙' : '🌄';
}
function dayNight(wall: number, t: number) {
  const n = nightFactor(wall);
  const p = phase(wall);
  const evening = p > 0.5 && p < 0.72 ? Math.sin(((p - 0.5) / 0.22) * Math.PI) : 0;
  if (evening > 0.01) { ctx.fillStyle = `rgba(255,140,60,${0.12 * evening})`; ctx.fillRect(0, 0, W, H); }
  if (n <= 0.01) return;
  ctx.fillStyle = `rgba(20,30,80,${0.36 * n})`;
  ctx.fillRect(0, 0, W, H);
  // Lichter
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const e of S.ents) {
    let lx = 0, ly = 0, r = 0;
    const w = toWorld(e.x + e.w / 2, e.y + e.h / 2);
    if (e.kind === 'deco' && e.def === 'lantern') { lx = w.x; ly = w.y - 60; r = 110; }
    else if (e.kind === 'house') { lx = w.x - 40; ly = w.y - 30; r = 160; }
    else if (e.kind === 'building') { lx = w.x - 30; ly = w.y - 20; r = 120; }
    else continue;
    const s = worldToScreen(lx, ly);
    if (s.x < -300 || s.x > W + 300 || s.y < -300 || s.y > H + 300) continue;
    const rad = r * cam.z * (1 + Math.sin(t * 3 + e.id) * 0.03);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad);
    g.addColorStop(0, `rgba(255,200,110,${0.42 * n})`); g.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, rad, 0, 7); ctx.fill();
  }
  ctx.restore();
  // Sterne
  ctx.fillStyle = `rgba(255,255,255,${0.6 * n})`;
  for (let i = 0; i < 40; i++) { const x = (i * 137.5) % W, y = (i * 71.3) % (H * 0.25); if (Math.sin(t * 2 + i) > 0.2) ctx.fillRect(x, y, 1.5, 1.5); }
}

// Sprites für die Bau-Vorschau
export function previewSprite(kind: string, def: string): (() => Sprite) | null {
  if (kind === 'building') return () => buildingSprite(def);
  if (kind === 'pen') return () => penSprite(def, 'back');
  if (kind === 'tree') return () => treeSprite(def, 1);
  if (kind === 'deco') { const d = decoById.get(def)!; if (d.path || d.kind === 'balloon') return null; return () => decoSprite(def, 0); }
  if (kind === 'house') return () => houseSprite();
  if (kind === 'shop') return () => farmShopSprite();
  return null;
}
export { isWater, EXPANSIONS };
