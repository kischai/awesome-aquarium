'use strict';
/* Awesome Aquarium – Runde 12, Oberfläche: Licht-Studio (Shop → Aquarien), Pokal-Meldungen, Becken-Hilfe im Besuch, Geschenke.
   Was ohne Netz geht, läuft mit Testi; mit der Familie über js/cloud.js (help_friend, my_helps, send_gift, my_gifts, today_done).
   Merkzettel auf diesem Gerät (localStorage „aa-r12“): wem heute schon geholfen / geschenkt wurde, Belohnungen aus Besuchen (werden zu
   Hause gutgeschrieben – im Besuch ist der Spielstand des Freundes geladen und wird nicht gespeichert). */
(function (AA) {
  const UI = AA.ui, LS = 'aa-r12';
  const esc = AA.esc, fmt = function (n) { return AA.fmt ? AA.fmt(n) : String(n); };
  const HELP = { coins: 150, xp: 40 };
  function $(s) { return document.querySelector(s); }
  function store() { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } }
  function keep(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* voll: egal */ } }
  function today() { return AA.today ? AA.today() : new Date().toISOString().slice(0, 10); }
  function dayList(st, k) { const d = today(); if (!st[k] || st[k].day !== d) st[k] = { day: d, ids: [] }; return st[k].ids; }

  /* ================= Pokale ================= */
  AA.on('trophy', function (id, why) {
    const d = AA.DECO_BY[id]; if (!d) return;
    if (d.theme) { AA.save(); return; }                // Runde 19: Pokal eines Themen-Sets – das feiert js/themesui.js
    if (UI.toast) UI.toast('🏆 <b>Neuer Pokal: ' + esc(d.name) + '</b> – ' + esc(why || '') + '. Er liegt im Deko-Lager – stell ihn ins Becken und gib ein bisschen an. 😎', 'gold');
    AA.audio.play('sparkle'); AA.save();
  });

  /* ================= Licht-Studio (Shop → Aquarien) ================= */
  UI.lightCard = function () {
    const s = AA.state, t = AA.tank(), cur = t.light || 'natur';
    let h = '<div class="card wide lightstudio"><div class="pic emoji">💡</div><div class="nm">Licht-Studio <small class="tagline">für „' + esc(t.name) + '“</small></div>' +
      '<div class="info">Lichtfarbe für dieses Becken – einmal gekauft, in jedem Becken nutzbar. Zählt in die Schönheits-Note (bis +4).</div><div class="ls-grid">';
    AA.LIGHTS.forEach(function (L) {
      const own = AA.lightOwned(L.id), on = cur === L.id;
      h += '<button class="ls-btn' + (on ? ' on' : '') + (own ? '' : ' buy') + '" data-act="r12-light" data-id="' + L.id + '" title="' + esc(L.info) + '"' + (!own && s.coins < L.price ? ' disabled' : '') + '>' +
        '<span class="ls-ico">' + L.ico + '</span><b>' + esc(L.name) + '</b><small>' + (on ? '✓ an' : (own ? 'einschalten' : '🪙 ' + fmt(L.price))) + '</small></button>';
    });
    const rOwn = !!s.raysOwned, rOn = !!t.rays;
    h += '<button class="ls-btn' + (rOn ? ' on' : '') + (rOwn ? '' : ' buy') + '" data-act="r12-rays" data-id="' + (rOn ? 0 : 1) + '"' + (!rOwn && s.coins < AA.RAYS.price ? ' disabled' : '') + ' title="Kräftigere, bewegte Lichtstrahlen von oben">' +
      '<span class="ls-ico">🔦</span><b>Lichtstrahlen</b><small>' + (rOn ? '✓ an – ausschalten' : (rOwn ? 'einschalten' : '🪙 ' + fmt(AA.RAYS.price))) + '</small></button>';
    return h + '</div></div>';
  };

  /* ================= Geschenke ================= */
  function giftPool() {
    const lvl = AA.state.level;
    return AA.DECO.filter(function (d) { return !d.crawl && !d.trophy && !d.fixed && !d.unique && !d.daily && !d.prestige && d.price > 0 && d.price <= 140 && d.lvl <= lvl; });
  }
  AA.rollGift = function () {
    const r = Math.random();
    if (r < 0.06) {                                   // ganz selten: ein Ei
      const pool = AA.FISH.filter(function (f) { return !f.hybrid && !f.special && !f.advent && !f.bday && !f.breedOnly && !f.ocean && !f.deep && !f.prehist && f.lvl <= AA.state.level; });
      if (pool.length) return { kind: 'egg', item: AA.pick(pool).id, amount: 1 };
    }
    if (r < 0.34) { const p = giftPool(); if (p.length) return { kind: 'deco', item: AA.pick(p).id, amount: 1 }; }
    return { kind: 'food', item: null, amount: 8 + Math.floor(Math.random() * 13) };
  };
  function giftText(g) {
    if (g.kind === 'food') return g.amount + ' Prisen Futter 🍽️';
    if (g.kind === 'deco') return (AA.DECO_BY[g.item] ? AA.DECO_BY[g.item].name : 'ein Deko-Stück') + ' (liegt im Lager) 🪸';
    return 'ein Ei: ' + (AA.FISH_BY[g.item] ? AA.FISH_BY[g.item].name : 'Überraschung') + ' 🥚';
  }
  /* Geschenk einbuchen (zu Hause): Futter, Deko ins Lager, Ei in ein passendes Becken mit Platz (sonst Münzen) */
  AA.applyGift = function (g) {
    const s = AA.state;
    if (g.kind === 'food') { AA.addFood(Math.max(1, Math.min(50, g.amount | 0))); return giftText(g); }
    if (g.kind === 'deco' && AA.DECO_BY[g.item] && !AA.DECO_BY[g.item].trophy) { s.storage = s.storage || []; s.storage.push({ type: g.item }); AA.emit('storage'); return giftText(g); }
    if (g.kind === 'egg' && AA.FISH_BY[g.item]) {
      const def = AA.FISH_BY[g.item];
      for (let i = 0; i < s.tanks.length; i++) {
        const t = s.tanks[i];
        if (!AA.livesIn(def, t) || AA.count(t) >= AA.cap(t)) continue;
        t.eggs.push({ id: AA.uid(), sp: def.id, x: 640 + AA.rand(-200, 200), z: AA.rand(0.3, 0.8), hatch: def.hatch, total: def.hatch, gift: 1 });
        AA.emit('tankChanged');
        return giftText(g) + ' – liegt in „' + esc(t.name) + '“';
      }
      AA.addCoins(Math.round(def.price * 0.6), false);
      return 'ein Ei (' + esc(def.name) + ') – leider war kein Platz, dafür gibt es ' + fmt(Math.round(def.price * 0.6)) + ' Münzen';
    }
    AA.addFood(10); return '10 Prisen Futter 🍽️';
  };
  /* ================= Runde 23p: Sonder-Geschenke aus der Wolke (Geburtstags-Paket) =================
     Ein Paket schickt nur der Entwickler per SQL an genau ein Konto (gifts.kind = 'special', item = Schlüssel unten; Migration 20261129110000).
     Ablauf: homeTick fragt my_special → AA.applySpecial bucht ein (s.specials merkt sich den Schlüssel: nie doppelt) → speichern → claim_special.
     Tiere ohne Platz warten in s.spWait und kommen von allein, sobald ein Becken Platz hat. Die Karte (s.spCard) erscheint, sobald kein anderes
     Fenster offen ist – auch nach einem Neuladen. Namen stehen nicht im Code; wer es bekommt, entscheidet allein die Zeile in der Datenbank. */
  AA.SPECIAL = {
    papa26: { coins: 100000, pearls: 1000, fish: [['mondriandiscus', 'Piet', 'm']], deco: ['mhreplica', 'derrote', 'bohrmaschine', 'notinyhats'],
      trophy: ['trophy_bestdad', 'Best Dad Ever – Geburtstag 2026'], card: 'bday',
      title: '🎂 Alles Gute zum Geburtstag, Papa! 🎉', sub: 'Das ganze Aquarium feiert mit dir. Dein Geburtstags-Paket gibt es genau einmal – nur für dich:',
      items: [['🏍️', 'mhreplica'], ['🚗', 'derrote', ' (GZ FM 360)'], ['🔧', 'bohrmaschine'], ['🪧', 'notinyhats']] },
    /* Runde 23s (05.12.2026): Geburtstags-Paket für Mama im Sissi-Stil – drei Tiere, Deko, Krabbler, Kulisse (walls = gehört ihr danach) */
    mama26: { coins: 100000, pearls: 1000, fish: [['sissi', 'Sissi', 'f'], ['franz', 'Franz', 'm'], ['lipizzaner', 'Lipizzaner', 'm']],
      deco: ['schoenbrunn', 'sissigrotte', 'kaiserfarn', 'kaiserfarn', 'kaiserfarn', 'porzellankrabbe'], walls: ['schlosspark'],
      trophy: ['trophy_bestmom', 'Beste Mama der Welt – Geburtstag 2026'], card: 'bday',
      title: '🎂 Alles Gute zum Geburtstag, Mama! 👑', sub: 'Heute feiert das ganze Aquarium dich – ganz im Stil von Sissi. Dein Geburtstags-Paket gibt es genau einmal, nur für dich:',
      items: [['🏰', 'schoenbrunn'], ['💎', 'sissigrotte'], ['🌿', 'kaiserfarn', ' × 3'], ['🦀', 'porzellankrabbe']], wallNote: true },
    /* 13.12.2026: Geschenk-Paket mit Tiger, der Tauch-Katze, und dem Award „Beste Freundin der Welt“ (sign = Gruß unten auf der Karte) */
    herz26: { coins: 50000, pearls: 1000, fish: [['tigerkatze', 'Tiger', 'm']], fishIco: '🐱',
      trophy: ['trophy_bestgf', 'Beste Freundin der Welt – Award 2026'], card: 'gift',
      title: '🎁 Geschenk von Adrian 🪱', sub: 'Ein Paket, das es genau einmal gibt – nur für dich:',
      note: 'Der Award liegt im Deko-Lager 📦 – stell ihn hin, wo du willst.', sign: '', thanks: 'Danke! 💝' },
    /* 13.12.2026: Chanukka-Leuchter – nur ein Stück, keine Münzen (pic = Bild auf der Karte) */
    menorah26: { deco: ['menorah'], pic: 'menorah', card: 'gift',
      title: '🕎 Chag Chanukka Sameach!', sub: 'Ein Stück, das es genau einmal gibt – nur für dich:',
      items: [['🕎', 'menorah', ' – nachts brennen alle neun Flammen']], note: 'Der Leuchter liegt im Deko-Lager 📦 – stell ihn hin, wo du willst.', sign: '', thanks: 'Toda! 💙' }
  };
  function spPlace(x) {                                // ein erwachsenes Einzelstück ins erste passende Becken mit Platz (das aktuelle zuerst)
    const s = AA.state, def = AA.FISH_BY[x[0]]; if (!def) return true;
    const order = [s.active].concat(s.tanks.map(function (t, i) { return i; }).filter(function (i) { return i !== s.active; }));
    for (let k = 0; k < order.length; k++) {
      const t = s.tanks[order[k]];
      if (!t || !AA.livesIn(def, t) || AA.count(t) >= AA.cap(t)) continue;
      const f = AA.makeFish(def.id, x[1] || def.name, x[2] || 'm');
      f.age = def.grow; f.adult = true; f.hunger = 1; f.keep = true; f.kp = 1;
      t.fish.push(f); s.stats.spBought[def.id] = 1;
      AA.bookSee(def.id);
      AA.emit('fishAdded', f, 'gift');
      return t;
    }
    return null;
  }
  AA.applySpecial = function (key) {
    const s = AA.state, P = AA.SPECIAL[key];
    if (!s || !P || AA.visit) return null;
    if (!Array.isArray(s.specials)) s.specials = [];
    if (s.specials.indexOf(key) >= 0) return { dup: true };
    s.specials.push(key);
    if (P.coins) AA.addCoins(P.coins, false);
    if (P.pearls) AA.addPearls(P.pearls);
    s.storage = s.storage || [];
    (P.deco || []).forEach(function (id) { if (AA.DECO_BY[id]) s.storage.push({ type: id }); });
    if (!Array.isArray(s.walls)) s.walls = ['aqua'];
    (P.walls || []).forEach(function (id) { if (AA.WALL_BY[id] && s.walls.indexOf(id) < 0) s.walls.push(id); });      // Runde 23s: Kulisse gehört ihr danach
    if (P.trophy && AA.DECO_BY[P.trophy[0]]) {         // still ins Lager (die Karte feiert es) – zählt als Pokal
      s.storage.push({ type: P.trophy[0] });
      s.trophies = s.trophies || []; s.trophies.push({ id: P.trophy[0], why: P.trophy[1], at: Date.now() });
    }
    const out = { key: key, tanks: [], wait: [] };
    (P.fish || []).forEach(function (x) { const t = spPlace(x); if (t) out.tanks.push(t.name); else { s.spWait = s.spWait || []; s.spWait.push(x); out.wait.push(x[0]); } });
    if (P.card) s.spCard = { key: key, wait: out.wait.length > 0, tank: out.tanks[0] || '', many: out.tanks.filter(function (n, i, a) { return a.indexOf(n) === i; }).length > 1 };
    AA.emit('storage'); AA.emit('hud'); AA.emit('tankChanged');
    return out;
  };
  function spRetry() {                                 // wartende Tiere nachliefern
    const s = AA.state; if (!s || !Array.isArray(s.spWait) || !s.spWait.length || AA.visit) return;
    s.spWait = s.spWait.filter(function (x) {
      const t = spPlace(x); if (!t) return true;
      const d = AA.FISH_BY[x[0]];
      UI.toast('💎 <b>' + esc(d ? d.name : x[0]) + '</b> ist da – er schwimmt jetzt in „' + esc(t.name) + '“!', 'gold'); AA.audio.play('sparkle');
      return false;
    });
    AA.save();
  }
  function spCardHtml(c) {                             // Text, Tiere und Stücke kommen aus dem Paket (AA.SPECIAL)
    const P = AA.SPECIAL[c.key] || {}, X = (P.fish || []).filter(function (x) { return AA.FISH_BY[x[0]]; });
    const D = function (id) { const d = AA.DECO_BY[id]; return d ? esc(d.name) : id; };
    const tag = ' <span class="tag-ultra">💎 ULTRA SELTEN</span> – ';
    let fishLi = '';
    if (X.length === 1) {
      const where = c.wait ? 'wartet auf einen freien Platz und kommt von allein' : (c.tank ? 'schwimmt schon in „' + esc(c.tank) + '“' : 'schwimmt schon in deinem Becken');
      const d1 = AA.FISH_BY[X[0][0]], nm = X[0][1] && d1.name.indexOf(X[0][1]) < 0 ? esc(X[0][1]) + '</b> (' + esc(d1.name) + ')' : esc(d1.name) + '</b>';      // „Tiger (Tauch-Katze)“
      fishLi = '<li>' + (P.fishIco || '🐟') + ' <b>' + nm + tag + where + '</li>';
    } else if (X.length > 1) {
      const names = X.map(function (x) { const d = AA.FISH_BY[x[0]]; return !x[1] || d.name.indexOf(x[1]) >= 0 ? 'das <b>' + esc(d.name) + '</b>' : '<b>' + esc(x[1]) + '</b> (' + esc(d.name) + ')'; });
      const where = c.wait ? 'kommen von allein, sobald ein Becken Platz hat' : (c.tank && !c.many ? 'schwimmen schon in „' + esc(c.tank) + '“' : 'schwimmen schon in deinen Becken');
      fishLi = '<li>👑 ' + names.slice(0, -1).join(', ') + ' und ' + names[names.length - 1] + tag + where + '</li>';
    }
    const items = (P.items || []).map(function (x) { return x[0] + ' <b>' + D(x[1]) + '</b>' + (x[2] || ''); }).join(' · ');
    const wl = P.wallNote && P.walls && AA.WALL_BY[P.walls[0]] ? '<li>🖼️ Kulisse <b>' + esc(AA.WALL_BY[P.walls[0]].name) + '</b></li>' : '';
    return '<div class="hero news spcard">' +
      '<img class="sp-pic" src="' + AA.assets.src('deco/' + (P.pic || (P.trophy ? P.trophy[0] : 'trophy_gold'))) + '" alt="">' +
      '<div class="h2">' + esc(P.title || '🎂 Alles Gute zum Geburtstag! 🎉') + '</div>' +
      '<div class="sub">' + esc(P.sub || '') + '</div>' +
      '<ul>' +
        (P.coins || P.pearls ? '<li>🪙 <b>' + fmt(P.coins || 0) + ' Münzen</b> und 🦪 <b>' + fmt(P.pearls || 0) + ' Perlen</b></li>' : '') +
        fishLi +
        (P.trophy ? '<li>🏆 <b>„' + D(P.trophy[0]) + '“</b></li>' : '') +
        (items ? '<li>' + items + '</li>' : '') + wl +
      '</ul>' +
      '<div class="sp-note">' + (P.note ? esc(P.note) : P.wallNote ? 'Deko, Award und Krabbe liegen im Deko-Lager 📦, die Kulisse findest du bei den Kulissen.' : 'Die Deko und der Award liegen im Deko-Lager 📦 – stell sie hin, wo du willst.') + '</div>' +
      (P.sign === '' ? '' : '<div class="sp-sign">' + esc(P.sign !== undefined ? P.sign : 'Alles Gute zum Geburtstag – vom Developer Team 💙') + '</div>') +
      '<button class="btn green lg" data-act="close">' + esc(P.thanks || 'Danke! 🎉') + '</button></div>';
  }
  let spShowing = false;
  function spCard() {                                  // Karte zeigen, sobald nichts anderes offen ist
    const s = AA.state, c = s && s.spCard;
    if (!c || spShowing || UI.modalKind || AA.visit || !AA.SPECIAL[c.key]) return;
    spShowing = true;
    const P = AA.SPECIAL[c.key], A = AA.assets, g = P.trophy && A.groupOf ? A.groupOf('deco/' + P.trophy[0]) : null;
    const show = function () {
      spShowing = false;
      if (UI.modalKind || !AA.state || !AA.state.spCard) return;
      delete AA.state.spCard;
      UI.open('special', spCardHtml(c), 'small hero-m', true);
      if (UI.confetti) { UI.confetti(90); setTimeout(function () { UI.confetti(60); }, 1400); }
      AA.audio.play('chest'); setTimeout(function () { AA.audio.play('sparkle'); }, 500);
      AA.save();
    };
    if (g && A.loadGroup) Promise.race([A.loadGroup(g), new Promise(function (r) { setTimeout(r, 4000); })]).then(show); else show();
  }
  AA.specialTick = function () { spRetry(); spCard(); };      // für Tests
  UI.giftBadge = function (f) {
    const id = f === 'test' ? 'test' : (f && f.user);
    if (!id || AA.visit) return '';
    const done = dayList(store(), 'gifted').indexOf(id) >= 0 || (AA.cloud && AA.cloud.done && (AA.cloud.done.gifted || []).indexOf(id) >= 0);
    return '<span class="fc-gift' + (done ? ' done' : '') + '" data-fb="gift" data-id="' + (f === 'test' ? 'test' : f.id) + '" title="' + (done ? 'Heute schon beschenkt' : 'Gratis-Geschenk schicken (einmal am Tag)') + '">' + (done ? '✓🎁' : '🎁') + '</span>';
  };
  UI.giftFriend = function (f) {
    if (!f) return;
    const st = store(), list = dayList(st, 'gifted'), id = f === 'test' ? 'test' : f.user, name = f === 'test' ? AA.TEST.name : f.name;
    if (list.indexOf(id) >= 0) { UI.toast('🎁 ' + esc(name) + ' hat heute schon ein Geschenk von dir. Morgen wieder!'); return; }
    const g = AA.rollGift();
    const done = function () {
      list.push(id); keep(st);
      AA.audio.play('chest');
      UI.toast('🎁 Geschenk an <b>' + esc(name) + '</b> ist unterwegs: ' + esc(giftText(g).replace(' (liegt im Lager)', '')) + (f === 'test' ? ' – Testi freut sich riesig. 🥰' : ''), 'love');
      if (UI.refreshFriends) UI.refreshFriends();
    };
    if (f === 'test') { done(); return; }
    const C = AA.cloud;
    if (!C || !C.user) { UI.toast('⚠️ Zum Schenken bitte anmelden (👥 Freunde).', 'warn'); return; }
    C.sendGift(f.user, g.kind, g.item, g.amount).then(function (r) {
      if (r && r.ok) done();
      else if (r && r.error === 'already') { list.push(id); keep(st); UI.toast('🎁 ' + esc(name) + ' hat heute schon ein Geschenk von dir.'); if (UI.refreshFriends) UI.refreshFriends(); }
      else UI.toast('⚠️ Das Geschenk kam nicht an.', 'warn');
    }, function () { UI.toast('⚠️ Keine Verbindung – das Geschenk muss warten.', 'warn'); });
  };

  /* ================= Becken-Hilfe (im Besuch) ================= */
  function visitId(v) { return v && (v.test ? 'test' : v.user); }
  /* Runde 20f: ❤️ Herz für das schönste Becken des Tages – eins am Tag, insgesamt (die Datenbank prüft das auch) */
  function heartHtml(v) {
    const st = store(), h = st.heart && st.heart.day === today() ? st.heart : null;
    if (h) return h.to === visitId(v) ? '<span class="vb-help done">❤️ Dein Herz für heute</span>' : '';
    return '<button class="btn pink sm" data-help="heart" title="Einmal am Tag: dein Herz für das schönste Becken, das du heute siehst">❤️ Herz</button>';
  }
  UI.visitHelpHtml = function (v) {
    const id = visitId(v), helped = dayList(store(), 'helped').indexOf(id) >= 0, gifted = dayList(store(), 'gifted').indexOf(id) >= 0;
    if (helped) return '<span class="vb-help done">✓ Heute schon geholfen</span>' + (gifted ? '' : '<button class="btn violet sm" data-help="gift">🎁 Schenken</button>') + heartHtml(v);
    return '<button class="btn blue sm" data-help="feed" title="Einmal am Tag: die Fische füttern">🍽️ Füttern</button><button class="btn blue sm" data-help="clean" title="Einmal am Tag: das Becken putzen">🧽 Putzen</button>' +
      (gifted ? '' : '<button class="btn violet sm" data-help="gift">🎁 Schenken</button>') + heartHtml(v);
  };
  function heartFx() {
    const V = AA.view;
    for (let i = 0; i < 8; i++) setTimeout(function () { V.puff('heart', AA.rand(260, AA.W - 260), AA.rand(220, 480), 2); }, i * 90);
  }
  function giveHeart(v, btn) {
    const st = store(), id = visitId(v), t = AA.tank(), tn = t ? String(t.name || '') : '';
    const ok = function () {
      st.heart = { day: today(), to: id, name: v.name, tank: tn }; keep(st);
      AA.audio.play('level'); heartFx();
      UI.toast('❤️ Dein Herz für heute geht an das Becken „' + esc(tn) + '“ von <b>' + esc(v.name) + '</b>. Morgen gibt es ein neues.', 'love');
      redrawBanner();
    };
    if (v.test) { ok(); return; }
    const C = AA.cloud;
    if (!C || !C.user) { UI.toast('⚠️ Zum Herzen-Verteilen bitte anmelden.', 'warn'); return; }
    if (btn) btn.disabled = true;
    C.giveHeart(v.user, AA.state.active, tn).then(function (r) {
      if (r && r.ok) ok();
      else if (r && r.error === 'already') { st.heart = { day: today(), to: r.to === v.user ? id : String(r.to || '?') }; keep(st); UI.toast('❤️ Dein Herz für heute hast du schon vergeben – morgen gibt es ein neues.'); redrawBanner(); }
      else { if (btn) btn.disabled = false; UI.toast('⚠️ Das Herz kam nicht an.', 'warn'); }
    }, function () { if (btn) btn.disabled = false; UI.toast('⚠️ Keine Verbindung.', 'warn'); });
  }
  function helpFx(kind) {
    const V = AA.view, t = AA.tank();
    if (kind === 'feed') {
      for (let k = 0; k < 3; k++) {
        const x = 320 + k * 320 + AA.rand(-40, 40);
        for (let i = 0; i < 9; i++) V.food.push({ x: AA.clamp(x + AA.rand(-34, 34), 60, AA.W - 60), y: AA.G.top - 12 + AA.rand(-8, 8), vy: AA.rand(24, 38), ph: Math.random() * Math.PI * 2, rot: Math.random() * Math.PI * 2, col: AA.pick(['#e2772b', '#c9541e', '#f0a43a', '#d9483b']), s: AA.rand(3.4, 5.4), z: AA.rand(0.2, 1), landed: 0 });
      }
      AA.audio.play('splash');
    } else {
      for (let i = 0; i < 6; i++) setTimeout(function () { if (V.scrubFx) V.scrubFx(AA.rand(200, AA.W - 200), AA.rand(200, 520)); }, i * 120);
      t.dirt = 0; AA.audio.play('sparkle');
    }
  }
  UI.visitHelp = function (kind, btn) {
    const v = AA.visit; if (!v) return;
    if (kind === 'gift') { UI.giftFriend(v.test ? 'test' : { user: v.user, name: v.name }); setTimeout(redrawBanner, 50); return; }
    if (kind === 'heart') { giveHeart(v, btn); return; }
    const st = store(), list = dayList(st, 'helped'), id = visitId(v);
    if (list.indexOf(id) >= 0) return;
    const ok = function () {
      list.push(id);
      st.pending = (st.pending || []).concat([{ who: v.name, kind: kind, coins: HELP.coins, xp: HELP.xp }]);
      keep(st);
      helpFx(kind);
      UI.toast((kind === 'feed' ? '🍽️ Du hast die Fische von <b>' : '🧽 Du hast das Becken von <b>') + esc(v.name) + '</b> ' + (kind === 'feed' ? 'gefüttert' : 'geputzt') + '! Dafür gibt es <b>+' + HELP.coins + ' Münzen</b> und +' + HELP.xp + ' XP – die bekommst du zu Hause.' + (v.test ? '' : ' ' + esc(v.name) + ' sieht es beim nächsten Start.'), 'gold');
      redrawBanner();
    };
    if (v.test) { ok(); return; }
    const C = AA.cloud;
    if (!C || !C.user) { UI.toast('⚠️ Zum Helpen bitte anmelden.', 'warn'); return; }
    if (btn) btn.disabled = true;
    C.helpFriend(v.user, kind).then(function (r) {
      if (r && r.ok) ok();
      else if (r && r.error === 'already') { list.push(id); keep(st); UI.toast('Du hast ' + esc(v.name) + ' heute schon geholfen. Morgen wieder! 😊'); redrawBanner(); }
      else { if (btn) btn.disabled = false; UI.toast('⚠️ Das hat nicht geklappt.', 'warn'); }
    }, function () { if (btn) btn.disabled = false; UI.toast('⚠️ Keine Verbindung.', 'warn'); });
  };
  function redrawBanner() {
    const b = $('#visit-banner'), v = AA.visit; if (!b || !v) return;
    const old = b.querySelectorAll('[data-help], .vb-help'); old.forEach(function (e) { e.remove(); });
    const home = b.querySelector('[data-fb="home"]'); if (!home) return;
    const tmp = document.createElement('div'); tmp.innerHTML = UI.visitHelpHtml(v);
    while (tmp.firstChild) b.insertBefore(tmp.firstChild, home);
  }

  /* ================= Zu Hause: Belohnungen, Testi, Hilfen und Geschenke der Familie ================= */
  /* Runde 20g: Ist gerade die Karte „Während du weg warst“ offen, kommen Geschenke, Hilfen und Herzen dort in den Abschnitt „Freunde“
     statt einzeln als Meldung (die ersten 90 Sekunden nach dem Start werden außerdem gesammelt, falls die Karte noch kommt). */
  const bootAt = Date.now();
  UI.awayFriends = [];
  UI.awayNote = function (html, kind) {
    if (Date.now() - bootAt < 90000) UI.awayFriends.push(html);
    const box = UI.modalKind === 'welcome' && document.getElementById('wb-friends');
    if (box) { const ul = box.querySelector('ul'), li = document.createElement('li'); li.innerHTML = html; ul.appendChild(li); box.classList.remove('hidden'); return; }
    UI.toast(html, kind);
  };
  function applyHelp(h) {                              // ein Freund (oder Testi) hat bei dir geholfen
    const s = AA.state, t = s.tanks[s.active] || s.tanks[0];
    AA.lastHelp = h;                                   // für Tests
    if (h.kind === 'clean') t.dirt = Math.max(0, (t.dirt || 0) - 0.6);
    else t.fish.forEach(function (f) { f.hunger = Math.max(f.hunger, 0.95); f.starve = 0; });
    UI.awayNote((h.kind === 'clean' ? '🧽 <b>' + esc(h.name) + '</b> hat dein Becken geputzt!' : '🍽️ <b>' + esc(h.name) + '</b> hat deine Fische gefüttert!') + ' Wie lieb. 💛', 'love');
  }
  let cloudAt = 0, busy = false;
  function homeTick() {
    const s = AA.state;
    if (!AA.ready || AA.visit || !s || !s.intro || AA.frozen) return;
    const st = store(), d = today();
    if (st.pending && st.pending.length) {                                    // Belohnungen aus Besuchen
      let c = 0, x = 0; const who = [];
      st.pending.forEach(function (p) { c += p.coins | 0; x += p.xp | 0; if (who.indexOf(p.who) < 0) who.push(p.who); });
      st.pending = []; keep(st);
      if (c) AA.addCoins(c, false); if (x) AA.addXP(x);
      UI.toast('💛 Danke fürs Helfen bei ' + who.map(esc).join(', ') + ': <b>+' + fmt(c) + ' Münzen</b>, +' + x + ' XP.', 'gold');
      AA.save();
    }
    if ((window.AA_NO_RITUAL && !window.AA_R12_AUTO) || window.AA_NO_R12) return;      // Tests: nichts von allein aufpoppen lassen (wie beim Login-Kalender)
    if (AA.testOn && AA.testOn() && st.testDay !== d) {                      // Testi kommt einmal am Tag vorbei und bringt etwas mit
      st.testDay = d; keep(st);
      setTimeout(function () {
        if (AA.visit) return;
        applyHelp({ kind: Math.random() < 0.5 ? 'clean' : 'feed', name: AA.TEST.name });
        setTimeout(function () { const g = AA.rollGift(), txt = AA.applyGift(g); UI.toast('🎁 <b>' + esc(AA.TEST.name) + '</b> hat dir ein Geschenk geschickt: ' + txt + '.', 'gold'); AA.audio.play('chest'); AA.save(); }, 2600);
        AA.save();
      }, 2500);
    }
    const C = AA.cloud;
    if (C && C.on && C.user && !busy && Date.now() - cloudAt > 10 * 60 * 1000) {      // Familie: alle 10 Minuten nachsehen
      cloudAt = Date.now(); busy = true;
      Promise.all([C.myHelps().catch(function () { return []; }), C.myGifts().catch(function () { return []; }), C.todayDone().catch(function () { return null; }),
        C.myHearts ? C.myHearts().catch(function () { return []; }) : Promise.resolve([]), C.mySpecial ? C.mySpecial().catch(function () { return []; }) : Promise.resolve([])]).then(function (r) {
        busy = false;
        (r[4] || []).forEach(function (g) {            // Runde 23p: Sonder-Geschenk – einbuchen, speichern, dann quittieren
          if (!g || g.kind !== 'special' || !AA.SPECIAL[g.item] || AA.visit || !AA.state) return;
          AA.applySpecial(g.item); AA.save();
          C.claimSpecial(g.id).catch(function () { /* nächstes Mal wieder – s.specials verhindert doppelt */ });
        });
        r[0].forEach(applyHelp);
        r[1].forEach(function (g) { const txt = AA.applyGift(g); UI.awayNote('🎁 <b>' + esc(g.name) + '</b> hat dir ein Geschenk geschickt: ' + txt + '.', 'gold'); });
        (r[3] || []).forEach(function (h) { UI.awayNote('❤️ <b>' + esc(h.name) + '</b> hat ' + (h.tank ? 'deinem Becken „' + esc(h.tank) + '“' : 'deinem Becken') + ' ein Herz geschenkt!', 'love'); });      // Runde 20f
        if (r[0].length || r[1].length || (r[3] || []).length) { AA.audio.play('chest'); AA.save(); }
        if (UI.refreshFriends) UI.refreshFriends();
      }, function () { busy = false; });
    }
    AA.weeklyTrophy(); AA.bioTrophy();
  }
  setInterval(homeTick, 4000);
  setInterval(function () { if (AA.ready && AA.state && AA.state.intro && !AA.visit && !AA.frozen) AA.specialTick(); }, 3000);      // Runde 23p: läuft auch in Tests (ohne Wolke nichts zu tun)

  /* ================= Neuigkeiten (einmal nach dem Update) ================= */
  UI.r12News = function (li) {
    li.push('🦦 <b>Fünf besondere Tiere</b> – nur für Perlen: Wasserfrosch, Tauch-Hamster (mit Brille und Flossen!), Fischotter, Pinguin und Seehund. Shop → ⭐ Specials.');
    li.push('🦵 <b>Beine, die sich bewegen:</b> Axolotl, Otter & Co. paddeln mit ihren Beinen, der Hamster strampelt mit den Flossen, der Pinguin rudert mit den Flügeln.');
    li.push('🦈 <b>Peitschen-Schwänze:</b> Rochen haben jetzt lange Schwänze, die wie eine Peitsche schlagen – der Fuchshai und die Süßwasser-Rochen sind neu gezeichnet.');
    li.push('🏖️ <b>Adria-Biotop:</b> Krka-Wasserfälle fürs Süßwasser, Felsküste mit Neptungras fürs Meer – dazu Drachenkopf, Petermännchen (immer grimmig), Brasse, Mittelmeer-Muräne und Hornhecht.');
    li.push('🌿 <b>13 neue Pflanzen</b>, darunter drei Riesentange fürs Meeresbecken – und der Kies wölbt sich jetzt in kleinen Dünen um alles, was drinsteht.');
    li.push('🥚 <b>Eier</b> sehen jetzt richtig aus (man sieht das Kleine wachsen), lassen sich verschieben und zeigen beim Antippen alles: Eltern, Gene, Klasse, Countdown.');
    li.push('🎞️ <b>Lebende Kulissen:</b> Offener Ozean mit Wal, Riffkante mit Schwarm, Versunkene Stadt, Dämmerungsbucht mit Quallen, Polarmeer. 🖼️ Gekaufte Hintergründe gehören dir – in jedem Becken.');
    li.push('💡 <b>Licht-Studio</b> (Shop → Aquarien): Mondlicht-Blau, Sonnenuntergang, Disco 🪩 und Lichtstrahlen – zählt in die Schönheit. 🏆 <b>Pokale</b> für die Wochen-Rangliste, volle 7-Tage-Serien und Gold-Biotope.');
    li.push('🧽 <b>Becken-Hilfe & 🎁 Geschenke:</b> Bei Besuchen einmal am Tag füttern oder putzen, jedem Freund täglich ein Gratis-Geschenk. Testi macht schon mit – die Familie, sobald das Spiel im Netz ist.');
  };

  /* ================= Klicks ================= */
  UI.r12Click = function (act, id) {
    if (act === 'r12-light') {
      const L = AA.LIGHT_BY[id], had = AA.lightOwned(id), r = AA.setLight(id);
      if (r === true) { if (!had) { AA.audio.play('chest'); UI.toast(L.ico + ' <b>' + esc(L.name) + '</b> gekauft – in jedem Becken nutzbar.', 'gold'); } else UI.toast(L.ico + ' ' + esc(L.name) + ' ist an.'); AA.save(); }
      else if (r === 'coins') UI.toast('🪙 Dafür fehlen noch Münzen.', 'warn');
      if (UI.modalKind === 'store' && UI.openStore) UI.openStore();
      return true;
    }
    if (act === 'r12-rays') {
      const r = AA.setRays(id === '1');
      if (r === true) { UI.toast(id === '1' ? '🔦 Lichtstrahlen an.' : 'Lichtstrahlen aus.'); AA.save(); }
      else if (r === 'coins') UI.toast('🪙 Dafür fehlen noch Münzen.', 'warn');
      if (UI.modalKind === 'store' && UI.openStore) UI.openStore();
      return true;
    }
    return false;
  };
})(window.AA);
