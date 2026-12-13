// ─────────────────────────────────────────────────────────────
//  Hofladen – Mini-Spiel: Regale befüllen, Kundschaft bedienen,
//  Personal einstellen und den Laden ausbauen
// ─────────────────────────────────────────────────────────────
import {
  ITEMS, SHOP_SHELVES, SHELF_TYPES, SHOP_MAX_LEVEL, SHOP_UPGRADE_LEVEL, STAFF, SHOP_EXTRAS, REGULARS,
  shopCapacity, shopMaxCustomers, shopUpgradeCost, shelfAccepts, shopPrice, staffHireCost, staffWage, shopExtraCost, sellPrice,
  type ShelfType, type StaffDef,
} from './data';
import * as G from './game';
import { S, fmt } from './game';
import { openSheet, closeSheet, toast, icon } from './ui';
import { emojiCanvas, shade } from './sprites';
import { audio } from './audio';

// ── Persistente Hilfen ─────────────────────────────────────
const st = () => S.shop;
export function shelfTypes(): ShelfType[] { return SHOP_SHELVES[st().level - 1]; }
function syncShelves() {
  const n = shelfTypes().length;
  while (st().shelves.length < n) st().shelves.push({ item: null, n: 0, auto: null });
  if (st().shelves.length > n) st().shelves.length = n;
}
export const stars = () => 1 + Math.min(100, Math.max(0, st().rep)) / 25;
const hasExtra = (id: string) => st().extras.includes(id);
const patienceMul = () => 1 + (hasExtra('flowers') ? 0.1 : 0) + (hasExtra('radio') ? 0.1 : 0) + (hasExtra('coffee') ? 0.2 : 0);
const cap = () => shopCapacity(st().level);
function today() { const d = G.today(); if (st().today.day !== d) st().today = { day: d, revenue: 0, served: 0, lost: 0, wages: 0 }; return st().today; }

// ── Szene (logische Koordinaten) ───────────────────────────
const LW = 420, LH = 700;
const ENTRY = { x: 470, y: 560 };
const REG = { x: 112, y: 628 };          // Platz der Kundin an der Kasse
const COUNTER = { x: 18, y: 520, w: 190, h: 82 };
function shelfRect(i: number) {
  const row = i < 5 ? 0 : 1, col = i % 5;
  const x = 12 + col * 80, w = 72;
  return row === 0 ? { x, y: 112, w, h: 150, row } : { x, y: 330, w, h: 112, row };
}
const standSpot = (i: number) => { const r = shelfRect(i); return { x: r.x + r.w / 2, y: r.y + r.h + (r.row === 0 ? 34 : 30) }; };
const queueSpot = (i: number) => ({ x: REG.x + i * 46, y: REG.y + (i > 0 ? 18 : 0) });

// ── Kundschaft ─────────────────────────────────────────────
interface Cust {
  id: number; x: number; y: number; tx: number; ty: number;
  state: 'enter' | 'pick' | 'toQueue' | 'queue' | 'leave';
  plan: number[]; pickT: number;
  items: { id: string; price: number }[]; scanned: number;
  wish: string | null; wishOk: boolean;
  patience: number; maxPat: number;
  look: { body: string; hair: string; skin: string; hat: string; tall: number };
  reg: string | null; mood: '' | 'happy' | 'angry' | 'sad'; step: number; bubbleT: number;
}
let custs: Cust[] = [];
let nextCust = 1, spawnT = 3, scanT = 0, stockT = 0, wageT = 60, unpaid = false, crierT = 0;
const floats: { x: number; y: number; text: string; color: string; t: number }[] = [];
let stockerVisit: { shelf: number; t: number } | null = null;
let regFlash = 0;

const SKINS = ['#f6d1b1', '#e8b48f', '#c98e64', '#8d5a3b', '#f1c9a5'];
const BODIES = ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4db6ac', '#f06292', '#7986cb', '#a1887f'];
const HAIRS = ['#3e2723', '#6d4c41', '#fbc02d', '#212121', '#bf360c', '#9e9e9e'];
const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function sellableUnlocked() {
  return [...ITEMS.values()].filter(it => it.level <= S.level && shelfTypes().some(t => shelfAccepts(t, it.id))).map(it => it.id);
}
function spawn() {
  const sh = st().shelves;
  const stocked = sh.map((s, i) => ({ s, i })).filter(x => x.s.item && x.s.n > 0);
  const known = REGULARS.filter(r => r.favs.some(f => ITEMS.get(f) && ITEMS.get(f)!.level <= S.level));
  const reg = Math.random() < 0.18 && known.length ? rnd(known) : null;
  let wish: string | null = null;
  if (reg) {
    const opts = reg.favs.filter(f => ITEMS.get(f) && ITEMS.get(f)!.level <= S.level);
    const stockedFav = opts.filter(f => stocked.some(x => x.s.item === f));
    wish = stockedFav.length && Math.random() < 0.7 ? rnd(stockedFav) : rnd(opts);
  } else if (Math.random() < 0.3) {
    wish = stocked.length && Math.random() < 0.65 ? rnd(stocked).s.item : rnd(sellableUnlocked());
  }
  const want = 1 + (Math.random() < 0.6 ? 1 : 0) + (Math.random() < 0.25 + st().level * 0.04 ? 1 : 0);
  const plan: number[] = [];
  if (wish) { const w = stocked.find(x => x.s.item === wish); if (w) plan.push(w.i); }
  const pool = stocked.filter(x => !plan.includes(x.i));
  while (plan.length < want && pool.length) { const k = Math.floor(Math.random() * pool.length); plan.push(pool.splice(k, 1)[0].i); }
  const look = reg ? { ...reg.look, skin: SKINS[(reg.id.charCodeAt(0)) % SKINS.length], tall: 1 } : { body: rnd(BODIES), hair: rnd(HAIRS), skin: rnd(SKINS), hat: Math.random() < 0.25 ? rnd(BODIES) : '', tall: 0.9 + Math.random() * 0.2 };
  const maxPat = (48 + Math.random() * 18) * patienceMul();
  const c: Cust = { id: nextCust++, x: ENTRY.x, y: ENTRY.y + (Math.random() - 0.5) * 30, tx: 0, ty: 0, state: 'enter', plan, pickT: 0, items: [], scanned: 0, wish, wishOk: false, patience: maxPat, maxPat, look, reg: reg?.id || null, mood: '', step: 0, bubbleT: 0 };
  if (!plan.length) { c.state = 'leave'; c.mood = 'sad'; c.tx = ENTRY.x; c.ty = ENTRY.y; c.x = 400; st().rep = Math.max(0, st().rep - 1.5); today().lost++; addFloat(380, 520, 'Leere Regale! 😕', '#ffcdd2'); }
  else { const s = standSpot(plan[0]); c.tx = s.x; c.ty = s.y; }
  custs.push(c);
}
function addFloat(x: number, y: number, text: string, color = '#fff') { floats.push({ x, y, text, color, t: 0 }); }
function queue() { return custs.filter(c => c.state === 'queue' || c.state === 'toQueue').sort((a, b) => a.id - b.id); }

function pay(c: Cust) {
  const base = c.items.reduce((a, b) => a + b.price, 0);
  const regHearts = c.reg ? st().regulars[c.reg] || 0 : 0;
  let tip = c.wishOk ? Math.round(base * 0.25) : 0;
  if (regHearts >= 5) tip += Math.round(base * 0.25);
  const total = base + tip;
  S.coins += total; G.stat('coins', total); G.stat('shop:served'); G.stat('shop:items', c.items.length);
  const td = today(); td.revenue += total; td.served++;
  G.addXp(1 + c.items.length);
  st().rep = Math.min(100, st().rep + (c.wishOk ? 2 : 1.2) + (hasExtra('kids') ? 0.3 : 0));
  if (c.reg && c.wishOk) {
    const h = (st().regulars[c.reg] || 0);
    if (h < 5) {
      st().regulars[c.reg] = h + 1;
      const r = REGULARS.find(x => x.id === c.reg)!;
      if (h + 1 === 5) { S.gems += 10; toast(`${r.face} ${r.name} ist jetzt Stammkundin! +10 💎`, 'good'); audio.levelup(); }
      else addFloat(c.x, c.y - 90, '❤️', '#ff8a80');
    }
  }
  addFloat(REG.x + 30, REG.y - 110, `+${fmt(total)} 🪙${tip ? ' 💝' : ''}`, '#ffe066');
  c.state = 'leave'; c.mood = 'happy'; c.tx = ENTRY.x; c.ty = ENTRY.y;
  audio.coin();
  G.changed();
}
function scanOne(byPlayer: boolean) {
  const q = queue();
  const f = q[0];
  if (!f || f.state !== 'queue' || Math.hypot(f.x - REG.x, f.y - REG.y) > 6) return false;
  const n = byPlayer && hasExtra('scale') ? 2 : 1;
  f.scanned = Math.min(f.items.length, f.scanned + n);
  regFlash = 0.25;
  if (byPlayer) audio.click();
  if (f.scanned >= f.items.length) pay(f);
  return true;
}

// ── Simulation (läuft nur bei geöffnetem Spiel) ────────────
let open = false;
export const shopOpen = () => open;
export function running() {
  if (!G.hasShop() || G.visiting || document.hidden) return false;
  return open || (st().staff.cashier > 0 && !unpaid);
}
export function shopTick(dt: number) {
  if (!G.hasShop()) return;
  syncShelves();
  if (!running()) return;
  const s = st();
  // Löhne pro Minute
  wageT -= dt;
  if (wageT <= 0) {
    wageT = 60;
    const w = STAFF.reduce((a, d) => a + staffWage(d, s.staff[d.id], S.level), 0);
    if (w > 0) {
      if (S.coins >= w) { S.coins -= w; today().wages += w; if (unpaid) toast('Dein Personal arbeitet wieder 👍', 'good'); unpaid = false; G.changed(); }
      else if (!unpaid) { unpaid = true; toast('Nicht genug Münzen für die Löhne – das Personal macht Pause', 'bad'); }
    }
  }
  const staffOn = !unpaid;
  // Neue Kundschaft
  const crier = staffOn ? s.staff.crier : 0;
  spawnT -= dt;
  const maxC = shopMaxCustomers(s.level) + (hasExtra('kids') ? 1 : 0);
  if (spawnT <= 0) {
    const rate = 1 + (s.rep / 100) * 0.7 + crier * 0.25 + (hasExtra('board') ? 0.15 : 0);
    spawnT = (10 + Math.random() * 5) / rate;
    if (custs.filter(c => c.state !== 'leave').length < maxC) spawn();
  }
  // Bewegung & Zustände
  for (const c of custs) {
    const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
    const sp = 95;
    if (d > 1) { const m = Math.min(d, sp * dt); c.x += dx / d * m; c.y += dy / d * m; c.step += dt * 9; }
    if (c.state === 'enter' && d <= 1) { c.state = 'pick'; c.pickT = 1.1; }
    else if (c.state === 'pick') {
      c.pickT -= dt;
      if (c.pickT <= 0) {
        const i = c.plan.shift()!;
        const shelf = s.shelves[i];
        if (shelf && shelf.item && shelf.n > 0) {
          shelf.n--;
          c.items.push({ id: shelf.item, price: shopPrice(shelf.item, stars()) });
          if (c.wish === shelf.item) c.wishOk = true;
          if (shelf.n === 0) shelf.item = shelf.auto ? shelf.item : null;
          if (shelf.n === 0 && !shelf.auto) shelf.item = null;
        }
        if (c.plan.length) { const sp2 = standSpot(c.plan[0]); c.tx = sp2.x; c.ty = sp2.y; c.state = 'enter'; }
        else if (c.items.length) { c.state = 'toQueue'; }
        else { c.state = 'leave'; c.mood = 'sad'; c.tx = ENTRY.x; c.ty = ENTRY.y; s.rep = Math.max(0, s.rep - 1.5); today().lost++; }
      }
    }
  }
  // Warteschlange ordnen
  const q = queue();
  q.forEach((c, i) => {
    const p = queueSpot(Math.min(i, 6));
    c.tx = p.x; c.ty = p.y;
    if (c.state === 'toQueue' && Math.hypot(c.x - p.x, c.y - p.y) < 2) c.state = 'queue';
    if (c.state === 'queue') {
      c.patience -= dt;
      if (c.patience <= 0) {
        c.state = 'leave'; c.mood = 'angry'; c.tx = ENTRY.x; c.ty = ENTRY.y;
        // Waren zurück ins Regal
        for (const it of c.items) { const sh = s.shelves.find(x => x.item === it.id && x.n < cap()); if (sh) sh.n++; }
        s.rep = Math.max(0, s.rep - 4); today().lost++;
        addFloat(c.x, c.y - 100, 'Zu lange gewartet! 😠', '#ffcdd2');
        audio.error();
      }
    }
  });
  // Kassiererin
  if (staffOn && s.staff.cashier > 0) {
    scanT -= dt;
    if (scanT <= 0) { scanT = [1.8, 1.2, 0.8][s.staff.cashier - 1]; scanOne(false); }
  }
  // Lagerist
  if (staffOn && s.staff.stocker > 0) {
    stockT -= dt;
    if (stockT <= 0) {
      stockT = [12, 7, 4][s.staff.stocker - 1];
      const i = s.shelves.findIndex(x => x.auto && x.n < cap() * 0.4 && G.has(x.auto));
      if (i >= 0) {
        const sh = s.shelves[i];
        const k = Math.min(cap() - sh.n, S.inv[sh.auto!] || 0);
        sh.item = sh.auto; sh.n += k; G.addItem(sh.auto!, -k);
        stockerVisit = { shelf: i, t: 1.8 };
        if (open) { const r = shelfRect(i); addFloat(r.x + r.w / 2, r.y - 6, `+${k} ${ITEMS.get(sh.auto!)!.icon}`, '#c8e6c9'); }
        G.changed();
      }
    }
  }
  if (stockerVisit) { stockerVisit.t -= dt; if (stockerVisit.t <= 0) stockerVisit = null; }
  // Gehende entfernen
  custs = custs.filter(c => !(c.state === 'leave' && Math.hypot(c.x - ENTRY.x, c.y - ENTRY.y) < 3));
  crierT += dt;
}

// Hinweise für die Hof-Ansicht
export function shopBubble(): string | null {
  if (!G.hasShop()) return null;
  syncShelves();
  if (queue().some(c => c.state === 'queue') && (st().staff.cashier === 0 || unpaid)) return '🛎️';
  if (st().shelves.some(s => !s.item || s.n === 0)) return '📦';
  return null;
}
export const shopCustomersWaiting = () => queue().filter(c => c.state === 'queue').length;

// ── Laden-Screen ───────────────────────────────────────────
let root: HTMLElement | null = null, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let scale = 1, ox = 0, oy = 0, DPR = 1;
export function openShopScreen() {
  if (!G.hasShop()) return;
  syncShelves();
  if (!root) build();
  open = true; spawnT = Math.min(spawnT, 2);
  root!.classList.remove('hidden');
  document.body.classList.add('inshop');
  resize(); hud();
  audio.click();
  if (!S.stats['shop:intro']) { S.stats['shop:intro'] = 1; setTimeout(intro, 300); }
}
export function closeShopScreen() {
  open = false;
  root?.classList.add('hidden');
  document.body.classList.remove('inshop');
  closeSheet();
  if (st().staff.cashier === 0 && custs.length) toast('Laden geschlossen – ohne Kassiererin wartet die Kundschaft, bis du zurückkommst', 'info');
}
function build() {
  root = document.createElement('div');
  root.id = 'shopScreen'; root.className = 'shopscreen hidden';
  root.innerHTML = `<canvas id="shopCanvas"></canvas>
    <div class="shop-top"><button class="btn" id="shBack">⬅ Hof</button><div class="shop-title"><b>🏪 Hofladen</b><small id="shSub"></small></div><div class="pill coins">🪙 <b id="shCoins">0</b></div></div>
    <div class="shop-info" id="shInfo"></div>
    <div class="shop-bar">
      <button class="tb" id="shFill"><span>📦</span><i>Auffüllen</i></button>
      <button class="tb" id="shStaff"><span>👥</span><i>Personal</i></button>
      <button class="tb" id="shUp"><span>⬆️</span><i>Ausbau</i></button>
      <button class="tb" id="shReg"><span>❤️</span><i>Stammkunden</i></button>
    </div>`;
  document.body.appendChild(root);
  cv = root.querySelector('#shopCanvas') as HTMLCanvasElement;
  ctx = cv.getContext('2d')!;
  window.addEventListener('resize', () => { if (open) resize(); });
  (root.querySelector('#shBack') as HTMLElement).onclick = () => { audio.click(); closeShopScreen(); };
  (root.querySelector('#shFill') as HTMLElement).onclick = () => { audio.click(); fillAll(); };
  (root.querySelector('#shStaff') as HTMLElement).onclick = () => { audio.click(); staffPanel(); };
  (root.querySelector('#shUp') as HTMLElement).onclick = () => { audio.click(); upgradePanel(); };
  (root.querySelector('#shReg') as HTMLElement).onclick = () => { audio.click(); regularsPanel(); };
  cv.addEventListener('pointerdown', onTap);
}
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2.5);
  const W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const topPad = 96, botPad = 92;
  scale = Math.min(W / LW, (H - topPad - botPad) / LH);
  ox = (W - LW * scale) / 2; oy = topPad + ((H - topPad - botPad) - LH * scale) / 2;
}
function hud() {
  if (!root) return;
  const s = st(), td = today();
  const full = Math.floor(stars()), half = stars() - full >= 0.5;
  (root.querySelector('#shCoins') as HTMLElement).textContent = fmt(S.coins);
  (root.querySelector('#shSub') as HTMLElement).textContent = `Stufe ${s.level} · ${'★'.repeat(full)}${half ? '½' : ''}${'☆'.repeat(5 - full - (half ? 1 : 0))}`;
  const staffTxt = STAFF.filter(d => s.staff[d.id] > 0).map(d => d.icon).join(' ');
  (root.querySelector('#shInfo') as HTMLElement).innerHTML = `Heute: <b>${fmt(td.revenue)} 🪙</b> · ${td.served} bedient${td.lost ? ` · ${td.lost} verloren` : ''}${td.wages ? ` · Löhne ${fmt(td.wages)}` : ''}${staffTxt ? ` · ${staffTxt}${unpaid ? ' 💤' : ''}` : ''}`;
}
function toLogical(e: PointerEvent) { return { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale }; }
function onTap(e: PointerEvent) {
  const p = toLogical(e);
  // Kasse
  if (p.x >= COUNTER.x - 10 && p.x <= COUNTER.x + COUNTER.w + 10 && p.y >= COUNTER.y - 50 && p.y <= REG.y + 30) {
    if (!scanOne(true)) { if (!queue().length) addFloat(REG.x, COUNTER.y - 30, 'Niemand an der Kasse', '#fff'); }
    return;
  }
  // Regale
  for (let i = 0; i < st().shelves.length; i++) {
    const r = shelfRect(i);
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 10 && p.y <= r.y + r.h + 20) { audio.click(); stockPanel(i); return; }
  }
}
function fillAll() {
  let moved = 0;
  st().shelves.forEach(sh => {
    const id = sh.item || sh.auto;
    if (!id) return;
    const k = Math.min(cap() - sh.n, S.inv[id] || 0);
    if (k > 0) { sh.item = id; sh.n += k; G.addItem(id, -k); moved += k; }
  });
  if (moved) { toast(`${moved} Waren in die Regale geräumt`, 'good'); G.changed(); }
  else toast('Nichts zum Nachfüllen – wähle zuerst Waren für leere Regale aus', 'info');
}

// ── Zeichnen ───────────────────────────────────────────────
let lastT = performance.now(), anim = 0;
export function shopFrame() {
  const t = performance.now(); const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; anim += dt;
  const W = innerWidth, H = innerHeight;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#6b4a2f'); bg.addColorStop(1, '#3f2a1a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, LW, LH, 18) : ctx.rect(0, 0, LW, LH); ctx.clip();
  drawRoom();
  // Tiefensortierung nach Fußlinie
  const items: { y: number; f: () => void }[] = [];
  st().shelves.forEach((sh, i) => { const r = shelfRect(i); items.push({ y: r.y + r.h, f: () => drawShelf(i, sh, r) }); });
  items.push({ y: COUNTER.y + COUNTER.h, f: drawCounter });
  for (const c of custs) items.push({ y: c.y, f: () => drawCust(c) });
  if (st().staff.stocker > 0) {
    const sv = stockerVisit; const pos = sv ? standSpot(sv.shelf) : { x: 392, y: 470 };
    items.push({ y: pos.y - 1, f: () => drawPerson(pos.x + (sv ? 20 : 0), pos.y, { body: '#5d7a99', hair: '#4e342e', skin: '#e8b48f', hat: '#ffb300', tall: 1.05 }, sv ? anim * 6 : 0, false, true) });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.f();
  drawExtras();
  // Schwebende Texte
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt;
    if (f.t > 1.8) { floats.splice(i, 1); continue; }
    ctx.globalAlpha = f.t > 1.2 ? 1 - (f.t - 1.2) / 0.6 : 1;
    ctx.font = '700 17px Fredoka, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,25,15,0.85)';
    ctx.strokeText(f.text, f.x, f.y - f.t * 40); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 40);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  if (Math.floor(anim * 4) !== Math.floor((anim - dt) * 4)) hud();
  regFlash = Math.max(0, regFlash - dt);
}
function drawRoom() {
  // Wand
  const wall = ctx.createLinearGradient(0, 0, 0, 300); wall.addColorStop(0, '#f3e2c4'); wall.addColorStop(1, '#e6cfa6');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, LW, 300);
  ctx.strokeStyle = 'rgba(150,110,70,0.12)'; ctx.lineWidth = 1;
  for (let x = 0; x < LW; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 300); ctx.stroke(); }
  // Balken
  ctx.fillStyle = '#8d5a3b'; ctx.fillRect(0, 0, LW, 14); ctx.fillRect(0, 290, LW, 10);
  // Schild
  const name = S.farmName || 'Hofladen';
  ctx.fillStyle = '#6d4123'; rr(LW / 2 - 130, 26, 260, 54, 12); ctx.fill();
  ctx.fillStyle = '#f9e9c8'; rr(LW / 2 - 124, 31, 248, 44, 9); ctx.fill();
  ctx.fillStyle = '#6d4123'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 20px Fredoka, sans-serif'; ctx.fillText(`🏪 Hofladen`, LW / 2, 46);
  ctx.font = '500 12px Fredoka, sans-serif'; ctx.fillText(name.length > 30 ? name.slice(0, 30) : name, LW / 2, 64);
  // Lampen
  for (const x of [60, 210, 360]) {
    ctx.strokeStyle = '#5d4037'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, 14); ctx.lineTo(x, 88); ctx.stroke();
    ctx.fillStyle = '#4e7d3a'; ctx.beginPath(); ctx.moveTo(x - 14, 100); ctx.quadraticCurveTo(x, 80, x + 14, 100); ctx.closePath(); ctx.fill();
    const g = ctx.createRadialGradient(x, 104, 0, x, 104, 60); g.addColorStop(0, 'rgba(255,230,160,0.45)'); g.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, 104, 60, 0, 7); ctx.fill();
  }
  // Boden
  for (let y = 300; y < LH; y += 40) for (let x = 0; x < LW; x += 40) {
    ctx.fillStyle = ((x + y) / 40) % 2 ? '#c9a27a' : '#b88d63'; ctx.fillRect(x, y, 40, 40);
  }
  const fl = ctx.createLinearGradient(0, 300, 0, LH); fl.addColorStop(0, 'rgba(60,35,15,0.25)'); fl.addColorStop(1, 'rgba(60,35,15,0)');
  ctx.fillStyle = fl; ctx.fillRect(0, 300, LW, 120);
  // Eingang rechts
  ctx.fillStyle = '#8bc34a'; rr(LW - 26, 500, 40, 120, 8); ctx.fill();
  ctx.fillStyle = '#a1785a'; rr(LW - 70, 600, 60, 18, 5); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 11px Fredoka, sans-serif'; ctx.fillText('Willkommen', LW - 40, 609);
}
function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function drawShelf(i: number, sh: { item: string | null; n: number; auto: string | null }, r: { x: number; y: number; w: number; h: number; row: number }) {
  const type = shelfTypes()[i];
  ctx.fillStyle = 'rgba(40,25,10,0.22)'; ctx.beginPath(); ctx.ellipse(r.x + r.w / 2, r.y + r.h + 4, r.w * 0.55, 7, 0, 0, 7); ctx.fill();
  const boards = type === 'theke' ? 2 : 3;
  if (type === 'regal') {
    ctx.fillStyle = '#9c6b43'; rr(r.x, r.y, r.w, r.h, 6); ctx.fill();
    ctx.fillStyle = '#7a4f2e'; rr(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 4); ctx.fill();
  } else if (type === 'kuehl') {
    ctx.fillStyle = '#eef3f6'; rr(r.x, r.y, r.w, r.h, 8); ctx.fill();
    ctx.fillStyle = '#cfe4ef'; rr(r.x + 5, r.y + 12, r.w - 10, r.h - 22, 5); ctx.fill();
    ctx.fillStyle = '#90a4ae'; ctx.fillRect(r.x + 8, r.y + 4, r.w - 16, 4);
  } else {
    ctx.fillStyle = '#8d5a3b'; rr(r.x, r.y + r.h * 0.35, r.w, r.h * 0.65, 6); ctx.fill();
    ctx.fillStyle = 'rgba(210,235,250,0.55)'; rr(r.x + 3, r.y, r.w - 6, r.h * 0.42, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // Bretter
  const top = type === 'theke' ? r.y + 6 : r.y + 10, bot = r.y + r.h - 10;
  const slots: { x: number; y: number }[] = [];
  for (let b = 0; b < boards; b++) {
    const by = top + (bot - top) * (b + 1) / boards;
    if (type !== 'theke' || b === 0) { ctx.fillStyle = type === 'kuehl' ? '#b0bec5' : '#c69c6d'; ctx.fillRect(r.x + 4, by - 3, r.w - 8, 4); }
    for (let k = 0; k < 3; k++) slots.push({ x: r.x + 14 + k * ((r.w - 28) / 2), y: by - 13 });
  }
  if (sh.item && sh.n > 0) {
    const shown = Math.max(1, Math.round(slots.length * Math.min(1, sh.n / cap())));
    const ec = emojiCanvas(ITEMS.get(sh.item)!.icon, 48);
    for (let k = 0; k < shown; k++) { const s = slots[slots.length - 1 - k]; ctx.drawImage(ec, s.x - 12, s.y - 12, 24, 24); }
  }
  // Etikett
  const lbl = sh.item && sh.n > 0 ? `${sh.n}/${cap()}` : '+ Ware';
  const empty = !sh.item || sh.n === 0;
  ctx.font = '700 11px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lw = ctx.measureText(lbl).width + 14;
  const pulse = empty ? 0.75 + 0.25 * Math.sin(anim * 5) : 1;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = empty ? '#e8402f' : '#fff8e8'; rr(r.x + r.w / 2 - lw / 2, r.y + r.h + 6, lw, 17, 8); ctx.fill();
  ctx.fillStyle = empty ? '#fff' : '#5d3a1d'; ctx.fillText(lbl, r.x + r.w / 2, r.y + r.h + 15);
  ctx.globalAlpha = 1;
  if (sh.auto && st().staff.stocker > 0) { ctx.drawImage(emojiCanvas('🔁', 32), r.x + r.w - 16, r.y - 6, 16, 16); }
  ctx.drawImage(emojiCanvas(SHELF_TYPES[type].icon, 32), r.x - 2, r.y - 6, 16, 16);
}
function drawCounter() {
  const c = COUNTER;
  // Kassiererin hinter der Theke
  if (st().staff.cashier > 0) drawPerson(c.x + 96, c.y + 6, { body: '#c0392b', hair: '#8d5524', skin: '#f1c9a5', hat: '', tall: 1.05 }, unpaid ? 0 : anim * 2, false, true);
  ctx.fillStyle = 'rgba(40,25,10,0.25)'; ctx.beginPath(); ctx.ellipse(c.x + c.w / 2, c.y + c.h + 3, c.w * 0.55, 8, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(0, c.y, 0, c.y + c.h); g.addColorStop(0, '#b07a45'); g.addColorStop(1, '#7a4f2a');
  ctx.fillStyle = g; rr(c.x, c.y, c.w, c.h, 10); ctx.fill();
  ctx.fillStyle = '#d7b07d'; rr(c.x - 4, c.y - 8, c.w + 8, 14, 6); ctx.fill();
  for (let k = 0; k < 4; k++) { ctx.strokeStyle = 'rgba(60,35,15,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c.x + 10 + k * 45, c.y + 12); ctx.lineTo(c.x + 10 + k * 45, c.y + c.h - 6); ctx.stroke(); }
  // Registrierkasse
  const kx = c.x + 118, ky = c.y - 34;
  ctx.fillStyle = regFlash > 0 ? '#ffe082' : '#78909c'; rr(kx, ky, 54, 30, 6); ctx.fill();
  ctx.fillStyle = '#37474f'; rr(kx + 6, ky - 16, 42, 18, 4); ctx.fill();
  ctx.fillStyle = '#a5d6a7'; ctx.font = '700 10px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const f = queue()[0];
  ctx.fillText(f && f.state === 'queue' ? `${f.scanned}/${f.items.length}` : '0,00', kx + 27, ky - 7);
  for (let k = 0; k < 6; k++) { ctx.fillStyle = '#eceff1'; ctx.fillRect(kx + 8 + (k % 3) * 14, ky + 6 + Math.floor(k / 3) * 10, 10, 6); }
  ctx.drawImage(emojiCanvas('🛎️', 32), c.x + 20, c.y - 30, 22, 22);
  // Waage/Korb
  ctx.drawImage(emojiCanvas('🧺', 32), c.x + 56, c.y - 28, 26, 26);
  // Hinweis „Kassieren“
  const waiting = f && f.state === 'queue' && Math.hypot(f.x - REG.x, f.y - REG.y) < 6;
  if (waiting && (st().staff.cashier === 0 || unpaid)) {
    const bob = Math.sin(anim * 6) * 4;
    ctx.fillStyle = '#e8402f'; rr(c.x + c.w + 12, c.y + 4 + bob, 150, 32, 16); ctx.fill();
    ctx.beginPath(); ctx.moveTo(c.x + c.w + 14, c.y + 14 + bob); ctx.lineTo(c.x + c.w + 2, c.y + 20 + bob); ctx.lineTo(c.x + c.w + 14, c.y + 26 + bob); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 14px Fredoka, sans-serif'; ctx.fillText('👆 Kasse antippen!', c.x + c.w + 87, c.y + 21 + bob);
  }
}
function drawPerson(x: number, y: number, lk: { body: string; hair: string; skin: string; hat: string; tall: number }, step: number, basket: boolean, apron = false) {
  const k = lk.tall;
  const sw = Math.sin(step) * 4;
  ctx.fillStyle = 'rgba(30,20,10,0.25)'; ctx.beginPath(); ctx.ellipse(x, y, 13, 4, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 4, y - 24 * k); ctx.lineTo(x - 4 + sw, y - 2); ctx.moveTo(x + 4, y - 24 * k); ctx.lineTo(x + 4 - sw, y - 2); ctx.stroke();
  const bg = ctx.createLinearGradient(x - 12, 0, x + 12, 0); bg.addColorStop(0, shade(lk.body, 0.15)); bg.addColorStop(1, shade(lk.body, -0.2));
  ctx.fillStyle = bg; rr(x - 12, y - 56 * k, 24, 34 * k, 9); ctx.fill();
  if (apron) { ctx.fillStyle = '#fff8e8'; rr(x - 8, y - 46 * k, 16, 24 * k, 4); ctx.fill(); }
  ctx.strokeStyle = lk.skin; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 11, y - 50 * k); ctx.lineTo(x - 15, y - 32 * k - sw * 0.5); ctx.moveTo(x + 11, y - 50 * k); ctx.lineTo(x + 15, y - 34 * k); ctx.stroke();
  if (basket) { ctx.fillStyle = '#c69c6d'; rr(x + 10, y - 38 * k, 14, 10, 3); ctx.fill(); ctx.strokeStyle = '#8d6235'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + 17, y - 38 * k, 6, Math.PI, 0); ctx.stroke(); }
  const hy = y - 66 * k;
  ctx.fillStyle = lk.skin; ctx.beginPath(); ctx.arc(x, hy, 11, 0, 7); ctx.fill();
  ctx.fillStyle = lk.hair; ctx.beginPath(); ctx.arc(x, hy - 3, 11.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.arc(x - 4, hy + 1, 1.4, 0, 7); ctx.arc(x + 4, hy + 1, 1.4, 0, 7); ctx.fill();
  if (lk.hat) { ctx.fillStyle = lk.hat; ctx.beginPath(); ctx.ellipse(x, hy - 9, 15, 4, 0, 0, 7); ctx.fill(); rr(x - 8, hy - 19, 16, 11, 4); ctx.fill(); }
}
function drawCust(c: Cust) {
  drawPerson(c.x, c.y, c.look, c.step, c.items.length > 0);
  const hy = c.y - 66 * c.look.tall;
  // Name von Stammkunden
  if (c.reg) {
    const r = REGULARS.find(x => x.id === c.reg)!;
    ctx.font = '700 10px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(r.name).width + 12;
    ctx.fillStyle = 'rgba(255,248,232,0.95)'; rr(c.x - w / 2, c.y + 4, w, 14, 7); ctx.fill();
    ctx.fillStyle = '#c2185b'; ctx.fillText(r.name, c.x, c.y + 11);
  }
  // Wunsch-Sprechblase
  if (c.wish && (c.state === 'enter' || c.state === 'pick')) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x + 18, hy - 22, 13, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(c.x + 8, hy - 14); ctx.lineTo(c.x + 4, hy - 6); ctx.lineTo(c.x + 14, hy - 12); ctx.fill();
    ctx.drawImage(emojiCanvas(ITEMS.get(c.wish)!.icon, 32), c.x + 8, hy - 32, 20, 20);
  }
  // Geduld in der Schlange
  if (c.state === 'queue' || c.state === 'toQueue') {
    const p = Math.max(0, c.patience / c.maxPat);
    ctx.fillStyle = 'rgba(40,25,15,0.6)'; rr(c.x - 16, hy - 26, 32, 7, 4); ctx.fill();
    ctx.fillStyle = p > 0.5 ? '#7cc04b' : p > 0.25 ? '#ffb300' : '#e8402f'; rr(c.x - 15, hy - 25, 30 * p, 5, 3); ctx.fill();
    if (p < 0.25 && Math.sin(anim * 8) > 0) ctx.drawImage(emojiCanvas('😤', 32), c.x - 9, hy - 46, 18, 18);
    ctx.font = '700 10px Fredoka, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(`${c.items.length}×`, c.x, hy - 32);
  }
  if (c.state === 'leave' && c.mood) ctx.drawImage(emojiCanvas(c.mood === 'happy' ? (c.wishOk ? '😍' : '😊') : c.mood === 'angry' ? '😠' : '😕', 32), c.x - 10, hy - 36, 20, 20);
}
function drawExtras() {
  const s = st();
  if (hasExtra('flowers')) ctx.drawImage(emojiCanvas('💐', 48), LW - 64, 560, 32, 32);
  if (hasExtra('radio')) { ctx.drawImage(emojiCanvas('📻', 48), 230, 248, 26, 26); if (Math.sin(anim * 3) > 0) ctx.drawImage(emojiCanvas('🎵', 32), 252, 232 + Math.sin(anim * 2) * 4, 14, 14); }
  if (hasExtra('coffee')) ctx.drawImage(emojiCanvas('☕', 48), 300, 470, 30, 30);
  if (hasExtra('kids')) ctx.drawImage(emojiCanvas('🧸', 48), 342, 300, 30, 30);
  if (hasExtra('board')) ctx.drawImage(emojiCanvas('🪧', 48), LW - 60, 470, 30, 30);
  // Marktschreier am Eingang
  if (s.staff.crier > 0 && !unpaid) {
    drawPerson(LW - 30, 660, { body: '#2e7d32', hair: '#5d4037', skin: '#e8b48f', hat: '#795548', tall: 1 }, 0, false);
    ctx.drawImage(emojiCanvas('📣', 32), LW - 54, 584, 20, 20);
    if ((crierT % 6) < 2.2) {
      ctx.font = '700 11px Fredoka, sans-serif'; const txt = ['Frisch vom Hof!', 'Heute im Angebot!', 'Kommt rein, kommt rein!'][Math.floor(crierT / 6) % 3];
      const w = ctx.measureText(txt).width + 14;
      ctx.fillStyle = '#fff'; rr(LW - 30 - w, 556, w, 20, 10); ctx.fill(); ctx.fillStyle = '#2e7d32'; ctx.textAlign = 'center'; ctx.fillText(txt, LW - 30 - w / 2, 566);
    }
  }
}

// ── Panels ─────────────────────────────────────────────────
const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
const head = (title: string, sub = '') => `<div class="sh-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="close" data-close>✕</button></div>`;
const wireClose = (el: HTMLElement) => el.querySelectorAll<HTMLElement>('[data-close]').forEach(b => b.onclick = () => { audio.click(); closeSheet(); });

function stockPanel(i: number) {
  openSheet(el => {
    const type = shelfTypes()[i];
    const sh = st().shelves[i];
    const ids = Object.keys(S.inv).filter(id => S.inv[id] > 0 && shelfAccepts(type, id));
    ids.sort((a, b) => ITEMS.get(b)!.value - ITEMS.get(a)!.value);
    const stocker = st().staff.stocker > 0;
    el.innerHTML = head(`${SHELF_TYPES[type].icon} ${SHELF_TYPES[type].name}`, `Für ${SHELF_TYPES[type].text} · Platz für ${cap()} Stück`) +
      (sh.item && sh.n > 0 ? `<div class="sellbox">${icon(sh.item, true)}<div class="sb-t"><b>${esc(ITEMS.get(sh.item)!.name)}</b> × ${sh.n}<br><small>Ladenpreis ${fmt(shopPrice(sh.item, stars()))} 🪙 (Markt: ${fmt(sellPrice(sh.item))})</small></div>
        <div class="sb-b"><button class="btn go" id="refill">Auffüllen</button><button class="btn ghost" id="clear">Ausräumen</button></div></div>` : '') +
      (stocker && sh.item ? `<label class="sw"><input type="checkbox" id="auto" ${sh.auto ? 'checked' : ''}><span>🔁 Paul füllt ${esc(ITEMS.get(sh.item)!.name)} automatisch nach</span></label>` : '') +
      `<h3 class="evh">${sh.item && sh.n > 0 ? 'Andere Ware einräumen' : 'Ware auswählen'}</h3>` +
      (ids.length ? `<div class="invgrid">${ids.map(id => `<button class="inv${id === sh.item ? ' sel' : ''}" data-st="${id}">${icon(id)}<b>${S.inv[id]}</b></button>`).join('')}</div><p class="small">Antippen räumt bis zu ${cap()} Stück ins Regal. Ladenpreis = ca. 1,4× Warenwert – deutlich mehr als auf dem Markt.</p>`
        : `<p class="empty">Du hast gerade nichts im Lager, das hierher passt (${SHELF_TYPES[type].text}).</p>`);
    wireClose(el);
    const put = (id: string) => {
      if (sh.item && sh.item !== id && sh.n > 0) { G.addItem(sh.item, sh.n); sh.n = 0; }
      const k = Math.min(cap() - (sh.item === id ? sh.n : 0), S.inv[id] || 0);
      if (sh.item !== id) sh.n = 0;
      sh.item = id; sh.n += k; G.addItem(id, -k);
      if (stocker) sh.auto = id; else if (sh.auto && sh.auto !== id) sh.auto = null;
      audio.plant(); G.changed();
    };
    el.querySelectorAll<HTMLElement>('[data-st]').forEach(b => b.onclick = () => put(b.dataset.st!));
    const rf = el.querySelector('#refill') as HTMLElement | null; if (rf) rf.onclick = () => { if (!G.has(sh.item!)) { toast('Davon hast du nichts mehr im Lager', 'bad'); return; } put(sh.item!); };
    const cl = el.querySelector('#clear') as HTMLElement | null; if (cl) cl.onclick = () => { if (sh.item) G.addItem(sh.item, sh.n); sh.n = 0; sh.item = null; sh.auto = null; G.changed(); };
    const au = el.querySelector('#auto') as HTMLInputElement | null; if (au) au.onchange = () => { sh.auto = au.checked ? sh.item : null; G.changed(); };
  });
}
function staffPanel() {
  openSheet(el => {
    const s = st();
    const total = STAFF.reduce((a, d) => a + staffWage(d, s.staff[d.id], S.level), 0);
    el.innerHTML = head('👥 Personal', `Löhne gesamt: ${fmt(total)} 🪙 pro Minute (nur während der Laden geöffnet ist)`) + STAFF.map(d => {
      const lvl = s.staff[d.id];
      const reqLvl = d.level + lvl * 5;
      const next = lvl < 3 ? staffHireCost(d, lvl) : 0;
      const lock = S.level < reqLvl && lvl < 3;
      return `<div class="goal staff"><span class="gi">${d.icon}</span><div class="gt"><b>${d.name}</b> ${lvl ? `<span class="stars">${'★'.repeat(lvl)}${'☆'.repeat(3 - lvl)}</span>` : ''}<br><small>${d.text}</small><br><small>${lvl ? `Jetzt: ${d.perLevel[lvl - 1]} · Lohn ${fmt(staffWage(d, lvl, S.level))} 🪙/min` : `Lohn ab ${fmt(staffWage(d, 1, S.level))} 🪙/min`}${lvl < 3 ? ` · Nächste Stufe: ${d.perLevel[lvl]}` : ''}</small></div>
        ${lvl >= 3 ? '<span class="small">Profi ✔</span>' : lock ? `<span class="lock">🔒 Lv ${reqLvl}</span>` : `<button class="btn${S.coins < next ? ' dis' : ' go'}" data-hire="${d.id}">${lvl ? 'Schulen' : 'Einstellen'}<br><small>${fmt(next)} 🪙</small></button>`}
        ${lvl ? `<button class="btn ghost" data-fire="${d.id}" title="Entlassen">✖</button>` : ''}</div>`;
    }).join('') + `<p class="small">Mit Kassiererin bleibt der Laden auch geöffnet, wenn du auf dem Hof spielst. Bei geschlossenem Spiel wird nichts verkauft.</p>`;
    wireClose(el);
    el.querySelectorAll<HTMLElement>('[data-hire]').forEach(b => b.onclick = () => hire(STAFF.find(d => d.id === b.dataset.hire)!));
    el.querySelectorAll<HTMLElement>('[data-fire]').forEach(b => b.onclick = () => { const id = b.dataset.fire as StaffDef['id']; s.staff[id] = Math.max(0, s.staff[id] - 1); toast('Stufe zurückgesetzt', 'info'); G.changed(); });
  });
}
function hire(d: StaffDef) {
  const s = st(); const lvl = s.staff[d.id];
  if (lvl >= 3) return;
  if (S.level < d.level + lvl * 5) { toast(`Ab Level ${d.level + lvl * 5}`, 'bad'); return; }
  if (!G.spend(staffHireCost(d, lvl))) return;
  s.staff[d.id] = lvl + 1; G.stat('shop:hire');
  if (d.id === 'stocker') s.shelves.forEach(sh => { if (sh.item && !sh.auto) sh.auto = sh.item; });
  toast(lvl ? `${d.name} ist jetzt besser geschult!` : `${d.icon} ${d.name} arbeitet jetzt für dich!`, 'good');
  audio.build(); G.changed();
}
function upgradePanel() {
  openSheet(el => {
    const s = st();
    const lvl = s.level;
    const next = lvl < SHOP_MAX_LEVEL ? { cost: shopUpgradeCost(lvl), req: SHOP_UPGRADE_LEVEL[lvl], shelves: SHOP_SHELVES[lvl] } : null;
    const newTypes = next ? next.shelves.slice(SHOP_SHELVES[lvl - 1].length) : [];
    el.innerHTML = head('⬆️ Ausbau & Extras', `Ladenstufe ${lvl} · ${s.shelves.length} Regale · ${cap()} Stück pro Regal · bis ${shopMaxCustomers(lvl)} Kunden gleichzeitig`) +
      (next ? `<div class="goal"><span class="gi">🏪</span><div class="gt"><b>Ladenstufe ${lvl + 1}</b><br><small>+${newTypes.length} Regale (${newTypes.map(t => SHELF_TYPES[t].icon + ' ' + SHELF_TYPES[t].name).join(', ')}) · ${shopCapacity(lvl + 1)} pro Regal · mehr Kundschaft</small></div>
        ${S.level < next.req ? `<span class="lock">🔒 Lv ${next.req}</span>` : `<button class="btn${S.coins < next.cost ? ' dis' : ' go'}" id="upShop">Ausbauen<br><small>${fmt(next.cost)} 🪙</small></button>`}</div>` : '<p class="small">Dein Laden ist voll ausgebaut! 🎉</p>') +
      `<h3 class="evh">✨ Extras</h3>` + SHOP_EXTRAS.map(x => {
        const own = s.extras.includes(x.id), lockL = S.level < x.level, lockS = s.level < x.shop;
        return `<div class="goal"><span class="gi">${x.icon}</span><div class="gt"><b>${x.name}</b><br><small>${x.text}</small></div>${own ? '<span class="small">✔</span>' : lockL ? `<span class="lock">🔒 Lv ${x.level}</span>` : lockS ? `<span class="lock">🔒 Laden ${x.shop}</span>` : `<button class="btn${S.coins < shopExtraCost(x) ? ' dis' : ' go'}" data-ex="${x.id}">${fmt(shopExtraCost(x))} 🪙</button>`}</div>`;
      }).join('') + `<p class="small">Ruf: ${Math.round(s.rep)}/100 – zufriedene Kundschaft und erfüllte Wünsche steigern ihn. Mehr Sterne = mehr Kundschaft und höhere Preise.</p>`;
    wireClose(el);
    const up = el.querySelector('#upShop') as HTMLElement | null;
    if (up) up.onclick = () => { if (!G.spend(next!.cost)) return; s.level++; syncShelves(); G.stat('shop:upgrade'); toast(`Dein Hofladen ist jetzt Stufe ${s.level}! 🎉`, 'good'); audio.levelup(); G.changed(); };
    el.querySelectorAll<HTMLElement>('[data-ex]').forEach(b => b.onclick = () => { const x = SHOP_EXTRAS.find(e => e.id === b.dataset.ex)!; if (!G.spend(shopExtraCost(x))) return; s.extras.push(x.id); toast(`${x.icon} ${x.name} gekauft!`, 'good'); audio.build(); G.changed(); });
  });
}
function regularsPanel() {
  openSheet(el => {
    const s = st();
    el.innerHTML = head('❤️ Stammkundschaft', 'Erfülle ihre Wünsche (Sprechblase), dann werden sie zu Stammkunden. Bei 5 Herzen: +10 💎 und dauerhaft Trinkgeld.') + REGULARS.map(r => {
      const h = s.regulars[r.id] || 0;
      const favs = r.favs.filter(f => ITEMS.get(f)).map(f => ITEMS.get(f)!.level <= S.level ? icon(f) : '❔').join(' ');
      return `<div class="goal${h >= 5 ? ' done' : ''}"><span class="gi">${r.face}</span><div class="gt"><b>${r.name}</b> <span class="hearts">${'❤️'.repeat(h)}${'🤍'.repeat(5 - h)}</span><br><small>Mag gern: ${favs}</small></div></div>`;
    }).join('');
    wireClose(el);
  });
}
function intro() {
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox"><div class="big">🏪</div><h2>Dein Hofladen</h2>
    <ul class="help">
      <li>📦 <b>Regal antippen</b> und Waren aus deinem Lager einräumen</li>
      <li>🧑‍🌾 Kundschaft nimmt sich Waren und stellt sich an</li>
      <li>👆 <b>Kasse antippen</b> zum Kassieren – aber nicht zu lange warten lassen!</li>
      <li>💬 Erfüllte Wünsche bringen Trinkgeld und Ruf</li>
      <li>👥 Mit Personal läuft der Laden später fast von allein</li>
    </ul><button class="btn go big" id="mOk">Laden öffnen!</button></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mOk') as HTMLElement).onclick = () => m.classList.add('hidden');
}
