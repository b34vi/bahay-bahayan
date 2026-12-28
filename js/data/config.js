window.BRGY = window.BRGY || {};
BRGY.cfg = {
  tile: 32,
  cols: 128,
  rows: 96,
  seed: 20261219,
  startBudget: 50000,
  house: { money: 200, pantry: { bigas: 2, gulay: 3 } },     // what each household starts with (playtest)
  party: { count: 70, grav: 5, fall: 0.9, life: 3.5, mood: 0.08, hours: 24 },   // confetti on a new house / public piece (js/ui/party.js)
  treeFade: 0.35,      // tree alpha while someone walks behind it (mapart.js row)
  eatGround: 0.06,      // hunger filled per game second when eating with no kalan/table (L1 start)
  playtest: false,     // dev toggle (menu, localStorage brgy.playtest): 4 furnished households. Off = the real start below
  // L1 REAL START (Bea, Dec 28): one family of 4-5 (couple + lola + 1-2 kids), no house, after the storm. ASSUMED numbers.
  oneFund: true,   // Sandbox: families share the barangay fund (no wages, tax, gastos). Off for Barangay mode later.
  start: { budget: 3000, money: 50, pantry: { bigas: 3, gulay: 2, food: 20 }, stock: { wood: 20, stone: 4, bamboo: 12, food: 0 } },
  refund: 0.5,
  daySec: 720,   // 12 min a day at 1x, 3 min at 4x
  startPhase: 6.5 / 24,
  nightStart: 18.5 / 24,
  nightEnd: 5 / 24,
  // hour, tint multiply r g b, light added r g b, wall shadow x y (world px) strength, desaturation
  sky: [
    [4.5, 86, 120, 162, 0, 0, 0, -36, 16, 0, 0.15],
    [5.75, 234, 226, 238, 6, 3, 10, -36, 16, 0, 0],
    [7, 255, 244, 222, 0, 0, 0, -36, 16, 0.3, 0],
    [9, 255, 244, 222, 0, 0, 0, -26, 13, 0.3, 0],
    [11.5, 255, 255, 255, 0, 0, 0, 8, 8, 0.32, 0],
    [14.5, 255, 255, 255, 0, 0, 0, 14, 9, 0.32, 0],
    [16.5, 255, 236, 206, 5, 2, 0, 44, 18, 0.32, 0],
    [17.5, 255, 236, 206, 5, 2, 0, 62, 22, 0.28, 0],
    [18.1, 204, 176, 186, 8, 0, 12, 62, 22, 0, 0.1],
    [19, 86, 120, 162, 0, 0, 0, 62, 22, 0, 0.15]
  ],
  fixedDt: 1 / 30,
  maxFrameDt: 0.25,
  panSpeed: 700,
  panAccel: 10,
  zoomMax: 3, zoomMaxTouch: 2,
  zoomMin: 0.4,   // the 128x96 map is too much to draw whole; 0.4 still shows more than the old map did
  zoomFloor: { lowFps: 50, goodFps: 58, slowSec: 1.5, smoothSec: 6, step: 0.05, max: 0.75 }, // adaptive zoom-out limit (main.js zoomFloor)
  swayMinZoom: 0.8,
  // sound levels before the player's own sliders (js/sound.js). Effects only near the middle of the screen.
  sound: { tc: 0.08, maxSfx: 5, jitter: 0.06, farFloor: 0.15, minR: 0.3, maxR: 1.15, edgeCut: 2200, zoomCut: [1600, 20000],
    waterReach: 12, riverMin: 2.5, riverBright: [2200, 7000], ambVol: 0.8, riverVol: 0.55, sfxVol: 0.55, hitVol: 0.5, sustVol: 0.45, animalVol: 0.45,
    chatVol: 0.4, chatZoom: 0.9, chatGap: [10, 22], animalGap: [15, 40], cueVol: 0.45, windVol: 0.4, windGap: [45, 120],
    musicFirst: 5, musicGap: [10, 30], musicLen: [60, 100], musicFadeH: 0.5, musicMinLeftH: 0.4, uiVol: 0.3,
    voiceLines: [2, 4], voiceGap: [0.15, 0.4], truckVol: 0.5, hornVol: 1.1 },
  zoomSmooth: 30,
  startX: 26,
  startY: 24,
  dragThreshold: 6, touchSlop: 12, longPress: 420,
  villagerCount: 10,
  walkSpeed: 3,
  homeCap: 3,
  critical: 0.35,
  urgent: 0.2,
  trash: { binReach: 24, binCap: 20, burnAt: 12, perMeal: 0.5, hukayReach: 40, scoopT: 3, buryT: 3, pickT: 1.5, burnT: 5, burnH: 2, smokeR: 5, smokeFun: 0.01, litterFun: 0.02 },   // C3/C4, ASSUMED
  gfx: { autoBelow: 50, autoHold: 3 },   // Auto graphics: drop to 0.75 res after 3 s under 50 fps, back up after 3 s over
  swim: { from: 10, to: 16, below: 0.75, kid: 0.08, adult: 0.025, reach: 40, family: 3, call: 12, time: 22, fun: 0.02, wash: 0.004 },   // family swim, ASSUMED
  rice: { bilCap: 6, dryH: 8, sunFrom: 7, sunTo: 17, rake: 0.12, yield: 0.6, t: { giik: 6, ipon: 4, bayo: 8, kalaykay: 4 } },   // F3a, ASSUMED
  sleepNeed: { hunger: 0.35, cr: 0.4 },   // L7: need decay x this while asleep (headless: adults woke at 0 hunger every day)
  cook: { perDay: 2, perHead: 1.0, rawFill: 0.25, time: 10, spoilH: 24, mealH: 8, noRice: -0.08, hungry: -0.15, family: 0.06, shared: 0.04, shareMin: 3, shareChance: 0.5 },   // F3b, ASSUMED
  animalEvery: 1.5,   // days between animal arrivals (random ±30%)
  alaga: { kid: 0.22, adult: 0.07, reach: 18, time: 5, fun: 0.15, bring: 0.25 },   // petting / playing with sanctuary animals, ASSUMED
  store: { start: { bigas: 10, delata: 6, noodle: 8, soda: 10, candy: 30 }, target: { bigas: 20, delata: 10, noodle: 12, soda: 12, candy: 40 },
    bigasLow: 2, reserve: 90, bigasBuy: 3, shopCool: 4, gulayKeep: 2, gulayPrice: 10, fruitPrice: 3, bigasKeep: 3, bigasPrice: 30, truckBigas: 48, everyDays: 2, hour: 9, wait: 3, stayH: 2, walk: 1.6, fade: 1.2 },   // E3, ASSUMED
  kap: { taxes: [0, 5, 10, 20], taxMood: -0.003, wages: [0, 1, 2], reliefKilos: 2, reliefMood: 0.06, cutMood: -0.05, ira: 300 },   // L4: ira = ₱/day allotment into the fund   // E4 kapitan tools, ASSUMED (taxMood per % of tax)
  money: { wage: { chop: 5, build: 6, repair: 5, terra: 6, farm: 6, rice: 6, sunog: 5, bury: 5, pulot: 3 }, oddJob: 8, gastos: 4, gastosFrom: 4, kaposMood: -0.04 },   // L4: gastos = ₱ per person per day (load, kuryente, school), leaves the barangay   // E3 barangay wages + paid bayanihan, ASSUMED
  drive: { speed: 3.2, look: 3, turnHold: 4, half: 2.4, dustEvery: 0.12, dustLife: 1.1, maxWalk: 30 },   // trucks on the road / baked trail (js/sim/drive.js)
  truck: { everyDays: 2, hour: 7, walk: 1.6, binTime: 2.5, fade: 1.2 },   // garbage truck parks at the map edge; kolektor walk speed tiles/s, ASSUMED
  activityMax: 15,
  faceHold: 0.08,   // game s the same new heading must hold before the body turns (no flicker at corners)
  groundRest: 0.03,
  repairRate: 0.03,
  workFrac: 0.65,
  decideCooldown: 1.5,
  farm: { tillT: 6, plantT: 5, reapT: 5, growDays: 4, fillH: 1.5, flowFront: 0.4, shareH: 1, dryH: 20, wetMin: 0.4, dieDays: 2, palay: 2, startWl: 1, wadeSlow: 0.7, bedSlow: 0.85, bedReach: 8, peddlerDays: 2, peddlerStay: 3, peddlerWalk: 1.4, seedPrice: 15 }, // palayan, ASSUMED (times: game s per tile; hours/days: game time)
  tf: { digT: 6, fillT: 5, bridgeT: 6, stonesT: 4, digSoil: 4, fillSoil: 2, bridgeBamboo: 3, stonesStone: 2, trickle: 0.15, flowFront: 0.02, fillH: 0.5, deepK: 1.6, fadeDays: 2, mudSlow: 0.6, ditchSlow: 0.75, wadeSlow: 0.5 }, // terraforming, ASSUMED
  bankSearch: 6000, riverBath: 0.06,
  river: { cap: 0.75, dirtyCap: 0.5, poopR: 4, sickChance: 0.08, watchR: 4, watchedCut: 0.1, shy: 0.02 }, // river wash vs CR, ASSUMED // no bath near water: walk to the nearest bank (BFS tiles) and wash there
  waterReach: 6, sickBelow: 0.08, sickPerDay: 0.35, sickDays: 0.5, stinkBelow: 0.25, poopDays: 1.5, // hygiene, ASSUMED
  buyChance: 0.12, buyTime: 3.5, buyPrice: 20, sitChance: 0.15, // ASSUMED: a buy visit pays the store ₱20
  chopTime: 4,
  buildTime: 2.5,
  moveTime: 1,
  runBoost: 1.7,
  playRange: 3,
  shadow: { x: 8, y: 8, a: 0.32 }, // current wall shadow, set each frame from sky
  floorTime: 1,
  lumberValue: 60,
  outdoorBed: 0.5,
  shelfFactor: 0.5,
  roomMax: 400,
  blockSec: 30,
  speeds: [0, 1, 2, 4],
  paint: { chunk: 16, scale: 1.5, grain: 1, shadow: 'rgba(31,52,70,0.5)', shX: 5, shY: 7, treeVariants: 4 }
};
// palette sampled from the approved style sheet (by eye)
BRGY.cfg.pal = {
  grass: ['#80a94a', '#78a24c', '#88ad52'], lime: '#a3c95c', grassD: '#4f8a38', olive: '#6e7c3a',
  forest: '#3f6c36', forestD: '#2c5430', leaf: '#4f9a3c', leafL: '#8fbc4e', leafD: '#2b5e30',
  water: '#2f7f9a', waterL: '#86c4d6', waterD: '#1f5a80', sand: '#cdb97f',
  floor: ['#d9b97b', '#d2b072', '#dcc085'], grout: '#8a6a3c', floorD: '#b8935a',
  wallTop: '#aeada2', wallFace: '#7f7e76', wallLine: '#5f5e58', crack: '#3b2a22',
  door: '#b9733a', doorD: '#7b4a24', mustard: '#e3b53c', tomato: '#d8372b', navy: '#1f3446',
  skin: '#e8b58c', hair: '#2d2a2a'
};
