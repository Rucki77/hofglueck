// ─────────────────────────────────────────────────────────────
//  Mini-Spiele für Gebäude und Tiergehege
//  Gut gespielt = laufende Produktion sofort fertig + Extra-XP,
//  perfekt = Chance auf ein Bonus-Stück
// ─────────────────────────────────────────────────────────────
import { ITEMS, animalById, buildingById, recipeById } from './data';
import * as G from './game';
import { S, Entity } from './game';
import { emojiCanvas } from './sprites';
import { toast } from './ui';
import { audio } from './audio';

export type MGKind = 'collect' | 'grind' | 'bake' | 'sort';
interface Theme { kind: MGKind; title: string; verb: string; help: string; bg: [string, string]; prop: string; pack?: string }

const GRIND: Record<string, Partial<Theme>> = {
  mill: { title: 'Mehl mahlen', prop: '🌾', verb: 'Mahlstein drehen' },
  sugarmill: { title: 'Zuckerrohr mahlen', prop: '🎋', verb: 'Mühlrad drehen' },
  dairy: { title: 'Butter stampfen', prop: '🥛', verb: 'Butterfass stampfen' },
  juicer: { title: 'Saft pressen', prop: '🍎', verb: 'Presse drehen' },
  winery: { title: 'Trauben stampfen', prop: '🍇', verb: 'Trauben stampfen' },
  brewery: { title: 'Bier brauen', prop: '🍺', verb: 'Braukessel rühren' },
};
const BAKE: Record<string, string> = {
  bakery: 'Brot backen', confectionery: 'Kuchen backen', kitchen: 'Kochen', roastery: 'Bohnen rösten',
  chocolaterie: 'Schokolade temperieren', smokehouse: 'Fisch räuchern', xmasstall: 'Weihnachtsbäckerei', easterstall: 'Osterbäckerei', winestall: 'Festtagsküche',
};
const SORT: Record<string, string> = {
  jamkitchen: 'Gläser abfüllen', weaver: 'Garn sortieren', chandlery: 'Kerzen ziehen', teahouse: 'Tee sortieren', perfumery: 'Düfte mischen',
  icecream: 'Eis portionieren', tailor: 'Stoffe sortieren', deli: 'Präsentkörbe packen', tropicbar: 'Cocktails mixen', manufactory: 'Kostbarkeiten verpacken',
};
const PACK: Record<string, string> = { egg: 'Eierkarton', milk: 'Milchkanne', wool: 'Wollkorb', honey: 'Honigkiste', truffle: 'Trüffelkorb', goatmilk: 'Milchkanne', feather: 'Federsack', fish: 'Fischkiste', quailegg: 'Eierkarton' };

function themeFor(e: Entity): Theme | null {
  if (e.kind === 'pen') {
    const a = animalById.get(e.def)!;
    const ground: Record<string, [string, string]> = { straw: ['#f1d98a', '#d9b862'], grass: ['#9ed36a', '#78b84b'], dirt: ['#b48a5e', '#8f6a45'], water: ['#7fd3f0', '#3d9bcc'], flowers: ['#a8dd7c', '#7cc04b'] };
    return { kind: 'collect', title: `${a.productName} einsammeln`, verb: 'einsammeln', bg: ground[a.ground], prop: a.animalIcon, pack: PACK[a.product] || 'Kiste',
      help: `Tippe schnell auf ${a.productIcon}, bevor es verschwindet, und füll die Kisten. Nicht auf 💩 tippen!` };
  }
  if (e.kind !== 'building') return null;
  const b = buildingById.get(e.def)!;
  if (GRIND[b.id]) { const g = GRIND[b.id]; return { kind: 'grind', title: g.title!, verb: g.verb!, bg: ['#f3e2c4', '#d9bf94'], prop: g.prop!, help: 'Tippe schnell hintereinander (oder wische im Kreis), damit die Nadel im grünen Bereich bleibt. Zu schnell ist auch nicht gut!' }; }
  if (BAKE[b.id]) return { kind: 'bake', title: BAKE[b.id], verb: 'backen', bg: ['#5d4037', '#3e2723'], prop: '🔥', help: 'Hol jedes Blech raus, wenn der Balken im goldenen Bereich ist. Zu früh ist es roh, zu spät verbrannt!' };
  return { kind: 'sort', title: SORT[b.id] || 'Sortieren', verb: 'sortieren', bg: ['#e8eef2', '#c9d6de'], prop: '📦', help: 'Tippe nur auf die richtigen Sachen auf dem Band und pack sie ein. Falsche Sachen durchlaufen lassen!' };
}

export function minigameLabel(e: Entity) { const t = themeFor(e); return t ? t.title : ''; }

// ── Bildschirm ─────────────────────────────────────────────
const LW = 420, LH = 700;
let root: HTMLElement | null = null, cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D;
let scale = 1, ox = 0, oy = 0, DPR = 1;
let open = false;
export const mgOpen = () => open;
let ent: Entity | null = null, theme: Theme | null = null;
let phase: 'intro' | 'count' | 'play' | 'done' = 'intro';
let time = 0, dur = 25, countT = 0, score = 0;
let anim = 0, lastT = performance.now(), shakeT = 0;
const floats: { x: number; y: number; text: string; color: string; t: number }[] = [];
const addFloat = (x: number, y: number, text: string, color = '#fff') => floats.push({ x, y, text, color, t: 0 });

// Zustand der Spieltypen
let product = '📦', goodIcons: string[] = [], badIcons: string[] = [];
let pops: { x: number; y: number; icon: string; bad: boolean; t: number; life: number }[] = [];
let popT = 0, collected = 0;
const TARGET = 18;
let speed = 0, progress = 0, angle = 0, lastDragA: number | null = null, warnT = 0;
let trays: { d: number; rate: number; state: 'bake' | 'wait'; wait: number; result: '' | 'perfect' | 'ok' | 'raw' | 'burnt'; rt: number }[] = [];
let quality = 0;
const BAKE_TARGET = 8;
let belt: { x: number; icon: string; good: boolean; gone: boolean; lane: number }[] = [];
let beltT = 0, hits = 0, wrong = 0, missed = 0;
const SORT_TARGET = 14;

export function openMinigame(e: Entity) {
  if (!G.mgPossible(e)) { toast(e.kind === 'pen' ? 'Füttere zuerst deine Tiere – dann kannst du einsammeln' : 'Starte zuerst eine Produktion – dann kannst du selbst mit anpacken', 'info'); return; }
  theme = themeFor(e); ent = e;
  if (!theme) return;
  if (!root) build();
  open = true; phase = 'intro';
  document.body.classList.add('inmg');
  root!.classList.remove('hidden');
  resize();
  setup();
  showCard('intro');
  audio.click();
}
function closeMg() {
  open = false; ent = null;
  root?.classList.add('hidden');
  document.body.classList.remove('inmg');
}
function build() {
  root = document.createElement('div');
  root.className = 'mgscreen hidden';
  root.innerHTML = `<canvas></canvas>
    <div class="shop-top"><button class="btn" id="mgBack">✕</button><div class="shop-title"><b id="mgTitle"></b><small id="mgSub"></small></div></div>
    <div class="mgtimer"><i id="mgTime"></i></div>
    <div class="mgcard hidden" id="mgCard"></div>`;
  document.body.appendChild(root);
  cv = root.querySelector('canvas')!;
  ctx = cv.getContext('2d')!;
  window.addEventListener('resize', () => { if (open) resize(); });
  (root.querySelector('#mgBack') as HTMLElement).onclick = () => { audio.click(); closeMg(); };
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', () => { lastDragA = null; });
}
function resize() {
  DPR = Math.min(devicePixelRatio || 1, 2.5);
  const W = innerWidth, H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const top = 100, bot = 20;
  scale = Math.min(W / LW, (H - top - bot) / LH);
  ox = (W - LW * scale) / 2; oy = top + ((H - top - bot) - LH * scale) / 2;
}
function setup() {
  const t = theme!, e = ent!;
  (root!.querySelector('#mgTitle') as HTMLElement).textContent = t.title;
  time = 0; score = 0; floats.length = 0;
  pops = []; belt = []; trays = []; speed = 0; progress = 0; collected = 0; hits = 0; wrong = 0; missed = 0; quality = 0;
  if (e.kind === 'pen') {
    const a = animalById.get(e.def)!;
    product = a.productIcon; dur = 25;
    pops = []; popT = 0.5; collected = 0;
    badIcons = [a.id === 'fish' ? '🥾' : '💩'];
  } else {
    const job = G.mgJob(e)!;
    const r = recipeById.get(job.r)!;
    product = ITEMS.get(job.r)!.icon;
    if (t.kind === 'grind') { dur = 25; speed = 0; progress = 0; angle = 0; }
    if (t.kind === 'bake') {
      dur = 30; quality = 0;
      trays = Array.from({ length: 4 }, (_, i) => ({ d: 0, rate: 0, state: 'wait' as const, wait: 0.4 + i * 1.1, result: '' as const, rt: 0 }));
    }
    if (t.kind === 'sort') {
      dur = 25; belt = []; beltT = 0.3; hits = 0; wrong = 0; missed = 0;
      goodIcons = [...new Set([product, ...r.inputs.map(([id]) => ITEMS.get(id)!.icon)])];
      const pool = [...ITEMS.values()].map(i => i.icon).filter(ic => !goodIcons.includes(ic));
      badIcons = Array.from({ length: 6 }, () => pool[Math.floor(Math.random() * pool.length)]);
    }
  }
  updateSub();
}
function updateSub() {
  const sub = root!.querySelector('#mgSub') as HTMLElement;
  if (!theme) return;
  if (theme.kind === 'collect') sub.textContent = `${collected}/${TARGET} eingesammelt`;
  if (theme.kind === 'grind') sub.textContent = `${Math.round(progress * 100)} % fertig`;
  if (theme.kind === 'bake') sub.textContent = `${quality.toFixed(1).replace('.', ',')} / ${BAKE_TARGET} Bleche`;
  if (theme.kind === 'sort') sub.textContent = `${hits} eingepackt${wrong ? ` · ${wrong} falsch` : ''}`;
}
function currentScore() {
  if (!theme) return 0;
  if (theme.kind === 'collect') return Math.min(1, collected / TARGET);
  if (theme.kind === 'grind') return Math.min(1, progress);
  if (theme.kind === 'bake') return Math.min(1, quality / BAKE_TARGET);
  return Math.max(0, Math.min(1, (hits - wrong * 0.7) / SORT_TARGET));
}
function showCard(kind: 'intro' | 'result') {
  const card = root!.querySelector('#mgCard') as HTMLElement;
  card.classList.remove('hidden');
  if (kind === 'intro') {
    card.innerHTML = `<div class="mbox"><div class="big">${theme!.kind === 'collect' ? theme!.prop : product}</div><h2>${theme!.title}</h2><p>${theme!.help}</p>
      <p class="small">Gut gespielt: <b>${ent!.kind === 'pen' ? 'Tierprodukte' : 'die ganze Warteschlange'} sofort fertig</b> + Extra-XP · Perfekt: Chance auf ein <b>Bonus-Stück</b></p>
      <button class="btn go big" id="mgGo">Los geht's!</button></div>`;
    (card.querySelector('#mgGo') as HTMLElement).onclick = () => { card.classList.add('hidden'); phase = 'count'; countT = 3; audio.click(); };
    return;
  }
  const s = score;
  const stars = s >= 0.9 ? 3 : s >= 0.65 ? 2 : s >= 0.35 ? 1 : 0;
  const res = G.mgFinish(ent!, s);
  const it = res.item ? ITEMS.get(res.item) : null;
  card.innerHTML = `<div class="mbox"><div class="mgstars">${'⭐'.repeat(stars)}${'<span class="dim">⭐</span>'.repeat(3 - stars)}</div>
    <h2>${stars === 3 ? 'Perfekt!' : stars === 2 ? 'Super gemacht!' : stars === 1 ? 'Geschafft!' : 'Knapp daneben'}</h2>
    <p>${Math.round(s * 100)} %</p>
    ${res.finished && it ? `<p>${res.count > 1 ? `${res.count} Waren` : `${it.icon} <b>${it.name}</b>`} sofort fertig und eingesammelt!</p>` : '<p>Die Produktion läuft normal weiter. Versuch es gleich nochmal!</p>'}
    <p class="small">+${res.xp} ⭐${res.bonus ? ` · Bonus: +1 ${it?.icon}` : ''}${res.gem ? ' · +1 💎' : ''}</p>
    <div class="rowbtns">${G.mgPossible(ent!) ? '<button class="btn" id="mgAgain">Nochmal</button>' : ''}<button class="btn go" id="mgOk">Zurück zum Hof</button></div></div>`;
  if (stars >= 2) audio.quest(); else if (stars === 1) audio.coin(); else audio.error();
  const again = card.querySelector('#mgAgain') as HTMLElement | null;
  if (again) again.onclick = () => { card.classList.add('hidden'); setup(); phase = 'count'; countT = 3; };
  (card.querySelector('#mgOk') as HTMLElement).onclick = () => closeMg();
}

// ── Eingabe ────────────────────────────────────────────────
const toL = (e: PointerEvent) => ({ x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale });
function onDown(ev: PointerEvent) {
  if (phase !== 'play' || !theme) return;
  const p = toL(ev);
  if (theme.kind === 'collect') {
    let best = -1, bd = 46;
    pops.forEach((o, i) => { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) {
      const o = pops.splice(best, 1)[0];
      if (o.bad) { collected = Math.max(0, collected - 2); shakeT = 0.35; addFloat(o.x, o.y, '−2 😖', '#ffcdd2'); audio.error(); }
      else { collected++; addFloat(o.x, o.y, '+1', '#fff59d'); audio.pop(); }
    }
  } else if (theme.kind === 'grind') {
    speed = Math.min(1.25, speed + 0.1); audio.plant();
    lastDragA = Math.atan2(p.y - 330, p.x - LW / 2);
  } else if (theme.kind === 'bake') {
    trays.forEach((tr, i) => {
      const r = trayRect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h && tr.state === 'bake') takeOut(tr, r);
    });
  } else if (theme.kind === 'sort') {
    let best: typeof belt[number] | null = null, bd = 44;
    for (const b of belt) { if (b.gone) continue; const y = laneY(b.lane); const d = Math.hypot(b.x - p.x, y - p.y); if (d < bd) { bd = d; best = b; } }
    if (best) {
      best.gone = true;
      if (best.good) { hits++; addFloat(best.x, laneY(best.lane), '+1 📦', '#c8e6c9'); audio.pop(); }
      else { wrong++; shakeT = 0.3; addFloat(best.x, laneY(best.lane), 'Falsch! ✖', '#ffcdd2'); audio.error(); }
    }
  }
  updateSub();
}
function onMove(ev: PointerEvent) {
  if (phase !== 'play' || theme?.kind !== 'grind' || lastDragA === null || ev.buttons === 0) return;
  const p = toL(ev);
  const a = Math.atan2(p.y - 330, p.x - LW / 2);
  let d = a - lastDragA; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  speed = Math.min(1.25, speed + Math.abs(d) * 0.09);
  lastDragA = a;
}

// ── Backen ─────────────────────────────────────────────────
function trayRect(i: number) { return { x: 40 + (i % 2) * 180, y: 230 + Math.floor(i / 2) * 170, w: 160, h: 130 }; }
function takeOut(tr: typeof trays[number], r: { x: number; y: number; w: number }) {
  const d = tr.d;
  let res: typeof tr.result, q: number;
  if (d < 0.75) { res = 'raw'; q = 0.25; } else if (d <= 1.0) { res = 'perfect'; q = 1; } else if (d <= 1.15) { res = 'ok'; q = 0.6; } else { res = 'burnt'; q = 0; }
  quality += q; tr.result = res; tr.rt = 0.9; tr.state = 'wait'; tr.wait = 1.0;
  addFloat(r.x + r.w / 2, r.y, res === 'perfect' ? 'Goldbraun! ✨' : res === 'ok' ? 'Etwas dunkel' : res === 'raw' ? 'Noch roh!' : 'Verbrannt! 🔥', res === 'perfect' ? '#fff59d' : '#ffcdd2');
  if (res === 'perfect') audio.coin(); else audio.click();
}
// ── Sortieren ──────────────────────────────────────────────
const laneY = (l: number) => 330 + l * 110;

// ── Simulation & Zeichnen ─────────────────────────────────
export function mgFrame() {
  const t = performance.now(); const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; anim += dt;
  if (!theme || !ent) return;
  if (phase === 'count') { countT -= dt; if (countT <= 0) { phase = 'play'; time = 0; audio.click(); } }
  if (phase === 'play') { time += dt; step(dt); if (time >= dur) { phase = 'done'; score = currentScore(); showCard('result'); } }
  shakeT = Math.max(0, shakeT - dt);
  (root!.querySelector('#mgTime') as HTMLElement).style.width = `${Math.max(0, 1 - time / dur) * 100}%`;
  draw(dt);
}
function step(dt: number) {
  const k = theme!.kind;
  if (k === 'collect') {
    popT -= dt;
    const tempo = 1 + time / dur * 0.6;
    if (popT <= 0) {
      popT = (0.62 + Math.random() * 0.3) / tempo;
      const bad = Math.random() < 0.18;
      pops.push({ x: 50 + Math.random() * 320, y: 170 + Math.random() * 330, icon: bad ? badIcons[0] : product, bad, t: 0, life: (bad ? 1.8 : 1.5 + Math.random() * 0.8) / Math.sqrt(tempo) });
    }
    for (const o of pops) o.t += dt;
    pops = pops.filter(o => o.t < o.life);
  } else if (k === 'grind') {
    speed = Math.max(0, speed - dt * (0.22 + speed * 0.25));
    angle += speed * dt * 7;
    if (speed >= 0.42 && speed <= 0.8) progress += dt / 12;
    else if (speed > 0.9) { progress = Math.max(0, progress - dt / 25); warnT += dt; if (warnT > 0.6) { warnT = 0; addFloat(LW / 2, 200, 'Zu schnell! 🔥', '#ffcdd2'); } }
    progress = Math.min(1, progress);
    if (progress >= 1) { time = dur; }
    updateSub();
  } else if (k === 'bake') {
    for (let i = 0; i < trays.length; i++) {
      const tr = trays[i];
      tr.rt = Math.max(0, tr.rt - dt);
      if (tr.state === 'wait') { tr.wait -= dt; if (tr.wait <= 0 && time < dur - 2) { tr.state = 'bake'; tr.d = 0; tr.rate = 1 / (4.5 + Math.random() * 3.5); tr.result = ''; } continue; }
      tr.d += tr.rate * dt;
      if (tr.d > 1.3) { const r = trayRect(i); takeOut(tr, r); }
    }
    updateSub();
  } else if (k === 'sort') {
    beltT -= dt;
    const sp = 70 + time * 3.2;
    if (beltT <= 0) {
      beltT = 0.75 + Math.random() * 0.5 - time * 0.01;
      const good = Math.random() < 0.55;
      belt.push({ x: -30, icon: good ? goodIcons[Math.floor(Math.random() * goodIcons.length)] : badIcons[Math.floor(Math.random() * badIcons.length)], good, gone: false, lane: Math.random() < 0.5 ? 0 : 1 });
    }
    for (const b of belt) { b.x += sp * dt; if (!b.gone && b.x > LW + 20) { b.gone = true; if (b.good) missed++; } }
    belt = belt.filter(b => b.x < LW + 40 && !(b.gone && b.x < 0));
  }
}
function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function emoji(ic: string, x: number, y: number, size: number) { ctx.drawImage(emojiCanvas(ic, 64), x - size / 2, y - size / 2, size, size); }
function draw(dt: number) {
  const W = innerWidth, H = innerHeight, th = theme!;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#6b4a2f'); bg.addColorStop(1, '#3f2a1a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(ox + (shakeT > 0 ? Math.sin(anim * 60) * 5 * shakeT : 0), oy); ctx.scale(scale, scale);
  rr(0, 0, LW, LH, 18); ctx.save(); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, LH); g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  if (th.kind === 'collect') drawCollect();
  if (th.kind === 'grind') drawGrind();
  if (th.kind === 'bake') drawBake();
  if (th.kind === 'sort') drawSort();
  ctx.restore();
  // Countdown
  if (phase === 'count') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, LW, LH);
    const n = Math.ceil(countT);
    ctx.font = `700 ${120 + (countT % 1) * 40}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = '#5d3a1d'; ctx.strokeText(String(n), LW / 2, LH / 2); ctx.fillStyle = '#ffd76a'; ctx.fillText(String(n), LW / 2, LH / 2);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt;
    if (f.t > 1.1) { floats.splice(i, 1); continue; }
    ctx.globalAlpha = 1 - f.t / 1.1;
    ctx.font = '700 20px Fredoka, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,25,15,0.85)';
    ctx.strokeText(f.text, f.x, f.y - f.t * 50); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 50);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
function drawCollect() {
  // Halme/Tupfen
  for (let i = 0; i < 70; i++) { const x = (i * 97) % LW, y = 120 + ((i * 53) % 420); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x, y, 10, 2); }
  // Tiere laufen umher
  const a = animalById.get(ent!.def)!;
  for (let i = 0; i < 5; i++) {
    const x = 60 + ((anim * (14 + i * 5) + i * 90) % 320), y = 150 + i * 75 + Math.sin(anim * 2 + i) * 8;
    ctx.save(); ctx.translate(x, y); if (Math.floor((anim * (14 + i * 5) + i * 90) / 320) % 2) ctx.scale(-1, 1);
    ctx.globalAlpha = 0.85; emoji(a.animalIcon, 0, 0, 40); ctx.restore(); ctx.globalAlpha = 1;
  }
  // Erscheinende Produkte
  for (const o of pops) {
    const p = o.t / o.life;
    const s = o.t < 0.15 ? o.t / 0.15 : 1;
    ctx.strokeStyle = o.bad ? 'rgba(200,60,40,0.7)' : 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(o.x, o.y, 30, -Math.PI / 2, -Math.PI / 2 + (1 - p) * Math.PI * 2); ctx.stroke();
    emoji(o.icon, o.x, o.y + Math.sin(anim * 8 + o.x) * 2, 44 * s);
  }
  // Verpackung
  const boxes = 3, per = TARGET / boxes;
  ctx.fillStyle = 'rgba(60,35,15,0.25)'; rr(10, 560, LW - 20, 128, 16); ctx.fill();
  ctx.font = '700 13px Fredoka, sans-serif'; ctx.fillStyle = '#4a3424'; ctx.textAlign = 'left'; ctx.fillText(`${theme!.pack}:`, 22, 578);
  for (let b = 0; b < boxes; b++) {
    const x = 22 + b * 132, y = 588;
    const full = collected >= (b + 1) * per;
    ctx.fillStyle = full ? '#c8e6c9' : '#e9cfa3'; rr(x, y, 120, 88, 10); ctx.fill();
    ctx.strokeStyle = '#a0784f'; ctx.lineWidth = 2; ctx.stroke();
    for (let k = 0; k < per; k++) {
      const cx = x + 22 + (k % 3) * 38, cy = y + 24 + Math.floor(k / 3) * 40;
      ctx.fillStyle = 'rgba(120,80,40,0.25)'; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7); ctx.fill();
      if (collected > b * per + k) emoji(product, cx, cy, 28);
    }
    if (full) emoji('✅', x + 108, y + 8, 22);
  }
}
function drawGrind() {
  // Anzeige
  const cx = LW / 2, cy = 330;
  ctx.lineWidth = 22; ctx.lineCap = 'butt';
  const arc = (a0: number, a1: number, col: string) => { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, 130, 90, Math.PI + a0 * Math.PI, Math.PI + a1 * Math.PI); ctx.stroke(); };
  arc(0, 0.42 / 1.25, '#b0bec5'); arc(0.42 / 1.25, 0.8 / 1.25, '#66bb6a'); arc(0.8 / 1.25, 0.9 / 1.25, '#ffca28'); arc(0.9 / 1.25, 1, '#e53935');
  const na = Math.PI + Math.min(1, speed / 1.25) * Math.PI;
  ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, 130); ctx.lineTo(cx + Math.cos(na) * 84, 130 + Math.sin(na) * 84); ctx.stroke();
  ctx.fillStyle = '#3e2723'; ctx.beginPath(); ctx.arc(cx, 130, 9, 0, 7); ctx.fill();
  ctx.font = '700 14px Fredoka, sans-serif'; ctx.fillStyle = '#4a3424'; ctx.textAlign = 'center';
  ctx.fillText(speed > 0.9 ? 'Zu schnell!' : speed >= 0.42 && speed <= 0.8 ? 'Genau richtig!' : 'Schneller!', cx, 160);
  // Mahlstein
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle);
  const sg = ctx.createRadialGradient(-30, -30, 10, 0, 0, 110); sg.addColorStop(0, '#d7d2c8'); sg.addColorStop(1, '#8f897f');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 110, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(60,50,40,0.35)'; ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 25, Math.sin(a) * 25); ctx.lineTo(Math.cos(a + 0.4) * 105, Math.sin(a + 0.4) * 105); ctx.stroke(); }
  ctx.fillStyle = '#6d4c33'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, 7); ctx.fill();
  ctx.fillStyle = '#8d6e4a'; rr(60, -12, 70, 24, 10); ctx.fill();
  ctx.restore();
  emoji(theme!.prop, cx - 150, cy - 90, 50);
  // Produkt sammelt sich
  const n = Math.floor(progress * 12);
  ctx.fillStyle = 'rgba(60,35,15,0.2)'; rr(60, 480, 300, 110, 18); ctx.fill();
  for (let i = 0; i < n; i++) emoji(product, 92 + (i % 6) * 47, 512 + Math.floor(i / 6) * 50, 36);
  // Fortschritt
  ctx.fillStyle = '#5d3a1d'; rr(40, 620, LW - 80, 26, 13); ctx.fill();
  const pg = ctx.createLinearGradient(40, 0, LW - 40, 0); pg.addColorStop(0, '#9be36a'); pg.addColorStop(1, '#4caf50');
  ctx.fillStyle = pg; rr(43, 623, Math.max(20, (LW - 86) * progress), 20, 10); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 13px Fredoka, sans-serif'; ctx.fillText(`${Math.round(progress * 100)} %`, LW / 2, 634);
  if (phase === 'play' && time < 4) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; rr(LW / 2 - 120, 440, 240, 30, 15); ctx.fill(); ctx.fillStyle = '#5d3a1d'; ctx.fillText('👆 Tippen oder im Kreis wischen', LW / 2, 455); }
}
function drawBake() {
  // Ofen
  ctx.fillStyle = '#4e342e'; rr(20, 180, LW - 40, 380, 24); ctx.fill();
  ctx.fillStyle = '#2b1d17'; rr(30, 210, LW - 60, 340, 18); ctx.fill();
  const glow = ctx.createRadialGradient(LW / 2, 520, 10, LW / 2, 520, 260); glow.addColorStop(0, 'rgba(255,140,40,0.45)'); glow.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = glow; ctx.fillRect(30, 210, LW - 60, 340);
  emoji('🔥', LW / 2, 590, 40);
  ctx.font = '700 15px Fredoka, sans-serif'; ctx.fillStyle = '#ffe0b2'; ctx.textAlign = 'center'; ctx.fillText(`Ziel: ${BAKE_TARGET} goldbraune Bleche`, LW / 2, 150);
  trays.forEach((tr, i) => {
    const r = trayRect(i);
    ctx.fillStyle = '#9e9e9e'; rr(r.x, r.y + 60, r.w, 14, 6); ctx.fill();
    if (tr.state === 'bake') {
      const d = tr.d;
      const col = d < 0.75 ? '#f5deb3' : d <= 1 ? '#e0a050' : d <= 1.15 ? '#a0522d' : '#3e2723';
      ctx.fillStyle = col; rr(r.x + 12, r.y + 30, r.w - 24, 34, 12); ctx.fill();
      ctx.globalAlpha = d > 1.15 ? 0.4 : 1; emoji(product, r.x + r.w / 2, r.y + 38, 46); ctx.globalAlpha = 1;
      if (d > 1.05) { ctx.fillStyle = `rgba(80,80,80,${Math.min(0.6, (d - 1.05) * 3)})`; ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + 10 - (anim * 30) % 30, 14, 0, 7); ctx.fill(); }
      // Garbalken
      ctx.fillStyle = '#1b1210'; rr(r.x + 8, r.y + 92, r.w - 16, 16, 8); ctx.fill();
      const zx = (v: number) => r.x + 10 + (r.w - 20) * Math.min(1, v / 1.3);
      ctx.fillStyle = '#ffd54f'; ctx.fillRect(zx(0.75), r.y + 94, zx(1.0) - zx(0.75), 12);
      ctx.fillStyle = '#a0522d'; ctx.fillRect(zx(1.0), r.y + 94, zx(1.15) - zx(1.0), 12);
      ctx.fillStyle = '#fff'; ctx.fillRect(zx(d) - 2, r.y + 90, 4, 20);
      if (d >= 0.75 && d <= 1) { ctx.strokeStyle = `rgba(255,215,64,${0.5 + 0.5 * Math.sin(anim * 10)})`; ctx.lineWidth = 4; rr(r.x - 2, r.y + 20, r.w + 4, 94, 14); ctx.stroke(); }
    } else if (tr.rt > 0) {
      emoji(tr.result === 'perfect' ? '✨' : tr.result === 'burnt' ? '💨' : tr.result === 'raw' ? '🥶' : '👍', r.x + r.w / 2, r.y + 40, 40);
    }
  });
}
function drawSort() {
  // Kiste oben
  ctx.font = '700 14px Fredoka, sans-serif'; ctx.fillStyle = '#37474f'; ctx.textAlign = 'center';
  ctx.fillText('Richtig sind:', LW / 2, 120);
  goodIcons.slice(0, 5).forEach((ic, i) => emoji(ic, LW / 2 - (Math.min(5, goodIcons.length) - 1) * 26 + i * 52, 160, 40));
  // Bänder
  for (let l = 0; l < 2; l++) {
    const y = laneY(l);
    ctx.fillStyle = '#455a64'; rr(-10, y - 34, LW + 20, 68, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 3;
    for (let x = -40; x < LW + 40; x += 40) { const xx = x + ((anim * (70 + time * 3.2)) % 40); ctx.beginPath(); ctx.moveTo(xx, y - 30); ctx.lineTo(xx - 12, y + 30); ctx.stroke(); }
  }
  for (const b of belt) if (!b.gone) emoji(b.icon, b.x, laneY(b.lane), 48);
  // Kiste unten
  ctx.fillStyle = '#c69c6d'; rr(110, 580, 200, 90, 14); ctx.fill();
  ctx.fillStyle = '#a0784f'; ctx.fillRect(110, 600, 200, 6);
  ctx.fillStyle = '#4a3424'; ctx.font = '700 16px Fredoka, sans-serif'; ctx.fillText(`📦 ${hits} / ${SORT_TARGET}`, LW / 2, 640);
}
// Nur für automatisierte Tests
export const _dbg = () => ({ phase, pops, trays, belt, speed, toScreen: (x: number, y: number) => ({ x: ox + x * scale, y: oy + y * scale }), laneY, trayRect });
