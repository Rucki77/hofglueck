// ─────────────────────────────────────────────────────────────
//  Hofglück – Betriebe mit Lieferkette
//  Jedes Gebäude und jedes Gehege hat einen eigenen Betrieb mit
//  vier Arbeitsstationen. Am Anfang macht man alles von Hand,
//  später übernehmen Personal und Maschinen. Ein Vorarbeiter hält
//  den Betrieb am Laufen, während man auf dem Hof ist; mit der
//  Lieferkette stellt er selbst um, was gerade gebraucht wird.
// ─────────────────────────────────────────────────────────────
import { ITEMS, animalById, buildingById, recipeById, BUILDINGS, ANIMALS, EVENT_BUILDINGS } from './data';
import * as G from './game';
import { S, Entity, BizState } from './game';
import { BIZ, BizCfg, BIZ_MAX, BIZ_REQ, bizUpgradeCost, workerCost, machineCost, foremanCost, WORKER_SECS, MACHINE_SECS, MACHINE_MUL, BOOST, bufCap, WORKER_REQ, MACHINE_REQ, FOREMAN_REQ, LINK_REQ, wageOf, foremanWage } from './bizdata';
import { MECHS, MECH_HELP, Mech, K, MW, MH } from './stations';
import { emojiCanvas } from './sprites';
import { openSheet, closeSheet, toast, icon } from './ui';
import { audio } from './audio';
import { YARDS } from './yarddata';
import { openYard, yardBackground } from './yard';

interface Rec { id: string; inputs: [string, number][]; level: number }
const FOREMAN = 'Vorarbeiterin Inge|👷‍♀️';
const split = (s: string) => { const [n, e] = s.split('|'); return { name: n, icon: e }; };
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

// ── Daten je Betrieb ───────────────────────────────────────
export const hasBiz = (e: Entity) => (e.kind === 'building' || e.kind === 'pen') && !!BIZ[e.def];
const cfgOf = (e: Entity): BizCfg => BIZ[e.def];
function recipesOf(e: Entity): Rec[] {
  if (e.kind === 'pen') { const a = animalById.get(e.def)!; return [{ id: a.product, inputs: [[a.feed, 1]], level: a.level }]; }
  return buildingById.get(e.def)!.recipes.map(r => ({ id: r.id, inputs: r.inputs, level: r.level }));
}
const recOf = (e: Entity, id: string) => recipesOf(e).find(r => r.id === id) || recipesOf(e)[0];
const defLevel = (e: Entity) => e.kind === 'pen' ? animalById.get(e.def)!.level : buildingById.get(e.def)!.level;
const nameOf = (e: Entity) => e.kind === 'pen' ? animalById.get(e.def)!.name : buildingById.get(e.def)!.name;
const signOf = (e: Entity) => e.kind === 'pen' ? animalById.get(e.def)!.animalIcon : buildingById.get(e.def)!.sign;

export function getBiz(e: Entity): BizState {
  const n = cfgOf(e).stations.length;
  if (!e.biz) {
    const rs = recipesOf(e).filter(r => r.level <= S.level);
    e.biz = { lvl: 1, rec: (rs.find(r => r.inputs.every(([id, k]) => G.has(id, k))) || rs[0] || recipesOf(e)[0]).id, buf: [], pts: [], staff: [], mach: [], fore: 0, link: false, made: 0 };
  }
  const b = e.biz;
  for (const k of ['buf', 'pts', 'staff', 'mach'] as const) { const arr = b[k] as any[]; while (arr.length < n) arr.push(k === 'buf' ? [] : 0); }
  return b;
}

// Laufzeitdaten (nicht gespeichert)
const RT = new Map<number, { unpaid: boolean; acc: number; retry: number; linkT: number }>();
const rt = (e: Entity) => { let r = RT.get(e.id); if (!r) { r = { unpaid: false, acc: 0, retry: 0, linkT: 0 }; RT.set(e.id, r); } return r; };

const lastIdx = (e: Entity) => cfgOf(e).stations.length - 1;
function canStation(e: Entity, i: number) {
  const b = getBiz(e);
  return b.buf[i].length > 0 && (i === lastIdx(e) || b.buf[i + 1].length < bufCap(b.lvl));
}
function missingInputs(e: Entity): string {
  const b = getBiz(e), r = recOf(e, b.rec);
  if (e.kind === 'pen' && !(e.animals || 0)) return 'Keine Tiere im Gehege';
  if (r.level > S.level) return `Erst ab Level ${r.level}`;
  const miss = r.inputs.filter(([id, n]) => !G.has(id, n));
  return miss.length ? `Es fehlt: ${miss.map(([id, n]) => `${ITEMS.get(id)!.icon} ${Math.max(0, n - (S.inv[id] || 0))}`).join(' ')}` : '';
}
function whyStation(e: Entity, i: number) {
  const b = getBiz(e);
  if (!b.buf[i].length) return i === 0 ? (missingInputs(e) || 'Rohstoffe werden geholt…') : '⬅ Wartet auf Nachschub';
  if (i < lastIdx(e) && b.buf[i + 1].length >= bufCap(b.lvl)) return 'Ablage voll ➜ erst weiterarbeiten';
  return '';
}
const availStation = (e: Entity, i: number) => {
  const b = getBiz(e);
  const room = i === lastIdx(e) ? 99 : bufCap(b.lvl) - b.buf[i + 1].length;
  return Math.max(0, Math.min(b.buf[i].length, room));
};
const autoOf = (e: Entity, i: number) => { const b = getBiz(e); return b.staff[i] > 0 || b.mach[i] > 0; };
const fullyAuto = (e: Entity) => cfgOf(e).stations.every((_, i) => autoOf(e, i));
function autoRate(e: Entity, i: number) {
  const b = getBiz(e), r = rt(e);
  const s = r.unpaid ? 0 : b.staff[i];
  if (s > 0) return (1 / WORKER_SECS[s]) * (b.mach[i] ? MACHINE_MUL : 1);
  return b.mach[i] ? 1 / MACHINE_SECS : 0;
}
const outValue = (e: Entity) => ITEMS.get(getBiz(e).rec)?.value || 5;
export const bizBackground = (e: Entity) => YARDS[e.def] ? yardBackground(e) : !!e.biz && e.biz.fore > 0 && fullyAuto(e);
// Rückerstattung, wenn ein alter Betrieb zum Gelände umgebaut wird
export function bizRefund(e: Entity): number {
  const b = e.biz; if (!b) return 0;
  const Lv = defLevel(e); let sum = 0;
  for (let l = 1; l < b.lvl; l++) sum += bizUpgradeCost(Lv, l);
  for (const s of b.staff) for (let l = 0; l < s; l++) sum += workerCost(Lv, l);
  b.mach.forEach((m, i) => { if (m) sum += machineCost(Lv, i); });
  if (b.fore) sum += foremanCost(Lv);
  for (const q of b.buf) for (const id of q) G.addItem(id, 1);
  return sum;
}

// ── Ablauf ─────────────────────────────────────────────────
function pull(e: Entity) {
  const b = getBiz(e), r = recOf(e, b.rec);
  if (e.kind === 'pen' && !(e.animals || 0)) return;
  if (r.level > S.level) return;
  while (b.buf[0].length < 2 && r.inputs.every(([id, n]) => G.has(id, n))) {
    for (const [id, n] of r.inputs) G.addItem(id, -n);
    b.buf[0].push(r.id); G.changed();
  }
}
function deliverOut(e: Entity, id: string) {
  const b = getBiz(e), it = ITEMS.get(id)!;
  G.addItem(id, 1);
  if (e.kind === 'pen') { G.stat('animal:' + id); G.stat('animal'); }
  else {
    G.stat('produce:' + id); G.stat('produce');
    const ev = buildingById.get(e.def)!.event;
    if (ev) { S.ev[ev] = S.ev[ev] || { n: 0, claimed: 0 }; S.ev[ev].n++; }
    if (!S.stats['seen:' + id]) { S.stats['seen:' + id] = 1; G.stat('variety'); }
  }
  G.stat('biz'); b.made++;
  G.addXp(it.xp);
  if (cur === e) { addFloat(MW - 40, STRIP_Y + 60, `+1 ${it.icon}`, '#fff59d'); outFlash = 0.6; }
  G.changed();
}
function process(e: Entity) {
  const b = getBiz(e), n = cfgOf(e).stations.length;
  for (let i = n - 1; i >= 0; i--) {
    while (b.pts[i] >= 1 && canStation(e, i)) {
      b.pts[i] -= 1;
      const u = b.buf[i].shift()!;
      if (i < n - 1) b.buf[i + 1].push(u); else deliverOut(e, u);
      if (cur === e && i < n - 1) cardFlash[i + 1] = 0.5;
    }
    if (!canStation(e, i)) b.pts[i] = Math.min(b.pts[i], 0.999);
    b.pts[i] = Math.max(0, b.pts[i]);
  }
}
function work(e: Entity, i: number, q: number): boolean {
  const b = getBiz(e);
  if (q < 0) { b.pts[i] = Math.max(0, b.pts[i] + q); return true; }
  if (!canStation(e, i)) return false;
  b.pts[i] += q * (b.mach[i] ? BOOST : 1);
  process(e);
  G.changed();
  return true;
}
function chooseLinked(e: Entity) {
  const b = getBiz(e);
  const opts = recipesOf(e).filter(r => r.level <= S.level && r.inputs.every(([id, n]) => G.has(id, n)));
  if (!opts.length) return;
  let best = b.rec, bestS = 0;
  for (const r of opts) {
    const s = demand(r.id) / (1 + (S.inv[r.id] || 0) / 4);
    if (s > bestS) { bestS = s; best = r.id; }
  }
  if (best !== b.rec && bestS > 0) b.rec = best;
}
function demand(id: string) {
  let d = 0;
  for (const o of S.ents) if (o.biz && hasBiz(o)) { const r = recOf(o, o.biz.rec); if (r.inputs.some(([x]) => x === id)) d += 3; }
  for (const sh of S.shop.shelves) if ((sh.auto === id || sh.item === id) && sh.n < 4) d += 2;
  for (const o of S.orders) for (const [x, n] of o.items) if (x === id && (S.inv[x] || 0) < n) d += 2;
  return d;
}
function tickEnt(e: Entity, dt: number, active: boolean) {
  const b = getBiz(e), r = rt(e);
  if (!active && !bizBackground(e)) return;
  if (b.link && b.lvl >= LINK_REQ) { r.linkT -= dt; if (r.linkT <= 0) { r.linkT = 8; if (!b.buf[0].length) chooseLinked(e); } }
  pull(e);
  const n = cfgOf(e).stations.length, V = outValue(e);
  let wage = 0;
  for (let i = 0; i < n; i++) {
    const rate = autoRate(e, i);
    if (rate > 0 && canStation(e, i)) {
      b.pts[i] += rate * dt;
      if (b.staff[i] > 0 && !r.unpaid) wage += wageOf(V, b.staff[i]);
    }
  }
  if (!active && b.fore) wage += foremanWage(V);
  process(e);
  r.acc += wage * dt / 60;
  if (r.unpaid) { r.retry -= dt; if (r.retry <= 0) { r.retry = 10; if (S.coins >= 1) { r.unpaid = false; toast(`${nameOf(e)}: Das Personal arbeitet wieder 👍`, 'good'); } } }
  if (r.acc >= 1) {
    const k = Math.floor(r.acc);
    if (S.coins >= k) { S.coins -= k; r.acc -= k; G.stat('bizwages', k); G.changed(); }
    else if (!r.unpaid) { r.unpaid = true; r.retry = 10; r.acc = 0; toast(`${nameOf(e)}: Nicht genug Münzen für Löhne – das Personal macht Pause`, 'bad'); }
  }
}
export function bizTick(dt: number) {
  if (G.visiting || document.hidden) return;
  for (const e of S.ents) if (e.biz && hasBiz(e) && !YARDS[e.def]) tickEnt(e, dt, open && cur === e);
}

// ── Bildschirm ─────────────────────────────────────────────
const LW = 420, LH = 700, STRIP_Y = 6, AREA_Y = 166, FOOT_Y = AREA_Y + MH + 6;
let root: HTMLElement | null = null, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let scale = 1, ox = 0, oy = 0, DPR = 1;
let open = false, cur: Entity | null = null, sel = 0;
let mechs: Mech[] = [];
let anim = 0, lastT = performance.now(), shakeT = 0, outFlash = 0;
const cardFlash = [0, 0, 0, 0, 0];
const floats: { x: number; y: number; text: string; color: string; t: number }[] = [];
const addFloat = (x: number, y: number, text: string, color = '#fff') => floats.push({ x, y, text, color, t: 0 });
export const bizOpen = () => open;

function kFor(e: Entity, i: number): K {
  const tok = (t: string) => {
    const b = getBiz(e);
    const r = recOf(e, b.buf[i][0] || b.rec);
    if (!t.startsWith('$')) return t;
    if (t === '$out') return ITEMS.get(r.id)!.icon;
    if (t === '$main') return ITEMS.get(r.inputs[0][0])!.icon;
    const m = /^\$in(\d)$/.exec(t);
    if (m) { const inp = r.inputs[Math.min(r.inputs.length - 1, +m[1] - 1)]; return ITEMS.get(inp[0])!.icon; }
    return '';
  };
  return {
    ctx: null as unknown as CanvasRenderingContext2D,
    get t() { return anim; },
    can: () => canStation(e, i),
    avail: () => availStation(e, i),
    why: () => whyStation(e, i),
    work: (q, x, y) => { const ok = work(e, i, q); if (ok && q > 0) addFloat(x, AREA_Y + y, q > 1.05 ? '+1 ✨' : '+1', q > 1.05 ? '#fff59d' : '#ffffff'); if (q < 0) addFloat(x, AREA_Y + y, '−', '#ffcdd2'); return ok; },
    lose: () => { const b = getBiz(e); if (b.buf[i].length) { b.buf[i].shift(); G.changed(); } },
    float: (x, y, text, color) => addFloat(x, AREA_Y + y, text, color),
    shake: () => { shakeT = 0.3; },
    tok,
    ins: () => recOf(e, getBiz(e).buf[i][0] || getBiz(e).rec).inputs.map(([id]) => ITEMS.get(id)!.icon),
  } as K;
}

export function openBiz(e: Entity) {
  if (YARDS[e.def]) { openYard(e); return; }
  if (!hasBiz(e)) return;
  if (e.kind === 'pen' && !(e.animals || 0)) { toast('Hol dir zuerst ein paar Tiere ins Gehege', 'info'); return; }
  getBiz(e);
  if (!root) build();
  closeSheet();
  cur = e; open = true;
  mechs = cfgOf(e).stations.map((st, i) => { const k = kFor(e, i); const m = MECHS[st.m](k, st.p || {}); (m as any)._k = k; return m; });
  const b = getBiz(e);
  sel = Math.max(0, b.buf.findIndex((_, i) => canStation(e, i)));
  root!.classList.remove('hidden');
  document.body.classList.add('inbiz');
  resize(); hud();
  audio.click();
  if (!S.stats['biz:intro']) { S.stats['biz:intro'] = 1; setTimeout(intro, 250); }
}
export function closeBiz() {
  open = false;
  root?.classList.add('hidden');
  document.body.classList.remove('inbiz');
  closeSheet();
  if (cur && !bizBackground(cur) && getBiz(cur).buf.some(x => x.length)) toast('Betrieb pausiert – mit Vorarbeiterin läuft er weiter, während du auf dem Hof bist', 'info');
  cur = null; mechs = [];
}
function build() {
  root = document.createElement('div');
  root.className = 'shopscreen bizscreen hidden';
  root.innerHTML = `<canvas></canvas>
    <div class="shop-top"><button class="btn" id="bzBack">⬅ Hof</button><div class="shop-title"><b id="bzTitle"></b><small id="bzSub"></small></div><div class="pill coins">🪙 <b id="bzCoins">0</b></div></div>
    <div class="shop-info" id="bzInfo"></div>
    <div class="shop-bar">
      <button class="tb" id="bzProd"><span>🧺</span><i>Produkt</i></button>
      <button class="tb" id="bzStaff"><span>👥</span><i>Personal</i></button>
      <button class="tb" id="bzMach"><span>⚙️</span><i>Maschinen</i></button>
      <button class="tb" id="bzUp"><span>⬆️</span><i>Ausbau</i></button>
    </div>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas')!;
  ctx = cv.getContext('2d')!;
  window.addEventListener('resize', () => { if (open) resize(); });
  (root.querySelector('#bzBack') as HTMLElement).onclick = () => { audio.click(); closeBiz(); };
  (root.querySelector('#bzProd') as HTMLElement).onclick = () => { audio.click(); productPanel(); };
  (root.querySelector('#bzStaff') as HTMLElement).onclick = () => { audio.click(); staffPanel(); };
  (root.querySelector('#bzMach') as HTMLElement).onclick = () => { audio.click(); machinePanel(); };
  (root.querySelector('#bzUp') as HTMLElement).onclick = () => { audio.click(); upgradePanel(); };
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
}
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2.5);
  const W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const topPad = 92, botPad = 88;
  scale = Math.min(W / LW, (H - topPad - botPad) / LH);
  ox = (W - LW * scale) / 2; oy = topPad + ((H - topPad - botPad) - LH * scale) / 2;
}
let hudKey = '';
function hud() {
  if (!root || !cur) return;
  const e = cur, b = getBiz(e), it = ITEMS.get(b.rec)!, r = recOf(e, b.rec);
  const can = Math.min(...r.inputs.map(([id, n]) => Math.floor((S.inv[id] || 0) / n)));
  const key = [S.coins, b.lvl, b.rec, b.made, can, rt(e).unpaid, b.fore, b.link, S.inv[b.rec] || 0].join('|');
  if (key === hudKey) return; hudKey = key;
  (root.querySelector('#bzTitle') as HTMLElement).textContent = `${signOf(e)} ${cfgOf(e).title}`;
  (root.querySelector('#bzSub') as HTMLElement).textContent = `Betriebsstufe ${b.lvl}${b.fore ? ' · 👷‍♀️' : ''}${b.link && b.lvl >= LINK_REQ ? ' · 🔗' : ''}`;
  (root.querySelector('#bzCoins') as HTMLElement).textContent = G.fmt(S.coins);
  (root.querySelector('#bzInfo') as HTMLElement).innerHTML = `${icon(b.rec)} <b>${esc(it.name)}</b> · Rohstoffe: ${r.inputs.map(([id]) => `${ITEMS.get(id)!.icon}${G.fmt(S.inv[id] || 0)}`).join(' ')} <small>(reicht für ${can})</small> · Lager ${G.fmt(S.inv[b.rec] || 0)}${rt(e).unpaid ? ' · 💤' : ''}`;
}

// ── Eingabe ────────────────────────────────────────────────
let held = false;
const toL = (ev: PointerEvent) => ({ x: (ev.clientX - ox) / scale, y: (ev.clientY - oy) / scale });
function onDown(ev: PointerEvent) {
  if (!cur) return;
  const p = toL(ev);
  try { cv.setPointerCapture(ev.pointerId); } catch { /* egal */ }
  if (p.y < STRIP_Y + 100) {
    const n = mechs.length, w = (LW - 16) / n;
    const i = Math.floor((p.x - 8) / w);
    if (i >= 0 && i < n && i !== sel) { sel = i; audio.click(); }
    return;
  }
  if (p.y >= FOOT_Y) { staffPanel(); audio.click(); return; }
  if (p.y >= AREA_Y && p.y < AREA_Y + MH) { held = true; mechs[sel]?.down?.(p.x, p.y - AREA_Y); }
}
function onMove(ev: PointerEvent) { if (!held || !cur) return; const p = toL(ev); mechs[sel]?.move?.(p.x, p.y - AREA_Y); }
function onUp(ev: PointerEvent) { if (!held || !cur) return; held = false; const p = toL(ev); mechs[sel]?.up?.(p.x, p.y - AREA_Y); }

// ── Zeichnen ───────────────────────────────────────────────
function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function E(ic: string, x: number, y: number, s: number, a = 1) { if (a !== 1) ctx.globalAlpha = a; ctx.drawImage(emojiCanvas(ic, 64), x - s * 0.625, y - s * 0.625, s * 1.25, s * 1.25); ctx.globalAlpha = 1; }
function T(s: string, x: number, y: number, size = 14, col = '#4a3424', align: CanvasTextAlign = 'center', weight = 700) { ctx.font = `${weight} ${size}px Fredoka, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(s, x, y); }
function wrap(s: string, maxW: number, size: number) {
  ctx.font = `500 ${size}px Fredoka, sans-serif`;
  const words = s.split(' '), lines: string[] = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
function fit(s: string, maxW: number, size: number) { ctx.font = `700 ${size}px Fredoka, sans-serif`; if (ctx.measureText(s).width <= maxW) return s; while (s.length > 3 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }

export function bizFrame() {
  const t = performance.now(); const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; anim += dt;
  if (!cur) return;
  const e = cur, b = getBiz(e), cfg = cfgOf(e);
  shakeT = Math.max(0, shakeT - dt); outFlash = Math.max(0, outFlash - dt);
  for (let i = 0; i < cardFlash.length; i++) cardFlash[i] = Math.max(0, cardFlash[i] - dt);
  mechs.forEach((m, i) => { if (i === sel) m.update(dt); });
  hud();
  const W = innerWidth, H = innerHeight;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#6b4a2f'); bg.addColorStop(1, '#3f2a1a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
  // Lieferkette oben
  const n = cfg.stations.length, cw = (LW - 16) / n;
  for (let i = 0; i < n; i++) {
    const st = cfg.stations[i], x = 8 + i * cw, y = STRIP_Y, w = cw - 10, h = 94;
    const on = i === sel, can = canStation(e, i), auto = autoRate(e, i) > 0;
    ctx.fillStyle = on ? '#fff6dc' : can ? 'rgba(255,248,232,.9)' : 'rgba(255,248,232,.55)';
    rr(x, y + (on ? 0 : 3), w, h, 14); ctx.fill();
    ctx.strokeStyle = on ? '#f4a72c' : cardFlash[i] > 0 ? '#9be36a' : 'rgba(93,58,29,.4)'; ctx.lineWidth = on ? 4 : cardFlash[i] > 0 ? 3 : 2; ctx.stroke();
    E(st.i, x + 22, y + 24, 30);
    const q = b.buf[i].length;
    if (q > 0) { ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.arc(x + w - 16, y + 18, 13, 0, 7); ctx.fill(); T(String(q), x + w - 16, y + 18, 13, '#fff'); }
    T(fit(st.n, w - 10, 12), x + w / 2, y + 52, 12, '#4a3424');
    const wk = b.staff[i] > 0 ? split(st.w).icon : '';
    if (wk) E(wk, x + 16, y + 74, 20, rt(e).unpaid ? 0.4 : 1);
    if (b.mach[i]) E(split(st.x).icon, x + 38, y + 74, 18);
    ctx.fillStyle = 'rgba(0,0,0,.15)'; rr(x + 52, y + 70, w - 60, 8, 4); ctx.fill();
    ctx.fillStyle = auto ? '#66bb6a' : '#ffb74d'; rr(x + 52, y + 70, (w - 60) * Math.min(1, b.pts[i]), 8, 4); ctx.fill();
    if (i < n - 1) T('›', x + w + 5, y + h / 2, 22, '#ffe0b2');
  }
  if (outFlash > 0) { ctx.globalAlpha = outFlash / 0.6; E(ITEMS.get(b.rec)!.icon, LW - 30, STRIP_Y + 110, 26); ctx.globalAlpha = 1; }
  // Stationskopf
  const st = cfg.stations[sel];
  T(`${sel + 1}/${n} · ${st.n}`, 14, 118, 18, '#fff8e8', 'left');
  wrap(st.h || MECH_HELP[st.m], LW - 28, 12.5).slice(0, 2).forEach((l, i) => T(l, 14, 138 + i * 15, 12.5, '#ffe0b2', 'left', 500));
  // Station
  ctx.save();
  ctx.translate(shakeT > 0 ? Math.sin(anim * 60) * 5 * shakeT : 0, AREA_Y);
  rr(0, 0, MW, MH, 18); ctx.save(); ctx.clip();
  const m = mechs[sel];
  if (m) { const k = (m as any)._k as K; (k as any).ctx = ctx; m.draw(); }
  ctx.restore();
  ctx.restore();
  // Fußzeile: Personal & Maschine dieser Station
  const fy = FOOT_Y;
  ctx.fillStyle = 'rgba(255,248,232,.92)'; rr(8, fy, LW - 16, LH - fy - 6, 14); ctx.fill();
  const wk = split(st.w), mc = split(st.x), s = b.staff[sel];
  E(s ? wk.icon : '👤', 32, fy + 26, 30, s ? 1 : 0.45);
  const rate = autoRate(e, sel);
  T(s ? `${wk.name} ${'★'.repeat(s)}${'☆'.repeat(3 - s)}` : b.lvl < WORKER_REQ[1] ? `Personal ab Betriebsstufe ${WORKER_REQ[1]}` : 'Noch niemand eingestellt', 56, fy + 18, 13, '#4a3424', 'left');
  T(rate > 0 ? `arbeitet: 1 Stück / ${Math.round(1 / rate)} s${rt(e).unpaid && s ? ' (Pause 💤)' : ''}` : 'Hier machst du alles von Hand', 56, fy + 36, 12, '#7b5e3b', 'left', 500);
  E(mc.icon, LW - 150, fy + 26, 24, b.mach[sel] ? 1 : 0.35);
  T(fit(mc.name, 110, 12), LW - 132, fy + 18, 12, '#4a3424', 'left');
  T(b.mach[sel] ? 'läuft ✔' : b.lvl < MACHINE_REQ ? `ab Stufe ${MACHINE_REQ}` : 'nicht gekauft', LW - 132, fy + 36, 12, '#7b5e3b', 'left', 500);
  const nb = sel < n - 1 ? `Ablage ➜ ${b.buf[sel + 1].length}/${bufCap(b.lvl)}` : `➜ Lager: ${G.fmt(S.inv[b.rec] || 0)} ${ITEMS.get(b.rec)!.icon}`;
  T(nb, LW / 2, fy + 62, 13, '#5d3a1d');
  ctx.fillStyle = 'rgba(0,0,0,.12)'; rr(40, fy + 74, LW - 80, 6, 3); ctx.fill();
  ctx.fillStyle = '#66bb6a'; rr(40, fy + 74, (LW - 80) * Math.min(1, b.pts[sel]), 6, 3); ctx.fill();
  // Schwebetexte
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt;
    if (f.t > 1.1) { floats.splice(i, 1); continue; }
    ctx.globalAlpha = 1 - f.t / 1.1;
    ctx.font = '700 18px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,25,15,.85)'; ctx.strokeText(f.text, f.x, f.y - f.t * 46);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 46);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ── Panels ─────────────────────────────────────────────────
const head = (title: string, sub = '') => `<div class="sh-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="close" data-close>✕</button></div>`;
const wireClose = (el: HTMLElement) => el.querySelectorAll<HTMLElement>('[data-close]').forEach(b => b.onclick = () => { audio.click(); closeSheet(); });
const L = () => defLevel(cur!);

function producersOf(id: string): string[] {
  const it = ITEMS.get(id);
  if (!it) return [];
  if (it.kind === 'crop') return ['🌱 Feld'];
  if (it.kind === 'fruit') return ['🌳 Obstbaum'];
  const out: string[] = [];
  for (const a of ANIMALS) if (a.product === id) out.push(`${a.animalIcon} ${a.name}`);
  for (const b of [...BUILDINGS, ...EVENT_BUILDINGS]) if (b.recipes.some(r => r.id === id)) out.push(`${b.sign} ${b.name}`);
  return out;
}
function consumersOf(id: string): string[] {
  const out = new Set<string>();
  for (const o of S.ents) if (o.kind === 'building') { const b = buildingById.get(o.def)!; if (b.recipes.some(r => r.inputs.some(([x]) => x === id))) out.add(`${b.sign} ${b.name}`); }
  if (S.shop.shelves.some(sh => sh.item === id || sh.auto === id)) out.add('🏪 Hofladen');
  return [...out];
}
function productPanel() {
  const e = cur!;
  openSheet(el => {
    const b = getBiz(e);
    const list = recipesOf(e).map(r => {
      const it = ITEMS.get(r.id)!, lock = r.level > S.level, can = !lock && r.inputs.every(([id, n]) => G.has(id, n));
      return `<button class="recipe${lock ? ' locked' : ''}${can ? ' can' : ''}${r.id === b.rec ? ' sel' : ''}" data-r="${r.id}">
        <div class="r-out">${icon(r.id, true)}</div>
        <div class="r-t"><b>${esc(it.name)}${r.id === b.rec ? ' ✔' : ''}</b>${lock ? `<small>🔒 Level ${r.level}</small>` : `<div class="r-in">${r.inputs.map(([id, n]) => `<span class="${G.has(id, n) ? 'ok' : 'no'}">${icon(id)}${S.inv[id] || 0}/${n}</span>`).join('')}</div><small>⭐${it.xp} pro Stück</small>`}</div></button>`;
    }).join('');
    const r = recOf(e, b.rec);
    const from = r.inputs.map(([id]) => `${ITEMS.get(id)!.icon} von ${producersOf(id).join(', ') || '–'}`).join('<br>');
    const to = consumersOf(b.rec);
    el.innerHTML = head('🧺 Was wird hergestellt?', 'Neue Rohstoffe werden für das gewählte Produkt geholt. Was schon in der Kette ist, wird fertig gemacht.') +
      `<div class="recipes">${list}</div>
      <h3 class="evh">🔗 Lieferkette</h3>
      <div class="chainbox"><div><small>Rohstoffe</small><p>${from}</p></div><div class="arrow">➜</div><div><small>${esc(cfgOf(e).title)}</small><p>${icon(b.rec, true)}</p></div><div class="arrow">➜</div><div><small>Wird gebraucht von</small><p>${to.length ? to.join('<br>') : '📦 Lager & Aufträge'}</p></div></div>
      ${b.lvl >= LINK_REQ ? `<label class="sw"><input type="checkbox" id="link" ${b.link ? 'checked' : ''}><span>🔗 Automatisch liefern: Der Betrieb stellt selbst auf das um, was andere Betriebe, der Hofladen und Aufträge gerade brauchen</span></label>` : `<p class="small">🔒 Ab Betriebsstufe ${LINK_REQ}: Automatische Lieferkette – der Betrieb wählt selbst, was gerade gebraucht wird.</p>`}`;
    wireClose(el);
    el.querySelectorAll<HTMLElement>('[data-r]').forEach(btn => btn.onclick = () => {
      const rr2 = recOf(e, btn.dataset.r!);
      if (rr2.level > S.level) { audio.error(); toast(`Ab Level ${rr2.level}`, 'bad'); return; }
      b.rec = rr2.id; audio.click(); G.changed(); hudKey = '';
    });
    const lk = el.querySelector('#link') as HTMLInputElement | null; if (lk) lk.onchange = () => { b.link = lk.checked; rt(e).linkT = 0; G.changed(); hudKey = ''; };
  });
}
function staffPanel() {
  const e = cur!;
  openSheet(el => {
    const b = getBiz(e), V = outValue(e), cfg = cfgOf(e);
    const total = cfg.stations.reduce((a, _, i) => a + wageOf(V, b.staff[i]), 0) + (b.fore ? foremanWage(V) : 0);
    const rows = cfg.stations.map((st, i) => {
      const w = split(st.w), s = b.staff[i];
      const req = WORKER_REQ[Math.min(3, s + 1)];
      const cost = s < 3 ? workerCost(L(), s) : 0;
      return `<div class="goal staff"><span class="gi">${w.icon}</span><div class="gt"><b>${esc(w.name)}</b> ${s ? `<span class="stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span>` : ''}<br><small>${st.i} ${esc(st.n)} · ${s ? `1 Stück / ${WORKER_SECS[s]} s · Lohn ${G.fmt(wageOf(V, s))} 🪙/min` : `Lohn ab ${G.fmt(wageOf(V, 1))} 🪙/min`}${s < 3 ? ` · danach ${WORKER_SECS[s + 1]} s` : ''}</small></div>
        ${s >= 3 ? '<span class="small">Profi ✔</span>' : b.lvl < req ? `<span class="lock">🔒 Stufe ${req}</span>` : `<button class="btn${S.coins < cost ? ' dis' : ' go'}" data-hire="${i}">${s ? 'Schulen' : 'Einstellen'}<br><small>${G.fmt(cost)} 🪙</small></button>`}
        ${s ? `<button class="btn ghost" data-fire="${i}" title="Stufe zurück">✖</button>` : ''}</div>`;
    }).join('');
    const fm = split(FOREMAN), fc = foremanCost(L());
    const foreRow = `<div class="goal staff"><span class="gi">${fm.icon}</span><div class="gt"><b>${fm.name}</b><br><small>Hält den Betrieb am Laufen, während du auf dem Hof bist (nur solange das Spiel offen ist). Braucht an jeder Station Personal oder eine Maschine. Lohn ${G.fmt(foremanWage(V))} 🪙/min.</small></div>
      ${b.fore ? `<button class="btn ghost" id="fireFore">✖</button>` : b.lvl < FOREMAN_REQ ? `<span class="lock">🔒 Stufe ${FOREMAN_REQ}</span>` : `<button class="btn${S.coins < fc ? ' dis' : ' go'}" id="hireFore">Einstellen<br><small>${G.fmt(fc)} 🪙</small></button>`}</div>`;
    el.innerHTML = head('👥 Personal', `Löhne zusammen: ${G.fmt(total)} 🪙/min – nur, wenn wirklich gearbeitet wird`) + rows + `<h3 class="evh">Betrieb ohne dich</h3>` + foreRow +
      (b.fore && !fullyAuto(e) ? '<p class="small">⚠️ Es fehlt noch an mindestens einer Station Personal oder eine Maschine – sonst pausiert der Betrieb, wenn du ihn verlässt.</p>' : '');
    wireClose(el);
    el.querySelectorAll<HTMLElement>('[data-hire]').forEach(btn => btn.onclick = () => {
      const i = +btn.dataset.hire!, s = b.staff[i];
      if (!G.spend(workerCost(L(), s))) return;
      b.staff[i] = s + 1; G.stat('biz:hire');
      const w = split(cfgOf(e).stations[i].w);
      toast(s ? `${w.name} ist jetzt besser geschult!` : `${w.icon} ${w.name} arbeitet jetzt für dich!`, 'good'); audio.build(); G.changed();
    });
    el.querySelectorAll<HTMLElement>('[data-fire]').forEach(btn => btn.onclick = () => { const i = +btn.dataset.fire!; b.staff[i] = Math.max(0, b.staff[i] - 1); G.changed(); });
    const hf = el.querySelector('#hireFore') as HTMLElement | null; if (hf) hf.onclick = () => { if (!G.spend(fc)) return; b.fore = 1; toast(`${fm.icon} ${fm.name} übernimmt, wenn du weg bist!`, 'good'); audio.build(); G.changed(); };
    const ff = el.querySelector('#fireFore') as HTMLElement | null; if (ff) ff.onclick = () => { b.fore = 0; G.changed(); };
  });
}
function machinePanel() {
  const e = cur!;
  openSheet(el => {
    const b = getBiz(e);
    el.innerHTML = head('⚙️ Maschinen', `Eine Maschine arbeitet allein (1 Stück / ${MACHINE_SECS} s, ohne Lohn), macht dein Personal ${Math.round((MACHINE_MUL - 1) * 100)} % schneller und deine Handgriffe ${Math.round((BOOST - 1) * 100)} % ergiebiger.`) +
      cfgOf(e).stations.map((st, i) => {
        const m = split(st.x), cost = machineCost(L(), i);
        return `<div class="goal"><span class="gi">${m.icon}</span><div class="gt"><b>${esc(m.name)}</b><br><small>${st.i} ${esc(st.n)}</small></div>
          ${b.mach[i] ? '<span class="small">✔ läuft</span>' : b.lvl < MACHINE_REQ ? `<span class="lock">🔒 Stufe ${MACHINE_REQ}</span>` : `<button class="btn${S.coins < cost ? ' dis' : ' go'}" data-m="${i}">Kaufen<br><small>${G.fmt(cost)} 🪙</small></button>`}</div>`;
      }).join('');
    wireClose(el);
    el.querySelectorAll<HTMLElement>('[data-m]').forEach(btn => btn.onclick = () => {
      const i = +btn.dataset.m!;
      if (!G.spend(machineCost(L(), i))) return;
      b.mach[i] = 1; G.stat('biz:machine');
      toast(`${split(cfgOf(e).stations[i].x).icon} ${split(cfgOf(e).stations[i].x).name} läuft!`, 'good'); audio.build(); G.changed();
    });
  });
}
const PERKS = ['Alles von Hand', 'Erstes Personal · größere Ablagen', 'Maschinen · Personal-Schulung', 'Vorarbeiterin · Profi-Personal', 'Automatische Lieferkette'];
function upgradePanel() {
  const e = cur!;
  openSheet(el => {
    const b = getBiz(e), lvl = b.lvl;
    const req = defLevel(e) + (BIZ_REQ[lvl] || 0), cost = bizUpgradeCost(defLevel(e), lvl);
    el.innerHTML = head(`⬆️ ${esc(cfgOf(e).title)} ausbauen`, `Betriebsstufe ${lvl} von ${BIZ_MAX} · Ablagen fassen ${bufCap(lvl)} Stück · ${b.made} Stück hergestellt`) +
      PERKS.map((p, i) => `<div class="goal${i < lvl ? ' done' : ''}"><span class="gi">${i < lvl ? '✅' : '🔒'}</span><div class="gt"><b>Stufe ${i + 1}</b><br><small>${p}</small></div>${i === lvl ? (S.level < req ? `<span class="lock">🔒 Lv ${req}</span>` : `<button class="btn${S.coins < cost ? ' dis' : ' go'}" id="bup">Ausbauen<br><small>${G.fmt(cost)} 🪙</small></button>`) : ''}</div>`).join('') +
      `<p class="small">Tipp: Der Betrieb läuft nur, solange du ihn geöffnet hast – mit der Vorarbeiterin (ab Stufe ${FOREMAN_REQ}) auch, während du auf dem Hof spielst.</p>`;
    wireClose(el);
    const u = el.querySelector('#bup') as HTMLElement | null;
    if (u) u.onclick = () => { if (S.level < req) return; if (!G.spend(cost)) return; b.lvl++; G.stat('biz:upgrade'); toast(`${cfgOf(e).title} ist jetzt Betriebsstufe ${b.lvl}! 🎉`, 'good'); audio.levelup(); G.changed(); hudKey = ''; };
  });
}
function intro() {
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox"><div class="big">🏭</div><h2>Dein Betrieb</h2>
    <ul class="help">
      <li>🔗 Oben siehst du die <b>Lieferkette</b> – vier Stationen hintereinander</li>
      <li>👆 Station antippen und <b>von Hand arbeiten</b>: Jeder Handgriff schiebt ein Stück weiter</li>
      <li>🔴 Rote Zahl = so viele Stücke warten dort</li>
      <li>👥 Später <b>Personal</b> einstellen und ⚙️ <b>Maschinen</b> kaufen – dann läuft es fast von allein</li>
      <li>👷‍♀️ Mit der Vorarbeiterin arbeitet der Betrieb weiter, während du auf dem Hof bist</li>
    </ul><button class="btn go big" id="mOk">Los geht's!</button></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mOk') as HTMLElement).onclick = () => m.classList.add('hidden');
}

// Nur für automatisierte Tests
export const _dbg = () => ({ cur, sel, mechs, cfg: cur ? cfgOf(cur) : null, toScreen: (x: number, y: number) => ({ x: ox + x * scale, y: oy + y * scale }), AREA_Y, setSel: (i: number) => { sel = i; }, getBiz, canStation, rt });
void recipeById;
