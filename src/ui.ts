import {
  CROPS, TREES, ANIMALS, BUILDINGS, DECOS, EXPANSIONS, XP_TABLE, ITEMS, MAX_ANIMALS, MAX_BUILDING_LEVEL,
  cropById, treeById, animalById, buildingById, decoById, recipeById, PETS, petCost, EVENTS, activeEvent, SHOP_LEVEL, shopBuildCost,
  buildingCost, buildingUpgradeCost, penCost, animalCost, treeCost, decoCost, sellPrice,
} from './data';
import * as G from './game';
import { S, Entity, fmt, fmtTime } from './game';
import { ghost, setGrid, previewSprite, timeOfDayLabel, resetActors, centerOn } from './render';
import * as C from './cloud';
import { openShopScreen } from './shop';
import { openBiz, hasBiz, bizBackground } from './biz';
import { audio } from './audio';

// ── Modus ──────────────────────────────────────────────────
export type Mode = 'hand' | 'seed' | 'place' | 'move' | 'remove';
export const ui = {
  mode: 'hand' as Mode,
  place: null as G.PlaceDef | null,
  moving: null as Entity | null,
};

const root = () => document.getElementById('ui')!;
const h = (html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export function icon(id: string, big = false) {
  const it = ITEMS.get(id);
  if (!it) return '';
  return `<span class="ic${big ? ' big' : ''}">${it.icon}${it.badge ? `<span class="bdg">${it.badge}</span>` : ''}</span>`;
}

// ── Grundgerüst ────────────────────────────────────────────
export function buildUI() {
  root().innerHTML = `
  <div class="top">
    <div class="lvl" id="lvl"><div class="ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" class="bgc"/><circle cx="22" cy="22" r="19" class="fg" id="xpring"/></svg><b id="lvlnum">1</b></div><div class="xptxt" id="xptxt"></div></div>
    <div class="pill coins" id="coins">🪙 <b>0</b></div>
    <div class="pill gems" id="gems">💎 <b>0</b></div>
    <div class="pill beauty" id="beauty" title="Hofschönheit">🌸 <b>0</b></div>
    <div class="spacer"></div>
    <div class="pill tod" id="tod">☀️</div>
    <button class="round" id="btnWheel" aria-label="Glücksrad">🎡<em class="dot hidden" id="wheelDot"></em></button>
    <button class="round" id="btnSettings" aria-label="Einstellungen">⚙️</button>
  </div>
  <div class="quests" id="quests"></div>
  <div class="modechip hidden" id="modechip"></div>
  <div class="favbar" id="favbar"></div>
  <div class="toolbar">
    <button data-act="hand" class="tb on"><span>👆</span><i>Hand</i></button>
    <button data-act="seed" class="tb"><span>🌱</span><i>Säen</i></button>
    <button data-act="shop" class="tb"><span>🛒</span><i>Bauen</i></button>
    <button data-act="inv" class="tb"><span>📦</span><i>Lager</i></button>
    <button data-act="orders" class="tb"><span>📋</span><i>Aufträge</i><em class="badge hidden" id="bOrders"></em></button>
    <button data-act="goals" class="tb"><span>⭐</span><i>Ziele</i><em class="badge hidden" id="bGoals"></em></button>
    <button data-act="tools" class="tb"><span>🧰</span><i>Werkzeug</i></button>
  </div>
  <div class="visitbar hidden" id="visitbar"></div>
  <div class="toasts" id="toasts"></div>
  <div class="backdrop hidden" id="backdrop"></div>
  <div class="sheet hidden" id="sheet"><div class="grab"></div><div class="sheet-in" id="sheetIn"></div></div>
  <div class="modal hidden" id="modal"></div>
  `;
  root().querySelectorAll<HTMLButtonElement>('.toolbar .tb').forEach(b => b.onclick = () => { audio.click(); toolbar(b.dataset.act!); });
  document.getElementById('btnSettings')!.onclick = () => { audio.click(); openSettings(); };
  document.getElementById('btnWheel')!.onclick = () => { audio.click(); openWheel(); };
  document.getElementById('backdrop')!.onclick = closeSheet;
  document.getElementById('beauty')!.onclick = () => toast(`Hofschönheit ${G.beauty()} → +${Math.round(G.beautyBonus() * 100)}% Münzen bei Verkauf & Aufträgen. Deko erhöht die Schönheit!`, 'info');
  document.getElementById('lvl')!.onclick = () => toast(`Level ${S.level}: ${fmt(S.xp)} / ${fmt(XP_TABLE[S.level])} XP`, 'info');
  // Wischen zum Schließen
  let sy = 0, dy = 0;
  const sheet = document.getElementById('sheet')!;
  const grab = sheet.querySelector('.grab') as HTMLElement;
  grab.addEventListener('pointerdown', e => { sy = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', e => { if (!sy) return; dy = Math.max(0, e.clientY - sy); sheet.style.transform = `translateY(${dy}px)`; });
  grab.addEventListener('pointerup', () => { sheet.style.transform = ''; if (dy > 80) closeSheet(); sy = 0; });
  refreshHUD();
  updateFavbar();
  initSheetGuard();
  setInterval(liveUpdate, 250);
}

function toolbar(act: string) {
  if (act === 'hand') { setMode('hand'); return; }
  if (act === 'seed') { openSeeds(); return; }
  if (act === 'shop') { openShop(lastShopTab); return; }
  if (act === 'inv') { openInventory(); return; }
  if (act === 'orders') { openOrders(); return; }
  if (act === 'goals') { openGoals(); return; }
  if (act === 'tools') { openTools(); return; }
}
export function setMode(m: Mode) {
  ui.mode = m;
  if (m !== 'place') ui.place = null;
  if (m !== 'move') ui.moving = null;
  ghost.on = false;
  setGrid(m === 'place' || m === 'move');
  updateFavbar();
  root().querySelectorAll<HTMLButtonElement>('.toolbar .tb').forEach(b => b.classList.toggle('on', b.dataset.act === m || (m === 'seed' && b.dataset.act === 'seed') || ((m === 'move' || m === 'remove') && b.dataset.act === 'tools') || (m === 'place' && b.dataset.act === 'shop')));
  updateModeChip();
}
export function updateModeChip() {
  const chip = document.getElementById('modechip')!;
  const m = ui.mode;
  if (m === 'hand') { chip.classList.add('hidden'); return; }
  chip.classList.remove('hidden');
  if (m === 'seed') {
    const c = cropById.get(S.seed)!;
    chip.innerHTML = `<span>🌱 <b>${c.icon} ${c.name}</b> <small>${c.cost} 🪙</small><br><small id="mcPlots">Felder ${G.plotCount()}/${G.maxPlots()}</small></span><button id="mcChange">Ändern</button><button class="x" id="mcX">✕</button>`;
    document.getElementById('mcChange')!.onclick = () => openSeeds();
  } else if (m === 'place' && ui.place) {
    const info = G.placeInfo(ui.place);
    const okBtn = ghost.on ? `<button class="ok" id="mcOk">✔ Bauen</button>` : '';
    chip.innerHTML = `<span>🏗️ <b>${esc(info.name)}</b> <small>${info.gems ? info.gems + ' 💎' : fmt(info.cost) + ' 🪙'}</small><br><small>${ghost.on ? 'Tippe woanders hin zum Verschieben' : 'Tippe auf eine freie Stelle'}</small></span>${okBtn}<button class="x" id="mcX">✕</button>`;
    const ok = document.getElementById('mcOk'); if (ok) ok.onclick = () => confirmPlace();
  } else if (m === 'move') {
    chip.innerHTML = ui.moving ? `<span>✋ Verschiebe – tippe auf das Ziel</span>${ghost.on ? '<button class="ok" id="mcOk">✔ Hier</button>' : ''}<button class="x" id="mcX">✕</button>` : `<span>✋ Bewegen – tippe ein Objekt an</span><button class="x" id="mcX">✕</button>`;
    const ok = document.getElementById('mcOk'); if (ok) ok.onclick = () => confirmMove();
  } else if (m === 'remove') {
    chip.innerHTML = `<span>🗑️ Entfernen – tippe Felder, Wege oder Deko an</span><button class="x" id="mcX">✕</button>`;
  }
  const x = document.getElementById('mcX'); if (x) x.onclick = () => { audio.click(); setMode('hand'); };
}
export function confirmPlace() {
  if (!ui.place || !ghost.on) return;
  if (!ghost.ok) { audio.error(); toast('Hier ist kein Platz', 'bad'); return; }
  if (G.buyPlace(ui.place, ghost.x, ghost.y)) {
    const d = ui.place.kind === 'deco' ? decoById.get(ui.place.def) : null;
    const repeat = ui.place.kind === 'tree' || (d && (d.w === 1));
    ghost.on = false;
    if (!repeat) setMode('hand'); else updateModeChip();
  }
}
export function confirmMove() {
  if (!ui.moving || !ghost.on) return;
  if (G.moveEnt(ui.moving, ghost.x, ghost.y)) { ui.moving = null; ghost.on = false; updateModeChip(); }
}
export function startPlace(p: G.PlaceDef) {
  closeSheet();
  setMode('place');
  ui.place = p;
  const info = G.placeInfo(p);
  ghost.w = info.w; ghost.h = info.h; ghost.sprite = previewSprite(p.kind, p.def); ghost.on = false;
  updateModeChip();
}

// ── HUD ────────────────────────────────────────────────────
let lastCoins = -1;
export function refreshHUD(withSheet = true) {
  const set = (id: string, v: string) => { const el = document.querySelector(`#${id} b`); if (el) el.textContent = v; };
  set('coins', fmt(S.coins)); set('gems', String(S.gems)); set('beauty', String(G.beauty()));
  if (lastCoins >= 0 && S.coins !== lastCoins) { const el = document.getElementById('coins')!; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  lastCoins = S.coins;
  document.getElementById('lvlnum')!.textContent = String(S.level);
  const need = XP_TABLE[S.level] || 1;
  const p = Math.min(1, S.xp / need);
  const ring = document.getElementById('xpring') as unknown as SVGCircleElement;
  ring.style.strokeDasharray = `${p * 119.4} 200`;
  document.getElementById('xptxt')!.textContent = `${fmt(S.xp)}/${fmt(need)}`;
  const dl = S.orders.filter(G.canDeliver).length;
  const bo = document.getElementById('bOrders')!; bo.textContent = String(dl); bo.classList.toggle('hidden', !dl);
  const cl = G.claimableCount();
  const bg = document.getElementById('bGoals')!; bg.textContent = String(cl); bg.classList.toggle('hidden', !cl);
  document.getElementById('wheelDot')!.classList.toggle('hidden', !G.wheelFree());
  renderQuests();
  const mp = document.getElementById('mcPlots'); if (mp) mp.textContent = `Felder ${G.plotCount()}/${G.maxPlots()}`;
  if (withSheet && sheetRender) sheetRender();
}
function renderQuests() {
  const el = document.getElementById('quests')!;
  const qs = G.activeQuests();
  const ev = activeEvent();
  let evHtml = '';
  if (ev) {
    const st = G.eventState(ev.id), goal = ev.milestones[st.claimed];
    const ready = goal !== undefined && st.n >= goal;
    evHtml = `<div class="q ev${ready ? ' done' : ''}" data-ev="1"><span class="qi">${ev.icon}</span><div class="qt"><div><b>${ev.name}</b></div><div class="qbar"><i style="width:${goal ? Math.min(1, st.n / goal) * 100 : 100}%"></i></div></div><span class="qn">${ready ? '🎁' : goal ? `${st.n}/${goal}` : '✔'}</span></div>`;
  }
  const html = evHtml + qs.map(q => {
    const p = G.questProgress(q), done = p >= q.n;
    return `<div class="q${done ? ' done' : ''}" data-q="${q.id}"><span class="qi">${q.icon}</span><div class="qt"><div>${esc(q.text)}</div><div class="qbar"><i style="width:${(p / q.n) * 100}%"></i></div></div><span class="qn">${done ? '🎁' : `${p}/${q.n}`}</span></div>`;
  }).join('');
  if (el.dataset.h === html) return;
  el.dataset.h = html;
  el.innerHTML = html;
  const evEl = el.querySelector('[data-ev]') as HTMLElement | null;
  if (evEl) evEl.onclick = () => { audio.click(); openEvent(); };
  el.querySelectorAll<HTMLElement>('.q[data-q]').forEach(d => d.onclick = () => {
    const q = G.QUESTS.find(x => x.id === d.dataset.q)!;
    if (G.questProgress(q) >= q.n) G.claimQuest(q);
    else toast(`${q.text} · Belohnung: ${fmt(q.coins)} 🪙, ${fmt(q.xp)} ⭐${q.gems ? ', 1 💎' : ''}`, 'info');
  });
}
function liveUpdate() {
  const t = G.now();
  document.querySelectorAll<HTMLElement>('[data-t1]').forEach(el => {
    const t0 = +el.dataset.t0!, t1 = +el.dataset.t1!;
    const p = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
    const bar = el.querySelector('i'); if (bar) (bar as HTMLElement).style.width = p * 100 + '%';
    const lab = el.querySelector('span'); if (lab) lab.textContent = t >= t1 ? 'Fertig!' : fmtTime((t1 - t) / 1000);
  });
  document.querySelectorAll<HTMLElement>('[data-cd]').forEach(el => { el.textContent = String(Math.max(1, Math.ceil((+el.dataset.cd! - t) / 1000))); });
  // Panels neu zeichnen, wenn etwas fertig wurde
  if (sheetRender && sheetWatch && sheetWatch()) sheetRender();
  document.getElementById('tod')!.textContent = G.weather.kind === 'sun' ? timeOfDayLabel() : G.WEATHER_ICON[G.weather.kind];
}

// ── Toasts ────────────────────────────────────────────────
export function toast(text: string, kind: 'good' | 'bad' | 'info' = 'info') {
  const box = document.getElementById('toasts')!;
  const el = h(`<div class="toast ${kind}">${esc(text)}</div>`);
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild!.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, kind === 'bad' ? 2200 : 2800);
}

// ── Sheet ──────────────────────────────────────────────────
let sheetRender: (() => void) | null = null;
let sheetPointerDown = false, sheetPending = false;
function initSheetGuard() {
  const sheet = document.getElementById('sheet')!;
  sheet.addEventListener('pointerdown', () => { sheetPointerDown = true; }, true);
  const release = () => {
    if (!sheetPointerDown) return;
    sheetPointerDown = false;
    // erst nach dem Klick-Ereignis neu zeichnen
    setTimeout(() => { if (sheetPending && sheetRender) { sheetPending = false; sheetRender(); } }, 30);
  };
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
}
let sheetWatch: (() => boolean) | null = null;
export function openSheet(render: (el: HTMLElement) => void, watch?: () => boolean) {
  const sheet = document.getElementById('sheet')!, inner = document.getElementById('sheetIn')!;
  document.getElementById('backdrop')!.classList.remove('hidden');
  sheet.classList.remove('hidden');
  requestAnimationFrame(() => sheet.classList.add('open'));
  const doRender = () => { const sc = inner.scrollTop; const tabs = inner.querySelector('.tabs'); const tsc = tabs ? tabs.scrollLeft : 0; render(inner); inner.scrollTop = sc; const t2 = inner.querySelector('.tabs'); if (t2) t2.scrollLeft = tsc; };
  // Nie neu zeichnen, während ein Finger auf dem Fenster liegt – sonst gehen Klicks verloren
  sheetRender = () => { if (sheetPointerDown) { sheetPending = true; return; } doRender(); };
  sheetWatch = watch || null;
  inner.scrollTop = 0;
  render(inner);
}
export function closeSheet() {
  const sheet = document.getElementById('sheet')!;
  sheet.classList.remove('open');
  document.getElementById('backdrop')!.classList.add('hidden');
  sheetRender = null; sheetWatch = null;
  setTimeout(() => { if (!sheet.classList.contains('open')) sheet.classList.add('hidden'); }, 250);
}
export const sheetOpen = () => !!sheetRender;
function head(title: string, sub = '') { return `<div class="sh-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="close" data-close>✕</button></div>`; }
function wire(el: HTMLElement) { el.querySelectorAll<HTMLElement>('[data-close]').forEach(b => b.onclick = () => { audio.click(); closeSheet(); }); }

// ── Saatgut ────────────────────────────────────────────────
function openSeeds() {
  openSheet(el => {
    el.innerHTML = head('🌱 Saatgut', `Wähle eine Pflanze, dann tippe oder wische über Wiese oder Felder. Felder: ${G.plotCount()}/${G.maxPlots()}`) + `<div class="grid">${CROPS.map(c => {
      const lock = c.level > S.level;
      const profit = c.sell - c.cost;
      return `<button class="card${lock ? ' locked' : ''}${c.id === S.seed ? ' sel' : ''}" data-c="${c.id}">
        <div class="cic">${c.icon}</div><div class="cn">${c.name}</div>
        ${lock ? `<div class="lock">🔒 Level ${c.level}</div>` : `<div class="meta">⏱ ${fmtTime(c.time)} · ⭐${c.xp}</div><div class="meta">🪙 ${c.cost} → ${c.sell} <small>(+${profit})</small></div>`}
      </button>`;
    }).join('')}</div>`;
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-c]').forEach(b => b.onclick = () => {
      const c = cropById.get(b.dataset.c!)!;
      if (c.level > S.level) { audio.error(); toast(`${c.name} gibt es ab Level ${c.level}`, 'bad'); return; }
      audio.click(); S.seed = c.id; closeSheet(); setMode('seed');
    });
  });
}

// ── Shop ───────────────────────────────────────────────────
let lastShopTab = 'buildings';
function openShop(tab = 'buildings') {
  lastShopTab = tab;
  const tabs: [string, string][] = [['buildings', '🏭 Gebäude'], ['animals', '🐄 Tiere'], ['trees', '🌳 Bäume'], ['deco', '🌸 Deko'], ['paths', '🪨 Wege'], ['pets', '🐕 Haustiere'], ['land', '🗺️ Land']];
  openSheet(el => {
    const owned = (k: string, d: string) => S.ents.filter(e => e.kind === k && e.def === d).length;
    let body = '';
    if (tab === 'buildings') body = `<button class="card special${S.level < SHOP_LEVEL ? ' locked' : ''}" data-farmshop="1"><div class="cic">🏪</div><div class="cn">Hofladen</div>${S.level < SHOP_LEVEL ? `<div class="lock">🔒 Level ${SHOP_LEVEL}</div>` : G.hasShop() ? '<div class="meta"><b>Gebaut ✔ – antippen zum Öffnen</b></div>' : `<div class="meta">Mini-Spiel: eigener Laden mit Kundschaft & Personal</div><div class="price">${fmt(shopBuildCost())} 🪙</div>`}</button>` + BUILDINGS.map(b => {
      const lock = b.level > S.level, n = owned('building', b.id);
      return card(`b:${b.id}`, b.sign, b.name, lock ? b.level : 0, n ? `<div class="meta">Besitzt du schon${n > 1 ? ' ×' + n : ''}</div>` : `<div class="meta">${b.recipes.slice(0, 4).map(r => ITEMS.get(r.id)!.icon).join(' ')}</div>`, fmt(buildingCost(b)) + ' 🪙');
    }).join('');
    if (tab === 'animals') body = ANIMALS.map(a => {
      const lock = a.level > S.level;
      return card(`a:${a.id}`, a.animalIcon, a.name, lock ? a.level : 0, `<div class="meta">Futter ${ITEMS.get(a.feed)!.icon} → ${a.productIcon} · ${fmtTime(a.time)}</div>`, fmt(penCost(a)) + ' 🪙');
    }).join('');
    if (tab === 'trees') body = TREES.map(t => card(`t:${t.id}`, t.icon, t.name, t.level > S.level ? t.level : 0, `<div class="meta">${t.yield}× ${t.icon} alle ${fmtTime(t.cycle)}</div>`, fmt(treeCost(t)) + ' 🪙')).join('');
    if (tab === 'deco') body = DECOS.filter(d => !d.path && !d.event).map(d => card(`d:${d.id}`, decoIcon(d.kind), d.name, d.level > S.level ? d.level : 0, `<div class="meta">🌸 +${d.beauty}${d.w > 1 ? ' · 2×2' : ''}</div>`, d.gems ? d.gems + ' 💎' : fmt(decoCost(d)) + ' 🪙')).join('');
    if (tab === 'paths') body = DECOS.filter(d => d.path).map(d => card(`d:${d.id}`, '🟫', d.name, d.level > S.level ? d.level : 0, `<div class="meta">🌸 +${d.beauty} · wische zum Legen</div>`, fmt(decoCost(d)) + ' 🪙')).join('');
    if (tab === 'pets') body = PETS.map(p => {
      const own = G.hasPet(p.id), lock = p.level > S.level;
      return `<button class="card${lock ? ' locked' : ''}" data-pet="${p.id}"><div class="cic">${p.icon}</div><div class="cn">${p.name}</div>${lock ? `<div class="lock">🔒 Level ${p.level}</div>` : `<div class="meta">${p.perk}</div>${own ? '<div class="meta"><b>Wohnt schon bei dir ❤️</b></div>' : `<div class="price">${fmt(petCost(p))} 🪙</div>`}`}</button>`;
    }).join('');
    if (tab === 'land') {
      const nx = G.nextExpansion();
      body = `<div class="landbox">
        <div class="cic big">🗺️</div>
        <p>Dein Hof: <b>${EXPANSIONS[S.land].size}×${EXPANSIONS[S.land].size}</b> Felder</p>
        ${nx ? `<p>Nächste Erweiterung: <b>${nx.size}×${nx.size}</b><br>${S.level < nx.level ? `🔒 ab Level ${nx.level}` : ''}</p>
        <button class="btn big${S.level < nx.level || S.coins < nx.cost ? ' dis' : ''}" id="buyLand">Erweitern für ${fmt(nx.cost)} 🪙</button>` : '<p>Du besitzt das ganze Tal! 🎉</p>'}
        <p class="small">Auf neuem Land warten Steine, Büsche und Bäume – räum sie weg, um Platz, XP und manchmal 💎 zu bekommen.</p>
      </div>`;
    }
    el.innerHTML = head('🛒 Bauen & Kaufen') + `<div class="tabs">${tabs.map(([k, l]) => `<button class="tab${k === tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>` + (tab === 'land' ? body : `<div class="grid">${body}</div>`);
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-tab]').forEach(b => b.onclick = () => { audio.click(); openShop(b.dataset.tab!); });
    const fs = el.querySelector('[data-farmshop]') as HTMLElement | null;
    if (fs) fs.onclick = () => {
      if (S.level < SHOP_LEVEL) { audio.error(); toast(`Der Hofladen kommt ab Level ${SHOP_LEVEL}`, 'bad'); return; }
      if (G.hasShop()) { closeSheet(); openShopScreen(); return; }
      if (S.coins < shopBuildCost()) { audio.error(); toast('Nicht genug Münzen 🪙', 'bad'); return; }
      audio.click(); startPlace({ kind: 'shop', def: 'farmshop' });
    };
    el.querySelectorAll<HTMLElement>('[data-pet]').forEach(b => b.onclick = () => { const id = b.dataset.pet!; if (G.hasPet(id)) { toast('Streichle dein Haustier auf dem Hof – alle 15 Minuten gibt es eine Überraschung!', 'info'); return; } if (G.buyPet(id)) closeSheet(); });
    const bl = el.querySelector('#buyLand') as HTMLElement | null;
    if (bl) bl.onclick = () => { if (G.expand()) openShop('land'); };
    el.querySelectorAll<HTMLElement>('[data-k]').forEach(b => b.onclick = () => {
      const [k, id] = b.dataset.k!.split(':');
      const kind = ({ b: 'building', a: 'pen', t: 'tree', d: 'deco' } as const)[k as 'b']!;
      const lvl = k === 'b' ? buildingById.get(id)!.level : k === 'a' ? animalById.get(id)!.level : k === 't' ? treeById.get(id)!.level : decoById.get(id)!.level;
      if (lvl > S.level) { audio.error(); toast(`Ab Level ${lvl} verfügbar`, 'bad'); return; }
      const info = G.placeInfo({ kind, def: id });
      if (S.coins < info.cost || S.gems < info.gems) { audio.error(); toast(info.gems ? 'Nicht genug Edelsteine 💎' : 'Nicht genug Münzen 🪙', 'bad'); return; }
      audio.click(); startPlace({ kind, def: id });
    });
  });
}
function card(k: string, ic: string, name: string, lockLvl: number, meta: string, price: string) {
  return `<button class="card${lockLvl ? ' locked' : ''}" data-k="${k}"><div class="cic">${ic}</div><div class="cn">${esc(name)}</div>${lockLvl ? `<div class="lock">🔒 Level ${lockLvl}</div>` : meta + `<div class="price">${price}</div>`}</button>`;
}
function decoIcon(kind: string) {
  return ({ snowman: '⛄', xmastree: '🎄', gifts: '🎁', sleigh: '🛷', xmasstar: '⭐', easterbunny: '🐰', eggtree: '🌳', easterbasket: '🧺', dubbetable: '🥛', winearbor: '🍇', festtent: '🎪', fence: '🪵', flowerbed: '🌷', haybale: '🌾', shrub: '🌳', scarecrow: '🎃', bench: '🪑', hedge: '🌿', lantern: '🏮', oak: '🌳', well: '⛲', birdhouse: '🐦', birch: '🌳', gnome: '🧙', barrel: '🛢️', pine: '🌲', wheelbarrow: '🛒', tulips: '🌷', picnic: '🧺', fountain: '⛲', sakura: '🌸', swing: '🎠', stonewall: '🧱', rosearch: '🌹', pond: '🐸', statue: '🗿', gazebo: '⛩️', windwheel: '🌬️', willow: '🌳', hives: '🐝', wingert: '🍇', lighthouse: '🗼', balloon: '🎈', goldstatue: '🏆', rainbow: '🌈', unicornfountain: '🦄' } as Record<string, string>)[kind] || '✨';
}

// ── Lager ──────────────────────────────────────────────────
let invSel = '';
function openInventory() {
  openSheet(el => {
    const ids = Object.keys(S.inv).filter(k => S.inv[k] > 0);
    const order = { crop: 0, fruit: 1, animal: 2, product: 3 };
    ids.sort((a, b) => order[ITEMS.get(a)!.kind] - order[ITEMS.get(b)!.kind] || ITEMS.get(a)!.level - ITEMS.get(b)!.level);
    const total = ids.reduce((s, id) => s + S.inv[id], 0);
    const sel = invSel && S.inv[invSel] ? invSel : '';
    const it = sel ? ITEMS.get(sel)! : null;
    const uses = sel ? [...recipeById.values()].filter(r => r.inputs.some(([i]) => i === sel) && r.level <= S.level).map(r => r.id) : [];
    const feeds = sel ? ANIMALS.filter(a => a.feed === sel).map(a => a.animalIcon) : [];
    el.innerHTML = head('📦 Lager', `${total} Waren · Verkaufspreise inkl. +${Math.round(G.beautyBonus() * 100)}% Schönheitsbonus`) +
      (it ? `<div class="sellbox">${icon(sel, true)}<div class="sb-t"><b>${esc(it.name)}</b> × ${S.inv[sel]}<br><small>Wert: ${fmt(Math.round(sellPrice(sel) * (1 + G.beautyBonus())))} 🪙/Stück${uses.length ? ' · für ' + uses.slice(0, 5).map(u => icon(u)).join('') : ''}${feeds.length ? ' · Futter für ' + feeds.join('') : ''}</small></div>
        <div class="sb-b"><button class="btn" data-sell="1">1</button><button class="btn" data-sell="10">10</button><button class="btn warn" data-sell="all">Alle</button></div></div>` : '') +
      (ids.length ? `<div class="invgrid">${ids.map(id => `<button class="inv${id === sel ? ' sel' : ''}" data-i="${id}">${icon(id)}<b>${S.inv[id]}</b></button>`).join('')}</div>` : '<p class="empty">Dein Lager ist leer. Ernte etwas! 🌾</p>');
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-i]').forEach(b => b.onclick = () => { audio.click(); invSel = b.dataset.i!; sheetRender!(); });
    el.querySelectorAll<HTMLElement>('[data-sell]').forEach(b => b.onclick = () => { const v = b.dataset.sell!; G.sell(sel, v === 'all' ? S.inv[sel] : +v); });
  });
}

// ── Aufträge & Kutsche ─────────────────────────────────────
let ordersTab = 'board';
function openOrders() {
  openSheet(el => {
    const t = G.now();
    const tabs = `<div class="tabs"><button class="tab${ordersTab === 'board' ? ' on' : ''}" data-ot="board">📋 Auftragstafel</button><button class="tab${ordersTab === 'cart' ? ' on' : ''}" data-ot="cart">🐴 Lieferkutsche${S.level < G.CART_LEVEL ? ' 🔒' : ''}</button></div>`;
    let body = '';
    if (ordersTab === 'board') {
      body = `<div class="orders">${S.orders.map(o => {
        const ok = G.canDeliver(o);
        return `<div class="order${ok ? ' ok' : ''}">
          <div class="o-items">${o.items.map(([id, n]) => { const have = S.inv[id] || 0; return `<div class="oi${have >= n ? ' have' : ''}">${icon(id, true)}<small>${Math.min(have, n)}/${n}</small></div>`; }).join('')}</div>
          <div class="o-rew">🪙 ${fmt(Math.round(o.coins * (1 + G.beautyBonus())))} &nbsp; ⭐ ${fmt(o.xp)}${o.gem ? ' &nbsp; 💎 1' : ''}</div>
          <div class="o-btn"><button class="btn${ok ? ' go' : ' dis'}" data-d="${o.id}">Liefern</button><button class="btn ghost" data-x="${o.id}" title="Ablehnen">🗑️</button></div>
        </div>`;
      }).join('')}${S.refill.map(rt => `<div class="order wait"><div class="o-wait">🚶 Neuer Auftrag in <span data-cd="${rt}">${Math.max(1, Math.ceil((rt - t) / 1000))}</span>s…</div></div>`).join('')}</div>`;
    } else if (S.level < G.CART_LEVEL) {
      body = `<div class="landbox"><div class="cic big">🐴</div><p>Die Lieferkutsche kommt ab <b>Level ${G.CART_LEVEL}</b> auf deinen Hof. Sie nimmt große Ladungen mit und bringt dafür 💎.</p></div>`;
    } else {
      const cart = G.cartState()!;
      if (cart.back && cart.back > t) {
        body = `<div class="landbox"><div class="cic big">🐴💨</div><p>Die Kutsche ist unterwegs und kommt bald mit einer neuen Bestellung zurück.</p><div class="pbar big" data-t0="${cart.back - 180000}" data-t1="${cart.back}"><i></i><span></span></div></div>`;
      } else {
        const all = cart.req.every(r => r.done);
        const b = G.cartBonus();
        body = `<p class="small">Fülle alle 6 Kisten. Jede Kiste bringt Münzen und XP, die volle Kutsche zusätzlich <b>${b.gems} 💎 + ${fmt(b.coins)} 🪙</b>.</p><div class="crates">${cart.req.map((c, i) => {
          const have = S.inv[c.id] || 0, r = G.crateReward(c);
          return `<button class="crate${c.done ? ' done' : have >= c.n ? ' can' : ''}" data-crate="${i}">${icon(c.id, true)}<b>${c.done ? '✔' : `${Math.min(have, c.n)}/${c.n}`}</b><small>${c.done ? 'gepackt' : `🪙${fmt(r.coins)} ⭐${r.xp}`}</small></button>`;
        }).join('')}</div>
        <button class="btn big ${all ? 'go' : 'dis'}" id="sendCart" style="width:100%;margin-top:10px">🐴 Kutsche losschicken</button>`;
      }
    }
    el.innerHTML = head('📋 Aufträge', 'Liefere Waren an die Leute aus dem Dorf') + tabs + body;
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-ot]').forEach(b => b.onclick = () => { audio.click(); ordersTab = b.dataset.ot!; sheetRender!(); });
    el.querySelectorAll<HTMLElement>('[data-d]').forEach(b => b.onclick = () => { const o = S.orders.find(x => x.id === +b.dataset.d!)!; if (!G.canDeliver(o)) { audio.error(); const miss = o.items.filter(([id, n]) => !G.has(id, n)).map(([id]) => ITEMS.get(id)!.name); toast('Es fehlt noch: ' + miss.join(', '), 'bad'); return; } G.deliver(o); });
    el.querySelectorAll<HTMLElement>('[data-x]').forEach(b => b.onclick = () => { const o = S.orders.find(x => x.id === +b.dataset.x!)!; G.discard(o); });
    el.querySelectorAll<HTMLElement>('[data-crate]').forEach(b => b.onclick = () => G.fillCrate(+b.dataset.crate!));
    const sc = el.querySelector('#sendCart') as HTMLElement | null; if (sc) sc.onclick = () => { if (!G.sendCart()) { audio.error(); toast('Erst alle Kisten füllen', 'bad'); } else confetti(); };
  }, (() => { let last = ''; return () => { const c = S.cart; const k = S.refill.length + ':' + (c && c.back && c.back <= G.now() ? 'back' : ''); if (k !== last) { const f = last === ''; last = k; return !f; } return false; }; })());
}

// ── Ziele ──────────────────────────────────────────────────
let goalsTab = 'q';
function openGoals() {
  openSheet(el => {
    let body = '';
    if (goalsTab === 'q') {
      const act = G.activeQuests();
      const doneN = S.questsDone.length;
      body = `<p class="small">Erledigt: ${doneN} von ${G.QUESTS.length} Zielen</p>` + act.map(q => { const p = G.questProgress(q), d = p >= q.n; return `<div class="goal${d ? ' done' : ''}"><span class="gi">${q.icon}</span><div class="gt"><b>${esc(q.text)}</b><div class="qbar"><i style="width:${p / q.n * 100}%"></i></div><small>${p}/${q.n} · 🪙 ${fmt(q.coins)} ⭐ ${fmt(q.xp)}${q.gems ? ' 💎 1' : ''}</small></div>${d ? `<button class="btn go" data-q="${q.id}">Abholen</button>` : ''}</div>`; }).join('')
        + `<p class="small">Weitere Ziele werden freigeschaltet, sobald du diese erledigst und im Level aufsteigst.</p>`;
    } else {
      body = G.ACHIEVEMENTS.map(a => { const s = G.achState(a); const nx = s.next; return `<div class="goal${s.ready ? ' done' : ''}"><span class="gi">${a.icon}</span><div class="gt"><b>${a.name}</b> <span class="stars">${'★'.repeat(s.claimed)}${'☆'.repeat(a.tiers.length - s.claimed)}</span>${nx !== undefined ? `<div class="qbar"><i style="width:${Math.min(1, s.val / nx) * 100}%"></i></div><small>${fmt(s.val)} / ${fmt(nx)} · 💎 ${G.ACH_GEMS[s.claimed]}</small>` : '<small>Gemeistert! 🏆</small>'}</div>${s.ready ? `<button class="btn go" data-a="${a.id}">Abholen</button>` : ''}</div>`; }).join('');
    }
    if (goalsTab === 'c') body = `<p class="small">Sammelstücke findest du beim Ernten, Roden, Angeln, am Glücksrad und durch Minka. Volle Sammlungen kannst du gegen 💎 und XP eintauschen.</p>` + G.COLLECTIONS.map(c => {
      const done = G.collComplete(c.id);
      return `<div class="goal coll${done ? ' done' : ''}"><div class="gt"><b>${c.name}</b> <small>· ${S.collDone[c.id] || 0}× eingelöst · Belohnung ${c.reward} 💎</small><div class="collrow">${c.items.map(([i, n, ic]) => { const k = S.coll[c.id]?.[i] || 0; return `<div class="ci${k ? '' : ' miss'}" title="${n}"><span>${ic}</span>${k > 1 ? `<b>${k}</b>` : ''}<small>${n}</small></div>`; }).join('')}</div></div>${done ? `<button class="btn go" data-coll="${c.id}">Einlösen</button>` : ''}</div>`;
    }).join('');
    el.innerHTML = head('⭐ Ziele & Erfolge') + `<div class="tabs"><button class="tab${goalsTab === 'q' ? ' on' : ''}" data-g="q">🎯 Ziele</button><button class="tab${goalsTab === 'a' ? ' on' : ''}" data-g="a">🏆 Erfolge</button><button class="tab${goalsTab === 'c' ? ' on' : ''}" data-g="c">🧩 Sammlungen</button><button class="tab${goalsTab === 's' ? ' on' : ''}" data-g="s">📊 Statistik</button></div>` + (goalsTab === 's' ? stats() : body);
    el.querySelectorAll<HTMLElement>('[data-coll]').forEach(b => b.onclick = () => G.turnInCollection(b.dataset.coll!));
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-g]').forEach(b => b.onclick = () => { audio.click(); goalsTab = b.dataset.g!; if (goalsTab === 's') { goalsTab = 's'; } sheetRender!(); });
    el.querySelectorAll<HTMLElement>('[data-q]').forEach(b => b.onclick = () => { const q = G.QUESTS.find(x => x.id === b.dataset.q)!; G.claimQuest(q); });
    el.querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.onclick = () => { const a = G.ACHIEVEMENTS.find(x => x.id === b.dataset.a)!; G.claimAch(a); });
  });
}
function stats() {
  const st = S.stats;
  const hrs = S.play / 3600000;
  const rows: [string, string][] = [
    ['⏱️ Spielzeit', hrs < 1 ? Math.round(hrs * 60) + ' min' : hrs.toFixed(1).replace('.', ',') + ' h'],
    ['🌾 Geerntet', fmt(st.harvest || 0)], ['🌱 Gepflanzt', fmt(st.plant || 0)], ['🏭 Hergestellt', fmt(st.produce || 0)],
    ['🐾 Tierprodukte', fmt(st.animal || 0)], ['🍎 Obst', fmt(st.fruit || 0)], ['📋 Aufträge', fmt(st.orders || 0)],
    ['🪓 Gerodet', fmt(st.clear || 0)], ['🪙 Verdient', fmt(st.coins || 0)], ['📚 Verschiedene Produkte', String(st.variety || 0)],
  ];
  return `<div class="stats">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
}

// ── Werkzeuge ──────────────────────────────────────────────
function openTools() {
  openSheet(el => {
    el.innerHTML = head('🧰 Werkzeuge') + `<div class="tools">
      <button class="tool" data-t="move"><span>✋</span><b>Bewegen</b><small>Gebäude, Bäume & Deko umstellen</small></button>
      <button class="tool" data-t="remove"><span>🗑️</span><b>Entfernen</b><small>Felder, Wege & Deko abbauen (30% zurück)</small></button>
      <button class="tool" data-t="harvestall"><span>🧺</span><b>Alles ernten</b><small>Erntet alle reifen Felder & Bäume</small></button>
      <button class="tool" data-t="replant"><span>🔁</span><b>Alles nachsäen</b><small>Leere Felder mit ${cropById.get(S.seed)!.icon} ${cropById.get(S.seed)!.name} bepflanzen</small></button>
      <button class="tool" data-t="collect"><span>📥</span><b>Alles einsammeln</b><small>Fertige Waren & Tierprodukte abholen, Tiere füttern</small></button>
      <button class="tool" data-t="fish"><span>🎣</span><b>Angeln</b><small>${S.level < G.FISH_LEVEL ? `ab Level ${G.FISH_LEVEL}` : 'Am See dein Glück versuchen'}</small></button>
      <button class="tool" data-t="photo"><span>📸</span><b>Foto</b><small>Bild von deinem Hof machen & teilen</small></button>
      <button class="tool" data-t="social"><span>👫</span><b>Freunde & Cloud</b><small>Höfe besuchen, Geschenke schicken, auf anderem Gerät spielen</small></button>
    </div>`;
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-t]').forEach(b => b.onclick = () => { audio.click(); runTool(b.dataset.t!); });
  });
}
export function runTool(t: string) {
  if (t.startsWith('seed:')) {
    const c = cropById.get(t.slice(5));
    if (!c) return;
    if (c.level > S.level) { audio.error(); toast(`${c.name} gibt es ab Level ${c.level}`, 'bad'); return; }
    closeSheet(); S.seed = c.id;
    if (ui.mode === 'seed') updateModeChip(); else setMode('seed');
    updateFavbar(); return;
  }
  if (t === 'move' || t === 'remove') { closeSheet(); setMode(ui.mode === t ? 'hand' : t); return; }
  if (t === 'fish') { closeSheet(); openFishing(); return; }
  if (t === 'photo') { closeSheet(); takePhoto(); return; }
  if (t === 'social') { openSocial(); return; }
  if (t === 'wheel') { closeSheet(); openWheel(); return; }
  if (t === 'inv') { openInventory(); return; }
  if (t === 'hofladen') { if (!G.hasShop()) { toast(S.level < SHOP_LEVEL ? `Der Hofladen kommt ab Level ${SHOP_LEVEL}` : 'Bau zuerst den Hofladen (🛒 Bauen → Gebäude)', 'info'); return; } closeSheet(); openShopScreen(); return; }
  if (t === 'orders') { openOrders(); return; }
  if (t === 'shop') { openShop(lastShopTab); return; }
  if (t === 'harvestall') { let n = 0; for (const e of [...S.ents]) { if (e.kind === 'plot' && G.isRipe(e)) n += +G.harvest(e); else if (e.kind === 'tree') n += +G.harvestTree(e); } toast(n ? `${n}× geerntet!` : 'Gerade ist nichts reif', n ? 'good' : 'info'); closeSheet(); }
  if (t === 'replant') { let n = 0; for (const e of [...S.ents]) if (e.kind === 'plot' && !e.crop && G.plant(e.x, e.y, S.seed, true)) n++; toast(n ? `${n} Felder mit ${cropById.get(S.seed)!.icon} bepflanzt` : 'Keine leeren Felder (oder zu wenig Münzen)', n ? 'good' : 'info'); closeSheet(); }
  if (t === 'collect') { let n = 0; for (const e of [...S.ents]) { if (e.kind === 'building') n += G.collectBuilding(e); if (e.kind === 'pen') { if (G.collectPen(e)) n++; if (!e.fed) { const a = animalById.get(e.def)!; if (G.has(a.feed)) G.feedPen(e); } } } toast(n ? `${n}× eingesammelt` : 'Noch nichts fertig', n ? 'good' : 'info'); closeSheet(); }
}

// ── Favoriten-Leiste ──────────────────────────────────────
const FAV_TOOLS: [string, string, string][] = [
  ['harvestall', '🧺', 'Alles ernten'], ['replant', '🔁', 'Alles nachsäen'], ['collect', '📥', 'Alles einsammeln'],
  ['move', '✋', 'Bewegen'], ['remove', '🗑️', 'Entfernen'], ['fish', '🎣', 'Angeln'], ['wheel', '🎡', 'Glücksrad'],
  ['hofladen', '🏪', 'Hofladen'], ['inv', '📦', 'Lager'], ['orders', '📋', 'Aufträge'], ['shop', '🛒', 'Bauen'], ['photo', '📸', 'Foto'], ['social', '👫', 'Freunde'],
];
const MAX_FAVS = 7;
function favInfo(id: string): { icon: string; name: string; badge?: string } | null {
  if (id.startsWith('seed:')) { const c = cropById.get(id.slice(5)); return c ? { icon: c.icon, name: `${c.name} säen`, badge: '🌱' } : null; }
  const t = FAV_TOOLS.find(x => x[0] === id);
  return t ? { icon: t[1], name: t[2] } : null;
}
export function updateFavbar() {
  const bar = document.getElementById('favbar');
  if (!bar) return;
  const open = S.favOpen;
  bar.classList.toggle('closed', !open);
  const items = S.favs.map(id => ({ id, info: favInfo(id) })).filter(x => x.info);
  const active = (id: string) => (id.startsWith('seed:') ? ui.mode === 'seed' && S.seed === id.slice(5) : ui.mode === id);
  bar.innerHTML = `<button class="fav-toggle" id="favToggle" aria-label="Favoriten">${open ? '⭐ ›' : '‹ ⭐'}</button>` + (open ? `<div class="fav-list">${items.map(({ id, info }) => `<button class="fav${active(id) ? ' on' : ''}" data-fav="${id}" title="${esc(info!.name)}"><span>${info!.icon}</span>${info!.badge ? `<em>${info!.badge}</em>` : ''}</button>`).join('')}<button class="fav edit" id="favEdit" title="Favoriten bearbeiten">✏️</button></div>` : '');
  (bar.querySelector('#favToggle') as HTMLElement).onclick = () => { audio.click(); S.favOpen = !S.favOpen; G.save(); updateFavbar(); };
  const ed = bar.querySelector('#favEdit') as HTMLElement | null; if (ed) ed.onclick = () => { audio.click(); openFavEditor(); };
  bar.querySelectorAll<HTMLElement>('[data-fav]').forEach(b => {
    b.onclick = () => { audio.click(); runTool(b.dataset.fav!); updateFavbar(); };
  });
}
function openFavEditor() {
  openSheet(el => {
    const sel = new Set(S.favs);
    const tile = (id: string, icon: string, name: string, lock = 0) => `<button class="card favpick${sel.has(id) ? ' sel' : ''}${lock ? ' locked' : ''}" data-fp="${id}"><div class="cic">${icon}</div><div class="cn">${esc(name)}</div>${lock ? `<div class="lock">🔒 Level ${lock}</div>` : sel.has(id) ? `<div class="meta"><b>Platz ${S.favs.indexOf(id) + 1}</b></div>` : ''}</button>`;
    el.innerHTML = head('⭐ Favoriten', `Wähle bis zu ${MAX_FAVS} Schnellzugriffe für die Leiste am rechten Rand (${S.favs.length}/${MAX_FAVS}). Reihenfolge = Reihenfolge des Antippens.`) +
      `<h3 class="evh">Werkzeuge</h3><div class="grid">${FAV_TOOLS.map(([id, ic, n]) => tile(id, ic, n)).join('')}</div>
      <h3 class="evh">Schnell säen</h3><div class="grid">${CROPS.map(c => tile('seed:' + c.id, c.icon, c.name, c.level > S.level ? c.level : 0)).join('')}</div>
      <div class="rowbtns"><button class="btn" id="favReset">Standard wiederherstellen</button></div>`;
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-fp]').forEach(b => b.onclick = () => {
      const id = b.dataset.fp!;
      if (b.classList.contains('locked')) { audio.error(); return; }
      if (sel.has(id)) S.favs = S.favs.filter(x => x !== id);
      else { if (S.favs.length >= MAX_FAVS) { audio.error(); toast(`Höchstens ${MAX_FAVS} Favoriten – entferne erst einen`, 'bad'); return; } S.favs = [...S.favs, id]; }
      if (!S.favOpen) S.favOpen = true;
      audio.click(); G.save(); updateFavbar(); sheetRender!();
    });
    (el.querySelector('#favReset') as HTMLElement).onclick = () => { S.favs = ['harvestall', 'replant', 'collect', 'move']; G.save(); updateFavbar(); sheetRender!(); };
  });
}

// ── Gebäude ────────────────────────────────────────────────
export function openBuilding(e: Entity) {
  const b = buildingById.get(e.def)!;
  openSheet(el => {
    const t = G.now();
    const lvl = e.lvl || 1;
    const q = e.queue || [];
    const slots = G.slotsOf(e);
    const fin = G.finishCost(e);
    const up = lvl < MAX_BUILDING_LEVEL ? buildingUpgradeCost(b, lvl) : 0;
    const qhtml = Array.from({ length: slots }, (_, i) => {
      const j = q[i];
      if (!j) return `<div class="slot empty">+</div>`;
      const it = ITEMS.get(j.r)!;
      const done = j.t1 <= t;
      return `<div class="slot${done ? ' done' : ''}">${icon(j.r)}${done ? '<small>✔</small>' : j.t0 <= t ? `<div class="pbar" data-t0="${j.t0}" data-t1="${j.t1}"><i></i><span></span></div>` : '<small>wartet</small>'}</div>`;
      void it;
    }).join('');
    const recipes = b.recipes.map(r => {
      const it = ITEMS.get(r.id)!;
      const lock = r.level > S.level;
      const can = !lock && r.inputs.every(([id, n]) => G.has(id, n));
      return `<button class="recipe${lock ? ' locked' : ''}${can ? ' can' : ''}" data-r="${r.id}">
        <div class="r-out">${icon(r.id, true)}</div>
        <div class="r-t"><b>${esc(it.name)}</b>${lock ? `<small>🔒 Level ${r.level}</small>` : `<div class="r-in">${r.inputs.map(([id, n]) => `<span class="${G.has(id, n) ? 'ok' : 'no'}">${icon(id)}${S.inv[id] || 0}/${n}</span>`).join('')}</div><small>⏱ ${fmtTime(r.time * G.speedOf(e))} · ⭐${it.xp} · 🪙${fmt(sellPrice(r.id))}</small>`}</div>
      </button>`;
    }).join('');
    const bizBtn = hasBiz(e) && !G.visiting ? `<button class="btn mg big bizbtn" id="bizOpen">🏭 Betrieb öffnen${bizBackground(e) ? ' · läuft ⚙️' : ''}<small>Selbst anpacken – ohne Wartezeit</small></button>` : '';
    el.innerHTML = head(`${b.sign} ${b.name}`, `Stufe ${lvl}${lvl > 1 ? ' ' + '⭐'.repeat(lvl - 1) : ''} · ${slots} Plätze · ${Math.round((1 - G.speedOf(e)) * 100)}% schneller`) +
      bizBtn + `<div class="queue">${qhtml}</div>
      <div class="rowbtns">
        ${G.doneJobs(e).length ? `<button class="btn go" id="collect">📥 Einsammeln (${G.doneJobs(e).length})</button>` : ''}
        ${fin ? `<button class="btn gem" id="finish">⚡ Sofort fertig · ${fin} 💎</button>` : ''}
        ${up ? `<button class="btn${S.coins < up ? ' dis' : ''}" id="upg">⬆️ Ausbauen · ${fmt(up)} 🪙</button>` : '<span class="small">Maximale Stufe erreicht</span>'}
      </div>
      <div class="recipes">${recipes}</div>`;
    wire(el);
    const c = el.querySelector('#collect') as HTMLElement | null; if (c) c.onclick = () => G.collectBuilding(e);
    const f = el.querySelector('#finish') as HTMLElement | null; if (f) f.onclick = () => G.instantFinish(e);
    const bz = el.querySelector('#bizOpen') as HTMLElement | null; if (bz) bz.onclick = () => openBiz(e);
    const u = el.querySelector('#upg') as HTMLElement | null; if (u) u.onclick = () => G.upgradeBuilding(e);
    el.querySelectorAll<HTMLElement>('[data-r]').forEach(btn => btn.onclick = () => {
      const r = recipeById.get(btn.dataset.r!)!;
      if (r.level > S.level) { audio.error(); toast(`Ab Level ${r.level}`, 'bad'); return; }
      G.enqueue(e, r.id);
    });
  }, (() => { let last = ''; return () => { const t = G.now(); const q = e.queue || []; const k = q.filter(j => j.t1 <= t).length + ':' + q.filter(j => j.t0 <= t).length + ':' + q.length; if (k !== last) { const first = last === ''; last = k; return !first; } return false; }; })());
}

// ── Tiere ──────────────────────────────────────────────────
export function openPen(e: Entity) {
  const a = animalById.get(e.def)!;
  openSheet(el => {
    const n = e.animals || 0;
    const feed = ITEMS.get(a.feed)!, prod = ITEMS.get(a.product)!;
    const fin = G.finishCost(e);
    const ac = n < MAX_ANIMALS ? animalCost(a, n) : 0;
    let status = '';
    if (!e.fed) status = `<p>Deine Tiere haben Hunger! Sie fressen je 1× ${feed.icon} ${feed.name}.</p><button class="btn go big" id="feed">🍽️ Füttern (${Math.min(n, S.inv[a.feed] || 0)}/${n} ${feed.icon})</button>`;
    else if (G.penReady(e)) status = `<button class="btn go big" id="col">📥 ${e.fed.n}× ${prod.icon} ${prod.name} einsammeln</button>`;
    else status = `<p>${e.fed.n} ${a.animal}${e.fed.n > 1 ? 's' : ''} produzieren ${prod.icon}…</p><div class="pbar big" data-t0="${e.fed.t0}" data-t1="${e.fed.t1}"><i></i><span></span></div>${fin ? `<div class="rowbtns" style="justify-content:center"><button class="btn gem" id="finish">⚡ ${fin} 💎</button></div>` : ''}`;
    el.innerHTML = head(`${a.animalIcon} ${a.name}`, `${n} ${a.animal}${n !== 1 ? 's' : ''} · Futter: ${feed.icon} · Produkt: ${prod.icon} ${prod.name} · ${fmtTime(a.time)}`) +
      (hasBiz(e) && n > 0 && !G.visiting ? `<button class="btn mg big bizbtn" id="bizOpen">🏭 Betrieb öffnen${bizBackground(e) ? ' · läuft ⚙️' : ''}<small>Selbst einsammeln, verarbeiten, ausliefern</small></button>` : '') + `<div class="penbox"><div class="animals">${a.animalIcon.repeat(n)}${'<span class="ghostani">' + a.animalIcon + '</span>'.repeat(0)}</div>${status}
      ${ac ? `<button class="btn${S.coins < ac ? ' dis' : ''}" id="buy">➕ Weiteres ${a.animal} · ${fmt(ac)} 🪙</button>` : '<p class="small">Gehege ist voll belegt.</p>'}</div>`;
    wire(el);
    const fd = el.querySelector('#feed') as HTMLElement | null; if (fd) fd.onclick = () => G.feedPen(e);
    const cl = el.querySelector('#col') as HTMLElement | null; if (cl) cl.onclick = () => { G.collectPen(e); if (G.has(a.feed)) G.feedPen(e); };
    const fi = el.querySelector('#finish') as HTMLElement | null; if (fi) fi.onclick = () => G.instantFinish(e);
    const bzp = el.querySelector('#bizOpen') as HTMLElement | null; if (bzp) bzp.onclick = () => openBiz(e);
    const by = el.querySelector('#buy') as HTMLElement | null; if (by) by.onclick = () => G.buyAnimal(e);
  }, (() => { let last = ''; return () => { const k = String(!!e.fed) + G.penReady(e); if (k !== last) { const first = last === ''; last = k; return !first; } return false; }; })());
}

// ── Info / Hindernis ──────────────────────────────────────
export function openObstacle(e: Entity) {
  const o = G.OBSTACLES[e.def];
  const cost = G.clearCost(e);
  const owned = G.isOwned(e.x, e.y);
  openSheet(el => {
    el.innerHTML = head(`${o.icon} ${o.name}`) + `<div class="landbox"><p>${owned ? 'Räum das weg, um Platz zu schaffen. Gibt XP und manchmal 💎.' : 'Dieses Land gehört dir noch nicht. Erweitere zuerst deinen Hof.'}</p>
      ${owned ? `<button class="btn go big${S.coins < cost ? ' dis' : ''}" id="clr">🪓 Wegräumen · ${fmt(cost)} 🪙</button>` : `<button class="btn big" id="land">🗺️ Land ansehen</button>`}</div>`;
    wire(el);
    const c = el.querySelector('#clr') as HTMLElement | null; if (c) c.onclick = () => { if (G.clearObstacle(e)) closeSheet(); };
    const l = el.querySelector('#land') as HTMLElement | null; if (l) l.onclick = () => openShop('land');
  });
}
export function openLand() { openShop('land'); }
export function openInfo(title: string, text: string) {
  openSheet(el => { el.innerHTML = head(title) + `<div class="landbox"><p>${text}</p></div>`; wire(el); });
}

// ── Einstellungen ─────────────────────────────────────────
function openSettings() {
  openSheet(el => {
    el.innerHTML = head('⚙️ Einstellungen') + `<div class="settings">
      <h3>🏡 Hofname</h3>
      <div class="rowbtns"><input id="farmName" maxlength="28" value="${esc(S.farmName)}" class="txt"><button class="btn" id="saveName">Speichern</button></div>
      <div id="installBox"></div>
      <label class="sw"><input type="checkbox" id="sSound" ${S.settings.sound ? 'checked' : ''}><span>🔊 Soundeffekte</span></label>
      <label class="sw"><input type="checkbox" id="sMusic" ${S.settings.music ? 'checked' : ''}><span>🎵 Hintergrundmusik</span></label>
      <label class="sw"><input type="checkbox" id="sDay" ${S.settings.daynight ? 'checked' : ''}><span>🌙 Tag-Nacht-Zyklus</span></label>
      <label class="sw"><input type="checkbox" id="sTimers" ${S.settings.timers ? 'checked' : ''}><span>⏱️ Countdowns auf dem Hof anzeigen</span></label>
      <button class="btn" id="favSettings" style="margin-top:4px">⭐ Favoriten-Leiste bearbeiten</button>
      <h3>☁️ Cloud & Freunde</h3>
      <button class="btn" id="openSocial">👫 Freunde & Cloud öffnen</button>
      <h3>💾 Spielstand (Code)</h3>
      <p class="small">Dein Hof wird automatisch in diesem Browser gespeichert. Mit dem Code kannst du ihn auf ein anderes Gerät mitnehmen.</p>
      <div class="rowbtns"><button class="btn" id="exp">📤 Code kopieren</button><button class="btn" id="imp">📥 Code laden</button></div>
      <textarea id="code" placeholder="Spielstand-Code hier einfügen…" rows="3"></textarea>
      <h3>❓ So geht's</h3>
      <ul class="help">
        <li><b>Säen:</b> 🌱 wählen, dann über Felder tippen oder wischen. Reife Pflanzen mit 👆 antippen oder darüber wischen.</li>
        <li><b>Produzieren:</b> Gebäude antippen, Rezept wählen. Fertige Waren durch Antippen einsammeln.</li>
        <li><b>Tiere:</b> Gehege antippen zum Füttern und Einsammeln.</li>
        <li><b>Aufträge</b> bringen am meisten Münzen & XP.</li>
        <li><b>Kamera:</b> Mit einem Finger ziehen, mit zwei Fingern zoomen.</li>
      </ul>
      <h3>⚠️ Neustart</h3>
      <button class="btn warn" id="reset">Hof zurücksetzen</button>
      <p class="small center">Hofglück v1.0 · mit ❤️ gemacht</p>
    </div>`;
    wire(el);
    (el.querySelector('#saveName') as HTMLElement).onclick = () => { const v = (el.querySelector('#farmName') as HTMLInputElement).value.trim(); if (v) { S.farmName = v; G.save(); G.changed(); toast(`Dein Hof heißt jetzt „${v}“ 🏡`, 'good'); } };
    renderInstall(el.querySelector('#installBox') as HTMLElement);
    (el.querySelector('#openSocial') as HTMLElement).onclick = () => openSocial();
    (el.querySelector('#sSound') as HTMLInputElement).onchange = ev => { S.settings.sound = (ev.target as HTMLInputElement).checked; G.save(); };
    (el.querySelector('#sMusic') as HTMLInputElement).onchange = ev => { S.settings.music = (ev.target as HTMLInputElement).checked; audio.music(S.settings.music); G.save(); };
    (el.querySelector('#sTimers') as HTMLInputElement).onchange = ev => { S.settings.timers = (ev.target as HTMLInputElement).checked; G.save(); };
    (el.querySelector('#favSettings') as HTMLElement).onclick = () => openFavEditor();
    (el.querySelector('#sDay') as HTMLInputElement).onchange = ev => { S.settings.daynight = (ev.target as HTMLInputElement).checked; G.save(); };
    (el.querySelector('#exp') as HTMLElement).onclick = async () => {
      const code = await G.exportSave(); const ta = el.querySelector('#code') as HTMLTextAreaElement; ta.value = code; ta.select();
      try { await navigator.clipboard.writeText(code); toast('Code kopiert! 📋', 'good'); } catch { toast('Code markiert – bitte kopieren', 'info'); }
    };
    (el.querySelector('#imp') as HTMLElement).onclick = async () => {
      const code = (el.querySelector('#code') as HTMLTextAreaElement).value;
      if (await G.importSave(code)) { toast('Spielstand geladen! 🎉', 'good'); closeSheet(); } else toast('Ungültiger Code', 'bad');
    };
    (el.querySelector('#reset') as HTMLElement).onclick = () => confirmBox('Wirklich neu anfangen? Dein ganzer Hof geht verloren.', () => { G.resetGame(); closeSheet(); location.reload(); });
  });
}
export function confirmBox(text: string, yes: () => void) {
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox"><p>${esc(text)}</p><div class="rowbtns"><button class="btn" id="mNo">Abbrechen</button><button class="btn warn" id="mYes">Ja</button></div></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mNo') as HTMLElement).onclick = () => m.classList.add('hidden');
  (m.querySelector('#mYes') as HTMLElement).onclick = () => { m.classList.add('hidden'); yes(); };
}

// ── Level-Up & Willkommen ─────────────────────────────────
const levelQueue: number[] = [];
export function showLevelUp(level: number) {
  levelQueue.push(level);
  if (levelQueue.length === 1) nextLevelUp();
}
function nextLevelUp() {
  const level = levelQueue[0];
  if (level === undefined) return;
  const m = document.getElementById('modal')!;
  const un = G.unlocksAt(level);
  m.innerHTML = `<div class="mbox lvlup"><div class="burst"></div><div class="big">⭐</div><h2>Level ${level}!</h2><p>+3 💎</p>
    ${un.length ? `<p>Neu freigeschaltet:</p><div class="unlocks">${un.map(u => `<div><span>${u.icon}</span><small>${esc(u.name)}</small></div>`).join('')}</div>` : '<p>Weiter so – dein Hof wächst!</p>'}
    <button class="btn go big" id="mOk">Juhu!</button></div>`;
  m.classList.remove('hidden');
  confetti();
  (m.querySelector('#mOk') as HTMLElement).onclick = () => { m.classList.add('hidden'); levelQueue.shift(); setTimeout(nextLevelUp, 200); };
}
export function showWelcome(onGo: () => void) {
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox welcome"><div class="big">🌻</div><h2>Willkommen auf deinem Hof!</h2>
    <p>Hier wächst alles schnell – ohne langes Warten.</p>
    <ul class="help">
      <li>👆 <b>Tippe oder wische</b> über reifen Weizen zum Ernten</li>
      <li>🌱 Mit <b>Säen</b> bepflanzt du Felder neu</li>
      <li>📋 <b>Aufträge</b> erfüllen, 🛒 <b>Gebäude</b> bauen, 🐔 <b>Tiere</b> halten</li>
      <li>⭐ Die <b>Ziele</b> links oben zeigen dir den Weg</li>
    </ul>
    <button class="btn go big" id="mOk">Los geht's!</button></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mOk') as HTMLElement).onclick = () => { m.classList.add('hidden'); audio.unlock(); onGo(); };
}
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  for (let i = 0; i < 60; i++) { const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.background = `hsl(${Math.random() * 360},90%,60%)`; s.style.animationDelay = Math.random() * 0.6 + 's'; s.style.animationDuration = 1.8 + Math.random() * 1.4 + 's'; s.style.transform = `rotate(${Math.random() * 360}deg)`; box.appendChild(s); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3800);
}


// ── Tagesbonus ────────────────────────────────────────────
export function showDaily() {
  if (!G.dailyPending()) return;
  const m = document.getElementById('modal')!;
  const next = G.dailyStreakNext();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = i + 1, r = G.dailyReward(d);
    const cls = d < next ? 'got' : d === next ? 'now' : '';
    return `<div class="dday ${cls}"><small>Tag ${d}</small><span>${r.gems ? '💎' : r.items.length ? ITEMS.get(r.items[0][0])!.icon : '🪙'}</span><b>${r.gems ? r.gems + ' 💎' : r.items.length ? r.items[0][1] + '×' : fmt(r.coins)}</b>${r.gems || r.items.length ? `<i>+${fmt(r.coins)} 🪙</i>` : ''}</div>`;
  }).join('');
  m.innerHTML = `<div class="mbox daily"><div class="big">🎁</div><h2>Tagesbonus</h2><p>Komm jeden Tag vorbei – die Belohnung wächst!</p><div class="ddays">${days}</div><button class="btn go big" id="mOk">Abholen</button></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#mOk') as HTMLElement).onclick = () => { G.claimDaily(); m.classList.add('hidden'); confetti(); toast(`Tag ${next} abgeholt! 🎁`, 'good'); };
}

// ── Glücksrad ─────────────────────────────────────────────
let wheelRot = 0, spinning = false;
function openWheel() {
  const m = document.getElementById('modal')!;
  const n = G.WHEEL.length, seg = 360 / n;
  const colors = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#9b5de5', '#83c5be', '#ffb703'];
  const grad = G.WHEEL.map((_, i) => `${colors[i % colors.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  const labels = G.WHEEL.map((w, i) => `<div class="wl" style="transform:rotate(${i * seg + seg / 2}deg)"><span>${w.icon}</span><small>${w.label}</small></div>`).join('');
  const render = () => {
    const free = G.wheelFree();
    m.innerHTML = `<div class="mbox wheelbox"><button class="close mclose" id="wX">✕</button><h2>🎡 Glücksrad</h2><p>${free ? 'Einmal am Tag gratis drehen!' : 'Morgen gibt es wieder einen Gratis-Dreh.'}</p>
      <div class="wheelwrap"><div class="pointer">▼</div><div class="wheel" id="wheel" style="background:conic-gradient(${grad});transform:rotate(${wheelRot}deg)">${labels}<div class="hub">🌻</div></div></div>
      <button class="btn ${free ? 'go' : 'gem'} big" id="wSpin">${free ? 'Gratis drehen!' : 'Drehen · 3 💎'}</button></div>`;
    m.classList.remove('hidden');
    (m.querySelector('#wX') as HTMLElement).onclick = () => { if (!spinning) m.classList.add('hidden'); };
    (m.querySelector('#wSpin') as HTMLElement).onclick = () => {
      if (spinning) return;
      const idx = G.spinWheel(); if (idx < 0) return;
      spinning = true; audio.click();
      const target = 360 - (idx * seg + seg / 2) + (Math.random() - 0.5) * seg * 0.6;
      wheelRot = wheelRot - (wheelRot % 360) + 360 * 5 + target;
      const wh = m.querySelector('#wheel') as HTMLElement;
      wh.style.transition = 'transform 4s cubic-bezier(.15,.85,.2,1)';
      wh.style.transform = `rotate(${wheelRot}deg)`;
      let ticks = 0; const tk = setInterval(() => { if (++ticks > 22) clearInterval(tk); else audio.click(); }, 150);
      setTimeout(() => { spinning = false; G.applyWheel(idx); confetti(); render(); }, 4200);
    };
  };
  render();
}


// ── Event ─────────────────────────────────────────────────
export function openEvent() {
  const ev = activeEvent();
  if (!ev) return;
  openSheet(el => {
    const b = buildingById.get(ev.building)!;
    const st = G.eventState(ev.id);
    const own = S.ents.some(e => e.kind === 'building' && e.def === b.id);
    const to = `${ev.to[1]}.${ev.to[0]}.`;
    const decos = DECOS.filter(d => d.event === ev.id);
    const ms = ev.milestones.map((m, i) => { const r = G.eventReward(i); const got = i < st.claimed, ready = i === st.claimed && st.n >= m; return `<div class="ms${got ? ' got' : ready ? ' ready' : ''}"><b>${m}</b><small>${r.gems} 💎<br>${fmt(r.coins)} 🪙</small>${ready ? '<button class="btn go" data-ms="1">Holen</button>' : got ? '<span>✔</span>' : ''}</div>`; }).join('');
    el.innerHTML = head(`${ev.icon} ${ev.name}`, `Nur bis ${to} · ${ev.text}`) +
      `<h3 class="evh">1. Stand bauen</h3>
      <div class="grid"><button class="card" data-evb="1"><div class="cic">${b.sign}</div><div class="cn">${b.name}</div><div class="meta">${b.recipes.map(r => ITEMS.get(r.id)!.icon).join(' ')}</div>${own ? '<div class="meta"><b>Gebaut ✔ – antippen zum Öffnen</b></div>' : `<div class="price">${fmt(G.placeInfo({ kind: 'building', def: b.id }).cost)} 🪙</div>`}</button></div>
      <h3 class="evh">2. Leckereien herstellen: ${st.n} gemacht</h3>
      <div class="msrow">${ms}</div>
      <h3 class="evh">3. Festliche Deko (nur jetzt!)</h3>
      <div class="grid">${decos.map(d => card(`d:${d.id}`, decoIcon(d.kind), d.name, d.level > S.level ? d.level : 0, `<div class="meta">🌸 +${d.beauty}</div>`, d.gems ? d.gems + ' 💎' : fmt(decoCost(d)) + ' 🪙')).join('')}</div>`;
    wire(el);
    (el.querySelector('[data-evb]') as HTMLElement).onclick = () => {
      const e = S.ents.find(x => x.kind === 'building' && x.def === b.id);
      if (e) { openBuilding(e); return; }
      if (S.level < b.level) { toast(`Ab Level ${b.level}`, 'bad'); return; }
      if (S.coins < G.placeInfo({ kind: 'building', def: b.id }).cost) { audio.error(); toast('Nicht genug Münzen 🪙', 'bad'); return; }
      startPlace({ kind: 'building', def: b.id });
    };
    const msb = el.querySelector('[data-ms]') as HTMLElement | null; if (msb) msb.onclick = () => G.claimEventMilestone(ev.id);
    el.querySelectorAll<HTMLElement>('[data-k]').forEach(btn => btn.onclick = () => {
      const id = btn.dataset.k!.split(':')[1]; const d = decoById.get(id)!;
      if (d.level > S.level) { audio.error(); toast(`Ab Level ${d.level}`, 'bad'); return; }
      const info = G.placeInfo({ kind: 'deco', def: id });
      if (S.coins < info.cost || S.gems < info.gems) { audio.error(); toast(info.gems ? 'Nicht genug Edelsteine 💎' : 'Nicht genug Münzen 🪙', 'bad'); return; }
      startPlace({ kind: 'deco', def: id });
    });
  });
}


// ── Angeln ────────────────────────────────────────────────
export function openFishing() {
  if (S.level < G.FISH_LEVEL) { toast(`Angeln gibt es ab Level ${G.FISH_LEVEL} 🎣`, 'info'); return; }
  const m = document.getElementById('modal')!;
  let state: 'idle' | 'wait' | 'bite' | 'reel' = 'idle';
  let timer = 0, raf = 0, needle = 0, dir = 1, speed = 0.9, zone = { a: 0.35, w: 0.28 };
  const bait = ITEMS.get(G.BAIT)!;
  m.innerHTML = `<div class="mbox fishbox"><button class="close mclose" id="fX">✕</button><h2>🎣 Angeln am See</h2>
    <p class="small">Köder: ${bait.icon} ${bait.name} · du hast <b id="baitN">${S.inv[G.BAIT] || 0}</b></p>
    <div class="pond" id="pond"><div class="ripple"></div><div class="ripple r2"></div><div class="line" id="fline"></div><div class="bobber hidden" id="bob"><span>🔴</span></div><div class="bang hidden" id="bang">❗</div><div class="catch hidden" id="catch"></div></div>
    <div class="reel hidden" id="reel"><div class="zone" id="zone"></div><div class="needle" id="needle"></div></div>
    <p id="fmsg">Wirf die Angel aus und warte, bis etwas anbeißt!</p>
    <button class="btn go big" id="fBtn" style="width:100%">Auswerfen (1 ${bait.icon})</button></div>`;
  m.classList.remove('hidden');
  const $ = (id: string) => m.querySelector('#' + id) as HTMLElement;
  const msg = (t: string) => { $('fmsg').textContent = t; };
  const btn = $('fBtn');
  const reset = (text: string) => { state = 'idle'; cancelAnimationFrame(raf); clearTimeout(timer); $('bob').classList.add('hidden'); $('bob').classList.remove('dip'); $('bang').classList.add('hidden'); $('reel').classList.add('hidden'); $('fline').classList.remove('on'); btn.textContent = `Nochmal auswerfen (1 ${bait.icon})`; msg(text); $('baitN').textContent = String(S.inv[G.BAIT] || 0); };
  const close = () => { cancelAnimationFrame(raf); clearTimeout(timer); m.classList.add('hidden'); };
  $('fX').onclick = close;
  btn.onclick = () => {
    if (state === 'idle') {
      if (!G.useBait()) return;
      $('catch').classList.add('hidden');
      state = 'wait'; audio.plant();
      $('bob').classList.remove('hidden'); $('fline').classList.add('on');
      btn.textContent = 'Warten …'; msg('Psst … ganz ruhig …');
      $('baitN').textContent = String(S.inv[G.BAIT] || 0);
      timer = window.setTimeout(() => {
        state = 'bite'; audio.click(); $('bob').classList.add('dip'); $('bang').classList.remove('hidden');
        btn.textContent = 'Anschlagen!'; msg('Da beißt etwas an – schnell!');
        timer = window.setTimeout(() => { if (state === 'bite') { audio.error(); reset('Zu langsam – der Fisch ist entwischt! 🐟💨'); } }, 1300);
      }, 1500 + Math.random() * 3500);
      return;
    }
    if (state === 'wait') { clearTimeout(timer); audio.error(); reset('Zu früh angezogen – der Fisch hat sich erschreckt.'); return; }
    if (state === 'bite') {
      clearTimeout(timer); state = 'reel';
      $('bang').classList.add('hidden'); $('reel').classList.remove('hidden');
      zone = { w: 0.2 + Math.random() * 0.12, a: 0 }; zone.a = 0.1 + Math.random() * (0.8 - zone.w);
      $('zone').style.left = zone.a * 100 + '%'; $('zone').style.width = zone.w * 100 + '%';
      needle = 0; dir = 1; speed = 0.8 + Math.random() * 0.6;
      btn.textContent = 'Einholen!'; msg('Stoppe den Zeiger im grünen Bereich!');
      let last = performance.now();
      const loop = (tt: number) => {
        const dt = (tt - last) / 1000; last = tt;
        needle += dir * speed * dt; if (needle > 1) { needle = 1; dir = -1; } if (needle < 0) { needle = 0; dir = 1; }
        $('needle').style.left = needle * 100 + '%';
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return;
    }
    if (state === 'reel') {
      cancelAnimationFrame(raf);
      const inZone = needle >= zone.a && needle <= zone.a + zone.w;
      if (!inZone) { audio.error(); reset('Die Schnur war zu locker – leider entwischt.'); return; }
      const perfect = Math.abs(needle - (zone.a + zone.w / 2)) < zone.w * 0.18;
      const c = G.rollCatch(perfect);
      audio.coin();
      $('catch').innerHTML = `<span>${c.icon}</span>`; $('catch').classList.remove('hidden');
      reset((perfect ? 'Perfekt! ' : '') + c.text);
    }
  };
}

// ── Foto ──────────────────────────────────────────────────
function takePhoto() {
  const src = document.getElementById('world') as HTMLCanvasElement;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d')!;
  g.drawImage(src, 0, 0);
  const k = c.width / innerWidth;
  g.font = `700 ${Math.round(22 * k)}px Fredoka, sans-serif`;
  const label = `🌻 ${S.farmName} · Level ${S.level}`;
  const w = g.measureText(label).width + 28 * k;
  g.fillStyle = 'rgba(255,248,232,0.92)'; g.strokeStyle = '#c79a5f'; g.lineWidth = 3 * k;
  const x = 14 * k, y = c.height - 64 * k;
  g.beginPath(); (g as any).roundRect ? (g as any).roundRect(x, y, w, 44 * k, 14 * k) : g.rect(x, y, w, 44 * k); g.fill(); g.stroke();
  g.fillStyle = '#4a3424'; g.textBaseline = 'middle'; g.fillText(label, x + 14 * k, y + 22 * k);
  const url = c.toDataURL('image/jpeg', 0.9);
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox photo"><button class="close mclose" id="pX">✕</button><h2>📸 Dein Hof</h2><img src="${url}" alt="Foto vom Hof"><div class="rowbtns"><button class="btn go" id="pShare">Teilen</button><a class="btn" id="pSave" download="hofglueck.jpg" href="${url}">Speichern</a></div></div>`;
  m.classList.remove('hidden');
  (m.querySelector('#pX') as HTMLElement).onclick = () => m.classList.add('hidden');
  (m.querySelector('#pShare') as HTMLElement).onclick = async () => {
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], 'hofglueck.jpg', { type: 'image/jpeg' });
      if ((navigator as any).canShare?.({ files: [file] })) await navigator.share({ files: [file], title: S.farmName, text: `Mein Hof „${S.farmName}“ in Hofglück 🌻` });
      else (m.querySelector('#pSave') as HTMLElement).click();
    } catch { /* abgebrochen */ }
  };
  audio.click();
}

// ── Installation (PWA) ────────────────────────────────────
let deferredPrompt: any = null;
window.addEventListener('beforeinstallprompt', (e: Event) => { e.preventDefault(); deferredPrompt = e; });
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
function renderInstall(box: HTMLElement) {
  if (isStandalone()) { box.innerHTML = ''; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  box.innerHTML = `<h3>📱 Als App installieren</h3><p class="small">${ios ? 'Tippe in Safari unten auf <b>Teilen</b> (□↑) und dann auf <b>„Zum Home-Bildschirm“</b>. Hofglück startet dann wie eine App – auch offline.' : deferredPrompt ? 'Hofglück bekommt ein eigenes Symbol, startet im Vollbild und läuft auch offline.' : 'Öffne das Browser-Menü (⋮) und wähle <b>„App installieren“</b> bzw. <b>„Zum Startbildschirm hinzufügen“</b>.'}</p>${!ios && deferredPrompt ? '<button class="btn go" id="doInstall">📲 Jetzt installieren</button>' : ''}`;
  const b = box.querySelector('#doInstall') as HTMLElement | null;
  if (b) b.onclick = async () => { deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; renderInstall(box); };
}


// ── Freunde & Cloud ───────────────────────────────────────
const shareLink = () => `${location.origin}/?visit=${S.cloud?.id || ''}`;
export function openSocial(tab = 'friends') {
  openSheet(el => {
    const c = S.cloud;
    const last = c?.last ? new Date(c.last).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'noch nie';
    const tabs = `<div class="tabs"><button class="tab${tab === 'friends' ? ' on' : ''}" data-st="friends">👫 Freunde</button><button class="tab${tab === 'gift' ? ' on' : ''}" data-st="gift">🎁 Geschenk</button><button class="tab${tab === 'cloud' ? ' on' : ''}" data-st="cloud">☁️ Cloud</button></div>`;
    let body = '';
    if (!c) body = `<div class="landbox"><p>Die Cloud ist noch nicht verbunden${C.cloudAvailable() ? '' : ' (nur in der Online-Version verfügbar)'}.</p><button class="btn go big" id="cloudOn">☁️ Verbinden</button></div>`;
    else if (tab === 'friends') body = `
      <div class="idcard"><small>Deine Hof-ID</small><b>${c.id}</b><button class="btn go" id="shareId">📤 Teilen</button></div>
      <p class="small">Gib deine Hof-ID weiter – dann kann man deinen Hof besuchen und dir Geschenke schicken.</p>
      <div class="rowbtns"><input id="visitId" class="txt" maxlength="6" placeholder="Hof-ID eingeben" style="text-transform:uppercase"><button class="btn go" id="doVisit">👀 Besuchen</button></div>
      ${S.friends.length ? `<h3 class="evh">Deine Freunde</h3>${S.friends.map(f => `<div class="goal"><span class="gi">🏡</span><div class="gt"><b>${esc(f.name)}</b><br><small>${f.id}</small></div><button class="btn" data-fv="${f.id}">👀</button><button class="btn" data-fg="${f.id}">🎁</button></div>`).join('')}` : '<p class="small">Noch keine Freunde – besuche einen Hof, dann erscheint er hier.</p>'}`;
    else if (tab === 'gift') body = giftBody();
    else body = `
      <div class="idcard"><small>Zuletzt gesichert</small><b style="font-size:18px">${last}</b><button class="btn" id="saveNow">☁️ Jetzt sichern</button></div>
      <p class="small">Dein Hof wird automatisch in der Cloud gesichert. So geht er nicht verloren, auch wenn der Browser-Speicher gelöscht wird.</p>
      <h3 class="evh">Auf einem anderen Gerät weiterspielen</h3>
      <p class="small">1. Kopiere hier deinen Geräte-Code. 2. Öffne Hofglück auf dem anderen Gerät → ⚙️ → Freunde & Cloud → Cloud → Code einfügen.</p>
      <div class="rowbtns"><button class="btn" id="copyCode">📋 Geräte-Code kopieren</button></div>
      <div class="rowbtns"><input id="codeIn" class="txt" placeholder="Geräte-Code einfügen"><button class="btn go" id="loadCode">Laden</button></div>
      <p class="small">⚠️ Laden ersetzt den Hof auf diesem Gerät. Den Geräte-Code nur an Personen geben, die mitspielen dürfen.</p>`;
    el.innerHTML = head('👫 Freunde & Cloud') + (c ? tabs : '') + body;
    wire(el);
    el.querySelectorAll<HTMLElement>('[data-st]').forEach(b => b.onclick = () => { audio.click(); tab = b.dataset.st!; sheetRender!(); });
    const on = el.querySelector('#cloudOn') as HTMLElement | null;
    if (on) on.onclick = async () => { on.textContent = 'Verbinde …'; if (await C.ensureCloud()) { await C.cloudSave(true); toast('Cloud verbunden ☁️', 'good'); sheetRender!(); } else toast('Keine Verbindung zur Cloud', 'bad'); };
    const sh = el.querySelector('#shareId') as HTMLElement | null;
    if (sh) sh.onclick = async () => { const text = `Besuch meinen Hof „${S.farmName}“ in Hofglück! Hof-ID: ${c!.id}`; try { if (navigator.share) await navigator.share({ title: 'Hofglück', text, url: shareLink() }); else { await navigator.clipboard.writeText(`${text} ${shareLink()}`); toast('Link kopiert 📋', 'good'); } } catch { /* abgebrochen */ } };
    const dv = el.querySelector('#doVisit') as HTMLElement | null;
    if (dv) dv.onclick = () => doVisit((el.querySelector('#visitId') as HTMLInputElement).value);
    el.querySelectorAll<HTMLElement>('[data-fv]').forEach(b => b.onclick = () => doVisit(b.dataset.fv!));
    el.querySelectorAll<HTMLElement>('[data-fg]').forEach(b => b.onclick = () => { giftTo = b.dataset.fg!; tab = 'gift'; sheetRender!(); });
    const sn = el.querySelector('#saveNow') as HTMLElement | null;
    if (sn) sn.onclick = async () => { if (await C.cloudSave(true)) { toast('Gesichert ☁️', 'good'); sheetRender!(); } else toast('Sichern fehlgeschlagen', 'bad'); };
    const cc = el.querySelector('#copyCode') as HTMLElement | null;
    if (cc) cc.onclick = async () => { try { await navigator.clipboard.writeText(C.deviceCode()); toast('Geräte-Code kopiert 📋', 'good'); } catch { (el.querySelector('#codeIn') as HTMLInputElement).value = C.deviceCode(); toast('Code unten markieren & kopieren', 'info'); } };
    const lc = el.querySelector('#loadCode') as HTMLElement | null;
    if (lc) lc.onclick = () => confirmBox('Den Hof auf diesem Gerät durch den Cloud-Hof ersetzen?', async () => { const err = await C.loadByCode((el.querySelector('#codeIn') as HTMLInputElement).value); if (err) toast(err, 'bad'); else { toast('Hof geladen! 🎉', 'good'); location.reload(); } });
    wireGift(el);
  });
}
let giftTo = '';
const giftSel: Record<string, number> = {};
function giftBody() {
  const ids = Object.keys(S.inv).filter(k => S.inv[k] > 0);
  const sel = Object.entries(giftSel).filter(([id, n]) => n > 0 && (S.inv[id] || 0) >= n);
  return `<p class="small">Wähle bis zu 3 Waren aus deinem Lager und schicke sie an einen Freund. Er bekommt sie beim nächsten Öffnen des Spiels.</p>
    <div class="rowbtns"><input id="giftTo" class="txt" maxlength="6" placeholder="Hof-ID des Empfängers" value="${giftTo}" style="text-transform:uppercase"></div>
    ${S.friends.length ? `<div class="rowbtns">${S.friends.slice(0, 6).map(f => `<button class="btn ghost" data-gt="${f.id}">${esc(f.name)}</button>`).join('')}</div>` : ''}
    <div class="giftsel">${sel.length ? sel.map(([id, n]) => `<span>${icon(id)} ×${n}</span>`).join('') : '<small>Noch nichts ausgewählt</small>'}</div>
    <input id="giftMsg" class="txt" maxlength="120" placeholder="Kleine Nachricht (optional)" style="width:100%;margin:6px 0">
    <button class="btn go big" id="sendGift" style="width:100%">🎁 Verschicken</button>
    <h3 class="evh">Dein Lager – antippen zum Auswählen</h3>
    <div class="invgrid">${ids.map(id => `<button class="inv${giftSel[id] ? ' sel' : ''}" data-gi="${id}">${icon(id)}<b>${giftSel[id] ? giftSel[id] + '/' : ''}${S.inv[id]}</b></button>`).join('')}</div>`;
}
function wireGift(el: HTMLElement) {
  el.querySelectorAll<HTMLElement>('[data-gt]').forEach(b => b.onclick = () => { giftTo = b.dataset.gt!; (el.querySelector('#giftTo') as HTMLInputElement).value = giftTo; });
  el.querySelectorAll<HTMLElement>('[data-gi]').forEach(b => b.onclick = () => {
    const id = b.dataset.gi!;
    const chosen = Object.keys(giftSel).filter(k => giftSel[k] > 0);
    if (!giftSel[id] && chosen.length >= 3) { toast('Höchstens 3 verschiedene Waren', 'bad'); return; }
    const have = S.inv[id] || 0, cur = giftSel[id] || 0;
    const step = have >= 50 ? 10 : have >= 10 ? 5 : 1;
    giftSel[id] = cur + step > have ? 0 : cur + step;
    audio.click(); sheetRender!();
  });
  const sg = el.querySelector('#sendGift') as HTMLElement | null;
  if (sg) sg.onclick = async () => {
    const to = (el.querySelector('#giftTo') as HTMLInputElement).value.trim().toUpperCase();
    const items = Object.entries(giftSel).filter(([id, n]) => n > 0 && (S.inv[id] || 0) >= n) as [string, number][];
    if (!/^[A-Z0-9]{6}$/.test(to)) { toast('Bitte eine gültige Hof-ID eingeben', 'bad'); return; }
    if (!items.length) { toast('Wähle zuerst etwas aus deinem Lager', 'bad'); return; }
    sg.textContent = 'Sende …';
    const err = await C.sendGift(to, items, (el.querySelector('#giftMsg') as HTMLInputElement).value);
    if (err) { toast(err, 'bad'); sg.textContent = '🎁 Verschicken'; return; }
    for (const k of Object.keys(giftSel)) delete giftSel[k];
    giftTo = to; toast('Geschenk verschickt! 🎁', 'good'); confetti(); sheetRender!();
  };
}
async function doVisit(raw: string) {
  const id = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(id)) { toast('Bitte eine 6-stellige Hof-ID eingeben', 'bad'); return; }
  if (id === S.cloud?.id) { toast('Das ist dein eigener Hof 😊', 'info'); return; }
  toast('Fahre los … 🚜', 'info');
  const v = await C.fetchVisit(id);
  if ('error' in v) { toast(v.error as string, 'bad'); return; }
  G.addFriend(v.id, v.name); G.save();
  closeSheet(); setMode('hand');
  G.startVisit(v); resetActors();
  const b = G.landBounds(); centerOn((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
  showVisitBar();
}
export async function visitById(id: string) { await doVisit(id); }
function showVisitBar() {
  const v = G.visiting; if (!v) return;
  document.body.classList.add('visiting');
  const bar = document.getElementById('visitbar')!;
  bar.innerHTML = `<span>👀 Zu Besuch bei <b>${esc(v.name)}</b> · Level ${v.level}</span><button class="btn" id="vGift">🎁</button><button class="btn go" id="vHome">🏠 Heim</button>`;
  bar.classList.remove('hidden');
  (bar.querySelector('#vHome') as HTMLElement).onclick = () => endVisitUI();
  (bar.querySelector('#vGift') as HTMLElement).onclick = () => { giftTo = v.id; const vid = v.id; endVisitUI(); giftTo = vid; openSocial('gift'); };
}
function endVisitUI() {
  G.endVisit(); resetActors();
  document.body.classList.remove('visiting');
  document.getElementById('visitbar')!.classList.add('hidden');
  const b = G.landBounds(); centerOn((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
}
export function showGifts(gifts: { from: string; fromName: string; items: [string, number][]; msg: string }[]) {
  if (!gifts.length) return;
  const m = document.getElementById('modal')!;
  m.innerHTML = `<div class="mbox"><div class="big">🎁</div><h2>Post für dich!</h2>${gifts.map(g => `<div class="goal"><div class="gt"><b>${esc(g.fromName || g.from)}</b> schickt dir:<div class="giftsel">${g.items.map(([id, n]) => `<span>${icon(id)} ×${n}</span>`).join('')}</div>${g.msg ? `<small>„${esc(g.msg)}“</small>` : ''}</div></div>`).join('')}<button class="btn go big" id="mOk">Danke! ❤️</button></div>`;
  m.classList.remove('hidden'); confetti();
  (m.querySelector('#mOk') as HTMLElement).onclick = () => m.classList.add('hidden');
}
export function showConflict(play: number) {
  const hrs = (play / 3600000).toFixed(1).replace('.', ',');
  confirmBox(`In der Cloud liegt ein weiter gespielter Hof (${hrs} Std. Spielzeit), vermutlich von einem anderen Gerät. Soll ich ihn hier laden?`, async () => { if (await C.loadFromCloud()) { toast('Cloud-Hof geladen ☁️', 'good'); location.reload(); } });
}
