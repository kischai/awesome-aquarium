'use strict';
/* Awesome Aquarium – Weihnachten: der Adventskalender ist abgebaut (Runde 27a, Ende Dezember 2026).
   Bis Runde 26 saß in der Weihnachtszeit links ein Knopf „Advent“ mit 24 Türchen (Runde 18/19/23a). Knopf und Fenster gibt es nicht mehr;
   Türchen, die bis dahin nicht geöffnet waren, bleiben zu (Damians Entscheidung vom 27.12.2026 – kein Nachliefern).
   Was diese Datei bis zum Ende der Saison noch tut:
   1. Tiere und Eier aus schon geöffneten Türchen, die gerade keinen Platz finden, warten weiter in s.advent.w und kommen von allein,
      sobald ein Becken Platz hat.
   2. Der Nikolausstiefel (Türchen 6) füllt sich weiter bis 6. Januar jeden Tag (s.advent.bd = Tag der letzten Füllung) – so steht es an ihm dran.
   Die Sachen aus dem Kalender selbst (advent: Nummer in js/data.js) bleiben, wie sie sind: nie im Shop, nicht zu vervielfältigen.
   Spielstand: s.advent = { y: Saison-Jahr (Dezember), o: [geöffnete Nummern], w: [wartende Nummern], bd, tr: 1 = Pokal vergeben }.
   Für Tests: window.AA_DATE = '2026-12-28'. Nach dem 6. Januar 2027 kann diese Datei bis auf Punkt 1 ganz weg. */
(function (AA) {
  const UI = AA.ui, esc = AA.esc;
  /* Die Türchen mit einem Tier oder Ei – nur die können noch auf Platz warten (Kalender 2026) */
  const GIFTS = { 5: { k: 'fish', sp: 'diamondclown' }, 8: { k: 'egg', sp: 'xmaspuffer' }, 13: { k: 'egg', sp: 'luciajelly' }, 24: { k: 'egg', sp: 'xmasnarwhal' } };
  const BOOT = { door: 6, food: 10 };                  // Nikolausstiefel: jeden Tag bis 6. Januar 10 Prisen Futter

  function today() { return window.AA_DATE ? new Date(window.AA_DATE + 'T12:00:00') : new Date(AA.nowMs ? AA.nowMs() : Date.now()); }
  function seasonYear(d) { return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); }
  function dayKey(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  /* Läuft die Saison dieses Kalenders (A.y) noch? Dezember und 1. bis 6. Januar. */
  function inSeason(A, d) {
    if (A.y !== seasonYear(d)) return false;
    const m = d.getMonth() + 1;
    return m === 12 || (m === 1 && d.getDate() <= 6);
  }
  /* Der Kalender im Spielstand – aufgeräumt, aber nie neu angelegt (null = diesen Spielstand gab es zur Kalender-Zeit noch nicht) */
  function adv() {
    const s = AA.state, A = s && s.advent;
    if (!A || typeof A !== 'object' || Array.isArray(A)) return null;
    if (!Array.isArray(A.o)) A.o = [];
    A.o = A.o.filter(function (n, i, a) { return n >= 1 && n <= 24 && a.indexOf(n) === i; });
    if (!Array.isArray(A.w)) A.w = [];
    if (A.egg) { if (A.w.indexOf(24) < 0 && A.o.indexOf(24) >= 0) A.w.push(24); delete A.egg; }      // alter Spielstand (Runde 19): Ei von Türchen 24 wartete
    A.w = A.w.filter(function (n, i, a) { return GIFTS[n] && (GIFTS[n].k === 'egg' || GIFTS[n].k === 'fish') && A.o.indexOf(n) >= 0 && a.indexOf(n) === i; });
    return A;
  }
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
      t.eggs.push(e);
      AA.emit('tankChanged');
      return t;
    }
    return null;
  }

  /* ---------- 1. wartende Tiere und Eier nachliefern, sobald ein passendes Becken Platz hat ---------- */
  function waitText(n) { const g = GIFTS[n], d = AA.FISH_BY[g.sp]; return (g.k === 'fish' ? '💎 Dein ' : '🥚 Dein Ei: ') + (d ? d.name : g.sp); }
  AA.adventEggRetry = function () {
    const s = AA.state; if (!s || AA.visit) return null;
    const A = adv(); if (!A || !A.w.length) return null;
    const out = [];
    A.w.slice().forEach(function (n) { const t = placeEgg(GIFTS[n]); if (t) { A.w.splice(A.w.indexOf(n), 1); out.push({ n: n, tank: t }); } });
    return out.length ? out : null;
  };
  /* ---------- 2. Nikolausstiefel: einmal am Tag (bis 6. Januar) 10 Prisen Futter – egal, ob er im Becken steht oder im Lager liegt ---------- */
  AA.adventBoot = function () {
    const s = AA.state; if (!s || AA.visit) return 0;
    const A = adv(); if (!A) return 0;
    const d = today(), k = dayKey(d);
    if (A.o.indexOf(BOOT.door) < 0 || A.bd === k || !inSeason(A, d)) return 0;
    A.bd = k; AA.addFood(BOOT.food);
    return BOOT.food;
  };

  function tick() {
    const s = AA.state;
    if (!AA.ready || !s || !s.intro || AA.visit || AA.frozen || !s.advent) return;
    const got = AA.adventEggRetry();
    if (got) {
      got.forEach(function (x) { UI.toast(esc(waitText(x.n)) + ' aus dem Adventskalender ' + (GIFTS[x.n].k === 'fish' ? 'schwimmt' : 'liegt') + ' jetzt in „' + esc(x.tank.name) + '“!', 'gold'); });
      AA.save();
    }
    const boot = AA.adventBoot();
    if (boot) { UI.toast('🥾 Der Nikolausstiefel ist wieder voll: <b>+' + boot + ' Prisen Futter</b>!', 'gold'); AA.save(); }
  }
  /* Start (js/main.js): nur noch die beiden Punkte oben, alle paar Sekunden */
  UI.xmasInit = function () { setInterval(tick, 4000); };
})(window.AA);
