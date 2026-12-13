// ─────────────────────────────────────────────────────────────
//  Hofglück – Betriebsgelände als kleines Tycoon-Spiel
//  Eine Spielfigur läuft (Joystick) über das Gelände, erntet,
//  trägt Waren zu den Maschinen, holt die Ergebnisse ab und
//  belädt den Lieferwagen. Auf Bauplätzen entstehen neue
//  Maschinen, Förderbänder und Mitarbeiter.
// ─────────────────────────────────────────────────────────────
import { ITEMS, animalById, buildingById, price, coinRate } from './data';
import * as G from './game';
import { S, Entity, YardState } from './game';
import { YARDS, YardCfg, YNode, YWorker, YBelt, TITEMS, UPGRADES, UpId } from './yarddata';
import { MECHS, MECH_HELP, Mech, K, MW, MH } from './stations';
import { emojiCanvas } from './sprites';
import { openSheet, closeSheet, toast } from './ui';
import { audio } from './audio';
import { bizRefund } from './biz';

export const hasYard = (e: Entity) => !!YARDS[e.def];
const cfgOf = (e: Entity): YardCfg => YARDS[e.def];
const defLevel = (e: Entity) => e.kind === 'pen' ? animalById.get(e.def)!.level : buildingById.get(e.def)!.level;
const signOf = (e: Entity) => e.kind === 'pen' ? animalById.get(e.def)!.animalIcon : buildingById.get(e.def)!.sign;
const LW = 420, LH = 700;

// ── Zustand ────────────────────────────────────────────────
export function getYard(e: Entity): YardState {
  if (!e.yard) e.yard = { built: [], paid: {}, pile: {}, truck: 0, up: {}, made: 0 };
  const y = e.yard;
  for (const n of cfgOf(e).nodes) if (!y.pile[n.id]) y.pile[n.id] = { in: {}, out: 0, t: 0 };
  if (e.biz) migrate(e);
  return y;
}
function migrate(e: Entity) {
  const refund = bizRefund(e);
  delete e.biz;
  if (refund > 0) { S.coins += refund; toast(`Der Betrieb wurde zum Gelände umgebaut – ${G.fmt(refund)} 🪙 zurückerstattet`, 'good'); }
  G.changed();
}
const isBuilt = (e: Entity, id: string) => id === 'start' || getYard(e).built.includes(id);
const nodeOn = (e: Entity, n: YNode) => !n.build || isBuilt(e, n.id);
const up = (e: Entity, id: UpId) => getYard(e).up[id] || 0;
const L = (e: Entity) => defLevel(e);

interface Plot { x: number; y: number; t: number }
interface Worker { cfg: YWorker; x: number; y: number; carry: string[]; mode: 'fetch' | 'deliver' | 'idle'; tgt: string; tick: number; face: number; walk: number }
interface Belt { cfg: YBelt; t: number; items: number[] }
interface Hen { x: number; y: number; vx: number; vy: number; t: number }
interface RT { plots: Record<string, Plot[]>; workers: Worker[]; belts: Belt[]; hens: Hen[]; truckAway: number; truckIdle: number; unpaid: boolean; acc: number; retry: number }
const RTS = new Map<number, RT>();
function rt(e: Entity): RT {
  let r = RTS.get(e.id);
  if (!r) {
    r = { plots: {}, workers: [], belts: [], hens: [], truckAway: 0, truckIdle: 0, unpaid: false, acc: 0, retry: 0 };
    for (const n of cfgOf(e).nodes) if (n.kind === 'field') {
      const cols = 2, rows = Math.ceil((n.plots || 6) / cols);
      r.plots[n.id] = Array.from({ length: n.plots || 6 }, (_, i) => ({ x: n.x - n.w / 2 + (n.w / cols) * (i % cols + 0.5), y: n.y - n.h / 2 + 18 + ((n.h - 18) / rows) * (Math.floor(i / cols) + 0.5), t: 0 }));
    }
    RTS.set(e.id, r);
  }
  return r;
}
function syncCrew(e: Entity) {
  const r = rt(e), cfg = cfgOf(e);
  for (const w of cfg.workers) if (isBuilt(e, w.id) && !r.workers.some(x => x.cfg.id === w.id)) r.workers.push({ cfg: w, x: w.pad[0], y: w.pad[1], carry: [], mode: 'idle', tgt: '', tick: 0, face: 1, walk: 0 });
  for (const b of cfg.belts) if (isBuilt(e, b.id) && !r.belts.some(x => x.cfg.id === b.id)) r.belts.push({ cfg: b, t: 0, items: [] });
  const coop = cfg.nodes.find(n => n.kind === 'coop');
  if (coop) { const want = Math.max(1, e.animals || 1); while (r.hens.length < want) r.hens.push({ x: coop.x + (Math.random() - 0.5) * coop.w * 0.5, y: coop.y + (Math.random() - 0.5) * coop.h * 0.5, vx: 0, vy: 0, t: 0 }); r.hens.length = want; }
}
export const yardBackground = (e: Entity) => hasYard(e) && !!e.yard && e.yard.built.includes('foreman');

// ── Regeln für Waren ───────────────────────────────────────
const nodeById = (e: Entity, id: string) => cfgOf(e).nodes.find(n => n.id === id)!;
const pile = (e: Entity, id: string) => getYard(e).pile[id];
function needOf(n: YNode, item: string) { return (n.ins || []).find(([i]) => i === item)?.[1] || 0; }
function roomFor(e: Entity, n: YNode, item: string): boolean {
  if (!nodeOn(e, n)) return false;
  if (n.kind === 'truck') return (n.accepts || []).includes(item) && getYard(e).truck < (n.cap || 6) && rt(e).truckAway <= 0;
  if (n.kind !== 'machine' && n.kind !== 'coop') return false;
  const need = needOf(n, item);
  if (!need) return false;
  const cap = n.kind === 'coop' ? 15 : need * 4;
  return (pile(e, n.id).in[item] || 0) < cap;
}
function drop(e: Entity, n: YNode, item: string) {
  if (n.kind === 'truck') { getYard(e).truck++; rt(e).truckIdle = 0; }
  else { const p = pile(e, n.id); p.in[item] = (p.in[item] || 0) + 1; }
}
function available(e: Entity, n: YNode): string | null {
  if (!nodeOn(e, n)) return null;
  if (n.kind === 'field') return rt(e).plots[n.id].some(p => p.t <= 0) ? n.item! : null;
  if (n.kind === 'crate') return (S.inv[n.item!] || 0) > 0 ? n.item! : null;
  if (n.kind === 'machine' || n.kind === 'coop') return pile(e, n.id).out > 0 ? n.out! : null;
  return null;
}
function take(e: Entity, n: YNode, nearX: number, nearY: number): string | null {
  const it = available(e, n);
  if (!it) return null;
  if (n.kind === 'field') {
    const ps = rt(e).plots[n.id].filter(p => p.t <= 0).sort((a, b) => Math.hypot(a.x - nearX, a.y - nearY) - Math.hypot(b.x - nearX, b.y - nearY));
    ps[0].t = (n.grow || 22) * (isBuilt(e, 'x_field') ? 0.65 : 1);
    addFly(it, ps[0].x, ps[0].y, nearX, nearY - 30);
  } else if (n.kind === 'crate') { G.addItem(it, -1); G.changed(); }
  else pile(e, n.id).out--;
  return it;
}
const canRun = (e: Entity, n: YNode) => nodeOn(e, n) && (n.ins || []).every(([i, k]) => (pile(e, n.id).in[i] || 0) >= k) && pile(e, n.id).out < (n.outCap || 10);
function complete(e: Entity, n: YNode) {
  const p = pile(e, n.id);
  for (const [i, k] of n.ins || []) p.in[i] = (p.in[i] || 0) - k;
  p.out += n.outN || 1;
  if (cur === e) { const pos = outPos(n); addFloat(pos.x, pos.y - 20, `+${n.outN || 1} ${TITEMS[n.out!].icon}`, '#fff59d'); }
}
function machineSpeed(e: Entity, n: YNode) {
  let s = 1 + up(e, 'mach') * 0.2;
  if (n.kind === 'coop') s *= Math.max(1, e.animals || 1) * (isBuilt(e, 'x_water') ? 1.35 : 1);
  return s;
}
function deliverTruck(e: Entity) {
  const y = getYard(e), n = cfgOf(e).nodes.find(x => x.kind === 'truck')!;
  if (!y.truck) return;
  const t = TITEMS[n.accepts![0]], [gid, per] = t.give!, qty = y.truck * per, it = ITEMS.get(gid)!;
  G.addItem(gid, qty);
  if (e.kind === 'pen') { G.stat('animal:' + gid, qty); G.stat('animal', qty); } else { G.stat('produce:' + gid, qty); G.stat('produce', qty); if (!S.stats['seen:' + gid]) { S.stats['seen:' + gid] = 1; G.stat('variety'); } }
  G.stat('biz', qty);
  G.addXp(it.xp * qty);
  y.made += qty; y.truck = 0;
  rt(e).truckAway = 3;
  if (cur === e) { addFloat(n.x, n.y - 60, `+${qty} ${it.icon} ins Lager`, '#fff59d'); audio.coin(); }
  G.changed();
}

// ── Simulation ─────────────────────────────────────────────
const wageOf = (e: Entity) => Math.max(1, Math.round(coinRate(L(e)) / 60 * 0.03));
function step(e: Entity, dt: number) {
  const cfg = cfgOf(e), y = getYard(e), r = rt(e);
  syncCrew(e);
  for (const id in r.plots) for (const p of r.plots[id]) p.t = Math.max(0, p.t - dt);
  for (const n of cfg.nodes) {
    if ((n.kind === 'machine' || n.kind === 'coop') && nodeOn(e, n)) {
      const p = pile(e, n.id);
      if (canRun(e, n)) { p.t += dt * machineSpeed(e, n); if (p.t >= (n.secs || 3)) { p.t = 0; complete(e, n); } }
    }
  }
  // Förderbänder
  for (const b of r.belts) {
    const from = nodeById(e, b.cfg.from), to = nodeById(e, b.cfg.to);
    b.t -= dt;
    if (b.t <= 0 && pile(e, from.id).out > 0 && roomFor(e, to, b.cfg.item) && b.items.length < 4) { pile(e, from.id).out--; b.items.push(0); b.t = 1.0 / (1 + up(e, 'mach') * 0.2); }
    for (let i = b.items.length - 1; i >= 0; i--) { b.items[i] += dt * 0.9; if (b.items[i] >= 1) { b.items.splice(i, 1); drop(e, to, b.cfg.item); } }
  }
  // Mitarbeiter
  const crew = up(e, 'crew'), wcap = 3 + crew * 2, wspd = 75 * (1 + crew * 0.2);
  for (const w of r.workers) {
    if (r.unpaid) { w.mode = 'idle'; continue; }
    w.tick -= dt;
    const go = (tx: number, ty: number) => { const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy); if (d < 4) return true; const s = Math.min(d, wspd * dt); w.x += dx / d * s; w.y += dy / d * s; if (Math.abs(dx) > 2) w.face = dx > 0 ? 1 : -1; w.walk += dt; return d < 30; };
    if (!w.carry.length) {
      const src = w.cfg.from.map(id => nodeById(e, id)).find(n => available(e, n) && w.cfg.items.includes(available(e, n)!) && w.cfg.to.some(t => roomFor(e, nodeById(e, t), available(e, n)!)));
      if (!src) { w.mode = 'idle'; go(w.cfg.pad[0], w.cfg.pad[1] - 10); continue; }
      w.mode = 'fetch'; w.tgt = src.id;
      const pt = nearPoint(src, w.x, w.y);
      if (go(pt.x, pt.y) && w.tick <= 0) { const it = take(e, src, w.x, w.y); if (it) w.carry.push(it); w.tick = 0.25; }
    } else {
      const it = w.carry[w.carry.length - 1];
      const srcNode = nodeById(e, w.tgt);
      // Weiter einsammeln, solange Platz und Nachschub
      if (w.mode === 'fetch' && w.carry.length < wcap && available(e, srcNode) === it && dist(srcNode, w.x, w.y) < 32) {
        if (w.tick <= 0) { const t2 = take(e, srcNode, w.x, w.y); if (t2) w.carry.push(t2); w.tick = 0.25; }
        continue;
      }
      w.mode = 'deliver';
      const dst = w.cfg.to.map(id => nodeById(e, id)).filter(n => roomFor(e, n, it)).sort((a, b) => fill(e, a, it) - fill(e, b, it))[0];
      if (!dst) { continue; }
      const pt = nearPoint(dst, w.x, w.y);
      if (go(pt.x, pt.y) && w.tick <= 0) { w.carry.pop(); drop(e, dst, it); w.tick = 0.2; if (cur === e) addFly(it, w.x, w.y - 30, pt.x, pt.y); }
    }
  }
  // Hühner laufen herum
  const coop = cfg.nodes.find(n => n.kind === 'coop');
  if (coop) for (const h of r.hens) {
    h.t -= dt; if (h.t <= 0) { h.t = 1 + Math.random() * 2; h.vx = (Math.random() - 0.5) * 40; h.vy = (Math.random() - 0.5) * 30; }
    h.x = Math.max(coop.x - coop.w / 2 + 50, Math.min(coop.x + coop.w / 2 - 60, h.x + h.vx * dt));
    h.y = Math.max(coop.y - coop.h / 2 + 30, Math.min(coop.y + coop.h / 2 - 20, h.y + h.vy * dt));
  }
  // Lieferwagen
  if (r.truckAway > 0) r.truckAway -= dt;
  else if (y.truck > 0) { r.truckIdle += dt; const tn = cfg.nodes.find(n => n.kind === 'truck')!; if (y.truck >= (tn.cap || 6) || r.truckIdle > 5) deliverTruck(e); }
  // Löhne
  const crewN = r.workers.length + (isBuilt(e, 'foreman') && cur !== e ? 1 : 0);
  if (crewN && !r.unpaid) {
    r.acc += crewN * wageOf(e) * dt / 60;
    if (r.acc >= 1) { const k = Math.floor(r.acc); if (S.coins >= k) { S.coins -= k; r.acc -= k; G.stat('bizwages', k); G.changed(); } else { r.unpaid = true; r.retry = 10; r.acc = 0; toast(`${cfg.title}: Zu wenig Münzen für Löhne – das Team macht Pause`, 'bad'); } }
  }
  if (r.unpaid) { r.retry -= dt; if (r.retry <= 0) { r.retry = 10; if (S.coins >= wageOf(e)) r.unpaid = false; } }
}
const fill = (e: Entity, n: YNode, it: string) => n.kind === 'truck' ? getYard(e).truck : (pile(e, n.id).in[it] || 0);
function dist(n: YNode, x: number, y: number) { const dx = Math.max(Math.abs(x - n.x) - n.w / 2, 0), dy = Math.max(Math.abs(y - n.y) - n.h / 2, 0); return Math.hypot(dx, dy); }
function nearPoint(n: YNode, x: number, y: number) {
  if (n.kind === 'field') return { x: Math.max(n.x - n.w / 2 + 20, Math.min(n.x + n.w / 2 - 20, x)), y: Math.max(n.y - n.h / 2 + 20, Math.min(n.y + n.h / 2 - 10, y)) };
  if (n.kind === 'coop') { const side = x < n.x ? -1 : 1; return { x: n.x + side * (n.w / 2 + 16), y: n.y }; }
  const cx = Math.max(n.x - n.w / 2 - 18, Math.min(n.x + n.w / 2 + 18, x)), cy = Math.max(n.y - n.h / 2 - 18, Math.min(n.y + n.h / 2 + 22, y));
  if (Math.abs(cx - n.x) < n.w / 2 && Math.abs(cy - n.y) < n.h / 2) return { x: cx, y: n.y + n.h / 2 + 22 };
  return { x: cx, y: cy };
}
export function yardTick(dt: number) {
  if (G.visiting || document.hidden) return;
  for (const e of S.ents) if (hasYard(e) && e.yard && (cur === e || yardBackground(e))) step(e, dt);
}

// ── Bildschirm ─────────────────────────────────────────────
let root: HTMLElement | null = null, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let scale = 1, ox = 0, oy = 0, DPR = 1, open = false, cur: Entity | null = null;
let anim = 0, lastT = performance.now();
const me = { x: 210, y: 420, carry: [] as string[], face: 1, walk: 0, tick: 0, payT: 0 };
let joy: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
let turbo: { node: YNode; mech: Mech; k: K } | null = null;
const floats: { x: number; y: number; text: string; color: string; t: number }[] = [];
const flyers: { ic: string; x0: number; y0: number; x1: number; y1: number; t: number }[] = [];
const addFloat = (x: number, y: number, text: string, color = '#fff') => floats.push({ x, y, text, color, t: 0 });
function addFly(ic: string, x0: number, y0: number, x1: number, y1: number) { if (open) flyers.push({ ic, x0, y0, x1, y1, t: 0 }); }
export const yardOpen = () => open;

export function openYard(e: Entity) {
  if (e.kind === 'pen' && !(e.animals || 0)) { toast('Hol dir zuerst ein paar Tiere ins Gehege', 'info'); return; }
  getYard(e);
  if (!root) build();
  closeSheet();
  cur = e; open = true; turbo = null;
  me.x = cfgOf(e).spawn[0]; me.y = cfgOf(e).spawn[1]; me.carry = []; joy = null;
  syncCrew(e);
  root!.classList.remove('hidden');
  document.body.classList.add('inbiz');
  resize(); hud(true);
  audio.click();
  if (!S.stats['yard:intro']) { S.stats['yard:intro'] = 1; setTimeout(intro, 250); }
}
export function closeYard() {
  if (cur && me.carry.length) { for (const it of me.carry) { const g = TITEMS[it].give; if (g) G.addItem(g[0], g[1]); } me.carry = []; G.changed(); }
  open = false; turbo = null;
  root?.classList.add('hidden');
  document.body.classList.remove('inbiz');
  closeSheet();
  if (cur && !yardBackground(cur) && rt(cur).workers.length) toast('Gelände pausiert – mit der Vorarbeiterin läuft es weiter, während du auf dem Hof bist', 'info');
  cur = null;
}
function build() {
  root = document.createElement('div');
  root.className = 'shopscreen yardscreen hidden';
  root.innerHTML = `<canvas></canvas>
    <div class="shop-top"><button class="btn" id="ydBack">⬅ Hof</button><div class="shop-title"><b id="ydTitle"></b><small id="ydSub"></small></div><div class="pill coins">🪙 <b id="ydCoins">0</b></div></div>
    <div class="shop-info" id="ydInfo"></div>
    <button class="btn go big ydturbo hidden" id="ydTurbo"></button>
    <div class="ydover hidden" id="ydOver"><div class="ydover-top"><b id="ydOverT"></b><button class="btn" id="ydOverX">✕ Fertig</button></div></div>
    <div class="shop-bar">
      <button class="tb" id="ydUp"><span>⬆️</span><i>Verbessern</i></button>
      <button class="tb" id="ydTeam"><span>👥</span><i>Team</i></button>
      <button class="tb" id="ydHelp"><span>❓</span><i>Hilfe</i></button>
    </div>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas')!;
  ctx = cv.getContext('2d')!;
  window.addEventListener('resize', () => { if (open) resize(); });
  const on = (id: string, f: () => void) => { (root!.querySelector('#' + id) as HTMLElement).onclick = () => { audio.click(); f(); }; };
  on('ydBack', closeYard); on('ydUp', upgradePanel); on('ydTeam', teamPanel); on('ydHelp', intro);
  on('ydTurbo', startTurbo); on('ydOverX', () => { turbo = null; root!.querySelector('#ydOver')!.classList.add('hidden'); });
  cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
}
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2.5);
  const W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const topPad = 92, botPad = 78;
  scale = Math.min(W / LW, (H - topPad - botPad) / LH);
  ox = (W - LW * scale) / 2; oy = topPad + ((H - topPad - botPad) - LH * scale) / 2;
}
let hudKey = '';
function hud(force = false) {
  if (!root || !cur) return;
  const e = cur, cfg = cfgOf(e), y = getYard(e), cap = 4 + up(e, 'cap') * 2;
  const crates = cfg.nodes.filter(n => n.kind === 'crate').map(n => `${TITEMS[n.item!]?.icon || ITEMS.get(n.item!)!.icon}${G.fmt(S.inv[n.item!] || 0)}`).join(' ');
  const g = goal(e);
  const key = [S.coins, me.carry.length, cap, crates, y.made, g, rt(e).unpaid].join('|');
  if (!force && key === hudKey) return; hudKey = key;
  (root.querySelector('#ydTitle') as HTMLElement).textContent = `${signOf(e)} ${cfg.title}`;
  (root.querySelector('#ydSub') as HTMLElement).textContent = `${y.made} hergestellt${yardBackground(e) ? ' · 👷‍♀️ läuft auch ohne dich' : ''}`;
  (root.querySelector('#ydCoins') as HTMLElement).textContent = G.fmt(S.coins);
  (root.querySelector('#ydInfo') as HTMLElement).innerHTML = `🎒 ${me.carry.length}/${cap} · Lager ${crates}${rt(e).unpaid ? ' · 💤 Löhne fehlen' : ''}<br><small>${g}</small>`;
}

// ── Steuerung ──────────────────────────────────────────────
const toL = (ev: PointerEvent) => ({ x: (ev.clientX - ox) / scale, y: (ev.clientY - oy) / scale });
const OVER_Y = 110;
function onDown(ev: PointerEvent) {
  if (!cur) return;
  try { cv.setPointerCapture(ev.pointerId); } catch { /* egal */ }
  const p = toL(ev);
  if (turbo) { turbo.mech.down?.(p.x, p.y - OVER_Y); return; }
  joy = { id: ev.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
}
function onMove(ev: PointerEvent) {
  const p = toL(ev);
  if (turbo) { turbo.mech.move?.(p.x, p.y - OVER_Y); return; }
  if (joy && joy.id === ev.pointerId) { joy.x = p.x; joy.y = p.y; }
}
function onUp(ev: PointerEvent) {
  const p = toL(ev);
  if (turbo) { turbo.mech.up?.(p.x, p.y - OVER_Y); return; }
  if (joy && joy.id === ev.pointerId) joy = null;
}

// ── Spielfigur ─────────────────────────────────────────────
function movePlayer(e: Entity, dt: number) {
  if (!joy || turbo) return;
  const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
  if (d < 6) return;
  const sp = 150 * (1 + up(e, 'spd') * 0.15) * Math.min(1, d / 40);
  let nx = me.x + dx / d * sp * dt, ny = me.y + dy / d * sp * dt;
  nx = Math.max(18, Math.min(LW - 18, nx)); ny = Math.max(40, Math.min(LH - 14, ny));
  for (const n of cfgOf(e).nodes) {
    if (n.kind === 'field' || !nodeOn(e, n)) continue;
    const hw = n.w / 2 + 12, hh = n.h / 2 + 10;
    if (Math.abs(nx - n.x) < hw && Math.abs(ny - n.y) < hh) {
      const px = hw - Math.abs(nx - n.x), py = hh - Math.abs(ny - n.y);
      if (px < py) nx = n.x + Math.sign(nx - n.x || 1) * hw; else ny = n.y + Math.sign(ny - n.y || 1) * hh;
    }
  }
  me.face = dx > 2 ? 1 : dx < -2 ? -1 : me.face;
  me.x = nx; me.y = ny; me.walk += dt;
}
function interact(e: Entity, dt: number) {
  me.tick -= dt;
  const cap = 4 + up(e, 'cap') * 2;
  const cfg = cfgOf(e);
  // Bauplätze
  for (const pd of pads(e)) {
    if (!pd.ready || Math.hypot(me.x - pd.x, me.y - pd.y) > 34) continue;
    me.payT -= dt;
    if (me.payT > 0) return;
    me.payT = 0.06;
    const y = getYard(e), paid = y.paid[pd.id] || 0, left = pd.cost - paid;
    const chunk = Math.min(left, Math.max(1, Math.ceil(pd.cost / 22)), S.coins);
    if (chunk <= 0) { if (Math.random() < 0.05) addFloat(pd.x, pd.y - 40, 'Zu wenig Münzen', '#ffcdd2'); return; }
    S.coins -= chunk; y.paid[pd.id] = paid + chunk;
    if (Math.random() < 0.3) audio.coin();
    if (y.paid[pd.id] >= pd.cost) { y.built.push(pd.id); delete y.paid[pd.id]; syncCrew(e); toast(`${pd.icon} ${pd.name} ist fertig!`, 'good'); audio.build(); addFloat(pd.x, pd.y - 50, '🎉', '#fff'); G.stat('yard:build'); }
    G.changed(); return;
  }
  if (me.tick > 0) return;
  for (const n of cfg.nodes) {
    if (!nodeOn(e, n) || dist(n, me.x, me.y) > 26) continue;
    // abgeben
    for (let i = me.carry.length - 1; i >= 0; i--) {
      const it = me.carry[i];
      if (roomFor(e, n, it)) { me.carry.splice(i, 1); drop(e, n, it); const pt = n.kind === 'truck' ? { x: n.x, y: n.y } : inPos(n); addFly(it, me.x, me.y - 40, pt.x, pt.y); audio.pop(); me.tick = 0.09; return; }
    }
    // aufnehmen
    if (me.carry.length < cap) {
      const it = take(e, n, me.x, me.y);
      if (it) { me.carry.push(it); if (n.kind !== 'field') { const pt = n.kind === 'crate' ? { x: n.x, y: n.y } : outPos(n); addFly(it, pt.x, pt.y, me.x, me.y - 40); } audio.plant(); me.tick = n.kind === 'field' ? 0.14 : 0.1; return; }
    } else if (available(e, n) && Math.random() < 0.02) addFloat(me.x, me.y - 70, 'Hände voll! 🎒', '#fff');
  }
}
function nearTurboNode(e: Entity) {
  return cfgOf(e).nodes.find(n => n.mg && nodeOn(e, n) && dist(n, me.x, me.y) < 30) || null;
}

// ── Pads (Bauplätze) ───────────────────────────────────────
interface Pad { id: string; name: string; icon: string; x: number; y: number; cost: number; ready: boolean; lvl: number }
function pads(e: Entity): Pad[] {
  const cfg = cfgOf(e), out: Pad[] = [], Lv = L(e);
  const add = (id: string, name: string, icon: string, pad: [number, number], mult: number, after?: string, lvl = 0) => {
    if (isBuilt(e, id)) return;
    if (after && !isBuilt(e, after)) return;
    const need = Lv + lvl;
    out.push({ id, name, icon, x: pad[0], y: pad[1], cost: price(Lv + lvl, mult), ready: S.level >= need, lvl: need });
  };
  for (const n of cfg.nodes) if (n.build) add(n.id, n.name, n.icon, n.build.pad, n.build.cost, n.build.after, n.build.lvl);
  for (const w of cfg.workers) add(w.id, w.name, w.icon, w.pad, w.cost, w.after, w.lvl);
  for (const b of cfg.belts) add(b.id, b.name, '〰️', b.pad, b.cost, b.after, b.lvl);
  for (const x of cfg.extras || []) add(x.id, x.name, x.icon, x.pad, x.cost, x.after, x.lvl);
  add('foreman', 'Vorarbeiterin', '👷‍♀️', cfg.foreman.pad, cfg.foreman.cost, cfg.foreman.after, 4);
  return out;
}

// ── Ziel-Hinweis ───────────────────────────────────────────
let goalNode: { x: number; y: number } | null = null;
function goal(e: Entity): string {
  const cfg = cfgOf(e);
  goalNode = null;
  if (me.carry.length) {
    const it = me.carry[me.carry.length - 1];
    const n = cfg.nodes.find(x => roomFor(e, x, it));
    if (n) { goalNode = { x: n.x, y: n.y - n.h / 2 }; return `Bring ${TITEMS[it].icon} ${TITEMS[it].name} zu: ${n.name}`; }
    return 'Alles voll – warte kurz oder bau aus';
  }
  const ready = cfg.nodes.filter(n => (n.kind === 'machine' || n.kind === 'coop') && nodeOn(e, n) && pile(e, n.id).out > 0 && cfg.nodes.some(t => roomFor(e, t, n.out!))).sort((a, b) => pile(e, b.id).out - pile(e, a.id).out)[0];
  if (ready) { goalNode = { x: outPos(ready).x, y: outPos(ready).y - 30 }; return `Hol ${TITEMS[ready.out!].icon} ${TITEMS[ready.out!].name} ab: ${ready.name}`; }
  const field = cfg.nodes.find(n => n.kind === 'field' && available(e, n));
  const crate = cfg.nodes.find(n => n.kind === 'crate' && available(e, n));
  if (field) { goalNode = { x: field.x, y: field.y - field.h / 2 }; return `Ernte ${TITEMS[field.item!]?.icon} auf dem ${field.name}`; }
  if (crate) { goalNode = { x: crate.x, y: crate.y - crate.h / 2 }; return `Hol ${ITEMS.get(crate.item!)!.icon} aus der Lagerkiste`; }
  const c0 = cfg.nodes.find(n => n.kind === 'crate');
  if (c0 && !cfg.nodes.some(n => n.kind === 'field')) return `${ITEMS.get(c0.item!)!.icon} fehlt im Lager – ${c0.hint || 'erst herstellen'}`;
  return 'Das Feld wächst nach … 🌱';
}

// ── Turbo (Handgriff-Spiel an einer Maschine) ─────────────
function startTurbo() {
  const e = cur; if (!e) return;
  const n = nearTurboNode(e); if (!n) return;
  const p = () => pile(e, n.id);
  const batches = () => Math.min(...(n.ins || []).map(([i, k]) => Math.floor((p().in[i] || 0) / k)));
  const k: K = {
    ctx: ctx, get t() { return anim; },
    can: () => canRun(e, n),
    avail: () => canRun(e, n) ? Math.max(1, batches()) : 0,
    why: () => p().out >= (n.outCap || 10) ? 'Ausgabe voll – erst abholen' : `Erst ${(n.ins || []).map(([i, c]) => `${c}× ${TITEMS[i].icon}`).join(' ')} bringen`,
    work: (q) => {
      if (q < 0) { p().t = Math.max(0, p().t + q * (n.secs || 3) * 0.3); return true; }
      if (!canRun(e, n)) return false;
      p().t += q * (n.secs || 3) * (n.kind === 'coop' ? 1 : 0.6);
      while (p().t >= (n.secs || 3) && canRun(e, n)) { p().t -= (n.secs || 3); complete(e, n); }
      G.changed(); return true;
    },
    lose: () => { for (const [i, c] of n.ins || []) p().in[i] = Math.max(0, (p().in[i] || 0) - c); },
    float: (x, y, text, color) => addFloat(x, OVER_Y + y, text, color),
    shake: () => { /* */ },
    tok: (t) => t === '$out' ? TITEMS[n.out!].icon : t === '$main' || t.startsWith('$in') ? TITEMS[(n.ins || [['wheat', 1]])[0][0]].icon : t,
    ins: () => (n.ins || []).map(([i]) => TITEMS[i].icon),
  } as K;
  turbo = { node: n, k, mech: MECHS[n.mg!](k, n.mgp || {}) };
  joy = null;
  root!.querySelector('#ydOver')!.classList.remove('hidden');
  (root!.querySelector('#ydOverT') as HTMLElement).textContent = `${n.icon} ${n.mgName || n.name}`;
}

// ── Zeichnen ───────────────────────────────────────────────
function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function E(ic: string, x: number, y: number, s: number, a = 1) { if (a !== 1) ctx.globalAlpha = a; ctx.drawImage(emojiCanvas(ic, 64), x - s * 0.625, y - s * 0.625, s * 1.25, s * 1.25); ctx.globalAlpha = 1; }
function T(s: string, x: number, y: number, size = 13, col = '#4a3424', align: CanvasTextAlign = 'center', weight = 700) { ctx.font = `${weight} ${size}px Fredoka, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); }
function label(s: string, x: number, y: number, bg = 'rgba(255,250,238,.92)', col = '#5d3a1d', size = 12) {
  ctx.font = `700 ${size}px Fredoka, sans-serif`; const w = ctx.measureText(s).width + 16;
  ctx.fillStyle = bg; rr(x - w / 2, y - 10, w, 20, 10); ctx.fill(); T(s, x, y, size, col);
}
function drawItem(id: string, x: number, y: number, s: number) {
  const t = TITEMS[id] || { icon: ITEMS.get(id)?.icon || '❔' };
  if (t.sack) {
    ctx.fillStyle = t.sack; ctx.strokeStyle = '#9c7a4a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - s * 0.42, y + s * 0.45); ctx.quadraticCurveTo(x - s * 0.55, y - s * 0.1, x - s * 0.25, y - s * 0.38); ctx.lineTo(x + s * 0.25, y - s * 0.38); ctx.quadraticCurveTo(x + s * 0.55, y - s * 0.1, x + s * 0.42, y + s * 0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9c7a4a'; ctx.fillRect(x - s * 0.2, y - s * 0.44, s * 0.4, s * 0.1);
    E(t.icon, x, y + s * 0.08, s * 0.45);
  } else if (t.box) {
    ctx.fillStyle = '#e2c08f'; ctx.strokeStyle = '#9c7343'; ctx.lineWidth = 1.5; rr(x - s * 0.48, y - s * 0.32, s * 0.96, s * 0.7, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c69c6d'; ctx.fillRect(x - s * 0.48, y - s * 0.32, s * 0.96, s * 0.14);
    E(t.icon, x, y + s * 0.06, s * 0.42);
  } else E(t.icon, x, y, s);
}
function pileDraw(id: string, n: number, x: number, y: number, max = 8) {
  for (let i = 0; i < Math.min(n, max); i++) drawItem(id, x + (i % 2) * 12 - 6, y - Math.floor(i / 2) * 11, 24);
  if (n > max) label(`×${n}`, x, y - Math.ceil(max / 2) * 11 - 8);
}
const inPos = (n: YNode) => n.kind === 'coop' ? { x: n.x - n.w / 2 + 28, y: n.y + 10 } : { x: n.x - n.w / 2 - 4, y: n.y + n.h / 2 - 6 };
const outPos = (n: YNode) => n.kind === 'coop' ? { x: n.x + n.w / 2 - 34, y: n.y + 10 } : { x: n.x + n.w / 2 + 4, y: n.y + n.h / 2 - 6 };
function drawPerson(ic: string, x: number, y: number, face: number, walk: number, carry: string[], scaleS = 1) {
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 15 * scaleS, 6 * scaleS, 0, 0, 7); ctx.fill();
  const bob = Math.abs(Math.sin(walk * 12)) * 4;
  ctx.save(); ctx.translate(x, y - 20 * scaleS - bob); if (face < 0) ctx.scale(-1, 1); E(ic, 0, 0, 40 * scaleS); ctx.restore();
  carry.forEach((it, i) => drawItem(it, x, y - 52 * scaleS - bob - i * 13, 26 * scaleS));
}
function drawNode(e: Entity, n: YNode) {
  const p = pile(e, n.id), x0 = n.x - n.w / 2, y0 = n.y - n.h / 2;
  if (n.kind === 'field') {
    ctx.fillStyle = '#8a5a34'; rr(x0, y0, n.w, n.h, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 3; for (let yy = y0 + 22; yy < y0 + n.h; yy += 18) { ctx.beginPath(); ctx.moveTo(x0 + 8, yy); ctx.lineTo(x0 + n.w - 8, yy); ctx.stroke(); }
    for (const pl of rt(e).plots[n.id]) {
      if (pl.t <= 0) { ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(Math.sin(anim * 2 + pl.x) * 0.06); E(TITEMS[n.item!].icon, 0, -6, 44); ctx.restore(); }
      else { const g = 1 - pl.t / ((n.grow || 22) * (isBuilt(e, 'x_field') ? 0.65 : 1)); E('🌱', pl.x, pl.y - 2, 14 + g * 18); }
    }
    label(n.name, n.x, y0 + 10);
    return;
  }
  if (n.kind === 'crate') {
    ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(n.x, y0 + n.h, n.w / 2, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c69c6d'; rr(x0, y0, n.w, n.h, 8); ctx.fill(); ctx.strokeStyle = '#8d6238'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, y0 + n.h / 2); ctx.lineTo(x0 + n.w, y0 + n.h / 2); ctx.stroke();
    E(ITEMS.get(n.item!)!.icon, n.x, n.y - 4, 34, (S.inv[n.item!] || 0) > 0 ? 1 : 0.35);
    label(`Lager ${G.fmt(S.inv[n.item!] || 0)}`, n.x, y0 + n.h + 12);
    return;
  }
  if (n.kind === 'truck') {
    const away = rt(e).truckAway, dx = away > 0 ? (away > 1.5 ? (3 - away) * 260 : away * 260) : 0;
    E('🚚', n.x + dx, n.y, 96);
    const y = getYard(e);
    for (let i = 0; i < Math.min(y.truck, 8); i++) drawItem(n.accepts![0], n.x + dx - 34 + (i % 4) * 14, n.y - 30 - Math.floor(i / 4) * 12, 20);
    label(away > 0 ? 'Unterwegs ins Lager…' : `${y.truck}/${n.cap} · fährt bei voll`, n.x, n.y + n.h / 2 + 4);
    return;
  }
  if (n.kind === 'coop') {
    ctx.fillStyle = '#e8d28f'; rr(x0, y0, n.w, n.h, 18); ctx.fill();
    ctx.strokeStyle = '#8d6238'; ctx.lineWidth = 4; rr(x0, y0, n.w, n.h, 18); ctx.stroke();
    for (let xx = x0 + 10; xx < x0 + n.w; xx += 22) { ctx.beginPath(); ctx.moveTo(xx, y0 - 6); ctx.lineTo(xx, y0 + 6); ctx.stroke(); }
    // Trog
    ctx.fillStyle = '#8d6238'; rr(x0 + 8, n.y - 16, 44, 46, 8); ctx.fill();
    pileDraw('wheat', p.in.wheat || 0, x0 + 30, n.y + 18, 6);
    label('Futter', x0 + 30, n.y - 26);
    // Nester
    ctx.fillStyle = '#a1764a'; rr(x0 + n.w - 60, n.y - 22, 52, 56, 10); ctx.fill();
    pileDraw('egg', p.out, x0 + n.w - 34, n.y + 22, 8);
    label('Nester', x0 + n.w - 34, n.y - 32);
    for (const h of rt(e).hens) { ctx.save(); ctx.translate(h.x, h.y - 10); if (h.vx < 0) ctx.scale(-1, 1); E('🐔', 0, Math.abs(Math.sin(anim * 6 + h.x)) * -3, 34); ctx.restore(); }
    if (canRun(e, n)) { ctx.fillStyle = 'rgba(0,0,0,.2)'; rr(n.x - 40, y0 + n.h - 14, 80, 8, 4); ctx.fill(); ctx.fillStyle = '#66bb6a'; rr(n.x - 40, y0 + n.h - 14, 80 * p.t / (n.secs || 9), 8, 4); ctx.fill(); }
    else if (!(p.in.wheat)) label('Hunger! Bring 🌾', n.x, n.y + n.h / 2 - 16, 'rgba(229,57,53,.9)', '#fff');
    if (isBuilt(e, 'x_water')) E('💧', n.x, y0 + 18, 22);
    label(n.name, n.x, y0 - 12);
    return;
  }
  // Maschine
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(n.x, y0 + n.h, n.w / 2 + 4, 10, 0, 0, 7); ctx.fill();
  const running = canRun(e, n);
  const st = n.style;
  ctx.fillStyle = st === 'oven' ? '#c1694f' : st === 'kneader' ? '#cfd8dc' : st === 'pack' || st === 'sacker' ? '#d7b77a' : '#efe2c4';
  rr(x0, y0 + 18, n.w, n.h - 18, 12); ctx.fill(); ctx.strokeStyle = 'rgba(60,35,15,.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = n.roof || '#8d4b32'; ctx.beginPath(); ctx.moveTo(x0 - 6, y0 + 24); ctx.lineTo(n.x, y0 - 8); ctx.lineTo(x0 + n.w + 6, y0 + 24); ctx.closePath(); ctx.fill();
  if (st === 'mill') {
    ctx.save(); ctx.translate(n.x, y0 + 8); ctx.rotate(anim * (running ? 2.5 : 0.2));
    ctx.fillStyle = '#fff8e1'; ctx.strokeStyle = '#6d4c33'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-5, -46, 10, 40); ctx.strokeRect(-5, -46, 10, 40); }
    ctx.restore(); ctx.fillStyle = '#6d4c33'; ctx.beginPath(); ctx.arc(n.x, y0 + 8, 6, 0, 7); ctx.fill();
  } else if (st === 'oven') {
    ctx.fillStyle = '#2b1d17'; ctx.beginPath(); ctx.arc(n.x, y0 + n.h - 18, 30, Math.PI, 0); ctx.fill();
    if (running) { const g = 0.5 + 0.3 * Math.sin(anim * 8); ctx.fillStyle = `rgba(255,140,40,${g})`; ctx.beginPath(); ctx.arc(n.x, y0 + n.h - 18, 24, Math.PI, 0); ctx.fill(); }
    for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(200,200,200,.4)'; if (running) { ctx.beginPath(); ctx.arc(n.x + 30, y0 - 10 - ((anim * 25 + i * 14) % 40), 7, 0, 7); ctx.fill(); } }
  } else if (st === 'kneader') {
    ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.ellipse(n.x, y0 + n.h - 26, 34, 18, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f3e0b5'; ctx.beginPath(); ctx.ellipse(n.x, y0 + n.h - 30, 26, 10, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#546e7a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(n.x, y0 + 26); ctx.lineTo(n.x + Math.cos(anim * (running ? 8 : 0)) * 12, y0 + n.h - 32); ctx.stroke();
  } else {
    E(n.icon, n.x, n.y + 10, 40);
  }
  // Fortschritt
  if (running) { ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(n.x - 40, y0 + n.h - 8, 80, 8, 4); ctx.fill(); ctx.fillStyle = '#66bb6a'; rr(n.x - 40, y0 + n.h - 8, 80 * Math.min(1, p.t / (n.secs || 3)), 8, 4); ctx.fill(); }
  // Ein- und Ausgabe
  const ip = inPos(n), op = outPos(n);
  (n.ins || []).forEach(([i, k], j) => { pileDraw(i, p.in[i] || 0, ip.x - j * 26, ip.y, 6); if (!(p.in[i] || 0) && !running) E(TITEMS[i].icon, ip.x - j * 26, ip.y - 4, 22, 0.3); label(`${p.in[i] || 0}/${k}`, ip.x - j * 26, ip.y + 16, 'rgba(255,250,238,.8)', '#5d3a1d', 10); });
  pileDraw(n.out!, p.out, op.x, op.y, 10);
  label(n.name, n.x, y0 - 16);
}
function drawPad(pd: Pad, e: Entity) {
  const paid = getYard(e).paid[pd.id] || 0;
  ctx.save();
  ctx.globalAlpha = pd.ready ? 1 : 0.55;
  ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(pd.x - 34, pd.y - 30, 68, 60, 12); ctx.fill();
  ctx.setLineDash([7, 5]); ctx.strokeStyle = pd.ready ? '#fff' : '#ddd'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
  if (paid > 0) { ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(pd.x, pd.y - 4, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * paid / pd.cost); ctx.stroke(); }
  E(pd.icon, pd.x, pd.y - 4, 28);
  label(pd.ready ? `🪙 ${G.fmt(pd.cost - paid)}` : `🔒 Lv ${pd.lvl}`, pd.x, pd.y + 22, pd.ready ? 'rgba(255,213,79,.95)' : 'rgba(200,200,200,.9)');
  ctx.restore();
  T(pd.name, pd.x, pd.y - 40, 11, '#fff8e8');
}
function drawBelt(e: Entity, b: Belt) {
  const a = outPos(nodeById(e, b.cfg.from)), c = inPos(nodeById(e, b.cfg.to));
  ctx.strokeStyle = '#546e7a'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 12; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -anim * 30; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  for (const t of b.items) drawItem(b.cfg.item, a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t - 6, 20);
}

export function yardFrame() {
  const t = performance.now(); const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; anim += dt;
  const e = cur; if (!e) return;
  const cfg = cfgOf(e);
  movePlayer(e, dt);
  if (!turbo) interact(e, dt);
  turbo?.mech.update(dt);
  hud();
  const tn = !turbo ? nearTurboNode(e) : null;
  const tb = root!.querySelector('#ydTurbo') as HTMLElement;
  if (tn) { tb.classList.remove('hidden'); tb.textContent = `🎮 ${tn.mgName || 'Selbst anpacken'}`; } else tb.classList.add('hidden');
  const W = innerWidth, H = innerHeight;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#4e7d34'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
  // Boden
  const g = ctx.createLinearGradient(0, 0, 0, LH); g.addColorStop(0, cfg.grass[0]); g.addColorStop(1, cfg.grass[1]);
  ctx.fillStyle = g; rr(0, 0, LW, LH, 20); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 70; i++) ctx.fillRect((i * 97) % LW, (i * 61 + 7) % LH, 6, 2);
  ctx.strokeStyle = 'rgba(214,180,120,.75)'; ctx.lineWidth = 26; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const path of cfg.paths) { ctx.beginPath(); path.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
  // Zaun
  ctx.strokeStyle = '#8d6238'; ctx.lineWidth = 4; rr(4, 4, LW - 8, LH - 8, 18); ctx.stroke();
  for (const b of rt(e).belts) drawBelt(e, b);
  for (const pd of pads(e)) drawPad(pd, e);
  // Tiefensortiert: Knoten, Mitarbeiter, Spielfigur
  const list: { y: number; f: () => void }[] = [];
  for (const n of cfg.nodes) if (nodeOn(e, n)) list.push({ y: n.kind === 'field' ? -1 : n.y + n.h / 2, f: () => drawNode(e, n) });
  for (const w of rt(e).workers) list.push({ y: w.y, f: () => { drawPerson(w.cfg.icon, w.x, w.y, w.face, w.mode === 'idle' ? 0 : w.walk, w.carry, 0.85); if (rt(e).unpaid) E('💤', w.x + 14, w.y - 50, 18); } });
  list.push({ y: me.y, f: () => drawPerson(e.kind === 'pen' ? '👩‍🌾' : '👩‍🌾', me.x, me.y, me.face, joy ? me.walk : 0, me.carry) });
  list.sort((a, b) => a.y - b.y).forEach(o => o.f());
  // Ziel-Pfeil
  goal(e);
  if (goalNode && !turbo) { const b = Math.sin(anim * 6) * 6; ctx.fillStyle = '#ffeb3b'; ctx.strokeStyle = '#5d3a1d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(goalNode.x - 12, goalNode.y - 36 + b); ctx.lineTo(goalNode.x + 12, goalNode.y - 36 + b); ctx.lineTo(goalNode.x, goalNode.y - 20 + b); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  // Flieger
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i]; f.t += dt / 0.28;
    if (f.t >= 1) { flyers.splice(i, 1); continue; }
    drawItem(f.ic, f.x0 + (f.x1 - f.x0) * f.t, f.y0 + (f.y1 - f.y0) * f.t - Math.sin(f.t * Math.PI) * 40, 24);
  }
  // Joystick
  if (joy && !turbo) {
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 44, 0, 7); ctx.fill();
    const dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy), k = d > 40 ? 40 / d : 1;
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(joy.ox + dx * k, joy.oy + dy * k, 20, 0, 7); ctx.fill();
  } else if (!turbo && !S.stats['yard:moved']) label('👆 Finger auflegen und ziehen, um zu laufen', LW / 2, LH - 30, 'rgba(60,40,25,.85)', '#fff', 14);
  if (joy) S.stats['yard:moved'] = 1;
  // Turbo-Overlay
  if (turbo) {
    ctx.fillStyle = 'rgba(30,20,10,.55)'; ctx.fillRect(0, 0, LW, LH);
    ctx.save(); ctx.translate(0, OVER_Y); rr(0, 0, MW, MH, 18); ctx.save(); ctx.clip();
    (turbo.k as any).ctx = ctx; turbo.mech.draw();
    ctx.restore(); ctx.restore();
    const n = turbo.node, p = pile(e, n.id);
    label(MECH_HELP[n.mg!], LW / 2, OVER_Y + MH + 22, 'rgba(255,250,238,.95)', '#5d3a1d', 12);
    label(`Ausgabe: ${p.out} ${TITEMS[n.out!].icon} · Eingang: ${(n.ins || []).map(([i]) => `${p.in[i] || 0} ${TITEMS[i].icon}`).join(' ')}`, LW / 2, OVER_Y + MH + 50, 'rgba(255,250,238,.95)', '#5d3a1d', 13);
  }
  // Schwebetexte
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt;
    if (f.t > 1.2) { floats.splice(i, 1); continue; }
    ctx.globalAlpha = 1 - f.t / 1.2;
    ctx.font = '700 16px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,25,15,.85)'; ctx.strokeText(f.text, f.x, f.y - f.t * 40);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 40);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ── Panels ─────────────────────────────────────────────────
const head = (title: string, sub = '') => `<div class="sh-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="close" data-close>✕</button></div>`;
const wireClose = (el: HTMLElement) => el.querySelectorAll<HTMLElement>('[data-close]').forEach(b => b.onclick = () => { audio.click(); closeSheet(); });
const upCost = (e: Entity, lvl: number) => price(L(e) + 2 + lvl * 3, 0.12 * (lvl + 1));
function upgradePanel() {
  const e = cur!;
  openSheet(el => {
    el.innerHTML = head('⬆️ Verbessern', 'Gilt für dieses Gelände') + UPGRADES.map(u => {
      const l = up(e, u.id), cost = upCost(e, l), req = L(e) + l * 2;
      return `<div class="goal"><span class="gi">${u.icon}</span><div class="gt"><b>${u.name}</b> ${'★'.repeat(l)}${'☆'.repeat(u.max - l)}<br><small>Jetzt: ${u.desc(l)}${l < u.max ? ` · danach: ${u.desc(l + 1)}` : ''}</small></div>
        ${l >= u.max ? '<span class="small">Max ✔</span>' : S.level < req ? `<span class="lock">🔒 Lv ${req}</span>` : `<button class="btn${S.coins < cost ? ' dis' : ' go'}" data-u="${u.id}">Kaufen<br><small>${G.fmt(cost)} 🪙</small></button>`}</div>`;
    }).join('');
    wireClose(el);
    el.querySelectorAll<HTMLElement>('[data-u]').forEach(b => b.onclick = () => {
      const id = b.dataset.u as UpId, l = up(e, id);
      if (!G.spend(upCost(e, l))) return;
      getYard(e).up[id] = l + 1; audio.build(); toast('Verbessert! 💪', 'good'); G.changed();
    });
  });
}
function teamPanel() {
  const e = cur!;
  openSheet(el => {
    const cfg = cfgOf(e), w = wageOf(e);
    const rows = cfg.workers.map(x => `<div class="goal${isBuilt(e, x.id) ? ' done' : ''}"><span class="gi">${x.icon}</span><div class="gt"><b>${x.name}</b><br><small>trägt ${x.items.map(i => TITEMS[i].icon).join('')} von ${x.from.map(id => nodeById(e, id).name).join(' / ')} zu ${x.to.map(id => nodeById(e, id).name).join(' / ')}</small></div><span class="small">${isBuilt(e, x.id) ? `✔ ${w} 🪙/min` : 'Bauplatz 🪙'}</span></div>`).join('');
    const fm = `<div class="goal${isBuilt(e, 'foreman') ? ' done' : ''}"><span class="gi">👷‍♀️</span><div class="gt"><b>Vorarbeiterin</b><br><small>Das Gelände arbeitet weiter, während du auf dem Hof bist (solange das Spiel offen ist).</small></div><span class="small">${isBuilt(e, 'foreman') ? '✔' : 'Bauplatz 🪙'}</span></div>`;
    el.innerHTML = head('👥 Team', `Mitarbeiter stellst du auf den Bauplätzen mit Preisschild ein: einfach draufstellen, bis bezahlt ist. Lohn je ${w} 🪙/min.`) + rows + fm;
    wireClose(el);
  });
}
function intro() {
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox"><div class="big">🏭</div><h2>Dein Gelände</h2>
    <ul class="help">
      <li>👆 <b>Finger auflegen und ziehen</b> – so läuft deine Figur</li>
      <li>🌾 Über Felder und an Kisten laufen = <b>aufnehmen</b>, an Maschinen = <b>abgeben</b> und Fertiges abholen</li>
      <li>🟡 Der gelbe Pfeil zeigt, was als Nächstes zu tun ist</li>
      <li>🚚 Volle Lieferwagen fahren die Ware ins Lager</li>
      <li>🪙 Auf <b>Bauplätze mit Preisschild</b> stellen = Mitarbeiter, Maschinen und Förderbänder bauen</li>
      <li>🎮 An einer Maschine kannst du selbst anpacken – das geht schneller</li>
    </ul><button class="btn go big" id="mOk">Los geht's!</button></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mOk') as HTMLElement).onclick = () => m.classList.add('hidden');
}

// Nur für automatisierte Tests
export const _ydbg = () => ({ cur, me, joy, turbo, toScreen: (x: number, y: number) => ({ x: ox + x * scale, y: oy + y * scale }), pads: cur ? pads(cur) : [], rt: cur ? rt(cur) : null, getYard, cfg: cur ? cfgOf(cur) : null });
void G.has;
