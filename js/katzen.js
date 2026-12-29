'use strict';
/* Awesome Aquarium – Runde 27b (27.12.2026): Schnorchel-Katzen.
   Sechs Fellfarben, jede eine eigene Art der Familie „katze“ (js/data.js: kin, AA.KIN). Rot und Schwarz gibt es im Shop, Blaugrau, Smoking,
   Glückskatze und Schneeweiß nur aus der Zucht (breedOnly).
   - Paaren: je ein erwachsener Kater und eine erwachsene Katze, egal welche Farbe (AA.sameKin in js/state.js AA.mateStatus).
   - Fellfarbe: Jedes Ei würfelt (AA.kinRoll, gerufen aus finishMate in js/state.js). Dieselben Zahlen wie bei den Farbvarianten:
     Haben beide Eltern dieselbe Farbe, erbt das Kätzchen sie mit AA.VAR.inherit2 (75 %). Sonst erbt es mit AA.VAR.inherit1 (30 %) Papas
     und mit weiteren 30 % Mamas Farbe. Erbt es nichts (25 % bzw. 40 %), entscheiden die Gewichte in AA.KIN.katze.roll.
     Farbfutter im Bauch eines Elternteils: Die seltensten Farben (Gewicht ≤ AA.FOOD2.color.rare – Dreifarbig, Schneeweiß) fallen beim
     Würfeln 3× so oft. Verbraucht wird je Ei eine Ladung, aber wie überall nur, wenn das Ei wirklich würfelt (geerbte Farbe kostet nichts).
     Farbvarianten (Gold, Albino …) gibt es bei Katzen nicht: finishMate ruft AA.rollVariant für ein Familien-Ei gar nicht erst.
   - Geschlecht: rote Kätzchen sind zu 80 % Kater, Glückskatzen zu 98 % Mädchen (male an der Art, AA.makeFish).
   - Streicheln: Katze antippen – sie schnurrt, kneift die Augen zu, Herzchen steigen auf (AA.petCat, gerufen aus js/main.js).
   - Laserpunkt: mit der Hand ins freie Wasser tippen und gedrückt halten – nach AA.KATZEN.laserDelay Sekunden erscheint ein roter Punkt,
     alle Katzen im Becken paddeln hinterher (Zustand „laser“). Loslassen: Punkt weg.
   Tiger, die Tauch-Katze (tigerkatze), gehört nicht zur Familie: eigene Art, unfruchtbar, Einzelstück. Streicheln und Laserpunkt mag sie auch. */
(function (AA) {
  const G = AA.G, TAU = Math.PI * 2, V = AA.view, UI = AA.ui, $ = AA.$;
  const S = function () { return AA.state; };
  const F = AA.Fish.prototype, BEH = AA.FISH_BEH;
  const esc = AA.esc || function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  AA.KATZEN = { laserDelay: 0.35, laserReach: 0.34, petEvery: 0.8 };

  /* ---------- Fellfarbe würfeln ---------- */
  function rollTable(K, lucky) { return lucky ? AA.colorForms(K.roll) : K.roll; }
  /* Wahrscheinlichkeit je Art für das Ei dieser beiden Eltern: { art: Anteil } (zusammen 1) – dieselbe Rechnung wie AA.kinRoll */
  AA.kinOdds = function (a, b) {
    const K = AA.KIN[AA.kinOf(a.sp)], C = AA.VAR, out = {};
    if (!K) return out;
    const lucky = !!(AA.colorFed && AA.colorFed(a, b)), R = rollTable(K, lucky);
    let tot = 0, rest = 1;
    for (const k in R) { tot += R[k]; out[k] = 0; }
    const ka = K.roll[a.sp] !== undefined, kb = K.roll[b.sp] !== undefined;
    if (ka && kb && a.sp === b.sp) { out[a.sp] += C.inherit2; rest = 1 - C.inherit2; }
    else {
      const pa = ka ? C.inherit1 : 0, pb = kb ? C.inherit1 : 0;
      if (ka) out[a.sp] += pa;                           // 30 % Papas Farbe, 30 % Mamas Farbe, der Rest würfelt
      if (kb) out[b.sp] += pb;
      rest = 1 - pa - pb;
    }
    for (const k in R) out[k] += rest * R[k] / tot;
    return out;
  };
  /* Für das Ei von a und b: { sp, lucky } – lucky = das Farbfutter hat eine seltene Farbe gebracht.
     dry = nur rechnen (Tests): Dann bleibt das Farbfutter im Bauch. */
  AA.kinRoll = function (a, b, dry) {
    const K = AA.KIN[AA.kinOf(a.sp)], C = AA.VAR;
    if (!K) return null;
    const ka = K.roll[a.sp] !== undefined, kb = K.roll[b.sp] !== undefined, r0 = Math.random();
    if (ka && kb && a.sp === b.sp) { if (r0 < C.inherit2) return { sp: a.sp, lucky: false }; }
    else {
      let acc = 0;
      if (ka) { acc += C.inherit1; if (r0 < acc) return { sp: a.sp, lucky: false }; }
      if (kb) { acc += C.inherit1; if (r0 < acc) return { sp: b.sp, lucky: false }; }
    }
    const lucky = !!(AA.colorFed && AA.colorFed(a, b)), R = rollTable(K, lucky);
    if (lucky && !dry) AA.colorUse(a, b);              // das Ei würfelt wirklich: eine Ladung Farbfutter ist weg
    let sum = 0; for (const k in R) sum += R[k];
    let r = Math.random() * sum, last = a.sp;
    for (const k in R) { last = k; r -= R[k]; if (r <= 0) return { sp: k, lucky: lucky && R[k] !== K.roll[k] }; }
    return { sp: last, lucky: false };
  };
  /* Kurzname der Farbe (für Listen): „Rot getigert“, „Schneeweiß“ … */
  AA.kinShort = function (sp) { const Fm = AA.FORMS[sp]; return Fm && Fm.plain ? Fm.plain : AA.FISH_BY[sp].name; };
  AA.kinOddsTxt = function (odds) {
    return Object.keys(odds).sort(function (x, y) { return odds[y] - odds[x]; }).map(function (k) {
      const p = odds[k] * 100;
      return esc(AA.kinShort(k)) + ' ' + (p >= 9.95 ? Math.round(p) : String(Math.round(p * 10) / 10).replace('.', ',')) + ' %';
    }).join(' · ');
  };
  /* die Würfel-Tabelle in Anteilen (zusammen 1): Sie gilt nur für die Eier, die keine Elternfarbe erben – für die Fisch-Karte */
  AA.kinBase = function (kin) { const K = AA.KIN[kin], o = {}; let t = 0; for (const k in K.roll) t += K.roll[k]; for (const k in K.roll) o[k] = K.roll[k] / t; return o; };
  /* Chance auf die Fellfarbe sp, wenn n Eltern (0, 1 oder 2) sie tragen und die anderen eine andere – ohne Farbfutter; fürs Sammelbuch */
  AA.kinChance = function (sp, n) {
    const K = AA.KIN[AA.kinOf(sp)], C = AA.VAR, w = AA.kinBase(AA.kinOf(sp))[sp] || 0;
    if (!K) return 0;
    return n >= 2 ? C.inherit2 + (1 - C.inherit2) * w : (n === 1 ? C.inherit1 : 0) + (1 - 2 * C.inherit1) * w;
  };
  /* die Fellfarben, denen das Farbfutter hilft (Gewicht ≤ AA.FOOD2.color.rare), als Text: „Dreifarbig und Schneeweiß“ */
  AA.kinBoosted = function (kin) {
    const K = AA.KIN[kin], n = [];
    for (const k in K.roll) if (K.roll[k] <= AA.FOOD2.color.rare) n.push(AA.kinShort(k));
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' und ' + n[n.length - 1] : (n[0] || '');
  };
  function pct(p) { p *= 100; return (p >= 9.95 ? String(Math.round(p)) : String(Math.round(p * 10) / 10).replace('.', ',')) + ' %'; }
  AA.kinPct = pct;

  /* ---------- Schlüpfen: jetzt zeigt sich die Fellfarbe ----------
     Gerufen aus dem „hatched“-Ablauf in js/main.js (Becken, das gerade offen ist); true = Meldung ist erledigt. */
  AA.kinHatch = function (baby, egg, p, fresh) {
    const def = AA.FISH_BY[baby.sp], K = def.kin && AA.KIN[def.kin];
    if (!K) return false;
    const rare = !!def.breedOnly, top = !!def.gem, odd = def.male !== undefined && def.male < 0.5 && baby.sex === 'm';      // odd = Glückskater
    if (AA.autoKeep) AA.autoKeep(baby);                // Schneeweiß, Klasse S: gleich geschützt (js/fishlist.js) – die Meldung unten sagt es
    const col = (AA.FORMS[baby.sp] || {}).col || '#fff3a6';
    V.floatText(p.x, p.y - 60, (top ? '👑 ' : (rare ? '🎲 ' : '')) + AA.kinShort(baby.sp) + '!', top ? '#fff3a6' : '#ffffff');
    if (rare || fresh || odd) {
      V.puff('star', p.x, p.y - 10, top ? 12 : 6);
      for (let i = 0; i < (top ? 26 : 12); i++) V.twinkle(p.x + AA.rand(-70, 70), p.y + AA.rand(-90, 20), i % 2 ? '#fff3a6' : col, AA.rand(10, 20));
      AA.audio.play(top ? 'level' : 'chest'); AA.audio.play('sparkle');
    }
    UI.toast((top ? '👑 <b>Die Krönung!</b> ' : (rare ? '🎲 <b>Seltene Fellfarbe!</b> ' : '🐣 ')) + 'Aus dem Ei schlüpft ' + esc(baby.name) + ', ein ' + esc(K.young) + ' – Fellfarbe <b>' + esc(AA.kinShort(baby.sp)) + '</b> ' + (baby.sex === 'm' ? '♂' : '♀') + '.' +
      (odd ? '<br><small>🍀 Ein Glückskater! Das ist nur etwa eins von fünfzig dreifarbigen Kätzchen.</small>' : '') +
      (egg && egg.lucky ? '<br><small>🌈 Das Farbfutter hat geholfen.</small>' : '') +
      (baby.keep ? '<br><small>🔒 Gleich geschützt, damit ' + (baby.sex === 'm' ? 'er' : 'sie') + ' nicht aus Versehen verkauft wird.</small>' : ''), rare || fresh || odd ? 'big' : '');
    if (rare || fresh) AA.save();
    return true;
  };
  /* in einem anderen Becken geschlüpft: nur bei einer seltenen Fellfarbe Bescheid sagen (wie bei Farbvarianten) */
  AA.on('hatched', function (baby, egg, t, fresh) {
    if (AA.quiet || t === AA.tank()) return;
    const def = AA.FISH_BY[baby.sp];
    if (!def.kin || !def.breedOnly) return;
    AA.audio.play('sparkle');
    UI.toast('🎲 In „' + esc(t.name) + '“ ist ein ' + esc(AA.KIN[def.kin].young) + ' mit seltener Fellfarbe geschlüpft: <b>' + esc(AA.kinShort(baby.sp)) + '</b>.' + (egg && egg.lucky ? ' 🌈' : ''), 'big');
  });

  /* ---------- Streicheln ---------- */
  AA.petCat = function (f) {
    if (!f || !f.def.cat || f.ghost || f.d.sick) return false;
    const now = V.time;
    if (f.petT && now - f.petT < AA.KATZEN.petEvery) return false;
    f.petT = now; f.purrT = 1.9;
    const s = f.size(), h = s * f.ar();
    f.say('😻', 1.7);
    V.puff('heart', f.x + f.dir * s * 0.2, f.y - h * 0.45, 3);
    for (let i = 0; i < 3; i++) V.addBubble(f.x + AA.rand(-s * 0.2, s * 0.3), f.y - h * 0.3, AA.rand(2, 4));
    AA.audio.play('purr');
    S().stats.pets = (S().stats.pets | 0) + 1;
    return true;
  };

  /* ---------- Laserpunkt ---------- */
  let arm = null;                                      // { t: Zeit des Tipps } – solange der Finger im freien Wasser liegt
  AA.laserArm = function () { arm = AA.hasCats() ? { t: V.time } : null; };
  AA.laserOff = function () { arm = null; };
  AA.hasCats = function () { for (let i = 0; i < V.fish.length; i++) if (V.fish[i].def.cat && !V.fish[i].ghost) return true; return false; };
  AA.laserOn = function () {
    const P = V.pointer;
    return !!(arm && P.down && P.inside && V.tool === 'hand' && !V.photoMode && !UI.modalKind && !V.dragDeco && !V.dragEgg && !V.sizing && V.time - arm.t >= AA.KATZEN.laserDelay);
  };
  AA.drawLaser = function (ctx, t) {
    if (!AA.laserOn()) return;
    const P = V.pointer, k = 0.85 + 0.15 * Math.sin(t * 17), x = P.x + Math.sin(t * 31) * 1.2, y = P.y + Math.cos(t * 27) * 1.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 1, x, y, 26 * k);
    g.addColorStop(0, 'rgba(255,60,50,0.75)'); g.addColorStop(0.35, 'rgba(255,30,30,0.28)'); g.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 26 * k, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ff2a1f'; ctx.beginPath(); ctx.arc(x, y, 5.5 * k, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,235,225,0.95)'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 2 * k, 0, TAU); ctx.fill();
    ctx.restore();
  };

  /* ---------- Verhalten ---------- */
  BEH.laser = 1;
  const bh0 = F.behave, up0 = F.update;
  F.behave = function (dt, V2, tank, night) {
    if (this.def.cat && !this.ghost && !this.d.sick && AA.laserOn() && this.state !== 'beg') {
      const P = V2.pointer, s = this.size(), h = s * this.ar(), rg = this.rig(), mm = rg.mouth || [0.93, 0.62];
      if (this.state !== 'laser') { this.state = 'laser'; this.say('❗', 0.7); this.laserDir = P.x >= this.x ? 1 : -1; }
      else if (Math.abs(P.x - this.x) > s * 0.7) this.laserDir = P.x >= this.x ? 1 : -1;      // Seite nur wechseln, wenn der Punkt deutlich drüben ist – sonst zappelt sie
      const lim = AA.xLimits(this.z), top = G.top + h * 0.5, bot = AA.floorY(this.z, this.x) - h * 0.5;
      const off = ((this.seed * 7) % 5 - 2) * 13, back = ((this.seed * 13) % 3) * s * 0.2;      // lockeres Rudel: jede hat ihren Platz, mal höher, mal tiefer, mal eine halbe Länge dahinter
      const tx = AA.clamp(P.x - this.laserDir * ((mm[0] - 0.5) * s + back), lim[0] + s * 0.45, lim[1] - s * 0.45);
      const ty = AA.clamp(P.y - (mm[1] - 0.5) * h + off, top, Math.max(top, bot));
      const near = Math.hypot(P.x - (this.x + this.laserDir * (mm[0] - 0.5) * s), P.y - (this.y + (mm[1] - 0.5) * h)) < 26 + s * 0.1;
      if (near) { this.pounceT = (this.pounceT || 0) - dt; if (this.pounceT <= 0) { this.pounceT = AA.rand(0.5, 1.1); this.chomp = Math.max(this.chomp, 0.7); if (Math.random() < 0.5) this.say('😼', 0.8); } }
      this.faceLock = this.laserDir;
      return { tx: tx, ty: ty, b: 2.7, r: 4, face: this.laserDir };
    }
    return bh0.call(this, dt, V2, tank, night);
  };
  F.update = function (dt, V2, tank) {
    up0.call(this, dt, V2, tank);
    if (this.purrT > 0) {                              // schnurrt: Augen zu, kleines Wackeln, ab und zu ein Herz
      this.purrT -= dt; this.eyeShut = this.purrT > 0.15;
      this.purrH = (this.purrH || 0) - dt;
      if (this.purrH <= 0 && this.purrT > 0.3) { this.purrH = 0.45; V2.puff('heart', this.x + AA.rand(-14, 14), this.y - this.size() * this.ar() * 0.5, 1); }
      if (this.purrT <= 0) { this.eyeShut = false; this.blinkT = AA.rand(1, 4); }
    }
  };

  /* ---------- Fisch-Karte ---------- */
  const wc0 = UI.wildChips;
  UI.wildChips = function (d, def, t, chip) {
    if (wc0) wc0(d, def, t, chip);
    if (def.kin && AA.KIN[def.kin]) chip('🎲 Fellfarbe wird gewürfelt', 'Paare zwei ' + AA.KIN[def.kin].many + ' (♂ + ♀), egal welche Farbe. Jedes ' + AA.KIN[def.kin].young + ' erbt zu ' + Math.round(AA.VAR.inherit1 * 100) + ' % Papas und zu ' + Math.round(AA.VAR.inherit1 * 100) + ' % Mamas Fellfarbe – haben beide dieselbe, zu ' + Math.round(AA.VAR.inherit2 * 100) + ' %. Sonst wird gewürfelt: ' + AA.kinOddsTxt(AA.kinBase(def.kin)).replace(/<[^>]+>/g, '') + '. Was bei einem Paar genau drin ist, zeigt der Zuchtplaner.');
    if (def.cat) chip('🐾 Streicheln', 'Antippen: Sie schnurrt. Finger im freien Wasser gedrückt halten: Ein roter Laserpunkt erscheint, und alle Katzen paddeln hinterher.');
  };
  const cl0 = UI.cardLife;
  UI.cardLife = function (d) {
    if (cl0) cl0(d);
    const def = AA.FISH_BY[d.sp], K = def.kin && AA.KIN[def.kin], hn = $('#c-hint');
    if (!K || !hn || d.sick || !d.adult) return;
    const t = AA.tank(), ms = AA.fishMateStatus(d, t), tx = hn.textContent || '';
    if (ms.ok && tx.indexOf('Jede Balz bringt ein Ei') === 0) {
      hn.textContent = 'Jede Balz bringt ein Ei – danach ruhen sich die beiden ' + AA.fmtDur(AA.mateCooldown(t, d.sp, false) / AA.speed()) + ' aus. 🎲 Jedes ' + K.young + ' würfelt seine Fellfarbe; was genau drin ist, zeigt der Zuchtplaner (❤ Paaren).' +
        (d.colorN > 0 ? ' 🌈 Farbfutter wirkt: ' + AA.kinBoosted(def.kin) + ' fallen beim Würfeln 3× so oft – noch ' + (d.colorN === 1 ? '1 Ei' : d.colorN + ' Eier') + '.' : '');
    } else if (!ms.ok && (ms.why === 'nomale' || ms.why === 'nofemale') && tx.indexOf('Zum Paaren fehlt') === 0) {      // nur den Paarungs-Hinweis ersetzen (Training und „zu jung“ gehen vor)
      hn.textContent = ms.why === 'nomale' ? 'Zum Paaren fehlt ein erwachsener Kater (♂) – die Fellfarbe ist egal.' : 'Zum Paaren fehlt eine erwachsene Katze (♀) – die Fellfarbe ist egal.';
    }
  };

  /* ---------- Zuchtplaner: Fellfarben statt Farbvariante (js/farmui.js ruft UI.kinForecast) ---------- */
  UI.kinForecast = function (a, b) {
    const K = AA.KIN[AA.kinOf(a.sp)];
    if (!K) return '';
    const odds = AA.kinOdds(a, b), lucky = !!(AA.colorFed && AA.colorFed(a, b));
    const rows = Object.keys(odds).sort(function (x, y) { return odds[y] - odds[x]; }).map(function (k) {
      const p = odds[k], Fm = AA.FORMS[k] || {}, known = AA.bookHas(k);
      return '<div class="fc-row' + (p < 0.0005 ? ' zero' : '') + '"><b class="cls kin" style="--cc:' + (Fm.col || '#888') + '" title="' + esc(AA.FISH_BY[k].name) + (known ? '' : ' – noch nicht im Sammelbuch') + '">' + (known ? '' : '✨') + '</b><span class="fc-kin">' + esc(AA.kinShort(k)) + '</span>' +
        '<span class="fc-bar"><i style="width:' + Math.round(p * 100) + '%;background:' + (Fm.col || '#888') + '"></i></span><span class="fc-p">' + (p >= 0.0995 ? Math.round(p * 100) : String(Math.round(p * 1000) / 10).replace('.', ',')) + ' %</span></div>';
    }).join('');
    return '<div class="p-h">Fellfarbe des ' + esc(K.young) + 's</div><div class="fc-cls fc-kins">' + rows + '</div>' +
      (lucky ? '<div class="fc-color">🌈 Farbfutter wirkt – ' + esc(AA.kinBoosted(AA.kinOf(a.sp))) + ' fallen 3× so oft</div>' : '');
  };
})(window.AA);
