import {
  CROPS, TREES, ANIMALS, BUILDINGS, DECOS, EXPANSIONS, MAP, XP_TABLE, MAX_LEVEL, ITEMS,
  cropById, treeById, animalById, buildingById, decoById, recipeById,
  buildingCost, buildingUpgradeCost, penCost, animalCost, treeCost, decoCost, expansionCost,
  price, sellPrice, MAX_ANIMALS, MAX_BUILDING_LEVEL, FARMHOUSE, plotsAt, PETS, petCost,
  EVENTS, activeEvent, gameDate, ALL_BUILDINGS, SHOP_LEVEL, shopBuildCost,
} from './data';

// ── Typen ───────────────────────────────────────────────────
export type Kind = 'plot' | 'tree' | 'building' | 'pen' | 'deco' | 'obstacle' | 'house' | 'shop';
export interface Job { r: string; t0: number; t1: number }
export interface Entity {
  id: number; kind: Kind; def: string; x: number; y: number; w: number; h: number;
  crop?: { id: string; t0: number; t1: number } | null;
  t0?: number; ready?: number;              // Baum
  lvl?: number; queue?: Job[];             // Gebäude
  animals?: number; fed?: { n: number; t0: number; t1: number } | null; // Tiere
  flip?: boolean;
}
export interface Order { id: number; items: [string, number][]; coins: number; xp: number; gem: boolean }
export interface Quest {
  id: string; level: number; text: string; icon: string;
  type: 'count' | 'own' | 'land'; key: string; n: number;
  coins: number; xp: number; gems: number;
}
export interface State {
  v: number; coins: number; gems: number; xp: number; level: number; land: number;
  ground: number[]; ents: Entity[]; nextId: number;
  inv: Record<string, number>;
  orders: Order[]; refill: number[];
  stats: Record<string, number>;
  questsDone: string[]; questBase: Record<string, number>;
  ach: Record<string, number>;
  settings: { sound: boolean; daynight: boolean; music: boolean; timers: boolean };
  seed: string; created: number; play: number; tutorial: number;
  daily: { last: string; streak: number };
  wheel: { last: string };
  pets: { id: string; last: number }[];
  farmName: string;
  coll: Record<string, Record<string, number>>;
  collDone: Record<string, number>;
  cart: { req: { id: string; n: number; done: boolean }[]; back: number } | null;
  fish: { last: number };
  cloud: { id: string; key: string; last: number } | null;
  pwaHint: boolean;
  ev: Record<string, { n: number; claimed: number }>;
  friends: { id: string; name: string }[];
  favs: string[]; favOpen: boolean;
  shop: ShopState;
}
export interface ShopState {
  level: number;
  shelves: { item: string | null; n: number; auto: string | null }[];
  staff: { cashier: number; stocker: number; crier: number };
  rep: number;
  extras: string[];
  regulars: Record<string, number>;
  today: { day: string; revenue: number; served: number; lost: number; wages: number };
}
export function newShopState(): ShopState {
  return { level: 1, shelves: [], staff: { cashier: 0, stocker: 0, crier: 0 }, rep: 30, extras: [], regulars: {}, today: { day: '', revenue: 0, served: 0, lost: 0, wages: 0 } };
}

// ── Events ──────────────────────────────────────────────────
type Ev =
  | { t: 'float'; x: number; y: number; text: string; color?: string }
  | { t: 'burst'; x: number; y: number; color: string; n?: number; icon?: string }
  | { t: 'levelup'; level: number }
  | { t: 'toast'; text: string; kind?: 'good' | 'bad' | 'info' }
  | { t: 'sound'; s: 'pop' | 'coin' | 'plant' | 'levelup' | 'click' | 'error' | 'build' | 'quest' | 'chop' }
  | { t: 'collect'; id: string; x: number; y: number; n: number }
  | { t: 'hearts'; x: number; y: number }
  | { t: 'animal'; id: string };
const listeners: ((e: Ev) => void)[] = [];
export const on = (f: (e: Ev) => void) => listeners.push(f);
export const emit = (e: Ev) => listeners.forEach(f => f(e));
export const toast = (text: string, kind: 'good' | 'bad' | 'info' = 'info') => emit({ t: 'toast', text, kind });
export const sound = (s: Extract<Ev, { t: 'sound' }>['s']) => emit({ t: 'sound', s });

let changeCbs: (() => void)[] = [];
export const onChange = (f: () => void) => changeCbs.push(f);
let dirty = false;
export const changed = () => { dirty = true; };
export function flushChange() { if (dirty) { dirty = false; changeCbs.forEach(f => f()); } }

// ── Zustand ────────────────────────────────────────────────
export let S: State;
export let occ = new Int32Array(MAP * MAP);
const entById = new Map<number, Entity>();
export const now = () => Date.now();

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
export const LAKE = { cx: 31.5, cy: 8.5, rx: 4.6, ry: 3.4 };
export function isWater(x: number, y: number) {
  const dx = (x + 0.5 - LAKE.cx) / LAKE.rx, dy = (y + 0.5 - LAKE.cy) / LAKE.ry;
  return dx * dx + dy * dy < 1;
}
export function landBounds(idx = S.land) {
  const s = EXPANSIONS[idx].size, o = (MAP - s) / 2;
  return { x0: o, y0: o, x1: o + s - 1, y1: o + s - 1 };
}
export function isOwned(x: number, y: number) {
  const b = landBounds();
  return x >= b.x0 && y >= b.y0 && x <= b.x1 && y <= b.y1;
}
export function ringLevel(x: number, y: number) {
  for (let i = 0; i < EXPANSIONS.length; i++) {
    const s = EXPANSIONS[i].size, o = (MAP - s) / 2;
    if (x >= o && y >= o && x < o + s && y < o + s) return EXPANSIONS[i].level;
  }
  return 100;
}
export const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP && y < MAP;
export const entAt = (x: number, y: number) => (inMap(x, y) ? entById.get(occ[y * MAP + x]) : undefined);
export const getEnt = (id: number) => entById.get(id);

export function rebuild() {
  occ.fill(0); entById.clear();
  for (const e of S.ents) {
    entById.set(e.id, e);
    for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) if (inMap(x, y)) occ[y * MAP + x] = e.id;
  }
}
function addEnt(e: Omit<Entity, 'id'>): Entity {
  const ent = { ...e, id: S.nextId++ } as Entity;
  S.ents.push(ent); rebuild(); return ent;
}
function removeEnt(e: Entity) { S.ents = S.ents.filter(x => x !== e); rebuild(); }

export function newGame(): State {
  const t = now();
  const st: State = {
    v: 1, coins: 600, gems: 10, xp: 0, level: 1, land: 0,
    ground: new Array(MAP * MAP).fill(0), ents: [], nextId: 1, inv: { wheat: 4 },
    orders: [], refill: [], stats: {}, questsDone: [], questBase: {}, ach: {},
    settings: { sound: true, daynight: true, music: false, timers: true }, seed: 'wheat', created: t, play: 0, tutorial: 0,
    ...extraDefaults(),
  };
  S = st;
  S.daily = { last: today(), streak: 1 };
  const b = landBounds(0);
  addEnt({ kind: 'house', def: FARMHOUSE.id, x: b.x0 + 1, y: b.y0 + 1, w: 3, h: 3 });
  // Startfelder mit fast reifem Weizen
  let k = 0;
  for (let y = b.y0 + 5; y < b.y0 + 7; y++) for (let x = b.x0 + 5; x < b.x0 + 9; x++) {
    addEnt({ kind: 'plot', def: 'plot', x, y, w: 1, h: 1, crop: { id: 'wheat', t0: t - 14000, t1: t + 1000 + k * 300 } });
    k++;
  }
  // Weg vom Haus
  for (let y = b.y0 + 4; y < b.y0 + 9; y++) S.ground[y * MAP + b.x0 + 3] = 1;
  addEnt({ kind: 'deco', def: 'tree_oak', x: b.x0 + 10, y: b.y0 + 1, w: 1, h: 1 });
  addEnt({ kind: 'deco', def: 'tree_oak', x: b.x0, y: b.y0 + 10, w: 1, h: 1 });
  addEnt({ kind: 'deco', def: 'flowers_red', x: b.x0 + 4, y: b.y0 + 2, w: 1, h: 1 });
  addEnt({ kind: 'deco', def: 'flowers_yellow', x: b.x0 + 4, y: b.y0 + 3, w: 1, h: 1 });
  // Hindernisse
  const r = rng(1337);
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
    if (isWater(x, y) || occ[y * MAP + x] || S.ground[y * MAP + x]) continue;
    const inStart = x >= b.x0 && y >= b.y0 && x <= b.x1 && y <= b.y1;
    const nearHouse = x < b.x0 + 10 && y < b.y0 + 9 && inStart;
    if (nearHouse) continue;
    const dens = inStart ? 0.06 : 0.13;
    if (r() < dens) {
      const v = r();
      const def = v < 0.34 ? 'bush' : v < 0.58 ? 'rock' : v < 0.78 ? 'stump' : 'wildtree';
      addEnt({ kind: 'obstacle', def, x, y, w: 1, h: 1, flip: r() < 0.5 });
    }
  }
  for (let i = 0; i < 3; i++) newOrder(true);
  return st;
}

// ── Speichern / Laden ───────────────────────────────────────
const KEY = 'hofglueck-save-v1';
export let visiting: { id: string; name: string; level: number } | null = null;
let homeState: State | null = null;
export function save() {
  if (visiting) return;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* voll / privat */ }
}
export function loadState(data: any, cloud?: State['cloud']): boolean {
  const ok = applySave(data);
  if (ok && cloud) S.cloud = cloud;
  if (ok) { save(); changed(); }
  return ok;
}
export function startVisit(v: { id: string; name: string; level: number; state: any }) {
  if (visiting) endVisit();
  homeState = S;
  const base = newGameShape();
  S = { ...base, ...v.state, settings: homeState.settings, inv: {}, orders: [], refill: [], cloud: null } as State;
  S.daily = { last: today(), streak: 1 };
  visiting = { id: v.id, name: v.name, level: v.level };
  rebuild(); changed();
}
export function endVisit() {
  if (!homeState) return;
  S = homeState; homeState = null; visiting = null;
  rebuild(); changed();
}
export function addFriend(id: string, name: string) {
  const home = homeState || S;
  const f = home.friends.find(x => x.id === id);
  if (f) f.name = name; else home.friends.unshift({ id, name });
  home.friends = home.friends.slice(0, 20);
}
export function load(): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    return applySave(JSON.parse(raw));
  } catch { return false; }
}
function applySave(data: any): boolean {
  if (!data || typeof data !== 'object' || !Array.isArray(data.ents)) return false;
  const base = newGameShape();
  S = { ...base, ...data, settings: { ...base.settings, ...(data.settings || {}) } };
  rebuild();
  return true;
}
function newGameShape(): State {
  return {
    v: 1, coins: 0, gems: 0, xp: 0, level: 1, land: 0, ground: new Array(MAP * MAP).fill(0), ents: [], nextId: 1,
    inv: {}, orders: [], refill: [], stats: {}, questsDone: [], questBase: {}, ach: {},
    settings: { sound: true, daynight: true, music: false, timers: true }, seed: 'wheat', created: now(), play: 0, tutorial: 0,
    ...extraDefaults(),
  };
}
function extraDefaults() {
  return {
    daily: { last: '', streak: 0 }, wheel: { last: '' }, pets: [] as { id: string; last: number }[], farmName: 'Mein Hof',
    coll: {} as Record<string, Record<string, number>>, collDone: {} as Record<string, number>, cart: null, fish: { last: 0 }, cloud: null, pwaHint: false, ev: {} as Record<string, { n: number; claimed: number }>, friends: [] as { id: string; name: string }[], favs: ['harvestall', 'replant', 'collect', 'move'], favOpen: true, shop: newShopState(),
  };
}
export async function exportSave(): Promise<string> {
  const json = JSON.stringify(S);
  try {
    const cs = new (window as any).CompressionStream('gzip');
    const buf = await new Response(new Blob([json]).stream().pipeThrough(cs)).arrayBuffer();
    let s = ''; const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return 'HG1' + btoa(s);
  } catch { return 'HG0' + btoa(unescape(encodeURIComponent(json))); }
}
export async function importSave(code: string): Promise<boolean> {
  try {
    code = code.trim();
    let json: string;
    if (code.startsWith('HG1')) {
      const bin = atob(code.slice(3)); const b = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
      const ds = new (window as any).DecompressionStream('gzip');
      json = await new Response(new Blob([b]).stream().pipeThrough(ds)).text();
    } else if (code.startsWith('HG0')) json = decodeURIComponent(escape(atob(code.slice(3))));
    else return false;
    const ok = applySave(JSON.parse(json));
    if (ok) { save(); changed(); }
    return ok;
  } catch { return false; }
}
export function resetGame() { localStorage.removeItem(KEY); newGame(); save(); changed(); }

// ── Hilfen ──────────────────────────────────────────────────
export const has = (id: string, n = 1) => (S.inv[id] || 0) >= n;
export const addItem = (id: string, n: number) => { S.inv[id] = (S.inv[id] || 0) + n; if (S.inv[id] <= 0) delete S.inv[id]; };
export const stat = (k: string, n = 1) => { S.stats[k] = (S.stats[k] || 0) + n; };
export const tileCenter = (x: number, y: number) => ({ x: x + 0.5, y: y + 0.5 });

export function beauty() {
  let b = 0;
  for (const e of S.ents) if (e.kind === 'deco') b += decoById.get(e.def)?.beauty || 0;
  for (let i = 0; i < S.ground.length; i++) if (S.ground[i]) b += PATHS[S.ground[i] - 1]?.beauty || 0;
  return b;
}
export const beautyBonus = () => Math.min(0.6, beauty() / 3000);
export const PATHS = DECOS.filter(d => d.path);

export function spend(c: number, g = 0): boolean {
  if (S.coins < c) { toast('Nicht genug Münzen 🪙', 'bad'); sound('error'); return false; }
  if (S.gems < g) { toast('Nicht genug Edelsteine 💎', 'bad'); sound('error'); return false; }
  S.coins -= c; S.gems -= g; changed(); return true;
}
export function earn(c: number, at?: { x: number; y: number }, bonus = false) {
  if (bonus) c = Math.round(c * (1 + beautyBonus()));
  S.coins += c; stat('coins', c);
  if (at) emit({ t: 'float', x: at.x, y: at.y, text: `+${fmt(c)} 🪙`, color: '#ffe066' });
  changed();
}
export function addXp(n: number, at?: { x: number; y: number }) {
  if (n <= 0) return;
  S.xp += n;
  if (at) emit({ t: 'float', x: at.x, y: at.y - 0.4, text: `+${fmt(n)} ⭐`, color: '#9be7ff' });
  while (S.level < MAX_LEVEL && S.xp >= XP_TABLE[S.level]) {
    S.xp -= XP_TABLE[S.level]; S.level++;
    S.gems += 3;
    emit({ t: 'levelup', level: S.level }); sound('levelup');
    // neue Auftragsplätze
    while (S.orders.length + S.refill.length < orderSlots()) S.refill.push(now() + 1500);
  }
  changed();
}
export const fmt = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' Mio' : n >= 10000 ? Math.round(n / 1000) + 'k' : String(Math.round(n));
export function fmtClock(sec: number) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return sec + 's';
  const m = Math.floor(sec / 60), r = sec % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
export function fmtTime(sec: number) {
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return sec + 's';
  const m = Math.floor(sec / 60), s = sec % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

// ── Platzieren ──────────────────────────────────────────────
export function canPlace(x: number, y: number, w: number, h: number, ignore?: number, allowPath = false) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
    if (!inMap(xx, yy) || !isOwned(xx, yy) || isWater(xx, yy)) return false;
    const id = occ[yy * MAP + xx];
    if (id && id !== ignore) return false;
    if (!allowPath && S.ground[yy * MAP + xx] && false) return false;
  }
  return true;
}

export type PlaceDef = { kind: 'building' | 'pen' | 'tree' | 'deco' | 'shop'; def: string };
export function placeInfo(p: PlaceDef) {
  if (p.kind === 'shop') return { w: 2, h: 2, cost: shopBuildCost(), gems: 0, name: 'Hofladen' };
  if (p.kind === 'building') { const b = buildingById.get(p.def)!; return { w: b.w, h: b.h, cost: buildingCost(b), gems: 0, name: b.name }; }
  if (p.kind === 'pen') { const a = animalById.get(p.def)!; return { w: 3, h: 3, cost: penCost(a), gems: 0, name: a.name }; }
  if (p.kind === 'tree') { const t = treeById.get(p.def)!; return { w: 1, h: 1, cost: treeCost(t), gems: 0, name: t.name }; }
  const d = decoById.get(p.def)!; return { w: d.w, h: d.h, cost: decoCost(d), gems: d.gems || 0, name: d.name };
}
export function buyPlace(p: PlaceDef, x: number, y: number): boolean {
  const info = placeInfo(p);
  const d = p.kind === 'deco' ? decoById.get(p.def)! : null;
  if (d?.path) {
    if (!inMap(x, y) || !isOwned(x, y) || isWater(x, y)) return false;
    const e = entAt(x, y);
    if (e && e.kind !== 'deco') return false;
    if (e) return false;
    const idx = PATHS.indexOf(d) + 1;
    if (S.ground[y * MAP + x] === idx) return false;
    if (!spend(info.cost)) return false;
    S.ground[y * MAP + x] = idx; sound('click'); changed();
    return true;
  }
  if (!canPlace(x, y, info.w, info.h)) { sound('error'); return false; }
  if (!spend(info.cost, info.gems)) return false;
  const t = now();
  const base = { def: p.def, x, y, w: info.w, h: info.h };
  if (p.kind === 'building') addEnt({ ...base, kind: 'building', lvl: 1, queue: [] });
  else if (p.kind === 'shop') { addEnt({ ...base, kind: 'shop' }); stat('shop:built'); }
  else if (p.kind === 'pen') addEnt({ ...base, kind: 'pen', animals: 3, fed: null });
  else if (p.kind === 'tree') { const tr = treeById.get(p.def)!; addEnt({ ...base, kind: 'tree', t0: t, ready: t + tr.grow * 1000 }); stat('tree:' + p.def); }
  else { addEnt({ ...base, kind: 'deco' }); stat('deco'); }
  for (let yy = y; yy < y + info.h; yy++) for (let xx = x; xx < x + info.w; xx++) S.ground[yy * MAP + xx] = 0;
  const c = { x: x + info.w / 2, y: y + info.h / 2 };
  addXp(Math.max(1, Math.round((info.cost + info.gems * 400) / 60)), c);
  emit({ t: 'burst', x: c.x, y: c.y, color: '#fff3c4', n: 18 });
  sound('build'); changed();
  return true;
}
export function moveEnt(e: Entity, x: number, y: number): boolean {
  if (!canPlace(x, y, e.w, e.h, e.id)) { sound('error'); return false; }
  e.x = x; e.y = y; rebuild();
  for (let yy = y; yy < y + e.h; yy++) for (let xx = x; xx < x + e.w; xx++) S.ground[yy * MAP + xx] = 0;
  sound('build'); changed(); return true;
}
export function refundValue(e: Entity) {
  if (e.kind === 'deco') { const d = decoById.get(e.def)!; return Math.round(decoCost(d) * 0.3); }
  if (e.kind === 'tree') return Math.round(treeCost(treeById.get(e.def)!) * 0.3);
  if (e.kind === 'building') return Math.round(buildingCost(buildingById.get(e.def)!) * 0.3);
  if (e.kind === 'pen') return Math.round(penCost(animalById.get(e.def)!) * 0.3);
  return 0;
}
export function removeAt(x: number, y: number): boolean {
  const e = entAt(x, y);
  if (!e) {
    if (inMap(x, y) && S.ground[y * MAP + x]) { S.ground[y * MAP + x] = 0; sound('click'); changed(); return true; }
    return false;
  }
  if (e.kind === 'house' || e.kind === 'obstacle' || e.kind === 'shop') return false;
  const r = refundValue(e);
  removeEnt(e);
  if (r) earn(r, { x: e.x + e.w / 2, y: e.y + e.h / 2 });
  sound('chop'); changed(); return true;
}

// ── Felder ──────────────────────────────────────────────────
export function canPlant(x: number, y: number) {
  const e = entAt(x, y);
  if (e) return e.kind === 'plot' && !e.crop;
  return inMap(x, y) && isOwned(x, y) && !isWater(x, y);
}
export function plant(x: number, y: number, cropId: string, quiet = false): boolean {
  const c = cropById.get(cropId)!;
  if (c.level > S.level) return false;
  let e = entAt(x, y);
  if (e && (e.kind !== 'plot' || e.crop)) return false;
  if (!e && !canPlant(x, y)) return false;
  if (S.coins < c.cost) { if (!quiet) { toast('Nicht genug Münzen für Saatgut', 'bad'); sound('error'); } return false; }
  if (!e && plotCount() >= plotsAt(S.level)) { if (!plotWarned) { plotWarned = true; setTimeout(() => plotWarned = false, 2500); toast(`Maximal ${plotsAt(S.level)} Felder auf Level ${S.level} – ab Level ${S.level + 1} sind es ${plotsAt(S.level + 1)}`, 'bad'); sound('error'); } return false; }
  S.coins -= c.cost;
  if (!e) { S.ground[y * MAP + x] = 0; e = addEnt({ kind: 'plot', def: 'plot', x, y, w: 1, h: 1, crop: null }); }
  const t = now();
  e.crop = { id: cropId, t0: t, t1: t + c.time * 1000 };
  stat('plant:' + cropId); stat('plant');
  sound('plant');
  emit({ t: 'burst', x: x + 0.5, y: y + 0.5, color: '#8d6e4a', n: 5 });
  changed(); return true;
}
let plotWarned = false;
export const plotCount = () => { let n = 0; for (const e of S.ents) if (e.kind === 'plot') n++; return n; };
export const maxPlots = () => plotsAt(S.level);
export const isRipe = (e: Entity) => !!e.crop && now() >= e.crop.t1;
export function harvest(e: Entity): boolean {
  if (!e.crop || now() < e.crop.t1) return false;
  const c = cropById.get(e.crop.id)!;
  e.crop = null;
  const n = Math.random() < 0.12 ? 2 : 1;
  addItem(c.id, n);
  stat('harvest:' + c.id, n); stat('harvest', n);
  const at = { x: e.x + 0.5, y: e.y + 0.5 };
  emit({ t: 'float', x: at.x, y: at.y - 0.2, text: `+${n} ${c.icon}` });
  emit({ t: 'collect', id: c.id, x: at.x, y: at.y, n });
  emit({ t: 'burst', x: at.x, y: at.y, color: c.prod, n: 8 });
  addXp(c.xp, { x: at.x + 0.3, y: at.y + 0.1 });
  if (Math.random() < 0.006) { S.gems++; emit({ t: 'float', x: at.x, y: at.y - 0.8, text: '+1 💎', color: '#b388ff' }); }
  const found = Math.random() < 0.012 ? findCollectible(true) : null;
  if (found) { emit({ t: 'float', x: at.x, y: at.y - 1, text: `🧩 ${found.icon}`, color: '#ffd166' }); toast(`Sammelstück gefunden: ${found.icon} ${found.name}`, 'good'); }
  sound('pop'); changed(); return true;
}

// ── Bäume ──────────────────────────────────────────────────
export function harvestTree(e: Entity): boolean {
  if (!e.ready || now() < e.ready) return false;
  const t = treeById.get(e.def)!;
  addItem(t.fruit, t.yield);
  e.ready = now() + t.cycle * 1000;
  stat('fruit:' + t.fruit, t.yield); stat('fruit', t.yield);
  const at = { x: e.x + 0.5, y: e.y + 0.5 };
  emit({ t: 'float', x: at.x, y: at.y - 0.6, text: `+${t.yield} ${t.icon}` });
  emit({ t: 'collect', id: t.fruit, x: at.x, y: at.y - 0.6, n: t.yield });
  emit({ t: 'burst', x: at.x, y: at.y - 0.5, color: t.fruitColor, n: 10 });
  addXp(t.xp, { x: at.x + 0.3, y: at.y - 0.2 });
  sound('pop'); changed(); return true;
}

// ── Produktion ──────────────────────────────────────────────
export const slotsOf = (e: Entity) => 2 + (e.lvl || 1);
export const speedOf = (e: Entity) => 1 - 0.08 * ((e.lvl || 1) - 1);
export function enqueue(e: Entity, rid: string): boolean {
  const r = recipeById.get(rid)!;
  if (r.level > S.level) return false;
  const q = e.queue!;
  if (q.length >= slotsOf(e)) { toast('Warteschlange voll', 'bad'); sound('error'); return false; }
  for (const [id, n] of r.inputs) if (!has(id, n)) { toast(`Es fehlt: ${ITEMS.get(id)!.name}`, 'bad'); sound('error'); return false; }
  for (const [id, n] of r.inputs) addItem(id, -n);
  const t = now();
  const last = q.length ? q[q.length - 1].t1 : t;
  const t0 = Math.max(t, last);
  q.push({ r: rid, t0, t1: t0 + r.time * 1000 * speedOf(e) });
  sound('click'); changed(); return true;
}
export const doneJobs = (e: Entity) => (e.queue || []).filter(j => j.t1 <= now());
export function collectBuilding(e: Entity): number {
  const done = doneJobs(e);
  if (!done.length) return 0;
  e.queue = e.queue!.filter(j => j.t1 > now());
  const at = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
  let xp = 0, i = 0;
  for (const j of done) {
    const it = ITEMS.get(j.r)!;
    addItem(j.r, 1); xp += it.xp;
    stat('produce:' + j.r); stat('produce');
    const evb = buildingById.get(e.def)!.event;
    if (evb) { S.ev[evb] = S.ev[evb] || { n: 0, claimed: 0 }; S.ev[evb].n++; }
    if (!S.stats['seen:' + j.r]) { S.stats['seen:' + j.r] = 1; stat('variety'); }
    emit({ t: 'float', x: at.x - 0.3 + i * 0.3, y: at.y - 1 - i * 0.25, text: `+1 ${it.icon}` });
    emit({ t: 'collect', id: j.r, x: at.x, y: at.y - 1, n: 1 });
    i++;
  }
  emit({ t: 'burst', x: at.x, y: at.y - 0.6, color: '#ffe082', n: 12 });
  addXp(xp, { x: at.x + 0.4, y: at.y - 0.4 });
  sound('pop'); changed(); return done.length;
}
export function upgradeBuilding(e: Entity): boolean {
  const lvl = e.lvl || 1;
  if (lvl >= MAX_BUILDING_LEVEL) return false;
  const b = buildingById.get(e.def)!;
  if (!spend(buildingUpgradeCost(b, lvl))) return false;
  e.lvl = lvl + 1;
  addXp(Math.round(buildingUpgradeCost(b, lvl) / 50), { x: e.x + 1, y: e.y + 1 });
  emit({ t: 'burst', x: e.x + 1, y: e.y + 0.5, color: '#fff59d', n: 24 });
  toast(`${b.name} ist jetzt Stufe ${e.lvl}!`, 'good'); sound('build'); changed(); return true;
}
export function finishCost(e: Entity) {
  const t = now();
  let rem = 0;
  if (e.kind === 'building') { const q = e.queue || []; if (q.length) rem = q[q.length - 1].t1 - t; }
  else if (e.kind === 'pen' && e.fed) rem = e.fed.t1 - t;
  else if (e.kind === 'plot' && e.crop) rem = e.crop.t1 - t;
  else if (e.kind === 'tree' && e.ready) rem = e.ready - t;
  return rem > 0 ? Math.max(1, Math.ceil(rem / 60000)) : 0;
}
export function instantFinish(e: Entity): boolean {
  const g = finishCost(e);
  if (!g || !spend(0, g)) return false;
  const t = now();
  if (e.kind === 'building') for (const j of e.queue!) { j.t1 = Math.min(j.t1, t); j.t0 = Math.min(j.t0, t); }
  if (e.kind === 'pen' && e.fed) e.fed.t1 = t;
  if (e.kind === 'tree') e.ready = t;
  sound('quest'); changed(); return true;
}

// ── Mini-Spiele: laufende Produktion durch Spielen fertigstellen ──
export function mgJob(e: Entity) {
  if (e.kind === 'building') return (e.queue || []).find(j => j.t1 > now()) || null;
  return null;
}
export function mgPossible(e: Entity) {
  if (e.kind === 'building') return !!mgJob(e);
  if (e.kind === 'pen') return !!e.fed && !penReady(e);
  return false;
}
export function mgFinish(e: Entity, score: number) {
  stat('minigames');
  const res = { finished: false, bonus: 0, xp: 0, gem: false, item: '', count: 0 };
  res.xp = 1 + Math.round(score * 4);
  if (score < 0.35) { addXp(res.xp); changed(); return res; }
  const t = now();
  if (e.kind === 'building') {
    // Ganze Warteschlange fertigstellen (auch Teile, die während des Spiels schon fertig wurden)
    const q = e.queue || [];
    for (const j of q) { if (j.t1 > t) { j.t1 = t; j.t0 = Math.min(j.t0, t); } }
    const last = q[q.length - 1];
    if (!last) { addXp(res.xp); changed(); return res; }
    res.item = last.r; res.count = q.length;
    for (const j of q) res.xp += Math.round(ITEMS.get(j.r)!.xp * score);
    collectBuilding(e);
  } else if (e.kind === 'pen' && e.fed) {
    const a = animalById.get(e.def)!;
    res.item = a.product; res.count = 1;
    if (e.fed.t1 > t) e.fed.t1 = t;
    collectPen(e);
    res.xp += Math.round(ITEMS.get(a.product)!.xp * score);
  } else { addXp(res.xp); changed(); return res; }
  res.finished = true;
  if (score >= 0.9 && Math.random() < 0.35) { res.bonus = 1; addItem(res.item, 1); }
  if (score >= 0.9 && Math.random() < 0.06) { res.gem = true; S.gems++; }
  if (score >= 0.9) stat('mgperfect');
  addXp(res.xp);
  changed();
  return res;
}

// ── Tiere ──────────────────────────────────────────────────
export const penReady = (e: Entity) => !!e.fed && now() >= e.fed.t1;
export function feedPen(e: Entity): boolean {
  if (e.fed) return false;
  const a = animalById.get(e.def)!;
  const n = Math.min(e.animals || 0, S.inv[a.feed] || 0);
  if (n <= 0) { toast(`${a.animal}futter fehlt: ${ITEMS.get(a.feed)!.name} ${ITEMS.get(a.feed)!.icon}`, 'bad'); sound('error'); return false; }
  addItem(a.feed, -n);
  const t = now();
  e.fed = { n, t0: t, t1: t + a.time * 1000 };
  emit({ t: 'float', x: e.x + 1.5, y: e.y + 0.8, text: `−${n} ${ITEMS.get(a.feed)!.icon}`, color: '#ffd0a0' });
  emit({ t: 'hearts', x: e.x + 1.5, y: e.y + 1.5 });
  sound('plant'); changed(); return true;
}
export function collectPen(e: Entity): boolean {
  if (!penReady(e)) return false;
  const a = animalById.get(e.def)!;
  const n = e.fed!.n;
  e.fed = null;
  addItem(a.product, n);
  stat('animal:' + a.product, n); stat('animal', n);
  const it = ITEMS.get(a.product)!;
  const at = { x: e.x + 1.5, y: e.y + 1.5 };
  emit({ t: 'float', x: at.x, y: at.y - 1, text: `+${n} ${it.icon}` });
  emit({ t: 'collect', id: a.product, x: at.x, y: at.y - 1, n });
  emit({ t: 'burst', x: at.x, y: at.y - 0.5, color: '#fff8e1', n: 12 });
  emit({ t: 'animal', id: a.id });
  addXp(it.xp * n, { x: at.x + 0.4, y: at.y - 0.6 });
  sound('pop'); changed(); return true;
}
export function buyAnimal(e: Entity): boolean {
  const a = animalById.get(e.def)!;
  const n = e.animals || 0;
  if (n >= MAX_ANIMALS) return false;
  if (!spend(animalCost(a, n))) return false;
  e.animals = n + 1;
  emit({ t: 'burst', x: e.x + 1.5, y: e.y + 1.5, color: '#fff', n: 14 });
  addXp(Math.round(animalCost(a, n) / 60), { x: e.x + 1.5, y: e.y + 1 });
  toast(`Ein neues ${a.animal} ${a.animalIcon} ist eingezogen!`, 'good'); sound('build'); changed(); return true;
}

// ── Hindernisse & Land ──────────────────────────────────────
export const OBSTACLES: Record<string, { name: string; icon: string }> = {
  bush: { name: 'Gestrüpp', icon: '🌿' }, rock: { name: 'Felsen', icon: '🪨' },
  stump: { name: 'Baumstumpf', icon: '🪵' }, wildtree: { name: 'Wilder Baum', icon: '🌲' },
};
export const clearCost = (e: Entity) => price(ringLevel(e.x, e.y), e.def === 'rock' || e.def === 'wildtree' ? 0.008 : 0.005);
export function clearObstacle(e: Entity): boolean {
  if (!isOwned(e.x, e.y)) { toast('Dieses Land gehört dir noch nicht', 'bad'); return false; }
  if (!spend(clearCost(e))) return false;
  removeEnt(e);
  const lv = ringLevel(e.x, e.y);
  const at = { x: e.x + 0.5, y: e.y + 0.5 };
  emit({ t: 'burst', x: at.x, y: at.y, color: e.def === 'rock' ? '#9e9e9e' : '#7a5a3a', n: 16 });
  addXp(Math.max(2, Math.round(XP_TABLE[lv] * 0.012)), at);
  if (Math.random() < 0.15) { S.gems++; emit({ t: 'float', x: at.x, y: at.y - 0.9, text: '+1 💎', color: '#b388ff' }); }
  if (Math.random() < 0.2) { const f = findCollectible(true); if (f) toast(`Sammelstück gefunden: ${f.icon} ${f.name}`, 'good'); }
  stat('clear'); sound('chop'); changed(); return true;
}
export function nextExpansion() {
  const i = S.land + 1;
  if (i >= EXPANSIONS.length) return null;
  return { i, ...EXPANSIONS[i], cost: expansionCost(i) };
}
export function expand(): boolean {
  const n = nextExpansion();
  if (!n) return false;
  if (S.level < n.level) { toast(`Ab Level ${n.level} verfügbar`, 'bad'); return false; }
  if (!spend(n.cost)) return false;
  S.land = n.i; stat('expand');
  addXp(Math.round(XP_TABLE[S.level] * 0.15));
  toast(`Dein Hof ist jetzt ${n.size}×${n.size} Felder groß! 🎉`, 'good'); sound('levelup'); changed(); return true;
}

// ── Markt ──────────────────────────────────────────────────
export function sell(id: string, n: number) {
  n = Math.min(n, S.inv[id] || 0);
  if (n <= 0) return;
  addItem(id, -n);
  const c = Math.round(sellPrice(id) * n * (1 + beautyBonus()));
  S.coins += c; stat('coins', c); stat('sold', n);
  toast(`${n}× ${ITEMS.get(id)!.name} verkauft: +${fmt(c)} 🪙`, 'good');
  sound('coin'); changed();
}

// ── Aufträge ───────────────────────────────────────────────
export const orderSlots = () => (S.level >= 45 ? 7 : S.level >= 25 ? 6 : S.level >= 10 ? 5 : 4);
function sources(): { id: string; w: number; cls: 'crop' | 'fruit' | 'animal' | 'product' }[] {
  const out: { id: string; w: number; cls: 'crop' | 'fruit' | 'animal' | 'product' }[] = [];
  const L = S.level;
  for (const c of CROPS) if (c.level <= L) out.push({ id: c.id, w: 1 + c.level / Math.max(1, L) * 2, cls: 'crop' });
  const owned = new Set(S.ents.map(e => e.kind + ':' + e.def));
  for (const t of TREES) if (owned.has('tree:' + t.id)) out.push({ id: t.fruit, w: 1.5, cls: 'fruit' });
  for (const a of ANIMALS) if (owned.has('pen:' + a.id)) out.push({ id: a.product, w: 2, cls: 'animal' });
  const ae = activeEvent();
  for (const b of ALL_BUILDINGS) if (owned.has('building:' + b.id) && (!b.event || b.event === ae?.id)) for (const r of b.recipes) {
    if (r.level > L) continue;
    // nur wenn alle Zutaten erreichbar sind
    const ok = r.inputs.every(([id]) => reachable(id, owned));
    if (ok) out.push({ id: r.id, w: 2.2, cls: 'product' });
  }
  return out;
}
function reachable(id: string, owned: Set<string>): boolean {
  const it = ITEMS.get(id)!;
  if (it.level > S.level) return false;
  if (it.kind === 'crop') return true;
  if (it.kind === 'fruit') return TREES.some(t => t.fruit === id && owned.has('tree:' + t.id));
  if (it.kind === 'animal') return ANIMALS.some(a => a.product === id && owned.has('pen:' + a.id));
  const r = recipeById.get(id)!;
  return owned.has('building:' + r.building) && r.inputs.every(([i]) => reachable(i, owned));
}
export function newOrder(easy = false) {
  const L = S.level;
  const src = sources();
  const pick = () => { const tot = src.reduce((a, s) => a + s.w, 0); let r = Math.random() * tot; for (const s of src) { r -= s.w; if (r <= 0) return s; } return src[src.length - 1]; };
  const nItems = easy || L < 4 ? 1 : L < 10 ? 1 + (Math.random() < 0.5 ? 1 : 0) : 1 + Math.floor(Math.random() * 3);
  const items: [string, number][] = [];
  let guard = 0;
  while (items.length < nItems && guard++ < 30) {
    const s = pick();
    if (items.some(([id]) => id === s.id)) continue;
    const ri = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
    const q = s.cls === 'crop' ? ri(2, 5) + Math.floor(L / 12) : s.cls === 'fruit' ? ri(2, 4) + Math.floor(L / 20) : s.cls === 'animal' ? ri(1, 3) + Math.floor(L / 25) : ri(1, 2) + (L > 40 ? 1 : 0);
    items.push([s.id, easy ? 2 : q]);
  }
  let v = 0, xp = 0;
  for (const [id, n] of items) { const it = ITEMS.get(id)!; v += it.value * n; xp += it.xp * n; }
  S.orders.push({ id: S.nextId++, items, coins: Math.round(v * 1.5), xp: Math.ceil(xp * 1.1) + 1, gem: Math.random() < 0.08 });
  changed();
}
export const canDeliver = (o: Order) => o.items.every(([id, n]) => has(id, n));
export function deliver(o: Order): boolean {
  if (!canDeliver(o)) return false;
  for (const [id, n] of o.items) addItem(id, -n);
  S.orders = S.orders.filter(x => x !== o);
  S.refill.push(now() + 6000);
  const c = Math.round(o.coins * (1 + beautyBonus()));
  S.coins += c; stat('coins', c); stat('orders');
  addXp(o.xp);
  if (o.gem) S.gems++;
  toast(`Auftrag erledigt! +${fmt(c)} 🪙 +${fmt(o.xp)} ⭐${o.gem ? ' +1 💎' : ''}`, 'good');
  sound('coin'); changed(); return true;
}
export function discard(o: Order) {
  S.orders = S.orders.filter(x => x !== o);
  S.refill.push(now() + 8000);
  sound('click'); changed();
}

// ── Quests ──────────────────────────────────────────────────
export const QUESTS: Quest[] = (() => {
  const q: Quest[] = [];
  const add = (level: number, text: string, icon: string, type: Quest['type'], key: string, n: number) => {
    const i = q.length;
    q.push({ id: 'q' + i, level, text, icon, type, key, n, coins: price(level, 0.035), xp: Math.max(5, Math.round(XP_TABLE[level] * 0.05)), gems: i % 3 === 2 ? 1 : 0 });
  };
  add(1, 'Ernte 8× Weizen', '🌾', 'count', 'harvest:wheat', 8);
  add(1, 'Pflanze 8× Weizen', '🌱', 'count', 'plant:wheat', 8);
  add(1, 'Erfülle einen Auftrag', '📋', 'count', 'orders', 1);
  add(1, 'Räume ein Hindernis weg', '🪓', 'count', 'clear', 1);
  for (let L = 2; L <= 100; L++) {
    for (const c of CROPS) if (c.level === L) { add(L, `Ernte ${Math.round(8 + L * 0.35)}× ${c.name}`, c.icon, 'count', 'harvest:' + c.id, Math.round(8 + L * 0.35)); }
    for (const a of ANIMALS) if (a.level === L) {
      add(L, `Baue: ${a.name}`, a.animalIcon, 'own', 'pen:' + a.id, 1);
      add(L, `Sammle ${8 + Math.round(L / 6)}× ${a.productName}`, a.productIcon, 'count', 'animal:' + a.product, 8 + Math.round(L / 6));
    }
    for (const b of BUILDINGS) {
      if (b.level === L) add(L, `Baue: ${b.name}`, '🏗️', 'own', 'building:' + b.id, 1);
      for (const r of b.recipes) if (r.level === L) add(L, `Stelle ${L < 30 ? 3 : 2}× ${r.name} her`, r.icon, 'count', 'produce:' + r.id, L < 30 ? 3 : 2);
    }
    for (const t of TREES) if (t.level === L) add(L, `Pflanze 2× ${t.name}`, '🌳', 'own', 'tree:' + t.id, 2);
    EXPANSIONS.forEach((e, i) => { if (i > 0 && e.level === L) add(L, `Erweitere deinen Hof auf ${e.size}×${e.size}`, '🗺️', 'land', 'land', i); });
    if (L === SHOP_LEVEL) { add(L, 'Baue den Hofladen', '🏪', 'count', 'shop:built', 1); add(L, 'Bediene 5 Kunden im Hofladen', '🛎️', 'count', 'shop:served', 5); }
    if (L === 4) add(L, 'Spiele ein Mini-Spiel in einem Gebäude', '🎮', 'count', 'minigames', 1);
    if (L === 7) add(L, 'Stelle eine Kassiererin ein', '👩‍💼', 'count', 'shop:hire', 1);
    if (L > SHOP_LEVEL && L % 4 === 0) add(L, `Bediene ${10 + L} Kunden im Hofladen`, '🛎️', 'count', 'shop:served', 10 + L);
    if (L === 9) add(L, 'Baue den Hofladen auf Stufe 2 aus', '🏪', 'count', 'shop:upgrade', 1);
    if (L % 2 === 0) add(L, `Erfülle ${3 + Math.floor(L / 6)} Aufträge`, '📋', 'count', 'orders', 3 + Math.floor(L / 6));
    if (L % 5 === 0) add(L, `Räume ${3 + Math.floor(L / 10)} Hindernisse weg`, '🪓', 'count', 'clear', 3 + Math.floor(L / 10));
    for (const d of DECOS) if (d.level === L && !d.path && !d.gems && !d.event) add(L, `Platziere: ${d.name}`, '🌸', 'own', 'deco:' + d.id, 1);
    if (L % 3 === 1) add(L, `Ernte insgesamt ${40 + L * 6} Pflanzen`, '🧺', 'count', 'harvest', 40 + L * 6);
  }
  return q;
})();
function ownCount(key: string) {
  const [k, d] = key.split(':');
  return S.ents.filter(e => e.kind === k && e.def === d).length;
}
export function questProgress(q: Quest) {
  if (q.type === 'own') return Math.min(q.n, ownCount(q.key));
  if (q.type === 'land') return S.land >= q.n ? q.n : 0;
  return Math.min(q.n, (S.stats[q.key] || 0) - (S.questBase[q.id] ?? 0));
}
export function activeQuests(): Quest[] {
  const out: Quest[] = [];
  const done = new Set(S.questsDone);
  for (const q of QUESTS) {
    if (done.has(q.id)) continue;
    if (q.level > S.level) break;
    if (S.questBase[q.id] === undefined) {
      // Bei Erntezählern: Fortschritt zählt ab Aktivierung
      S.questBase[q.id] = q.type === 'count' ? (S.stats[q.key] || 0) : 0;
    }
    out.push(q);
    if (out.length >= 3) break;
  }
  return out;
}
export function claimQuest(q: Quest): boolean {
  if (questProgress(q) < q.n || S.questsDone.includes(q.id)) return false;
  S.questsDone.push(q.id);
  delete S.questBase[q.id];
  S.coins += q.coins; S.gems += q.gems;
  addXp(q.xp);
  toast(`Ziel erreicht: ${q.text} · +${fmt(q.coins)} 🪙 +${fmt(q.xp)} ⭐${q.gems ? ' +1 💎' : ''}`, 'good');
  sound('quest'); changed(); return true;
}

// ── Erfolge ────────────────────────────────────────────────
export const ACHIEVEMENTS = [
  { id: 'harvest', name: 'Erntehelfer', icon: '🧺', key: 'harvest', tiers: [50, 250, 1000, 5000, 20000] },
  { id: 'produce', name: 'Meisterbetrieb', icon: '🏭', key: 'produce', tiers: [20, 100, 500, 2000, 8000] },
  { id: 'orders', name: 'Lieferant', icon: '📋', key: 'orders', tiers: [10, 50, 200, 800, 2500] },
  { id: 'animal', name: 'Tierfreund', icon: '🐾', key: 'animal', tiers: [20, 100, 500, 2000, 8000] },
  { id: 'fruit', name: 'Obstbauer', icon: '🍎', key: 'fruit', tiers: [20, 100, 500, 2000, 6000] },
  { id: 'deco', name: 'Gartenkünstler', icon: '🌸', key: 'deco', tiers: [5, 25, 75, 200, 400] },
  { id: 'clear', name: 'Holzfäller', icon: '🪓', key: 'clear', tiers: [5, 25, 75, 150, 300] },
  { id: 'expand', name: 'Großgrundbesitzer', icon: '🗺️', key: 'expand', tiers: [1, 3, 6, 10, 14] },
  { id: 'coins', name: 'Kaufmann', icon: '🪙', key: 'coins', tiers: [1e3, 2e4, 2e5, 2e6, 2e7] },
  { id: 'variety', name: 'Sammler', icon: '📚', key: 'variety', tiers: [5, 20, 40, 65, 95] },
  { id: 'plant', name: 'Säemann', icon: '🌱', key: 'plant', tiers: [50, 300, 1500, 6000, 25000] },
  { id: 'minigames', name: 'Selbst ist die Bäuerin', icon: '🎮', key: 'minigames', tiers: [5, 25, 100, 300, 1000] },
  { id: 'shop', name: 'Ladenbesitzer', icon: '🏪', key: 'shop:served', tiers: [25, 150, 600, 2500, 10000] },
];
export const ACH_GEMS = [2, 4, 6, 10, 15];
export function achState(a: typeof ACHIEVEMENTS[number]) {
  const claimed = S.ach[a.id] || 0;
  const val = S.stats[a.key] || 0;
  const next = a.tiers[claimed];
  return { claimed, val, next, ready: next !== undefined && val >= next };
}
export function claimAch(a: typeof ACHIEVEMENTS[number]) {
  const s = achState(a);
  if (!s.ready) return false;
  S.ach[a.id] = s.claimed + 1;
  S.gems += ACH_GEMS[s.claimed];
  toast(`Erfolg „${a.name}“ Stufe ${s.claimed + 1}! +${ACH_GEMS[s.claimed]} 💎`, 'good');
  sound('quest'); changed(); return true;
}
export const claimableCount = () => activeQuests().filter(q => questProgress(q) >= q.n).length + ACHIEVEMENTS.filter(a => achState(a).ready).length;

// ── Events ─────────────────────────────────────────────────
export function eventState(id: string) { return S.ev[id] || { n: 0, claimed: 0 }; }
export function eventReward(i: number) { return { gems: [3, 5, 8, 12, 20][i] || 5, coins: price(S.level, [0.1, 0.2, 0.35, 0.5, 0.8][i] || 0.3) }; }
export function claimEventMilestone(id: string): boolean {
  const ev = EVENTS.find(e => e.id === id)!;
  const st = eventState(id);
  const goal = ev.milestones[st.claimed];
  if (goal === undefined || st.n < goal) return false;
  const r = eventReward(st.claimed);
  S.ev[id] = { n: st.n, claimed: st.claimed + 1 };
  S.gems += r.gems; S.coins += r.coins;
  toast(`${ev.icon} Event-Belohnung: +${r.gems} 💎 +${fmt(r.coins)} 🪙`, 'good');
  sound('levelup'); changed(); return true;
}

// ── Tagesbonus & Glücksrad ─────────────────────────────────
export const today = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return today(d); };
export function dailyPending() { return S.daily.last !== today(); }
export function dailyStreakNext() { return S.daily.last === yesterday() ? (S.daily.streak % 7) + 1 : 1; }
export function dailyReward(day: number) {
  const coins = price(S.level, 0.025 * day);
  const gems = day === 3 ? 2 : day === 5 ? 3 : day === 7 ? 8 : 0;
  const items: [string, number][] = day === 2 ? [[bestCropFor(), 10]] : day === 4 ? [[bestCropFor(), 20]] : day === 6 ? [[bestCropFor(), 30]] : [];
  return { coins, gems, items };
}
function bestCropFor() { let b = CROPS[0]; for (const c of CROPS) if (c.level <= S.level) b = c; return b.id; }
export function claimDaily() {
  if (!dailyPending()) return;
  const day = dailyStreakNext();
  const r = dailyReward(day);
  S.daily = { last: today(), streak: day };
  S.coins += r.coins; S.gems += r.gems;
  for (const [id, n] of r.items) addItem(id, n);
  stat('daily');
  sound('quest'); changed();
}
export const WHEEL = [
  { label: 'Münzen', icon: '🪙', w: 26, kind: 'coins', v: 0.03 },
  { label: 'XP', icon: '⭐', w: 18, kind: 'xp', v: 0.08 },
  { label: '1 💎', icon: '💎', w: 14, kind: 'gems', v: 1 },
  { label: 'Ernte', icon: '🧺', w: 16, kind: 'crop', v: 15 },
  { label: 'Viele Münzen', icon: '💰', w: 10, kind: 'coins', v: 0.1 },
  { label: '3 💎', icon: '💎', w: 8, kind: 'gems', v: 3 },
  { label: 'Sammelstück', icon: '🧩', w: 6, kind: 'coll', v: 1 },
  { label: 'Jackpot 15 💎', icon: '🎰', w: 2, kind: 'gems', v: 15 },
];
export const wheelFree = () => S.wheel.last !== today();
export function spinWheel(): number {
  const free = wheelFree();
  if (!free && !spend(0, 3)) return -1;
  if (free) S.wheel.last = today();
  const tot = WHEEL.reduce((a, b) => a + b.w, 0);
  let r = Math.random() * tot, idx = 0;
  for (let i = 0; i < WHEEL.length; i++) { r -= WHEEL[i].w; if (r <= 0) { idx = i; break; } }
  changed();
  return idx;
}
export function applyWheel(idx: number) {
  const w = WHEEL[idx];
  if (w.kind === 'coins') { const c = price(S.level, w.v); S.coins += c; toast(`Glücksrad: +${fmt(c)} 🪙`, 'good'); }
  else if (w.kind === 'xp') { const x = Math.max(5, Math.round(XP_TABLE[S.level] * w.v)); addXp(x); toast(`Glücksrad: +${fmt(x)} ⭐`, 'good'); }
  else if (w.kind === 'gems') { S.gems += w.v; toast(`Glücksrad: +${w.v} 💎`, 'good'); }
  else if (w.kind === 'crop') { const id = bestCropFor(); addItem(id, w.v); toast(`Glücksrad: +${w.v} ${ITEMS.get(id)!.icon}`, 'good'); }
  else if (w.kind === 'coll') { const c = findCollectible(true); if (c) toast(`Glücksrad: Sammelstück ${c.icon} ${c.name}!`, 'good'); }
  sound('coin'); changed();
}

// ── Haustiere ──────────────────────────────────────────────
export const hasShop = () => S.ents.some(e => e.kind === 'shop');
export const hasPet = (id: string) => S.pets.some(p => p.id === id);
export function buyPet(id: string): boolean {
  const p = PETS.find(x => x.id === id)!;
  if (hasPet(id) || p.level > S.level) return false;
  if (!spend(petCost(p))) return false;
  S.pets.push({ id, last: 0 });
  toast(`${p.icon} ${p.name} wohnt jetzt auf deinem Hof!`, 'good'); sound('build'); changed(); return true;
}
export function petPet(id: string, at: { x: number; y: number }) {
  const pet = S.pets.find(p => p.id === id); if (!pet) return;
  emit({ t: 'hearts', x: at.x, y: at.y });
  emit({ t: 'animal', id: id === 'dog' ? 'dogbark' : id === 'cat' ? 'catmeow' : 'duck' });
  const t = now();
  if (t - pet.last < 15 * 60000) return;
  pet.last = t;
  if (id === 'dog') { const c = price(S.level, 0.02); earn(c, at); toast(`Bello hat ${fmt(c)} 🪙 ausgebuddelt!`, 'good'); }
  else if (id === 'cat') { const c = findCollectible(true); if (c) toast(`Minka bringt dir ${c.icon} ${c.name}!`, 'good'); }
  else { S.gems += 1; emit({ t: 'float', x: at.x, y: at.y - 0.5, text: '+1 💎', color: '#b388ff' }); toast('Gustav hat ein goldenes Ei gelegt! +1 💎', 'good'); }
  changed();
}

// ── Sammlungen ─────────────────────────────────────────────
export const COLLECTIONS = [
  { id: 'field', name: 'Feldfunde', reward: 6, items: [['horseshoe', 'Hufeisen', '🧲'], ['coin', 'Alte Münze', '🪙'], ['arrow', 'Pfeilspitze', '🔺'], ['ring', 'Goldring', '💍'], ['key', 'Alter Schlüssel', '🗝️']] },
  { id: 'nature', name: 'Naturschätze', reward: 8, items: [['clover', 'Glücksklee', '🍀'], ['feather', 'Fasanenfeder', '🪶'], ['shell', 'Schneckenhaus', '🐚'], ['mushroom', 'Fliegenpilz', '🍄'], ['acorn', 'Goldene Eichel', '🌰']] },
  { id: 'pfalz', name: 'Pfälzer Erbstücke', reward: 10, items: [['dubbe', 'Dubbeglas', '🥛'], ['cork', 'Weinkorken', '🍾'], ['grape', 'Goldtraube', '🍇'], ['map', 'Wanderkarte', '🗺️'], ['castle', 'Burg-Postkarte', '🏰']] },
  { id: 'lake', name: 'Seefunde', reward: 10, items: [['bottle', 'Flaschenpost', '🍶'], ['pearl', 'Perle', '🫧'], ['boot', 'Alter Stiefel', '👢'], ['anchor', 'Mini-Anker', '⚓'], ['crab', 'Flusskrebs', '🦞']] },
  { id: 'sky', name: 'Himmelsfunde', reward: 12, items: [['star', 'Sternschnuppe', '🌠'], ['rainbow', 'Regenbogenstein', '🌈'], ['moon', 'Mondstein', '🌙'], ['kite', 'Drachen', '🪁'], ['cloud', 'Wolkenwatte', '☁️']] },
] as { id: string; name: string; reward: number; items: [string, string, string][] }[];
export function findCollectible(force = false, set?: string) {
  if (!force && Math.random() > 0.025) return null;
  const sets = set ? COLLECTIONS.filter(c => c.id === set) : COLLECTIONS.filter(c => c.id !== 'lake');
  const c = sets[Math.floor(Math.random() * sets.length)];
  const it = c.items[Math.floor(Math.random() * c.items.length)];
  S.coll[c.id] = S.coll[c.id] || {};
  S.coll[c.id][it[0]] = (S.coll[c.id][it[0]] || 0) + 1;
  stat('collect');
  changed();
  return { set: c.id, id: it[0], name: it[1], icon: it[2] };
}
export const collComplete = (id: string) => { const c = COLLECTIONS.find(x => x.id === id)!; return c.items.every(([i]) => (S.coll[id]?.[i] || 0) > 0); };
export function turnInCollection(id: string): boolean {
  if (!collComplete(id)) return false;
  const c = COLLECTIONS.find(x => x.id === id)!;
  for (const [i] of c.items) S.coll[id][i]--;
  S.collDone[id] = (S.collDone[id] || 0) + 1;
  S.gems += c.reward;
  const xp = Math.round(XP_TABLE[S.level] * 0.15);
  addXp(xp);
  toast(`Sammlung „${c.name}“ eingelöst! +${c.reward} 💎 +${fmt(xp)} ⭐`, 'good');
  sound('levelup'); changed(); return true;
}

// ── Angeln ─────────────────────────────────────────────────
export const FISH_LEVEL = 4;
export const BAIT = 'corn';
export interface Catch { kind: 'fish' | 'big' | 'gold' | 'chest' | 'coll' | 'boot'; text: string; icon: string }
export function rollCatch(perfect: boolean): Catch {
  const r = Math.random() - (perfect ? 0.05 : 0);
  stat('fishing');
  if (r < 0.03) { S.gems += 3; addXp(Math.max(5, Math.round(XP_TABLE[S.level] * 0.03))); return { kind: 'gold', text: 'Ein goldener Fisch! +3 💎', icon: '🐠' }; }
  if (r < 0.09) { const c = price(S.level, 0.04); S.coins += c; stat('coins', c); return { kind: 'chest', text: `Eine Schatztruhe! +${fmt(c)} 🪙`, icon: '🧰' }; }
  if (r < 0.19) { const f = findCollectible(true, 'lake'); return { kind: 'coll', text: `Sammelstück: ${f!.icon} ${f!.name}`, icon: f!.icon }; }
  if (r < 0.25) { addXp(2); return { kind: 'boot', text: 'Nur ein alter Stiefel … aber +2 ⭐', icon: '👢' }; }
  const n = perfect || r > 0.85 ? 2 : 1;
  addItem('fish', n); stat('fish', n);
  addXp(ITEMS.get('fish')!.xp * n);
  return { kind: n > 1 ? 'big' : 'fish', text: n > 1 ? `Doppelfang! +2 🐟` : '+1 🐟 Fisch', icon: '🐟' };
}
export function useBait(): boolean {
  if (!has(BAIT)) { toast(`Du brauchst ${ITEMS.get(BAIT)!.icon} ${ITEMS.get(BAIT)!.name} als Köder`, 'bad'); sound('error'); return false; }
  addItem(BAIT, -1); changed(); return true;
}

// ── Lieferkutsche ──────────────────────────────────────────
export const CART_LEVEL = 7;
export function cartState() {
  if (S.level < CART_LEVEL) return null;
  if (!S.cart || (S.cart.back && S.cart.back <= now() && S.cart.req.every(r => r.done))) newCart();
  return S.cart;
}
function newCart() {
  const src = sources().filter(x => x.cls !== 'crop' || S.level < 12);
  const pick = () => src[Math.floor(Math.random() * src.length)];
  const ids: string[] = [];
  let guard = 0;
  while (ids.length < 3 && guard++ < 40) { const p = pick(); if (p && !ids.includes(p.id)) ids.push(p.id); }
  const crops = CROPS.filter(c => c.level <= S.level).sort(() => Math.random() - 0.5);
  for (const c of crops) if (ids.length < 3 && !ids.includes(c.id)) ids.push(c.id);
  while (ids.length < 3) ids.push(ids[0]);
  const req: { id: string; n: number; done: boolean }[] = [];
  for (const id of ids) {
    const it = ITEMS.get(id)!;
    const n = it.kind === 'crop' ? 6 + Math.floor(S.level / 6) : it.kind === 'product' ? 2 + Math.floor(S.level / 30) : 3 + Math.floor(S.level / 15);
    req.push({ id, n, done: false }, { id, n, done: false });
  }
  S.cart = { req, back: 0 };
  changed();
}
export function crateReward(c: { id: string; n: number }) {
  const it = ITEMS.get(c.id)!;
  return { coins: Math.round(it.value * c.n * 1.3), xp: Math.ceil(it.xp * c.n * 1.2) };
}
export function fillCrate(i: number): boolean {
  const cart = S.cart; if (!cart || cart.back) return false;
  const c = cart.req[i];
  if (c.done) return false;
  if (!has(c.id, c.n)) { toast(`Es fehlen noch ${c.n - (S.inv[c.id] || 0)}× ${ITEMS.get(c.id)!.name}`, 'bad'); sound('error'); return false; }
  addItem(c.id, -c.n); c.done = true;
  const r = crateReward(c);
  S.coins += Math.round(r.coins * (1 + beautyBonus())); stat('coins', r.coins); stat('crates');
  addXp(r.xp);
  sound('coin'); changed(); return true;
}
export function cartBonus() { return { gems: 2 + Math.floor(S.level / 20), coins: price(S.level, 0.12) }; }
export function sendCart(): boolean {
  const cart = S.cart; if (!cart || cart.back || !cart.req.every(r => r.done)) return false;
  const b = cartBonus();
  S.gems += b.gems; S.coins += b.coins; stat('carts');
  if (Math.random() < 0.5) findCollectible(true);
  cart.back = now() + 3 * 60000;
  toast(`Die Kutsche ist losgefahren! +${b.gems} 💎 +${fmt(b.coins)} 🪙`, 'good');
  sound('levelup'); changed(); return true;
}

// ── Jahreszeit & Wetter ────────────────────────────────────
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export function season(d = gameDate()): Season {
  const m = d.getMonth();
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}
export const SEASON_NAME: Record<Season, string> = { winter: 'Winter', spring: 'Frühling', summer: 'Sommer', autumn: 'Herbst' };
export type WeatherKind = 'sun' | 'cloud' | 'rain' | 'snow';
export const weather = { kind: 'sun' as WeatherKind, until: Date.now() + 120000, rainbowUntil: 0 };
export const WEATHER_ICON: Record<WeatherKind, string> = { sun: '☀️', cloud: '⛅', rain: '🌧️', snow: '🌨️' };
function updateWeather(t: number) {
  if (t < weather.until) return;
  const prev = weather.kind;
  const r = Math.random();
  const wet: WeatherKind = season() === 'winter' ? (Math.random() < 0.7 ? 'snow' : 'rain') : 'rain';
  const next: WeatherKind = prev === 'rain' || prev === 'snow' ? (r < 0.6 ? 'sun' : 'cloud') : r < 0.55 ? 'sun' : r < 0.75 ? 'cloud' : wet;
  weather.kind = next;
  const dur = next === 'sun' ? 180 + Math.random() * 200 : next === 'cloud' ? 90 + Math.random() * 90 : 70 + Math.random() * 60;
  weather.until = t + dur * 1000;
  if (prev === 'rain' && next !== 'rain') weather.rainbowUntil = t + 35000;
  if (next === 'rain') toast('Es regnet! 🌧️ Pflanzen wachsen jetzt 25 % schneller', 'info');
  if (next === 'snow') toast('Es schneit! ❄️', 'info');
}

// ── Tick ───────────────────────────────────────────────────
let lastTick = now();
export function tick() {
  if (visiting) return;
  const t = now();
  const dt = Math.min(5000, t - lastTick); lastTick = t;
  if (!document.hidden) S.play += dt;
  updateWeather(t);
  if (weather.kind === 'rain' && !document.hidden) {
    const boost = dt * 0.25;
    for (const e of S.ents) if (e.kind === 'plot' && e.crop && e.crop.t1 > t) { e.crop.t1 -= boost; e.crop.t0 -= boost; }
  }
  let any = false;
  S.refill = S.refill.filter(rt => { if (rt <= t) { if (S.orders.length < orderSlots()) newOrder(); any = true; return false; } return true; });
  while (S.orders.length + S.refill.length < orderSlots()) S.refill.push(t + 3000);
  if (any) changed();
}

// Freischaltungen pro Level (für Level-Up-Dialog)
export function unlocksAt(L: number) {
  const out: { icon: string; name: string }[] = [];
  for (const c of CROPS) if (c.level === L) out.push({ icon: c.icon, name: c.name });
  for (const t of TREES) if (t.level === L) out.push({ icon: '🌳', name: t.name });
  for (const a of ANIMALS) if (a.level === L) out.push({ icon: a.animalIcon, name: a.name });
  for (const b of BUILDINGS) {
    if (b.level === L) out.push({ icon: '🏗️', name: b.name });
    for (const r of b.recipes) if (r.level === L && b.level !== L) out.push({ icon: r.icon, name: r.name });
  }
  for (const d of DECOS) if (d.level === L) out.push({ icon: '🌸', name: d.name });
  EXPANSIONS.forEach((e, i) => { if (i > 0 && e.level === L) out.push({ icon: '🗺️', name: `Land ${e.size}×${e.size}` }); });
  return out;
}
