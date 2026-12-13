// Prozedurale, isometrische Sprites (werden einmalig gezeichnet und gecacht)
import { CropDef, TreeDef, AnimalDef, BuildingDef, DecoDef, cropById, treeById, animalById, buildingById, decoById } from './data';

export const TW = 128, TH = 64;
export const SS = (typeof window !== 'undefined' && window.devicePixelRatio >= 2) ? 2.4 : 2; // Sprite-Auflösung
export interface Sprite { c: HTMLCanvasElement; ax: number; ay: number }
const cache = new Map<string, Sprite>();
type G = CanvasRenderingContext2D;

export type SeasonName = 'winter' | 'spring' | 'summer' | 'autumn';
export let SEASON: SeasonName = 'summer';
export function setSeason(s: SeasonName) { SEASON = s; }
export const grassBase = () => SEASON === 'winter' ? '#eaf2f5' : SEASON === 'autumn' ? '#a4b84e' : '#7cc04b';
export function sprite(key: string, w: number, h: number, ax: number, ay: number, draw: (g: G) => void, outline = 0, seasonal = false): Sprite {
  if (seasonal) key += ':' + SEASON;
  let s = cache.get(key);
  if (s) return s;
  let c = document.createElement('canvas');
  c.width = Math.ceil(w * SS); c.height = Math.ceil(h * SS);
  const g = c.getContext('2d')!;
  g.scale(SS, SS); g.translate(ax, ay);
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw(g);
  if (outline > 0) c = addOutline(c, outline * SS);
  if (seasonal && SEASON === 'winter') addSnow(c);
  s = { c, ax: ax * SS, ay: ay * SS };
  cache.set(key, s);
  return s;
}

// Cartoon-Kontur: Silhouette (ohne weiche Schatten) leicht vergrößert hinter das Motiv legen
function addOutline(src: HTMLCanvasElement, px: number) {
  const w = src.width, h = src.height;
  const sg = src.getContext('2d')!;
  const id = sg.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] > 150 ? 215 : 0; d[i] = 58; d[i + 1] = 38; d[i + 2] = 24; d[i + 3] = a; }
  const m = document.createElement('canvas'); m.width = w; m.height = h;
  m.getContext('2d')!.putImageData(id, 0, 0);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const og = out.getContext('2d')!;
  og.drawImage(src, 0, 0); // Schatten etc. zuerst
  const n = 12;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; og.drawImage(m, Math.cos(a) * px, Math.sin(a) * px); }
  og.drawImage(src, 0, 0);
  return out;
}

// Schnee auf allen nach oben offenen Kanten
function addSnow(c: HTMLCanvasElement) {
  const w = c.width, h = c.height, g = c.getContext('2d')!;
  const id = g.getImageData(0, 0, w, h), d = id.data;
  const T = Math.round(6 * SS);
  for (let x = 0; x < w; x++) {
    let above = 0;
    for (let y = 0; y < h; y++) {
      const i = (y * w + x) * 4, a = d[i + 3];
      if (a > 160 && above < 60) {
        const wave = Math.round(Math.sin(x * 0.35) * 0.8 + Math.sin(x * 0.11) * 0.8);
        for (let k = 0; k < T + wave && y + k < h; k++) {
          const j = ((y + k) * w + x) * 4;
          if (d[j + 3] < 160) break;
          const sh = k / T;
          d[j] = 255 - sh * 24; d[j + 1] = 255 - sh * 16; d[j + 2] = 255 - sh * 4; d[j + 3] = 255;
        }
      }
      above = a;
    }
  }
  g.putImageData(id, 0, 0);
}

// ── Farbhilfen ─────────────────────────────────────────────
function hex(h: string): number[] {
  if (h[0] === '#') { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const m = h.match(/[\d.]+/g); // rgb(...) / rgba(...)
  return m ? [+m[0], +m[1], +m[2]] : [128, 128, 128];
}
export function shade(h: string, a: number) {
  const [r, g, b] = hex(h);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(a >= 0 ? v + (255 - v) * a : v * (1 + a))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function rgba(h: string, al: number) { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${al})`; }
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ── Iso-Grundformen ────────────────────────────────────────
export const iso = (u: number, v: number, z = 0): [number, number] => [(u - v) * TW / 2, (u + v) * TH / 2 - z];
function poly(g: G, pts: [number, number][], fill?: string | CanvasGradient, stroke?: string, lw = 1) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function ell(g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
}
function ball(g: G, x: number, y: number, r: number, col: string, hi = 0.45, edge = -0.35) {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, shade(col, hi)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col, edge));
  ell(g, x, y, r, r, gr);
}
function shadow(g: G, rx: number, ry: number, a = 0.22, x = 0, y = 0) {
  const gr = g.createRadialGradient(x, y, 0, x, y, rx);
  gr.addColorStop(0, `rgba(20,30,10,${a})`); gr.addColorStop(1, 'rgba(20,30,10,0)');
  g.save(); g.scale(1, ry / rx); ell(g, x, y * rx / ry, rx, rx, gr); g.restore();
}
function diamond(g: G, s = 1): [number, number][] { return [[0, -TH / 2 * s], [TW / 2 * s, 0], [0, TH / 2 * s], [-TW / 2 * s, 0]]; }
function leaf(g: G, x: number, y: number, len: number, wid: number, ang: number, col: string) {
  g.save(); g.translate(x, y); g.rotate(ang);
  const gr = g.createLinearGradient(0, -wid, 0, wid); gr.addColorStop(0, shade(col, 0.25)); gr.addColorStop(1, shade(col, -0.2));
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, 0); g.quadraticCurveTo(len * 0.5, wid, 0, 0);
  g.fillStyle = gr; g.fill();
  g.restore();
}

// ── Boden ──────────────────────────────────────────────────
export function grassTile(variant: number): Sprite {
  return sprite('grass' + variant + SEASON, TW + 2, TH + 2, TW / 2 + 1, TH / 2 + 1, g => {
    const base = shade(grassBase(), [0, -0.01, 0.01, -0.015, 0.015, 0, -0.01, 0.01][variant % 8]);
    const winter = SEASON === 'winter', autumn = SEASON === 'autumn', spring = SEASON === 'spring';
    poly(g, diamond(g, 1.015), base);
    const r = rng(variant * 977 + 3);
    g.save(); g.beginPath(); const d = diamond(g); g.moveTo(...d[0]); d.slice(1).forEach(p => g.lineTo(...p)); g.closePath(); g.clip();
    for (let i = 0; i < 14; i++) {
      const u = r() - 0.5, v = r() - 0.5; const [x, y] = iso(u, v);
      ell(g, x, y, 6 + r() * 10, 3 + r() * 5, rgba(r() < 0.5 ? '#ffffff' : '#2e5a14', 0.035 + r() * 0.03));
    }
    for (let i = 0; i < (winter ? 6 : 22); i++) {
      const u = r() - 0.5, v = r() - 0.5; const [x, y] = iso(u * 0.95, v * 0.95);
      g.strokeStyle = winter ? (r() < 0.5 ? '#8a9a6a' : '#a8b58a') : r() < 0.5 ? shade(base, -0.18) : shade(base, 0.18); g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 3); g.stroke();
    }
    if (winter) for (let i = 0; i < 5; i++) { const [x, y] = iso(r() - 0.5, r() - 0.5); ell(g, x, y, 5 + r() * 6, 2 + r() * 2, 'rgba(150,180,210,0.14)'); }
    if (autumn) for (let i = 0; i < 6; i++) { const [x, y] = iso(r() - 0.5, r() - 0.5); ell(g, x, y, 2.2, 1.2, ['#e07a2f', '#c94f2a', '#e8b23a', '#a0522d'][Math.floor(r() * 4)], r() * 3); }
    if (!winter && (variant % 3 === 0 || spring)) for (let i = 0; i < (spring ? 5 : 3); i++) {
      const [x, y] = iso(r() - 0.5, r() - 0.5);
      ell(g, x, y, 1.6, 1.6, ['#ffffff', '#fff176', '#f8bbd0', '#b39ddb'][Math.floor(r() * (spring ? 4 : 3))]);
    }
    g.restore();
  });
}
export function soilTile(planted: boolean): Sprite {
  return sprite('soil' + planted, TW, TH + 8, TW / 2, TH / 2 + 4, g => {
    const s = 0.9;
    const top = planted ? '#7a5235' : '#8f6640';
    // Rand / Seite
    poly(g, [[-TW / 2 * s, 0], [0, TH / 2 * s], [TW / 2 * s, 0], [TW / 2 * s, 3], [0, TH / 2 * s + 3], [-TW / 2 * s, 3]], '#5e3f27');
    const gr = g.createLinearGradient(0, -TH / 2, 0, TH / 2); gr.addColorStop(0, shade(top, 0.08)); gr.addColorStop(1, shade(top, -0.1));
    poly(g, diamond(g, s), gr);
    // Furchen
    g.strokeStyle = planted ? 'rgba(40,24,12,0.35)' : 'rgba(60,38,20,0.3)'; g.lineWidth = 2.2;
    for (let i = -2; i <= 2; i++) {
      const v = i * 0.17; const a = iso(-0.42, v), b = iso(0.42, v);
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
    }
    g.strokeStyle = 'rgba(255,230,190,0.12)'; g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) { const v = i * 0.17 - 0.04; const a = iso(-0.42, v), b = iso(0.42, v); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  });
}
export function pathTile(idx: number, color: string, mask = 15): Sprite {
  return sprite('path' + idx + ':' + mask + SEASON, TW + 2, TH + 2, TW / 2 + 1, TH / 2 + 1, g => {
    const r = rng(idx * 31 + 7);
    // Grasgrund, dann Wegbelag
    poly(g, diamond(g, 1.015), grassBase());
    g.save(); g.beginPath(); const d = diamond(g); g.moveTo(...d[0]); d.slice(1).forEach(p => g.lineTo(...p)); g.closePath(); g.clip();
    poly(g, diamond(g, 1.01), color);
    if (idx === 1) { for (let i = 0; i < 70; i++) { const [x, y] = iso(r() - 0.5, r() - 0.5); ell(g, x, y, 1 + r() * 1.6, 0.8 + r(), r() < 0.5 ? shade(color, -0.2) : shade(color, 0.25)); } }
    if (idx === 2) { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const [x, y] = iso((i - 1.5) / 4 + (r() - 0.5) * 0.03, (j - 1.5) / 4 + (r() - 0.5) * 0.03); ell(g, x, y, 13, 6.5, shade(color, (r() - 0.5) * 0.25)); ell(g, x - 2, y - 1.5, 8, 3.5, 'rgba(255,255,255,0.13)'); } }
    if (idx === 3) { for (let i = 0; i < 5; i++) { const a = iso((i - 2) / 5 - 0.1, -0.5), b = iso((i - 2) / 5 - 0.1, 0.5); g.strokeStyle = shade(color, -0.35); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } for (let i = 0; i < 18; i++) { const [x, y] = iso(r() - 0.5, r() - 0.5); g.fillStyle = 'rgba(60,30,10,0.25)'; g.fillRect(x, y, 1.2, 1.2); } }
    if (idx === 4) { for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const [x, y] = iso(i / 8, j / 8); poly(g, [[x - 7, y], [x, y - 3.5], [x + 7, y], [x, y + 3.5]], shade(color, ((i + j) % 2 ? -0.08 : 0.06) + (r() - 0.5) * 0.08), 'rgba(80,40,20,0.35)', 0.8); } }
    // Weiche Graskanten an offenen Seiten (1=N v-, 2=O u+, 4=S v+, 8=W u-)
    const edges: [number, (t: number, k: number) => [number, number]][] = [
      [1, (t, k) => [t - 0.5, -0.5 + k]], [2, (t, k) => [0.5 - k, t - 0.5]], [4, (t, k) => [t - 0.5, 0.5 - k]], [8, (t, k) => [-0.5 + k, t - 0.5]],
    ];
    for (const [bit, f] of edges) {
      if (mask & bit) continue;
      g.beginPath();
      const steps = 14;
      g.moveTo(...iso(...f(0, -0.02)));
      for (let i = 0; i <= steps; i++) { const t = i / steps; const k = 0.07 + Math.sin(t * Math.PI * 3 + bit) * 0.025 + r() * 0.02; g.lineTo(...iso(...f(t, k))); }
      g.lineTo(...iso(...f(1, -0.02)));
      g.closePath(); g.fillStyle = grassBase(); g.fill();
      g.strokeStyle = 'rgba(60,110,30,0.35)'; g.lineWidth = 1; g.stroke();
      for (let i = 0; i < 7; i++) { const [x, y] = iso(...f(r(), 0.08 + r() * 0.03)); g.strokeStyle = '#6aae3c'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 2); g.stroke(); }
    }
    g.restore();
  });
}

// ── Pflanzen ───────────────────────────────────────────────
function plantOne(g: G, c: CropDef, st: number, x: number, y: number, s: number, r: () => number) {
  const L = c.leaf, P = c.prod;
  const grow = [0.35, 0.6, 0.9, 1][st];
  const k = s * grow;
  switch (c.arch) {
    case 'grain': {
      const col = st === 3 ? P : st === 2 ? shade(L, 0.1) : L;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 0.7, len = 26 * k * (0.75 + r() * 0.4);
        const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
        g.strokeStyle = shade(col, -0.15 + r() * 0.2); g.lineWidth = 1.6 * s;
        g.beginPath(); g.moveTo(x + (r() - 0.5) * 3, y); g.quadraticCurveTo(x + (ex - x) * 0.3, y + (ey - y) * 0.6, ex, ey); g.stroke();
        if (st >= 2) ell(g, ex, ey - 3 * s, 1.8 * s, 4.8 * s, st === 3 ? shade(P, -0.08) : shade(L, 0.3), a + Math.PI / 2);
      }
      break;
    }
    case 'root': {
      if (st === 3) { ell(g, x, y - 1, 5.2 * s, 3.8 * s, shade(P, -0.05)); ell(g, x - 1.5 * s, y - 2.2 * s, 2.4 * s, 1.5 * s, shade(P, 0.35)); }
      const n = st === 0 ? 3 : 6;
      for (let i = 0; i < n; i++) leaf(g, x, y - 2, (st === 0 ? 8 : 18) * k + r() * 4, 3.2 * s, -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.0 + (r() - 0.5) * 0.3, shade(L, (r() - 0.5) * 0.2));
      break;
    }
    case 'leafy': {
      if (st <= 1) { for (let i = 0; i < (st ? 5 : 3); i++) leaf(g, x, y, 10 * k + 4, 4 * s, -Math.PI / 2 + (i - 1.5) * 0.7, L); break; }
      if (c.id === 'cabbage') {
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; ell(g, x + Math.cos(a) * 7 * k, y - 4 * k + Math.sin(a) * 3.5 * k, 7 * k, 5 * k, shade(L, -0.1 + r() * 0.15)); }
        if (st === 3) { ball(g, x, y - 7 * s, 8 * s, P, 0.35); g.strokeStyle = 'rgba(60,110,30,0.4)'; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y - 7 * s, 5 * s, 3.6, 5.6); g.stroke(); }
        else ball(g, x, y - 6 * s, 5.5 * s, shade(L, 0.2));
      } else {
        // Busch (Kartoffel, Soja, Tee)
        for (let i = 0; i < 6; i++) ball(g, x + (r() - 0.5) * 12 * k, y - 6 * k - r() * 8 * k, (5 + r() * 3) * k, shade(L, (r() - 0.5) * 0.2), 0.3);
        if (st === 3) {
          if (c.id === 'potato') { for (let i = 0; i < 3; i++) ball(g, x - 6 * s + i * 6 * s, y + 1, 3 * s, P, 0.3); for (let i = 0; i < 4; i++) ell(g, x + (r() - 0.5) * 12 * s, y - 12 * s - r() * 4, 1.6 * s, 1.6 * s, '#ffffff'); }
          else if (c.id === 'soy') { for (let i = 0; i < 6; i++) ell(g, x + (r() - 0.5) * 14 * s, y - 4 * s - r() * 10 * s, 1.6 * s, 3.6 * s, P, (r() - 0.5)); }
          else { for (let i = 0; i < 8; i++) ell(g, x + (r() - 0.5) * 14 * s, y - 8 * s - r() * 8 * s, 2.2 * s, 1.5 * s, shade(P, 0.25), r() * 3); }
        }
      }
      break;
    }
    case 'tall': {
      const h = 52 * k;
      g.strokeStyle = shade(L, -0.15); g.lineWidth = 2.4 * s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y - h); g.stroke();
      for (let i = 0; i < 4; i++) { const yy = y - h * (0.2 + i * 0.2); leaf(g, x, yy, 16 * k, 3 * s, i % 2 ? -0.5 : Math.PI + 0.5, shade(L, (r() - 0.5) * 0.15)); }
      if (st >= 2) { g.strokeStyle = shade(P, -0.2); g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + 1, y - h); g.lineTo(x + 1 + (i - 1.5) * 3, y - h - 6 * s); g.stroke(); } }
      if (st === 3) for (let i = 0; i < 2; i++) { const yy = y - h * (0.45 + i * 0.18), dx = i ? -4 : 4; ell(g, x + dx * s, yy, 3 * s, 7 * s, P, i ? 0.4 : -0.4); leaf(g, x, yy + 6 * s, 9 * s, 2.5 * s, i ? -Math.PI / 2 - 0.5 : -Math.PI / 2 + 0.5, '#9ccc65'); }
      break;
    }
    case 'sun': {
      const h = 56 * k;
      g.strokeStyle = shade(L, -0.1); g.lineWidth = 2.6 * s;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3, y - h * 0.5, x + 1, y - h); g.stroke();
      for (let i = 0; i < 3; i++) leaf(g, x, y - h * (0.25 + i * 0.22), 14 * k, 5 * s, i % 2 ? -0.4 : Math.PI + 0.4, L);
      if (st === 2) ball(g, x + 1, y - h, 5 * s, '#9ccc65');
      if (st === 3) {
        const hx = x + 1, hy = y - h;
        for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; ell(g, hx + Math.cos(a) * 8 * s, hy + Math.sin(a) * 7 * s, 4.5 * s, 2 * s, shade(P, (i % 2) * 0.1), a); }
        ball(g, hx, hy, 6 * s, '#6d4c2f', 0.2);
      }
      break;
    }
    case 'bush': {
      const low = c.id === 'strawberry';
      const R = (low ? 9 : 11) * k;
      for (let i = 0; i < 4; i++) ball(g, x + (i - 1.5) * R * 0.55, y - R * (low ? 0.5 : 0.8) - (i % 2) * R * 0.4, R * 0.75, shade(L, (r() - 0.5) * 0.2), 0.3);
      if (st === 2 && low) for (let i = 0; i < 3; i++) ell(g, x + (r() - 0.5) * 14 * s, y - 8 * s - r() * 4, 1.8 * s, 1.8 * s, '#fff');
      if (st === 3) {
        const n = c.id === 'cotton' ? 7 : 8;
        for (let i = 0; i < n; i++) {
          const fx = x + (r() - 0.5) * R * 2, fy = y - R * (low ? 0.4 : 0.7) - (r() - 0.3) * R * 1.0;
          if (c.id === 'cotton') { ball(g, fx, fy, 3.6 * s, '#ffffff', 0.1); }
          else if (c.id === 'eggplant' || c.id === 'chili' || c.id === 'pepper') ell(g, fx, fy + 2, (c.id === 'chili' ? 1.4 : 2.6) * s, (c.id === 'pepper' ? 3.6 : 5) * s, P, (r() - 0.5) * 0.6);
          else if (c.id === 'cocoa') ell(g, fx, fy, 2.6 * s, 4.2 * s, P, 0.3);
          else if (c.id === 'starfruit') { g.save(); g.translate(fx, fy); g.fillStyle = P; g.beginPath(); for (let j = 0; j < 10; j++) { const rr = j % 2 ? 1.6 * s : 3.8 * s, a = j / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore(); }
          else ball(g, fx, fy, (low ? 2.6 : c.id === 'tomato' ? 3.2 : 2.3) * s, P, 0.5);
        }
      }
      break;
    }
    case 'ground': {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + r(); ell(g, x + Math.cos(a) * 10 * k, y + Math.sin(a) * 5 * k - 3, 7 * k, 4.5 * k, shade(L, (r() - 0.5) * 0.25)); }
      if (st === 3) {
        const fx = x + 2, fy = y - 5 * s;
        if (c.id === 'pumpkin') { for (let i = -2; i <= 2; i++) ball(g, fx + i * 3.4 * s, fy, (10 - Math.abs(i) * 1.6) * s, shade(P, -Math.abs(i) * 0.06), 0.35); g.fillStyle = '#5d4037'; g.fillRect(fx - 1, fy - 12 * s, 2.4, 4 * s); }
        else { ell(g, fx, fy, 13 * s, 8.5 * s, P); g.strokeStyle = '#a5d6a7'; g.lineWidth = 1.6; for (let i = -2; i <= 2; i++) { g.beginPath(); g.ellipse(fx, fy, Math.abs(i) * 3 * s + 1, 8 * s, 0, -1.3, 1.3); g.stroke(); } ell(g, fx - 4 * s, fy - 3.5 * s, 5 * s, 2 * s, 'rgba(255,255,255,0.25)'); }
      } else if (st === 2) ball(g, x, y - 4 * s, 4 * s, shade(P, 0.3));
      break;
    }
    case 'flower': {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 0.9, len = 24 * k * (0.8 + r() * 0.3);
        const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
        g.strokeStyle = shade(L, -0.1); g.lineWidth = 1.4 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
        leaf(g, x + (ex - x) * 0.3, y + (ey - y) * 0.3, 7 * k, 2 * s, a + (i % 2 ? 0.8 : -0.8), L);
        if (st >= 2) {
          const col = st === 3 ? P : shade(L, 0.3);
          if (c.id === 'lavender') for (let j = 0; j < 5; j++) ell(g, ex, ey - j * 2.2 * s, 2 * s, 1.6 * s, shade(col, j * 0.05));
          else if (c.id === 'rose' && st === 3) { ball(g, ex, ey, 3.8 * s, P, 0.25); g.strokeStyle = shade(P, -0.35); g.lineWidth = 0.7; g.beginPath(); g.arc(ex, ey, 1.8 * s, 0, 5); g.stroke(); }
          else { for (let j = 0; j < 5; j++) { const b = j / 5 * Math.PI * 2; ell(g, ex + Math.cos(b) * 2.4 * s, ey + Math.sin(b) * 2 * s, 2.2 * s, 1.4 * s, col, b); } ell(g, ex, ey, 1.3 * s, 1.3 * s, '#ffb300'); }
        }
      }
      break;
    }
    case 'cane': {
      for (let i = 0; i < 3; i++) {
        const sx = x + (i - 1) * 4 * s, h = (st === 3 ? 58 : 50) * k * (0.85 + r() * 0.2);
        const gr = g.createLinearGradient(sx - 2, 0, sx + 2, 0); gr.addColorStop(0, shade(L, 0.2)); gr.addColorStop(1, shade(L, -0.2));
        g.strokeStyle = gr; g.lineWidth = 2.6 * s; g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + (i - 1) * 2, y - h); g.stroke();
        g.strokeStyle = 'rgba(40,70,20,0.5)'; g.lineWidth = 1; for (let j = 1; j < 5; j++) { const yy = y - h * j / 5; g.beginPath(); g.moveTo(sx - 1.4 * s, yy); g.lineTo(sx + 1.4 * s, yy); g.stroke(); }
        leaf(g, sx + (i - 1) * 2, y - h, 14 * k, 2.2 * s, i === 0 ? Math.PI + 0.5 : -0.5, st === 3 ? P : L);
      }
      break;
    }
    case 'pine': {
      const n = 9;
      for (let i = 0; i < n; i++) { const a = -Math.PI + (i / (n - 1)) * Math.PI; leaf(g, x, y - 2, 16 * k, 3.6 * s, a + (r() - 0.5) * 0.2, shade(L, 0.12 + (r() - 0.5) * 0.2)); }
      if (st === 3) {
        if (c.id === 'pineapple') {
          const fy = y - 14 * s;
          ell(g, x, fy, 6 * s, 8.5 * s, P);
          g.strokeStyle = 'rgba(120,70,0,0.45)'; g.lineWidth = 0.8;
          for (let j = -3; j <= 3; j++) { g.beginPath(); g.moveTo(x - 6 * s, fy + j * 3 * s - 3); g.lineTo(x + 6 * s, fy + j * 3 * s + 3); g.stroke(); g.beginPath(); g.moveTo(x + 6 * s, fy + j * 3 * s - 3); g.lineTo(x - 6 * s, fy + j * 3 * s + 3); g.stroke(); }
          for (let j = 0; j < 5; j++) leaf(g, x, fy - 8 * s, 8 * s, 1.8 * s, -Math.PI / 2 + (j - 2) * 0.4, '#558b2f');
        } else { ball(g, x - 5 * s, y - 12 * s, 5 * s, P, 0.4); ball(g, x + 5 * s, y - 9 * s, 4.5 * s, P, 0.4); }
      }
      break;
    }
    case 'vine': break;
  }
}

export function cropSprite(id: string, st: number): Sprite {
  const c = cropById.get(id)!;
  return sprite(`crop:${id}:${st}`, TW, 150, TW / 2, 112, g => {
    const r = rng(hash(id) + st);
    if (c.arch === 'vine') {
      for (const v of [-0.2, 0.2]) {
        const a = iso(-0.38, v), b = iso(0.38, v);
        const h = 46;
        g.strokeStyle = '#8d6e4a'; g.lineWidth = 3;
        for (const p of [a, b]) { g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] - h); g.stroke(); }
        g.strokeStyle = 'rgba(80,60,40,0.7)'; g.lineWidth = 0.8;
        for (const z of [h * 0.55, h * 0.95]) { g.beginPath(); g.moveTo(a[0], a[1] - z); g.lineTo(b[0], b[1] - z); g.stroke(); }
        const grow = [0.25, 0.55, 0.9, 1][st];
        for (let i = 0; i < 9; i++) {
          const t = i / 8; const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - h * (0.4 + r() * 0.55 * grow);
          if (r() > grow + 0.1) continue;
          ball(g, x, y, (5 + r() * 3) * grow, shade(c.leaf, (r() - 0.5) * 0.25), 0.3);
        }
        if (st === 3) for (let i = 0; i < 4; i++) {
          const t = 0.15 + i * 0.23; const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - h * 0.55;
          if (c.id === 'grape') { for (let row = 0; row < 4; row++) for (let j = 0; j <= 3 - row; j++) ball(g, x + (j - (3 - row) / 2) * 3.2, y + row * 3, 2, c.prod, 0.5); }
          else if (c.id === 'hop') { for (let j = 0; j < 3; j++) ell(g, x + (j - 1) * 4, y + 2 + (j % 2) * 3, 2.6, 4, c.prod); }
          else { for (let j = 0; j < 3; j++) ell(g, x + (j - 1) * 3, y + 4, 1.2, 6, j === 1 ? c.prod : '#9ccc65'); }
        }
      }
      return;
    }
    const big = c.arch === 'ground' || c.arch === 'pine' || c.arch === 'tall' || c.arch === 'sun' || c.arch === 'cane';
    const pos: [number, number][] = big ? [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] : [[-0.27, -0.27], [0, -0.27], [0.27, -0.27], [-0.27, 0], [0, 0], [0.27, 0], [-0.27, 0.27], [0, 0.27], [0.27, 0.27]];
    pos.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
    for (const [u, v] of pos) {
      const [x, y] = iso(u + (r() - 0.5) * 0.04, v + (r() - 0.5) * 0.04);
      shadow(g, 9, 4, 0.16, x, y + 1);
      plantOne(g, c, st, x, y, big ? 1.05 : 0.8, r);
    }
  }, 0.7);
}

// ── Bäume ──────────────────────────────────────────────────
function seasonCol(col: string, r: () => number) {
  if (SEASON !== 'autumn') return col;
  return ['#d9822b', '#c4542c', '#e3b23c', '#a7672d', col][Math.floor(r() * 5)];
}
function canopy(g: G, x: number, y: number, R: number, col: string, r: () => number, style: string) {
  col = seasonCol(col, r);
  const blobs: [number, number, number][] = style === 'tall'
    ? [[0, -R * 1.5, R * 0.75], [-R * 0.5, -R * 1.05, R * 0.7], [R * 0.5, -R * 1.0, R * 0.7], [0, -R * 0.6, R * 0.8], [-R * 0.4, -R * 1.85, R * 0.55], [R * 0.35, -R * 1.8, R * 0.55]]
    : [[-R * 0.6, -R * 0.8, R * 0.7], [R * 0.6, -R * 0.8, R * 0.7], [0, -R * 1.25, R * 0.8], [0, -R * 0.55, R * 0.8], [-R * 0.3, -R * 1.6, R * 0.55], [R * 0.4, -R * 1.5, R * 0.55]];
  for (const [bx, by, br] of blobs) ell(g, x + bx, y + by + 1.5, br + 1.6, br + 1.6, shade(col, -0.38));
  for (const [bx, by, br] of blobs) ball(g, x + bx, y + by, br, shade(col, (r() - 0.5) * 0.12), 0.4, -0.22);
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = r() * R; ell(g, x + Math.cos(a) * d, y - R * 1.1 + Math.sin(a) * d * 0.9, 2.4, 1.6, rgba('#ffffff', 0.08 + r() * 0.08), a); }
}
export function treeSprite(id: string, state: 0 | 1 | 2): Sprite {
  const t = treeById.get(id)!;
  return sprite(`tree:${id}:${state}`, 130, 190, 65, 160, g => {
    const r = rng(hash(id));
    const s = state === 0 ? 0.6 : 1;
    shadow(g, 34 * s, 15 * s, 0.25, 4, 2);
    g.save(); g.scale(s, s);
    if (t.style === 'palm') {
      g.strokeStyle = '#8d6e4a'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(12, -50, 4, -100); g.stroke();
      g.strokeStyle = 'rgba(60,40,20,0.4)'; g.lineWidth = 1; for (let i = 1; i < 10; i++) { const yy = -i * 10; g.beginPath(); g.moveTo(-3 + i * 0.6, yy); g.lineTo(5 + i * 0.6, yy - 1); g.stroke(); }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, len = 46, dx = Math.cos(a) * len, dy = Math.sin(a) * len * 0.45;
        g.strokeStyle = shade(t.canopy, -0.1); g.lineWidth = 2;
        g.beginPath(); g.moveTo(4, -100); g.quadraticCurveTo(4 + dx * 0.5, -112 + dy * 0.5, 4 + dx, -96 + dy + 14); g.stroke();
        for (let k = 1; k < 9; k++) { const tt = k / 9, px = 4 + dx * tt, py = -100 + (dy + 18) * tt * tt - 12 * tt * (1 - tt) * 2; leaf(g, px, py, 13 - k * 0.6, 3, Math.atan2(dy, dx) + Math.PI / 2 * (k % 2 ? 1 : -1) * 0.55 + 0.6, shade(t.canopy, 0.1 + (r() - 0.5) * 0.15)); }
      }
      if (state === 2) for (let i = 0; i < 4; i++) ball(g, -4 + i * 4, -94 + (i % 2) * 3, 5.5, t.fruitColor, 0.3);
    } else {
      const trunkH = t.style === 'tall' ? 50 : 42;
      const gr = g.createLinearGradient(-6, 0, 6, 0); gr.addColorStop(0, '#a1785a'); gr.addColorStop(1, '#5d4037');
      poly(g, [[-6, 0], [6, 0], [4, -trunkH], [-4, -trunkH]], gr);
      g.strokeStyle = '#6d4c33'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -trunkH * 0.6); g.lineTo(-12, -trunkH - 6); g.moveTo(1, -trunkH * 0.7); g.lineTo(13, -trunkH - 8); g.stroke();
      canopy(g, 0, -trunkH + 12, t.style === 'tall' ? 30 : 34, t.canopy, r, t.style);
      if (state === 2) {
        const R = t.style === 'tall' ? 30 : 34;
        for (let i = 0; i < 14; i++) {
          const a = r() * Math.PI * 2, d = 0.2 + r() * 0.75;
          const fx = Math.cos(a) * R * d, fy = -trunkH + 12 - R * 1.05 + Math.sin(a) * R * d * 0.85;
          if (t.id === 'cherrytree') { g.strokeStyle = '#33691e'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(fx, fy - 5); g.lineTo(fx - 2, fy); g.moveTo(fx, fy - 5); g.lineTo(fx + 2, fy); g.stroke(); ball(g, fx - 2, fy, 2.6, t.fruitColor, 0.5); ball(g, fx + 2, fy, 2.6, t.fruitColor, 0.5); }
          else if (t.id === 'peartree') ell(g, fx, fy, 3.2, 4.4, t.fruitColor);
          else ball(g, fx, fy, t.id === 'olivetree' || t.id === 'kiwitree' ? 2.6 : 3.8, t.fruitColor, 0.5);
        }
      }
    }
    g.restore();
  }, 1.1, true);
}

// ── Hindernisse ────────────────────────────────────────────
export function obstacleSprite(def: string, flip: boolean): Sprite {
  return sprite(`obs:${def}:${flip}`, 130, 170, 65, 140, g => {
    const r = rng(hash(def) + (flip ? 1 : 0));
    if (flip) g.scale(-1, 1);
    if (def === 'rock') {
      shadow(g, 34, 14, 0.28, 3, 3);
      const rocks: [number, number, number][] = [[-12, -4, 18], [10, -2, 14], [0, -14, 15]];
      for (const [x, y, R] of rocks) {
        const pts: [number, number][] = [];
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; pts.push([x + Math.cos(a) * R * (0.8 + r() * 0.3), y + Math.sin(a) * R * 0.65 * (0.8 + r() * 0.3)]); }
        const gr = g.createLinearGradient(x - R, y - R, x + R, y + R); gr.addColorStop(0, '#c8c8c0'); gr.addColorStop(1, '#6f706b');
        poly(g, pts, gr, 'rgba(50,50,50,0.35)', 1);
        ell(g, x - R * 0.3, y - R * 0.3, R * 0.35, R * 0.18, 'rgba(255,255,255,0.25)');
      }
      for (let i = 0; i < 4; i++) ell(g, -20 + r() * 40, 2 + r() * 6, 3, 1.6, '#5a8f3a');
    } else if (def === 'bush') {
      shadow(g, 30, 12, 0.25, 2, 2);
      for (let i = 0; i < 8; i++) ball(g, -18 + r() * 36, -6 - r() * 18, 8 + r() * 6, shade('#5f9e3a', (r() - 0.4) * 0.35), 0.45);
      for (let i = 0; i < 14; i++) leaf(g, -18 + r() * 36, -4 - r() * 22, 8, 2.6, -Math.PI / 2 + (r() - 0.5) * 2.4, shade('#7cb342', (r() - 0.5) * 0.3));
      for (let i = 0; i < 4; i++) ball(g, -12 + r() * 24, -8 - r() * 14, 2, '#c62828', 0.6);
      g.strokeStyle = '#5d4037'; g.lineWidth = 1.2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-18 + r() * 36, 0); g.lineTo(-20 + r() * 40, -26 - r() * 8); g.stroke(); }
    } else if (def === 'stump') {
      shadow(g, 26, 11, 0.26, 2, 2);
      const gr = g.createLinearGradient(-14, 0, 14, 0); gr.addColorStop(0, '#9c7a56'); gr.addColorStop(1, '#5d4037');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 15, 7, 0, 0, Math.PI); g.lineTo(-15, -14); g.ellipse(0, -14, 15, 7, 0, Math.PI, 0, true); g.closePath(); g.fill();
      ell(g, 0, -14, 15, 7, '#d7b48a');
      g.strokeStyle = '#a0784f'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.ellipse(0, -14, i * 4, i * 1.8, 0, 0, Math.PI * 2); g.stroke(); }
      leaf(g, 10, -4, 12, 3, -0.6, '#6aa84f'); leaf(g, -12, -2, 10, 3, Math.PI + 0.7, '#6aa84f');
    } else {
      // wilder Nadelbaum
      shadow(g, 30, 12, 0.28, 3, 3);
      g.fillStyle = '#5d4037'; g.fillRect(-4, -18, 8, 18);
      for (let i = 0; i < 4; i++) {
        const y = -18 - i * 24, w = 34 - i * 7;
        const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#3f7a3a'); gr.addColorStop(1, '#1f4d2a');
        poly(g, [[-w, y], [w, y], [0, y - 40]], gr);
        g.strokeStyle = 'rgba(255,255,255,0.1)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-w * 0.7, y - 2); g.lineTo(0, y - 36); g.stroke();
      }
    }
  }, 1.1, true);
}

// ── Gebäude ────────────────────────────────────────────────
interface HouseOpt {
  w: number; d: number; m?: number; H: number; R: number; wall: string; roof: string;
  door?: 'left' | 'right' | 'none'; windows?: number; chimney?: boolean; trim?: string; stone?: boolean; planks?: boolean; sign?: string;
}
function faceL(u0: number, u1: number, v1: number, a: number, z: number): [number, number] { return iso(u0 + (u1 - u0) * a, v1, z); }
function faceR(u1: number, v0: number, v1: number, a: number, z: number): [number, number] { return iso(u1, v1 + (v0 - v1) * a, z); }
function quadL(g: G, u0: number, u1: number, v1: number, a0: number, a1: number, z0: number, z1: number, fill: string | CanvasGradient, stroke?: string) {
  poly(g, [faceL(u0, u1, v1, a0, z0), faceL(u0, u1, v1, a1, z0), faceL(u0, u1, v1, a1, z1), faceL(u0, u1, v1, a0, z1)], fill, stroke, 1.2);
}
function quadR(g: G, u1: number, v0: number, v1: number, a0: number, a1: number, z0: number, z1: number, fill: string | CanvasGradient, stroke?: string) {
  poly(g, [faceR(u1, v0, v1, a0, z0), faceR(u1, v0, v1, a1, z0), faceR(u1, v0, v1, a1, z1), faceR(u1, v0, v1, a0, z1)], fill, stroke, 1.2);
}
function windowL(g: G, u0: number, u1: number, v1: number, a: number, z: number, ww = 0.12, wh = 16, lit = false) {
  const sh = '#4f7a3a';
  quadL(g, u0, u1, v1, a - ww / 2 - 0.02 - ww * 0.45, a - ww / 2 - 0.02, z - 1, z + wh + 1, sh, 'rgba(30,50,20,0.5)');
  quadL(g, u0, u1, v1, a + ww / 2 + 0.02, a + ww / 2 + 0.02 + ww * 0.45, z - 1, z + wh + 1, sh, 'rgba(30,50,20,0.5)');
  quadL(g, u0, u1, v1, a - ww / 2 - 0.03, a + ww / 2 + 0.03, z - 4, z - 1.5, '#d8c9a8');
  quadL(g, u0, u1, v1, a - ww / 2 - 0.02, a + ww / 2 + 0.02, z - 2, z + wh + 2, '#f6efe0');
  quadL(g, u0, u1, v1, a - ww / 2, a + ww / 2, z, z + wh, lit ? '#ffe9a8' : '#5e86a8');
  const [x0, y0] = faceL(u0, u1, v1, a, z), [x1, y1] = faceL(u0, u1, v1, a, z + wh);
  g.strokeStyle = '#f6efe0'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  quadL(g, u0, u1, v1, a - ww / 2, a, z + wh * 0.55, z + wh, 'rgba(255,255,255,0.22)');
}
function windowR(g: G, u1: number, v0: number, v1: number, a: number, z: number, ww = 0.12, wh = 16) {
  quadR(g, u1, v0, v1, a - ww / 2 - 0.02, a + ww / 2 + 0.02, z - 2, z + wh + 2, '#ddd5c4');
  quadR(g, u1, v0, v1, a - ww / 2, a + ww / 2, z, z + wh, '#4a6d8c');
  quadR(g, u1, v0, v1, a - ww / 2, a, z + wh * 0.55, z + wh, 'rgba(255,255,255,0.15)');
}
function drawHouse(g: G, o: HouseOpt) {
  const m = o.m ?? 0.12;
  const u0 = -o.w / 2 + m, u1 = o.w / 2 - m, v0 = -o.d / 2 + m, v1 = o.d / 2 - m, vm = (v0 + v1) / 2;
  const H = o.H, R = o.R, ov = 0.08;
  if (SEASON === 'winter') o = { ...o, roof: shade(o.roof, 0.72) };
  shadow(g, o.w * 46, o.d * 22, 0.3, 6, 6);
  // Fundament
  poly(g, [iso(u0 - 0.03, v1 + 0.03), iso(u1 + 0.03, v1 + 0.03), iso(u1 + 0.03, v0 - 0.03), iso(u1 + 0.03, v0 - 0.03, 5), iso(u1 + 0.03, v1 + 0.03, 5), iso(u0 - 0.03, v1 + 0.03, 5)], '#8a8378');
  // Rückdach
  const roofD = shade(o.roof, -0.3);
  poly(g, [iso(u0 - ov, vm, H + R), iso(u1 + ov, vm, H + R), iso(u1 + ov, v0 - ov, H - 2), iso(u0 - ov, v0 - ov, H - 2)], roofD);
  // rechte Wand + Giebel
  const wr = g.createLinearGradient(...iso(u1, v1), ...iso(u1, v0)); wr.addColorStop(0, shade(o.wall, -0.18)); wr.addColorStop(1, shade(o.wall, -0.3));
  poly(g, [iso(u1, v1), iso(u1, v0), iso(u1, v0, H), iso(u1, vm, H + R), iso(u1, v1, H)], wr);
  // linke Wand
  const wl = g.createLinearGradient(...iso(u0, v1), ...iso(u1, v1)); wl.addColorStop(0, shade(o.wall, 0.08)); wl.addColorStop(1, shade(o.wall, -0.05));
  poly(g, [iso(u0, v1), iso(u1, v1), iso(u1, v1, H), iso(u0, v1, H)], wl);
  // Struktur
  if (o.stone) {
    const r = rng(7);
    for (let z = 4; z < H - 4; z += 8) for (let a = 0.02 + ((z / 8) % 2) * 0.05; a < 0.95; a += 0.1) quadL(g, u0, u1, v1, a, a + 0.085, z, z + 6.5, shade(o.wall, (r() - 0.5) * 0.18), 'rgba(60,50,40,0.25)');
    for (let z = 4; z < H - 4; z += 8) for (let a = 0.02 + ((z / 8) % 2) * 0.05; a < 0.95; a += 0.12) quadR(g, u1, v0, v1, a, a + 0.1, z, z + 6.5, shade(o.wall, -0.2 + (r() - 0.5) * 0.15), 'rgba(40,30,20,0.25)');
  }
  if (o.planks) {
    g.strokeStyle = 'rgba(60,35,20,0.28)'; g.lineWidth = 1;
    for (let a = 0.06; a < 1; a += 0.06) { const p = faceL(u0, u1, v1, a, 0), q = faceL(u0, u1, v1, a, H); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
    for (let a = 0.06; a < 1; a += 0.07) { const p = faceR(u1, v0, v1, a, 0), q = faceR(u1, v0, v1, a, H); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
  }
  if (o.trim) {
    g.strokeStyle = o.trim; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(...iso(u0, v1, H)); g.lineTo(...iso(u1, v1, H)); g.lineTo(...iso(u1, v0, H)); g.stroke();
    g.beginPath(); g.moveTo(...iso(u1, v1, 0)); g.lineTo(...iso(u1, v1, H)); g.moveTo(...iso(u0, v1, 0)); g.lineTo(...iso(u0, v1, H)); g.stroke();
  }
  // Fenster & Tür
  const nw = o.windows ?? 2;
  const doorA = 0.5;
  if (o.door !== 'none') {
    quadL(g, u0, u1, v1, doorA - 0.11, doorA + 0.11, 0, Math.min(30, H * 0.62), '#f3ead8');
    const dg = g.createLinearGradient(...faceL(u0, u1, v1, doorA, 0), ...faceL(u0, u1, v1, doorA, 28)); dg.addColorStop(0, '#6d4123'); dg.addColorStop(1, '#8e5a33');
    quadL(g, u0, u1, v1, doorA - 0.09, doorA + 0.09, 0, Math.min(27, H * 0.58), dg);
    const [kx, ky] = faceL(u0, u1, v1, doorA + 0.05, 13); ell(g, kx, ky, 1.3, 1.3, '#ffd54f');
  }
  for (let i = 0; i < nw; i++) {
    const a = nw === 1 ? 0.2 : i === 0 ? 0.2 : 0.8;
    if (Math.abs(a - doorA) < 0.18) continue;
    windowL(g, u0, u1, v1, a, H * 0.4, 0.13, Math.min(18, H * 0.35));
  }
  windowR(g, u1, v0, v1, 0.5, H * 0.4, 0.18, Math.min(18, H * 0.35));
  // Giebelfenster
  if (R > 24) { const [cx, cy] = iso(u1, vm, H + R * 0.38); ell(g, cx, cy, 5, 6, '#f6efe0'); ell(g, cx, cy, 3.6, 4.6, '#4a6d8c'); }
  // Vorderdach
  const rf = g.createLinearGradient(...iso(0, v1 + ov, H), ...iso(0, vm, H + R)); rf.addColorStop(0, shade(o.roof, -0.08)); rf.addColorStop(1, shade(o.roof, 0.18));
  poly(g, [iso(u0 - ov, v1 + ov, H - 2), iso(u1 + ov, v1 + ov, H - 2), iso(u1 + ov, vm, H + R), iso(u0 - ov, vm, H + R)], rf);
  // Ziegelreihen
  g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 1;
  for (let t = 0.2; t < 1; t += 0.2) {
    const v = v1 + ov + (vm - v1 - ov) * t, z = H - 2 + (R + 2) * t;
    g.beginPath(); g.moveTo(...iso(u0 - ov, v, z)); g.lineTo(...iso(u1 + ov, v, z)); g.stroke();
  }
  // Dachkante
  g.strokeStyle = shade(o.roof, -0.4); g.lineWidth = 2;
  g.beginPath(); g.moveTo(...iso(u0 - ov, v1 + ov, H - 2)); g.lineTo(...iso(u1 + ov, v1 + ov, H - 2)); g.lineTo(...iso(u1 + ov, vm, H + R)); g.stroke();
  g.strokeStyle = shade(o.roof, 0.35); g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(...iso(u0 - ov, vm, H + R)); g.lineTo(...iso(u1 + ov, vm, H + R)); g.stroke();
  // Kamin (nach dem Dach, steht auf der Vorderseite)
  if (o.chimney) {
    const cu = u0 + (u1 - u0) * 0.75, cv = vm + (v1 - vm) * 0.35;
    const tt = (v1 + ov - cv) / (v1 + ov - vm);
    const zBase = H - 2 + (R + 2) * tt - 4, zTop = zBase + 34;
    poly(g, [iso(cu - 0.08, cv + 0.08, zBase), iso(cu + 0.08, cv + 0.08, zBase), iso(cu + 0.08, cv + 0.08, zTop), iso(cu - 0.08, cv + 0.08, zTop)], '#a8644b');
    poly(g, [iso(cu + 0.08, cv + 0.08, zBase), iso(cu + 0.08, cv - 0.08, zBase), iso(cu + 0.08, cv - 0.08, zTop), iso(cu + 0.08, cv + 0.08, zTop)], '#7a4332');
    poly(g, [iso(cu - 0.1, cv + 0.1, zTop), iso(cu + 0.1, cv + 0.1, zTop), iso(cu + 0.1, cv - 0.1, zTop), iso(cu - 0.1, cv - 0.1, zTop)], '#5d3a2c');
    poly(g, [iso(cu - 0.06, cv + 0.06, zTop), iso(cu + 0.06, cv + 0.06, zTop), iso(cu + 0.06, cv - 0.06, zTop), iso(cu - 0.06, cv - 0.06, zTop)], '#2b1d17');
  }
  return { u0, u1, v0, v1, vm, H, R };
}
function signBoard(g: G, x: number, y: number, emoji: string, size = 16) {
  g.strokeStyle = '#5d4037'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 7, y - size - 4); g.lineTo(x - 7, y - size - 10); g.moveTo(x + 7, y - size - 4); g.lineTo(x + 7, y - size - 10); g.stroke();
  const gr = g.createLinearGradient(0, y - size - 4, 0, y + 4); gr.addColorStop(0, '#f3e1bf'); gr.addColorStop(1, '#d6b98a');
  g.fillStyle = gr; g.strokeStyle = '#7a5a3a'; g.lineWidth = 1.6;
  roundRect(g, x - size * 0.75, y - size - 4, size * 1.5, size + 6, 4); g.fill(); g.stroke();
  g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(emoji, x, y - size / 2);
}
function roundRect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function awning(g: G, u0: number, u1: number, v: number, z: number, depth: number, c1: string, c2: string, n = 6) {
  for (let i = 0; i < n; i++) {
    const a0 = i / n, a1 = (i + 1) / n;
    poly(g, [iso(u0 + (u1 - u0) * a0, v, z), iso(u0 + (u1 - u0) * a1, v, z), iso(u0 + (u1 - u0) * a1, v + depth, z - 10), iso(u0 + (u1 - u0) * a0, v + depth, z - 10)], i % 2 ? c2 : c1);
    const [x, y] = iso(u0 + (u1 - u0) * (a0 + a1) / 2, v + depth, z - 10);
    ell(g, x, y + 1, (u1 - u0) / n * 32, 3, i % 2 ? c2 : c1);
  }
}

export function buildingSprite(id: string): Sprite {
  const b = buildingById.get(id)!;
  return sprite('bld:' + id, 290, 300, 145, 210, g => drawBuilding(g, b), 1.2, true);
}
function drawBuilding(g: G, b: BuildingDef) {
  const W = b.wall, Rf = b.roof;
  switch (b.style) {
    case 'mill': {
      shadow(g, 70, 32, 0.3, 6, 6);
      // Sockelhaus
      const hb = drawHouse(g, { w: 2, d: 2, m: 0.3, H: 26, R: 12, wall: '#d9c7a7', roof: '#7a5a3a', windows: 0, door: 'left', stone: true });
      // Turm
      const top = -60, bot = -10, hh = 120;
      const gr = g.createLinearGradient(-30, 0, 30, 0); gr.addColorStop(0, shade(W, 0.12)); gr.addColorStop(0.6, W); gr.addColorStop(1, shade(W, -0.3));
      poly(g, [[-30, bot - 18], [30, bot - 18], [20, bot - hh], [-20, bot - hh]], gr);
      g.strokeStyle = 'rgba(90,60,40,0.18)'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { const y = bot - 18 - i * 17; g.beginPath(); g.moveTo(-30 + i * 1.7, y); g.lineTo(30 - i * 1.7, y); g.stroke(); }
      ell(g, -6, bot - 70, 5, 7, '#4a6d8c'); ell(g, 8, bot - 45, 4, 6, '#4a6d8c');
      const rg = g.createLinearGradient(-26, 0, 26, 0); rg.addColorStop(0, shade(Rf, 0.2)); rg.addColorStop(1, shade(Rf, -0.3));
      poly(g, [[-26, bot - hh + 4], [26, bot - hh + 4], [0, bot - hh - 38]], rg);
      ell(g, 0, bot - hh + 4, 26, 7, shade(Rf, -0.1));
      void top; void hb;
      signBoard(g, -40, -6, b.sign, 14);
      break;
    }
    case 'watermill': {
      const h = drawHouse(g, { w: 2, d: 2, H: 46, R: 30, wall: W, roof: Rf, stone: true, windows: 2 });
      // Mühlrad-Gehäuse (Rad wird animiert)
      const [x, y] = iso(h.u1 + 0.05, (h.v0 + h.v1) / 2, 20);
      ell(g, x + 10, y + 26, 30, 9, 'rgba(70,130,180,0.55)');
      signBoard(g, ...iso(h.u0 + 0.25, h.v1 + 0.15, 0), b.sign, 14);
      break;
    }
    case 'stall': {
      const m = 0.18, u0 = -1 + m, u1 = 1 - m, v0 = -1 + m, v1 = 1 - m;
      shadow(g, 80, 36, 0.28, 6, 6);
      // Rückwand
      poly(g, [iso(u0, v0), iso(u1, v0), iso(u1, v0, 56), iso(u0, v0, 56)], shade('#a1785a', -0.1));
      poly(g, [iso(u0, v0), iso(u0, v1), iso(u0, v1, 56), iso(u0, v0, 56)], shade('#a1785a', 0.05));
      // Regale mit Waren
      for (let i = 0; i < 4; i++) { const [x, y] = iso(u0 + 0.2 + i * 0.35, v0 + 0.05, 34); g.font = '13px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.fillText(b.sign, x, y); }
      // Pfosten
      for (const [u, v] of [[u1, v1], [u0, v1], [u1, v0]] as [number, number][]) { const [x, y] = iso(u, v); g.fillStyle = '#6d4c33'; g.fillRect(x - 2, y - 62, 4, 62); }
      // Theke
      const tH = 24;
      poly(g, [iso(u0, v1 - 0.3), iso(u1, v1 - 0.3), iso(u1, v1 - 0.3, tH), iso(u0, v1 - 0.3, tH)], W);
      poly(g, [iso(u1, v1 - 0.3), iso(u1, v0 + 0.2), iso(u1, v0 + 0.2, tH), iso(u1, v1 - 0.3, tH)], shade(W, -0.2));
      poly(g, [iso(u0, v1 - 0.3, tH), iso(u1, v1 - 0.3, tH), iso(u1, v0 + 0.2, tH), iso(u0, v0 + 0.2, tH)], shade('#c69c6d', 0.1));
      for (let i = 0; i < 5; i++) { const [x, y] = iso(u0 + 0.15 + i * 0.3, v1 - 0.45, tH); ball(g, x, y - 4, 4.5, ['#e53935', '#fb8c00', '#fdd835', '#7cb342', '#8e24aa'][i], 0.4); }
      // Markise
      poly(g, [iso(u0 - 0.05, v0, 64), iso(u1 + 0.05, v0, 64), iso(u1 + 0.05, v1 + 0.1, 52), iso(u0 - 0.05, v1 + 0.1, 52)], Rf);
      awning(g, u0 - 0.05, u1 + 0.05, v1 + 0.1, 52, 0.12, Rf, '#ffffff', 7);
      break;
    }
    case 'barn': {
      const h = drawHouse(g, { w: 2, d: 2, m: 0.06, H: 52, R: 40, wall: W, roof: Rf, trim: '#f4efe6', planks: true, windows: 0, door: 'none' });
      // Großes Tor mit X
      const { u0, u1, v1 } = h;
      quadL(g, u0, u1, v1, 0.28, 0.72, 0, 40, '#f4efe6');
      quadL(g, u0, u1, v1, 0.31, 0.69, 2, 37, shade(W, -0.25));
      g.strokeStyle = '#f4efe6'; g.lineWidth = 2.4;
      const p = (a: number, z: number) => faceL(u0, u1, v1, a, z);
      g.beginPath(); g.moveTo(...p(0.31, 2)); g.lineTo(...p(0.69, 37)); g.moveTo(...p(0.69, 2)); g.lineTo(...p(0.31, 37)); g.moveTo(...p(0.5, 2)); g.lineTo(...p(0.5, 37)); g.stroke();
      signBoard(g, ...iso(h.u1 - 0.2, v1 + 0.2, 0), b.sign, 14);
      break;
    }
    case 'cellar': {
      const h = drawHouse(g, { w: 2, d: 2, H: 40, R: 26, wall: W, roof: Rf, stone: true, windows: 1 });
      for (let i = 0; i < 2; i++) { const [x, y] = iso(h.u1 + 0.15, h.v1 - 0.25 - i * 0.4, 0); barrel(g, x, y); }
      signBoard(g, ...iso(h.u0 + 0.15, h.v1 + 0.18, 0), b.sign, 14);
      // Weinranken
      for (let i = 0; i < 10; i++) { const [x, y] = faceL(h.u0, h.u1, h.v1, 0.05 + i * 0.03, 10 + Math.sin(i) * 8 + i * 2); ball(g, x, y, 3.6, '#558b2f', 0.3); }
      break;
    }
    case 'pagoda': {
      const h = drawHouse(g, { w: 2, d: 2, m: 0.25, H: 34, R: 18, wall: W, roof: Rf, windows: 2 });
      // zweites, kleineres Dach
      const [x, y] = iso(0, 0, h.H + h.R + 8);
      const rg = g.createLinearGradient(x - 40, 0, x + 40, 0); rg.addColorStop(0, shade(Rf, 0.15)); rg.addColorStop(1, shade(Rf, -0.25));
      g.fillStyle = rg; g.beginPath(); g.moveTo(x - 46, y + 10); g.quadraticCurveTo(x - 20, y + 2, x, y - 26); g.quadraticCurveTo(x + 20, y + 2, x + 46, y + 10); g.quadraticCurveTo(x, y + 2, x - 46, y + 10); g.fill();
      ell(g, x, y - 28, 3, 3, '#ffd54f');
      // Laternen
      for (const a of [0.12, 0.88]) { const [lx, ly] = faceL(h.u0, h.u1, h.v1, a, h.H - 4); g.strokeStyle = '#333'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx, ly + 6); g.stroke(); ell(g, lx, ly + 11, 4, 5.5, '#e53935'); }
      signBoard(g, ...iso(h.u1 - 0.1, h.v1 + 0.2, 0), b.sign, 14);
      break;
    }
    case 'smokehouse': {
      const h = drawHouse(g, { w: 2, d: 2, H: 40, R: 24, wall: W, roof: Rf, planks: true, chimney: true, windows: 1 });
      // Fischnetz & Fass
      const [x, y] = iso(h.u1 + 0.18, h.v1 - 0.3, 0); barrel(g, x, y);
      signBoard(g, ...iso(h.u0 + 0.15, h.v1 + 0.18, 0), b.sign, 14);
      break;
    }
    case 'greenhouse': {
      const m = 0.14, u0 = -1 + m, u1 = 1 - m, v0 = -1 + m, v1 = 1 - m, H = 40, R = 26, vm = 0;
      shadow(g, 80, 36, 0.25, 6, 6);
      poly(g, [iso(u0, v1), iso(u1, v1), iso(u1, v0), iso(u0, v0)], '#7b5e45');
      for (let i = 0; i < 9; i++) { const [x, y] = iso(u0 + 0.15 + (i % 3) * 0.55, v0 + 0.25 + Math.floor(i / 3) * 0.5); ball(g, x, y - 8, 7, i % 2 ? '#7e57c2' : '#e91e63', 0.4); ball(g, x - 5, y - 4, 5, '#66bb6a', 0.3); }
      const glass = 'rgba(200,235,255,0.35)';
      poly(g, [iso(u1, v1), iso(u1, v0), iso(u1, v0, H), iso(u1, vm, H + R), iso(u1, v1, H)], glass, 'rgba(255,255,255,0.8)', 1.5);
      poly(g, [iso(u0, v1), iso(u1, v1), iso(u1, v1, H), iso(u0, v1, H)], glass, 'rgba(255,255,255,0.8)', 1.5);
      poly(g, [iso(u0, v1, H), iso(u1, v1, H), iso(u1, vm, H + R), iso(u0, vm, H + R)], 'rgba(220,245,255,0.45)', 'rgba(255,255,255,0.9)', 1.5);
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.2;
      for (let a = 0.25; a < 1; a += 0.25) { g.beginPath(); g.moveTo(...faceL(u0, u1, v1, a, 0)); g.lineTo(...faceL(u0, u1, v1, a, H)); g.lineTo(...iso(u0 + (u1 - u0) * a, vm, H + R)); g.stroke(); }
      g.strokeStyle = shade(Rf, 0); g.lineWidth = 3; g.beginPath(); g.moveTo(...iso(u0, vm, H + R)); g.lineTo(...iso(u1, vm, H + R)); g.stroke();
      signBoard(g, ...iso(u0 + 0.1, v1 + 0.2, 0), b.sign, 14);
      break;
    }
    case 'tower': {
      const h = drawHouse(g, { w: 2, d: 2, m: 0.1, H: 44, R: 28, wall: W, roof: '#8d6e63', windows: 2, trim: '#c9a227' });
      const [x, y] = iso(h.u1 - 0.05, h.v0 + 0.05, 0);
      const gr = g.createLinearGradient(x - 18, 0, x + 18, 0); gr.addColorStop(0, shade(W, 0.1)); gr.addColorStop(1, shade(W, -0.3));
      g.fillStyle = gr; g.fillRect(x - 18, y - 120, 36, 120); ell(g, x, y, 18, 6, shade(W, -0.2));
      ell(g, x, y - 80, 4, 7, '#4a6d8c'); ell(g, x, y - 50, 4, 7, '#4a6d8c');
      const rg = g.createLinearGradient(x - 22, 0, x + 22, 0); rg.addColorStop(0, '#ffe082'); rg.addColorStop(1, '#b8860b');
      poly(g, [[x - 22, y - 118], [x + 22, y - 118], [x, y - 170]], rg); ell(g, x, y - 118, 22, 6, '#c9a227');
      g.strokeStyle = '#555'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - 170); g.lineTo(x, y - 188); g.stroke();
      poly(g, [[x, y - 188], [x + 14, y - 183], [x, y - 178]], '#e53935');
      signBoard(g, ...iso(h.u0 + 0.15, h.v1 + 0.18, 0), b.sign, 14);
      break;
    }
    default: {
      const chimney = b.style === 'bakery' || b.style === 'house';
      const h = drawHouse(g, { w: 2, d: 2, H: b.style === 'dairy' ? 42 : 44, R: 28, wall: W, roof: Rf, chimney, windows: 2, trim: b.style === 'dairy' ? '#3f6fa3' : undefined, planks: b.style === 'dairy' });
      if (b.style === 'bakery') awning(g, h.u0 + 0.05, h.u0 + 0.45, h.v1, 30, 0.14, Rf, '#fff7e6', 4);
      if (b.style === 'dairy') { for (let i = 0; i < 2; i++) { const [x, y] = iso(h.u1 + 0.18, h.v1 - 0.2 - i * 0.3, 0); milkCan(g, x, y); } }
      signBoard(g, ...iso(h.u0 + 0.15, h.v1 + 0.18, 0), b.sign, 14);
      // Blumenkästen
      for (const a of [0.2, 0.8]) { const p0 = faceL(h.u0, h.u1, h.v1, a - 0.08, h.H * 0.36), p1 = faceL(h.u0, h.u1, h.v1, a + 0.08, h.H * 0.36); g.strokeStyle = '#7a5a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(...p0); g.lineTo(...p1); g.stroke(); for (let i = 0; i < 4; i++) ell(g, p0[0] + (p1[0] - p0[0]) * i / 3, p0[1] + (p1[1] - p0[1]) * i / 3 - 3, 2, 2, ['#e53935', '#fdd835', '#f48fb1', '#fff'][i]); }
    }
  }
}
function barrel(g: G, x: number, y: number) {
  const gr = g.createLinearGradient(x - 9, 0, x + 9, 0); gr.addColorStop(0, '#a87b4f'); gr.addColorStop(1, '#5d4037');
  g.fillStyle = gr; g.beginPath(); g.moveTo(x - 8, y); g.quadraticCurveTo(x - 11, y - 11, x - 8, y - 22); g.lineTo(x + 8, y - 22); g.quadraticCurveTo(x + 11, y - 11, x + 8, y); g.closePath(); g.fill();
  ell(g, x, y - 22, 8, 3.5, '#c69c6d');
  g.strokeStyle = '#3e2c20'; g.lineWidth = 1.4; for (const yy of [-4, -18]) { g.beginPath(); g.ellipse(x, y + yy, 9, 3, 0, 0, Math.PI); g.stroke(); }
}
function milkCan(g: G, x: number, y: number) {
  const gr = g.createLinearGradient(x - 6, 0, x + 6, 0); gr.addColorStop(0, '#f5f5f5'); gr.addColorStop(1, '#9e9e9e');
  g.fillStyle = gr; g.fillRect(x - 6, y - 16, 12, 16); g.fillRect(x - 3, y - 22, 6, 6); ell(g, x, y - 22, 3.5, 1.5, '#bdbdbd');
}

export function houseSprite(): Sprite {
  return sprite('farmhouse', 400, 360, 200, 250, g => {
    const h = drawHouse(g, { w: 3, d: 3, m: 0.2, H: 62, R: 52, wall: '#f2e6cf', roof: '#b94a33', chimney: true, windows: 2, trim: '#8d5a3b', planks: false });
    // Fachwerk
    g.strokeStyle = '#7a4a2e'; g.lineWidth = 3;
    const { u0, u1, v1, v0, H } = h;
    for (const a of [0.08, 0.36, 0.64, 0.92]) { g.beginPath(); g.moveTo(...faceL(u0, u1, v1, a, 0)); g.lineTo(...faceL(u0, u1, v1, a, H)); g.stroke(); }
    g.beginPath(); g.moveTo(...faceL(u0, u1, v1, 0, H * 0.5)); g.lineTo(...faceL(u0, u1, v1, 1, H * 0.5)); g.stroke();
    g.beginPath(); g.moveTo(...faceL(u0, u1, v1, 0.08, H * 0.5)); g.lineTo(...faceL(u0, u1, v1, 0.36, H)); g.moveTo(...faceL(u0, u1, v1, 0.92, H * 0.5)); g.lineTo(...faceL(u0, u1, v1, 0.64, H)); g.stroke();
    for (const a of [0.15, 0.5, 0.85]) { g.beginPath(); g.moveTo(...faceR(u1, v0, v1, a, 0)); g.lineTo(...faceR(u1, v0, v1, a, H)); g.stroke(); }
    windowL(g, u0, u1, v1, 0.22, H * 0.62, 0.09, 14); windowL(g, u0, u1, v1, 0.78, H * 0.62, 0.09, 14);
    // Veranda
    const pz = 26;
    poly(g, [iso(u0 + 0.6, v1 + 0.02, pz), iso(u1 - 0.6, v1 + 0.02, pz), iso(u1 - 0.6, v1 + 0.4, pz - 8), iso(u0 + 0.6, v1 + 0.4, pz - 8)], '#8d5a3b');
    for (const u of [u0 + 0.65, u1 - 0.65]) { const [x, y] = iso(u, v1 + 0.37); g.fillStyle = '#f4efe6'; g.fillRect(x - 1.5, y - pz + 8, 3, pz - 8); }
    // Blumen am Haus
    for (let i = 0; i < 8; i++) { const [x, y] = iso(u0 + 0.1 + i * 0.12, v1 + 0.1); ball(g, x, y - 4, 4, '#4f9a3a', 0.3); ell(g, x, y - 7, 1.8, 1.8, ['#e53935', '#fdd835', '#f48fb1', '#ffffff'][i % 4]); }
    // Briefkasten
    const [mx, my] = iso(u1 + 0.22, v1 + 0.15); g.fillStyle = '#6d4c33'; g.fillRect(mx - 1, my - 18, 2, 18); g.fillStyle = '#d84315'; roundRect(g, mx - 6, my - 26, 12, 9, 3); g.fill();
  }, 1.3, true);
}

// ── Tiergehege ─────────────────────────────────────────────
export function penSprite(id: string, layer: 'back' | 'front'): Sprite {
  const a = animalById.get(id)!;
  return sprite(`pen:${id}:${layer}`, 400, 300, 200, 160, g => {
    const e = 1.45, m = 1.38;
    const fence = (u0: number, v0: number, u1: number, v1: number) => {
      const n = Math.round(Math.hypot(u1 - u0, v1 - v0) / 0.35);
      const col = '#a87b4f';
      for (let i = 0; i <= n; i++) {
        const t = i / n, [x, y] = iso(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t);
        const gr = g.createLinearGradient(x - 2, 0, x + 2, 0); gr.addColorStop(0, shade(col, 0.15)); gr.addColorStop(1, shade(col, -0.25));
        g.fillStyle = gr; g.fillRect(x - 2, y - 18, 4, 18);
      }
      for (const z of [7, 14]) { g.strokeStyle = shade(col, -0.1); g.lineWidth = 2.6; g.beginPath(); g.moveTo(...iso(u0, v0, z)); g.lineTo(...iso(u1, v1, z)); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(...iso(u0, v0, z + 1)); g.lineTo(...iso(u1, v1, z + 1)); g.stroke(); }
    };
    if (layer === 'back') {
      const r = rng(hash(id));
      // Untergrund
      const gc = { dirt: '#a07a52', grass: '#8fd16a', water: '#8fd16a', flowers: '#8fd16a', straw: '#e3c77a' }[a.ground];
      poly(g, [iso(-e, -e), iso(e, -e), iso(e, e), iso(-e, e)], rgba(gc, 0.85));
      if (a.ground === 'straw') for (let i = 0; i < 120; i++) { const [x, y] = iso((r() - 0.5) * 2.8, (r() - 0.5) * 2.8); g.strokeStyle = r() < 0.5 ? '#c9a84f' : '#f3dc8f'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + (r() - 0.5) * 3); g.stroke(); }
      if (a.ground === 'dirt') for (let i = 0; i < 12; i++) { const [x, y] = iso((r() - 0.5) * 2.6, (r() - 0.5) * 2.6); ell(g, x, y, 6 + r() * 8, 3 + r() * 3, 'rgba(90,60,30,0.25)'); }
      if (a.ground === 'water') {
        const [x, y] = iso(0.25, 0.25);
        ell(g, x, y, 92, 44, '#d9c48f');
        const wg = g.createRadialGradient(x - 20, y - 10, 5, x, y, 86); wg.addColorStop(0, '#7fd3f0'); wg.addColorStop(1, '#2f86b8');
        ell(g, x, y, 84, 39, wg);
        for (let i = 0; i < 6; i++) { const [px, py] = iso(-0.9 + r() * 2, -0.9 + r() * 2); leaf(g, px - 70 + r() * 20, py + 20, 8, 3, -Math.PI / 2 + (r() - 0.5), '#558b2f'); }
      }
      if (a.ground === 'flowers') for (let i = 0; i < 40; i++) { const [x, y] = iso((r() - 0.5) * 2.7, (r() - 0.5) * 2.7); ball(g, x, y - 2, 2.6, '#5a9a3c', 0.3); ell(g, x, y - 4, 1.7, 1.7, ['#ffeb3b', '#e91e63', '#ffffff', '#9575cd'][i % 4]); }
      if (a.ground === 'grass') for (let i = 0; i < 30; i++) { const [x, y] = iso((r() - 0.5) * 2.7, (r() - 0.5) * 2.7); g.strokeStyle = '#5f9c3a'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1, y - 4); g.moveTo(x, y); g.lineTo(x + 2, y - 3); g.stroke(); }
      // Zäune hinten
      fence(-m, -m, m, -m); fence(-m, -m, -m, m);
      // Stall / Bienenkästen
      if (id === 'bee') { for (let i = 0; i < 3; i++) { const [x, y] = iso(-0.8 + i * 0.6, -0.8); hive(g, x, y); } }
      else if (id === 'fish') { const [x, y] = iso(-0.95, -0.95); g.fillStyle = '#7a5a3a'; for (let i = 0; i < 4; i++) g.fillRect(x - 20 + i * 12, y - 8, 9, 4); }
      else {
        g.save(); const [sx, sy] = iso(-0.75, -0.75); g.translate(sx, sy);
        drawHouse(g, { w: 1.4, d: 1.4, m: 0.05, H: 30, R: 20, wall: a.shed, roof: a.roof, windows: 0, door: 'left', planks: true, trim: id === 'cow' || id === 'pig' ? '#f4efe6' : undefined });
        g.restore();
      }
      // Futtertrog
      if (id !== 'fish' && id !== 'bee' && id !== 'duck') {
        const [tx, ty] = iso(0.7, -0.9);
        poly(g, [[tx - 16, ty - 2], [tx + 16, ty + 6], [tx + 16, ty], [tx - 16, ty - 8]], '#8d6e4a');
        poly(g, [[tx - 16, ty - 8], [tx + 16, ty], [tx + 12, ty - 4], [tx - 12, ty - 11]], '#5d4037');
      }
    } else {
      fence(-m, m, m, m); fence(m, -m, m, m);
      signBoard(g, ...iso(m + 0.05, m + 0.05, 0), a.animalIcon, 13);
    }
  }, 1.0, true);
}
function hive(g: G, x: number, y: number) {
  shadow(g, 14, 6, 0.25, 2, 2);
  for (let i = 0; i < 3; i++) { const gr = g.createLinearGradient(x - 10, 0, x + 10, 0); gr.addColorStop(0, '#ffe082'); gr.addColorStop(1, '#c79a2e'); g.fillStyle = gr; g.fillRect(x - 10, y - 9 - i * 9, 20, 8.5); }
  poly(g, [[x - 12, y - 27], [x + 12, y - 27], [x, y - 34]], '#8d6e4a');
  g.fillStyle = '#3e2723'; g.fillRect(x - 3, y - 4, 6, 2);
}

// ── Tiere ──────────────────────────────────────────────────
export function animalSprite(id: string, frame: number): Sprite {
  return sprite(`ani:${id}:${frame}`, 60, 60, 30, 46, g => {
    shadow(g, 12, 4.5, 0.25, 0, 0);
    const leg = frame ? 1.5 : -1.5;
    const legs = (col: string, xs: number[], h: number) => { g.strokeStyle = col; g.lineWidth = 2.4; xs.forEach((x, i) => { g.beginPath(); g.moveTo(x, -h); g.lineTo(x + (i % 2 ? leg : -leg), 0); g.stroke(); }); };
    switch (id) {
      case 'chicken': case 'quail': {
        const body = id === 'chicken' ? '#fafafa' : '#a1887f';
        g.strokeStyle = '#f9a825'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-2, -5); g.lineTo(-2 - leg, 0); g.moveTo(2, -5); g.lineTo(2 + leg, 0); g.stroke();
        ball(g, 0, -10, id === 'chicken' ? 7.5 : 6, body, 0.2);
        poly(g, [[-6, -12], [-12, -18], [-9, -9]], shade(body, -0.1));
        ball(g, 6, -17, 4.5, body, 0.2);
        if (id === 'chicken') { ell(g, 6, -22, 2.2, 1.8, '#e53935'); ell(g, 9, -15, 1.2, 1.8, '#e53935'); }
        else for (let i = 0; i < 5; i++) ell(g, -4 + i * 2, -10 + (i % 2) * 3, 0.9, 0.9, '#4e342e');
        poly(g, [[9.5, -18], [13, -17], [9.5, -15.5]], '#f9a825'); ell(g, 7.5, -18, 0.9, 0.9, '#222');
        break;
      }
      case 'duck': {
        ball(g, 0, -7, 7.5, '#fafafa', 0.15); ball(g, 6, -14, 4.2, '#2e7d32', 0.3);
        poly(g, [[9, -14], [14, -13], [9, -12]], '#ff9800'); ell(g, 7, -15, 0.9, 0.9, '#111'); ell(g, 4, -10, 3, 1, '#fafafa');
        break;
      }
      case 'peacock': {
        for (let i = 0; i < 9; i++) { const ang = Math.PI + 0.2 + i * 0.32; leaf(g, -3, -12, 20, 5, ang * 1 - Math.PI / 2 - 1.3, i % 2 ? '#00897b' : '#26a69a'); const ex = -3 + Math.cos(ang * 1 - Math.PI / 2 - 1.3) * 17, ey = -12 + Math.sin(ang * 1 - Math.PI / 2 - 1.3) * 17; ell(g, ex, ey, 2.2, 2.2, '#1565c0'); ell(g, ex, ey, 1, 1, '#ffd54f'); }
        g.strokeStyle = '#8d6e63'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-1, -5); g.lineTo(-1 - leg, 0); g.moveTo(2, -5); g.lineTo(2 + leg, 0); g.stroke();
        ball(g, 1, -10, 5.5, '#1e88e5', 0.3); g.strokeStyle = '#1565c0'; g.lineWidth = 3; g.beginPath(); g.moveTo(3, -13); g.lineTo(5, -21); g.stroke(); ball(g, 5.5, -22, 2.6, '#1e88e5', 0.3); poly(g, [[7.5, -22], [10, -21.5], [7.5, -20.5]], '#f9a825');
        break;
      }
      case 'cow': {
        legs('#5d4037', [-7, -3, 5, 9], 9);
        ell(g, 1, -14, 12, 7, '#fafafa'); ell(g, -4, -15, 4, 3, '#3e2723'); ell(g, 6, -12, 3, 2.5, '#3e2723');
        ell(g, 13, -16, 5, 4.5, '#fafafa'); ell(g, 16, -14, 3, 2.4, '#f8bbd0'); ell(g, 12, -19, 1.6, 1, '#3e2723', 0.5); ell(g, 13.5, -17, 0.8, 0.8, '#111');
        g.strokeStyle = '#d7ccc8'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(11, -20); g.lineTo(9, -24); g.moveTo(14, -20); g.lineTo(15, -24); g.stroke();
        g.strokeStyle = '#3e2723'; g.lineWidth = 1; g.beginPath(); g.moveTo(-11, -15); g.quadraticCurveTo(-14, -10, -12, -6); g.stroke();
        break;
      }
      case 'pig': {
        legs('#e8a0a8', [-6, -2, 4, 8], 6);
        ball(g, 1, -11, 9, '#f8bbd0', 0.25); ball(g, 10, -12, 5.5, '#f8bbd0', 0.25);
        ell(g, 14.5, -11, 2.4, 2, '#f48fb1'); ell(g, 14, -11.5, 0.5, 0.6, '#5d4037'); ell(g, 15, -11.5, 0.5, 0.6, '#5d4037'); ell(g, 11, -14, 0.8, 0.8, '#111');
        poly(g, [[8, -17], [10, -20], [11, -16]], '#f48fb1');
        g.strokeStyle = '#f48fb1'; g.lineWidth = 1.2; g.beginPath(); g.arc(-9, -13, 2, 0, 5); g.stroke();
        break;
      }
      case 'sheep': case 'alpaca': {
        const wool = id === 'sheep' ? '#f5f5f5' : '#e8d3b0';
        legs('#424242', [-6, -2, 4, 8], 8);
        for (let i = 0; i < 7; i++) ball(g, -6 + (i % 4) * 4.5, -14 - Math.floor(i / 4) * 4, 5.5, wool, 0.12);
        if (id === 'alpaca') { g.strokeStyle = wool; g.lineWidth = 6; g.beginPath(); g.moveTo(9, -15); g.lineTo(11, -26); g.stroke(); ball(g, 12, -28, 4.2, wool, 0.15); ell(g, 15, -27, 2, 1.6, '#8d6e63'); ell(g, 12.5, -29, 0.8, 0.8, '#111'); poly(g, [[10, -31], [11, -36], [12.5, -31]], wool); }
        else { ell(g, 12, -16, 4, 4.5, '#424242'); ell(g, 13, -17, 0.8, 0.8, '#fff'); ell(g, 9.5, -18, 2.6, 1.4, '#424242', 0.6); }
        break;
      }
      case 'goat': {
        legs('#6d4c41', [-6, -2, 4, 8], 8);
        ell(g, 1, -13, 10, 6, '#d7ccc8'); ell(g, 11, -18, 4, 4.5, '#d7ccc8'); ell(g, 12, -19, 0.8, 0.8, '#111');
        g.strokeStyle = '#8d6e63'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(10, -22); g.quadraticCurveTo(7, -27, 5, -25); g.stroke();
        poly(g, [[12, -14], [14, -9], [11, -12]], '#bcaaa4');
        break;
      }
      case 'rabbit': {
        ball(g, 0, -7, 6.5, '#d7ccc8', 0.2); ball(g, 6, -10, 4, '#d7ccc8', 0.2); ell(g, -6, -8, 2.4, 2.4, '#fff');
        ell(g, 5, -17, 1.6, 5, '#d7ccc8', -0.2); ell(g, 7.5, -17, 1.6, 5, '#d7ccc8', 0.25); ell(g, 7.5, -17, 0.7, 3.4, '#f8bbd0', 0.25);
        ell(g, 7.5, -10.5, 0.8, 0.8, '#111'); ell(g, 9.8, -9, 0.9, 0.7, '#f48fb1');
        break;
      }
      case 'fish': {
        ell(g, 0, -2, 9, 4, '#ff8f00'); poly(g, [[-8, -2], [-14, -6], [-14, 2]], '#ff6f00'); ell(g, 5, -3, 1, 1, '#111');
        break;
      }
    }
  }, 0.9);
}

// ── Dekoration ─────────────────────────────────────────────
export function decoSprite(id: string, mask = 0): Sprite {
  const d = decoById.get(id)!;
  const big = d.w > 1;
  return sprite(`deco:${id}:${mask}`, big ? 300 : 150, big ? 280 : 200, big ? 150 : 75, big ? 190 : 150, g => drawDeco(g, d, mask), d.path ? 0 : 1.0, !d.path);
}
function drawDeco(g: G, d: DecoDef, mask: number) {
  const r = rng(hash(d.id));
  const col = d.color || '#888';
  switch (d.kind) {
    case 'fence': case 'hedge': case 'stonewall': {
      const dirs: [number, number][] = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]]; // N(v-) E(u+) S(v+) W(u-)
      const segs: [number, number][] = [];
      dirs.forEach((dd, i) => { if (mask & (1 << i)) segs.push(dd); });
      if (!segs.length) segs.push([0.3, 0], [-0.3, 0]);
      const back = segs.filter(s => s[0] + s[1] < 0), front = segs.filter(s => s[0] + s[1] >= 0);
      const seg = ([u, v]: [number, number]) => {
        if (d.kind === 'fence') {
          for (const z of [7, 15]) { g.strokeStyle = shade(col, -0.15); g.lineWidth = 3; g.beginPath(); g.moveTo(...iso(0, 0, z)); g.lineTo(...iso(u, v, z)); g.stroke(); }
          const [x, y] = iso(u * 0.55, v * 0.55); g.fillStyle = shade(col, -0.1); g.fillRect(x - 1.8, y - 18, 3.6, 18);
        } else if (d.kind === 'hedge') {
          for (let t = 0; t <= 1; t += 0.25) { const [x, y] = iso(u * t, v * t); ball(g, x, y - 11, 10, shade(col, (r() - 0.5) * 0.12), 0.3); }
        } else {
          for (let t = 0; t <= 1; t += 0.2) for (let z = 0; z < 3; z++) { const [x, y] = iso(u * t, v * t, z * 6); ell(g, x + (r() - 0.5) * 3, y - 4, 7, 4, shade('#a8a296', (r() - 0.5) * 0.3)); }
        }
      };
      shadow(g, 30, 12, 0.15, 0, 2);
      back.forEach(seg);
      if (d.kind === 'fence') { const gr = g.createLinearGradient(-3, 0, 3, 0); gr.addColorStop(0, shade(col, 0.2)); gr.addColorStop(1, shade(col, -0.25)); g.fillStyle = gr; g.fillRect(-3, -22, 6, 22); poly(g, [[-3, -22], [3, -22], [0, -26]], shade(col, 0.1)); }
      else if (d.kind === 'hedge') ball(g, 0, -12, 11, col, 0.3);
      else for (let z = 0; z < 3; z++) ell(g, 0, -4 - z * 6, 8, 4.5, shade('#a8a296', (r() - 0.5) * 0.3));
      front.forEach(seg);
      break;
    }
    case 'flowerbed': {
      shadow(g, 40, 16, 0.15);
      poly(g, diamond(g, 0.82), '#7a5a3a');
      poly(g, diamond(g, 0.74), '#5d4128');
      for (let i = 0; i < 16; i++) { const u = (i % 4 - 1.5) * 0.17 + (r() - 0.5) * 0.04, v = (Math.floor(i / 4) - 1.5) * 0.17; const [x, y] = iso(u, v); ball(g, x, y - 5, 5, shade('#4f9a3a', (r() - 0.5) * 0.2), 0.3); for (let j = 0; j < 3; j++) ball(g, x + (r() - 0.5) * 8, y - 7 - r() * 5, 2.4, d.id === 'lavenderbed' ? shade(col, r() * 0.2) : shade(col, (r() - 0.5) * 0.25), 0.5); }
      break;
    }
    case 'rainbow': {
      shadow(g, 40, 16, 0.15);
      poly(g, diamond(g, 0.82), '#7a5a3a');
      const cols = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'];
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const [x, y] = iso((i - 2.5) * 0.13, (j - 1.5) * 0.17); ball(g, x, y - 5, 3.2, '#4f9a3a', 0.2); ball(g, x, y - 8, 2.8, cols[i], 0.5); }
      break;
    }
    case 'tulips': {
      shadow(g, 40, 16, 0.12);
      for (let i = 0; i < 25; i++) { const [x, y] = iso((i % 5 - 2) * 0.17, (Math.floor(i / 5) - 2) * 0.17); g.strokeStyle = '#558b2f'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 12); g.stroke(); leaf(g, x, y - 2, 7, 2, -1.2, '#7cb342'); const c = ['#e53935', '#fdd835', '#f06292', '#ff7043', '#ab47bc'][Math.floor(i / 5)]; ell(g, x, y - 14, 3, 4, c); poly(g, [[x - 3, y - 15], [x - 1.5, y - 19], [x, y - 15], [x + 1.5, y - 19], [x + 3, y - 15]], c); }
      break;
    }
    case 'haybale': {
      shadow(g, 26, 11, 0.25, 2, 2);
      const gr = g.createLinearGradient(-20, 0, 20, 0); gr.addColorStop(0, '#f3d27a'); gr.addColorStop(1, '#b8902f');
      poly(g, [...[iso(-0.25, 0.25), iso(0.25, 0.25), iso(0.25, -0.25)], iso(0.25, -0.25, 26), iso(0.25, 0.25, 26), iso(-0.25, 0.25, 26)], gr);
      poly(g, [iso(-0.25, 0.25, 26), iso(0.25, 0.25, 26), iso(0.25, -0.25, 26), iso(-0.25, -0.25, 26)], '#f6dc8f');
      g.strokeStyle = '#8d6e3a'; g.lineWidth = 1.5;
      for (const a of [-0.1, 0.1]) { g.beginPath(); g.moveTo(...iso(a, 0.25, 0)); g.lineTo(...iso(a, 0.25, 26)); g.lineTo(...iso(a, -0.25, 26)); g.stroke(); }
      for (let i = 0; i < 30; i++) { const [x, y] = iso((r() - 0.5) * 0.5, (r() - 0.5) * 0.5, 26); g.strokeStyle = 'rgba(160,120,40,0.5)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 1); g.stroke(); }
      break;
    }
    case 'shrub': { shadow(g, 22, 9, 0.25, 2, 2); g.fillStyle = '#8d6e4a'; poly(g, [[-9, 0], [9, 0], [7, -8], [-7, -8]], '#b0785a'); ball(g, 0, -22, 15, col, 0.35); break; }
    case 'scarecrow': {
      shadow(g, 16, 6, 0.25);
      g.fillStyle = '#6d4c33'; g.fillRect(-2, -60, 4, 60); g.fillRect(-20, -46, 40, 3.5);
      poly(g, [[-12, -48], [12, -48], [14, -22], [-14, -22]], '#5c7cbf'); poly(g, [[-5, -40], [5, -40], [4, -30], [-4, -30]], '#d9534f');
      for (const s of [-1, 1]) { g.strokeStyle = '#e8c547'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(s * 20, -45); g.lineTo(s * 24, -42 + i * 2); g.stroke(); } }
      ball(g, 0, -56, 8, '#f3d9a4', 0.3); ell(g, -3, -57, 1, 1, '#222'); ell(g, 3, -57, 1, 1, '#222');
      g.strokeStyle = '#222'; g.lineWidth = 0.8; g.beginPath(); g.arc(0, -55, 3, 0.3, 2.8); g.stroke();
      ell(g, 0, -63, 13, 3.5, '#8d6e3a'); poly(g, [[-7, -63], [7, -63], [5, -72], [-5, -72]], '#a1824a');
      break;
    }
    case 'bench': {
      shadow(g, 30, 12, 0.22, 2, 2);
      const a = (u: number, z: number) => iso(u, 0.1, z), b2 = (u: number, z: number) => iso(u, -0.08, z);
      for (const u of [-0.32, 0.32]) { g.strokeStyle = '#424242'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(...a(u, 0)); g.lineTo(...a(u, 12)); g.moveTo(...b2(u, 0)); g.lineTo(...b2(u, 28)); g.stroke(); }
      poly(g, [a(-0.38, 12), a(0.38, 12), b2(0.38, 12), b2(-0.38, 12)], '#a87b4f', '#6d4c33');
      for (const z of [18, 25]) poly(g, [b2(-0.38, z), b2(0.38, z), b2(0.38, z + 4), b2(-0.38, z + 4)], '#a87b4f', '#6d4c33');
      break;
    }
    case 'lantern': {
      shadow(g, 12, 5, 0.25);
      g.fillStyle = '#37474f'; g.fillRect(-2, -54, 4, 54); g.fillRect(-6, -2, 12, 3);
      poly(g, [[-7, -66], [7, -66], [5, -54], [-5, -54]], 'rgba(255,236,170,0.95)', '#263238', 1.6);
      poly(g, [[-9, -66], [9, -66], [0, -74]], '#263238');
      break;
    }
    case 'oak': case 'birch': case 'pine': case 'sakura': case 'willow': {
      shadow(g, 30, 13, 0.25, 4, 2);
      if (d.kind === 'pine') { g.fillStyle = '#5d4037'; g.fillRect(-3, -14, 6, 14); for (let i = 0; i < 4; i++) { const y = -14 - i * 22, w = 28 - i * 6; const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#4caf50'); gr.addColorStop(1, '#1b5e20'); poly(g, [[-w, y], [w, y], [0, y - 36]], gr); } break; }
      if (d.kind === 'birch') { g.fillStyle = '#f5f5f5'; g.fillRect(-3, -60, 6, 60); g.fillStyle = '#333'; for (let i = 0; i < 7; i++) g.fillRect(-3 + (i % 2) * 3, -8 - i * 8, 3, 1.4); for (let i = 0; i < 6; i++) ball(g, -10 + r() * 20, -62 - r() * 26, 10 + r() * 3, shade('#9ccc65', (r() - 0.5) * 0.2), 0.35); break; }
      const gr = g.createLinearGradient(-6, 0, 6, 0); gr.addColorStop(0, '#8d6e4a'); gr.addColorStop(1, '#4e342e');
      poly(g, [[-6, 0], [6, 0], [4, -38], [-4, -38]], gr);
      if (d.kind === 'willow') { for (let i = 0; i < 16; i++) { const x = -26 + i * 3.5; g.strokeStyle = shade('#8bc34a', (r() - 0.5) * 0.3); g.lineWidth = 3; g.beginPath(); g.moveTo(x * 0.6, -76); g.quadraticCurveTo(x, -60, x * 1.1, -20 - r() * 14); g.stroke(); } canopy(g, 0, -42, 22, '#8bc34a', r, 'round'); break; }
      canopy(g, 0, -30, d.kind === 'sakura' ? 30 : 32, d.kind === 'sakura' ? '#f8bbd0' : col, r, 'round');
      if (d.kind === 'sakura') for (let i = 0; i < 20; i++) ell(g, -28 + r() * 56, -40 - r() * 50, 1.6, 1.6, '#fff');
      break;
    }
    case 'well': {
      shadow(g, 28, 12, 0.25, 2, 2);
      const gr = g.createLinearGradient(-20, 0, 20, 0); gr.addColorStop(0, '#bdb6aa'); gr.addColorStop(1, '#7a746a');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 20, 10, 0, 0, Math.PI); g.lineTo(-20, -18); g.ellipse(0, -18, 20, 10, 0, Math.PI, 0, true); g.closePath(); g.fill();
      ell(g, 0, -18, 20, 10, '#9e978b'); ell(g, 0, -18, 15, 7, '#1f3a4d');
      g.fillStyle = '#6d4c33'; g.fillRect(-18, -56, 3.5, 40); g.fillRect(14.5, -56, 3.5, 40);
      poly(g, [[-26, -52], [26, -52], [0, -72]], '#b94a33'); poly(g, [[-26, -52], [0, -72], [0, -66], [-20, -50]], shade('#b94a33', -0.2));
      g.strokeStyle = '#5d4037'; g.lineWidth = 2; g.beginPath(); g.moveTo(-16, -44); g.lineTo(16, -44); g.stroke(); g.lineWidth = 1; g.beginPath(); g.moveTo(0, -44); g.lineTo(0, -30); g.stroke();
      poly(g, [[-4, -30], [4, -30], [3, -24], [-3, -24]], '#8d6e4a');
      break;
    }
    case 'birdhouse': {
      shadow(g, 12, 5, 0.22); g.fillStyle = '#6d4c33'; g.fillRect(-2, -46, 4, 46);
      poly(g, [[-9, -46], [9, -46], [9, -62], [-9, -62]], '#4fc3f7'); poly(g, [[-12, -60], [12, -60], [0, -72]], '#e53935'); ell(g, 0, -54, 2.8, 2.8, '#263238');
      break;
    }
    case 'gnome': {
      shadow(g, 12, 5, 0.22);
      poly(g, [[-7, -2], [7, -2], [6, -16], [-6, -16]], '#1e88e5'); ball(g, 0, -20, 5, '#ffccbc', 0.3);
      poly(g, [[-7, -12], [7, -12], [0, -2]], '#fafafa'); poly(g, [[-6, -22], [6, -22], [1, -38]], '#e53935'); ell(g, 0, -19, 1.6, 1.3, '#ef9a9a');
      break;
    }
    case 'barrel': { shadow(g, 14, 6, 0.25); barrel(g, 0, 0); break; }
    case 'wheelbarrow': {
      shadow(g, 24, 9, 0.22);
      g.strokeStyle = '#6d4c33'; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, -10); g.lineTo(-22, -16); g.moveTo(4, -6); g.lineTo(-14, -14); g.stroke();
      poly(g, [[-12, -8], [14, -6], [18, -18], [-10, -22]], '#43a047', '#1b5e20');
      for (let i = 0; i < 5; i++) ball(g, -4 + i * 4, -22 - (i % 2) * 2, 3.6, ['#f57c00', '#e53935', '#fdd835', '#f57c00', '#7cb342'][i], 0.4);
      ell(g, 12, -4, 5, 5, '#424242'); ell(g, 12, -4, 2, 2, '#9e9e9e');
      break;
    }
    case 'picnic': {
      shadow(g, 34, 14, 0.22, 2, 2);
      const t = (u: number, v: number, z: number) => iso(u, v, z);
      for (const [u, v] of [[-0.3, -0.12], [0.3, -0.12], [-0.3, 0.12], [0.3, 0.12]]) { g.strokeStyle = '#6d4c33'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(...t(u, v, 0)); g.lineTo(...t(u, v, 16)); g.stroke(); }
      poly(g, [t(-0.36, 0.16, 16), t(0.36, 0.16, 16), t(0.36, -0.16, 16), t(-0.36, -0.16, 16)], '#e53935');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) poly(g, [t(-0.36 + i * 0.18, -0.16 + j * 0.16, 16.2), t(-0.18 + i * 0.18, -0.16 + j * 0.16, 16.2), t(-0.18 + i * 0.18, j * 0.16, 16.2), t(-0.36 + i * 0.18, j * 0.16, 16.2)], '#ffffff');
      const [bx, by] = t(0.05, 0, 16); ell(g, bx, by - 4, 7, 4, '#c69c6d'); g.strokeStyle = '#8d6e4a'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(bx, by - 7, 6, 6, 0, Math.PI, 0); g.stroke(); ball(g, bx - 9, by - 2, 2.6, '#e53935');
      break;
    }
    case 'fountain': case 'unicornfountain': {
      shadow(g, 90, 40, 0.25, 4, 4);
      const gr = g.createLinearGradient(-80, 0, 80, 0); gr.addColorStop(0, '#e0dbd2'); gr.addColorStop(1, '#9a948a');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 80, 38, 0, 0, Math.PI); g.lineTo(-80, -14); g.ellipse(0, -14, 80, 38, 0, Math.PI, 0, true); g.closePath(); g.fill();
      ell(g, 0, -14, 80, 38, '#d6d0c6');
      const wg = g.createRadialGradient(-20, -24, 5, 0, -14, 72); wg.addColorStop(0, d.kind === 'unicornfountain' ? '#e1bee7' : '#9be1f7'); wg.addColorStop(1, d.kind === 'unicornfountain' ? '#7e57c2' : '#2f86b8');
      ell(g, 0, -14, 70, 32, wg);
      g.fillStyle = '#c9c3b8'; g.fillRect(-6, -60, 12, 46); ell(g, 0, -60, 26, 10, '#d6d0c6'); ell(g, 0, -60, 21, 7, wg);
      if (d.kind === 'unicornfountain') {
        ball(g, 0, -86, 13, '#ffffff', 0.15); ell(g, 9, -98, 6, 5, '#ffffff'); poly(g, [[10, -102], [16, -122], [13, -101]], '#ffd54f');
        const cols = ['#f48fb1', '#ce93d8', '#90caf9']; for (let i = 0; i < 3; i++) { g.strokeStyle = cols[i]; g.lineWidth = 3; g.beginPath(); g.moveTo(4 - i * 3, -100); g.quadraticCurveTo(-12, -96 + i * 3, -14, -80 + i * 4); g.stroke(); }
      } else { g.fillStyle = '#c9c3b8'; g.fillRect(-3, -84, 6, 24); ball(g, 0, -86, 7, '#d6d0c6', 0.3); }
      break;
    }
    case 'pond': {
      const gr0 = g.createRadialGradient(0, 0, 10, 0, 0, 96); gr0.addColorStop(0, '#d4c39a'); gr0.addColorStop(1, '#b8a679');
      ell(g, 0, 0, 96, 46, gr0);
      const wg = g.createRadialGradient(-20, -10, 5, 0, 0, 86); wg.addColorStop(0, '#8ad8f3'); wg.addColorStop(1, '#2b7fb0');
      ell(g, 0, 0, 86, 40, wg);
      for (let i = 0; i < 12; i++) { const a = r() * Math.PI * 2; ball(g, Math.cos(a) * 90, Math.sin(a) * 44 - 4, 7 + r() * 4, '#a8a296', 0.3); }
      for (let i = 0; i < 4; i++) { const x = -40 + r() * 80, y = -15 + r() * 30; ell(g, x, y, 9, 4.5, '#66bb6a'); if (i % 2) { ell(g, x, y - 2, 3, 2.4, '#f8bbd0'); } }
      for (let i = 0; i < 6; i++) { const x = 60 + r() * 20, y = -10 + r() * 20; g.strokeStyle = '#558b2f'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - 24); g.stroke(); ell(g, x + (r() - 0.5) * 6, y - 24, 1.8, 5, '#6d4c33'); }
      break;
    }
    case 'swing': {
      shadow(g, 36, 14, 0.2);
      g.strokeStyle = '#6d4c33'; g.lineWidth = 4;
      for (const u of [-0.4, 0.4]) { g.beginPath(); g.moveTo(...iso(u, -0.15)); g.lineTo(...iso(u, 0, 64)); g.lineTo(...iso(u, 0.15)); g.stroke(); }
      g.beginPath(); g.moveTo(...iso(-0.42, 0, 64)); g.lineTo(...iso(0.42, 0, 64)); g.stroke();
      g.strokeStyle = '#424242'; g.lineWidth = 1.2; for (const u of [-0.15, 0.15]) { g.beginPath(); g.moveTo(...iso(u, 0, 63)); g.lineTo(...iso(u, 0, 16)); g.stroke(); }
      poly(g, [iso(-0.18, -0.05, 16), iso(0.18, -0.05, 16), iso(0.18, 0.05, 16), iso(-0.18, 0.05, 16)], '#e53935');
      break;
    }
    case 'rosearch': {
      shadow(g, 34, 14, 0.2);
      g.strokeStyle = '#f5f5f5'; g.lineWidth = 3.5;
      const a = iso(-0.38, 0), b = iso(0.38, 0);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0], a[1] - 44); g.quadraticCurveTo(0, -96, b[0], b[1] - 44); g.lineTo(b[0], b[1]); g.stroke();
      for (let i = 0; i < 26; i++) { const t = i / 25; const x = a[0] + (b[0] - a[0]) * t; const y = t < 0.18 ? a[1] - t / 0.18 * 44 : t > 0.82 ? b[1] - (1 - t) / 0.18 * 44 : -44 + a[1] - Math.sin((t - 0.18) / 0.64 * Math.PI) * 30; ball(g, x + (r() - 0.5) * 6, y + (r() - 0.5) * 6, 4.2, '#43a047', 0.3); if (i % 2) ball(g, x + (r() - 0.5) * 6, y + (r() - 0.5) * 6, 2.8, i % 4 === 1 ? '#e91e63' : '#f48fb1', 0.5); }
      break;
    }
    case 'statue': case 'goldstatue': {
      shadow(g, 24, 10, 0.25, 2, 2);
      const c1 = d.kind === 'goldstatue' ? '#ffd54f' : '#d6d0c6', c2 = d.kind === 'goldstatue' ? '#b8860b' : '#8f897f';
      poly(g, [...[iso(-0.22, 0.22), iso(0.22, 0.22), iso(0.22, -0.22)], iso(0.22, -0.22, 22), iso(0.22, 0.22, 22), iso(-0.22, 0.22, 22)], c2);
      poly(g, [iso(-0.22, 0.22, 22), iso(0.22, 0.22, 22), iso(0.22, -0.22, 22), iso(-0.22, -0.22, 22)], c1);
      const gr = g.createLinearGradient(-10, 0, 10, 0); gr.addColorStop(0, shade(c1, 0.2)); gr.addColorStop(1, c2);
      const by = -22;
      poly(g, [[-8, by], [8, by], [6, by - 30], [-6, by - 30]], gr);
      ball(g, 0, by - 37, 7, c1, 0.4);
      g.strokeStyle = gr; g.lineWidth = 3.5; g.beginPath(); g.moveTo(5, by - 26); g.lineTo(14, by - 44); g.stroke();
      if (d.kind === 'goldstatue') { g.fillStyle = '#ffd54f'; g.beginPath(); for (let j = 0; j < 10; j++) { const rr = j % 2 ? 2.4 : 6, a = j / 10 * Math.PI * 2; g.lineTo(14 + Math.cos(a) * rr, by - 48 + Math.sin(a) * rr); } g.fill(); }
      break;
    }
    case 'gazebo': {
      shadow(g, 90, 40, 0.25, 4, 4);
      const R = 0.75, H = 56;
      poly(g, [iso(-R, -R, 4), iso(R, -R, 4), iso(R, R, 4), iso(-R, R, 4)], '#d7c3a0');
      poly(g, [iso(-R, R, 4), iso(R, R, 4), iso(R, R, 0), iso(-R, R, 0)], '#b39a72'); poly(g, [iso(R, R, 4), iso(R, -R, 4), iso(R, -R, 0), iso(R, R, 0)], '#9c845f');
      for (const [u, v] of [[-R, -R], [R, -R], [R, R], [-R, R]]) { const [x, y] = iso(u * 0.92, v * 0.92, 4); g.fillStyle = '#f5f5f5'; g.fillRect(x - 2.5, y - H, 5, H); }
      g.strokeStyle = '#f5f5f5'; g.lineWidth = 2; g.beginPath(); g.moveTo(...iso(-R, R, 22)); g.lineTo(...iso(R, R, 22)); g.lineTo(...iso(R, -R, 22)); g.stroke();
      const top = iso(0, 0, H + 46);
      poly(g, [iso(-R - 0.1, -R - 0.1, H), iso(-R - 0.1, R + 0.1, H), top], shade('#4a7c59', 0.1));
      poly(g, [iso(-R - 0.1, R + 0.1, H), iso(R + 0.1, R + 0.1, H), top], '#4a7c59');
      poly(g, [iso(R + 0.1, R + 0.1, H), iso(R + 0.1, -R - 0.1, H), top], shade('#4a7c59', -0.25));
      ell(g, top[0], top[1], 3.5, 3.5, '#ffd54f');
      break;
    }
    case 'windwheel': {
      shadow(g, 16, 6, 0.22);
      g.fillStyle = '#e0e0e0'; poly(g, [[-4, 0], [4, 0], [2, -78], [-2, -78]], '#eceff1');
      break; // Rotor wird animiert
    }
    case 'hives': { for (let i = 0; i < 3; i++) { const [x, y] = iso(-0.25 + i * 0.25, 0.1 - i * 0.05); hive(g, x, y); } break; }
    case 'wingert': {
      // Weinbergshäuschen mit Reben
      for (let row = 0; row < 3; row++) { const v = -0.6 + row * 0.6; const a = iso(-0.85, v), b = iso(0.1, v); g.strokeStyle = '#8d6e4a'; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0], a[1] - 30); g.moveTo(b[0], b[1]); g.lineTo(b[0], b[1] - 30); g.stroke(); for (let i = 0; i < 7; i++) { const t = i / 6; ball(g, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 22, 6, '#558b2f', 0.3); if (i % 2) for (let k = 0; k < 3; k++) ball(g, a[0] + (b[0] - a[0]) * t + (k - 1) * 2.6, a[1] + (b[1] - a[1]) * t - 14 + (k % 2) * 2, 1.8, '#6a1b9a', 0.5); } }
      g.save(); const [x, y] = iso(0.45, 0); g.translate(x, y);
      drawHouse(g, { w: 1, d: 1, m: 0.05, H: 34, R: 22, wall: '#e8d9b5', roof: '#8d3b2e', windows: 0, stone: true });
      g.restore();
      break;
    }
    case 'lighthouse': {
      shadow(g, 18, 7, 0.25);
      for (let i = 0; i < 5; i++) { const y0 = -i * 18, w0 = 12 - i * 1.2, w1 = 12 - (i + 1) * 1.2; poly(g, [[-w0, y0], [w0, y0], [w1, y0 - 18], [-w1, y0 - 18]], i % 2 ? '#fafafa' : '#e53935'); }
      g.fillStyle = 'rgba(255,240,180,0.95)'; g.fillRect(-6, -104, 12, 12); poly(g, [[-9, -104], [9, -104], [0, -116]], '#37474f');
      break;
    }
    case 'snowman': {
      shadow(g, 18, 7, 0.22);
      ball(g, 0, -12, 13, '#fbfdff', 0.1, -0.12); ball(g, 0, -32, 9.5, '#fbfdff', 0.1, -0.12); ball(g, 0, -47, 7, '#fbfdff', 0.1, -0.12);
      for (const y of [-14, -22, -30]) ell(g, 0, y + (y === -30 ? -2 : 0), 1.3, 1.3, '#37474f');
      ell(g, -2.5, -49, 1, 1, '#222'); ell(g, 2.5, -49, 1, 1, '#222');
      poly(g, [[0, -47], [8, -45.5], [0, -45]], '#ff8f00');
      g.strokeStyle = '#c62828'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-7, -40); g.quadraticCurveTo(0, -37, 7, -40); g.stroke(); g.beginPath(); g.moveTo(5, -39); g.lineTo(7, -30); g.stroke();
      g.fillStyle = '#263238'; g.fillRect(-7, -56, 14, 2.4); g.fillRect(-4.5, -66, 9, 10);
      g.strokeStyle = '#6d4c33'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-9, -32); g.lineTo(-20, -40); g.moveTo(9, -32); g.lineTo(19, -42); g.stroke();
      break;
    }
    case 'xmastree': {
      shadow(g, 26, 10, 0.25, 2, 2);
      g.fillStyle = '#6d4c33'; g.fillRect(-4, -12, 8, 12);
      poly(g, [[-10, 0], [10, 0], [8, -6], [-8, -6]], '#c62828');
      for (let i = 0; i < 4; i++) { const y = -10 - i * 18, w = 28 - i * 6; const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#43a047'); gr.addColorStop(1, '#1b5e20'); poly(g, [[-w, y], [w, y], [0, y - 30]], gr); }
      const cols = ['#ffeb3b', '#e53935', '#42a5f5', '#ab47bc', '#ffffff'];
      for (let i = 0; i < 16; i++) { const t = r(); const y = -14 - t * 70; const w = (1 - t) * 24; ball(g, (r() - 0.5) * 2 * w, y, 2.4, cols[i % 5], 0.6); }
      g.fillStyle = '#ffd54f'; g.beginPath(); for (let j = 0; j < 10; j++) { const rr = j % 2 ? 3 : 7.5, a = j / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * rr, -88 + Math.sin(a) * rr); } g.fill();
      break;
    }
    case 'gifts': {
      shadow(g, 26, 10, 0.22);
      const box = (u: number, v: number, s2: number, h2: number, c1: string, c2: string) => {
        poly(g, [iso(u - s2, v + s2), iso(u + s2, v + s2), iso(u + s2, v + s2, h2), iso(u - s2, v + s2, h2)], c1);
        poly(g, [iso(u + s2, v + s2), iso(u + s2, v - s2), iso(u + s2, v - s2, h2), iso(u + s2, v + s2, h2)], shade(c1, -0.25));
        poly(g, [iso(u - s2, v + s2, h2), iso(u + s2, v + s2, h2), iso(u + s2, v - s2, h2), iso(u - s2, v - s2, h2)], shade(c1, 0.15));
        g.strokeStyle = c2; g.lineWidth = 2.4; g.beginPath(); g.moveTo(...iso(u, v + s2, 0)); g.lineTo(...iso(u, v + s2, h2)); g.lineTo(...iso(u, v - s2, h2)); g.moveTo(...iso(u - s2, v, h2)); g.lineTo(...iso(u + s2, v, h2)); g.lineTo(...iso(u + s2, v, 0)); g.stroke();
        const [bx, by] = iso(u, v, h2); ell(g, bx - 3, by - 2, 3, 2, c2, -0.5); ell(g, bx + 3, by - 2, 3, 2, c2, 0.5);
      };
      box(-0.12, 0.08, 0.17, 18, '#e53935', '#ffd54f'); box(0.18, -0.12, 0.13, 14, '#1e88e5', '#ffffff'); box(0.05, -0.02, 0.1, 30, '#43a047', '#ffd54f');
      break;
    }
    case 'sleigh': {
      shadow(g, 90, 36, 0.22, 4, 4);
      g.strokeStyle = '#ffd54f'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-60, 10); g.lineTo(30, 30); g.quadraticCurveTo(46, 32, 44, 18); g.stroke();
      g.beginPath(); g.moveTo(-70, -6); g.lineTo(20, 14); g.quadraticCurveTo(36, 16, 34, 2); g.stroke();
      const gr = g.createLinearGradient(-60, -40, 30, 10); gr.addColorStop(0, '#e53935'); gr.addColorStop(1, '#8e1b1b');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-66, -8); g.lineTo(20, 12); g.quadraticCurveTo(30, 0, 24, -24); g.lineTo(-30, -36); g.quadraticCurveTo(-62, -40, -66, -8); g.fill();
      g.strokeStyle = '#ffd54f'; g.lineWidth = 2; g.stroke();
      for (let i = 0; i < 4; i++) ball(g, -40 + i * 14, -40 - (i % 2) * 4, 7, ['#43a047', '#1e88e5', '#ffd54f', '#ab47bc'][i], 0.4);
      // Rentier
      const rx = 62, ry = -6;
      g.strokeStyle = '#6d4c33'; g.lineWidth = 3; for (const dx of [-8, -3, 6, 10]) { g.beginPath(); g.moveTo(rx + dx, ry - 8); g.lineTo(rx + dx, ry + 6); g.stroke(); }
      ell(g, rx + 1, ry - 12, 14, 8, '#a1785a'); ball(g, rx + 16, ry - 24, 6.5, '#a1785a', 0.3); ball(g, rx + 22, ry - 23, 2.4, '#e53935', 0.6);
      g.strokeStyle = '#6d4c33'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(rx + 13, ry - 29); g.lineTo(rx + 9, ry - 40); g.lineTo(rx + 5, ry - 42); g.moveTo(rx + 9, ry - 36); g.lineTo(rx + 13, ry - 40); g.moveTo(rx + 17, ry - 30); g.lineTo(rx + 20, ry - 41); g.lineTo(rx + 25, ry - 43); g.stroke();
      g.strokeStyle = '#8d6e4a'; g.lineWidth = 1; g.beginPath(); g.moveTo(24, -10); g.lineTo(rx - 10, ry - 12); g.stroke();
      break;
    }
    case 'xmasstar': {
      shadow(g, 14, 6, 0.22);
      g.fillStyle = '#6d4c33'; g.fillRect(-2, -50, 4, 50);
      const gr = g.createRadialGradient(-3, -66, 2, 0, -62, 18); gr.addColorStop(0, '#fff9c4'); gr.addColorStop(1, '#f9a825');
      g.fillStyle = gr; g.beginPath(); for (let j = 0; j < 10; j++) { const rr = j % 2 ? 7 : 17, a = j / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * rr, -62 + Math.sin(a) * rr); } g.closePath(); g.fill();
      g.strokeStyle = '#c17900'; g.lineWidth = 1.2; g.stroke();
      break;
    }
    case 'easterbunny': {
      shadow(g, 16, 6, 0.22);
      ball(g, 0, -12, 11, '#d7ccc8', 0.25); ball(g, 2, -30, 8, '#d7ccc8', 0.25);
      ell(g, -2, -46, 2.6, 9, '#d7ccc8', -0.15); ell(g, 6, -46, 2.6, 9, '#d7ccc8', 0.2); ell(g, 6, -46, 1.2, 6, '#f8bbd0', 0.2);
      ell(g, -1, -31, 1, 1.2, '#222'); ell(g, 5, -31, 1, 1.2, '#222'); ell(g, 2, -27, 1.3, 1, '#f48fb1');
      ell(g, -9, -10, 4, 4, '#fff');
      g.strokeStyle = '#8d6235'; g.lineWidth = 1.2; ell(g, 12, -10, 8, 5, '#c69c6d'); g.beginPath(); g.ellipse(12, -13, 7, 7, 0, Math.PI, 0); g.stroke();
      for (let i = 0; i < 3; i++) ell(g, 8 + i * 4, -13, 2.2, 2.8, ['#ef5350', '#66bb6a', '#42a5f5'][i]);
      break;
    }
    case 'eggtree': {
      shadow(g, 26, 10, 0.22);
      g.strokeStyle = '#6d4c33'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -40); g.moveTo(0, -28); g.lineTo(-16, -50); g.moveTo(0, -34); g.lineTo(15, -54); g.moveTo(0, -40); g.lineTo(-4, -62); g.moveTo(-8, -40); g.lineTo(-20, -40); g.stroke();
      for (let i = 0; i < 9; i++) ball(g, -16 + r() * 32, -40 - r() * 22, 2.8, '#a5d6a7', 0.4);
      const cols = ['#ef5350', '#fdd835', '#42a5f5', '#ab47bc', '#66bb6a', '#ff8a65'];
      for (let i = 0; i < 8; i++) { const x = -18 + r() * 36, y = -36 - r() * 26; g.strokeStyle = '#555'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x, y - 3); g.stroke(); ell(g, x, y, 2.8, 3.8, cols[i % 6]); }
      break;
    }
    case 'easterbasket': {
      shadow(g, 20, 8, 0.22);
      ell(g, 0, -8, 16, 9, '#c69c6d'); g.strokeStyle = '#8d6235'; g.lineWidth = 1; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-14 + 0, -8 + i * 2.5); g.lineTo(14, -8 + i * 2.5); g.stroke(); }
      ell(g, 0, -14, 14, 6, '#9ccc65');
      for (let i = 0; i < 6; i++) ell(g, -10 + i * 4, -16 - (i % 2) * 2, 3, 4, ['#ef5350', '#fdd835', '#42a5f5', '#ab47bc', '#66bb6a', '#ff8a65'][i]);
      g.strokeStyle = '#8d6235'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, -14, 13, 16, 0, Math.PI, 0); g.stroke();
      break;
    }
    case 'dubbetable': {
      shadow(g, 32, 13, 0.22);
      for (const [u, v] of [[-0.28, -0.12], [0.28, -0.12], [-0.28, 0.12], [0.28, 0.12]]) { g.strokeStyle = '#6d4c33'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(...iso(u, v, 0)); g.lineTo(...iso(u, v, 18)); g.stroke(); }
      poly(g, [iso(-0.34, 0.16, 18), iso(0.34, 0.16, 18), iso(0.34, -0.16, 18), iso(-0.34, -0.16, 18)], '#a87b4f', '#6d4c33');
      for (let i = 0; i < 3; i++) { const [x, y] = iso(-0.18 + i * 0.18, 0.02 * i - 0.02, 18); g.fillStyle = 'rgba(255,240,180,0.85)'; g.fillRect(x - 3, y - 12, 6, 12); g.strokeStyle = 'rgba(120,120,120,0.6)'; g.lineWidth = 0.6; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x, y - 4 - k * 3, 1, 0, 7); g.stroke(); } }
      break;
    }
    case 'winearbor': {
      shadow(g, 34, 14, 0.2);
      const posts: [number, number][] = [[-0.36, -0.2], [0.36, -0.2], [-0.36, 0.2], [0.36, 0.2]];
      for (const [u, v] of posts) { g.strokeStyle = '#8d6e4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(...iso(u, v, 0)); g.lineTo(...iso(u, v, 54)); g.stroke(); }
      poly(g, [iso(-0.4, 0.24, 54), iso(0.4, 0.24, 54), iso(0.4, -0.24, 54), iso(-0.4, -0.24, 54)], 'rgba(85,139,47,0.85)');
      for (let i = 0; i < 22; i++) { const [x, y] = iso(-0.4 + r() * 0.8, -0.24 + r() * 0.48, 54); ball(g, x, y, 5.5, shade('#558b2f', (r() - 0.5) * 0.3), 0.3); }
      for (let i = 0; i < 5; i++) { const [x, y] = iso(-0.3 + i * 0.15, 0.24, 50); for (let rw = 0; rw < 3; rw++) for (let j = 0; j <= 2 - rw; j++) ball(g, x + (j - (2 - rw) / 2) * 3, y + rw * 3, 1.8, '#6a1b9a', 0.5); }
      break;
    }
    case 'festtent': {
      shadow(g, 90, 40, 0.22, 4, 4);
      const R2 = 0.8, H2 = 40;
      for (const [u, v] of [[-R2, -R2], [R2, -R2], [R2, R2], [-R2, R2]]) { const [x, y] = iso(u, v); g.fillStyle = '#f5f5f5'; g.fillRect(x - 2, y - H2, 4, H2); }
      for (let i = 0; i < 3; i++) { const [x, y] = iso(-0.4 + i * 0.4, 0.2); g.fillStyle = '#a87b4f'; g.fillRect(x - 14, y - 12, 28, 4); }
      const top = iso(0, 0, H2 + 50);
      const sides: [[number, number], [number, number], number][] = [[[-R2, -R2], [-R2, R2], 0.08], [[-R2, R2], [R2, R2], 0], [[R2, R2], [R2, -R2], -0.2]];
      for (const [[u0, v0], [u1, v1], sh] of sides) {
        for (let k = 0; k < 6; k++) { const a0 = k / 6, a1 = (k + 1) / 6; poly(g, [iso(u0 + (u1 - u0) * a0, v0 + (v1 - v0) * a0, H2), iso(u0 + (u1 - u0) * a1, v0 + (v1 - v0) * a1, H2), top], shade(k % 2 ? '#ffffff' : '#7b1f3a', sh)); }
        for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6; const [x, y] = iso(u0 + (u1 - u0) * a, v0 + (v1 - v0) * a, H2); ell(g, x, y + 3, 9, 5, shade(k % 2 ? '#ffffff' : '#7b1f3a', sh)); }
      }
      g.fillStyle = '#ffd54f'; g.beginPath(); g.moveTo(top[0], top[1]); g.lineTo(top[0], top[1] - 16); g.lineTo(top[0] + 12, top[1] - 12); g.lineTo(top[0], top[1] - 8); g.fill();
      break;
    }
    case 'balloon': {
      shadow(g, 40, 16, 0.18, 0, 0);
      g.strokeStyle = '#5d4037'; g.lineWidth = 1.2; for (const x of [-18, 18]) { g.beginPath(); g.moveTo(x, -6); g.lineTo(x * 0.6, -70); g.stroke(); } // Leine zum Boden
      break; // Ballon wird animiert gezeichnet
    }
  }
}

// ── Emoji-Sprites (für Blasen) ─────────────────────────────
const emojiCache = new Map<string, HTMLCanvasElement>();
export function emojiCanvas(e: string, px = 48) {
  const k = e + px;
  let c = emojiCache.get(k);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = px * 1.25;
  const g = c.getContext('2d')!;
  g.font = `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(e, c.width / 2, c.height / 2 + px * 0.06);
  emojiCache.set(k, c);
  return c;
}

export function forestTree(kind: number): Sprite {
  return sprite('forest' + kind, 150, 220, 75, 190, g => {
    const r = rng(kind * 91 + 5);
    shadow(g, 36, 15, 0.3, 4, 3);
    if (kind % 3 === 2) { canopy(g, 0, -34, 36, ['#3f7f36', '#356f30', '#4a8a3c'][kind % 3], r, 'round'); g.fillStyle = '#4e342e'; g.fillRect(-4, -14, 8, 14); return; }
    g.fillStyle = '#4e342e'; g.fillRect(-4, -16, 8, 16);
    const base = kind % 2 ? '#2f6b34' : '#26592c';
    for (let i = 0; i < 5; i++) { const y = -16 - i * 26, w = 38 - i * 7; const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, shade(base, 0.15)); gr.addColorStop(1, shade(base, -0.35)); poly(g, [[-w, y], [w, y], [0, y - 42]], gr); }
  }, 1.0, true);
}
export function signSprite(): Sprite {
  return sprite('forsale', 90, 110, 45, 90, g => {
    shadow(g, 16, 6, 0.25);
    g.fillStyle = '#6d4c33'; g.fillRect(-2, -50, 4, 50);
    g.fillStyle = '#f6e7c8'; g.strokeStyle = '#7a5a3a'; g.lineWidth = 2; roundRect(g, -26, -70, 52, 26, 5); g.fill(); g.stroke();
    g.fillStyle = '#7a3b2e'; g.font = 'bold 10px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ZU', 0, -63); g.fillText('VERKAUFEN', 0, -52);
  }, 1.0);
}

// ── Haustiere & Bäuerin ────────────────────────────────────
export function petSprite(id: string, frame: number): Sprite {
  return sprite(`pet:${id}:${frame}`, 70, 70, 35, 54, g => {
    shadow(g, 13, 5, 0.25);
    const leg = frame ? 2 : -2;
    if (id === 'dog') {
      g.strokeStyle = '#7a4a26'; g.lineWidth = 3;
      for (const [x, i] of [[-7, 0], [-3, 1], [5, 0], [9, 1]] as [number, number][]) { g.beginPath(); g.moveTo(x, -9); g.lineTo(x + (i ? leg : -leg), 0); g.stroke(); }
      ell(g, 1, -13, 12, 7, '#b5773e'); ell(g, 2, -11, 7, 4, '#e9c79a');
      g.strokeStyle = '#b5773e'; g.lineWidth = 3; g.beginPath(); g.moveTo(-11, -15); g.quadraticCurveTo(-16, -22 + leg, -14, -26 + leg); g.stroke();
      ball(g, 13, -20, 6.5, '#b5773e', 0.3); ell(g, 18, -18, 4, 3, '#e9c79a'); ell(g, 20.5, -19, 1.6, 1.3, '#222');
      ell(g, 10, -24, 2.6, 5, '#7a4a26', 0.4); ell(g, 14.5, -21.5, 1, 1, '#222');
      g.strokeStyle = '#d32f2f'; g.lineWidth = 2; g.beginPath(); g.moveTo(8, -16); g.lineTo(12, -14); g.stroke();
    } else if (id === 'cat') {
      g.strokeStyle = '#d9822b'; g.lineWidth = 2.6;
      for (const [x, i] of [[-6, 0], [-2, 1], [4, 0], [8, 1]] as [number, number][]) { g.beginPath(); g.moveTo(x, -8); g.lineTo(x + (i ? leg : -leg) * 0.7, 0); g.stroke(); }
      ell(g, 1, -11, 10, 5.5, '#f0a04b');
      g.strokeStyle = '#c66f1e'; g.lineWidth = 1.2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-5 + i * 3.5, -16); g.lineTo(-4 + i * 3.5, -12); g.stroke(); }
      g.strokeStyle = '#f0a04b'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-9, -12); g.quadraticCurveTo(-16, -16, -13, -26 + leg * 0.5); g.stroke();
      ball(g, 11, -16, 5.5, '#f0a04b', 0.3);
      poly(g, [[7, -19], [8, -25], [11, -20]], '#f0a04b'); poly(g, [[12, -20], [15, -25], [15.5, -18]], '#f0a04b');
      ell(g, 10, -17, 0.9, 1.3, '#2e7d32'); ell(g, 13.5, -17, 0.9, 1.3, '#2e7d32'); ell(g, 12, -14.5, 1, 0.7, '#f48fb1');
    } else {
      g.strokeStyle = '#f9a825'; g.lineWidth = 2; g.beginPath(); g.moveTo(-2, -6); g.lineTo(-2 - leg, 0); g.moveTo(3, -6); g.lineTo(3 + leg, 0); g.stroke();
      ball(g, 0, -12, 9, '#fafafa', 0.15); poly(g, [[-8, -14], [-15, -19], [-10, -9]], '#eeeeee');
      g.strokeStyle = '#fafafa'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(6, -16); g.quadraticCurveTo(10, -24, 8, -30); g.stroke();
      ball(g, 9, -31, 4, '#fafafa', 0.15); poly(g, [[12, -32], [17, -30.5], [12, -29]], '#ff9800'); ell(g, 10, -32, 0.9, 0.9, '#111');
    }
  }, 0.8);
}
export function farmerSprite(frame: number): Sprite {
  return sprite(`farmer:${frame}`, 60, 90, 30, 78, g => {
    shadow(g, 11, 4.5, 0.28);
    const sw = frame === 0 ? 0 : frame === 1 ? 3 : -3;
    g.strokeStyle = '#5d4037'; g.lineWidth = 3.4;
    g.beginPath(); g.moveTo(-3, -20); g.lineTo(-3 + sw, 0); g.moveTo(3, -20); g.lineTo(3 - sw, 0); g.stroke();
    ell(g, -3 + sw, -1, 3, 1.6, '#4e342e'); ell(g, 3 - sw, -1, 3, 1.6, '#4e342e');
    // Kleid & Schürze
    poly(g, [[-9, -18], [9, -18], [6, -42], [-6, -42]], '#c0392b');
    poly(g, [[-6, -19], [6, -19], [4.5, -36], [-4.5, -36]], '#f5f0e6');
    for (let i = 0; i < 4; i++) ell(g, -5 + i * 3.4, -22, 0.9, 0.9, '#c0392b');
    // Arme & Korb
    g.strokeStyle = '#f1c9a5'; g.lineWidth = 3; g.beginPath(); g.moveTo(-6, -40); g.lineTo(-10, -28 - sw); g.moveTo(6, -40); g.lineTo(11, -30); g.stroke();
    ell(g, 12, -27, 6.5, 4, '#b8864b'); g.strokeStyle = '#8d6235'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(12, -30, 5.5, 6, 0, Math.PI, 0); g.stroke();
    ball(g, 10, -30, 2.2, '#e53935', 0.5); ball(g, 14, -30, 2.2, '#fdd835', 0.5);
    // Kopf, Zöpfe, Strohhut
    ball(g, 0, -48, 6.5, '#f1c9a5', 0.25);
    g.strokeStyle = '#a0522d'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-5, -46); g.quadraticCurveTo(-8, -40, -6, -36); g.moveTo(5, -46); g.quadraticCurveTo(8, -40, 6, -36); g.stroke();
    ell(g, -2.2, -48, 0.9, 1.1, '#3e2723'); ell(g, 2.2, -48, 0.9, 1.1, '#3e2723'); ell(g, -3.8, -45.5, 1.6, 1, 'rgba(240,120,120,0.5)'); ell(g, 3.8, -45.5, 1.6, 1, 'rgba(240,120,120,0.5)');
    g.strokeStyle = '#6d4c41'; g.lineWidth = 0.9; g.beginPath(); g.arc(0, -46, 2.2, 0.3, 2.8); g.stroke();
    ell(g, 0, -53, 12, 3.4, '#e8c56b'); ell(g, 0, -56, 6.5, 4, '#f0d27f'); g.fillStyle = '#c0392b'; g.fillRect(-6.3, -55.5, 12.6, 1.8);
  }, 0.8);
}

// ── Hofladen-Gebäude ───────────────────────────────────────
export function farmShopSprite(): Sprite {
  return sprite('farmshop', 290, 300, 145, 210, g => {
    const h = drawHouse(g, { w: 2, d: 2, H: 46, R: 30, wall: '#f6e3c2', roof: '#2e7d32', windows: 2, trim: '#8d5a3b', planks: true });
    awning(g, h.u0 + 0.02, h.u1 - 0.02, h.v1, 34, 0.16, '#2e7d32', '#fff7e6', 8);
    // Kisten mit Ware vor dem Laden
    const crate = (u: number, v: number, cols: string[]) => {
      const p = (a: number, b: number, z: number) => iso(u + a, v + b, z);
      poly(g, [p(-0.12, 0.1, 0), p(0.12, 0.1, 0), p(0.12, 0.1, 12), p(-0.12, 0.1, 12)], '#b07a45');
      poly(g, [p(0.12, 0.1, 0), p(0.12, -0.1, 0), p(0.12, -0.1, 12), p(0.12, 0.1, 12)], '#8d5a3b');
      const [x, y] = p(0, 0, 12);
      for (let i = 0; i < 5; i++) ball(g, x - 8 + i * 4, y - 2 - (i % 2) * 2, 3.4, cols[i % cols.length], 0.45);
    };
    crate(h.u0 + 0.2, h.v1 + 0.22, ['#e53935', '#c62828']);
    crate(h.u0 + 0.55, h.v1 + 0.22, ['#fb8c00', '#ffa726']);
    crate(h.u1 - 0.2, h.v1 + 0.22, ['#7cb342', '#9ccc65']);
    signBoard(g, ...iso(h.u1 + 0.1, h.v1 + 0.05, 0), '🏪', 15);
  }, 1.2, true);
}
