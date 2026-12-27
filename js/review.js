'use strict';
/* Awesome Aquarium – Runde 27a: Jahresrückblick „Dein Aquarium <Jahr>“
   Wann: beim ersten Start im Januar – eine Karte mit den Zahlen des abgelaufenen Jahres. Danach jederzeit wieder unter
   Einstellungen → Deine Bilanz (die Zahlen sind dann eingefroren, die Karte sieht immer gleich aus).
   Woher: aus den Zählern, die das Spiel ohnehin führt (s.stats), dem Sammelbuch und den Becken. Die Zähler laufen seit dem ersten Tag mit;
   das Spiel gibt es erst seit 2026, also ist „alles bisher“ beim ersten Mal genau das Jahr 2026. Beim Einfrieren merkt sich der Spielstand
   die Zählerstände (s.rev.c) – nächstes Jahr zählt dann nur, was seitdem dazukam.
   Spielstand: s.rev = { y: Jahr, at: wann eingefroren, seen: 1 = Karte gezeigt, skip: 1 = keine Karte (erst im neuen Jahr angefangen),
     d: { … Zahlen der Karte … }, c: { … Zählerstände … } }.
   Alles kommt aus dem eigenen Spielstand – die Karte fragt die Wolke nicht (eine Familien-Zeile mit Helfern, Herzen und Geschenken war
   geplant, Damian hat sie am 27.12.2026 gestrichen).
   Für Tests: window.AA_DATE = '2027-01-01'; AA.review.open() zeigt die Karte sofort. */
(function (AA) {
  const UI = AA.ui, esc = AA.esc, fmt = AA.fmt;
  const R = AA.review = {};
  const FIRST = 2026;                                  // das erste Jahr mit Rückblick
  const COUNT = ['hatched', 'raised', 'eggs', 'earned', 'bites', 'cleans', 'trained', 'sold', 'soldCoins', 'bought', 'ordersDone', 'mkSold', 'mkBought', 'hunts', 'chests', 'quests', 'variants', 'photos', 'decoBought'];
  function S() { return AA.state; }
  function today() { return window.AA_DATE ? new Date(window.AA_DATE + 'T12:00:00') : new Date(); }
  function num(x) { x = Math.round(+x || 0); return isFinite(x) && x > 0 ? x : 0; }
  function counters(s) { const st = s.stats || {}, c = {}; COUNT.forEach(function (k) { c[k] = num(st[k]); }); return c; }

  /* ---------- Zahlen zusammentragen ---------- */
  function build(Y) {
    const s = S(), now = counters(s), prev = s.rev && s.rev.y === Y - 1 && s.rev.c ? s.rev.c : null;
    const dl = function (k) { return Math.max(0, now[k] - (prev ? num(prev[k]) : 0)); };
    const a = new Date(Y, 0, 1).getTime(), b = new Date(Y + 1, 0, 1).getTime(), born = Math.min(b, Math.max(a, +s.created || a));
    const day0 = new Date(born); day0.setHours(0, 0, 0, 0);      // Kalendertage: vom ersten Tag bis Silvester, beide mitgezählt
    const d = { days: Math.max(1, Math.round((b - day0.getTime()) / 86400000)), since: born > a ? born : 0, level: s.level | 0, tanks: s.tanks.length, fish: 0,
      hatched: dl('hatched'), raised: dl('raised'), earned: dl('earned'), bites: dl('bites'), cleans: dl('cleans'), trained: dl('trained'),
      sold: dl('sold'), orders: dl('ordersDone'), market: dl('mkSold') + dl('mkBought'), hunts: dl('hunts'), vars: dl('variants') };
    const ttl = AA.titleOf ? AA.titleOf() : null;
    if (ttl) d.title = (ttl.ico ? ttl.ico + ' ' : '') + ttl.name;
    try { const C = AA.bookCounts(); d.species = C.species; d.speciesMax = C.speciesMax; } catch (e) { d.species = 0; d.speciesMax = 0; }
    d.trophies = (Array.isArray(s.trophies) ? s.trophies : []).filter(function (t) { return t && +t.at >= a && +t.at < b; }).length;
    /* ältester und wertvollster Bewohner (Geschenke mit festem Wert zählen beim Wert nicht mit – die hat jeder gleich) */
    let old = null, top = null; const per = {};
    s.tanks.forEach(function (t) {
      (t.fish || []).forEach(function (f) {
        const def = AA.FISH_BY[f.sp]; if (!def) return;
        d.fish++; per[f.sp] = (per[f.sp] || 0) + 1;
        const age = (+s.clock || 0) - (+f.born || 0);
        if (isFinite(age) && age > 0 && (!old || age > old.age)) old = { f: f, age: age, t: t };
        if (!def.fixedValue) { let v = 0; try { v = AA.fishValue(f); } catch (e) { v = 0; } if (v > 0 && (!top || v > top.v)) top = { f: f, v: v, t: t }; }
      });
    });
    const pack = function (x) { return { n: String(x.f.name || '').slice(0, 24), sp: x.f.sp, v: x.f.v || '', tank: String(x.t.name || '').slice(0, 30) }; };
    /* Die Spiel-Uhr lief in den ersten Runden schneller als die echte Zeit: Kein Fisch ist länger da als das Aquarium selbst. */
    const life = Math.max(0, (b - (+s.created || b)) / 1000);
    if (old) { const age = Math.min(old.age, life || old.age); d.old = pack(old); d.old.days = Math.floor(age / 86400); d.old.hours = Math.floor(age / 3600); }
    if (top) { d.top = pack(top); d.top.val = top.v; }
    /* Lieblingsart: von der schwimmen gerade die meisten bei dir (ab 3 – sonst ist es keine Vorliebe) */
    let fav = null;
    Object.keys(per).forEach(function (sp) { if (per[sp] >= 3 && (!fav || per[sp] > fav.n)) fav = { sp: sp, n: per[sp] }; });
    if (fav) d.fav = fav;
    return { y: Y, at: Date.now(), d: d, c: now };
  }
  /* Steht ein Rückblick an? Legt ihn beim ersten Start im neuen Jahr an (friert die Zahlen ein). true = es gibt eine Karte für das Vorjahr. */
  R.ensure = function () {
    const s = S(); if (!s || AA.visit || AA.loadingGuest || !s.intro || !s.stats || !Array.isArray(s.tanks)) return false;
    const Y = today().getFullYear() - 1;
    if (Y < FIRST) return false;
    if (s.rev && s.rev.y >= Y) return s.rev.y === Y && !s.rev.skip && !!s.rev.d;
    if (new Date(+s.created || Date.now()).getFullYear() > Y) { s.rev = { y: Y, at: Date.now(), skip: 1, c: counters(s) }; return false; }      // erst im neuen Jahr angefangen
    s.rev = build(Y);
    return true;
  };
  R.have = function () { const s = S(); return !!(s && s.rev && s.rev.d && !s.rev.skip); };
  /* Zeile für „Neu im Aquarium“ (js/ui.js) */
  R.newsLine = function () {
    const d = today();
    if (d.getFullYear() === FIRST) return '🎆 <b>Am 1. Januar</b> wartet dein Jahresrückblick „Dein Aquarium ' + FIRST + '“ auf dich.';
    return R.have() || R.ensure() ? '🎆 <b>Dein Jahresrückblick</b> „Dein Aquarium ' + S().rev.y + '“ ist da – er kommt gleich, und später findest du ihn unter Einstellungen → Deine Bilanz.' : '';
  };
  /* Knopf in den Einstellungen (js/ui.js, „Deine Bilanz“) */
  R.settingBtn = function () { return R.have() ? '<div class="row"><button class="btn sm" data-act="review">🎆 Rückblick ' + S().rev.y + '</button></div>' : ''; };

  /* ---------- Karte ---------- */
  function thumb(sp) { return '<img class="rv-pic" alt="" src="' + AA.assets.thumb('fish/' + sp + '_m', true) + '">'; }
  function tile(ico, val, label) { return '<div class="rv-tile"><i>' + ico + '</i><b>' + val + '</b><span>' + label + '</span></div>'; }
  function many(n, one, more) { return n === 1 ? one : more; }
  function html() {
    const s = S(), V = s.rev, d = V.d, me = AA.me ? AA.me() : { name: '' }, rows = [];
    const tiles = [tile('🥚', fmt(d.hatched), many(d.hatched, 'Ei geschlüpft', 'Eier geschlüpft')), tile('🪙', fmt(d.earned), 'Münzen verdient'),
      tile('🐟', fmt(d.raised), many(d.raised, 'Fisch großgezogen', 'Fische großgezogen')), tile('🥫', fmt(d.bites), 'Bissen gefüttert'),
      tile('🧽', fmt(d.cleans), 'Bürstenstriche'), tile('📖', fmt(d.species) + (d.speciesMax ? '<em> / ' + fmt(d.speciesMax) + '</em>' : ''), 'Arten im Sammelbuch')];
    if (d.old) { const o = d.old, days = num(o.days); rows.push('<div class="rv-row">' + thumb(o.sp) + '<div><b>Ältester Bewohner: ' + esc(o.n) + '</b><small>' + esc(AA.speciesName(o.sp, o.v)) + ' · seit ' +
      (days >= 1 ? fmt(days) + many(days, ' Tag', ' Tagen') : Math.max(1, num(o.hours)) + many(Math.max(1, num(o.hours)), ' Stunde', ' Stunden')) + ' bei dir' + (o.tank ? ' · in „' + esc(o.tank) + '“' : '') + '</small></div></div>'); }
    if (d.top) { const o = d.top; rows.push('<div class="rv-row">' + thumb(o.sp) + '<div><b>Wertvollster Fisch: ' + esc(o.n) + '</b><small>' + esc(AA.speciesName(o.sp, o.v)) + ' · ' + fmt(o.val) + ' Münzen wert' + (o.tank ? ' · in „' + esc(o.tank) + '“' : '') + '</small></div></div>'); }
    if (d.fav) rows.push('<div class="rv-row">' + thumb(d.fav.sp) + '<div><b>Lieblingsart: ' + esc(AA.speciesName(d.fav.sp)) + '</b><small>' + fmt(d.fav.n) + ' davon schwimmen bei dir – mehr als von jeder anderen Art</small></div></div>');
    const more = [];
    if (d.trained) more.push('🎓 ' + fmt(d.trained) + many(d.trained, ' Trick beigebracht', ' Tricks beigebracht'));
    if (d.orders) more.push('📦 ' + fmt(d.orders) + many(d.orders, ' Kundenauftrag erfüllt', ' Kundenaufträge erfüllt'));
    if (d.market) more.push('🤝 ' + fmt(d.market) + many(d.market, ' Handel am Freunde-Markt', '-mal am Freunde-Markt gehandelt'));
    if (d.vars) more.push('✨ ' + fmt(d.vars) + many(d.vars, ' Farbvariante entdeckt', ' Farbvarianten entdeckt'));
    if (d.hunts) more.push('🧭 ' + fmt(d.hunts) + many(d.hunts, ' Schatzsuche', ' Schatzsuchen'));
    if (d.trophies) more.push('🏆 ' + fmt(d.trophies) + many(d.trophies, ' Pokal gewonnen', ' Pokale gewonnen'));
    const sub = [d.since ? 'dabei seit dem ' + new Date(d.since).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }) : 'das ganze Jahr dabei', 'Level ' + d.level,
      fmt(d.tanks) + many(d.tanks, ' Becken', ' Becken'), fmt(d.fish) + ' Bewohner'].join(' · ');
    return '<div class="rv"><button class="x" data-act="close" title="Schließen">✕</button>' +
      '<div class="rv-head"><div class="rv-year">' + V.y + '</div><div class="rv-h">Dein Aquarium ' + V.y + '</div>' +
      '<div class="rv-sub">' + (me.name && me.name !== 'Du' ? '<b>' + esc(me.name) + '</b> · ' : '') + sub + (d.title ? '<br>' + esc(d.title) : '') + '</div></div>' +
      '<div class="rv-tiles">' + tiles.join('') + '</div>' +
      '<div class="rv-rows">' + rows.join('') + '</div>' +
      (more.length ? '<div class="rv-more">' + more.join(' · ') + '</div>' : '') +
      '<div class="rv-foot"><button class="btn green lg" data-act="close">Auf ein schönes ' + (V.y + 1) + '! 🎆</button></div></div>';
  }
  R.open = function () {
    if (!R.have() && !R.ensure()) return false;
    const s = S(), first = !s.rev.seen;
    s.rev.seen = 1;
    UI.open('review', html(), 'mid review');
    if (AA.assets.refreshImgs) AA.assets.refreshImgs();
    if (first) { AA.save(); if (UI.confetti) setTimeout(function () { if (UI.modalKind === 'review') UI.confetti(70); }, 300); if (AA.audio) AA.audio.play('win'); }
    else if (AA.audio) AA.audio.play('click');
    return true;
  };
  /* Beim Start: im Januar einmal von allein – sobald kein anderes Fenster offen ist (erst „Neu im Aquarium“ und „Willkommen zurück“) */
  R.boot = function () {
    const s = S();
    if (!AA.ready || !s || AA.visit || AA.frozen || !s.intro) { setTimeout(R.boot, 2500); return; }
    if (!R.ensure() || s.rev.seen || today().getMonth() !== 0) return;
    if (UI.modalKind) { setTimeout(R.boot, 2500); return; }
    R.open();
  };
  UI.reviewClick = function (act) {
    if (act !== 'review') return false;
    if (!R.open()) UI.toast('🎆 Den Jahresrückblick gibt es ab dem 1. Januar.');
    return true;
  };
  UI.reviewInit = function () { setTimeout(R.boot, 4000); };
})(window.AA);
