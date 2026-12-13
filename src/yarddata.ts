// ─────────────────────────────────────────────────────────────
//  Hofglück – Betriebsgelände (Tycoon): Aufbau je Gebäude
//  Koordinaten im Gelände: 420 × 700 (Hochformat)
// ─────────────────────────────────────────────────────────────
import type { MechId } from './stations';

export interface TItem { icon: string; name: string; sack?: string; box?: boolean; give?: [string, number] }
export const TITEMS: Record<string, TItem> = {
  wheat: { icon: '🌾', name: 'Weizen', give: ['wheat', 1] },
  flourL: { icon: '🥣', name: 'Mehl (lose)' },
  flourS: { icon: '🥣', name: 'Mehlsack', sack: '#efe3c6', give: ['flour', 1] },
  flour: { icon: '🥣', name: 'Mehl', sack: '#efe3c6', give: ['flour', 1] },
  dough: { icon: '🫓', name: 'Teig' },
  bread: { icon: '🍞', name: 'Brot', give: ['bread', 1] },
  breadB: { icon: '🍞', name: 'Brotkorb', box: true, give: ['bread', 3] },
  egg: { icon: '🥚', name: 'Ei', give: ['egg', 1] },
  carton: { icon: '🥚', name: 'Eierkarton', box: true, give: ['egg', 6] },
};

export type NodeKind = 'field' | 'crate' | 'machine' | 'coop' | 'truck';
export interface YNode {
  id: string; kind: NodeKind; name: string; icon: string;
  x: number; y: number; w: number; h: number;         // Mittelpunkt + Größe
  item?: string;                                      // Feld: Pflanze · Kiste: Lagerware
  plots?: number; grow?: number;                      // Feld
  ins?: [string, number][]; out?: string; outN?: number; secs?: number; outCap?: number; par?: number; // Maschine
  style?: 'mill' | 'sacker' | 'kneader' | 'oven' | 'pack' | 'shelf' | 'coop';
  roof?: string;
  accepts?: string[]; cap?: number;                   // LKW
  mg?: MechId; mgp?: Record<string, any>; mgName?: string;
  build?: { cost: number; after?: string; lvl?: number; pad: [number, number] };
  hint?: string;
}
export interface YWorker { id: string; name: string; icon: string; from: string[]; to: string[]; items: string[]; cost: number; after?: string; lvl?: number; pad: [number, number] }
export interface YBelt { id: string; name: string; from: string; to: string; item: string; cost: number; after?: string; lvl?: number; pad: [number, number] }
export interface YardCfg {
  title: string; grass: [string, string]; spawn: [number, number];
  nodes: YNode[]; workers: YWorker[]; belts: YBelt[];
  foreman: { cost: number; after: string; pad: [number, number] };
  extras?: { id: string; name: string; icon: string; cost: number; after?: string; lvl?: number; pad: [number, number]; effect: 'lay' | 'field' }[];
  paths: [number, number][][];
}

export const YARDS: Record<string, YardCfg> = {
  // ── Mühle ────────────────────────────────────────────────
  mill: {
    title: 'Mühlengelände', grass: ['#9ccf6a', '#7cb84c'], spawn: [240, 245],
    paths: [[[110, 150], [140, 330], [210, 480], [330, 620]], [[340, 80], [300, 200], [150, 330]], [[150, 330], [320, 330]]],
    nodes: [
      { id: 'field', kind: 'field', name: 'Weizenfeld', icon: '🌾', item: 'wheat', x: 108, y: 140, w: 184, h: 190, plots: 6, grow: 20, hint: 'Lauf übers Feld zum Ernten' },
      { id: 'crate', kind: 'crate', name: 'Weizen aus dem Lager', icon: '🌾', item: 'wheat', x: 345, y: 82, w: 82, h: 70 },
      { id: 'mill1', kind: 'machine', name: 'Mahlwerk', icon: '⚙️', style: 'mill', roof: '#8d4b32', x: 150, y: 335, w: 128, h: 104, ins: [['wheat', 3]], out: 'flourL', outN: 1, secs: 4, outCap: 12, mg: 'crank', mgp: { style: 'stone', prop: '🌾' }, mgName: 'Selbst mahlen' },
      { id: 'mill2', kind: 'machine', name: 'Zweites Mahlwerk', icon: '⚙️', style: 'mill', roof: '#6d4c41', x: 322, y: 335, w: 128, h: 104, ins: [['wheat', 3]], out: 'flourL', outN: 1, secs: 4, outCap: 12, mg: 'crank', mgp: { style: 'stone', prop: '🌾' }, mgName: 'Selbst mahlen', build: { cost: 0.5, after: 'w_korn', lvl: 2, pad: [322, 335] } },
      { id: 'sacker', kind: 'machine', name: 'Absackstation', icon: '🛍️', style: 'sacker', roof: '#a1764a', x: 200, y: 498, w: 128, h: 86, ins: [['flourL', 1]], out: 'flourS', outN: 1, secs: 1.6, outCap: 16, mg: 'pack', mgp: { box: 'sack', per: 4, item: '🥣' }, mgName: 'Selbst absacken' },
      { id: 'truck', kind: 'truck', name: 'Lieferwagen', icon: '🚚', accepts: ['flourS'], cap: 8, x: 330, y: 632, w: 120, h: 70 },
    ],
    workers: [
      { id: 'w_korn', name: 'Kornträger Hans', icon: '🧑‍🌾', from: ['field', 'crate'], to: ['mill1', 'mill2'], items: ['wheat'], cost: 0.12, after: 'start', pad: [330, 205] },
      { id: 'w_sack', name: 'Sackträger Ben', icon: '👦', from: ['sacker'], to: ['truck'], items: ['flourS'], cost: 0.2, after: 'b_mehl', lvl: 3, pad: [80, 610] },
    ],
    belts: [
      { id: 'b_mehl', name: 'Förderband Mehl', from: 'mill1', to: 'sacker', item: 'flourL', cost: 0.3, after: 'w_korn', lvl: 1, pad: [70, 450] },
      { id: 'b_mehl2', name: 'Förderband 2', from: 'mill2', to: 'sacker', item: 'flourL', cost: 0.3, after: 'mill2', lvl: 3, pad: [350, 450] },
    ],
    extras: [{ id: 'x_field', name: 'Feld düngen', icon: '💩', cost: 0.25, after: 'w_korn', lvl: 2, pad: [215, 70], effect: 'field' }],
    foreman: { cost: 0.8, after: 'w_sack', pad: [205, 640] },
  },
  // ── Bäckerei ─────────────────────────────────────────────
  bakery: {
    title: 'Backstube', grass: ['#e8d3a6', '#d2b884'], spawn: [200, 190],
    paths: [[[80, 90], [120, 300], [300, 300], [300, 470], [120, 520], [330, 630]]],
    nodes: [
      { id: 'crate', kind: 'crate', name: 'Mehl aus dem Lager', icon: '🥣', item: 'flour', x: 80, y: 88, w: 90, h: 76, hint: 'Mehl kommt aus der Mühle' },
      { id: 'kneader', kind: 'machine', name: 'Knetmaschine', icon: '🫓', style: 'kneader', roof: '#90a4ae', x: 120, y: 300, w: 124, h: 96, ins: [['flour', 2]], out: 'dough', outN: 1, secs: 3, outCap: 10, mg: 'scrub', mgp: { obj: '🫓', patch: '#f3e0b5', tool: '👐', board: '#d7b77a' }, mgName: 'Selbst kneten' },
      { id: 'oven1', kind: 'machine', name: 'Backofen', icon: '🔥', style: 'oven', roof: '#b5452f', x: 305, y: 300, w: 124, h: 104, ins: [['dough', 1]], out: 'bread', outN: 1, secs: 5, outCap: 10, mg: 'oven', mgp: { style: 'oven', item: '🍞' }, mgName: 'Selbst backen' },
      { id: 'oven2', kind: 'machine', name: 'Zweiter Ofen', icon: '🔥', style: 'oven', roof: '#8d3a2a', x: 305, y: 455, w: 124, h: 104, ins: [['dough', 1]], out: 'bread', outN: 1, secs: 5, outCap: 10, mg: 'oven', mgp: { style: 'oven', item: '🍞' }, mgName: 'Selbst backen', build: { cost: 0.5, after: 'w_mehl', lvl: 2, pad: [305, 455] } },
      { id: 'shelf', kind: 'machine', name: 'Brotkörbe packen', icon: '🧺', style: 'pack', roof: '#c8974f', x: 110, y: 505, w: 124, h: 86, ins: [['bread', 3]], out: 'breadB', outN: 1, secs: 1.5, outCap: 10, mg: 'pack', mgp: { box: 'basket', per: 3, item: '🍞' }, mgName: 'Selbst packen' },
      { id: 'truck', kind: 'truck', name: 'Lieferwagen', icon: '🚚', accepts: ['breadB'], cap: 6, x: 330, y: 632, w: 120, h: 70 },
    ],
    workers: [
      { id: 'w_mehl', name: 'Mehlträgerin Pia', icon: '👩', from: ['crate'], to: ['kneader'], items: ['flour'], cost: 0.12, after: 'start', pad: [240, 110] },
      { id: 'w_teig', name: 'Geselle Tom', icon: '👨‍🍳', from: ['kneader'], to: ['oven1', 'oven2'], items: ['dough'], cost: 0.18, after: 'w_mehl', lvl: 1, pad: [215, 400] },
      { id: 'w_brot', name: 'Bäckerjunge Otto', icon: '🧑‍🍳', from: ['oven1', 'oven2'], to: ['shelf'], items: ['bread'], cost: 0.2, after: 'w_teig', lvl: 3, pad: [215, 580] },
      { id: 'w_fahr', name: 'Fahrerin Lene', icon: '👩‍🍳', from: ['shelf'], to: ['truck'], items: ['breadB'], cost: 0.25, after: 'w_brot', lvl: 4, pad: [60, 630] },
    ],
    belts: [],
    foreman: { cost: 0.9, after: 'w_fahr', pad: [205, 650] },
  },
  // ── Hühnerstall ──────────────────────────────────────────
  chicken: {
    title: 'Eierhof', grass: ['#a7d77a', '#86c05a'], spawn: [240, 230],
    paths: [[[108, 140], [110, 350], [210, 350]], [[345, 82], [330, 220], [300, 350]], [[300, 360], [330, 470], [120, 560], [330, 630]]],
    nodes: [
      { id: 'field', kind: 'field', name: 'Weizenfeld', icon: '🌾', item: 'wheat', x: 108, y: 128, w: 184, h: 170, plots: 6, grow: 20, hint: 'Lauf übers Feld zum Ernten' },
      { id: 'crate', kind: 'crate', name: 'Weizen aus dem Lager', icon: '🌾', item: 'wheat', x: 345, y: 82, w: 82, h: 70 },
      { id: 'coop', kind: 'coop', name: 'Hühnerauslauf', icon: '🐔', style: 'coop', x: 210, y: 345, w: 300, h: 150, ins: [['wheat', 1]], out: 'egg', outN: 1, secs: 9, outCap: 18, par: 0, mg: 'pick', mgp: { spot: 'nest', bad: ['💩', '🪶'] }, mgName: 'Eier einsammeln', hint: 'Links füttern, rechts Eier holen' },
      { id: 'pack', kind: 'machine', name: 'Packtisch', icon: '📦', style: 'pack', roof: '#a1764a', x: 120, y: 540, w: 124, h: 86, ins: [['egg', 6]], out: 'carton', outN: 1, secs: 1.5, outCap: 10, mg: 'pack', mgp: { box: 'carton', per: 6, item: '🥚' }, mgName: 'Selbst packen' },
      { id: 'truck', kind: 'truck', name: 'Lieferwagen', icon: '🚚', accepts: ['carton'], cap: 6, x: 330, y: 632, w: 120, h: 70 },
    ],
    workers: [
      { id: 'w_futter', name: 'Gerda (Futter)', icon: '👩‍🌾', from: ['field', 'crate'], to: ['coop'], items: ['wheat'], cost: 0.12, after: 'start', pad: [330, 205] },
      { id: 'w_eier', name: 'Fritz (Eier)', icon: '🧑‍🌾', from: ['coop'], to: ['pack'], items: ['egg'], cost: 0.18, after: 'w_futter', lvl: 1, pad: [340, 470] },
      { id: 'w_fahr', name: 'Hannes (Fahrer)', icon: '👨', from: ['pack'], to: ['truck'], items: ['carton'], cost: 0.22, after: 'w_eier', lvl: 3, pad: [60, 640] },
    ],
    belts: [],
    extras: [
      { id: 'x_water', name: 'Wassertränke', icon: '💧', cost: 0.3, after: 'w_futter', lvl: 2, pad: [215, 455], effect: 'lay' },
      { id: 'x_field', name: 'Feld düngen', icon: '💩', cost: 0.25, after: 'w_futter', lvl: 2, pad: [215, 60], effect: 'field' },
    ],
    foreman: { cost: 0.8, after: 'w_fahr', pad: [210, 650] },
  },
};

// Verbesserungen für die eigene Figur und die Maschinen
export const UPGRADES = [
  { id: 'cap', name: 'Tragkraft', icon: '💪', max: 5, desc: (l: number) => `${4 + l * 2} Stück tragen` },
  { id: 'spd', name: 'Laufschuhe', icon: '👟', max: 4, desc: (l: number) => `${Math.round(100 + l * 15)} % Tempo` },
  { id: 'mach', name: 'Maschinen ölen', icon: '🛢️', max: 4, desc: (l: number) => `Maschinen ${Math.round(l * 20)} % schneller` },
  { id: 'crew', name: 'Personal schulen', icon: '🎓', max: 3, desc: (l: number) => `Mitarbeiter tragen ${3 + l * 2}, laufen ${Math.round(100 + l * 20)} %` },
] as const;
export type UpId = typeof UPGRADES[number]['id'];
