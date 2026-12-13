// ─────────────────────────────────────────────────────────────
//  Hofglück – Arbeitsstationen der Betriebe
//  Jede Station ist ein kleines Handgriff-Spiel. Erfolgreiche
//  Handgriffe melden Arbeit (k.work) an den Betrieb; der Betrieb
//  schiebt dann ein Stück an die nächste Station weiter.
// ─────────────────────────────────────────────────────────────
import { emojiCanvas } from './sprites';
import { audio } from './audio';

export const MW = 420, MH = 440;
type P = Record<string, any>;

export interface K {
  ctx: CanvasRenderingContext2D;
  t: number;                 // Animationszeit
  can(): boolean;            // Stück da und Platz in der Ablage?
  avail(): number;           // wie viele Stücke gerade bearbeitet werden können
  why(): string;             // Grund, warum nichts geht
  work(q: number, x: number, y: number): boolean;
  lose(): void;              // ein Stück geht verloren (z. B. verbrannt)
  float(x: number, y: number, text: string, color?: string): void;
  shake(): void;
  tok(t: string): string;    // $out, $main, $in1 … → Emoji
  ins(): string[];
}
export interface Mech {
  update(dt: number): void;
  draw(): void;
  down?(x: number, y: number): void;
  move?(x: number, y: number): void;
  up?(x: number, y: number): void;
  dbg?(): any;                // nur für Tests
}
export type MechId = 'pick' | 'catch' | 'scrub' | 'crank' | 'heat' | 'oven' | 'sort' | 'pack' | 'pour' | 'stir' | 'cut' | 'rhythm' | 'match' | 'ferment' | 'milk' | 'deliver';

export const MECH_HELP: Record<MechId, string> = {
  pick: 'Tippe auf die Ware, bevor sie verschwindet. Finger weg von allem anderen!',
  catch: 'Schieb den Korb mit dem Finger hin und her und fang nur die richtigen Sachen.',
  scrub: 'Wisch mit dem Finger über alle Flecken, bis alles sauber ist.',
  crank: 'Tippe schnell (oder wisch im Kreis), damit die Nadel im grünen Bereich bleibt.',
  heat: 'Tippe, um die Temperatur im grünen Feld zu halten – das Feld wandert!',
  oven: 'Leeres Fach antippen zum Befüllen. Rausholen, wenn der Balken im goldenen Bereich ist.',
  sort: 'Achte auf das Band und tippe auf das Richtige (oder Falsche, siehe oben).',
  pack: 'Tippe, wenn die Kiste unter der Rutsche ist – dann landet die Ware drin.',
  pour: 'Finger gedrückt halten zum Füllen, loslassen im grünen Bereich. Nicht überlaufen lassen!',
  stir: 'Rühr mit dem Finger im Kreis. Nicht aufhören – sonst brennt es an!',
  cut: 'Tippe, wenn das Messer genau über einer gestrichelten Linie ist.',
  rhythm: 'Tippe in die Spur, wenn das Symbol die Linie erreicht.',
  match: 'Leg die Zutaten in der Reihenfolge der Bestellung hinein.',
  ferment: 'Tippe auf Fässer mit Blase, bevor sie platzt. Fertige (✅) antippen zum Entnehmen.',
  milk: 'Abwechselnd links und rechts tippen – gleichmäßig melken!',
  deliver: 'Tippe auf die Kisten, um sie aufzuladen. Ist der Wagen voll, fährt er los.',
};

// ── Zeichenhilfen ──────────────────────────────────────────
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pickOne = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
function E(c: CanvasRenderingContext2D, ic: string, x: number, y: number, s: number, a = 1) {
  if (!ic) return;
  if (a !== 1) c.globalAlpha = a;
  c.drawImage(emojiCanvas(ic, 64), x - s * 0.625, y - s * 0.625, s * 1.25, s * 1.25);
  if (a !== 1) c.globalAlpha = 1;
}
function txt(c: CanvasRenderingContext2D, s: string, x: number, y: number, size = 15, col = '#4a3424', align: CanvasTextAlign = 'center', bold = 700) {
  c.font = `${bold} ${size}px Fredoka, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y);
}
function pill(c: CanvasRenderingContext2D, s: string, x: number, y: number, bg = 'rgba(255,255,255,.88)', col = '#5d3a1d') {
  c.font = '700 14px Fredoka, sans-serif';
  const w = c.measureText(s).width + 24;
  c.fillStyle = bg; rr(c, x - w / 2, y - 15, w, 30, 15); c.fill();
  txt(c, s, x, y, 14, col);
}
function idle(k: K, y = MH / 2) { const w = k.why(); if (w) pill(k.ctx, w, MW / 2, y, 'rgba(60,40,25,.78)', '#fff3d6'); }
function progressBar(c: CanvasRenderingContext2D, v: number, y = MH - 22, col1 = '#9be36a', col2 = '#4caf50') {
  c.fillStyle = 'rgba(60,35,15,.55)'; rr(c, 40, y, MW - 80, 16, 8); c.fill();
  const g = c.createLinearGradient(40, 0, MW - 40, 0); g.addColorStop(0, col1); g.addColorStop(1, col2);
  c.fillStyle = g; rr(c, 42, y + 2, Math.max(12, (MW - 84) * Math.min(1, v)), 12, 6); c.fill();
}
function ground(c: CanvasRenderingContext2D, a: string, b: string) {
  const g = c.createLinearGradient(0, 0, 0, MH); g.addColorStop(0, a); g.addColorStop(1, b);
  c.fillStyle = g; c.fillRect(0, 0, MW, MH);
}
function speckle(c: CanvasRenderingContext2D, col: string, n = 60, w = 10, h = 2) {
  c.fillStyle = col;
  for (let i = 0; i < n; i++) c.fillRect((i * 97) % MW, (i * 53 + 11) % MH, w, h);
}
const near = (ax: number, ay: number, bx: number, by: number, d: number) => Math.hypot(ax - bx, ay - by) < d;

// ════════════════════════════════════════════════════════════
//  1  Einsammeln
// ════════════════════════════════════════════════════════════
function pick(k: K, p: P): Mech {
  const spots: { x: number; y: number }[] = [];
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) spots.push({ x: 80 + col * 130 + (r % 2 ? 18 : -12), y: 90 + r * 118 });
  let pops: { x: number; y: number; ic: string; bad: boolean; t: number; life: number; vx: number; vy: number; s: number }[] = [];
  let spawnT = 0.2, stun = 0;
  const bads: string[] = p.bad || ['💩'];
  return {
    dbg: () => ({ pops }),
    update(dt) {
      stun = Math.max(0, stun - dt); spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = rnd(0.5, 0.95);
        const bad = Math.random() < 0.22;
        const goods = pops.filter(o => !o.bad).length;
        if (bad || goods < Math.min(3, k.avail())) {
          const free = spots.filter(s => !pops.some(o => near(o.x, o.y, s.x, s.y - 14, 34)));
          if (free.length) {
            const s = pickOne(free);
            pops.push({ x: s.x, y: s.y - 14, ic: bad ? pickOne(bads) : k.tok(p.item || '$out'), bad, t: 0, life: bad ? 2 : p.moving ? 3.4 : 2.3,
              vx: p.moving ? rnd(-80, 80) : 0, vy: p.moving ? rnd(-60, 60) : 0, s: p.small ? 34 : 48 });
          }
        }
      }
      for (const o of pops) {
        o.t += dt;
        if (p.moving) {
          o.x += o.vx * dt; o.y += o.vy * dt;
          if (o.x < 34 || o.x > MW - 34) o.vx *= -1;
          if (o.y < 40 || o.y > MH - 50) o.vy *= -1;
          if (Math.random() < dt * 0.8) { o.vx = rnd(-90, 90); o.vy = rnd(-70, 70); }
        }
      }
      pops = pops.filter(o => o.t < o.life);
    },
    draw() {
      const c = k.ctx, st = p.spot || 'nest';
      const bg: Record<string, [string, string]> = { nest: ['#f3dc93', '#d8b45f'], hive: ['#bfe29b', '#8cc56a'], vine: ['#cde8a5', '#9fca6c'], flower: ['#bfe7a0', '#86c45c'], grass: ['#a9d977', '#7bb84c'], water: ['#8fd6f2', '#3f9fd0'], dirt: ['#c79a6a', '#9a7248'] };
      ground(c, ...(bg[st] || bg.nest));
      if (st === 'water') { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; for (let i = 0; i < 14; i++) { const y = 30 + i * 30, x = (i * 71 + k.t * 30) % (MW + 80) - 40; c.beginPath(); c.arc(x, y, 18, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } }
      else speckle(c, 'rgba(255,255,255,.14)', 50);
      for (const s of spots) {
        if (st === 'nest') {
          c.fillStyle = '#8d6238'; c.beginPath(); c.ellipse(s.x, s.y, 46, 22, 0, 0, 7); c.fill();
          c.fillStyle = '#c99a58'; c.beginPath(); c.ellipse(s.x, s.y - 4, 38, 14, 0, 0, 7); c.fill();
          c.strokeStyle = '#e8c27a'; c.lineWidth = 2; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(s.x + i * 10 - 8, s.y + 10); c.lineTo(s.x + i * 10 + 8, s.y - 12); c.stroke(); }
        } else if (st === 'hive') {
          c.fillStyle = '#c8974f'; rr(c, s.x - 44, s.y - 34, 88, 64, 8); c.fill();
          c.fillStyle = '#f2c14e'; rr(c, s.x - 36, s.y - 26, 72, 48, 5); c.fill();
          c.fillStyle = 'rgba(160,100,20,.35)'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(s.x - 28 + (i % 6) * 11, s.y - 14 + Math.floor(i / 6) * 22, 4, 0, 7); c.fill(); }
        } else if (st === 'vine') {
          c.strokeStyle = '#6d4c33'; c.lineWidth = 5; c.beginPath(); c.moveTo(s.x - 60, s.y + 26); c.lineTo(s.x + 60, s.y + 26); c.stroke();
          E(c, '🌿', s.x - 30, s.y + 8, 34); E(c, '🌿', s.x + 30, s.y + 4, 34);
        } else if (st === 'flower') {
          c.strokeStyle = '#3f8f3f'; c.lineWidth = 5; c.beginPath(); c.moveTo(s.x, s.y + 40); c.lineTo(s.x, s.y); c.stroke();
          const cols = ['#f48fb1', '#ffd54f', '#ce93d8', '#ef5350', '#90caf9'];
          c.fillStyle = cols[(s.x + s.y) % 5]; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.arc(s.x + Math.cos(a) * 16, s.y - 8 + Math.sin(a) * 16, 12, 0, 7); c.fill(); }
          c.fillStyle = '#fff59d'; c.beginPath(); c.arc(s.x, s.y - 8, 9, 0, 7); c.fill();
        } else if (st === 'grass' || st === 'dirt') {
          c.fillStyle = st === 'dirt' ? '#8a6440' : '#5f9e3a';
          for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(s.x + i * 12 - 5, s.y + 16); c.lineTo(s.x + i * 12, s.y - 18 - Math.abs(i) * -4); c.lineTo(s.x + i * 12 + 5, s.y + 16); c.fill(); }
        }
      }
      for (const o of pops) {
        const pr = o.t / o.life, sc = o.t < 0.15 ? o.t / 0.15 : 1;
        c.strokeStyle = o.bad ? 'rgba(200,60,40,.6)' : 'rgba(255,255,255,.95)'; c.lineWidth = 4;
        c.beginPath(); c.arc(o.x, o.y, o.s * 0.62, -Math.PI / 2, -Math.PI / 2 + (1 - pr) * Math.PI * 2); c.stroke();
        E(c, o.ic, o.x, o.y + Math.sin(k.t * 7 + o.x) * 2, o.s * sc);
        if (p.small && !o.bad && st === 'grass') { c.fillStyle = 'rgba(95,158,58,.55)'; c.fillRect(o.x - 18, o.y + 4, 36, 12); }
      }
      if (stun > 0) E(c, '💫', MW / 2, 30, 40);
      if (!pops.some(o => !o.bad)) idle(k);
    },
    down(x, y) {
      if (stun > 0) return;
      let best = -1, bd = 52;
      pops.forEach((o, i) => { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = i; } });
      if (best < 0) return;
      const o = pops.splice(best, 1)[0];
      if (o.bad) { stun = 0.9; k.shake(); k.float(o.x, o.y, 'Igitt! 😖', '#ffcdd2'); audio.error(); return; }
      if (k.work(1, o.x, o.y)) audio.pop(); else k.float(o.x, o.y, k.why() || 'Moment…', '#fff');
    },
  };
}

// ════════════════════════════════════════════════════════════
//  2  Auffangen
// ════════════════════════════════════════════════════════════
function catchM(k: K, p: P): Mech {
  let items: { x: number; y: number; vy: number; ic: string; bad: boolean; ph: number; x0: number }[] = [];
  let bx = MW / 2, spawnT = 0.4;
  const bads: string[] = p.bad || ['🍂'];
  return {
    dbg: () => ({ items, bx }),
    update(dt) {
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = rnd(0.6, 1.0);
        const bad = Math.random() < 0.25;
        if (bad || items.filter(i => !i.bad).length < Math.min(2, k.avail())) {
          const x0 = rnd(50, MW - 50);
          items.push({ x: x0, x0, y: 10, vy: p.drift ? rnd(105, 135) : rnd(140, 190), ic: bad ? pickOne(bads) : k.tok(p.item || '$out'), bad, ph: rnd(0, 6) });
        }
      }
      for (const it of items) {
        it.y += it.vy * dt;
        if (p.drift) it.x = it.x0 + Math.sin(k.t * 1.8 + it.ph) * 40;
        if (it.y > MH - 70 && it.y < MH - 40 && Math.abs(it.x - bx) < 58) {
          it.y = 9999;
          if (it.bad) { k.shake(); k.float(bx, MH - 100, 'Falsch gefangen!', '#ffcdd2'); audio.error(); k.work(-0.4, bx, MH - 100); }
          else if (k.work(1, bx, MH - 100)) audio.pop(); else k.float(bx, MH - 100, k.why(), '#fff');
        }
      }
      items = items.filter(i => i.y < MH + 30);
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#bfe8ff', '#d9f2c4']) as [string, string]));
      c.fillStyle = 'rgba(255,255,255,.6)';
      for (let i = 0; i < 4; i++) { const x = (i * 130 + k.t * 12) % (MW + 120) - 60; c.beginPath(); c.ellipse(x, 40 + i * 26, 44, 14, 0, 0, 7); c.fill(); }
      if (p.water) { c.fillStyle = '#4aa8d8'; c.fillRect(0, MH - 60, MW, 60); }
      for (const it of items) E(c, it.ic, it.x, it.y, 44);
      c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.ellipse(bx, MH - 26, 52, 10, 0, 0, 7); c.fill();
      E(c, p.basket || '🧺', bx, MH - 58, 86);
      if (!items.some(i => !i.bad)) idle(k, MH / 2 - 40);
    },
    down(x) { bx = Math.max(50, Math.min(MW - 50, x)); },
    move(x) { bx = Math.max(50, Math.min(MW - 50, x)); },
  };
}

// ════════════════════════════════════════════════════════════
//  3  Bürsten / Scheren / Waschen / Kneten
// ════════════════════════════════════════════════════════════
function scrub(k: K, p: P): Mech {
  const cx = MW / 2, cy = 200;
  let patches: { x: number; y: number; r: number; a: number }[] = [];
  let wait = 0, px = -99, py = -99, held = false;
  const fresh = () => { patches = Array.from({ length: 18 }, () => { const a = rnd(0, 6.28), d = Math.sqrt(Math.random()) * 105; return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.85, r: rnd(18, 27), a: 1 }; }); };
  fresh();
  const rub = (x: number, y: number) => {
    if (wait > 0 || !k.can()) return;
    let any = false;
    for (const pt of patches) if (pt.a > 0 && near(pt.x, pt.y, x, y, pt.r + 22)) { pt.a -= 0.34; any = true; }
    if (any && Math.random() < 0.3) audio.plant();
    if (patches.every(pt => pt.a <= 0)) {
      if (k.work(1, cx, cy - 60)) { audio.coin(); wait = 0.45; }
    }
  };
  return {
    dbg: () => ({ left: patches.filter(pt => pt.a > 0).length, wait }),
    update(dt) { if (wait > 0) { wait -= dt; if (wait <= 0) fresh(); } },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#f4e7cf', '#e2cba3']) as [string, string]));
      c.fillStyle = 'rgba(0,0,0,.12)'; c.beginPath(); c.ellipse(cx, cy + 120, 120, 22, 0, 0, 7); c.fill();
      if (p.board) { c.fillStyle = p.board; rr(c, cx - 150, cy - 110, 300, 230, 30); c.fill(); }
      const ok = k.can() || wait > 0;
      E(c, k.tok(p.obj || '$out'), cx, cy, 190, ok ? 1 : 0.45);
      if (ok && wait <= 0) for (const pt of patches) {
        if (pt.a <= 0) continue;
        c.globalAlpha = Math.max(0, pt.a);
        c.fillStyle = p.patch || '#8d6e63';
        c.beginPath(); c.arc(pt.x, pt.y, pt.r, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(pt.x - pt.r * 0.3, pt.y - pt.r * 0.3, pt.r * 0.4, 0, 7); c.fill();
        c.globalAlpha = 1;
      }
      if (wait > 0) { E(c, '✨', cx - 70, cy - 70, 44); E(c, '✨', cx + 80, cy + 30, 36); }
      if (held) E(c, p.tool || '🧽', px + 16, py - 22, 54);
      const left = patches.filter(pt => pt.a > 0).length;
      if (ok) progressBar(c, 1 - left / patches.length); else idle(k, MH - 60);
    },
    down(x, y) { held = true; px = x; py = y; rub(x, y); },
    move(x, y) { if (!held) return; const steps = Math.ceil(Math.hypot(x - px, y - py) / 12); for (let i = 1; i <= steps; i++) rub(px + (x - px) * i / steps, py + (y - py) * i / steps); px = x; py = y; },
    up() { held = false; },
  };
}

// ════════════════════════════════════════════════════════════
//  4  Kurbeln / Mahlen / Pressen
// ════════════════════════════════════════════════════════════
function crank(k: K, p: P): Mech {
  let speed = 0, prog = 0, ang = 0, lastA: number | null = null, warn = 0;
  const cx = MW / 2, cy = 250;
  const G0 = 0.42, G1 = 0.8, RED = 0.92;
  return {
    dbg: () => ({ speed, prog }),
    update(dt) {
      speed = Math.max(0, speed - dt * (0.22 + speed * 0.25));
      ang += speed * dt * 7;
      if (!k.can()) return;
      if (speed >= G0 && speed <= G1) prog += dt / 2.6;
      else if (speed > RED) { prog = Math.max(0, prog - dt / 4); warn += dt; if (warn > 0.7) { warn = 0; k.float(cx, 120, 'Zu schnell! 🔥', '#ffcdd2'); } }
      if (prog >= 1) { if (k.work(1, cx, cy - 80)) { prog = 0; audio.coin(); } else prog = 1; }
    },
    draw() {
      const c = k.ctx, st = p.style || 'stone';
      ground(c, ...((p.bg || ['#f3e2c4', '#d9bf94']) as [string, string]));
      // Tacho
      c.lineWidth = 18; c.lineCap = 'butt';
      const arc = (a0: number, a1: number, col: string) => { c.strokeStyle = col; c.beginPath(); c.arc(cx, 92, 72, Math.PI + a0 * Math.PI, Math.PI + a1 * Math.PI); c.stroke(); };
      arc(0, G0 / 1.25, '#b0bec5'); arc(G0 / 1.25, G1 / 1.25, '#66bb6a'); arc(G1 / 1.25, RED / 1.25, '#ffca28'); arc(RED / 1.25, 1, '#e53935');
      const na = Math.PI + Math.min(1, speed / 1.25) * Math.PI;
      c.strokeStyle = '#3e2723'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx, 92); c.lineTo(cx + Math.cos(na) * 66, 92 + Math.sin(na) * 66); c.stroke();
      c.fillStyle = '#3e2723'; c.beginPath(); c.arc(cx, 92, 8, 0, 7); c.fill();
      txt(c, speed > RED ? 'Zu schnell!' : speed >= G0 && speed <= G1 ? 'Genau richtig!' : 'Schneller!', cx, 112, 13);
      // Maschine
      c.save(); c.translate(cx, cy);
      if (st === 'press' || st === 'churn') {
        const off = Math.sin(ang * 1.4) * 26;
        if (st === 'press') {
          c.fillStyle = '#7b5130'; c.fillRect(-110, -110, 22, 200); c.fillRect(88, -110, 22, 200); c.fillRect(-110, -120, 220, 22);
          c.fillStyle = '#9e9e9e'; c.fillRect(-6, -100, 12, 60 + off);
          c.fillStyle = '#8d6238'; rr(c, -70, -44 + off, 140, 24, 6); c.fill();
          c.fillStyle = '#a1764a'; rr(c, -80, 20, 160, 70, 10); c.fill();
          E(c, k.tok(p.prop || '$main'), 0, 40, 46);
        } else {
          c.fillStyle = '#c8974f'; c.beginPath(); c.moveTo(-60, -60); c.lineTo(60, -60); c.lineTo(75, 90); c.lineTo(-75, 90); c.closePath(); c.fill();
          c.strokeStyle = '#7b5130'; c.lineWidth = 6; for (const yy of [-30, 30, 75]) { c.beginPath(); c.moveTo(-70, yy); c.lineTo(70, yy); c.stroke(); }
          c.fillStyle = '#8d6238'; c.fillRect(-5, -140 + off, 10, 90);
          c.fillStyle = '#6d4c33'; rr(c, -30, -150 + off, 60, 16, 8); c.fill();
        }
      } else if (st === 'blender') {
        c.fillStyle = 'rgba(220,240,255,.7)'; c.beginPath(); c.moveTo(-60, -110); c.lineTo(60, -110); c.lineTo(45, 70); c.lineTo(-45, 70); c.closePath(); c.fill();
        c.fillStyle = p.color || '#ffb74d'; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(-52, -40); c.lineTo(52, -40); c.lineTo(45, 70); c.lineTo(-45, 70); c.closePath(); c.fill(); c.globalAlpha = 1;
        for (let i = 0; i < 5; i++) { const a = ang * 2 + i * 1.25; E(c, k.tok(i % 2 ? '$main' : '$in2'), Math.cos(a) * 30, 10 + Math.sin(a) * 18, 30); }
        c.fillStyle = '#546e7a'; rr(c, -70, 70, 140, 50, 12); c.fill();
      } else {
        const col: Record<string, [string, string]> = { stone: ['#d7d2c8', '#8f897f'], wheel: ['#c8974f', '#7b5130'], spin: ['#d7a86e', '#8d5a2b'], drum: ['#cfd8dc', '#78909c'], grinder: ['#a1887f', '#4e342e'] };
        const [a1, a2] = col[st] || col.stone;
        c.rotate(ang);
        const g = c.createRadialGradient(-30, -30, 10, 0, 0, 120); g.addColorStop(0, a1); g.addColorStop(1, a2);
        c.fillStyle = g; c.beginPath(); c.arc(0, 0, 112, 0, 7); c.fill();
        c.strokeStyle = 'rgba(50,30,15,.45)'; c.lineWidth = st === 'stone' ? 3 : 9;
        const n = st === 'stone' ? 12 : st === 'spin' ? 10 : 6;
        for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n; c.beginPath(); c.moveTo(Math.cos(a) * 22, Math.sin(a) * 22); c.lineTo(Math.cos(a + (st === 'stone' ? 0.4 : 0)) * 104, Math.sin(a + (st === 'stone' ? 0.4 : 0)) * 104); c.stroke(); }
        if (st !== 'stone') { c.strokeStyle = a2; c.lineWidth = 12; c.beginPath(); c.arc(0, 0, 106, 0, 7); c.stroke(); }
        c.fillStyle = '#5d4037'; c.beginPath(); c.arc(0, 0, 22, 0, 7); c.fill();
        c.fillStyle = '#8d6e4a'; rr(c, 70, -12, 60, 24, 10); c.fill();
      }
      c.restore();
      if (st !== 'press' && st !== 'blender') E(c, k.tok(p.prop || '$main'), 50, 170, 46);
      E(c, k.tok('$out'), MW - 50, cy + 90, 46, 0.4 + prog * 0.6);
      if (k.can()) progressBar(c, prog); else idle(k, MH - 30);
    },
    down(x, y) { speed = Math.min(1.25, speed + 0.1); audio.plant(); lastA = Math.atan2(y - cy, x - cx); },
    move(x, y) {
      if (lastA === null) return;
      const a = Math.atan2(y - cy, x - cx);
      let d = a - lastA; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      speed = Math.min(1.25, speed + Math.abs(d) * 0.09); lastA = a;
    },
    up() { lastA = null; },
  };
}

// ════════════════════════════════════════════════════════════
//  5  Temperatur halten (Feuer / Kühlen)
// ════════════════════════════════════════════════════════════
function heat(k: K, p: P): Mech {
  const cool = !!p.cool;
  let T = 0.3, prog = 0, warn = 0, puff = 0;
  const w = p.narrow ? 0.16 : 0.24;
  const center = () => 0.55 + Math.sin(k.t * 0.45) * 0.2;
  return {
    dbg: () => ({ T, c: center(), w }),
    update(dt) {
      T += (cool ? 1 : -1) * dt * 0.11; T = Math.max(0, Math.min(1, T));
      puff = Math.max(0, puff - dt);
      if (!k.can()) return;
      const c0 = center();
      if (Math.abs(T - c0) <= w / 2) prog += dt / 2.8;
      else if (cool ? T > c0 + w / 2 + 0.12 : T > c0 + w / 2 + 0.12) { prog = Math.max(0, prog - dt / 6); warn += dt; if (warn > 0.9) { warn = 0; k.float(MW / 2, 80, cool ? 'Zu warm! 🥵' : 'Zu heiß! 🔥', '#ffcdd2'); } }
      if (prog >= 1) { if (k.work(1, MW / 2, 120)) { prog = 0; audio.coin(); } else prog = 1; }
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || (cool ? ['#e3f2fd', '#b3d9f2'] : ['#4e342e', '#2b1d17'])) as [string, string]));
      // Thermometer
      const tx = 52, ty = 40, th = 300;
      c.fillStyle = '#eceff1'; rr(c, tx - 16, ty, 32, th, 16); c.fill();
      const c0 = center();
      c.fillStyle = '#81c784'; c.fillRect(tx - 12, ty + th * (1 - c0 - w / 2), 24, th * w);
      c.fillStyle = cool ? '#42a5f5' : '#ef5350'; rr(c, tx - 7, ty + th * (1 - T), 14, th * T, 7); c.fill();
      c.fillStyle = cool ? '#42a5f5' : '#ef5350'; c.beginPath(); c.arc(tx, ty + th + 12, 20, 0, 7); c.fill();
      c.strokeStyle = '#263238'; c.lineWidth = 3; c.beginPath(); c.moveTo(tx - 22, ty + th * (1 - T)); c.lineTo(tx + 22, ty + th * (1 - T)); c.stroke();
      // Gefäß
      const vx = 250, vy = 210, v = p.vessel || 'pot';
      if (!cool) {
        for (let i = 0; i < 5; i++) { const fx = vx - 70 + i * 35, s = 26 + T * 34 + Math.sin(k.t * 9 + i) * 5; E(c, '🔥', fx, vy + 118 - s * 0.2, s); }
      }
      if (v === 'still') {
        c.fillStyle = '#d08a4a'; c.beginPath(); c.arc(vx, vy, 80, 0, 7); c.fill();
        c.strokeStyle = '#b06a2a'; c.lineWidth = 10; c.beginPath(); c.moveTo(vx + 40, vy - 70); c.quadraticCurveTo(vx + 120, vy - 140, vx + 150, vy - 30); c.stroke();
        E(c, '💧', vx + 150, vy - 5 + (k.t * 40) % 30, 26);
      } else if (v === 'smoke' || v === 'furnace') {
        c.fillStyle = v === 'furnace' ? '#8d6e63' : '#5d4037'; rr(c, vx - 100, vy - 110, 200, 210, 16); c.fill();
        c.fillStyle = '#2b1d17'; rr(c, vx - 70, vy - 80, 140, 130, 10); c.fill();
        c.fillStyle = `rgba(255,150,50,${0.2 + T * 0.6})`; rr(c, vx - 70, vy - 80, 140, 130, 10); c.fill();
        E(c, k.tok(p.item || '$main'), vx, vy - 15, 60);
        if (v === 'smoke') for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(200,200,200,.35)'; c.beginPath(); c.arc(vx - 30 + i * 30, vy - 130 - ((k.t * 30 + i * 20) % 60), 16, 0, 7); c.fill(); }
      } else {
        c.fillStyle = cool ? '#b0bec5' : '#616161'; rr(c, vx - 95, vy - 70, 190, 150, 22); c.fill();
        c.fillStyle = p.color || '#fff8e1'; c.beginPath(); c.ellipse(vx, vy - 66, 88, 20, 0, 0, 7); c.fill();
        E(c, k.tok(p.item || '$main'), vx, vy - 72, 40);
        if (!cool && T > 0.5) for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.arc(vx - 40 + i * 40, vy - 100 - ((k.t * 40 + i * 25) % 50), 10, 0, 7); c.fill(); }
        if (cool) for (let i = 0; i < 4; i++) E(c, '🧊', vx - 70 + i * 46, vy + 96, 34);
      }
      E(c, cool ? '❄️' : '💨', vx, 360, 46 + puff * 30);
      txt(c, cool ? 'Tippen = kühlen' : 'Tippen = Feuer anfachen', vx, 400, 13, cool ? '#37474f' : '#ffe0b2');
      if (k.can()) progressBar(c, prog, MH - 22); else idle(k);
    },
    down() { T = Math.max(0, Math.min(1, T + (cool ? -0.075 : 0.075))); puff = 0.3; audio.plant(); },
  };
}

// ════════════════════════════════════════════════════════════
//  6  Ofen / Räucherkammer / Teezeit
// ════════════════════════════════════════════════════════════
function oven(k: K, p: P): Mech {
  const slots = Array.from({ length: 3 }, () => ({ on: false, d: 0, rate: 0, fx: 0, res: '' }));
  const rect = (i: number) => ({ x: 22 + i * 130, y: 110, w: 116, h: 170 });
  const st = p.style || 'oven';
  const take = (i: number) => {
    const s = slots[i], r = rect(i), d = s.d;
    let q = 0, res = '';
    if (d < 0.7) { res = 'Noch roh!'; q = 0; }
    else if (d < 0.78) { res = 'Fast…'; q = 0.6; }
    else if (d <= 1.0) { res = p.perfect || 'Goldbraun! ✨'; q = 1.25; }
    else if (d <= 1.15) { res = 'Etwas dunkel'; q = 0.8; }
    else { res = p.burnt || 'Verbrannt! 🔥'; q = -1; }
    if (q === 0) { k.float(r.x + r.w / 2, r.y, res, '#ffe0b2'); return; } // roh: bleibt drin
    if (q < 0) { k.lose(); s.on = false; s.res = '💨'; s.fx = 0.9; k.float(r.x + r.w / 2, r.y, res, '#ffcdd2'); audio.error(); return; }
    if (!k.work(q, r.x + r.w / 2, r.y)) { k.float(r.x + r.w / 2, r.y, k.why(), '#fff'); return; }
    s.on = false; s.res = q >= 1.2 ? '✨' : '👍'; s.fx = 0.9;
    k.float(r.x + r.w / 2, r.y - 10, res, q >= 1.2 ? '#fff59d' : '#ffe0b2'); if (q >= 1.2) audio.coin(); else audio.pop();
  };
  return {
    dbg: () => ({ slots, rects: [0, 1, 2].map(rect) }),
    update(dt) {
      for (let i = 0; i < 3; i++) {
        const s = slots[i]; s.fx = Math.max(0, s.fx - dt);
        if (!s.on) continue;
        s.d += s.rate * dt;
        if (s.d > 1.3) take(i);
      }
    },
    draw() {
      const c = k.ctx;
      const bgs: Record<string, [string, string]> = { oven: ['#6d4c41', '#3e2723'], smoke: ['#5d5148', '#2e2622'], roast: ['#795548', '#3e2723'], tea: ['#f1e3c8', '#d7c09a'], grill: ['#4e342e', '#2b1d17'] };
      ground(c, ...(bgs[st] || bgs.oven));
      const light = st === 'tea';
      c.fillStyle = light ? '#c8a06a' : '#2b1d17'; rr(c, 12, 80, MW - 24, 230, 20); c.fill();
      if (!light) { const g = c.createRadialGradient(MW / 2, 300, 10, MW / 2, 300, 240); g.addColorStop(0, 'rgba(255,140,40,.45)'); g.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = g; c.fillRect(12, 80, MW - 24, 230); }
      const used = slots.filter(s => s.on).length;
      for (let i = 0; i < 3; i++) {
        const s = slots[i], r = rect(i);
        c.fillStyle = light ? '#efe0c2' : '#3e2b22'; rr(c, r.x, r.y, r.w, r.h, 14); c.fill();
        if (s.on) {
          const d = s.d;
          if (light) { c.fillStyle = `rgb(${Math.round(240 - d * 90)},${Math.round(230 - d * 110)},${Math.round(160 - d * 120)})`; c.beginPath(); c.ellipse(r.x + r.w / 2, r.y + 80, 44, 30, 0, 0, 7); c.fill(); E(c, '🍵', r.x + r.w / 2, r.y + 72, 58); }
          else {
            const col = d < 0.75 ? '#f5deb3' : d <= 1 ? '#e0a050' : d <= 1.15 ? '#a0522d' : '#3e2723';
            c.fillStyle = '#9e9e9e'; rr(c, r.x + 8, r.y + 104, r.w - 16, 10, 5); c.fill();
            c.fillStyle = col; rr(c, r.x + 16, r.y + 74, r.w - 32, 32, 12); c.fill();
            E(c, k.tok(p.item || '$out'), r.x + r.w / 2, r.y + 70, 52, d > 1.15 ? 0.4 : 1);
            if (d > 1.0) { c.fillStyle = `rgba(90,90,90,${Math.min(0.6, (d - 1) * 3)})`; c.beginPath(); c.arc(r.x + r.w / 2, r.y + 30 - (k.t * 30) % 30, 14, 0, 7); c.fill(); }
          }
          c.fillStyle = '#1b1210'; rr(c, r.x + 8, r.y + 134, r.w - 16, 18, 9); c.fill();
          const zx = (v: number) => r.x + 10 + (r.w - 20) * Math.min(1, v / 1.3);
          c.fillStyle = '#ffd54f'; c.fillRect(zx(0.78), r.y + 136, zx(1.0) - zx(0.78), 14);
          c.fillStyle = '#a0522d'; c.fillRect(zx(1.0), r.y + 136, zx(1.15) - zx(1.0), 14);
          c.fillStyle = '#fff'; c.fillRect(zx(d) - 2, r.y + 132, 4, 22);
          if (d >= 0.78 && d <= 1) { c.strokeStyle = `rgba(255,215,64,${0.55 + 0.45 * Math.sin(k.t * 10)})`; c.lineWidth = 4; rr(c, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 16); c.stroke(); }
        } else {
          if (s.fx > 0) E(c, s.res, r.x + r.w / 2, r.y + 70, 46);
          else if (k.avail() > used) { txt(c, '＋', r.x + r.w / 2, r.y + 70, 40, light ? '#8d6e4a' : '#ffe0b2'); txt(c, 'befüllen', r.x + r.w / 2, r.y + 112, 13, light ? '#8d6e4a' : '#ffe0b2'); }
        }
      }
      if (!k.can() && !used) idle(k, 370);
      else txt(c, p.label || 'Goldener Bereich = perfekt', MW / 2, 350, 14, light ? '#5d3a1d' : '#ffe0b2');
    },
    down(x, y) {
      for (let i = 0; i < 3; i++) {
        const r = rect(i);
        if (x < r.x || x > r.x + r.w || y < r.y - 10 || y > r.y + r.h + 10) continue;
        const s = slots[i];
        if (s.on) take(i);
        else if (k.avail() > slots.filter(z => z.on).length) { s.on = true; s.d = 0; s.rate = 1 / rnd(3.6, 5.2); audio.plant(); }
        else k.float(r.x + r.w / 2, r.y + 40, k.why() || 'Nichts mehr da', '#fff');
      }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  7  Fließband sortieren
// ════════════════════════════════════════════════════════════
function sort(k: K, p: P): Mech {
  const keep = (p.mode || 'keep') === 'keep';
  let belt: { x: number; ic: string; good: boolean; gone: boolean; y: number }[] = [];
  let spawnT = 0.3;
  const goods = () => [...new Set((p.good || ['$out']).flatMap((t: string) => t === '$in' ? k.ins() : [k.tok(t)]).filter(Boolean) as string[])];
  const bads: string[] = p.bad || ['🪨', '🍂', '🐛'];
  const Y = [170, 290];
  return {
    dbg: () => ({ belt, keep }),
    update(dt) {
      spawnT -= dt;
      const sp = keep ? 92 : 115;
      if (spawnT <= 0) {
        spawnT = rnd(0.55, 0.9);
        const bad = Math.random() < (keep ? 0.42 : 0.35);
        const onBelt = belt.filter(b => !b.gone && b.good).length;
        if (bad || onBelt < Math.min(3, k.avail())) belt.push({ x: -30, ic: bad ? pickOne(bads) : pickOne(goods()), good: !bad, gone: false, y: pickOne(Y) });
      }
      for (const b of belt) {
        b.x += sp * dt;
        if (!b.gone && b.x > (keep ? MW + 10 : MW - 50)) {
          b.gone = true;
          if (!keep) {
            if (b.good) { if (k.work(1, MW - 40, b.y)) audio.pop(); }
            else { k.work(-0.5, MW - 40, b.y); k.float(MW - 60, b.y - 30, 'Schmutz durchgerutscht!', '#ffcdd2'); audio.error(); }
          }
        }
      }
      belt = belt.filter(b => b.x < MW + 40);
    },
    draw() {
      const c = k.ctx;
      ground(c, '#e8eef2', '#c9d6de');
      txt(c, keep ? 'Richtig – antippen:' : 'Aussortieren – antippen:', MW / 2, 30, 14, '#37474f');
      const show = keep ? goods().slice(0, 4) : bads.slice(0, 4);
      show.forEach((ic, i) => E(c, ic, MW / 2 - (show.length - 1) * 26 + i * 52, 70, 38));
      for (const y of Y) {
        c.fillStyle = '#455a64'; rr(c, -10, y - 36, MW + 20, 72, 12); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 3;
        for (let x = -40; x < MW + 40; x += 40) { const xx = x + ((k.t * (keep ? 92 : 115)) % 40); c.beginPath(); c.moveTo(xx, y - 32); c.lineTo(xx - 12, y + 32); c.stroke(); }
      }
      for (const b of belt) if (!b.gone) E(c, b.ic, b.x, b.y, 50);
      c.fillStyle = '#c69c6d'; rr(c, MW - 70, 380, 70, 50, 10); c.fill(); E(c, '📦', MW - 36, 400, 34);
      if (!k.can() && !belt.some(b => !b.gone && b.good)) idle(k, 400);
    },
    down(x, y) {
      let best: typeof belt[number] | null = null, bd = 46;
      for (const b of belt) { if (b.gone) continue; const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }
      if (!best) return;
      if (keep) {
        if (best.good) { if (k.work(1, best.x, best.y)) { best.gone = true; audio.pop(); } else k.float(best.x, best.y, k.why(), '#fff'); }
        else { best.gone = true; k.work(-0.4, best.x, best.y); k.shake(); k.float(best.x, best.y, 'Falsch! ✖', '#ffcdd2'); audio.error(); }
      } else {
        best.gone = true;
        if (!best.good) { k.float(best.x, best.y, 'Raus damit! 👍', '#c8e6c9'); audio.pop(); }
        else { k.float(best.x, best.y, 'Ups, das war gut!', '#ffcdd2'); audio.error(); }
      }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  8  Verpacken (Kiste unter der Rutsche)
// ════════════════════════════════════════════════════════════
function pack(k: K, p: P): Mech {
  const per = p.per || 6;
  let bx = 80, dir = 1, fill = 0, leaving = 0;
  let drops: { x: number; y: number; vy: number; done: boolean }[] = [];
  const BY = 340, BW = 120;
  const boxCol: Record<string, [string, string]> = { carton: ['#e9cfa3', '#a0784f'], basket: ['#c8974f', '#7b5130'], sack: ['#e6d3a8', '#9c7a4a'], bag: ['#f5e6c8', '#a1887f'], cooler: ['#e3f2fd', '#64b5f6'], box: ['#d7b899', '#8d6238'], nest: ['#c9a06a', '#7b5130'], chest: ['#a1662f', '#f2c14e'], paper: ['#f1e3c8', '#bca37f'], gift: ['#f8bbd0', '#c2185b'] };
  return {
    dbg: () => ({ bx, drops: drops.length }),
    update(dt) {
      if (leaving > 0) { leaving -= dt; bx += 380 * dt; if (leaving <= 0) { bx = -70; fill = 0; dir = 1; } }
      else { bx += dir * (115 + fill * 6) * dt; if (bx > MW - 70) dir = -1; if (bx < 70 && fill > 0) dir = 1; if (bx < 70 && fill === 0) bx = Math.max(bx, -70), dir = 1; }
      for (const d of drops) {
        if (d.done) continue;
        d.vy += 900 * dt; d.y += d.vy * dt;
        if (d.y >= BY - 10) {
          d.done = true;
          if (leaving <= 0 && Math.abs(bx - d.x) < BW / 2 - 8) {
            if (k.work(1, d.x, BY - 40)) { fill++; audio.pop(); if (fill >= per) { leaving = 0.8; audio.coin(); k.float(bx, BY - 70, 'Voll! 📦', '#fff59d'); } }
            else k.float(d.x, BY - 40, k.why(), '#fff');
          } else { k.float(d.x, BY - 30, 'Daneben!', '#ffcdd2'); audio.error(); }
        }
      }
      drops = drops.filter(d => !d.done);
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#f3e5c8', '#dcc39a']) as [string, string]));
      // Rutsche
      c.fillStyle = '#90a4ae'; c.beginPath(); c.moveTo(MW / 2 - 50, 40); c.lineTo(MW / 2 + 50, 40); c.lineTo(MW / 2 + 22, 130); c.lineTo(MW / 2 - 22, 130); c.closePath(); c.fill();
      const n = k.avail() - drops.length;
      for (let i = 0; i < Math.min(5, Math.max(0, n)); i++) E(c, k.tok(p.item || '$out'), MW / 2 - 34 + (i % 3) * 34, 60 + Math.floor(i / 3) * 30, 32);
      c.strokeStyle = 'rgba(0,0,0,.2)'; c.setLineDash([6, 6]); c.lineWidth = 2; c.beginPath(); c.moveTo(MW / 2, 140); c.lineTo(MW / 2, BY - 30); c.stroke(); c.setLineDash([]);
      for (const d of drops) E(c, k.tok(p.item || '$out'), d.x, d.y, 40);
      // Band
      c.fillStyle = '#607d8b'; rr(c, -10, BY + 40, MW + 20, 26, 10); c.fill();
      // Kiste
      const [a, b] = boxCol[p.box || 'carton'] || boxCol.carton;
      c.fillStyle = a; rr(c, bx - BW / 2, BY - 30, BW, 70, 10); c.fill();
      c.strokeStyle = b; c.lineWidth = 3; c.stroke();
      c.fillStyle = b; c.fillRect(bx - BW / 2, BY - 18, BW, 5);
      const cols = per > 8 ? 6 : per > 4 ? 3 : per;
      for (let i = 0; i < per; i++) {
        const cx = bx - BW / 2 + 14 + (i % cols) * ((BW - 28) / Math.max(1, cols - 1 || 1)), cy = BY + 2 + Math.floor(i / cols) * 22;
        if (i < fill) E(c, k.tok(p.item || '$out'), cols === 1 ? bx : cx, cy, per > 8 ? 18 : 24);
      }
      if (Math.abs(bx - MW / 2) < BW / 2 - 8 && leaving <= 0) { c.strokeStyle = `rgba(76,175,80,${0.5 + 0.5 * Math.sin(k.t * 12)})`; c.lineWidth = 4; rr(c, bx - BW / 2 - 4, BY - 34, BW + 8, 78, 12); c.stroke(); }
      txt(c, `${fill} / ${per}`, bx, BY + 54, 14, '#fff');
      if (!k.can() && !drops.length) idle(k, 200); else txt(c, '👆 Tippen = fallen lassen', MW / 2, MH - 12, 13, '#6d4c33');
    },
    down() {
      if (drops.length >= 2) return;
      if (k.avail() - drops.length <= 0) { k.float(MW / 2, 150, k.why() || 'Nichts mehr da', '#fff'); return; }
      drops.push({ x: MW / 2, y: 135, vy: 0, done: false }); audio.click();
    },
  };
}

// ════════════════════════════════════════════════════════════
//  9  Abfüllen (gedrückt halten)
// ════════════════════════════════════════════════════════════
function pour(k: K, p: P): Mech {
  let fill = 0, holding = false, slide = 0, spill = 0, res = '';
  const cont = p.cont || 'jar', col = p.color || '#ffb74d';
  const LO = 0.72, HI = 0.94;
  const shape = (c: CanvasRenderingContext2D, x: number, y: number) => {
    c.beginPath();
    if (cont === 'bottle') { c.moveTo(x - 14, y - 150); c.lineTo(x + 14, y - 150); c.lineTo(x + 14, y - 110); c.quadraticCurveTo(x + 45, y - 95, x + 45, y - 60); c.lineTo(x + 45, y); c.lineTo(x - 45, y); c.lineTo(x - 45, y - 60); c.quadraticCurveTo(x - 45, y - 95, x - 14, y - 110); c.closePath(); }
    else if (cont === 'glass') { c.moveTo(x - 50, y - 140); c.lineTo(x + 50, y - 140); c.lineTo(x + 34, y); c.lineTo(x - 34, y); c.closePath(); }
    else if (cont === 'cup') { c.moveTo(x - 55, y - 100); c.lineTo(x + 55, y - 100); c.quadraticCurveTo(x + 50, y, x, y); c.quadraticCurveTo(x - 50, y, x - 55, y - 100); }
    else if (cont === 'vat') { c.moveTo(x - 90, y - 110); c.lineTo(x + 90, y - 110); c.lineTo(x + 75, y); c.lineTo(x - 75, y); c.closePath(); }
    else if (cont === 'mold') { for (let i = 0; i < 3; i++) { c.moveTo(x - 90 + i * 64 + 26, y - 70); c.arc(x - 90 + i * 64 + 26, y - 70, 26, Math.PI, 0, true); } c.rect(x - 96, y - 72, 0.1, 0.1); }
    else { c.moveTo(x - 50, y - 130); c.lineTo(x + 50, y - 130); c.lineTo(x + 50, y); c.lineTo(x - 50, y); c.closePath(); }
  };
  const height = cont === 'bottle' ? 150 : cont === 'glass' ? 140 : cont === 'cup' ? 100 : cont === 'vat' ? 110 : cont === 'mold' ? 96 : 130;
  return {
    dbg: () => ({ fill, slide }),
    update(dt) {
      spill = Math.max(0, spill - dt);
      if (slide > 0) { slide -= dt; if (slide <= 0) { fill = 0; res = ''; } return; }
      if (holding && k.can()) {
        fill += dt * (0.32 + fill * 0.25);
        if (fill > 1.02) { holding = false; spill = 0.9; fill = 0; k.shake(); k.float(MW / 2, 140, 'Übergelaufen! 💦', '#ffcdd2'); audio.error(); }
      }
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#fdf3e1', '#eedbb8']) as [string, string]));
      const x = MW / 2 + (slide > 0 ? (0.5 - slide) * 900 : 0), y = 360;
      // Kanne
      c.save(); c.translate(MW / 2 + 70, 60); c.rotate(holding ? -0.9 : -0.3);
      c.fillStyle = p.pitcher || '#b0bec5'; rr(c, -40, -30, 80, 70, 14); c.fill(); c.fillStyle = '#90a4ae'; c.fillRect(-52, -24, 16, 10);
      c.restore();
      if (holding && k.can()) { c.fillStyle = col; c.fillRect(MW / 2 + 12, 50, 10, y - 50 - fill * height); }
      // Behälter
      c.save(); shape(c, x, y); c.clip();
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x - 100, y - 200, 200, 210);
      c.fillStyle = col; c.fillRect(x - 100, y - fill * height, 200, fill * height + 4);
      if (cont === 'vat') E(c, k.tok(p.item || '$main'), x, y - 50, 60);
      c.restore();
      c.strokeStyle = '#5d4037'; c.lineWidth = 4; shape(c, x, y); c.stroke();
      if (cont === 'jar') { c.fillStyle = '#c9a227'; rr(c, x - 54, y - 146, 108, 18, 6); c.fill(); }
      // Zielbereich
      c.fillStyle = 'rgba(76,175,80,.35)'; c.fillRect(x - 110, y - HI * height, 220, (HI - LO) * height);
      c.strokeStyle = '#4caf50'; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(x - 110, y - HI * height); c.lineTo(x + 110, y - HI * height); c.moveTo(x - 110, y - LO * height); c.lineTo(x + 110, y - LO * height); c.stroke(); c.setLineDash([]);
      if (res) txt(c, res, MW / 2, y + 40, 16, '#5d3a1d');
      if (spill > 0) E(c, '💦', x, y - 60, 70);
      if (!k.can() && slide <= 0) idle(k, 230); else if (!holding && fill === 0) pill(k.ctx, '👆 Gedrückt halten', MW / 2, MH - 20);
    },
    down() { if (slide > 0 || spill > 0) return; if (!k.can()) { k.float(MW / 2, 200, k.why(), '#fff'); return; } holding = true; },
    up() {
      if (!holding) return;
      holding = false;
      if (fill < 0.55) return;
      let q = 0;
      if (fill >= LO && fill <= HI) { q = 1.25; res = 'Perfekt gefüllt! ✨'; }
      else if (fill < LO) { q = 0.8; res = 'Etwas wenig…'; }
      else { q = 0.9; res = 'Randvoll!'; }
      if (k.work(q, MW / 2, 170)) { slide = 0.5; if (q > 1) audio.coin(); else audio.pop(); }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  10  Rühren
// ════════════════════════════════════════════════════════════
function stir(k: K, p: P): Mech {
  const cx = MW / 2, cy = 230;
  let prog = 0, burn = 0, lastA: number | null = null, idleT = 1, ang = 0;
  const floaters = Array.from({ length: 6 }, (_, i) => ({ a: i, r: rnd(25, 80) }));
  return {
    dbg: () => ({ prog, burn }),
    update(dt) {
      idleT += dt;
      if (!k.can()) { burn = Math.max(0, burn - dt * 0.3); return; }
      if (idleT > 0.35) burn += dt * 0.2; else burn = Math.max(0, burn - dt * 0.35);
      if (burn >= 1) { burn = 0; prog = Math.max(0, prog - 0.5); k.shake(); k.float(cx, cy - 120, p.burnt || 'Angebrannt! 😱', '#ffcdd2'); audio.error(); }
      if (prog >= 1) { if (k.work(1, cx, cy - 120)) { prog = 0; audio.coin(); } else prog = 1; }
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#f1e3c8', '#d9c09a']) as [string, string]));
      const pot = p.pot || 'pot';
      if (pot !== 'bowl' && pot !== 'tub') for (let i = 0; i < 5; i++) E(c, '🔥', cx - 80 + i * 40, cy + 145, 30 + Math.sin(k.t * 8 + i) * 4);
      c.fillStyle = pot === 'bowl' ? '#eceff1' : pot === 'tub' ? '#a1887f' : '#546e7a';
      c.beginPath(); c.ellipse(cx, cy + 20, 150, 120, 0, 0, Math.PI); c.fill(); c.fillRect(cx - 150, cy - 20, 300, 40);
      c.fillStyle = pot === 'bowl' ? '#cfd8dc' : '#37474f'; c.beginPath(); c.ellipse(cx, cy - 20, 150, 52, 0, 0, 7); c.fill();
      const burnCol = burn > 0.6 ? `rgba(60,30,10,${(burn - 0.6) * 1.5})` : '';
      c.fillStyle = p.color || '#ffcc80'; c.beginPath(); c.ellipse(cx, cy - 16, 136, 44, 0, 0, 7); c.fill();
      if (burnCol) { c.fillStyle = burnCol; c.beginPath(); c.ellipse(cx, cy - 16, 136, 44, 0, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; c.beginPath(); c.ellipse(cx, cy - 16, 80, 24, ang, 0.3, 2.4); c.stroke();
      const ics = p.float ? (p.float as string[]).map(t => k.tok(t)) : k.ins();
      floaters.forEach((f, i) => E(c, ics[i % ics.length] || k.tok('$main'), cx + Math.cos(ang + f.a) * f.r, cy - 16 + Math.sin(ang + f.a) * f.r * 0.3, 28));
      // Kochlöffel
      const la = ang * 1.2;
      c.strokeStyle = '#a1764a'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + Math.cos(la) * 70, cy - 16 + Math.sin(la) * 22); c.lineTo(cx + Math.cos(la) * 70 + 40, cy - 150); c.stroke();
      // Anbrenn-Anzeige
      c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, 20, 20, 120, 16, 8); c.fill();
      c.fillStyle = burn > 0.6 ? '#e53935' : '#ffa726'; rr(c, 22, 22, 116 * burn, 12, 6); c.fill();
      txt(c, 'Anbrennen', 80, 48, 12, '#5d3a1d');
      if (k.can()) { progressBar(c, prog); if (prog < 0.05 && idleT > 1) pill(c, '🔄 Im Kreis wischen', cx, cy + 110); } else idle(k);
    },
    down(x, y) { lastA = Math.atan2(y - cy, x - cx); },
    move(x, y) {
      if (lastA === null || !k.can()) return;
      const a = Math.atan2(y - cy, x - cx);
      let d = a - lastA; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      lastA = a;
      if (Math.abs(d) > 0.02) { idleT = 0; ang += d; prog += Math.abs(d) / (Math.PI * 2 * 3.5); if (Math.random() < 0.08) audio.plant(); }
    },
    up() { lastA = null; },
  };
}

// ════════════════════════════════════════════════════════════
//  11  Schneiden
// ════════════════════════════════════════════════════════════
function cut(k: K, p: P): Mech {
  const n = p.lines || 3;
  let lines: { x: number; cut: boolean }[] = [];
  let kx = 60, dir = 1, wait = 0, spd = 190;
  const fresh = () => { lines = Array.from({ length: n }, (_, i) => ({ x: MW / 2 - 110 + (220 / (n + 1)) * (i + 1) + rnd(-8, 8), cut: false })); spd = 190; };
  fresh();
  return {
    dbg: () => ({ kx, lines, wait }),
    update(dt) {
      if (wait > 0) { wait -= dt; if (wait <= 0) fresh(); return; }
      kx += dir * spd * dt; if (kx > MW - 50) dir = -1; if (kx < 50) dir = 1;
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#f6ead2', '#e0c89c']) as [string, string]));
      c.fillStyle = p.board || '#c8974f'; rr(c, 40, 150, MW - 80, 200, 26); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 2; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(50, 170 + i * 30); c.lineTo(MW - 50, 175 + i * 30); c.stroke(); }
      const ok = k.can() || wait > 0;
      const ic = k.tok(p.obj || '$main');
      if (wait > 0) {
        for (let i = 0; i <= n; i++) E(c, ic, MW / 2 - 110 + i * (220 / n) + (i - n / 2) * 18, 250, 70);
      } else E(c, ic, MW / 2, 250, 200, ok ? 1 : 0.4);
      if (ok && wait <= 0) for (const l of lines) {
        c.strokeStyle = l.cut ? '#4caf50' : '#fff'; c.lineWidth = l.cut ? 5 : 4; c.setLineDash(l.cut ? [] : [10, 8]);
        c.beginPath(); c.moveTo(l.x, 150); c.lineTo(l.x, 350); c.stroke(); c.setLineDash([]);
      }
      if (ok && wait <= 0) {
        const hit = lines.some(l => !l.cut && Math.abs(l.x - kx) < 12);
        c.save(); c.translate(kx, 110); E(c, p.tool || '🔪', 0, 0, 64); c.restore();
        c.strokeStyle = hit ? '#66bb6a' : 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.beginPath(); c.moveTo(kx, 140); c.lineTo(kx, 150); c.stroke();
        progressBar(c, lines.filter(l => l.cut).length / n);
      } else if (!ok) idle(k, 400);
    },
    down() {
      if (wait > 0 || !k.can()) { if (!k.can()) k.float(MW / 2, 120, k.why(), '#fff'); return; }
      const l = lines.find(z => !z.cut && Math.abs(z.x - kx) < 14);
      if (l) {
        l.cut = true; audio.chop(); spd += 25;
        if (lines.every(z => z.cut)) { if (k.work(1, MW / 2, 160)) { wait = 0.5; audio.coin(); } }
      } else { k.float(kx, 130, 'Daneben!', '#ffcdd2'); audio.error(); spd = Math.max(150, spd - 20); }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  12  Rhythmus (Weben, Nähen, Kerzen ziehen …)
// ════════════════════════════════════════════════════════════
function rhythm(k: K, p: P): Mech {
  const HIT = 340, need = p.hits || 3;
  let notes: { lane: number; y: number; done: boolean }[] = [];
  let spawnT = 0.5, hits = 0, combo = 0, flash = [0, 0, 0];
  const laneX = (l: number) => 80 + l * 130;
  return {
    dbg: () => ({ notes, laneX: [0, 1, 2].map(laneX), HIT }),
    update(dt) {
      for (let i = 0; i < 3; i++) flash[i] = Math.max(0, flash[i] - dt);
      spawnT -= dt;
      if (spawnT <= 0 && k.can()) { spawnT = rnd(0.38, 0.65); notes.push({ lane: Math.floor(Math.random() * 3), y: -20, done: false }); }
      for (const n of notes) { n.y += 210 * dt; if (!n.done && n.y > HIT + 40) { n.done = true; combo = 0; } }
      notes = notes.filter(n => n.y < MH + 30 && !(n.done && n.y < HIT));
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#ede7f6', '#cfc4e6']) as [string, string]));
      for (let l = 0; l < 3; l++) {
        c.fillStyle = flash[l] > 0 ? 'rgba(255,235,59,.4)' : 'rgba(255,255,255,.35)'; rr(c, laneX(l) - 52, 0, 104, MH - 40, 16); c.fill();
        if (p.thread) { c.strokeStyle = p.thread; c.lineWidth = 2; c.beginPath(); c.moveTo(laneX(l), 0); c.lineTo(laneX(l), MH - 40); c.stroke(); }
      }
      c.fillStyle = '#7e57c2'; c.fillRect(20, HIT - 3, MW - 40, 6);
      for (let l = 0; l < 3; l++) { c.strokeStyle = '#7e57c2'; c.lineWidth = 3; c.beginPath(); c.arc(laneX(l), HIT, 30, 0, 7); c.stroke(); }
      for (const n of notes) if (!n.done) E(c, k.tok(p.note || '$out'), laneX(n.lane), n.y, 44);
      E(c, p.tool || '🪡', MW - 30, HIT, 34);
      txt(c, combo >= 3 ? `Kombo ×${combo}` : '', MW / 2, HIT + 50, 16, '#5e35b1');
      if (k.can()) progressBar(c, hits / need); else idle(k);
    },
    down(x) {
      if (!k.can()) { k.float(MW / 2, 200, k.why(), '#fff'); return; }
      const lane = x < 145 ? 0 : x < 275 ? 1 : 2;
      flash[lane] = 0.15;
      let best: typeof notes[number] | null = null, bd = 42;
      for (const n of notes) { if (n.done || n.lane !== lane) continue; const d = Math.abs(n.y - HIT); if (d < bd) { bd = d; best = n; } }
      if (!best) { combo = 0; return; }
      best.done = true; best.y = -999; hits++; combo++; audio.pop();
      if (bd < 14) k.float(laneX(lane), HIT - 40, 'Perfekt!', '#fff59d');
      if (hits >= need) { const q = combo >= need ? 1.25 : 1; if (k.work(q, MW / 2, HIT - 80)) { hits = 0; audio.coin(); } else hits = need; }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  13  Bestellung zusammenstellen
// ════════════════════════════════════════════════════════════
function match(k: K, p: P): Mech {
  let order: string[] = [], got = 0, wait = 0, flashBad = 0;
  const pool = () => { const a = (p.pool || ['$in']).flatMap((t: string) => t === '$in' ? k.ins() : [k.tok(t)]).filter(Boolean) as string[]; return [...new Set(a)].slice(0, 6); };
  const len = p.len || 3;
  const fresh = () => { const pl = pool(); order = Array.from({ length: len }, () => pickOne(pl)); got = 0; };
  const bin = (i: number) => ({ x: 22 + (i % 3) * 130, y: 290 + Math.floor(i / 3) * 74, w: 116, h: 64 });
  fresh();
  return {
    dbg: () => ({ order, got, pool: pool(), bins: pool().map((_, i) => bin(i)) }),
    update(dt) { flashBad = Math.max(0, flashBad - dt); if (wait > 0) { wait -= dt; if (wait <= 0) fresh(); } },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#fff3e0', '#ffe0b2']) as [string, string]));
      // Bestellkarte
      c.fillStyle = '#fffdf6'; rr(c, 40, 16, MW - 80, 96, 16); c.fill(); c.strokeStyle = '#d7b98e'; c.lineWidth = 3; c.stroke();
      txt(c, p.title || 'Bestellung:', 64, 34, 13, '#8d6e4a', 'left');
      order.forEach((ic, i) => {
        const x = MW / 2 - (len - 1) * 40 + i * 80;
        if (i < got) { c.fillStyle = '#c8e6c9'; c.beginPath(); c.arc(x, 72, 28, 0, 7); c.fill(); }
        E(c, ic, x, 72, 42, i < got ? 0.5 : 1);
        if (i === got && wait <= 0) { c.strokeStyle = `rgba(255,160,0,${0.5 + 0.5 * Math.sin(k.t * 8)})`; c.lineWidth = 3; c.beginPath(); c.arc(x, 72, 30, 0, 7); c.stroke(); }
      });
      // Behälter
      const cont = k.tok(p.cont || '$out');
      c.fillStyle = flashBad > 0 ? 'rgba(229,57,53,.25)' : 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(MW / 2, 210, 90, 50, 0, 0, 7); c.fill();
      E(c, cont, MW / 2, 200, wait > 0 ? 100 : 80, k.can() ? 1 : 0.4);
      for (let i = 0; i < got; i++) E(c, order[i], MW / 2 - 40 + i * 30, 160 - i * 6, 28);
      if (wait > 0) E(c, '✨', MW / 2 + 60, 160, 40);
      // Zutaten
      pool().forEach((ic, i) => { const r = bin(i); c.fillStyle = '#fff'; rr(c, r.x, r.y, r.w, r.h, 14); c.fill(); c.strokeStyle = '#e0c9a0'; c.lineWidth = 2; c.stroke(); E(c, ic, r.x + r.w / 2, r.y + r.h / 2, 44); });
      if (!k.can() && wait <= 0) idle(k, 250);
    },
    down(x, y) {
      if (wait > 0) return;
      const pl = pool();
      for (let i = 0; i < pl.length; i++) {
        const r = bin(i);
        if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) continue;
        if (!k.can()) { k.float(MW / 2, 250, k.why(), '#fff'); return; }
        if (pl[i] === order[got]) {
          got++; audio.pop();
          if (got >= len) { if (k.work(1.1, MW / 2, 150)) { wait = 0.55; audio.coin(); k.float(MW / 2, 130, p.done || 'Fertig! 😋', '#fff59d'); } else got = len - 1; }
        } else { flashBad = 0.4; got = 0; k.shake(); k.float(r.x + r.w / 2, r.y, 'Falsche Zutat!', '#ffcdd2'); audio.error(); }
        return;
      }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  14  Reifen / Gären / Wenden
// ════════════════════════════════════════════════════════════
function ferment(k: K, p: P): Mech {
  const vs = Array.from({ length: 4 }, () => ({ on: false, prog: 0, alert: 0, next: rnd(1.5, 3.5), pop: 0 }));
  const rect = (i: number) => ({ x: 40 + (i % 2) * 180, y: 40 + Math.floor(i / 2) * 175, w: 160, h: 155 });
  return {
    dbg: () => ({ vs, rects: [0, 1, 2, 3].map(rect) }),
    update(dt) {
      const used = vs.filter(v => v.on).length;
      let free = k.avail() - used;
      for (const v of vs) {
        v.pop = Math.max(0, v.pop - dt);
        if (!v.on) { if (free > 0) { v.on = true; v.prog = 0; v.next = rnd(1.5, 3.5); free--; } continue; }
        if (v.prog < 1) {
          v.prog = Math.min(1, v.prog + dt / 7);
          if (v.alert > 0) { v.alert -= dt; if (v.alert <= 0) { v.prog = Math.max(0, v.prog - 0.25); v.pop = 0.8; audio.error(); } }
          else { v.next -= dt; if (v.next <= 0) { v.alert = 2.6; v.next = rnd(2.5, 4.5); } }
        }
      }
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#5d4a3a', '#3b2c20']) as [string, string]));
      const vessel = p.vessel || 'barrel';
      vs.forEach((v, i) => {
        const r = rect(i), cx = r.x + r.w / 2, cy = r.y + 70;
        if (vessel === 'wheel') {
          c.fillStyle = v.on ? '#f6d365' : 'rgba(255,255,255,.12)'; c.beginPath(); c.ellipse(cx, cy + 10, 62, 44, 0, 0, 7); c.fill();
          if (v.on) { c.fillStyle = '#e0b440'; c.beginPath(); c.ellipse(cx, cy - 4, 62, 30, 0, 0, 7); c.fill(); }
        } else if (vessel === 'jar') {
          c.fillStyle = v.on ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.15)'; rr(c, cx - 45, cy - 50, 90, 110, 18); c.fill();
          if (v.on) { c.fillStyle = p.color || '#ffcc80'; rr(c, cx - 40, cy - 20 + 30 * (1 - v.prog), 80, 75 - 30 * (1 - v.prog), 14); c.fill(); }
        } else {
          c.fillStyle = v.on ? '#8d5a2b' : 'rgba(141,90,43,.35)'; c.beginPath(); c.ellipse(cx, cy, 58, 62, 0, 0, 7); c.fill();
          c.strokeStyle = '#4e342e'; c.lineWidth = 6; for (const dy of [-34, 34]) { c.beginPath(); c.moveTo(cx - 56, cy + dy); c.lineTo(cx + 56, cy + dy); c.stroke(); }
        }
        if (v.on) {
          if (vessel !== 'jar') E(c, k.tok(p.item || '$main'), cx, cy, 38, 0.85);
          c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, r.x + 14, r.y + 136, r.w - 28, 12, 6); c.fill();
          c.fillStyle = v.prog >= 1 ? '#66bb6a' : '#ffca28'; rr(c, r.x + 16, r.y + 138, (r.w - 32) * v.prog, 8, 4); c.fill();
          if (v.prog >= 1) { E(c, '✅', r.x + r.w - 22, r.y + 16, 34); c.strokeStyle = `rgba(102,187,106,${0.5 + 0.5 * Math.sin(k.t * 8)})`; c.lineWidth = 4; rr(c, r.x, r.y, r.w, r.h, 18); c.stroke(); }
          else if (v.alert > 0) { const s = 40 + (1 - v.alert / 2.6) * 26; E(c, p.alert || '🫧', cx + 40, r.y + 18, s); }
        } else txt(c, 'leer', cx, cy, 14, 'rgba(255,255,255,.5)');
        if (v.pop > 0) E(c, '💥', cx, cy - 20, 60);
      });
      txt(c, p.label || 'Blasen antippen = Gas ablassen', MW / 2, MH - 34, 13, '#ffe0b2');
      if (!vs.some(v => v.on)) idle(k, MH / 2);
    },
    down(x, y) {
      vs.forEach((v, i) => {
        const r = rect(i);
        if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h || !v.on) return;
        if (v.prog >= 1) { if (k.work(1, r.x + r.w / 2, r.y)) { v.on = false; audio.coin(); } else k.float(r.x + r.w / 2, r.y + 40, k.why(), '#fff'); }
        else if (v.alert > 0) { v.alert = 0; audio.pop(); k.float(r.x + r.w / 2, r.y + 20, p.ok || 'Puh! 👍', '#c8e6c9'); }
      });
    },
  };
}

// ════════════════════════════════════════════════════════════
//  15  Melken (abwechselnd links/rechts)
// ════════════════════════════════════════════════════════════
function milk(k: K, p: P): Mech {
  let fill = 0, last = -1, squirt = [0, 0], wait = 0;
  return {
    dbg: () => ({ fill }),
    update(dt) { squirt = squirt.map(s => Math.max(0, s - dt)); if (wait > 0) { wait -= dt; if (wait <= 0) fill = 0; } },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#c9e8a8', '#93c66b']) as [string, string]));
      E(c, k.tok(p.animal || '🐄'), MW / 2, 120, 200);
      for (let s = 0; s < 2; s++) {
        const x = MW / 2 - 40 + s * 80;
        c.fillStyle = '#f8bbd0'; rr(c, x - 10, 200, 20, 40, 10); c.fill();
        if (squirt[s] > 0) { c.strokeStyle = p.color || '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, 240); c.lineTo(MW / 2 + (s ? -6 : 6), 300); c.stroke(); }
        c.fillStyle = last === s ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.6)'; rr(c, s ? MW / 2 + 20 : 20, 300, MW / 2 - 40, 110, 20); c.fill();
        txt(c, s ? 'Rechts 👉' : '👈 Links', s ? MW * 0.75 : MW * 0.25, 390, 15, '#4a3424');
      }
      // Eimer
      const bx = MW / 2, by = 360;
      c.fillStyle = '#b0bec5'; c.beginPath(); c.moveTo(bx - 50, by - 60); c.lineTo(bx + 50, by - 60); c.lineTo(bx + 40, by + 20); c.lineTo(bx - 40, by + 20); c.closePath(); c.fill();
      c.save(); c.beginPath(); c.moveTo(bx - 50, by - 60); c.lineTo(bx + 50, by - 60); c.lineTo(bx + 40, by + 20); c.lineTo(bx - 40, by + 20); c.closePath(); c.clip();
      c.fillStyle = p.color || '#fffdf5'; c.fillRect(bx - 60, by + 20 - 80 * fill, 120, 80 * fill); c.restore();
      c.strokeStyle = '#78909c'; c.lineWidth = 4; c.beginPath(); c.arc(bx, by - 60, 52, Math.PI, 0); c.stroke();
      if (wait > 0) E(c, '✨', bx + 50, by - 70, 40);
      if (!k.can() && wait <= 0) idle(k, 260);
    },
    down(x) {
      if (wait > 0) return;
      if (!k.can()) { k.float(MW / 2, 260, k.why(), '#fff'); return; }
      const s = x < MW / 2 ? 0 : 1;
      squirt[s] = 0.15;
      if (s === last) { k.float(s ? MW * 0.75 : MW * 0.25, 290, 'Abwechseln!', '#fff'); return; }
      last = s; fill += 0.11; audio.plant();
      if (fill >= 1) { if (k.work(1, MW / 2, 280)) { wait = 0.45; audio.coin(); } else fill = 1; }
    },
  };
}

// ════════════════════════════════════════════════════════════
//  16  Ausliefern
// ════════════════════════════════════════════════════════════
function deliver(k: K, p: P): Mech {
  const cap = p.cap || 4;
  let load = 0, away = 0, idleT = 0;
  let fly: { t: number }[] = [];
  return {
    dbg: () => ({ load, away }),
    update(dt) {
      if (away > 0) { away -= dt; if (away <= 0) load = 0; return; }
      idleT += dt;
      if (load > 0 && idleT > 3.5 && k.avail() === 0) { away = 2.4; audio.coin(); }
      fly = fly.filter(f => (f.t += dt) < 0.4);
    },
    draw() {
      const c = k.ctx;
      ground(c, ...((p.bg || ['#cde8f6', '#a7d48a']) as [string, string]));
      c.fillStyle = '#bdbdbd'; c.fillRect(0, 320, MW, 60); c.fillStyle = '#fff'; for (let x = 0; x < MW; x += 50) c.fillRect(x + ((k.t * (away > 0 ? 160 : 0)) % 50), 348, 26, 4);
      // Kistenstapel
      const n = Math.max(0, k.avail());
      for (let i = 0; i < Math.min(8, n); i++) { const x = 60 + (i % 2) * 56, y = 290 - Math.floor(i / 2) * 44; c.fillStyle = '#c69c6d'; rr(c, x - 26, y - 20, 52, 40, 6); c.fill(); c.strokeStyle = '#8d6238'; c.lineWidth = 2; c.stroke(); E(c, k.tok('$out'), x, y, 26); }
      if (n > 8) txt(c, `+${n - 8}`, 90, 100, 16, '#5d3a1d');
      // Fahrzeug
      const vx = away > 0 ? 300 + (2.4 - away) * 400 : 300;
      E(c, p.veh || '🛒', vx, 290, 120);
      for (let i = 0; i < load; i++) E(c, k.tok('$out'), vx - 30 + (i % 4) * 20, 250 - Math.floor(i / 4) * 18, 24);
      txt(c, away > 0 ? 'Unterwegs…' : `${load} / ${cap}`, 300, 360 + 40, 16, '#37474f');
      for (const f of fly) E(c, k.tok('$out'), 90 + (vx - 90) * (f.t / 0.4), 260 - Math.sin(f.t / 0.4 * Math.PI) * 80, 30);
      txt(c, `➜ ${p.dest || 'ins Lager'}`, MW / 2, 40, 15, '#37474f');
      if (!n && !load) idle(k, 160); else if (away <= 0) pill(c, '👆 Kiste antippen = aufladen', MW / 2, 90);
    },
    down() {
      if (away > 0) return;
      if (k.avail() <= 0) { if (load > 0) { away = 2.4; audio.coin(); } else k.float(MW / 2, 160, k.why(), '#fff'); return; }
      if (k.work(1, 300, 220)) { load++; idleT = 0; fly.push({ t: 0 }); audio.pop(); if (load >= cap) { away = 2.4; audio.coin(); } }
    },
  };
}

export const MECHS: Record<MechId, (k: K, p: P) => Mech> = { pick, catch: catchM, scrub, crank, heat, oven, sort, pack, pour, stir, cut, rhythm, match, ferment, milk, deliver };
