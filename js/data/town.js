// PLAYTEST town plan (cfg.playtest). Tile offsets inside a w x h block; mirrored so the farm side faces the map's paddies.
// obj: [type, x, y, rot]. fence: [x0, y0, x1, y1] line of bakod. house: rect, door side 'S' or 'N', split = partition column.
window.BRGY = window.BRGY || {};
BRGY.town = {
  w: 40, h: 32, margin: 4, start: [19, 18],
  // road + walk: polylines of tile points; painted as the map's own dirt paths (mapart.js trails)
  roads: [[[0, 16], [5, 15], [16, 15], [22, 16], [31, 16], [36, 15], [39, 15]],
    [[19, 0], [19, 5], [18, 9], [19, 15], [19, 20], [18, 25], [19, 31]]],
  // where people actually walk: front door to road, back door to kitchen / CR / gate to poso, road to store, court, farm
  walk: [[[4, 6], [4, 3], [7, 3], [8, 2], [10, 2], [11, 3], [14, 3], [14, 7]], [[14, 3], [15, 3]], [[9, 2], [9, 8], [10, 15]],
    [[28, 6], [28, 3], [31, 3], [32, 2], [33, 2], [33, 9], [33, 16]],
    [[5, 17], [5, 16]], [[5, 24], [5, 28], [4, 29]], [[5, 26], [8, 26], [9, 26], [11, 22], [13, 16]],
    [[22, 14], [22, 15]], [[23, 16], [24, 20], [25, 23]], [[35, 15], [36, 21], [35, 25], [38, 25]]],
  // house: room plan = central aisle from front door to back door, beds against the side walls, partition door on a clear row
  lots: [
    { house: { x: 1, y: 7, w: 8, h: 7, door: 'S', dx: 3, split: 4, mat: 1 }, porch: 14, crop: 'pechay', bed: [1, 4, 2, 2],
      fence: [[0, 0, 8, 0], [0, 1, 0, 5], [8, 1, 8, 1], [8, 3, 8, 5]], gate: [8, 2],
      obj: [['kitchen', 1, 1], ['balde', 5, 1], ['kubeta', 6, 1], ['sampayan', 5, 5], ['drum', 4, 1], ['poso', 9, 1],
        ['shelf', 2, 8], ['table', 2, 10], ['chair', 2, 9], ['chair', 2, 11], ['tapayan', 2, 12], ['chair', 3, 12],
        ], beds: [[6, 8], [7, 8], [7, 11], [6, 11]] },
    { house: { x: 11, y: 8, w: 6, h: 5, door: 'S', dx: 3, mat: 0 }, porch: 13, crop: 'kamote', bed: [15, 4, 2, 2],
      fence: [[10, 0, 17, 0], [10, 1, 10, 1], [10, 3, 10, 5], [17, 1, 17, 5]], gate: [10, 2],
      obj: [['kubeta', 11, 1], ['kitchen', 14, 1], ['balde', 13, 1], ['sampayan', 11, 5], ['drum', 16, 3],
        ['table', 12, 11], ['chair', 13, 9], ['tapayan', 15, 11]], beds: [[12, 9], [15, 9]] },
    { house: { x: 25, y: 7, w: 8, h: 7, door: 'S', dx: 3, split: 4, mat: 1 }, porch: 14, crop: 'sitaw', bed: [25, 4, 2, 2],
      fence: [[24, 0, 32, 0], [24, 1, 24, 5], [32, 1, 32, 1], [32, 3, 32, 5]], gate: [32, 2],
      obj: [['kitchen', 25, 1], ['balde', 29, 1], ['kubeta', 30, 1], ['sampayan', 29, 5], ['drum', 28, 1], ['poso', 33, 1],
        ['shelf', 26, 8], ['table', 26, 10], ['chair', 26, 9], ['chair', 26, 11], ['tapayan', 26, 12], ['chair', 27, 12],
        ], beds: [[30, 8], [31, 8], [31, 11], [30, 11]] },
    { house: { x: 2, y: 19, w: 6, h: 5, door: 'N', dx: 3, mat: 0 }, porch: 18, crop: 'talong', bed: [6, 27, 2, 2],
      fence: [[1, 31, 8, 31], [1, 24, 1, 30], [8, 24, 8, 25], [8, 27, 8, 30]], gate: [8, 26],
      obj: [['sampayan', 2, 25], ['kitchen', 2, 27], ['kubeta', 2, 29], ['poso', 7, 30], ['balde', 6, 30], ['drum', 6, 25],
        ['table', 3, 20], ['chair', 4, 22], ['tapayan', 6, 20]], beds: [[3, 21], [6, 21]] }
  ],
  shared: [['store', 21, 13], ['hoop', 26, 22], ['duyan', 21, 27], ['chair', 22, 19], ['chair', 23, 19], ['basurahan', 29, 18], ['basurahan', 15, 18],
    ['bilaran', 32, 19], ['hampasan', 33, 24], ['lusong', 37, 24], ['sigaan', 38, 29]]
};
