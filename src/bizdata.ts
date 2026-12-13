// ─────────────────────────────────────────────────────────────
//  Hofglück – Betriebe: jede Produktionsstätte hat ihre eigene
//  Lieferkette aus vier Arbeitsstationen, eigenes Personal und
//  eigene Maschinen.
// ─────────────────────────────────────────────────────────────
import type { MechId } from './stations';
import { price } from './data';

export interface StationCfg { m: MechId; n: string; i: string; p?: Record<string, any>; w: string; x: string; h?: string }
export interface BizCfg { title: string; stations: StationCfg[] }

const S = (m: MechId, n: string, i: string, w: string, x: string, p: Record<string, any> = {}, h?: string): StationCfg => ({ m, n, i, p, w, x, h });

export const BIZ: Record<string, BizCfg> = {
  // ── Tiere ────────────────────────────────────────────────
  chicken: { title: 'Eierhof', stations: [
    S('pick', 'Nester absuchen', '🪺', 'Gerda|👩‍🌾', 'Legenest-Rinne|🛝', { spot: 'nest', bad: ['💩', '🪶'] }),
    S('sort', 'Eier prüfen', '🔦', 'Fritz|🧑‍🌾', 'Durchleuchter|💡', { mode: 'reject', bad: ['🐣', '🪨', '💩'] }, 'Lass die Eier durchlaufen und tippe Küken, Steinchen und Dreck vom Band.'),
    S('pack', 'Kartons packen', '📦', 'Lotte|👩', 'Packmaschine|🤖', { box: 'carton', per: 6 }),
    S('deliver', 'Zum Lager fahren', '🛒', 'Hannes|👨', 'Elektrokarre|🛺', { veh: '🛒', cap: 6 }),
  ] },
  cow: { title: 'Milchhof', stations: [
    S('milk', 'Melken', '🪣', 'Resi|👩‍🌾', 'Melkmaschine|🤖', { animal: '🐄' }),
    S('heat', 'Milch kühlen', '❄️', 'Toni|🧑‍🌾', 'Kühltank|🧊', { cool: true, vessel: 'pot', color: '#fffdf5', item: '🥛' }),
    S('pour', 'In Flaschen abfüllen', '🍼', 'Liesel|👩', 'Abfüllanlage|⚙️', { cont: 'bottle', color: '#fffdf5' }),
    S('deliver', 'Milchwagen beladen', '🛻', 'Sepp|👨', 'Milchlaster|🚚', { veh: '🛻', cap: 6 }),
  ] },
  pig: { title: 'Trüffelhof', stations: [
    S('scrub', 'Trüffel aufspüren', '🐖', 'Rudi|🧑‍🌾', 'Trüffelhund|🐕', { obj: '$out', patch: '#7a5230', tool: '🐖', bg: ['#c79a6a', '#9a7248'] }, 'Wühl mit dem Schwein die Erde weg, bis der Trüffel frei liegt.'),
    S('sort', 'Trüffel verlesen', '🔍', 'Berta|👩‍🌾', 'Siebtrommel|⚙️', { mode: 'keep', bad: ['🪨', '🌰', '🍂'] }),
    S('pack', 'Ins Körbchen legen', '🧺', 'Kalle|👨', 'Packtisch|🛠️', { box: 'basket', per: 4 }),
    S('deliver', 'Zum Feinkostlager', '🛒', 'Mia|👩', 'Kühltransporter|🚚', { veh: '🛒', cap: 4 }),
  ] },
  sheep: { title: 'Schäferei', stations: [
    S('scrub', 'Schafe scheren', '✂️', 'Jakob|🧑‍🌾', 'Elektroschere|⚡', { obj: '🐑', patch: '#f5f5f5', tool: '✂️', bg: ['#c9e8a8', '#93c66b'] }),
    S('stir', 'Wolle waschen', '🫧', 'Hanne|👩', 'Waschtrog|🛁', { pot: 'tub', color: '#b3e5fc', float: ['$out', '🫧'] }),
    S('crank', 'Wolle spinnen', '🧶', 'Oma Rosi|👵', 'Spinnmaschine|⚙️', { style: 'spin', prop: '☁️' }),
    S('deliver', 'Wollballen tragen', '🛒', 'Paul|👨', 'Wollkarren|🛻', { veh: '🛒', cap: 4 }),
  ] },
  bee: { title: 'Imkerei', stations: [
    S('pick', 'Waben ziehen', '🐝', 'Imker Ernst|🧑‍🌾', 'Wabenrahmen|🪟', { spot: 'hive', bad: ['🐝'] }, 'Tippe die vollen Waben an – aber nicht die Bienen ärgern!'),
    S('crank', 'Honig schleudern', '🌀', 'Lina|👩', 'Elektroschleuder|⚡', { style: 'drum', prop: '🍯', bg: ['#fff3c4', '#f2d17a'] }),
    S('pour', 'Gläser füllen', '🫙', 'Max|👨', 'Abfüllhahn|🚰', { cont: 'jar', color: '#f2a73b' }),
    S('pack', 'Honigkiste packen', '📦', 'Grete|👵', 'Packband|⚙️', { box: 'box', per: 6 }),
  ] },
  goat: { title: 'Ziegenhof', stations: [
    S('pick', 'Ziegen einfangen', '🐐', 'Heidi|👧', 'Gatter|🚧', { item: '🐐', spot: 'dirt', moving: true, bad: ['🐓'] }, 'Die Ziegen laufen herum – tippe sie an, um sie zum Melkstand zu bringen. Das Huhn bleibt draußen!'),
    S('milk', 'Melken', '🪣', 'Peter|🧑‍🌾', 'Melkmaschine|🤖', { animal: '🐐', bg: ['#d9c39a', '#b09468'] }),
    S('pour', 'Fläschchen abfüllen', '🍼', 'Klara|👩', 'Abfüllanlage|⚙️', { cont: 'bottle', color: '#fffaf0' }),
    S('pack', 'Kühlbox packen', '🧊', 'Alm-Öhi|👴', 'Kühlband|❄️', { box: 'cooler', per: 4 }),
  ] },
  duck: { title: 'Federhof', stations: [
    S('catch', 'Federn auffangen', '🪶', 'Anton|🧑‍🌾', 'Federnetz|🕸️', { drift: true, bad: ['🍂', '🐛'], water: true }),
    S('stir', 'Federn waschen', '🫧', 'Frieda|👩', 'Waschtrommel|🌀', { pot: 'tub', color: '#b3e5fc', float: ['$out', '🫧'] }),
    S('heat', 'Federn trocknen', '🔥', 'Willi|👨', 'Trockenofen|♨️', { vessel: 'furnace', item: '$out' }),
    S('pack', 'Kissensäcke stopfen', '🛍️', 'Else|👵', 'Stopfmaschine|🤖', { box: 'sack', per: 5 }),
  ] },
  alpaca: { title: 'Alpakafarm', stations: [
    S('scrub', 'Alpakas bürsten', '🪮', 'Carla|👩', 'Bürstenstation|🧹', { obj: '🦙', patch: '#9c7a54', tool: '🪮', bg: ['#e6d3a8', '#c9a97a'] }),
    S('cut', 'Vlies scheren', '✂️', 'Diego|🧑‍🌾', 'Schermaschine|⚡', { obj: '🦙', tool: '✂️', lines: 3, board: '#d7c49c' }),
    S('crank', 'Garn spinnen', '🧶', 'Rosa|👵', 'Spinnmaschine|⚙️', { style: 'spin', prop: '☁️' }),
    S('deliver', 'Zum Lager bringen', '🛒', 'Pablo|👨', 'Lastenrad|🚲', { veh: '🛒', cap: 4 }),
  ] },
  fish: { title: 'Fischerei', stations: [
    S('pick', 'Fische keschern', '🎣', 'Fischer Hein|🧑‍🌾', 'Reuse|🪤', { spot: 'water', moving: true, bad: ['🥾', '🪼'] }),
    S('cut', 'Fische ausnehmen', '🔪', 'Greta|👩', 'Filetiermaschine|⚙️', { obj: '$out', lines: 2, board: '#cfd8dc' }),
    S('pack', 'Kühlbox mit Eis', '🧊', 'Jan|👨', 'Eismaschine|❄️', { box: 'cooler', per: 4 }),
    S('deliver', 'Fischkarren', '🛒', 'Ole|🧔', 'Kühllaster|🚚', { veh: '🛒', cap: 4 }),
  ] },
  rabbit: { title: 'Angorastall', stations: [
    S('scrub', 'Kaninchen kämmen', '🪮', 'Nele|👧', 'Kämmbank|🪑', { obj: '🐇', patch: '#ffffff', tool: '🪮', bg: ['#c9e8a8', '#93c66b'] }),
    S('rhythm', 'Am Spinnrad', '🧶', 'Oma Käthe|👵', 'Spinnrad mit Pedal|⚙️', { note: '🤍', tool: '🧶', thread: '#fff' }),
    S('pack', 'Wollknäuel einpacken', '🛍️', 'Finn|👦', 'Packtisch|🛠️', { box: 'bag', per: 4 }),
    S('deliver', 'Zum Lager', '🛒', 'Emil|👨', 'Lastenrad|🚲', { veh: '🛒', cap: 4 }),
  ] },
  quail: { title: 'Wachtelhof', stations: [
    S('pick', 'Eier im Gras finden', '🌾', 'Ida|👩‍🌾', 'Legekästen|🪺', { spot: 'grass', small: true, bad: ['🪨', '🐌'] }),
    S('scrub', 'Eier sanft putzen', '🧽', 'Bruno|🧑‍🌾', 'Eierbürste|🪥', { obj: '$out', patch: '#a1887f', tool: '🧽' }),
    S('pack', 'Feinkost-Schachteln', '📦', 'Mathilda|👵', 'Packmaschine|🤖', { box: 'carton', per: 10 }),
    S('deliver', 'Mit dem Rad ausliefern', '🚲', 'Leo|👦', 'Lieferroller|🛵', { veh: '🚲', cap: 5 }),
  ] },
  peacock: { title: 'Pfauengarten', stations: [
    S('catch', 'Federn auffangen', '🦚', 'Gärtner Albert|🧑‍🌾', 'Federnetz|🕸️', { drift: true, bad: ['🍂', '🌿'], bg: ['#d8f3dc', '#a8dd7c'] }),
    S('sort', 'Prachtfedern auswählen', '✨', 'Viktoria|👸', 'Lupe|🔍', { mode: 'keep', bad: ['🪶', '🍂', '🌿'] }),
    S('rhythm', 'Federn binden', '🎀', 'Florian|👨‍🎨', 'Bindetisch|🛠️', { note: '$out', tool: '🎀', bg: ['#e0f2f1', '#a7d8d0'], thread: '#26a69a' }),
    S('deliver', 'Zur Kutsche', '🛺', 'Kutscher Karl|🧔', 'Prunkkutsche|🎠', { veh: '🛺', cap: 3 }),
  ] },
  // ── Gebäude ──────────────────────────────────────────────
  mill: { title: 'Mühlenbetrieb', stations: [
    S('pour', 'Korn in den Trichter', '🌾', 'Knecht Hans|🧑‍🌾', 'Getreideschnecke|🌀', { cont: 'vat', color: '#e9c54a', item: '$main', pitcher: '#d7b77a' }, 'Halte gedrückt, um Korn einzufüllen. Loslassen, wenn der Trichter im grünen Bereich ist.'),
    S('crank', 'Mahlen', '⚙️', 'Müllerin Anna|👩', 'Windrad-Antrieb|🌬️', { style: 'stone' }),
    S('sort', 'Mehl sieben', '🥣', 'Gesell Kurt|👨', 'Rüttelsieb|〰️', { mode: 'reject', bad: ['🪨', '🐛', '🌾'] }),
    S('pack', 'Säcke abfüllen', '🛍️', 'Lehrling Ben|👦', 'Absackmaschine|🤖', { box: 'sack', per: 3 }),
  ] },
  bakery: { title: 'Backstube', stations: [
    S('scrub', 'Teig kneten', '👐', 'Bäckerin Lene|👩‍🍳', 'Knetmaschine|🌀', { obj: '🫓', patch: '#f3e0b5', tool: '👐', board: '#d7b77a' }, 'Knete den Teig: wisch über alle Mehlklumpen.'),
    S('cut', 'Teig teilen & formen', '🔪', 'Geselle Tom|👨‍🍳', 'Teigteiler|⚙️', { obj: '$out', lines: 3 }),
    S('oven', 'Backofen', '🔥', 'Meister Otto|🧑‍🍳', 'Etagenofen|♨️', { style: 'oven' }),
    S('pack', 'Brotkörbe füllen', '🧺', 'Verkäuferin Pia|👩', 'Förderband|⚙️', { box: 'basket', per: 4 }),
  ] },
  dairy: { title: 'Käserei', stations: [
    S('heat', 'Milch erhitzen', '🌡️', 'Senner Franz|🧑‍🌾', 'Dampfkessel|♨️', { vessel: 'pot', color: '#fffdf5', item: '🥛' }),
    S('stir', 'Rühren & dicklegen', '🥄', 'Vroni|👩', 'Rührwerk|⚙️', { pot: 'pot', color: '#fff8dc' }),
    S('crank', 'Butterfass & Presse', '🧈', 'Wastl|👨', 'Pressmaschine|🤖', { style: 'churn', prop: '🥛' }),
    S('ferment', 'Reifekeller', '🧀', 'Kellermeisterin Hedi|👵', 'Klimakeller|❄️', { vessel: 'wheel', item: '$out', alert: '🔄', label: 'Laibe mit 🔄 antippen = wenden', ok: 'Gewendet! 👍' }),
  ] },
  juicer: { title: 'Mosterei', stations: [
    S('scrub', 'Obst waschen', '🧽', 'Lisa|👩', 'Waschanlage|🚿', { obj: '$main', patch: '#8d6e63', tool: '🧽', bg: ['#e1f5fe', '#b3e5fc'] }),
    S('sort', 'Faules aussortieren', '🍂', 'Moritz|👦', 'Sortierband|⚙️', { mode: 'reject', good: ['$main'], bad: ['🪱', '🍂', '🦠'] }),
    S('crank', 'Pressen', '🍎', 'Mostbauer Georg|🧑‍🌾', 'Hydraulikpresse|⚙️', { style: 'press' }),
    S('pour', 'Flaschen füllen', '🧃', 'Tilda|👵', 'Abfüllanlage|🤖', { cont: 'bottle', color: '#ffa726' }),
  ] },
  sugarmill: { title: 'Zuckersiederei', stations: [
    S('cut', 'Zuckerrohr schneiden', '🎋', 'Rohrschneider Ali|🧑‍🌾', 'Häcksler|⚙️', { obj: '🎋', lines: 3 }),
    S('crank', 'Walzen', '⚙️', 'Müller Jupp|👨', 'Wasserrad|🌊', { style: 'wheel', prop: '🎋' }),
    S('stir', 'Sirup einkochen', '🍯', 'Siedemeisterin Ruth|👩', 'Rührkessel|🌀', { pot: 'pot', color: '#d9a441' }),
    S('pack', 'Abpacken', '🛍️', 'Lehrling Nico|👦', 'Tütenmaschine|🤖', { box: 'bag', per: 4 }),
  ] },
  jamkitchen: { title: 'Marmeladenküche', stations: [
    S('sort', 'Früchte verlesen', '🍓', 'Tante Berta|👵', 'Verlesetisch|🪑', { mode: 'keep', good: ['$main'], bad: ['🍂', '🪱', '🪨'] }),
    S('stir', 'Einkochen', '🥘', 'Köchin Marie|👩‍🍳', 'Einkochkessel|♨️', { pot: 'pot', color: '#d84363' }),
    S('pour', 'Gläser füllen', '🫙', 'Sophie|👩', 'Abfüllhahn|🚰', { cont: 'jar', color: '#c2185b' }),
    S('pack', 'Verschließen & einpacken', '🎁', 'Lukas|👦', 'Etikettierer|🏷️', { box: 'gift', per: 6 }),
  ] },
  weaver: { title: 'Weberei', stations: [
    S('crank', 'Spinnen', '🧶', 'Spinnerin Agnes|👵', 'Spinnmaschine|⚙️', { style: 'spin' }),
    S('rhythm', 'Weben', '🪡', 'Weber Konrad|🧔', 'Webstuhl|🧵', { note: '🧵', tool: '🪡', thread: '#9575cd' }),
    S('pour', 'Färben', '🎨', 'Färberin Ilse|👩', 'Färbebottich|🛁', { cont: 'vat', color: '#7e57c2', item: '$out' }),
    S('pack', 'Ballen stapeln', '📦', 'Jonas|👦', 'Wickelmaschine|🌀', { box: 'box', per: 3 }),
  ] },
  confectionery: { title: 'Konditorei', stations: [
    S('stir', 'Teig rühren', '🥣', 'Patissier Pierre|👨‍🍳', 'Rührmaschine|🌀', { pot: 'bowl', color: '#fbe3b8' }),
    S('oven', 'Backen', '🔥', 'Konditorin Clara|👩‍🍳', 'Umluftofen|♨️', { style: 'oven' }),
    S('match', 'Verzieren', '🎨', 'Zuckerbäcker Felix|🧑‍🍳', 'Spritzbeutel-Roboter|🤖', { pool: ['🍓', '🍫', '🍒', '🫐', '✨', '🍬'], cont: '$out', title: 'Verzierung:', done: 'Hübsch! 😍' }),
    S('pack', 'Tortenschachtel', '🎀', 'Lehrling Mia|👧', 'Packstation|🛠️', { box: 'gift', per: 2 }),
  ] },
  chandlery: { title: 'Kerzenzieherei', stations: [
    S('heat', 'Wachs schmelzen', '🕯️', 'Zieher Gustav|👴', 'Wachsofen|♨️', { vessel: 'pot', color: '#fff3c4', item: '🍯' }),
    S('rhythm', 'Kerzen ziehen', '🕯️', 'Martha|👩', 'Tauchkarussell|🎠', { note: '🕯️', tool: '🫙', bg: ['#fff8e1', '#ffe0a3'], thread: '#c9a227' }, 'Tauche die Dochte im Takt ins Wachs: tippen, wenn die Kerze die Linie erreicht.'),
    S('cut', 'Dochte kürzen', '✂️', 'Benno|👨', 'Dochtschere|⚙️', { obj: '$out', tool: '✂️', lines: 2 }),
    S('pack', 'Kerzenkiste', '📦', 'Lena|👧', 'Packtisch|🛠️', { box: 'box', per: 6 }),
  ] },
  kitchen: { title: 'Landküche', stations: [
    S('cut', 'Gemüse schnippeln', '🔪', 'Küchenhilfe Ute|👩', 'Gemüsehobel|⚙️', { obj: '$main', lines: 4 }),
    S('match', 'Nach Rezept kochen', '📜', 'Köchin Hilde|👩‍🍳', 'Rezeptbuch|📖', { pool: ['$in', '🧂', '🌿', '🧄'], cont: '🍲', title: 'Rezept:' }),
    S('stir', 'Abschmecken', '🥄', 'Koch Bruno|👨‍🍳', 'Rührwerk|🌀', { pot: 'pot', color: '#e6a15a' }),
    S('deliver', 'Servieren', '🍽️', 'Kellner Max|🤵', 'Servierwagen|🛒', { veh: '🛒', cap: 4, dest: 'in die Speisekammer' }),
  ] },
  winery: { title: 'Weingut', stations: [
    S('pick', 'Trauben lesen', '🍇', 'Winzerin Kathi|👩‍🌾', 'Lesemaschine|🚜', { spot: 'vine', item: '$main', bad: ['🐝', '🍂'] }),
    S('crank', 'Keltern', '🍷', 'Kellerknecht Ludwig|🧑‍🌾', 'Pneumatische Presse|⚙️', { style: 'press', bg: ['#e8d4e0', '#c9a1b8'] }),
    S('ferment', 'Gärkeller', '🛢️', 'Kellermeister Jakob|🧔', 'Edelstahltank|🧪', { vessel: 'barrel', alert: '🫧', label: 'Blasen antippen = Gärgas ablassen' }),
    S('pour', 'Flaschen abfüllen', '🍾', 'Weinkönigin Lea|👸', 'Abfüllstraße|🤖', { cont: 'bottle', color: '#7b1f3a' }),
  ] },
  roastery: { title: 'Rösterei', stations: [
    S('sort', 'Bohnen verlesen', '🫘', 'Erika|👩', 'Sortierband|⚙️', { mode: 'reject', good: ['$main'], bad: ['🪨', '🍂', '🐛'] }),
    S('oven', 'Rösttrommel', '🔥', 'Röstmeister Enzo|🧑‍🍳', 'Trommelröster|🌀', { style: 'roast', item: '$main', perfect: 'Perfekt geröstet! ✨' }),
    S('crank', 'Mahlen', '⚙️', 'Barista Tim|🧑', 'Elektromühle|⚡', { style: 'grinder', bg: ['#d7b899', '#a1887f'] }),
    S('pack', 'Tüten abpacken', '🛍️', 'Lehrling Mo|👦', 'Tütenmaschine|🤖', { box: 'bag', per: 4 }),
  ] },
  teahouse: { title: 'Teehaus', stations: [
    S('scrub', 'Blätter rollen', '🍃', 'Teemeisterin Mei|👩', 'Rollmaschine|🌀', { obj: '🍃', patch: '#558b2f', tool: '👐', bg: ['#e8f5e9', '#c5e1a5'] }),
    S('oven', 'Ziehen lassen', '⏳', 'Kenji|🧑', 'Teeautomat|⚙️', { style: 'tea', perfect: 'Perfekt gezogen! ✨', burnt: 'Zu bitter! 😖', label: 'Goldener Bereich = perfekt gezogen' }),
    S('pour', 'Aufgießen', '🫖', 'Yuki|👧', 'Samowar|♨️', { cont: 'cup', color: '#9ccc65', pitcher: '#ef9a9a' }),
    S('deliver', 'Servieren', '🍵', 'Kellner Hiro|🤵', 'Servierwagen|🛒', { veh: '🛒', cap: 4 }),
  ] },
  smokehouse: { title: 'Fischräucherei', stations: [
    S('cut', 'Fisch filetieren', '🔪', 'Fischfrau Gesa|👩', 'Filetiermaschine|⚙️', { obj: '🐟', lines: 3, board: '#cfd8dc' }),
    S('heat', 'Feuer schüren', '🔥', 'Räucherknecht Piet|🧔', 'Buchenholz-Ofen|🪵', { vessel: 'smoke', item: '🐟' }),
    S('oven', 'Räuchern', '💨', 'Räuchermeister Jens|🧑‍🍳', 'Räucherkammer|🏭', { style: 'smoke', perfect: 'Goldgelb geräuchert! ✨' }),
    S('pack', 'In Papier wickeln', '🗞️', 'Lütte Marie|👧', 'Wickelmaschine|🤖', { box: 'paper', per: 3 }),
  ] },
  perfumery: { title: 'Parfümerie', stations: [
    S('pick', 'Blüten pflücken', '🌸', 'Gärtnerin Rose|👩‍🌾', 'Blütenernter|✂️', { spot: 'flower', item: '$main', bad: ['🐝', '🐛'] }),
    S('heat', 'Destillieren', '⚗️', 'Alchemist Fabien|🧑‍🔬', 'Destillierkolben|⚗️', { vessel: 'still', narrow: true, bg: ['#ede7f6', '#c5b3e6'] }),
    S('match', 'Duftnoten mischen', '👃', 'Parfümeurin Amélie|👩‍🎨', 'Mischautomat|🤖', { pool: ['$in', '🌹', '🪻', '🍋', '🌸', '🍊'], cont: '🧪', title: 'Duftformel:', done: 'Herrlich! 😌' }),
    S('pour', 'Flakons füllen', '🧴', 'Coco|👩', 'Abfüllanlage|⚙️', { cont: 'bottle', color: '#b39ddb' }),
  ] },
  brewery: { title: 'Brauerei', stations: [
    S('stir', 'Maischen', '🥄', 'Brauer Alois|🧔', 'Rührwerk|🌀', { pot: 'pot', color: '#c79a4a' }),
    S('match', 'Hopfen & Malz geben', '🌿', 'Braumeisterin Vroni|👩', 'Dosieranlage|⚙️', { pool: ['$in', '💧', '🌿', '🍋'], cont: '🛢️', title: 'Sud:', done: 'Prost! 🍻' }),
    S('ferment', 'Gärkeller', '🛢️', 'Kellerbursch Xaver|👨', 'Gärtank|🧪', { vessel: 'barrel', alert: '🫧' }),
    S('pour', 'Zapfen & abfüllen', '🍺', 'Schankwirtin Resi|👩', 'Abfüllstraße|🤖', { cont: 'glass', color: '#f2b631', pitcher: '#c9a227' }),
  ] },
  icecream: { title: 'Eismanufaktur', stations: [
    S('crank', 'Eismaschine', '🍦', 'Gelatiere Luigi|👨‍🍳', 'Elektro-Eismaschine|⚡', { style: 'churn', prop: '🥛', bg: ['#fce4ec', '#f8bbd0'] }),
    S('heat', 'Kühlen', '❄️', 'Gina|👩', 'Schockfroster|🧊', { cool: true, vessel: 'pot', color: '#fff3f6', item: '$out' }),
    S('match', 'Eisbecher nach Wunsch', '🍨', 'Marco|🧑', 'Portionierer|🤖', { pool: ['🍨', '🍓', '🍫', '🍒', '🍪', '🫐'], cont: '$out', title: 'Wunsch:' }),
    S('deliver', 'Servieren', '🛵', 'Toni|👦', 'Eiswagen|🚐', { veh: '🛵', cap: 3, dest: 'zu den Gästen ins Lager' }),
  ] },
  tailor: { title: 'Schneiderei', stations: [
    S('cut', 'Zuschneiden', '✂️', 'Schneiderin Ella|👩', 'Zuschneidetisch|📐', { obj: '🧵', tool: '✂️', lines: 4, board: '#cfe8e3' }),
    S('rhythm', 'Nähen', '🪡', 'Meister Gustav|🧔', 'Nähmaschine|⚙️', { note: '🪡', tool: '🧵', thread: '#00796b', bg: ['#e0f2f1', '#b2dfdb'] }),
    S('scrub', 'Bügeln', '♨️', 'Paula|👩', 'Dampfbügelstation|💨', { obj: '$out', patch: '#b0bec5', tool: '♨️', bg: ['#eceff1', '#cfd8dc'] }),
    S('deliver', 'Kleiderständer', '🛒', 'Laufbursche Fritz|👦', 'Lieferwagen|🚐', { veh: '🛒', cap: 3, dest: 'in den Kleiderschrank' }),
  ] },
  chocolaterie: { title: 'Chocolaterie', stations: [
    S('heat', 'Temperieren', '🌡️', 'Chocolatier Henri|👨‍🍳', 'Temperiermaschine|⚙️', { vessel: 'pot', color: '#6d3b1f', item: '🍫', narrow: true }),
    S('pour', 'In Formen gießen', '🍫', 'Odile|👩', 'Gießmaschine|🤖', { cont: 'mold', color: '#5d2e1f', pitcher: '#8d6e63' }),
    S('match', 'Verzieren', '✨', 'Margot|👩‍🎨', 'Dekorierroboter|🤖', { pool: ['$in', '🍓', '🌰', '✨', '🥥', '🍒'], cont: '$out', title: 'Verzierung:', done: 'Ein Kunstwerk! 🤩' }),
    S('pack', 'Pralinenschachtel', '🎁', 'Lehrling Jules|👦', 'Packstation|🛠️', { box: 'gift', per: 6 }),
  ] },
  deli: { title: 'Feinkostladen', stations: [
    S('sort', 'Waren prüfen', '🔍', 'Feinkosthändler Bernd|👨', 'Qualitätsscanner|📡', { mode: 'keep', good: ['$in'], bad: ['🪰', '🍂', '🥫'] }),
    S('match', 'Präsentkorb packen', '🧺', 'Gabi|👩', 'Packroboter|🤖', { pool: ['$in', '🎀', '🌸', '🍬'], cont: '🧺', title: 'Kundenwunsch:', done: 'Wie schön! 🎁' }),
    S('rhythm', 'Schleife binden', '🎀', 'Helga|👵', 'Schleifenautomat|⚙️', { note: '🎀', tool: '🎀', thread: '#c2185b', bg: ['#fce4ec', '#f8bbd0'] }),
    S('deliver', 'Lieferwagen', '🚚', 'Fahrer Udo|🧔', 'Kühllaster|🚛', { veh: '🚚', cap: 4 }),
  ] },
  tropicbar: { title: 'Tropenbar', stations: [
    S('cut', 'Früchte schälen', '🔪', 'Kiri|👩', 'Schälmaschine|⚙️', { obj: '$main', lines: 3, board: '#ffe0b2' }),
    S('crank', 'Mixer', '🌀', 'Barkeeper Rico|🧑', 'Profi-Blender|⚡', { style: 'blender', color: '#ffb74d', bg: ['#e0f7fa', '#80deea'] }),
    S('match', 'Cocktail nach Wunsch', '🍹', 'Lani|👩‍🎤', 'Cocktailautomat|🤖', { pool: ['$in', '🧊', '🍋', '🌿'], cont: '$out', title: 'Bestellung:', done: 'Aloha! 🌺' }),
    S('deliver', 'Servieren', '🛵', 'Kellner Kai|🤵', 'Strandbuggy|🏎️', { veh: '🛵', cap: 4 }),
  ] },
  manufactory: { title: 'Hofmanufaktur', stations: [
    S('sort', 'Kostbarkeiten prüfen', '💎', 'Gräfin Adele|👸', 'Juwelierlupe|🔍', { mode: 'keep', good: ['$in'], bad: ['🪨', '🥫', '🧦'] }),
    S('heat', 'Veredeln im Goldofen', '✨', 'Hofmeister Leopold|🤴', 'Goldofen|🏺', { vessel: 'furnace', item: '$main', narrow: true }),
    S('match', 'Meisterwerk komponieren', '👑', 'Hofkoch Valentin|🧑‍🍳', 'Meisterautomat|🤖', { pool: ['$in', '✨', '👑', '🌟'], cont: '$out', title: 'Meisterwerk:', len: 4, done: 'Königlich! 👑' }),
    S('pack', 'Schatztruhe packen', '🧰', 'Page Moritz|👦', 'Goldenes Band|⚙️', { box: 'chest', per: 3 }),
  ] },
  xmasstall: { title: 'Weihnachtsbäckerei', stations: [
    S('cut', 'Plätzchen ausstechen', '⭐', 'Christkind Lotte|👼', 'Ausstechmaschine|⚙️', { obj: '$out', lines: 3, tool: '⭐', board: '#f3e0b5' }),
    S('oven', 'Backen', '🔥', 'Bäcker Nikolaus|🎅', 'Holzbackofen|♨️', { style: 'oven' }),
    S('pour', 'Zuckerguss', '🍥', 'Wichtel Fips|🧝', 'Glasurmaschine|🤖', { cont: 'vat', color: '#fff8fb', item: '$out' }),
    S('pack', 'Tüten mit Schleife', '🎁', 'Elfe Mila|🧝‍♀️', 'Geschenkband|🎀', { box: 'gift', per: 5 }),
  ] },
  easterstall: { title: 'Osterwerkstatt', stations: [
    S('pour', 'Eier färben', '🎨', 'Osterhase Hoppel|🐰', 'Färbekarussell|🎠', { cont: 'vat', color: '#ab47bc', item: '🥚' }),
    S('match', 'Muster malen', '🖌️', 'Malerin Lilly|👩‍🎨', 'Malroboter|🤖', { pool: ['🔴', '🟡', '🔵', '🟢', '🟣', '⭐'], cont: '🥚', title: 'Muster:', done: 'Wunderschön! 🐣' }),
    S('pack', 'Osternest packen', '🪺', 'Küken Piep|🐤', 'Nestmaschine|⚙️', { box: 'nest', per: 5 }),
    S('deliver', 'Bollerwagen', '🛒', 'Bauer Emil|🧑‍🌾', 'Osterexpress|🚂', { veh: '🛒', cap: 5 }),
  ] },
  winestall: { title: 'Weinfestküche', stations: [
    S('cut', 'Zwiebeln & Kartoffeln schneiden', '🔪', 'Winzerfrau Gretel|👩‍🌾', 'Gemüsehobel|⚙️', { obj: '$main', lines: 3 }),
    S('stir', 'Kochen', '🍲', 'Festwirt Heinz|🧑‍🍳', 'Großkessel|♨️', { pot: 'pot', color: '#e6b85a' }),
    S('pour', 'Ausschank im Dubbeglas', '🥂', 'Schankmaid Vroni|👩', 'Zapfanlage|🚰', { cont: 'glass', color: '#f3e5ab' }),
    S('deliver', 'An den Tisch bringen', '🍽️', 'Kellner Schorsch|🤵', 'Servierwagen|🛒', { veh: '🛒', cap: 4 }),
  ] },
};

// ── Fortschritt & Kosten ────────────────────────────────────
export const BIZ_MAX = 5;
export const BIZ_REQ = [0, 2, 5, 9, 14];                  // Spielerlevel über Gebäude-Level für Stufe 1..5
export const bizUpgradeCost = (L: number, lvl: number) => price(L + lvl * 3, 0.12 + lvl * 0.12);
export const workerCost = (L: number, lvl: number) => price(L + 2 + lvl * 4, 0.05 * Math.pow(2, lvl));
export const machineCost = (L: number, i: number) => price(L + 4 + i * 2, 0.14 + i * 0.03);
export const foremanCost = (L: number) => price(L + 12, 0.35);
export const WORKER_SECS = [0, 9, 6, 4];                  // Sekunden pro Stück je Schulungsstufe
export const MACHINE_SECS = 16;                            // Maschine allein
export const MACHINE_MUL = 1.5;                            // Maschine + Personal
export const BOOST = 1.25;                                 // Maschine macht Handarbeit leichter
export const bufCap = (lvl: number) => 2 + lvl;
export const WORKER_REQ = [0, 2, 3, 4];                    // Betriebsstufe für Personal-Stufe 1..3
export const MACHINE_REQ = 3, FOREMAN_REQ = 4, LINK_REQ = 5;
export const wageOf = (value: number, lvl: number) => lvl <= 0 ? 0 : Math.max(1, Math.round(value * 0.09 * lvl));
export const foremanWage = (value: number) => Math.max(1, Math.round(value * 0.15));
