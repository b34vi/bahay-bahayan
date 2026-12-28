BRGY.structs = {
  // mat: materials used when a villager builds it (ASSUMED numbers, to tune with Bea). wall: [kubo, hollow block]
  wall:  { name: 'Wall',  cost: 15, mat: [{ bamboo: 2 }, { stone: 2 }, { wood: 2 }, {}] },   // 0 lala, 1 hollow block, 2 tabla; 3 yero = art only, unlocks later (scraps/ores)
  floor: { name: 'Floor', cost: 5, mat: { wood: 1 } },
  door:  { name: 'Door',  cost: 80, mat: { wood: 2 } },
  window: { name: 'Window', cost: 60, mat: { wood: 1 } } // includes the wall it sits in (+ that wall's material)
};

// ---- resources (baked maps). give: added to the barangay stock when gathered; t: work seconds; keep: the plant stays and
// fruits again after regrow game days. ASSUMED numbers, to tune with Bea.
BRGY.stockKeys = ['wood', 'stone', 'bamboo', 'food', 'soil', 'palay', 'tuyo', 'bigas', 'gulay'];
BRGY.stockLabel = { wood: 'Wood', stone: 'Stone', bamboo: 'Bamboo', food: 'Food', soil: 'Lupa', palay: 'Palay (bundles)', tuyo: 'Dry palay', bigas: 'Bigas', gulay: 'Gulay' };
BRGY.startStock = { wood: 60, stone: 16, bamboo: 30, food: 20, soil: 0, palay: 0, tuyo: 0, bigas: 0, gulay: 0 }; // Dec 27: doubled yields + start wood (Bea: wood ran out too fast)
// back: days until a gathered tree, kawayan or rock grows back on the same spot (spot must be clear). ASSUMED, tune with Bea.
BRGY.resKinds = {
  narra:   { name: 'Narra tree', job: 'chop', give: { wood: 16 }, t: 6, back: 4 },
  balete:  { name: 'Balete tree', job: 'chop', give: { wood: 16 }, t: 7, back: 6 },
  lauan:   { name: 'Lauan tree', job: 'chop', give: { wood: 16 }, t: 6, back: 4 },
  akasya:  { name: 'Akasya tree', job: 'chop', give: { wood: 20 }, t: 7, back: 4 },
  bakawan: { name: 'Bakawan', job: 'chop', give: { wood: 6 }, t: 4, back: 3 },
  fallen:  { name: 'Fallen tree', job: 'chop', give: { wood: 8 }, t: 3 },
  mangga:  { name: 'Mango tree', job: 'harvest', give: { food: 3 }, seed: ['mangga', 0.5], t: 3, keep: true, regrow: 2, cut: { wood: 28 }, cutT: 16, back: 8 },
  niyog:   { name: 'Coconut palm', job: 'harvest', give: { food: 3 }, seed: ['niyog', 0.5], t: 3, keep: true, regrow: 2, cut: { wood: 24 }, cutT: 14, back: 8 },
  banana:  { name: 'Banana', job: 'harvest', give: { food: 2 }, seed: ['saging', 0.4], t: 2, keep: true, regrow: 1.5, cut: { wood: 4 }, cutT: 5, back: 3 },   // fruit trees: cut = wood, the tree is gone
  kawayan: { name: 'Kawayan', job: 'cut', give: { bamboo: 8 }, t: 4, back: 1.5 },
  boulder: { name: 'Boulder', job: 'mine', give: { stone: 6 }, t: 8, back: 6 },
  outcrop: { name: 'Rock outcrop', job: 'mine', give: { stone: 18 }, t: 16, back: 10 }
};
BRGY.resJob = { chop: ['Chop', 'Chopping'], harvest: ['Harvest', 'Harvesting'], cut: ['Cut', 'Cutting'], mine: ['Mine', 'Mining'] };

// provides: need restored per second while used. job: station a villager can be employed at.
BRGY.objects = {
  bed:     { name: 'Papag', w: 1, h: 2, cost: 250, mat: { wood: 4 },  color: '#e2b3b3', provides: { rest: 0.12 } },
  table:   { name: 'Table', w: 2, h: 1, cost: 200, mat: { wood: 3 },  color: '#b98a52', provides: { hunger: 0.10 } },
  stove:   { name: 'Kalan', w: 2, h: 1, cost: 150, mat: { stone: 3 }, color: '#8a9098', provides: { hunger: 0.14 } },
  karinderya: { name: 'Karinderya', wallType: 'wkarinderya', sign: true, w: 4, h: 4, cost: 1500, mat: { wood: 8, bamboo: 4 }, color: '#c9362b', provides: { hunger: 0.16 }, job: { slots: 1, income: 200 } },
  // inwall: sits on a straight east-west wall; rot 0 sells to the south, 2 to the north
  wstore:  { name: 'Sari-sari', base: 'store', w: 3, h: 1, cost: 700, mat: { wood: 4 }, color: '#2f8f55', inwall: true, job: { slots: 1, income: 0 }, shop: true },
  wkarinderya: { name: 'Karinderya', base: 'karinderya', sign: true, w: 4, h: 1, cost: 1300, mat: { wood: 6 }, color: '#c9362b', inwall: true, provides: { hunger: 0.16 }, job: { slots: 1, income: 200 } },
  store:   { name: 'Sari-sari', wallType: 'wstore', w: 3, h: 1, cost: 800, mat: { wood: 6 }, color: '#2f8f55', job: { slots: 1, income: 0 }, shop: true },
  shelf:   { name: 'Shelf',   w: 2, h: 1, cost: 200, mat: { wood: 3 },  color: '#7a5a3a' },
  karaoke: { name: 'Videoke', w: 1, h: 1, cost: 2500, mat: { wood: 1 }, color: '#a05bd0', provides: { fun: 0.12 } },
  hoop:    { name: 'Hoop',    w: 1, h: 1, cost: 1200, mat: { wood: 3, stone: 2 },  color: '#e0703a', provides: { fun: 0.10 } },
  chair:   { name: 'Monobloc', w: 1, h: 1, cost: 120, mat: {}, color: '#e4eae9' },
  // light: reach at night in world px
  gasera:  { name: 'Gasera',     w: 1, h: 1, cost: 60, mat: {}, color: '#d6a848', light: 80 },
  lantern: { name: 'Lantern',    w: 1, h: 1, cost: 150, mat: { wood: 1 }, color: '#b83e30', light: 112 },
  polea:   { name: 'House pole', w: 1, h: 1, cost: 400, mat: { wood: 2 }, color: '#9e7a52', light: 132 },
  poleb:   { name: 'Line pole',  w: 1, h: 1, cost: 800, mat: { stone: 3 }, color: '#b8b6aa', light: 150 },
  polec:   { name: 'Plaza pole', w: 1, h: 1, cost: 900, mat: { stone: 3 }, color: '#9aa3a9', light: 140 }
};
BRGY.objectOrder = ['bed', 'table', 'stove', 'store', 'karinderya', 'shelf', 'karaoke', 'hoop', 'chair', 'gasera', 'lantern', 'polea', 'poleb', 'polec'];
// yard set + santuwaryo: art/yard.png + js/data/yard.js (claude/bake-yard.py). Stats and costs ASSUMED, to tune with Bea.
// walk: villagers and animals pass through. sant: santuwaryo piece, rescued animals of these kinds arrive for it.
// job.food: adds food stock while tended. job.feed: uses food stock (the animals eat); income = visitor donations.
Object.assign(BRGY.objects, {
  fence:    { name: 'Bakod', w: 1, h: 1, cost: 10, mat: { bamboo: 1 }, color: '#b89a52' },
  gate:     { name: 'Gate (open)', w: 1, h: 1, cost: 30, mat: { bamboo: 1 }, color: '#b89a52', walk: true },
  sampayan: { name: 'Sampayan', w: 3, h: 1, cost: 40, mat: { bamboo: 2 }, color: '#2f6fb0', provides: { fun: 0.05 } },
  duyan:    { name: 'Duyan', w: 3, h: 1, cost: 150, mat: { wood: 2 }, color: '#c9352c', provides: { rest: 0.08, fun: 0.04 } },
  kitchen:  { name: 'Dirty kitchen', w: 3, h: 2, cost: 600, mat: { bamboo: 4, stone: 3 }, color: '#b06a40', provides: { hunger: 0.18 } },
  gulayan:  { name: 'Gulayan', w: 2, h: 2, cost: 50, mat: { bamboo: 2 }, color: '#5f8f3a', job: { slots: 1, income: 0, food: 2 }, jobLabel: 'the gulayan' },
  putikan:  { name: 'Putikan', w: 2, h: 2, cost: 30, mat: { wood: 1 }, color: '#5a4430', sant: ['pig', 'kalabaw'], provides: { fun: 0.05 } },
  dustbath: { name: 'Dust bath', w: 1, h: 1, cost: 20, mat: { stone: 1 }, color: '#d6c394', sant: ['chicken'] },
  kainan:   { name: 'Kainan + inuman', w: 2, h: 1, cost: 100, mat: { bamboo: 2 }, color: '#4f86b8', sant: ['duck', 'goat'], job: { slots: 1, income: 120, feed: 2 }, jobLabel: 'the animals' },
  dapuan:   { name: 'Dapuan', w: 2, h: 1, cost: 80, mat: { bamboo: 2, wood: 1 }, color: '#c98a58', sant: ['chicken'] },
  silungan: { name: 'Silungan', w: 4, h: 2, cost: 300, mat: { bamboo: 6 }, color: '#b8964e', sant: ['kalabaw', 'goat'] },
  laruan:   { name: 'Laruan', w: 2, h: 2, cost: 80, mat: { wood: 3 }, color: '#7a5434', sant: ['goat', 'pig'], provides: { fun: 0.05 } },
  firstaid: { name: 'First-aid corner', w: 2, h: 1, cost: 250, mat: { bamboo: 2, wood: 1 }, color: '#e8dcc0', sant: ['duck'] }
});
BRGY.objectOrder.push('fence', 'gate', 'sampayan', 'duyan', 'kitchen', 'putikan', 'dustbath', 'kainan', 'dapuan', 'silungan', 'laruan', 'firstaid');
// hygiene + water: art/hygiene.png + js/data/hygiene.js (claude/bake-hygiene.py). Stats and costs ASSUMED, to tune with Bea.
// water: a water source. wet: works only with water near (a poso, balon, river or pond within cfg.waterReach tiles).
Object.assign(BRGY.objects, {
  basurahan: { name: 'Basurahan', w: 2, h: 1, cost: 120, mat: { wood: 1 }, color: '#4f7a3a' },   // two cut drums: nabubulok (green) + di-nabubulok (blue)
  bilaran:  { name: 'Bilaran', w: 3, h: 3, cost: 150, mat: {}, walk: true, color: '#3f6f9e' },     // trapal for drying threshed palay (walk on it to rake)
  hampasan: { name: 'Hampasan', w: 2, h: 1, cost: 50, mat: { bamboo: 3 }, color: '#c8b070' },   // threshing bench
  lusong:   { name: 'Lusong', w: 1, h: 1, cost: 120, mat: { wood: 2 }, color: '#9a6a3c' },      // mortar + halo + bilao
  sigaan:  { name: 'Sigaan', w: 1, h: 1, cost: 20, mat: { stone: 2 }, color: '#7a7064' },          // burn pile in a stone ring
  poso:    { name: 'Poso', w: 1, h: 1, cost: 800, mat: { stone: 2 }, color: '#3e5f48', water: true, provides: { hygiene: 0.05 } },
  balon:   { name: 'Balon', w: 2, h: 2, cost: 300, mat: { stone: 6, wood: 2 }, color: '#b2b5a8', water: true, provides: { hygiene: 0.04 } },
  balde:   { name: 'Balde + tabo', w: 1, h: 1, cost: 60, mat: {}, color: '#c8423a', wet: true, provides: { hygiene: 0.10 } },
  inodoro: { name: 'Inodoro', w: 1, h: 1, cost: 500, mat: { stone: 2 }, color: '#f1f1ec', wet: true, provides: { cr: 0.5 } },
  kubeta:  { name: 'Kubeta (CR)', w: 2, h: 2, cost: 300, mat: { bamboo: 4, wood: 2 }, color: '#c3a05b', wet: true, provides: { cr: 0.5, hygiene: 0.06 } },
  labahan: { name: 'Labahan', w: 2, h: 1, cost: 100, mat: { wood: 1 }, color: '#aab3b8', wet: true, provides: { hygiene: 0.05 } },
  drum:    { name: 'Water drum', w: 1, h: 1, cost: 150, mat: {}, color: '#2f6fa8' },
  tapayan: { name: 'Tapayan', w: 1, h: 1, cost: 120, mat: { stone: 1 }, color: '#b86a3e' }
});
BRGY.objectOrder.push('poso', 'balon', 'balde', 'inodoro', 'kubeta', 'labahan', 'drum', 'tapayan');

// pixel furniture in art/furniture.png (study-furniture-game.py): frames are [x, w, h] in art px, dy = top vs footprint
BRGY.furn = {
  // study-4f-game.py. rot 0 faces S, 1 W, 2 N, 3 E. chair: 3 colours per face. stove: idle 4, then in use 4
  bed:   { turn: true, f: [[1082, 16, 36, -3, 0], [1098, 32, 22, -5, 0], [1130, 16, 36, -3, 0], [1146, 32, 22, -5, 0]] },
  table: { turn: true, f: [[1178, 32, 26, -9, 0], [1210, 16, 44, -11, 0], [1226, 32, 26, -9, 0], [1258, 16, 44, -11, 0]] },
  chair: { variants: 3, f: [[1274, 16, 21, -5, 0], [1290, 16, 21, -5, 0], [1306, 16, 21, -5, 0], [1322, 16, 21, -5, 0], [1338, 16, 21, -5, 0], [1354, 16, 21, -5, 0], [1370, 16, 21, -5, 0], [1386, 16, 21, -5, 0], [1402, 16, 21, -5, 0], [1418, 16, 21, -5, 0], [1434, 16, 21, -5, 0], [1450, 16, 21, -5, 0]] },
  stove: { turn: true, busy: 4, f: [[1466, 32, 28, -12, 0], [1498, 16, 44, -12, 0], [1514, 32, 28, -12, 0], [1546, 16, 44, -12, 0], [1562, 32, 28, -12, 0], [1594, 16, 44, -12, 0], [1610, 32, 28, -12, 0], [1642, 16, 44, -12, 0]] },
  shelf: { turn: true, f: [[160, 34, 32, -16, 0], [194, 11, 56, -24, 3], [205, 34, 32, -16, 0], [239, 11, 56, -24, 3]] },
  // study-fun-game.py. videoke: front, side, then the same two while in use (mic off the hook)
  karaoke: { turn: true, busy: 4, f: [[250, 18, 30, -14, -1], [268, 15, 30, -14, 0], [283, 21, 33, -14, -4], [304, 14, 30, -14, 2], [318, 18, 30, -14, -1], [336, 15, 30, -14, 0], [351, 21, 33, -14, -4], [372, 14, 30, -14, 2]] },
  // study-faces-game.py. rot 0 faces S, 1 W, 2 N, 3 E.
  // sari-sari: 3 brands per face
  store: { brands: 3, cut: 18, f: [[644, 54, 59, -42, -3], [698, 54, 59, -42, -3], [752, 54, 59, -42, -3], [806, 19, 92, -44, -2], [825, 19, 92, -44, -2], [844, 19, 92, -44, -2], [863, 54, 59, -42, -3], [917, 54, 59, -42, -3], [971, 54, 59, -42, -3], [1025, 19, 92, -44, -1], [1044, 19, 92, -44, -1], [1063, 19, 92, -44, -1]] },
  // hoop: 8 random sponsor boards (front), then W, N, E
  // study-karinderya-game.py. per facing: f = art layers, p = who goes between them [kind, x, y, arg] in art px
  karinderya: { turn: true, stall: [{f: [[2050, 64, 45, -7, 0], [2114, 72, 80, -17, -4], [2186, 15, 9, 54, 46], null], p: [["vend", 32, 32, 0], ["sit", 1, 62, 0], ["sit", 43, 62, 1]]}, {f: [[2201, 66, 103, -37, -1], [2267, 16, 53, 3, -1], [2283, 14, 71, -40, 28], null], p: [["n", -3, 13, 0], ["s", -3, 55, 0], ["vend", 41, 32, -1]]}, {f: [[2297, 44, 20, -17, 17], [2341, 15, 9, -6, 4], [2356, 72, 53, -13, -4], [2428, 62, 24, 40, 3]], p: [["sit", 43, 2, 1], ["sit", 1, 2, 0], ["vend", 32, 44, 2]]}, {f: [[2490, 65, 103, -37, 0], [2555, 16, 53, 3, 49], [2571, 14, 71, -40, 22], null], p: [["n", 47, 13, 0], ["s", 47, 55, 0], ["vend", 23, 32, 1]]}] },
  // study-inwall-game.py
  wkarinderya: { turn: true, stall: [{f: [[2585, 64, 28, -12, 0], [2649, 68, 79, -36, -2], [2717, 15, 9, 34, 46], null], p: [["vend", 32, 16, 0], ["sit", 1, 42, 0], ["sit", 43, 42, 1]]}, {f: [[2585, 64, 28, -12, 0], [2649, 68, 79, -36, -2], [2717, 15, 9, 34, 46], null], p: [["vend", 32, 16, 0], ["sit", 1, 42, 0], ["sit", 43, 42, 1]]}, {f: [[2732, 44, 20, -39, 17], [2776, 15, 9, -28, 4], [2791, 68, 33, -17, -2], [2859, 62, 24, 18, 3]], p: [["sit", 43, -20, 1], ["sit", 1, -20, 0], ["vend", 32, 22, 2]]}, {f: [[2732, 44, 20, -39, 17], [2776, 15, 9, -28, 4], [2791, 68, 33, -17, -2], [2859, 62, 24, 18, 3]], p: [["sit", 43, -20, 1], ["sit", 1, -20, 0], ["vend", 32, 22, 2]]}] },
  wstore: { brands: 3, cut: 18, f: [[2921, 54, 59, -40, -3], [2975, 54, 59, -40, -3], [3029, 54, 59, -40, -3], [2921, 54, 59, -40, -3], [2975, 54, 59, -40, -3], [3029, 54, 59, -40, -3], [3083, 54, 59, -40, -3], [3137, 54, 59, -40, -3], [3191, 54, 59, -40, -3], [3083, 54, 59, -40, -3], [3137, 54, 59, -40, -3], [3191, 54, 59, -40, -3]] },
  // study-lamps-game.py. lamp: flame point per face, art px from the footprint's top-left
  gasera: {turn: true, f: [[1658, 13, 19, -3, 2], [1671, 13, 19, -3, 2], [1684, 13, 19, -3, 2], [1697, 13, 19, -3, 2]], lamp: [[8, 0], [8, 0], [8, 0], [8, 0]]},
  lantern: {turn: true, f: [[1710, 16, 30, -14, -1], [1726, 16, 30, -14, 1], [1742, 16, 33, -17, 1], [1758, 16, 33, -17, -1]], lamp: [[11, -3], [4, -3], [4, -9], [11, -9]]},
  polea: {turn: true, f: [[1774, 20, 58, -42, -2], [1794, 20, 58, -42, -2], [1814, 20, 58, -42, -2], [1834, 20, 58, -42, -2]], lamp: [[14, -26], [1, -26], [1, -30], [14, -30]]},
  poleb: {turn: true, f: [[1854, 27, 74, -58, -7], [1881, 27, 74, -58, -3], [1908, 27, 74, -58, -3], [1935, 27, 74, -58, -7]], lamp: [[16, -29], [0, -29], [0, -33], [16, -33]]},
  polec: {turn: true, f: [[1962, 22, 71, -55, -3], [1984, 22, 71, -55, -3], [2006, 22, 75, -59, -3], [2028, 22, 75, -59, -3]], lamp: [[15, -49], [0, -49], [0, -53], [15, -53]]},
  hoop: { boards: 8, f: [[386, 23, 75, -60, -3], [409, 23, 75, -60, -3], [432, 23, 75, -60, -3], [455, 23, 75, -60, -3], [478, 23, 75, -60, -3], [501, 23, 75, -60, -3], [524, 23, 75, -60, -3], [547, 23, 75, -60, -3], [570, 27, 75, -60, -7], [597, 23, 75, -60, -3], [620, 24, 75, -60, 0]] },
};

// needs: decay is per day (fraction of a full bar)
BRGY.needKeys = ['hunger', 'rest', 'fun', 'hygiene', 'cr'];
BRGY.needs = {
  hunger: { label: 'Food', decay: 1.2 },
  rest:   { label: 'Rest', decay: 0.8 },
  fun:    { label: 'Fun',  decay: 0.5 },
  hygiene: { label: 'Hygiene', decay: 0.7 },
  cr:     { label: 'CR', decay: 1.6, noMood: true }   // needs the CR about twice a day; none near = poop outside
};
BRGY.names = ['Aling Rosa', 'Mang Tony', 'Ate Joy', 'Kuya Ben', 'Lola Pacita', 'Nene', 'Totoy', 'Ate Mai', 'Mang Rudy', 'Kuya Jun', 'Tita Baby', 'Dodong'];

// random karinderya sign: an owner (one list picked at random) over the kind
BRGY.signs = {
  aling: ['NENA', 'BABY', 'PURING', 'CHARING', 'LUZ', 'BEBANG'],
  family: ['THREE SISTERS', 'THREE BROTHERS', 'TWO SISTERS'],
  letters: 'TFJMRKB', initials: 'ABCDEJKLMR',
  kinds: ['KARINDERYA', 'EATERY']
};

// sprite per object (atlas group 'obj'); tall = native sprite is taller than wide; stretch = max non-uniform fit
BRGY.objSprite = {
  bed: { tall: true, stretch: 1.35 }, table: { stretch: 1.35 }, stove: { stretch: 1.3 }, counter: { stretch: 1.3 },
  shelf: { stretch: 1.3 }, karaoke: { stretch: 1.2 }, hoop: { stretch: 1.2 }
};
// villager name -> [row in art/villagers.png, is a kid]; rows are made by study-people-game.py
BRGY.vsprite = {
  'Aling Rosa': [0, 0], 'Mang Tony': [1, 0], 'Ate Joy': [2, 0], 'Kuya Ben': [3, 0], 'Lola Pacita': [4, 0], 'Nene': [5, 1],
  'Totoy': [6, 1], 'Ate Mai': [7, 0], 'Mang Rudy': [8, 0], 'Kuya Jun': [9, 0], 'Tita Baby': [10, 0], 'Dodong': [11, 0]
};
// art px size of one frame, world px per art px (16 art px = 1 tile), walk distance per frame in tiles
BRGY.vart = { src: 'art/villagers.png', w: 20, h: 29, k: 2, stride: 0.3, kidStride: 0.24 };
// jungle plants: [name, weight] for undergrowth; tall trees stand on a sparse lattice deep in the jungle
BRGY.plantMix = [
  ['shrub', 24], ['pako', 16], ['sambong', 5], ['gabi0', 10], ['gabi1', 10], ['gumamela', 3],
  ['talahib0', 1], ['talahib1', 1], ['talahib2', 6], ['banana0', 12], ['banana1', 12]
];
BRGY.tallTrees = ['niyog', 'narra', 'balete'];

// crops for Tanim (picked per order). wet = flooded palayan plot, dry = kama bed. grow = game days, n = harvest per tile, ASSUMED.
BRGY.crops = {
  palay:    { name: 'Palay',    wet: true,  grow: 4,   n: 4, item: 'palay' },
  kangkong: { name: 'Kangkong', wet: true,  grow: 1.5, n: 2 },
  gabi:     { name: 'Gabi',     wet: true,  grow: 3,   n: 2 },
  pechay:   { name: 'Pechay',   wet: false, grow: 1.5, n: 2 },
  kamote:   { name: 'Kamote',   wet: false, grow: 3,   n: 3 },
  sitaw:    { name: 'Sitaw',    wet: false, grow: 2.5, n: 2 },
  talong:   { name: 'Talong',   wet: false, grow: 3,   n: 2 },
  sili:     { name: 'Sili',     wet: false, grow: 2.5, n: 1 },
  kamatis:  { name: 'Kamatis',  wet: false, grow: 3,   n: 2 },
  // trees: planted on plain grass, no plot, no watering. grow = days to full size (slower); fruit picked with Ani, wood when cut (long job)
  saging:   { name: 'Saging',   tree: true, grow: 4,  n: 2, regrow: 1.5, wood: 6,  cutT: 8 },
  niyog:    { name: 'Niyog',    tree: true, grow: 8,  n: 3, regrow: 2,   wood: 24, cutT: 16 },
  mangga:   { name: 'Mangga',   tree: true, grow: 10, n: 3, regrow: 2,   wood: 28, cutT: 18 }
};
// recipes, best first: needs = stock taken per pot, serves = servings, mood = moodlet after eating, rice false = "walang kanin"
BRGY.recipes = {
  ginataan: { name: 'kanin + ginataang gulay', needs: { bigas: 1, gulay: 2 }, serves: 6, mood: 0.12, fill: 0.75 },
  gulay:    { name: 'kanin + ginisang gulay',  needs: { bigas: 1, gulay: 1 }, serves: 5, mood: 0.08, fill: 0.65 },
  kanin:    { name: 'kanin with toyo',         needs: { bigas: 1 },           serves: 4, mood: 0.02, fill: 0.5 },
  nilaga:   { name: 'nilagang kamote / saba',  needs: { gulay: 2 },           serves: 4, mood: 0.03, rice: false, fill: 0.55 },
  lugaw:    { name: 'lugaw from raw food',     needs: { food: 2 },            serves: 4, mood: 0, rice: false, fill: 0.45 }
};
BRGY.cropOrder = ['palay', 'kangkong', 'gabi', 'pechay', 'kamote', 'sitaw', 'talong', 'sili', 'kamatis', 'saging', 'niyog', 'mangga'];
BRGY.startSeeds = { palay: 20, kangkong: 8, gabi: 6, pechay: 10, kamote: 8, sitaw: 8, talong: 6, sili: 6, kamatis: 6, saging: 3, niyog: 3, mangga: 3 };   // ASSUMED
// E3 sari-sari goods (ASSUMED prices, ₱). sell = shelf price, cost = what the keeper pays the supplier truck.
// pantry: goes into the buyer's family pantry; fun: a treat used on the spot. kid: kids can buy it.
BRGY.goods = {
  bigas:  { name: 'bigas (1 kilo)', short: 'bigas',   sell: 42, cost: 38, pantry: 'bigas' },
  delata: { name: 'sardinas',       short: 'sardinas', sell: 25, cost: 20, pantry: 'food' },
  noodle: { name: 'pancit canton',  short: 'noodles', sell: 15, cost: 11, pantry: 'food' },
  soda:   { name: 'softdrinks',     short: 'soda',    sell: 20, cost: 15, fun: 0.06 },
  candy:  { name: 'kendi',          short: 'kendi',   sell: 2,  cost: 1,  fun: 0.05, kid: true }
};
