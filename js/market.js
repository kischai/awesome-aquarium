'use strict';
/* Runde 23b: Freunde-Markt – einen Fisch an einen Freund verkaufen oder für 0 verschenken (Oberfläche js/marketui.js, Datenbank
   supabase/migrations/20261130150000_friends_market.sql).
   Ablauf Verkäufer: Fisch verlässt sofort das Becken und liegt im „Paket“ (s.mk.out, gespeichert), dann legt die Wolke das Angebot an
   (eigener Schlüssel – ein zweiter Versuch nach einem Netz-Aussetzer legt nichts doppelt an). Bis zur Antwort merkt sich das Spiel den
   ganzen Fisch (s.mk.sent), damit er unverändert zurückschwimmen kann (abgelehnt, zurückgeholt, nach 3 Tagen abgelaufen).
   Ablauf Käufer: Annehmen → Wolke bestätigt → Fisch einbuchen, Preis abziehen, speichern → quittieren (market_done).
   Jede Seite merkt sich, was sie schon gebucht hat (s.mk.got / s.mk.done) – so kommt jede Lieferung und jede Zahlung genau einmal an. */
(function (AA) {
  const M = AA.market = {};
  M.LIM = { open: 5, day: 10, days: 3, factor: 2, max: 1000000 };
  M.STICKERS = [['heart', 'Für dich ❤️'], ['pair', 'Zuchtpaar! 💞'], ['xmas', 'Frohe Weihnachten 🎄'], ['luck', 'Viel Glück 🍀'], ['thanks', 'Danke! 🙏']];
  M.STICKER_BY = {}; M.STICKERS.forEach(function (x) { M.STICKER_BY[x[0]] = x[1]; });
  M.inc = []; M.outg = []; M.at = 0; M.ok = false;      // zuletzt aus der Wolke: an mich / von mir
  let busy = false, sending = {}, lastTry = 0, fails = 0, failAt = 0;      // Runde 27a: fails/failAt = Fehlversuche in Folge und wann der letzte war
  function S() { return AA.state; }
  function C() { return AA.cloud; }
  function online() { const c = C(); return !!(c && c.on && c.user && c.profile && !AA.visit && !AA.loadingGuest && AA.state); }
  M.online = online;

  /* ---------- Merkzettel im Spielstand ---------- */
  function mk() {
    const s = S();
    if (!s.mk || typeof s.mk !== 'object' || Array.isArray(s.mk)) s.mk = {};
    const m = s.mk;
    ['got', 'done', 'sent'].forEach(function (k) { if (!m[k] || typeof m[k] !== 'object' || Array.isArray(m[k])) m[k] = {}; });
    if (!Array.isArray(m.out)) m.out = [];
    if (!Array.isArray(m.wait)) m.wait = [];         // Fische, die zurückkommen, aber gerade kein Becken mit passendem Wasser finden
    return m;
  }
  M.mk = mk;
  function prune() {                                   // erledigte Einträge nach 30 Tagen vergessen
    const m = mk(), old = Date.now() - 30 * 86400000;
    ['got', 'done'].forEach(function (k) { Object.keys(m[k]).forEach(function (id) { if (!(+m[k][id] > old)) delete m[k][id]; }); });
  }

  /* ---------- Was darf raus? ---------- */
  function tankOf(f) { const T = S().tanks; for (let i = 0; i < T.length; i++) if (T[i].fish.indexOf(f) >= 0) return T[i]; return null; }
  M.why = function (f) {
    const def = f && AA.FISH_BY[f.sp], t = f && tankOf(f);
    if (!def || !t || AA.visit) return 'gone';
    if (def.bday) return 'bday';                       // Runde 23p: Geburtstags-Geschenk bleibt bei dir
    if (f.keep) return 'locked';
    if (f.sick) return 'sick';
    if (AA.matingOf(t, f.id)) return 'mating';
    if (t.eggs.some(function (e) { return e.carry && e.cid === f.id; })) return 'carry';
    return null;
  };
  M.WHY = { bday: 'Ein persönliches Geschenk bleibt bei dir.', locked: 'ist geschützt 🔒 – erst das Schloss oben auf der Karte öffnen.', sick: 'ist krank – erst gesund füttern.',
    mating: 'balzt gerade – erst danach.', carry: 'trägt gerade ein Ei – erst wenn das Baby geschlüpft ist.', gone: 'ist nicht mehr da.' };
  M.value = function (f) { return AA.fishValue(f); };
  M.cap = function (f) { return Math.min(M.LIM.max, Math.max(1, Math.round(M.LIM.factor * AA.fishValue(f)))); };
  M.custPrice = function (f) {                         // „Kundenpreis“: was der beste passende Kundenauftrag zahlt (null = kein Auftrag passt)
    const o = AA.bestOrderFor ? AA.bestOrderFor(f) : null;
    return o ? Math.min(M.cap(f), Math.max(0, Math.round(o.pay))) : null;
  };
  M.friends = function () { const c = C(); return c && Array.isArray(c.friends) ? c.friends.filter(function (x) { return x.status === 'accepted' && x.user; }) : []; };
  M.can = function () { return online() && M.friends().length > 0; };

  /* ---------- Fisch einpacken / auspacken ---------- */
  function num(x, lo, hi, d) { x = +x; return isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; }
  M.pack = function (f) {
    const o = { sp: f.sp, name: String(f.name || '').slice(0, 24), sex: f.sex === 'f' ? 'f' : 'm', age: Math.round(+f.age || 0), adult: !!f.adult };
    if (f.v && AA.VAR_BY[f.v]) o.v = f.v;
    if (f.g) o.g = { c: f.g.c | 0, s: f.g.s | 0, v: f.g.v | 0 };
    if (Array.isArray(f.tricks) && f.tricks.length) o.tricks = f.tricks.filter(function (k) { return AA.TRICK_BY[k]; }).slice(0, AA.TRICKS.length);
    if (f.colorN > 0) o.colorN = f.colorN | 0;
    return o;
  };
  M.unpack = function (o, from) {                     // aus der Wolke: nur bekannte Felder, alles geprüft
    const def = o && AA.FISH_BY[o.sp];
    if (!def || def.bday) return null;
    const age = num(o.age, 0, def.grow, 0), adult = !!o.adult || age >= def.grow;
    const f = { id: AA.uid(), sp: def.id, name: AA.cleanName(o.name) || AA.pick(AA.NAMES), sex: o.sex === 'f' ? 'f' : 'm', age: adult ? def.grow : age, adult: adult,
      hunger: 1, starve: 0, sick: false, tricks: [], trainPh: -1, born: +S().clock || 0, g: AA.shopGenes() };
    if (o.v && AA.VAR_BY[o.v] && AA.variantsOf(def.id).some(function (x) { return x && x.id === o.v; })) f.v = o.v;
    if (o.g && typeof o.g === 'object') f.g = { c: num(o.g.c, 1, 5, 2) | 0, s: num(o.g.s, 1, 5, 2) | 0, v: num(o.g.v, 1, 5, 2) | 0 };
    if (Array.isArray(o.tricks)) o.tricks.forEach(function (k) { if (AA.TRICK_BY[k] && f.tricks.indexOf(k) < 0) f.tricks.push(k); });
    if (o.colorN > 0 && AA.FOOD2 && AA.FOOD2.color) f.colorN = Math.min(o.colorN | 0, AA.FOOD2.color.eggs);
    if (from) f.gift = String(from).slice(0, 20);
    return f;
  };

  /* ---------- Becken finden ---------- */
  M.placeFor = function (def, strict, prefer) {        // strict: nur mit freiem Platz; sonst notfalls eins über der Grenze (es darf nichts verloren gehen)
    const s = S();
    if (prefer && AA.livesIn(def, prefer) && (!strict || AA.count(prefer) < AA.cap(prefer))) return prefer;
    let best = null, room = -1e9;
    s.tanks.forEach(function (t, i) {
      if (!AA.livesIn(def, t)) return;
      const free = AA.cap(t) - AA.count(t) + (i === s.active ? 0.5 : 0);
      if (strict && free < 1) return;
      if (free > room) { room = free; best = t; }
    });
    return best;
  };
  function putFish(f, t) {
    t.fish.push(f);
    const fresh = AA.bookSee(f.sp, f.v);
    AA.emit('fishAdded', f, 'market');
    return fresh;
  }

  /* ---------- Verkäufer: anbieten ---------- */
  M.openCount = function () { return M.outg.filter(function (o) { return o.status === 'open'; }).length + mk().out.length; };
  M.offer = function (f, user, price, sticker) {
    if (!online()) return 'offline';
    const w = M.why(f); if (w) return w;
    const fr = M.friends().find(function (x) { return x.user === user; }); if (!fr) return 'friend';
    price = Math.round(+price);
    if (!isFinite(price) || price < 0 || price > M.cap(f)) return 'price';
    if (M.openCount() >= M.LIM.open) return 'limit_open';
    const s = S(), t = tankOf(f), m = mk();
    AA.unmate(t, f);
    t.fish.splice(t.fish.indexOf(f), 1);
    const e = { key: AA.uid(), to: fr.user, toName: String(fr.name || '').slice(0, 30), fish: M.pack(f), price: price, sticker: M.STICKER_BY[sticker] ? sticker : null, at: Date.now(), tank: t.id };
    m.out.push(e); m.sent[e.key] = { f: f, tank: t.id, at: e.at };
    s.stats.mkOffered = (+s.stats.mkOffered || 0) + 1;
    AA.emit('fishRemoved', f, 'market', 0);
    AA.emit('hud'); AA.emit('market');
    AA.save();
    send(e);
    return true;
  };
  const FINAL = { not_friend: 1, bad: 1, price: 1, limit_open: 1, limit_day: 1 };
  function send(e) {
    if (sending[e.key] || !online()) return;
    sending[e.key] = true; lastTry = Date.now();
    C().marketOffer(e.to, e.fish, e.price, e.sticker, e.key).then(function (r) {
      delete sending[e.key];
      const m = mk();
      if (r && r.ok) {                                 // liegt jetzt sicher in der Wolke
        m.out = m.out.filter(function (x) { return x.key !== e.key; });
        if (r.id && !M.outg.some(function (o) { return o.id === r.id; })) M.outg.push({ id: r.id, key: e.key, user: e.to, name: e.toName, fish: e.fish, price: e.price, sticker: e.sticker, status: 'open', at: new Date(e.at).toISOString() });
        AA.save(); AA.emit('market');
        if (AA.ui && AA.ui.marketSent) AA.ui.marketSent(e, r);
        M.refresh(true);
        return;
      }
      const why = r && r.error;
      if (FINAL[why]) { giveBack(e.key, e.fish, null); m.out = m.out.filter(function (x) { return x.key !== e.key; }); AA.save(); AA.emit('market'); if (AA.ui && AA.ui.marketFail) AA.ui.marketFail(why, e); }
    }, function () { delete sending[e.key]; AA.emit('market'); });      // Netz weg: das Paket wartet und geht beim nächsten Mal (gleicher Schlüssel)
  }
  M.retry = function () { mk().out.forEach(send); };
  M.sending = function (key) { return !!sending[key]; };
  /* Fisch zurück ins Becken: am liebsten der ganze, unveränderte Fisch (s.mk.sent), sonst aus dem Paket der Wolke */
  function giveBack(key, packed, from) {
    const m = mk(), keep = m.sent[key];
    const f = keep && keep.f && AA.FISH_BY[keep.f.sp] ? keep.f : M.unpack(packed, from);
    delete m.sent[key];
    if (!f) return { none: true };
    const home = keep ? S().tanks.find(function (t) { return t.id === keep.tank; }) : null;
    return place(f, home) || (m.wait.push({ f: f, at: Date.now() }), { wait: true, f: f });      // kein Becken mit passendem Wasser (sehr selten): wartet in s.mk.wait
  }
  function place(f, home) {
    const t = M.placeFor(AA.FISH_BY[f.sp], false, home);
    if (!t) return null;
    if (S().tanks.some(function (x) { return x.fish.some(function (y) { return y.id === f.id; }); })) f.id = AA.uid();
    f.hunger = Math.max(+f.hunger || 0, 0.8); f.starve = 0;
    putFish(f, t);
    return { f: f, t: t };
  }
  function placeWaiting() {
    const m = mk(); if (!m.wait.length) return;
    const n = m.wait.length;
    m.wait = m.wait.filter(function (w) { if (!w || !w.f || !AA.FISH_BY[w.f.sp]) return false; const r = place(w.f, null); if (r && AA.ui && AA.ui.marketBack) AA.ui.marketBack(r); return !r; });
    if (m.wait.length !== n) AA.save();
  }

  /* ---------- Wolke abfragen und abrechnen ----------
     Runde 27a: Schlägt die Abfrage fehl (kein Netz, Anmeldung abgelaufen), wartet der Takt 30 s, dann 1, 2, 4, 8 und höchstens 10 Minuten –
     bis dahin lief sie alle 5 Sekunden wieder los. Wer den Markt selbst öffnet (force), fragt immer sofort. */
  M.failWait = function () { return fails ? Math.min(600000, 30000 * Math.pow(2, fails - 1)) : 0; };
  M.refresh = function (force) {
    if (!online() || busy) return Promise.resolve(false);
    if (!force && (Date.now() - M.at < 20000 || Date.now() - failAt < M.failWait())) return Promise.resolve(false);
    busy = true;
    return C().marketMine().then(function (r) {
      busy = false; M.at = Date.now(); M.ok = true; fails = 0;
      M.inc = Array.isArray(r && r.in) ? r.in : []; M.outg = Array.isArray(r && r.out) ? r.out : [];
      settleAll();
      AA.emit('market');
      return true;
    }, function () { busy = false; fails++; failAt = Date.now(); return false; });
  };
  function settleAll() {
    const m = mk(); let changed = false;
    prune();
    /* Pakete, die die Wolke schon kennt, brauchen keinen zweiten Versuch mehr */
    if (m.out.length) m.out = m.out.filter(function (e) { return !M.outg.some(function (o) { return o.key === e.key; }); });
    M.inc.forEach(function (o) { if (o.status === 'accepted') { if (receive(o)) changed = true; } });
    M.outg.forEach(function (o) { if (o.status !== 'open') { if (settle(o)) changed = true; } });
    M.outg = M.outg.filter(function (o) { return o.status === 'open'; });
    M.inc = M.inc.filter(function (o) { return o.status === 'open'; });
    if (changed) { AA.save(); AA.emit('hud'); AA.emit('tankChanged'); }
  }
  function done(id) { C().marketDone(id).catch(function () { /* nächstes Mal wieder – got/done verhindern doppelt */ }); }
  /* Käufer: angenommenes Angebot einbuchen (genau einmal) */
  function receive(o) {
    const m = mk(), s = S();
    if (m.got[o.id]) { done(o.id); return false; }
    const f = M.unpack(o.fish, o.name);
    if (!f) { m.got[o.id] = Date.now(); done(o.id); return true; }      // Art gibt es hier nicht (mehr) – trotzdem quittieren
    const def = AA.FISH_BY[f.sp], t = M.placeFor(def, true) || M.placeFor(def, false);
    if (!t) return false;                              // kein Becken mit passendem Wasser: bleibt in der Wolke liegen, bis eins da ist
    const price = Math.max(0, Math.round(+o.price || 0));
    m.got[o.id] = Date.now();
    if (price) AA.addCoins(-price, false);
    s.stats.mkBought = (+s.stats.mkBought || 0) + 1;
    const fresh = putFish(f, t);
    if (AA.ui && AA.ui.marketGot) AA.ui.marketGot(o, f, t, fresh);
    AA.save();
    done(o.id);
    return true;
  }
  /* Verkäufer: verkauft → Münzen; abgelehnt, zurückgeholt oder abgelaufen → Fisch zurück (genau einmal) */
  function settle(o) {
    const m = mk(), s = S();
    if (m.done[o.id]) { delete m.sent[o.key]; done(o.id); return false; }
    m.done[o.id] = Date.now();
    let back = null;
    if (o.status === 'accepted') {
      const price = Math.max(0, Math.round(+o.price || 0));
      if (price) AA.addCoins(price);
      s.stats.mkSold = (+s.stats.mkSold || 0) + 1; s.stats.mkCoins = (+s.stats.mkCoins || 0) + price;
      delete m.sent[o.key];
    } else back = giveBack(o.key, o.fish, null);
    if (AA.ui && AA.ui.marketSettled) AA.ui.marketSettled(o, back);
    AA.save();
    done(o.id);
    return true;
  }

  /* ---------- Käufer: annehmen / ablehnen · Verkäufer: zurückholen ---------- */
  M.canTake = function (o) {                           // null = ok, sonst Grund
    const f = M.unpack(o.fish), s = S();
    if (!f) return 'unknown';
    const def = AA.FISH_BY[f.sp];
    if (!M.placeFor(def, false)) return AA.whyNot(def, AA.tank()) === 'water' ? 'water' : 'tank';
    if (!M.placeFor(def, true)) return 'full';
    if (s.coins < (+o.price || 0)) return 'coins';
    return null;
  };
  M.accept = function (id) {
    const o = M.inc.find(function (x) { return x.id === id; });
    if (!o || !online()) return Promise.resolve('gone');
    const w = M.canTake(o); if (w) return Promise.resolve(w);
    return C().marketAccept(id).then(function (r) {
      if (!r || !r.ok) { M.refresh(true); return (r && r.error) || 'gone'; }
      const row = { id: id, fish: r.fish || o.fish, price: r.price, name: r.name || o.name, status: 'accepted' };
      receive(row); M.inc = M.inc.filter(function (x) { return x.id !== id; });
      AA.emit('market'); AA.emit('hud');
      return true;
    }, function () { return 'net'; });
  };
  M.decline = function (id) {
    if (!online()) return Promise.resolve('net');
    return C().marketDecline(id).then(function (r) { M.inc = M.inc.filter(function (x) { return x.id !== id; }); AA.emit('market'); M.refresh(true); return r && r.ok ? true : 'gone'; }, function () { return 'net'; });
  };
  M.cancel = function (id) {
    if (!online()) return Promise.resolve('net');
    return C().marketCancel(id).then(function (r) { return M.refresh(true).then(function () { return r && r.ok ? true : ((r && r.error) || 'gone'); }); }, function () { return 'net'; });
  };
  M.incomingOpen = function () { return M.inc.filter(function (o) { return o.status === 'open'; }).length; };
  M.outgoingOpen = function () { return M.outg.length + (AA.state && !AA.visit ? mk().out.length : 0); };
  M.left = function (o) { return Math.max(0, Date.parse(o.at) + M.LIM.days * 86400000 - Date.now()); };      // so lange gilt das Angebot noch

  /* ---------- Takt: Pakete nachschicken, alle paar Minuten nachsehen ----------
     Runde 27a: Im Hintergrund-Tab fragt der Markt gar nicht mehr (beim Zurückkommen sofort), sonst alle 5 statt alle 3 Minuten –
     mit offenem Markt oder offener Freunde-Leiste weiter alle 45 Sekunden. Am 7.12.2026 waren es 436 Abfragen an einem Tag. */
  M.GAP = { hot: 45000, idle: 300000 };
  M.tick = function () {
    if (!online()) return;
    placeWaiting();
    if (typeof document !== 'undefined' && document.hidden) return;
    const m = mk(), ui = AA.ui, hot = ui && (ui.modalKind === 'market' || ui.modalKind === 'mkoffer' || ui.friendsOpen && ui.friendsOpen());
    if (m.out.length && Date.now() - lastTry > 30000) M.retry();
    if (Date.now() - M.at > (hot ? M.GAP.hot : M.GAP.idle)) M.refresh();
  };
  setInterval(function () { if (AA.ready && AA.state && AA.state.intro && !AA.frozen) M.tick(); }, 5000);
})(window.AA);
