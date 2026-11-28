'use strict';
/* Awesome Aquarium – Runde 18/19: Weihnachten (Oberfläche) – der Adventskalender
   In der Weihnachtszeit (AA.season().advent, 15. November bis 6. Januar) sitzt am linken Rand ein Knopf „Advent“. Er öffnet den Kalender: das
   Higgsfield-Visual (assets/ui/advent) mit 24 Türchen genau auf den gemalten Türen, nummeriert von 1 bis 24 und gemischt wie bei einem echten Kalender.
   Runde 19: Die Türchen gehen auf. Türchen N ab dem N. Dezember; verpasste lassen sich bis 6. Januar nachholen (vom 1. bis 6. Januar sind alle offen).
   Vor dem 1. Dezember steht „ab 1. Dezember“ darüber. Spielstand: s.advent = { y: Saison-Jahr (Dezember), o: [geöffnete Nummern], egg: 1 = Ei von Türchen 24
   wartet auf Platz }. Am Knopf zeigt ein roter Punkt, wie viele Türchen gerade offen stehen. Beim Besuch bei Freunden kein Knopf.
   Runde 23a: neuer Kalender 2026 – hinter den Türchen eigene Sachen (advent: Nummer in js/data.js), die es nirgends zu kaufen gibt: am 5. der
   Diamant-Clownfisch (ULTRA SELTEN), Krabbler, Deko, Eier, die Kulisse „Weihnachtsmarkt“ und der Effekt „Nordlicht“. Tiere und Eier, die gerade
   keinen Platz finden, warten in s.advent.w (Liste der Türchen) und kommen von allein, sobald ein Becken Platz hat. Der Nikolausstiefel füllt sich
   bis 6. Januar jeden Tag neu (s.advent.bd = Tag der letzten Füllung). Alle 24 offen → Adventskalender-Pokal (s.advent.tr).
   Der Rest von Weihnachten steht in js/data.js (Arten, Deko, AA.season), js/state.js (Mistelzweig, Aufräumen), js/ui.js (Reiter „Weihnachten“),
   js/fish.js (Mütze, Heiligenschein, Purzelbaum) und js/tankview.js (Schneemann, Schneekugel, Lichterkette). */
(function (AA) {
  const UI = AA.ui, $ = AA.$, esc = AA.esc, fmt = AA.fmt;
  /* Lage der gemalten Türen im Visual (1344 × 752 Pixel): Spalten und Zeilen von–bis, gemessen am Bild */
  const W = 1344, H = 752;
  const COLS = [[356, 451], [463, 558], [571, 666], [678, 773], [786, 880], [893, 988]];
  const ROWS = [[274, 362], [378, 466], [481, 569], [585, 674]];
  const NUMS = [2, 4, 14, 11, 10, 17, 18, 9, 8, 1, 5, 15, 16, 24, 12, 3, 22, 20, 21, 7, 6, 19, 13, 23];      // fest gemischt – Zeile für Zeile
  /* Was hinter den Türchen steckt – Runde 23a, Kalender 2026 (plus = zweites Geschenk hinter derselben Tür) */
  const GIFTS = {
    1: { k: 'coins', n: 1000, plus: { k: 'food', n: 20 } }, 2: { k: 'deco', id: 'candyshrimp' }, 3: { k: 'pearls', n: 3 }, 4: { k: 'deco', id: 'advlights' },
    5: { k: 'fish', sp: 'diamondclown' }, 6: { k: 'deco', id: 'nikoboot', plus: { k: 'food', n: 10 } }, 7: { k: 'food2', id: 'color', n: 5 }, 8: { k: 'egg', sp: 'xmaspuffer' },
    9: { k: 'food2', id: 'turbo', n: 5 }, 10: { k: 'coins', n: 2000 }, 11: { k: 'glitter', n: 1 }, 12: { k: 'deco', id: 'gingersub' },
    13: { k: 'egg', sp: 'luciajelly' }, 14: { k: 'pearls', n: 5 }, 15: { k: 'food2', id: 'live', n: 3 }, 16: { k: 'coins', n: 3000 },
    17: { k: 'wall', id: 'xmasmarket' }, 18: { k: 'pearls', n: 5 }, 19: { k: 'food2', id: 'color', n: 5 }, 20: { k: 'glitterBig', n: 1 },
    21: { k: 'fx', id: 'aurora' }, 22: { k: 'pearls', n: 10 }, 23: { k: 'deco', id: 'santasub' }, 24: { k: 'egg', sp: 'xmasnarwhal', plus: { k: 'deco', id: 'bethstar' } }
  };
  const BOOT = { door: 6, food: 10 };                  // Nikolausstiefel: jeden Tag bis 6. Januar 10 Prisen Futter
  AA.ADVENT = { cols: COLS, rows: ROWS, nums: NUMS, gifts: GIFTS };
  const pct = function (v) { return (v * 100).toFixed(3) + '%'; };

  /* ---------- Regeln ---------- */
  function today() { return window.AA_DATE ? new Date(window.AA_DATE + 'T12:00:00') : new Date(AA.nowMs ? AA.nowMs() : Date.now()); }
  function seasonYear(d) { return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); }
  /* Darf Türchen n heute auf? 'yes' | 'later' (kommt noch) | 'over' (Saison vorbei) */
  AA.adventCan = function (n, d) {
    d = d || today();
    const m = d.getMonth() + 1, day = d.getDate();
    if (m === 12) return day >= n ? 'yes' : 'later';
    if (m === 1) return day <= 6 ? 'yes' : 'over';
    if (m === 11) return 'later';
    return 'over';
  };
  function adv() {
    const s = AA.state, y = seasonYear(today());
    if (!s.advent || typeof s.advent !== 'object' || s.advent.y !== y) s.advent = { y: y, o: [], w: [] };
    const A = s.advent;
    if (!Array.isArray(A.o)) A.o = [];
    A.o = A.o.filter(function (n, i, a) { return n >= 1 && n <= 24 && a.indexOf(n) === i; });
    if (!Array.isArray(A.w)) A.w = [];
    if (A.egg) { if (A.w.indexOf(24) < 0 && A.o.indexOf(24) >= 0) A.w.push(24); delete A.egg; }      // alter Spielstand (Runde 19): Ei von Türchen 24 wartete
    A.w = A.w.filter(function (n, i, a) { return GIFTS[n] && (GIFTS[n].k === 'egg' || GIFTS[n].k === 'fish') && A.o.indexOf(n) >= 0 && a.indexOf(n) === i; });
    return A;
  }
  AA.adventState = adv;
  AA.adventOpenable = function () {                     // wie viele Türchen gerade aufgehen dürfen (für den roten Punkt)
    if (!AA.state || !AA.seasonNow().advent) return 0;
    const A = adv(); let n = 0;
    for (let i = 1; i <= 24; i++) if (A.o.indexOf(i) < 0 && AA.adventCan(i) === 'yes') n++;
    return n;
  };
  const SHORT = { candyshrimp: 'Garnele', advlights: 'Lichter', nikoboot: 'Stiefel', gingersub: 'Lebkuchen', santasub: 'U-Boot', bethstar: 'Stern',
    diamondclown: 'Diamant!', xmaspuffer: 'Kugel\u00adfisch', luciajelly: 'Qualle', xmasnarwhal: 'Narwal' };      // kurz: das offene Türchen ist schmal
  const plusTxt = function (g) { return g.plus ? ' + ' + giftLabel(g.plus).txt : ''; };
  function giftLabel(g) {                              // txt = für die Meldung, sh = kurz für das offene Türchen
    if (g.k === 'coins') return { ico: '🪙', txt: fmt(g.n) + ' Münzen', sh: fmt(g.n) };
    if (g.k === 'food') return { ico: '🥫', txt: g.n + ' Prisen Futter', sh: g.n + ' Futter' };
    if (g.k === 'pearls') return { ico: '🫧', txt: g.n + ' Perlen', sh: g.n + ' Perlen' };
    if (g.k === 'food2') { const F = AA.FOOD2[g.id]; return { ico: F ? F.ico || '🍤' : '🍤', txt: g.n + '× ' + (F ? F.name : 'Spezialfutter'), sh: g.n + '×' }; }
    if (g.k === 'glitter') return { ico: '🥚', txt: 'Glitzer-Ei', sh: 'Glitzer-Ei' };
    if (g.k === 'glitterBig') return { ico: '💎', txt: 'Großes Glitzer-Ei', sh: 'Großes Ei' };
    if (g.k === 'deco') { const D = AA.DECO_BY[g.id]; return { ico: D && D.crawl ? '🦐' : '🎄', txt: D ? D.name : g.id, sh: SHORT[g.id] || 'Deko' }; }
    if (g.k === 'egg') return { ico: '🥚', txt: 'Ei: ' + (AA.FISH_BY[g.sp] ? AA.FISH_BY[g.sp].name : g.sp), sh: SHORT[g.sp] || 'Ei' };
    if (g.k === 'fish') return { ico: '💎', txt: (AA.FISH_BY[g.sp] ? AA.FISH_BY[g.sp].name : g.sp) + (AA.FISH_BY[g.sp] && AA.FISH_BY[g.sp].ultra ? ' – ULTRA SELTEN' : ''), sh: SHORT[g.sp] || 'Fisch' };
    if (g.k === 'wall') return { ico: '🖼️', txt: 'Kulisse „' + (AA.WALL_BY[g.id] ? AA.WALL_BY[g.id].name : g.id) + '“', sh: 'Kulisse' };
    if (g.k === 'fx') return { ico: '🌌', txt: 'Becken-Effekt „' + (AA.THEME_FX[g.id] || g.id) + '“', sh: AA.THEME_FX[g.id] || 'Effekt' };
    return { ico: '🎁', txt: 'Überraschung', sh: '' };
  }
  AA.adventLabel = function (n) { const L = giftLabel(GIFTS[n]); return { ico: L.ico, txt: L.txt + plusTxt(GIFTS[n]), sh: L.sh }; };
  AA.adventDoorOf = function (id) { for (let n = 1; n <= 24; n++) { const g = GIFTS[n]; if (g.id === id || g.sp === id || (g.plus && g.plus.id === id)) return n; } return 0; };
  /* Ei oder Tier: ins erste Becken mit Platz, in dem es leben kann (das aktuelle zuerst). Kein Platz → null (wartet in A.w). */
  function placeEgg(g) {
    const s = AA.state, def = AA.FISH_BY[g.sp]; if (!def) return null;
    const order = [s.active].concat(s.tanks.map(function (t, i) { return i; }).filter(function (i) { return i !== s.active; }));
    for (let k = 0; k < order.length; k++) {
      const t = s.tanks[order[k]];
      if (!t || !AA.livesIn(def, t) || AA.count(t) >= AA.cap(t)) continue;
      if (g.k === 'fish') {                            // Runde 23a: ein erwachsenes Tier (Diamant-Clownfisch) – geschützt, satt, ♂
        const f = AA.makeFish(def.id, 'Brillant', 'm');
        f.age = def.grow; f.adult = true; f.hunger = 1; f.keep = true; f.kp = 1;
        t.fish.push(f); s.stats.spBought[def.id] = 1;
        AA.bookSee(def.id);
        AA.emit('fishAdded', f, 'gift');
        return t;
      }
      const e = { id: AA.uid(), sp: def.id, x: AA.W / 2 + AA.rand(-200, 200), z: AA.rand(0.3, 0.8), hatch: def.hatch, total: def.hatch, gift: 1 };
      if (g.v && AA.VAR_BY && AA.VAR_BY[g.v]) e.v = g.v;
      t.eggs.push(e);
      AA.emit('tankChanged');
      return t;
    }
    return null;
  }
  function give(g) {
    const s = AA.state;
    if (g.k === 'coins') AA.addCoins(g.n, false);
    else if (g.k === 'food') AA.addFood(g.n);
    else if (g.k === 'pearls') AA.addPearls(g.n);
    else if (g.k === 'food2') { s.food2[g.id] = (s.food2[g.id] | 0) + g.n; AA.emit('hud'); }
    else if (g.k === 'glitter') { s.glitter = (s.glitter | 0) + g.n; AA.emit('hud'); }
    else if (g.k === 'glitterBig') { s.glitterBig = (s.glitterBig | 0) + g.n; AA.emit('hud'); }
    else if (g.k === 'deco') { s.storage = s.storage || []; s.storage.push({ type: g.id }); AA.emit('storage'); }
    else if (g.k === 'wall') { if (s.walls.indexOf(g.id) < 0) s.walls.push(g.id); AA.emit('hud'); }
    else if (g.k === 'fx') { if (!Array.isArray(s.fxGift)) s.fxGift = []; if (s.fxGift.indexOf(g.id) < 0) s.fxGift.push(g.id); }
    else if (g.k === 'egg' || g.k === 'fish') { const t = placeEgg(g); if (!t) return { wait: true }; return { tank: t }; }
    return {};
  }
  /* Türchen öffnen: { ok, n, gift, info } oder { ok: false, why } */
  AA.adventOpen = function (n) {
    n = n | 0;
    if (!AA.state || !GIFTS[n]) return { ok: false, why: 'unknown' };
    if (!AA.seasonNow().advent) return { ok: false, why: 'over' };
    const A = adv();
    if (A.o.indexOf(n) >= 0) return { ok: false, why: 'open' };
    const c = AA.adventCan(n);
    if (c !== 'yes') return { ok: false, why: c };
    A.o.push(n);
    const g = GIFTS[n], info = give(g);
    if (info.wait && A.w.indexOf(n) < 0) A.w.push(n);
    if (g.plus) give(g.plus);
    if (n === BOOT.door) A.bd = dayKey(today());
    if (A.o.length === 24 && !A.tr && AA.awardTrophy) { A.tr = 1; AA.awardTrophy('trophy_advent', 'Alle 24 Türchen im Adventskalender ' + A.y); info.trophy = true; }
    return { ok: true, n: n, gift: g, info: info };
  };
  /* wartende Tiere und Eier nachliefern, sobald ein passendes Becken Platz hat: [{ n, tank }] */
  AA.adventEggRetry = function () {
    const s = AA.state; if (!s || !s.advent || AA.visit) return null;
    const A = adv(), out = [];
    A.w.slice().forEach(function (n) { const t = placeEgg(GIFTS[n]); if (t) { A.w.splice(A.w.indexOf(n), 1); out.push({ n: n, tank: t }); } });
    return out.length ? out : null;
  };
  function waitText(n) { const g = GIFTS[n], d = AA.FISH_BY[g.sp]; return (g.k === 'fish' ? '💎 Dein ' : '🥚 Dein Ei: ') + (d ? d.name : g.sp); }
  /* Nikolausstiefel: einmal am Tag (bis 6. Januar) 10 Prisen Futter – egal, ob er im Becken steht oder im Lager liegt */
  function dayKey(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  AA.adventBoot = function () {
    const s = AA.state; if (!s || AA.visit || !s.advent || !AA.seasonNow().advent) return 0;
    const A = adv(), d = today(), k = dayKey(d);
    if (A.o.indexOf(BOOT.door) < 0 || A.bd === k || AA.adventCan(1, d) !== 'yes') return 0;
    A.bd = k; AA.addFood(BOOT.food);
    return BOOT.food;
  };

  /* ---------- Fenster ---------- */
  function html() {
    const A = adv(), d = today(), before = d.getMonth() === 10, src = AA.assets.src('ui/advent');
    let doors = '', k = 0;
    ROWS.forEach(function (r) {
      COLS.forEach(function (c) {
        const n = NUMS[k], open = A.o.indexOf(n) >= 0, can = !open && AA.adventCan(n, d) === 'yes', L = AA.adventLabel(n);
        const dw = c[1] - c[0] + 1, dh = r[1] - r[0] + 1;
        const leaf = 'background-size:' + pct(W / dw) + ' ' + pct(H / dh) + ';background-position:' + pct(c[0] / (W - dw)) + ' ' + pct(r[0] / (H - dh));      // die gemalte Tür selbst (Bild über --adv, einmal je Fenster)
        doors += '<button class="adv-door' + (open ? ' open' : '') + (can ? ' can' : '') + (!open && !can ? ' shut' : '') + '" data-act="advdoor" data-id="' + n + '" title="Türchen ' + n + (open ? ': ' + esc(L.txt) : (can ? ' – öffnen!' : '')) + '" style="left:' + pct(c[0] / W) + ';top:' + pct(r[0] / H) +
          ';width:' + pct(dw / W) + ';height:' + pct(dh / H) + '"><i class="in"><b>' + L.ico + '</b><small>' + esc(L.sh) + '</small></i><i class="leaf" style="' + leaf + '"></i><span>' + n + '</span></button>';
        k++;
      });
    });
    const can = AA.adventOpenable(), left = 24 - A.o.length;
    const note = before ? 'Ab 1. Dezember öffnest du hier jeden Tag ein Türchen – verpasste kannst du bis 6. Januar nachholen.'
      : (can ? can + (can === 1 ? ' Türchen wartet' : ' Türchen warten') + ' auf dich – einfach antippen!' : (left ? 'Morgen geht das nächste Türchen auf. 🎄' : 'Alle 24 Türchen offen – frohe Weihnachten! 🎅'));
    const egg = A.w.length ? '<div class="adv-egg">' + A.w.map(function (n) { return esc(waitText(n)); }).join(' · ') + ' – ' + (A.w.length > 1 ? 'warten' : 'wartet') + ': mach Platz in einem Becken (nicht im Tiefsee-Becken), dann kommt es von allein.</div>' : '';
    return '<div class="m-head"><div class="m-title">🎄 Adventskalender' + (before ? ' <small class="adv-soon">ab 1. Dezember</small>' : '') + '</div><div style="flex:1"></div><button class="x" data-act="close" title="Schließen">✕</button></div>' +
      '<div class="adv-wrap' + (before ? ' before' : '') + '" style="--adv:url(\'' + src + '\')"><img class="adv-img" src="' + src + '" alt="">' + doors + '</div>' + egg +
      '<div class="adv-note">' + note + '</div>';
  }
  UI.openAdvent = function () {
    retryToast();
    UI.open('advent', html(), 'advent');
    AA.assets.refreshImgs();                           // im Netz: Platzhalter, bis das Päckchen u-advent da ist (setzt sich dann von selbst ein)
    let tries = 0;
    (function leaves() {                               // die Türflügel zeigen dasselbe Bild – sobald es da ist, einsetzen
      const w = document.querySelector('#modal .adv-wrap'); if (!w || UI.modalKind !== 'advent') return;
      if (AA.assets.get('ui/advent')) { w.style.setProperty('--adv', 'url(\'' + AA.assets.src('ui/advent') + '\')'); return; }
      if (++tries < 40) setTimeout(leaves, 250);
    })();
    if (AA.audio) AA.audio.play('sparkle');
  };
  UI.xmasClick = function (act, id) {
    if (act !== 'advdoor') return false;
    const r = AA.adventOpen(+id);
    if (!r.ok) {
      if (r.why === 'later') { const d = today(); UI.toast('🎄 Türchen ' + id + ' geht am ' + id + '. Dezember auf' + (d.getMonth() === 10 ? ' – noch ein bisschen Geduld!' : '.'), 'warn'); }
      else if (r.why === 'open') UI.toast('🎁 Türchen ' + id + ': ' + esc(giftLabel(GIFTS[+id]).txt) + ' – schon abgeholt.');
      return true;
    }
    const L = AA.adventLabel(r.n), g = r.gift, big = r.n === 24 || g.k === 'fish';
    const el = document.querySelector('#modal .adv-door[data-id="' + r.n + '"]');
    if (el) { el.classList.remove('can'); el.classList.add('opening'); el.title = 'Türchen ' + r.n + ': ' + L.txt; }
    AA.audio.play(big ? 'level' : 'chest');
    if (big && UI.confetti) UI.confetti(g.k === 'fish' ? 90 : 60);
    let where = '!';
    if (r.info.wait) where = ' – ' + (g.k === 'fish' ? 'er wartet' : 'es wartet') + ', bis in einem Becken Platz ist (nicht im Tiefsee-Becken).';
    else if (r.info.tank) where = g.k === 'fish' ? ' – schwimmt jetzt in „' + esc(r.info.tank.name) + '“. Er ist geschützt 🔒 – den gibt es nie wieder!' : ' – liegt in „' + esc(r.info.tank.name) + '“.';
    else if (g.k === 'deco') where = r.n === BOOT.door ? ' – liegt im Deko-Lager. Bis 6. Januar füllt er sich jeden Tag mit ' + BOOT.food + ' Prisen Futter.' : ' – liegt im Deko-Lager.';
    else if (g.k === 'wall') where = ' – gehört dir: Shop → Kies & Hintergrund.';
    else if (g.k === 'fx') where = ' – gehört dir: Shop → Aquarien → Becken-Effekt.';
    UI.toast('🎁 <b>Türchen ' + r.n + ':</b> ' + esc(L.txt) + where + (r.info.trophy ? ' 🏆 <b>Alle 24 Türchen!</b> Der Adventskalender-Pokal liegt im Deko-Lager.' : ''), 'gold');
    AA.save(); UI.refresh(); syncBtn();
    setTimeout(function () { if (UI.modalKind === 'advent') { const g = document.querySelector('#modal .adv-note'); if (g) { const can = AA.adventOpenable(); g.textContent = can ? can + (can === 1 ? ' Türchen wartet' : ' Türchen warten') + ' auf dich – einfach antippen!' : 'Morgen geht das nächste Türchen auf. 🎄'; } } }, 50);
    return true;
  };
  /* Knopf am linken Rand: nur in der Weihnachtszeit, nicht beim Besuch bei Freunden. Roter Punkt = Türchen, die aufgehen dürfen; vor Dezember „ab 1.12.“ */
  function syncBtn() {
    const stage = $('#stage');
    if (!stage || !AA.state) return;
    let b = $('#advent-btn');
    const on = AA.seasonNow().advent && !AA.visit;
    if (!b) {
      if (!on) return;
      b = document.createElement('button');
      b.id = 'advent-btn'; b.title = 'Adventskalender';
      b.innerHTML = '<span class="soon"></span><img alt="" src="' + AA.assets.src('prop/advent_btn') + '"><b>Advent</b>';
      b.addEventListener('click', function (e) { e.stopPropagation(); UI.openAdvent(); });
      stage.appendChild(b);
    }
    b.classList.toggle('hidden', !on);
    if (!on) return;
    const n = AA.adventOpenable(), before = today().getMonth() === 10, sp = b.querySelector('.soon'), txt = before ? 'ab 1.12.' : (n ? String(n) : '');
    if (sp && sp.textContent !== txt) sp.textContent = txt;
    if (sp) sp.classList.toggle('hidden', !txt);
    b.classList.toggle('ready', n > 0);
    if (retryToast()) AA.save();
    const boot = AA.adventBoot();
    if (boot) { UI.toast('🥾 Der Nikolausstiefel ist wieder voll: <b>+' + boot + ' Prisen Futter</b>!', 'gold'); AA.save(); }
  }
  function retryToast() {                              // wartende Tiere und Eier aus dem Kalender: angekommen?
    if (!AA.state || !AA.state.advent || !(AA.state.advent.w || []).length) return false;
    const got = AA.adventEggRetry(); if (!got) return false;
    got.forEach(function (x) { UI.toast(esc(waitText(x.n)) + ' aus dem Adventskalender ' + (GIFTS[x.n].k === 'fish' ? 'schwimmt' : 'liegt') + ' jetzt in „' + esc(x.tank.name) + '“!', 'gold'); });
    return true;
  }
  UI.xmasInit = function () {
    syncBtn();
    setInterval(syncBtn, 2000);                        // Weihnachtszeit beginnt/endet, Besuch bei Freunden an/aus, neuer Tag
  };
})(window.AA);
