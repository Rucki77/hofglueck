// ─────────────────────────────────────────────────────────────
//  Hofglück – Spieldaten
//  Preise, XP-Kurve und Itemwerte werden aus einem Fortschritts-
//  modell abgeleitet, damit das Spiel ~100 h trägt.
// ─────────────────────────────────────────────────────────────

export type Arch = 'grain' | 'root' | 'tall' | 'bush' | 'leafy' | 'ground' | 'flower' | 'vine' | 'cane' | 'pine' | 'sun';

export interface CropDef {
  id: string; name: string; icon: string; level: number;
  time: number; cost: number; sell: number; xp: number;
  arch: Arch; leaf: string; prod: string;
}
export interface TreeDef {
  id: string; name: string; fruit: string; fruitName: string; icon: string; level: number;
  grow: number; cycle: number; sell: number; yield: number; xp: number;
  canopy: string; fruitColor: string; style: 'round' | 'palm' | 'tall';
}
export interface AnimalDef {
  id: string; name: string; animal: string; animalIcon: string; level: number;
  feed: string; product: string; productName: string; productIcon: string; time: number;
  ground: 'dirt' | 'grass' | 'water' | 'flowers' | 'straw'; shed: string; roof: string;
}
export interface RecipeDef {
  id: string; name: string; icon: string; badge?: string;
  inputs: [string, number][]; time: number; level: number; building: string;
}
export type BStyle = 'mill' | 'bakery' | 'dairy' | 'stall' | 'house' | 'watermill' | 'barn' | 'cellar' | 'pagoda' | 'smokehouse' | 'greenhouse' | 'tower';
export interface BuildingDef {
  id: string; name: string; level: number; style: BStyle; wall: string; roof: string; sign: string;
  w: number; h: number; recipes: RecipeDef[]; event?: string;
}
export interface DecoDef {
  id: string; name: string; level: number; kind: string; w: number; h: number;
  beauty: number; hours: number; gems?: number; color?: string; color2?: string; path?: boolean; event?: string;
}
export interface ItemDef {
  id: string; name: string; icon: string; badge?: string; value: number; xp: number; level: number;
  kind: 'crop' | 'fruit' | 'animal' | 'product';
}

// ── Pflanzen ────────────────────────────────────────────────
const C = (id: string, name: string, icon: string, level: number, time: number, cost: number, sell: number, xp: number, arch: Arch, leaf: string, prod: string): CropDef =>
  ({ id, name, icon, level, time, cost, sell, xp, arch, leaf, prod });

export const CROPS: CropDef[] = [
  C('wheat', 'Weizen', '🌾', 1, 15, 2, 5, 1, 'grain', '#7cb342', '#e9c54a'),
  C('carrot', 'Karotte', '🥕', 2, 30, 4, 10, 1, 'root', '#5d9c3a', '#f08a24'),
  C('corn', 'Mais', '🌽', 3, 45, 6, 15, 2, 'tall', '#6aa84f', '#f6d743'),
  C('potato', 'Kartoffel', '🥔', 4, 60, 8, 20, 2, 'leafy', '#689f38', '#c8a165'),
  C('tomato', 'Tomate', '🍅', 5, 75, 11, 26, 3, 'bush', '#4e8f3a', '#e53935'),
  C('strawberry', 'Erdbeere', '🍓', 7, 50, 14, 27, 3, 'bush', '#3f8f3f', '#ef3b55'),
  C('soy', 'Sojabohne', '🫘', 8, 90, 12, 30, 3, 'leafy', '#8bc34a', '#c5b358'),
  C('cabbage', 'Kohl', '🥬', 9, 100, 15, 35, 4, 'leafy', '#7cb342', '#b9df8f'),
  C('sunflower', 'Sonnenblume', '🌻', 11, 110, 18, 42, 4, 'sun', '#558b2f', '#ffc107'),
  C('pumpkin', 'Kürbis', '🎃', 12, 140, 22, 54, 5, 'ground', '#5d8f2f', '#f57c00'),
  C('cotton', 'Baumwolle', '☁️', 14, 120, 22, 51, 5, 'bush', '#6b8e4e', '#ffffff'),
  C('sugarcane', 'Zuckerrohr', '🎋', 15, 130, 24, 56, 5, 'cane', '#7cb342', '#a5d6a7'),
  C('pepper', 'Paprika', '🫑', 17, 120, 26, 58, 6, 'bush', '#2e7d32', '#7cd34a'),
  C('onion', 'Zwiebel', '🧅', 18, 90, 22, 49, 5, 'root', '#689f38', '#c98bd6'),
  C('eggplant', 'Aubergine', '🍆', 20, 150, 32, 72, 7, 'bush', '#558b2f', '#6a1b9a'),
  C('lavender', 'Lavendel', '🪻', 22, 160, 34, 78, 7, 'flower', '#7a9a6a', '#9575cd'),
  C('rice', 'Reis', '🍚', 24, 170, 36, 84, 8, 'grain', '#7cb342', '#d4e157'),
  C('melon', 'Wassermelone', '🍉', 26, 200, 46, 106, 10, 'ground', '#4caf50', '#2e7d32'),
  C('coffee', 'Kaffeebohne', '🫘', 28, 180, 44, 100, 9, 'bush', '#2e7d32', '#c62828'),
  C('grape', 'Weintraube', '🍇', 30, 220, 56, 128, 12, 'vine', '#558b2f', '#7b1fa2'),
  C('garlic', 'Knoblauch', '🧄', 33, 140, 44, 94, 9, 'root', '#7cb342', '#f5f5f5'),
  C('cocoa', 'Kakao', '🟤', 36, 240, 66, 150, 14, 'bush', '#33691e', '#a1887f'),
  C('tea', 'Teeblätter', '🍃', 39, 200, 58, 132, 12, 'leafy', '#2e7d32', '#66bb6a'),
  C('rose', 'Rose', '🌹', 42, 220, 66, 148, 14, 'flower', '#33691e', '#e91e63'),
  C('pineapple', 'Ananas', '🍍', 45, 260, 80, 178, 17, 'pine', '#5a8f3d', '#fbc02d'),
  C('vanilla', 'Vanille', '🌼', 48, 280, 88, 196, 18, 'vine', '#689f38', '#fff59d'),
  C('hop', 'Hopfen', '🌿', 52, 240, 82, 182, 17, 'vine', '#7cb342', '#c5e1a5'),
  C('chili', 'Chili', '🌶️', 56, 220, 86, 188, 18, 'bush', '#388e3c', '#d50000'),
  C('saffron', 'Safran', '🌸', 60, 320, 112, 252, 24, 'flower', '#7cb342', '#ab47bc'),
  C('blueberry', 'Heidelbeere', '🫐', 65, 260, 100, 220, 21, 'bush', '#2e7d32', '#3949ab'),
  C('dragonfruit', 'Drachenfrucht', '🐉', 72, 340, 140, 312, 30, 'pine', '#66bb6a', '#ec407a'),
  C('goldwheat', 'Goldweizen', '✨', 80, 380, 190, 424, 40, 'grain', '#c0ca33', '#ffd54f'),
  C('starfruit', 'Sternfrucht', '⭐', 88, 400, 240, 524, 50, 'bush', '#43a047', '#ffeb3b'),
];

// ── Obstbäume ───────────────────────────────────────────────
const T = (id: string, name: string, fruit: string, fruitName: string, icon: string, level: number, cycle: number, sell: number, xp: number, canopy: string, fruitColor: string, style: TreeDef['style'] = 'round'): TreeDef =>
  ({ id, name, fruit, fruitName, icon, level, grow: Math.round(cycle * 1.4), cycle, sell, yield: 3, xp, canopy, fruitColor, style });

export const TREES: TreeDef[] = [
  T('appletree', 'Apfelbaum', 'apple', 'Apfel', '🍎', 6, 90, 14, 2, '#5aa83c', '#e53935'),
  T('cherrytree', 'Kirschbaum', 'cherry', 'Kirsche', '🍒', 10, 110, 19, 3, '#4f9a3a', '#b71c1c'),
  T('lemontree', 'Zitronenbaum', 'lemon', 'Zitrone', '🍋', 16, 130, 25, 3, '#4caf50', '#fdd835'),
  T('chestnuttree', 'Esskastanie', 'chestnut', 'Keschde', '🌰', 20, 150, 31, 4, '#3f8f35', '#8d5524', 'tall'),
  T('peachtree', 'Pfirsichbaum', 'peach', 'Pfirsich', '🍑', 25, 160, 37, 5, '#66a84a', '#ff9e80'),
  T('orangetree', 'Orangenbaum', 'orange', 'Orange', '🍊', 32, 180, 47, 6, '#3d8b3d', '#fb8c00'),
  T('olivetree', 'Olivenbaum', 'olive', 'Olive', '🫒', 38, 200, 57, 7, '#8a9a5b', '#556b2f'),
  T('peartree', 'Birnbaum', 'pear', 'Birne', '🍐', 44, 210, 67, 8, '#5b9e45', '#c0ca33', 'tall'),
  T('coconutpalm', 'Kokospalme', 'coconut', 'Kokosnuss', '🥥', 51, 240, 81, 10, '#5cb85c', '#795548', 'palm'),
  T('avocadotree', 'Avocadobaum', 'avocado', 'Avocado', '🥑', 58, 250, 97, 11, '#2e7d32', '#558b2f'),
  T('mangotree', 'Mangobaum', 'mango', 'Mango', '🥭', 66, 270, 117, 13, '#388e3c', '#ffa726'),
  T('kiwitree', 'Kiwistrauch', 'kiwi', 'Kiwi', '🥝', 75, 280, 141, 15, '#558b2f', '#8d6e63'),
];

// ── Tiere ───────────────────────────────────────────────────
const A = (id: string, name: string, animal: string, animalIcon: string, level: number, feed: string, product: string, productName: string, productIcon: string, time: number, ground: AnimalDef['ground'], shed: string, roof: string): AnimalDef =>
  ({ id, name, animal, animalIcon, level, feed, product, productName, productIcon, time: Math.max(20, Math.round(time * 0.6)), ground, shed, roof });

export const ANIMALS: AnimalDef[] = [
  A('chicken', 'Hühnerstall', 'Huhn', '🐔', 3, 'wheat', 'egg', 'Ei', '🥚', 40, 'straw', '#c0533a', '#7a3b2e'),
  A('cow', 'Kuhweide', 'Kuh', '🐄', 6, 'corn', 'milk', 'Milch', '🥛', 70, 'grass', '#b23b2b', '#f1ece0'),
  A('pig', 'Schweinestall', 'Schwein', '🐖', 10, 'carrot', 'truffle', 'Trüffel', '🍄', 90, 'dirt', '#a8744a', '#6d4c33'),
  A('sheep', 'Schafweide', 'Schaf', '🐑', 13, 'cabbage', 'wool', 'Wolle', '🧶', 100, 'grass', '#8d6e63', '#455a64'),
  A('bee', 'Bienenhaus', 'Biene', '🐝', 16, 'sunflower', 'honey', 'Honig', '🍯', 110, 'flowers', '#f2c14e', '#a1662f'),
  A('goat', 'Ziegenstall', 'Ziege', '🐐', 23, 'soy', 'goatmilk', 'Ziegenmilch', '🍼', 120, 'dirt', '#9e9d6b', '#5d4037'),
  A('duck', 'Ententeich', 'Ente', '🦆', 29, 'rice', 'feather', 'Feder', '🪶', 140, 'water', '#e0d6c2', '#5b7c99'),
  A('alpaca', 'Alpakagehege', 'Alpaka', '🦙', 37, 'cabbage', 'alpacawool', 'Alpakawolle', '🦙', 145, 'grass', '#d7b98e', '#8e5d3c'),
  A('fish', 'Fischteich', 'Fisch', '🐟', 44, 'soy', 'fish', 'Fisch', '🐟', 150, 'water', '#6d8b74', '#3e5c4a'),
  A('rabbit', 'Kaninchenstall', 'Kaninchen', '🐇', 50, 'carrot', 'angora', 'Angorawolle', '🤍', 160, 'grass', '#c9a27e', '#b85c38'),
  A('quail', 'Wachtelhof', 'Wachtel', '🐦', 57, 'rice', 'quailegg', 'Wachtelei', '🪺', 170, 'straw', '#a1887f', '#4e342e'),
  A('peacock', 'Pfauengarten', 'Pfau', '🦚', 65, 'corn', 'peafeather', 'Pfauenfeder', '🦚', 190, 'flowers', '#4db6ac', '#00695c'),
];

// ── Produktionsgebäude & Rezepte ────────────────────────────
type R = [id: string, name: string, icon: string, badge: string | undefined, inputs: [string, number][], time: number, level: number];
const B = (id: string, name: string, level: number, style: BStyle, wall: string, roof: string, sign: string, recipes: R[]): BuildingDef => ({
  id, name, level, style, wall, roof, sign, w: 2, h: 2,
  // Produktionszeiten bewusst kurz: ~50 % der ursprünglichen Planung, mindestens 15 s
  recipes: recipes.map(([rid, rname, icon, badge, inputs, time, lvl]) => ({ id: rid, name: rname, icon, badge, inputs, time: Math.max(15, Math.round(time * 0.5)), level: Math.max(lvl, level), building: id })),
});

export const BUILDINGS: BuildingDef[] = [
  B('mill', 'Windmühle', 4, 'mill', '#efe2c4', '#8d4b32', '🥣', [
    ['flour', 'Mehl', '🥣', undefined, [['wheat', 3]], 30, 4],
    ['cornmeal', 'Maismehl', '🥣', '🌽', [['corn', 3]], 40, 5],
    ['ricemeal', 'Reismehl', '🥣', '🍚', [['rice', 2]], 60, 24],
  ]),
  B('bakery', 'Bäckerei', 6, 'bakery', '#f3d9a4', '#b5452f', '🍞', [
    ['bread', 'Brot', '🍞', undefined, [['flour', 2]], 45, 6],
    ['cornbread', 'Maisbrot', '🫓', undefined, [['cornmeal', 2], ['egg', 1]], 60, 7],
    ['pretzel', 'Brezel', '🥨', undefined, [['flour', 2], ['butter', 1]], 70, 9],
    ['pizza', 'Pizza', '🍕', undefined, [['flour', 2], ['tomato', 2], ['cheese', 1]], 100, 12],
    ['cookies', 'Kekse', '🍪', undefined, [['flour', 2], ['egg', 1], ['sugar', 1]], 75, 15],
    ['croissant', 'Croissant', '🥐', undefined, [['flour', 2], ['butter', 2], ['egg', 1]], 90, 19],
    ['baguette', 'Baguette', '🥖', undefined, [['flour', 3]], 80, 24],
    ['ricecake', 'Reiskuchen', '🍘', undefined, [['ricemeal', 2], ['sugar', 1]], 90, 25],
  ]),
  B('dairy', 'Molkerei', 8, 'dairy', '#f4f1ea', '#3f6fa3', '🧀', [
    ['butter', 'Butter', '🧈', undefined, [['milk', 2]], 40, 8],
    ['cheese', 'Käse', '🧀', undefined, [['milk', 3]], 70, 9],
    ['cream', 'Sahne', '🍶', undefined, [['milk', 2]], 50, 11],
    ['yogurt', 'Erdbeerjoghurt', '🍧', undefined, [['milk', 2], ['strawberry', 2]], 60, 13],
    ['goatcheese', 'Ziegenkäse', '🫕', undefined, [['goatmilk', 3]], 90, 24],
  ]),
  B('juicer', 'Saftpresse', 12, 'stall', '#f0a35e', '#e8590c', '🧃', [
    ['carrotjuice', 'Karottensaft', '🧃', '🥕', [['carrot', 3]], 40, 12],
    ['applejuice', 'Apfelsaft', '🧃', '🍎', [['apple', 3]], 50, 12],
    ['tomatojuice', 'Tomatensaft', '🧃', '🍅', [['tomato', 3]], 50, 13],
    ['smoothie', 'Erdbeersmoothie', '🥤', '🍓', [['strawberry', 2], ['milk', 1]], 60, 14],
    ['cherryjuice', 'Kirschsaft', '🧃', '🍒', [['cherry', 3]], 60, 17],
    ['orangejuice', 'Orangensaft', '🧃', '🍊', [['orange', 3]], 70, 32],
  ]),
  B('sugarmill', 'Zuckermühle', 15, 'watermill', '#d9c7a7', '#5d6d7e', '🍬', [
    ['sugar', 'Zucker', '🍬', undefined, [['sugarcane', 2]], 50, 15],
    ['syrup', 'Sirup', '🫗', undefined, [['sugarcane', 3]], 70, 20],
  ]),
  B('jamkitchen', 'Marmeladenküche', 18, 'house', '#f7d7d0', '#c2185b', '🫙', [
    ['strawberryjam', 'Erdbeermarmelade', '🫙', '🍓', [['strawberry', 3], ['sugar', 1]], 70, 18],
    ['cherryjam', 'Kirschmarmelade', '🫙', '🍒', [['cherry', 3], ['sugar', 1]], 80, 19],
    ['peachjam', 'Pfirsichmarmelade', '🫙', '🍑', [['peach', 3], ['sugar', 1]], 90, 26],
    ['orangejam', 'Orangenmarmelade', '🫙', '🍊', [['orange', 3], ['sugar', 1]], 100, 33],
    ['chestnutpaste', 'Maronencreme', '🫙', '🌰', [['chestnut', 3], ['sugar', 1]], 100, 21],
  ]),
  B('weaver', 'Weberei', 19, 'house', '#d8e2dc', '#6c5b7b', '🧵', [
    ['fabric', 'Stoff', '🧵', undefined, [['cotton', 3]], 60, 19],
    ['sweater', 'Pullover', '🧥', undefined, [['wool', 3]], 90, 20],
    ['scarf', 'Schal', '🧣', undefined, [['wool', 2], ['fabric', 1]], 80, 21],
    ['duvet', 'Federbett', '🛌', undefined, [['feather', 3], ['fabric', 2]], 140, 30],
    ['alpacacoat', 'Alpakamantel', '🧥', '🦙', [['alpacawool', 3], ['fabric', 1]], 160, 38],
    ['angorasweater', 'Angorapulli', '👚', undefined, [['angora', 3]], 150, 51],
  ]),
  B('confectionery', 'Konditorei', 21, 'bakery', '#fbd3e0', '#8e3b5b', '🍰', [
    ['cake', 'Kuchen', '🍰', undefined, [['flour', 2], ['egg', 2], ['sugar', 1]], 100, 21],
    ['pumpkinpie', 'Kürbiskuchen', '🥧', undefined, [['pumpkin', 2], ['flour', 1], ['egg', 1]], 110, 22],
    ['strawberrycake', 'Erdbeertorte', '🎂', undefined, [['flour', 2], ['cream', 1], ['strawberry', 3]], 140, 23],
    ['cupcake', 'Cupcake', '🧁', undefined, [['flour', 1], ['butter', 1], ['sugar', 1]], 80, 25],
    ['honeycake', 'Honigkuchen', '🥮', undefined, [['honey', 2], ['flour', 2]], 120, 27],
    ['donut', 'Donut', '🍩', undefined, [['flour', 2], ['sugar', 2], ['butter', 1]], 100, 29],
  ]),
  B('chandlery', 'Kerzenzieherei', 25, 'house', '#efe6c8', '#7b5e3b', '🕯️', [
    ['candle', 'Kerze', '🕯️', undefined, [['honey', 2]], 70, 25],
    ['soap', 'Lavendelseife', '🧼', undefined, [['lavender', 3], ['goatmilk', 1]], 90, 26],
    ['scentcandle', 'Duftkerze', '🕯️', '🪻', [['honey', 2], ['lavender', 2]], 110, 28],
  ]),
  B('kitchen', 'Landküche', 27, 'house', '#f1e3c8', '#2e7d32', '🍲', [
    ['fries', 'Pommes', '🍟', undefined, [['potato', 3]], 50, 27],
    ['soup', 'Gemüsesuppe', '🍲', undefined, [['carrot', 2], ['potato', 2], ['onion', 1]], 90, 28],
    ['salad', 'Salat', '🥗', undefined, [['cabbage', 2], ['tomato', 2], ['pepper', 1]], 80, 29],
    ['popcorn', 'Popcorn', '🍿', undefined, [['corn', 3], ['butter', 1]], 60, 30],
    ['ratatouille', 'Ratatouille', '🥘', undefined, [['eggplant', 2], ['pepper', 2], ['tomato', 2]], 130, 31],
    ['sandwich', 'Sandwich', '🥪', undefined, [['bread', 1], ['cheese', 1], ['tomato', 1]], 90, 33],
    ['garlicbread', 'Knoblauchbrot', '🥖', '🧄', [['baguette', 1], ['garlic', 2], ['butter', 1]], 100, 34],
  ]),
  B('winery', 'Weinkeller', 31, 'cellar', '#cfc4b0', '#7b1f3a', '🍷', [
    ['grapejuice', 'Traubensaft', '🧃', '🍇', [['grape', 3]], 70, 31],
    ['wine', 'Pfälzer Wein', '🍷', undefined, [['grape', 4]], 180, 32],
    ['sparkling', 'Winzersekt', '🥂', undefined, [['grape', 4], ['sugar', 1]], 240, 40],
    ['mulledwine', 'Glühwein', '🍷', '🍊', [['wine', 1], ['orange', 1], ['sugar', 1]], 150, 42],
  ]),
  B('roastery', 'Rösterei', 34, 'house', '#d7b899', '#4e342e', '☕', [
    ['coffeedrink', 'Kaffee', '☕', undefined, [['coffee', 3]], 80, 34],
    ['chocolate', 'Schokolade', '🍫', undefined, [['cocoa', 2], ['sugar', 1], ['milk', 1]], 120, 36],
    ['hotchoc', 'Heiße Schokolade', '☕', '🍫', [['chocolate', 1], ['milk', 2]], 100, 37],
    ['cappuccino', 'Cappuccino', '☕', '🥛', [['coffeedrink', 1], ['cream', 1]], 90, 39],
  ]),
  B('teahouse', 'Teehaus', 39, 'pagoda', '#f3e5c0', '#b23a48', '🍵', [
    ['greentea', 'Grüner Tee', '🍵', undefined, [['tea', 3]], 70, 39],
    ['icedtea', 'Eistee', '🧋', undefined, [['tea', 2], ['sugar', 1], ['lemon', 1]], 90, 40],
    ['rosetea', 'Rosentee', '🍵', '🌹', [['tea', 2], ['rose', 2]], 110, 42],
  ]),
  B('smokehouse', 'Fischräucherei', 44, 'smokehouse', '#8d8172', '#3e3a36', '🐟', [
    ['sushi', 'Sushi', '🍣', undefined, [['fish', 1], ['rice', 2]], 100, 45],
    ['fishroll', 'Fischbrötchen', '🥙', undefined, [['bread', 1], ['fish', 1], ['onion', 1]], 110, 46],
    ['fishsoup', 'Fischsuppe', '🍜', undefined, [['fish', 2], ['potato', 1], ['onion', 1]], 130, 47],
  ]),
  B('perfumery', 'Parfümerie', 46, 'greenhouse', '#e8d9f1', '#7e57c2', '🧴', [
    ['roseoil', 'Rosenöl', '🧴', '🌹', [['rose', 3]], 120, 46],
    ['lavenderoil', 'Lavendelöl', '🧴', '🪻', [['lavender', 3]], 110, 46],
    ['perfume', 'Parfüm', '🧴', '✨', [['roseoil', 1], ['lavenderoil', 1]], 200, 48],
    ['saffronoil', 'Safranessenz', '🧴', '🌸', [['saffron', 2], ['olive', 2]], 220, 61],
  ]),
  B('brewery', 'Brauerei', 53, 'barn', '#b07a4a', '#5d4037', '🍺', [
    ['beer', 'Bier', '🍺', undefined, [['hop', 3], ['wheat', 3]], 180, 53],
    ['radler', 'Radler', '🍻', undefined, [['beer', 1], ['lemon', 2], ['sugar', 1]], 120, 55],
    ['chilisauce', 'Chilisoße', '🌶️', '🫙', [['chili', 3], ['tomato', 2]], 140, 56],
  ]),
  B('icecream', 'Eisdiele', 58, 'stall', '#ffd1dc', '#8fd3c7', '🍨', [
    ['vanillaice', 'Vanilleeis', '🍨', undefined, [['cream', 1], ['vanilla', 2], ['sugar', 1]], 120, 58],
    ['strawberryice', 'Erdbeereis', '🍦', '🍓', [['cream', 1], ['strawberry', 3], ['sugar', 1]], 120, 59],
    ['chocoice', 'Schokoeis', '🍦', '🍫', [['cream', 1], ['chocolate', 1]], 130, 60],
    ['sundae', 'Eisbecher', '🍨', '🍒', [['vanillaice', 1], ['cherry', 3], ['cream', 1]], 160, 62],
    ['blueberryice', 'Heidelbeereis', '🍦', '🫐', [['cream', 1], ['blueberry', 3], ['sugar', 1]], 150, 66],
  ]),
  B('tailor', 'Schneiderei', 63, 'house', '#cfe8e3', '#00796b', '👗', [
    ['dress', 'Kleid', '👗', undefined, [['fabric', 3], ['feather', 1]], 200, 63],
    ['hat', 'Sonnenhut', '👒', undefined, [['fabric', 2], ['feather', 2]], 180, 64],
    ['suit', 'Anzug', '👔', undefined, [['fabric', 3], ['wool', 2]], 220, 66],
    ['peacockhat', 'Pfauenhut', '👒', '🦚', [['hat', 1], ['peafeather', 2]], 240, 67],
  ]),
  B('chocolaterie', 'Chocolaterie', 69, 'bakery', '#e9c9a8', '#5d2e1f', '🍫', [
    ['pralines', 'Pralinen', '🍫', '✨', [['chocolate', 2], ['cream', 1], ['chestnut', 1]], 200, 69],
    ['chocostrawberry', 'Schokoerdbeeren', '🍓', '🍫', [['strawberry', 4], ['chocolate', 1]], 160, 70],
    ['truffleprali', 'Trüffelpralinen', '🍫', '🍄', [['chocolate', 2], ['truffle', 1], ['cream', 1]], 220, 71],
  ]),
  B('deli', 'Feinkostladen', 76, 'stall', '#a5d6a7', '#33691e', '🧺', [
    ['giftbasket', 'Präsentkorb', '🧺', undefined, [['wine', 1], ['cheese', 2], ['bread', 1]], 300, 76],
    ['truffleoil', 'Trüffelöl', '🫒', '🍄', [['olive', 3], ['truffle', 2]], 240, 77],
    ['antipasti', 'Antipasti', '🫒', '🍅', [['olive', 2], ['tomato', 2], ['garlic', 1]], 200, 78],
    ['quailplatter', 'Wachtelplatte', '🍳', undefined, [['quailegg', 4], ['goatcheese', 1]], 220, 79],
  ]),
  B('tropicbar', 'Tropenbar', 82, 'pagoda', '#ffe0b2', '#00897b', '🍹', [
    ['pinacolada', 'Piña Colada', '🍹', undefined, [['pineapple', 2], ['coconut', 2], ['cream', 1]], 240, 82],
    ['lassi', 'Mango-Lassi', '🥭', '🥛', [['mango', 2], ['yogurt', 1]], 200, 83],
    ['fruitcocktail', 'Fruchtcocktail', '🍸', undefined, [['mango', 2], ['kiwi', 2], ['orange', 1]], 260, 84],
    ['dragonbowl', 'Drachenbowl', '🥣', '🐉', [['dragonfruit', 3], ['coconut', 1], ['avocado', 1]], 280, 86],
  ]),
  B('manufactory', 'Hofmanufaktur', 88, 'tower', '#f5e6c8', '#c9a227', '👑', [
    ['goldbread', 'Goldbrot', '🍞', '✨', [['goldwheat', 4], ['butter', 1]], 300, 88],
    ['startorte', 'Sternentorte', '🎂', '⭐', [['starfruit', 3], ['cake', 1], ['cream', 2]], 360, 90],
    ['feast', 'Festmahl', '🍽️', undefined, [['giftbasket', 1], ['sparkling', 1], ['pralines', 1]], 400, 94],
  ]),
];

// ── Events (zeitlich begrenzt) ─────────────────────────────
export interface EventDef { id: string; name: string; icon: string; from: [number, number]; to: [number, number]; text: string; building: string; milestones: number[] }
export const EVENTS: EventDef[] = [
  { id: 'xmas', name: 'Weihnachtsmarkt', icon: '🎄', from: [11, 25], to: [1, 6], building: 'xmasstall', milestones: [10, 30, 60, 120, 200],
    text: 'Auf dem Hof duftet es nach Plätzchen! Bau den Weihnachtsmarktstand, backe Leckereien und liefere sie für Extra-Belohnungen.' },
  { id: 'easter', name: 'Osterfest', icon: '🐣', from: [3, 15], to: [4, 25], building: 'easterstall', milestones: [10, 30, 60, 120, 200],
    text: 'Der Osterhase ist da! Färbe Eier, backe Osterkuchen und schmücke deinen Hof.' },
  { id: 'wine', name: 'Pfälzer Weinfest', icon: '🍇', from: [9, 1], to: [10, 31], building: 'winestall', milestones: [10, 30, 60, 120, 200],
    text: 'Weinlese in der Pfalz! Mit Zwiebelkuchen, Federweißem und Grumbeersupp wird gefeiert.' },
];
const EB = (id: string, name: string, ev: string, wall: string, roof: string, sign: string, recipes: R[]): BuildingDef => ({ ...B(id, name, 3, 'stall', wall, roof, sign, recipes), event: ev });
export const EVENT_BUILDINGS: BuildingDef[] = [
  EB('xmasstall', 'Weihnachtsmarktstand', 'xmas', '#8d5a3b', '#c62828', '🎄', [
    ['xmascookies', 'Plätzchen', '🍪', '🎄', [['wheat', 3], ['egg', 1]], 40, 3],
    ['bakedcorn', 'Gebrannte Maiskolben', '🌽', '🔥', [['corn', 3]], 45, 3],
    ['stollen', 'Christstollen', '🍞', '❄️', [['flour', 2], ['butter', 1], ['egg', 1]], 90, 8],
    ['bakedapple', 'Bratapfel', '🍎', '🔥', [['apple', 2], ['sugar', 1]], 70, 15],
    ['gingerbread', 'Lebkuchenherz', '🍪', '❤️', [['flour', 2], ['honey', 1]], 90, 16],
    ['kidspunch', 'Kinderpunsch', '🍹', '🎄', [['cherry', 2], ['sugar', 1]], 70, 17],
    ['maroni', 'Heiße Maroni', '🌰', '🔥', [['chestnut', 3]], 60, 20],
  ]),
  EB('easterstall', 'Osterstand', 'easter', '#f8bbd0', '#81c784', '🐣', [
    ['paintedeggs', 'Bunte Eier', '🥚', '🎨', [['egg', 3]], 40, 3],
    ['easterlamb', 'Osterlamm', '🍰', '🐑', [['wheat', 3], ['egg', 2]], 60, 4],
    ['carrotcake', 'Rüblikuchen', '🍰', '🥕', [['carrot', 3], ['flour', 1], ['egg', 1]], 80, 6],
    ['easterbraid', 'Osterzopf', '🥨', '🐣', [['flour', 2], ['butter', 1], ['egg', 1]], 90, 9],
  ]),
  EB('winestall', 'Weinfeststand', 'wine', '#c9a27e', '#7b1f3a', '🍇', [
    ['grumbeersupp', 'Grumbeersupp', '🍲', '🥔', [['potato', 3], ['carrot', 1]], 60, 4],
    ['pfaelzerteller', 'Pfälzer Teller', '🍽️', '🥬', [['potato', 2], ['cabbage', 2], ['bread', 1]], 100, 9],
    ['zwiebelkuchen', 'Zwiebelkuchen', '🥧', '🧅', [['onion', 2], ['flour', 2], ['egg', 1]], 90, 18],
    ['federweisser', 'Federweißer', '🥂', '🍇', [['grape', 3]], 80, 30],
  ]),
];

// ── Dekoration ──────────────────────────────────────────────
const D = (id: string, name: string, level: number, kind: string, beauty: number, hours: number, extra: Partial<DecoDef> = {}): DecoDef =>
  ({ id, name, level, kind, w: 1, h: 1, beauty, hours, ...extra });

export const DECOS: DecoDef[] = [
  D('path_gravel', 'Kiesweg', 2, 'path', 1, 0.004, { path: true, color: '#d8cdb5' }),
  D('path_stone', 'Steinweg', 8, 'path', 2, 0.006, { path: true, color: '#b9b4ab' }),
  D('path_wood', 'Holzsteg', 18, 'path', 2, 0.006, { path: true, color: '#b98a5a' }),
  D('path_brick', 'Ziegelweg', 34, 'path', 3, 0.006, { path: true, color: '#c46b4f' }),
  D('fence_wood', 'Holzzaun', 2, 'fence', 2, 0.01, { color: '#a87b4f' }),
  D('flowers_red', 'Blumenbeet Rot', 3, 'flowerbed', 6, 0.03, { color: '#e53950' }),
  D('flowers_yellow', 'Blumenbeet Gelb', 4, 'flowerbed', 6, 0.03, { color: '#fdd835' }),
  D('haybale', 'Heuballen', 3, 'haybale', 4, 0.02),
  D('bush_round', 'Buchsbaum', 5, 'shrub', 7, 0.04, { color: '#4f9a3a' }),
  D('scarecrow', 'Vogelscheuche', 5, 'scarecrow', 12, 0.08),
  D('flowers_blue', 'Blumenbeet Blau', 6, 'flowerbed', 7, 0.035, { color: '#5c8df6' }),
  D('bench', 'Gartenbank', 7, 'bench', 10, 0.06),
  D('hedge', 'Hecke', 8, 'hedge', 5, 0.03, { color: '#3f8a32' }),
  D('lantern', 'Laterne', 9, 'lantern', 12, 0.08),
  D('tree_oak', 'Eiche', 9, 'oak', 14, 0.09, { color: '#4d8f2f' }),
  D('well', 'Brunnen', 10, 'well', 22, 0.15),
  D('flowers_pink', 'Blumenbeet Rosa', 11, 'flowerbed', 8, 0.04, { color: '#f48fb1' }),
  D('birdhouse', 'Vogelhaus', 12, 'birdhouse', 14, 0.09),
  D('tree_birch', 'Birke', 13, 'birch', 15, 0.1),
  D('gnome', 'Gartenzwerg', 14, 'gnome', 16, 0.1),
  D('fence_white', 'Weißer Zaun', 15, 'fence', 3, 0.015, { color: '#f4f1ea' }),
  D('barrel', 'Weinfass', 16, 'barrel', 14, 0.09),
  D('tree_pine', 'Tanne', 17, 'pine', 16, 0.1),
  D('wheelbarrow', 'Schubkarre', 18, 'wheelbarrow', 18, 0.12),
  D('tulips', 'Tulpenfeld', 19, 'tulips', 20, 0.13),
  D('picnic', 'Picknicktisch', 21, 'picnic', 24, 0.16),
  D('fountain', 'Springbrunnen', 23, 'fountain', 45, 0.35, { w: 2, h: 2 }),
  D('tree_sakura', 'Kirschblüte', 25, 'sakura', 30, 0.2),
  D('swing', 'Schaukel', 27, 'swing', 32, 0.22),
  D('stonewall', 'Trockenmauer', 28, 'stonewall', 5, 0.03),
  D('rosearch', 'Rosenbogen', 30, 'rosearch', 36, 0.25),
  D('pond', 'Gartenteich', 33, 'pond', 60, 0.45, { w: 2, h: 2 }),
  D('statue', 'Steinstatue', 36, 'statue', 50, 0.35),
  D('gazebo', 'Pavillon', 40, 'gazebo', 90, 0.7, { w: 2, h: 2 }),
  D('windwheel', 'Windrad', 43, 'windwheel', 55, 0.4),
  D('tree_willow', 'Trauerweide', 47, 'willow', 60, 0.42),
  D('lavenderbed', 'Lavendelbeet', 50, 'flowerbed', 30, 0.2, { color: '#9575cd' }),
  D('beehives', 'Bienenkästen', 54, 'hives', 55, 0.4),
  D('weinberghaus', 'Wingertshäusel', 60, 'wingert', 120, 0.9, { w: 2, h: 2 }),
  D('lighthouse', 'Mini-Leuchtturm', 68, 'lighthouse', 110, 0.8),
  D('hotairballoon', 'Heißluftballon', 75, 'balloon', 150, 1.1, { w: 2, h: 2 }),
  D('goldstatue', 'Goldene Statue', 30, 'goldstatue', 150, 0, { gems: 25 }),
  D('rainbowbed', 'Regenbogenbeet', 20, 'rainbow', 80, 0, { gems: 12 }),
  D('unicorn', 'Einhorn-Brunnen', 50, 'unicornfountain', 260, 0, { gems: 40, w: 2, h: 2 }),
  // Event-Deko
  D('snowman', 'Schneemann', 1, 'snowman', 15, 0.05, { event: 'xmas' }),
  D('xmastree', 'Weihnachtsbaum', 1, 'xmastree', 25, 0.1, { event: 'xmas' }),
  D('gifts', 'Geschenkestapel', 1, 'gifts', 12, 0.05, { event: 'xmas' }),
  D('sleigh', 'Rentierschlitten', 5, 'sleigh', 45, 0.3, { event: 'xmas', w: 2, h: 2 }),
  D('xmasstar', 'Goldener Stern', 1, 'xmasstar', 60, 0, { event: 'xmas', gems: 8 }),
  D('easterbunny', 'Osterhase', 1, 'easterbunny', 18, 0.06, { event: 'easter' }),
  D('eggtree', 'Ostereierbaum', 1, 'eggtree', 25, 0.1, { event: 'easter' }),
  D('easterbasket', 'Osterkorb', 1, 'easterbasket', 12, 0.05, { event: 'easter' }),
  D('dubbetable', 'Dubbeglas-Tisch', 1, 'dubbetable', 20, 0.08, { event: 'wine' }),
  D('winearbor', 'Weinlaube', 5, 'winearbor', 40, 0.25, { event: 'wine' }),
  D('festtent', 'Festzelt', 8, 'festtent', 70, 0.45, { event: 'wine', w: 2, h: 2 }),
];

// ── Landerweiterungen ───────────────────────────────────────
export const MAP = 40;
export const EXPANSIONS: { size: number; level: number }[] = [
  { size: 12, level: 1 }, { size: 14, level: 5 }, { size: 16, level: 9 }, { size: 18, level: 14 },
  { size: 20, level: 19 }, { size: 22, level: 25 }, { size: 24, level: 31 }, { size: 26, level: 38 },
  { size: 28, level: 45 }, { size: 30, level: 52 }, { size: 32, level: 60 }, { size: 34, level: 68 },
  { size: 36, level: 76 }, { size: 38, level: 85 }, { size: 40, level: 94 },
];

// ── Fortschrittsmodell ──────────────────────────────────────
// Modell eines aktiven Spielers: so viele Felder, wie er beackern kann,
// ~0,9 s Bedienzeit pro Feld und Zyklus, plus Produktion/Aufträge.
export const plotsAt = (L: number) => Math.min(10 + 2 * L, 170);
const CLICK = 0.9;
const EFF = 0.75; // konservativ: auch sehr effiziente Spieler brauchen ~100 h

function bestCropRate(L: number, key: 'xp' | 'coin') {
  const P = plotsAt(L);
  let best = 0;
  for (const c of CROPS) {
    if (c.level > L) continue;
    const per = key === 'xp' ? c.xp : c.sell - c.cost;
    const r = (P * per * 3600) / Math.max(c.time, CLICK * P);
    if (r > best) best = r;
  }
  return best;
}
export const coinRate = (L: number) => bestCropRate(L, 'coin') * 1.5 * EFF;
const xpRate = (L: number) => bestCropRate(L, 'xp') * 2.0 * EFF;

export const MAX_LEVEL = 150;
const hoursTo = (L: number) => 100 * Math.pow((L - 1) / 99, 1.7);
function nice(n: number) {
  if (n < 50) return Math.max(1, Math.round(n));
  const mag = Math.pow(10, Math.floor(Math.log10(n)) - 1);
  return Math.round(n / mag) * mag;
}
export const XP_TABLE: number[] = []; // XP_TABLE[L] = XP von Level L nach L+1
for (let L = 1; L <= MAX_LEVEL; L++) {
  if (L < 100) XP_TABLE[L] = nice(xpRate(L) * (hoursTo(L + 1) - hoursTo(L)));
  else XP_TABLE[L] = nice(XP_TABLE[99] * Math.pow(1.04, L - 99));
}
export const price = (L: number, hours: number) => nice(Math.max(10, coinRate(Math.max(1, L)) * hours));

// ── Registries & abgeleitete Werte ──────────────────────────
export const cropById = new Map(CROPS.map(c => [c.id, c]));
export const treeById = new Map(TREES.map(t => [t.id, t]));
export const animalById = new Map(ANIMALS.map(a => [a.id, a]));
export const buildingById = new Map(BUILDINGS.map(b => [b.id, b]));
export const decoById = new Map(DECOS.map(d => [d.id, d]));
export const ALL_BUILDINGS = [...BUILDINGS, ...EVENT_BUILDINGS];
for (const b of EVENT_BUILDINGS) buildingById.set(b.id, b);
export const recipeById = new Map<string, RecipeDef>();
for (const b of ALL_BUILDINGS) for (const r of b.recipes) recipeById.set(r.id, r);

export const ITEMS = new Map<string, ItemDef>();
for (const c of CROPS) ITEMS.set(c.id, { id: c.id, name: c.name, icon: c.icon, value: c.sell, xp: c.xp, level: c.level, kind: 'crop' });
for (const t of TREES) ITEMS.set(t.fruit, { id: t.fruit, name: t.fruitName, icon: t.icon, value: t.sell, xp: t.xp, level: t.level, kind: 'fruit' });
for (const a of ANIMALS) {
  const feed = ITEMS.get(a.feed)!;
  const v = Math.round(feed.value * 1.7 + a.time / 10);
  ITEMS.set(a.product, { id: a.product, name: a.productName, icon: a.productIcon, value: v, xp: Math.max(1, Math.round(v / 9)), level: a.level, kind: 'animal' });
}
function resolve(id: string): ItemDef {
  const have = ITEMS.get(id);
  if (have) return have;
  const r = recipeById.get(id);
  if (!r) throw new Error('Unbekanntes Item ' + id);
  let sum = 0, lvl = r.level;
  for (const [inp, n] of r.inputs) { const it = resolve(inp); sum += it.value * n; lvl = Math.max(lvl, it.level); }
  const v = Math.round(sum * 1.25 + r.time / 6);
  r.level = lvl;
  const item: ItemDef = { id, name: r.name, icon: r.icon, badge: r.badge, value: v, xp: Math.max(1, Math.round(v * 0.05 + r.time / 30)), level: lvl, kind: 'product' };
  ITEMS.set(id, item);
  return item;
}
for (const r of recipeById.values()) resolve(r.id);

// Preise
export const buildingCost = (b: BuildingDef) => price(b.level, b.event ? 0.15 : 0.35);
export const buildingUpgradeCost = (b: BuildingDef, lvl: number) => price(b.level + lvl * 4, 0.25 * lvl);
export const penCost = (a: AnimalDef) => price(a.level, 0.3);
export const animalCost = (a: AnimalDef, count: number) => price(a.level + count * 2, 0.05 * count);
export const treeCost = (t: TreeDef) => price(t.level, 0.05);
export const decoCost = (d: DecoDef) => (d.gems ? 0 : price(d.level, d.hours));
export const expansionCost = (i: number) => price(EXPANSIONS[i].level, 1.0);
export const MAX_ANIMALS = 8;
export const MAX_BUILDING_LEVEL = 5;
export const sellPrice = (id: string) => Math.max(1, Math.round(ITEMS.get(id)!.value * 0.8));

export const FARMHOUSE = { id: 'farmhouse', name: 'Bauernhaus', w: 3, h: 3 };

// ── Haustiere ───────────────────────────────────────────────
export const PETS = [
  { id: 'dog', name: 'Hofhund Bello', icon: '🐕', level: 5, hours: 0.15, perk: 'buddelt ab und zu Münzen aus' },
  { id: 'cat', name: 'Katze Minka', icon: '🐈', level: 8, hours: 0.15, perk: 'bringt manchmal Sammelstücke' },
  { id: 'goose', name: 'Gans Gustav', icon: '🪿', level: 14, hours: 0.15, perk: 'legt ab und zu goldene Eier (💎)' },
];
export const petCost = (p: typeof PETS[number]) => price(p.level, p.hours);

// Event aktiv? (Monat/Tag, auch über den Jahreswechsel)
export function eventActive(e: EventDef, d = gameDate()) {
  const v = (d.getMonth() + 1) * 100 + d.getDate();
  const f = e.from[0] * 100 + e.from[1], t = e.to[0] * 100 + e.to[1];
  return f <= t ? v >= f && v <= t : v >= f || v <= t;
}
export function gameDate() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('date') : null;
  return q ? new Date(q + 'T12:00:00') : new Date();
}
export const activeEvent = () => EVENTS.find(e => eventActive(e)) || null;

// ── Hofladen ────────────────────────────────────────────────
export const SHOP_LEVEL = 6;
export const shopBuildCost = () => price(SHOP_LEVEL, 0.3);
export type ShelfType = 'regal' | 'kuehl' | 'theke';
export const SHELF_TYPES: Record<ShelfType, { name: string; icon: string; text: string }> = {
  regal: { name: 'Holzregal', icon: '🧺', text: 'Obst & Gemüse' },
  kuehl: { name: 'Kühltheke', icon: '🧊', text: 'Eier, Milch & Milchprodukte' },
  theke: { name: 'Feinkosttheke', icon: '🥐', text: 'Backwaren & Hofprodukte' },
};
// Regale je Ladenstufe (1–5)
export const SHOP_SHELVES: ShelfType[][] = [
  ['regal', 'regal', 'kuehl'],
  ['regal', 'regal', 'kuehl', 'theke', 'regal'],
  ['regal', 'regal', 'kuehl', 'theke', 'regal', 'kuehl', 'theke'],
  ['regal', 'regal', 'kuehl', 'theke', 'regal', 'kuehl', 'theke', 'regal', 'theke'],
  ['regal', 'regal', 'kuehl', 'theke', 'regal', 'kuehl', 'theke', 'regal', 'theke', 'kuehl'],
];
export const SHOP_MAX_LEVEL = 5;
export const shopCapacity = (lvl: number) => 8 + lvl * 3;
export const shopMaxCustomers = (lvl: number) => 3 + lvl;
export const shopUpgradeCost = (lvl: number) => price(SHOP_LEVEL + lvl * 7, 0.45 + lvl * 0.25);
export const SHOP_UPGRADE_LEVEL = [0, 9, 14, 22, 32]; // Spielerlevel für Ladenstufe 2..5 (Index = aktuelle Stufe)
const DAIRY = new Set(['butter', 'cheese', 'cream', 'yogurt', 'goatcheese', 'vanillaice', 'strawberryice', 'chocoice', 'sundae', 'blueberryice']);
export function shelfAccepts(t: ShelfType, id: string) {
  const it = ITEMS.get(id); if (!it) return false;
  if (t === 'regal') return it.kind === 'crop' || it.kind === 'fruit';
  if (t === 'kuehl') return it.kind === 'animal' || DAIRY.has(id);
  return it.kind === 'product' && !DAIRY.has(id);
}
export const shopPrice = (id: string, stars: number) => Math.max(2, Math.round(ITEMS.get(id)!.value * 1.4 * (1 + 0.04 * (stars - 1))));
export interface StaffDef { id: 'cashier' | 'stocker' | 'crier'; name: string; icon: string; text: string; level: number; perLevel: string[] }
export const STAFF: StaffDef[] = [
  { id: 'cashier', name: 'Kassiererin Marie', icon: '👩‍💼', level: 7, text: 'Kassiert selbstständig – dann läuft der Laden auch, während du auf dem Hof bist.', perLevel: ['1 Artikel / 1,8 s', '1 Artikel / 1,2 s', '1 Artikel / 0,8 s'] },
  { id: 'stocker', name: 'Lagerist Paul', icon: '👷', level: 10, text: 'Füllt Regale mit der eingestellten Ware aus deinem Lager nach.', perLevel: ['prüft alle 12 s', 'prüft alle 7 s', 'prüft alle 4 s'] },
  { id: 'crier', name: 'Marktschreier Fritz', icon: '📣', level: 12, text: 'Lockt mehr Kundschaft in den Laden.', perLevel: ['+25 % Kundschaft', '+50 % Kundschaft', '+75 % Kundschaft'] },
];
export const staffHireCost = (st: StaffDef, lvl: number) => price(st.level + lvl * 6, 0.12 * Math.pow(2.2, lvl));
// Erwarteter Ladenumsatz pro Minute (Mischung aus Waren des Levels) – Löhne ≈ 6 % davon je Stufe
export function shopExpectedPerMin(L: number) { let best = 5; for (const c of CROPS) if (c.level <= L) best = c.sell; return best * 1.4 * 0.6 * 5.8 * 1.9; }
export const staffWage = (st: StaffDef, lvl: number, playerLevel: number) => lvl <= 0 ? 0 : Math.max(1, Math.round(shopExpectedPerMin(playerLevel) * 0.06 * lvl * (st.id === 'cashier' ? 1 : 0.8)));
export const SHOP_EXTRAS = [
  { id: 'flowers', name: 'Blumen am Eingang', icon: '💐', level: 6, shop: 1, text: '+10 % Geduld', hours: 0.08 },
  { id: 'radio', name: 'Radio mit Musik', icon: '📻', level: 8, shop: 1, text: '+10 % Geduld', hours: 0.12 },
  { id: 'board', name: 'Werbetafel an der Straße', icon: '🪧', level: 10, shop: 2, text: '+15 % Kundschaft', hours: 0.18 },
  { id: 'coffee', name: 'Kaffee-Ecke', icon: '☕', level: 16, shop: 3, text: '+20 % Geduld', hours: 0.25 },
  { id: 'kids', name: 'Kinderecke', icon: '🧸', level: 24, shop: 4, text: '+1 Kundenplatz, mehr Ruf', hours: 0.35 },
  { id: 'scale', name: 'Digitale Kasse', icon: '💳', level: 30, shop: 5, text: 'Du kassierst 2 Artikel pro Tipp', hours: 0.45 },
];
export const shopExtraCost = (e: typeof SHOP_EXTRAS[number]) => price(e.level, e.hours);
export const REGULARS = [
  { id: 'hilde', name: 'Oma Hilde', face: '👵', favs: ['cake', 'cookies', 'xmascookies', 'bread', 'egg'], look: { body: '#9c27b0', hair: '#e0e0e0', hat: '' } },
  { id: 'kurt', name: 'Bauer Kurt', face: '👨‍🌾', favs: ['bread', 'potato', 'milk', 'cheese'], look: { body: '#4e7d3a', hair: '#6d4c41', hat: '#c9a227' } },
  { id: 'lena', name: 'Lena', face: '👧', favs: ['strawberry', 'smoothie', 'applejuice', 'cherry', 'yogurt'], look: { body: '#ff8a80', hair: '#ffb74d', hat: '' } },
  { id: 'benno', name: 'Pfarrer Benno', face: '👨‍🦳', favs: ['wine', 'grapejuice', 'honey', 'bread'], look: { body: '#37474f', hair: '#bdbdbd', hat: '' } },
  { id: 'becker', name: 'Familie Becker', face: '👨‍👩‍👧', favs: ['milk', 'egg', 'carrot', 'corn', 'butter'], look: { body: '#1e88e5', hair: '#3e2723', hat: '' } },
  { id: 'gertrud', name: 'Tante Gertrud', face: '👩‍🦰', favs: ['honey', 'strawberryjam', 'lavender', 'candle', 'rose'], look: { body: '#ef6c00', hair: '#d84315', hat: '#f8bbd0' } },
];
