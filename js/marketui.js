'use strict';
/* Runde 23b: Freunde-Markt – Oberfläche (Regeln und Wolke: js/market.js).
   Fisch-Karte → „🤝 An Freund“: Freund wählen, Preis (0 bis 2× Verkaufswert, Knöpfe Geschenk / Verkaufswert / Kundenpreis), Gruß-Sticker.
   Freundes-Leiste → Karte „🛍️ Angebote“ vorn: Für dich (annehmen / ablehnen) und Von dir (zurückholen, solange keiner angenommen hat). */
(function (AA) {
  const UI = AA.ui, M = AA.market, V = AA.view, esc = AA.esc, fmt = AA.fmt;
  function $(s) { return document.querySelector(s); }
  function coin() { return '<img class="ic" src="' + AA.assets.src('prop/coin') + '" alt="Münzen">'; }
  function head(title) { return '<div class="m-head"><div class="m-title">' + title + '</div><button class="x" data-act="close" title="Schließen">✕</button></div>'; }
  function face(p) { return UI.face ? UI.face(p) : ''; }
  function img(f) { const key = AA.spriteKey(f); return f.v ? AA.assets.variantSrc(key, f.v, 120) : AA.assets.thumb(key); }
  function left(ms) { const h = Math.ceil(ms / 3600000); return h > 36 ? 'noch ' + Math.ceil(h / 24) + ' Tage' : (h > 1 ? 'noch ' + h + ' Std.' : 'läuft bald ab'); }
  function priceTxt(p) { return p > 0 ? coin() + ' ' + fmt(p) : '🎁 Geschenk'; }
  function fishLine(f) {
    const def = AA.FISH_BY[f.sp], cl = AA.fishClass(f);
    return '<div class="mk-fl"><b>' + esc(f.name) + '</b> <span class="sex ' + f.sex + '">' + (f.sex === 'm' ? '♂' : '♀') + '</span><br><small>' + esc(def ? def.name : f.sp) + (f.v && UI.varChip ? ' ' + UI.varChip(f.v, true) : '') +
      ' · ' + (f.adult ? 'erwachsen' : 'Jungtier') + ' · Klasse ' + cl.id + (f.tricks && f.tricks.length ? ' · 🎓 ' + f.tricks.length : '') + (def && def.ultra ? ' · <span class="tag-ultra">💎 ULTRA SELTEN</span>' : '') + '</small></div>';
  }

  /* ================= Fisch-Karte: Knopf ================= */
  UI.marketBtnHtml = function () { return M.can() ? '<div class="c-btns" id="c-mk-row"><button class="btn teal" data-act="mkoffer" title="An einen Freund verkaufen oder verschenken">🤝 An Freund</button></div>' : ''; };

  /* ================= Anbieten ================= */
  let draft = null;                                    // { id, to, price, sticker }
  function selFish() { const sel = V && V.sel; return sel && sel.d && AA.tank().fish.indexOf(sel.d) >= 0 ? sel.d : null; }
  function findFish(id) { let r = null; AA.state.tanks.forEach(function (t) { t.fish.forEach(function (f) { if (f.id === id) r = f; }); }); return r; }
  UI.openMarketOffer = function (f) {
    if (!f) return;
    if (!M.online()) { UI.toast('⚠️ Der Freunde-Markt braucht eine Verbindung und dein Konto (👥 Freunde).', 'warn'); return; }
    const w = M.why(f);
    if (w) { UI.toast((w === 'bday' ? '🎂 ' : '⚠️ <b>' + esc(f.name) + '</b> ') + M.WHY[w], 'warn'); AA.audio.play('error'); return; }
    const fr = M.friends();
    if (!fr.length) { UI.toast('👥 Erst einen Freund hinzufügen – dann kannst du ihm Fische schicken.', 'warn'); return; }
    if (!draft || draft.id !== f.id) draft = { id: f.id, to: fr.length === 1 ? fr[0].user : (draft && fr.some(function (x) { return x.user === draft.to; }) ? draft.to : ''), price: 0, sticker: '' };
    paintOffer();
  };
  function paintOffer() {
    const f = draft && findFish(draft.id); if (!f) { UI.close(); return; }
    const cap = M.cap(f), val = M.value(f), cust = M.custPrice(f), fr = M.friends(), full = M.openCount() >= M.LIM.open;
    const warn = (AA.sellWarnings ? AA.sellWarnings(f) : []).filter(function (x) { return x.indexOf('📦') !== 0; });
    UI.open('mkoffer', head('🤝 An einen Freund') + '<div class="mk-box">' +
      '<div class="mk-fish"><img src="' + img(f) + '" alt=""><div>' + fishLine(f) + '<br><small>Verkaufswert ' + coin() + ' ' + fmt(val) + '</small></div></div>' +
      (warn.length ? '<div class="mk-warn">' + warn.map(function (x) { return '<div>' + x + '</div>'; }).join('') + '</div>' : '') +
      '<div class="mk-sec">An wen?</div><div class="mk-friends">' + fr.map(function (x) {
        return '<button class="mk-fr' + (x.user === draft.to ? ' on' : '') + '" data-act="mkto" data-id="' + esc(x.user) + '">' + face(x) + '<b>' + esc(x.name) + '</b><small>Level ' + (x.level || 1) + '</small></button>';
      }).join('') + '</div>' +
      '<div class="mk-sec">Preis <small>(0 bis ' + fmt(cap) + ' – höchstens das Doppelte vom Verkaufswert)</small></div>' +
      '<div class="mk-price"><input id="mk-price" type="number" inputmode="numeric" min="0" max="' + cap + '" step="1" value="' + (draft.price | 0) + '">' + coin() +
      '<button class="seg' + (!draft.price ? ' active' : '') + '" data-act="mkp" data-id="0">🎁 Geschenk (0)</button>' +
      '<button class="seg' + (draft.price === val ? ' active' : '') + '" data-act="mkp" data-id="' + val + '">💰 Verkaufswert (' + fmt(val) + ')</button>' +
      (cust !== null ? '<button class="seg' + (draft.price === cust && cust !== val ? ' active' : '') + '" data-act="mkp" data-id="' + cust + '" title="So viel zahlt dein bester passender Kundenauftrag">🧾 Kundenpreis (' + fmt(cust) + ')</button>' : '') + '</div>' +
      '<div class="mk-sec">Gruß <small>(freiwillig)</small></div><div class="mk-stickers"><button class="seg' + (!draft.sticker ? ' active' : '') + '" data-act="mkst" data-id="">ohne</button>' +
      M.STICKERS.map(function (x) { return '<button class="seg' + (draft.sticker === x[0] ? ' active' : '') + '" data-act="mkst" data-id="' + x[0] + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="mk-note">📦 Der Fisch verlässt sofort dein Becken. Zurückholen geht, solange keiner angenommen hat – nach ' + M.LIM.days + ' Tagen ohne Antwort schwimmt er von selbst zurück. ' +
      'Hat dein Freund kein passendes Becken, kann er nicht annehmen. Höchstens ' + M.LIM.open + ' offene Angebote, ' + M.LIM.day + ' am Tag.</div>' +
      (full ? '<div class="mk-warn"><div>⏳ Du hast schon ' + M.LIM.open + ' offene Angebote – warte, bis eins beantwortet ist, oder hol eins zurück.</div></div>' : '') +
      '<div class="row end"><button class="btn grey" data-act="close">Abbrechen</button><button class="btn teal" data-act="mksend"' + (draft.to && !full ? '' : ' disabled') + '>📦 Abschicken</button></div></div>', 'small mk-m');
    const inp = $('#mk-price');
    if (inp) inp.addEventListener('input', function () { draft.price = Math.max(0, Math.min(cap, Math.round(+inp.value || 0))); document.querySelectorAll('#modal .mk-price .seg').forEach(function (b) { b.classList.toggle('active', +b.dataset.id === draft.price); }); });
  }
  function sendOffer() {
    const f = draft && findFish(draft.id); if (!f) { UI.close(); return; }
    const inp = $('#mk-price'), cap = M.cap(f);
    const price = Math.round(+(inp ? inp.value : draft.price) || 0);
    if (price < 0 || price > cap) { UI.toast('⚠️ Der Preis geht von 0 bis ' + fmt(cap) + ' Münzen.', 'warn'); AA.audio.play('error'); return; }
    const fr = M.friends().find(function (x) { return x.user === draft.to; });
    const r = M.offer(f, draft.to, price, draft.sticker);
    if (r !== true) { UI.toast('⚠️ ' + (M.WHY[r] ? '<b>' + esc(f.name) + '</b> ' + M.WHY[r] : (FAIL[r] || 'Das geht gerade nicht.')), 'warn'); AA.audio.play('error'); return; }
    draft = null;
    UI.close();
    AA.audio.play('chest');
    UI.toast('📦 <b>' + esc(f.name) + '</b> ist unterwegs zu <b>' + esc(fr ? fr.name : 'deinem Freund') + '</b> – ' + (price ? 'für ' + fmt(price) + ' Münzen.' : 'als Geschenk.'), 'love');
    if (UI.refreshFriends) UI.refreshFriends();
  }
  const FAIL = { offline: 'Keine Verbindung – der Freunde-Markt braucht dein Konto.', friend: 'Diesen Freund gibt es nicht mehr.', price: 'Der Preis passt nicht.',
    limit_open: 'Du hast schon ' + M.LIM.open + ' offene Angebote.', limit_day: 'Heute gingen schon ' + M.LIM.day + ' Angebote raus – morgen wieder.', not_friend: 'Ihr seid keine Freunde mehr.', bad: 'Das Paket war kaputt.',
    coins: 'Nicht genug Münzen.', full: 'Kein Platz: Alle passenden Becken sind voll.', tank: 'Dafür fehlt dir das passende Becken (z. B. Meeres- oder Tiefsee-Becken).', water: 'Dafür fehlt dir ein Becken mit dem passenden Wasser.',
    expired: 'Das Angebot ist abgelaufen.', gone: 'Das Angebot gibt es nicht mehr.', accepted: 'Schon angenommen.', declined: 'Schon abgelehnt.', cancelled: 'Schon zurückgeholt.', net: 'Keine Verbindung – versuch es gleich nochmal.', unknown: 'Dieses Tier kennt dein Spiel noch nicht – bitte neu laden.' };
  UI.marketFail = function (why, e) {
    UI.awayNote('↩️ <b>' + esc(e.fish.name) + '</b> ist zurück in deinem Becken: ' + esc(FAIL[why] || 'Das Angebot ging nicht raus.'), 'warn');
    if (UI.modalKind === 'market') UI.openMarket();
  };
  UI.marketSent = function () { if (UI.modalKind === 'market') UI.openMarket(); };

  /* ================= Angebote (Für dich / Von dir) ================= */
  let tab = 'in', busyId = null;
  UI.openMarket = function (t) {
    if (t) tab = t;
    if (!M.online()) { UI.toast('⚠️ Der Freunde-Markt braucht eine Verbindung und dein Konto.', 'warn'); return; }
    const inc = M.inc.filter(function (o) { return o.status === 'open'; }), pend = M.mk().out, out = M.outg;
    if (!M.ok) M.refresh(true);
    let body = '';
    if (tab === 'in') {
      body = inc.length ? inc.map(function (o) {
        const f = M.unpack(o.fish) || { sp: o.fish && o.fish.sp, name: o.fish && o.fish.name || '?', sex: 'm', adult: true, tricks: [] }, why = M.unpack(o.fish) ? M.canTake(o) : 'unknown';
        const busy = busyId === o.id;
        return '<div class="mk-row"><img class="mk-pic" src="' + (AA.FISH_BY[f.sp] ? img(f) : '') + '" alt=""><div class="mk-main">' + fishLine(f) +
          '<div class="mk-from">' + face(o) + '<span>von <b>' + esc(o.name) + '</b>' + (o.sticker && M.STICKER_BY[o.sticker] ? ' · <i class="mk-st">' + esc(M.STICKER_BY[o.sticker]) + '</i>' : '') + '</span></div>' +
          '<small class="mk-left">' + left(M.left(o)) + '</small>' + (why ? '<small class="mk-why">⚠️ ' + esc(FAIL[why] || '') + '</small>' : '') + '</div>' +
          '<div class="mk-act"><div class="mk-pr">' + priceTxt(o.price) + '</div><button class="btn green sm" data-act="mkacc" data-id="' + o.id + '"' + (why || busy ? ' disabled' : '') + '>' + (busy ? '…' : (o.price ? 'Kaufen' : 'Annehmen')) + '</button>' +
          '<button class="btn grey sm" data-act="mkdec" data-id="' + o.id + '"' + (busy ? ' disabled' : '') + '>Ablehnen</button></div></div>';
      }).join('') : '<div class="mk-empty">📭 Gerade keine Angebote für dich.<br><small>Freunde können dir Fische schicken – verkauft oder geschenkt.</small></div>';
    } else {
      const rows = pend.map(function (e) {
        return '<div class="mk-row"><img class="mk-pic" src="' + (AA.FISH_BY[e.fish.sp] ? img(e.fish) : '') + '" alt=""><div class="mk-main">' + fishLine(e.fish) + '<div class="mk-from"><span>an <b>' + esc(e.toName) + '</b></span></div>' +
          '<small class="mk-left">⏳ wird übertragen …' + (M.sending(e.key) ? '' : ' (wartet auf Verbindung)') + '</small></div><div class="mk-act"><div class="mk-pr">' + priceTxt(e.price) + '</div></div></div>';
      }).concat(out.map(function (o) {
        const f = M.unpack(o.fish) || { sp: o.fish && o.fish.sp, name: o.fish && o.fish.name || '?', sex: 'm', adult: true, tricks: [] }, busy = busyId === o.id;
        return '<div class="mk-row"><img class="mk-pic" src="' + (AA.FISH_BY[f.sp] ? img(f) : '') + '" alt=""><div class="mk-main">' + fishLine(f) + '<div class="mk-from">' + face(o) + '<span>an <b>' + esc(o.name) + '</b>' +
          (o.sticker && M.STICKER_BY[o.sticker] ? ' · <i class="mk-st">' + esc(M.STICKER_BY[o.sticker]) + '</i>' : '') + '</span></div><small class="mk-left">wartet auf Antwort · ' + left(M.left(o)) + '</small></div>' +
          '<div class="mk-act"><div class="mk-pr">' + priceTxt(o.price) + '</div><button class="btn grey sm" data-act="mkcan" data-id="' + o.id + '"' + (busy ? ' disabled' : '') + '>' + (busy ? '…' : '↩️ Zurückholen') + '</button></div></div>';
      }));
      body = rows.length ? rows.join('') : '<div class="mk-empty">📦 Du hast gerade nichts unterwegs.<br><small>Fisch antippen → „🤝 An Freund“.</small></div>';
    }
    const nIn = inc.length, nOut = pend.length + out.length;
    UI.open('market', head('🛍️ Freunde-Markt') + '<div class="mk-tabs"><button class="seg' + (tab === 'in' ? ' active' : '') + '" data-act="mktab" data-id="in">📥 Für dich' + (nIn ? ' <b class="mk-n">' + nIn + '</b>' : '') + '</button>' +
      '<button class="seg' + (tab === 'out' ? ' active' : '') + '" data-act="mktab" data-id="out">📤 Von dir' + (nOut ? ' <b class="mk-n">' + nOut + '</b>' : '') + '</button>' +
      '<span class="mk-coins">' + coin() + ' <b>' + fmt(AA.state.coins) + '</b></span></div><div class="mk-list">' + body + '</div>' +
      '<div class="mk-note">Kaufen zieht den Preis sofort ab, der Fisch zieht ins passende Becken mit dem meisten Platz – mit Name, Farbe, Genen und Tricks. Der Verkäufer bekommt die Münzen beim nächsten Nachsehen.</div>', 'small mk-m');
    UI.fillPhotos && UI.fillPhotos();
  };
  function sig() { return [M.at, M.inc.length, M.outg.length, M.mk().out.length, busyId, AA.state.coins].join(':'); }
  let lastSig = '';
  AA.on('market', function () {
    if (UI.refreshFriends) UI.refreshFriends();
    if (UI.modalKind === 'market' && sig() !== lastSig) { lastSig = sig(); const l = $('#modal .mk-list'), sc = l ? l.scrollTop : 0; UI.openMarket(); const l2 = $('#modal .mk-list'); if (l2) l2.scrollTop = sc; }
  });

  /* ================= Meldungen ================= */
  UI.marketGot = function (o, f, t, fresh) {
    AA.audio.play('chest');
    UI.awayNote('🎁 <b>' + esc(f.name) + '</b> (' + esc(AA.speciesName(f.sp, f.v)) + ') von <b>' + esc(o.name || '') + '</b> ist da – schwimmt jetzt in „' + esc(t.name) + '“' +
      (o.price ? ' (−' + fmt(o.price) + ' Münzen)' : '') + (fresh ? '. Neu im Sammelbuch!' : '.'), 'love');
  };
  UI.marketSettled = function (o, back) {
    const nm = esc(o.fish && o.fish.name || 'Dein Fisch'), who = esc(o.name || '');
    if (o.status === 'accepted') { AA.audio.play('coin'); UI.awayNote(o.price ? '💰 <b>' + who + '</b> hat <b>' + nm + '</b> gekauft: <b>+' + fmt(o.price) + ' Münzen</b>!' : '🎁 <b>' + who + '</b> hat <b>' + nm + '</b> angenommen – und freut sich riesig. 💛', 'gold'); return; }
    const why = o.status === 'declined' ? who + ' hat abgelehnt' : (o.status === 'expired' ? 'keine Antwort nach ' + M.LIM.days + ' Tagen' : 'zurückgeholt');
    UI.awayNote('↩️ <b>' + nm + '</b> ist zurück' + (back && back.t ? ' in „' + esc(back.t.name) + '“' : (back && back.wait ? ' – wartet auf ein Becken mit passendem Wasser' : '')) + ' (' + why + ').', 'warn');
  };
  UI.marketBack = function (r) { UI.awayNote('↩️ <b>' + esc(r.f.name) + '</b> schwimmt jetzt in „' + esc(r.t.name) + '“.', 'warn'); };

  /* ================= Freundes-Leiste ================= */
  UI.marketBarCard = function () {
    if (!M.online()) return '';
    const nIn = M.incomingOpen(), nOut = M.outgoingOpen();
    if (!nIn && !nOut) return '';
    return '<button class="fcard mk' + (nIn ? ' new' : '') + '" data-fb="market"><span class="fc-ico">🛍️</span><b>Angebote' + (nIn ? ' (' + nIn + ')' : '') + '</b><small>' +
      (nIn ? (nIn === 1 ? '1 neu für dich' : nIn + ' neu für dich') : '') + (nIn && nOut ? ' · ' : '') + (nOut ? nOut + ' unterwegs' : '') + '</small></button>';
  };
  UI.marketBadge = function () { return M.online() ? M.incomingOpen() : 0; };

  /* ================= Klicks ================= */
  UI.marketClick = function (act, id, b) {
    if (act === 'mkoffer') { const f = selFish(); if (f) UI.openMarketOffer(f); return true; }
    if (act === 'mkto') { if (draft) { const inp = $('#mk-price'); if (inp) draft.price = Math.round(+inp.value || 0); draft.to = id; paintOffer(); } return true; }
    if (act === 'mkp') { if (draft) { draft.price = Math.max(0, Math.round(+id || 0)); paintOffer(); } return true; }
    if (act === 'mkst') { if (draft) { const inp = $('#mk-price'); if (inp) draft.price = Math.round(+inp.value || 0); draft.sticker = M.STICKER_BY[id] ? id : ''; paintOffer(); } return true; }
    if (act === 'mksend') { sendOffer(); return true; }
    if (act === 'mktab') { tab = id === 'out' ? 'out' : 'in'; UI.openMarket(); return true; }
    if (act === 'mkacc' || act === 'mkdec' || act === 'mkcan') {
      const n = +id; if (busyId) return true;
      busyId = n; UI.openMarket();
      const p = act === 'mkacc' ? M.accept(n) : (act === 'mkdec' ? M.decline(n) : M.cancel(n));
      p.then(function (r) {
        busyId = null;
        if (r !== true) { UI.toast('⚠️ ' + (FAIL[r] || 'Das geht gerade nicht.'), 'warn'); AA.audio.play('error'); }
        else if (act === 'mkdec') UI.toast('👋 Abgelehnt – der Fisch schwimmt zurück zu seinem Besitzer.');
        if (UI.modalKind === 'market') UI.openMarket();
      });
      return true;
    }
    return false;
  };
})(window.AA);
