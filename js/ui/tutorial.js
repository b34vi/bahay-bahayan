// Starting objectives (real start only): a short checklist under the clock. Each step checks the game state; once done
// it stays done (saved in the world as 'tu'). Teach by doing: one line of where to click, no walls of text.
(function (B) {
  var W = B.World, cfg = B.cfg;
  function has(t) { return W.objs.some(function (o) { return o.type === t && !o.bp; }); }
  function count(t) { return W.objs.filter(function (o) { return o.type === t && !o.bp; }).length; }
  function plots(kind, palay) {
    var F = B.Farm, i;
    for (i = 0; i < W.paddy.length; i++) if (W.paddy[i] === kind && F.crop[i] === 1 && (F.crop2[i] === 0) === palay) return true;
    return false;
  }
  function marked(jobs) {
    for (var i = 0; i < W.desig.length; i++) if (W.desig[i] && W.resAt[i] && jobs.indexOf(W.resKind(W.resAt[i] - 1).job) >= 0) return true;
    return false;
  }
  function wetHas(types) { return W.objs.some(function (o) { return types.indexOf(o.type) >= 0 && !o.bp && W.wetOK(o); }); }
  // order = what a family needs first: eat, drink + wash, a CR, materials, a roof, beds, then a food supply
  var STEPS = [
    { id: 'kalan', t: 'Build a kalan', h: 'Build › Home › Kalan. No kalan = raw food only, and most of it is wasted.', ok: function () { return has('stove') || has('kitchen'); } },
    { id: 'prutas', t: 'Pick fruit', h: 'Orders › Gather on a mango, niyog or saging tree. Food for the first days.', ok: function () { return marked(['harvest']); } },
    { id: 'pera', t: 'Check your money', h: 'Tap ₱ at the top: one barangay fund pays for builds, seeds and bigas. It grows from the daily allotment and food sold to the truck.', ok: function () { return !!B.seenMoney; } },
    { id: 'tubig', t: 'A water source', h: 'Build › Hygiene › Poso or Balon near where they live. The CR and bath only work near water.', ok: function () { return has('poso') || has('balon'); } },
    { id: 'cr', t: 'A CR near the water', h: 'Build › Hygiene › Kubeta beside the poso. No CR = poop outside and people get sick.', ok: function () { return wetHas(['kubeta', 'inodoro']); } },
    { id: 'ligo', t: 'A place to bathe', h: 'Build › Hygiene › Balde + tabo near the water. Low hygiene = bad mood, then sickness.', ok: function () { return wetHas(['balde']); } },
    { id: 'kama', t: 'Beds for everyone', h: 'Build › Home › Papag, one each. Until then they sleep on the ground.', ok: function () { return count('bed') >= B.Villagers.list.length; } },
    { id: 'gulay', t: 'Plant gulay in kama beds', h: 'Build › Earthworks › Kama near water, then Orders › Tanim › Pechay. Ready in 1.5 days.', ok: function () { return plots(2, false); } },
    { id: 'kahoy', t: 'Gather materials', h: 'Orders › Gather on trees (wood) and kawayan (bamboo). Walls and beds need them.', ok: function () { return marked(['chop', 'cut', 'mine']); } },
    { id: 'sahod', t: 'Earn first wages', h: 'Every finished job (gather, build, farm) pays the worker ₱ from the fund. Families spend it on bigas and gastos.', ok: function () { return B.House.list.some(function (q) { return q.paid; }); } },
    { id: 'bahay', t: 'Build a house', h: 'Build › Structure › Room: drag walls 3x3 or bigger, add a door. Kubo walls use bamboo.', ok: function () { return W.rooms.some(function (r) { return r.indoor; }); } },
    { id: 'palay', t: 'Plant palay', h: 'Build › Earthworks › Palayan touching a river or kanal, then Orders › Tanim › Palay. Ripe in 4 days.', ok: function () { return plots(1, true); } },
    { id: 'benta', t: 'Sell spare food to the truck', h: 'When the supplier truck comes, tap Sell on its notice and pick what to sell. The money goes into the fund.', ok: function () { return B.House.list.some(function (q) { return q.sold; }); } },
    { id: 'rice', t: 'Build the rice stations', h: 'Build › Farm: hampasan, bilaran, lusong. Palay becomes bigas; spare bigas sells to the truck.', ok: function () { return has('hampasan') && has('bilaran') && has('lusong'); } }
  ];

  var T = { on: false, done: {}, hide: false }, el = null, last = '', acc = 0;
  T.start = function () { T.on = true; T.done = {}; T.hide = innerWidth < 600; last = ''; };   // phone: starts folded
  T.reset = function () { T.on = false; T.done = {}; T.hide = false; last = ''; };
  T.save = function () { return T.on ? { d: Object.keys(T.done), h: T.hide ? 1 : 0 } : null; };
  T.load = function (d) { T.reset(); if (!d) return; T.on = true; T.hide = !!d.h; (d.d || []).forEach(function (k) { T.done[k] = 1; }); };
  function render() {
    if (!el) {
      el = document.createElement('div'); el.id = 'tut'; el.className = 'box px'; document.body.appendChild(el);
      el.addEventListener('click', function (e) { if (e.target.getAttribute('data-x')) { T.hide = !T.hide; last = ''; render(); } });
    }
    if (!T.on) { el.style.display = 'none'; return; }
    var steps = STEPS.filter(function (s) { return !(s.id === 'sahod' && B.cfg.oneFund); });   // no wages in one-fund sandbox
    var n = steps.filter(function (s) { return T.done[s.id]; }).length, h, shown = 0;
    if (n === steps.length) { el.style.display = 'none'; return; }
    h = '<div class="th"><b>Getting started ' + n + '/' + steps.length + '</b><span data-x="1" class="tx">' + (T.hide ? '▸' : '▾') + '</span></div>';
    if (!T.hide) steps.forEach(function (s) {
      var d = T.done[s.id];
      if (!d && shown >= 3) return;
      if (!d) shown++;
      h += '<div class="ts' + (d ? ' ok' : '') + '"><span>' + (d ? '✓' : '○') + '</span><div>' + s.t + (d || shown > 1 ? '' : '<small>' + s.h + '</small>') + '</div></div>';
    });
    if (h === last) return; last = h; el.innerHTML = h; el.style.display = '';
  }
  // one-time explainers the first time a money flow happens (real start only; saved with the checklist)
  T.once = function (k, msg) { if (!T.on || T.done['x_' + k]) return; T.done['x_' + k] = 1; if (B.notify) B.notify(msg, null, 'info', 10); };
  T.tick = function (dt) {
    acc += dt; if (acc < 0.5) return; acc = 0;
    if (T.on) STEPS.forEach(function (s) {
      if (!(s.id === 'sahod' && B.cfg.oneFund) && !T.done[s.id] && s.ok()) { T.done[s.id] = 1; if (B.notify) B.notify('Done: ' + s.t + '.', null, 'good', 4, true); }
    });
    render();
  };
  B.Tut = T;
})(window.BRGY);
