'use strict';
/* Awesome Aquarium – Runde 27b (27.12.2026): Riesen für Level 76–89 – Verhalten im Becken und die drehende Antenne des Mars-Rovers.
   Daten in js/data.js (Arten mit still + snap, log, greyTeen, sieve, nibble, rootcoil, fullSprite, ageValue; Deko mit spin).
   - Teppichhai: liegt am Grund (still) und schnappt blitzschnell zu (snap, js/fish.js).
   - Alligatorhecht (log): treibt die meiste Zeit reglos im Wasser wie ein Baumstamm, nur die Strömung schiebt ihn sacht.
   - Amazonas-Flussdelfin (greyTeen): Baby grau (eigenes Bild), Jungtier noch grau überhaucht, erwachsen rosa.
   - Riesenhai, Riesenmaulhai (sieve): alles normale Futter, das am offenen Maul vorbeikommt, ist weg – mehrere Flocken auf einmal.
   - Lederschildkröte (nibble): schwimmt ab und zu zu einer Qualle und knabbert harmlos an ihr (js/fish.js, Zustand „nibble“).
   - Grüne Anakonda (rootcoil): ringelt sich öfter und länger ein, am liebsten halb unter Holz und Wurzeln (js/snake.js).
   - Schwarzer Schlinger (fullSprite): nach Lebendfutter trägt er AA.RIESEN.full Spiel-Sekunden lang einen Kugelbauch (eigenes Bild).
   - Chinesischer Riesensalamander (walker): Höhlenbewohner (hab lurk) – tagsüber meist im Versteck, nachts unterwegs. Er schwimmt nicht
     durchs freie Wasser, er läuft auf vier Beinen über den Grund (Beine: js/rigs.js, bewegt von AA.drawLimbed).
   - Grönlandwal (ageValue): Wert + AA.AGE_VALUE.step je vollem Monat im Becken (js/state.js AA.fishValue). */
(function (AA) {
  const G = AA.G, TAU = Math.PI * 2, V = AA.view, UI = AA.ui;
  const S = function () { return AA.state; };
  const F = AA.Fish.prototype, BEH = AA.FISH_BEH;
  AA.RIESEN = { full: 1800, grey: [0.6, 0.3], greyCol: [152, 154, 166], sieveR: 0.085, sieveMax: 3, spin: 0.9 };

  /* ---------- Schwarzer Schlinger: Kugelbauch nach Lebendfutter ---------- */
  const fe0 = AA.foodEffect;
  AA.foodEffect = function (f, kind) {
    const r = fe0(f, kind);
    if (r === 'live' && AA.FISH_BY[f.sp].fullSprite) f.fullT = S().clock + AA.RIESEN.full;
    return r;
  };
  AA.isFull = function (f) { return !!(AA.FISH_BY[f.sp].fullSprite && f.fullT > S().clock); };

  /* ---------- Amazonas-Flussdelfin: Jungtier noch grau ----------
     Das große Bild ist rosa. In den Phasen 3 und 4 von 4 (Jungtier) liegt ein grauer Schleier darüber, der mit jeder Phase dünner wird;
     das Auge bleibt klar. Dasselbe gilt für das Pflaster mit dem traurigen Gesicht (AA.sadTint, gerufen aus AA.drawSad in js/tankview.js). */
  const greyC = new WeakMap();
  function greyed(im, k, eyes) {                       // eyes = [[x, y, r] in Bild-Pixeln] – dort bleibt das Original
    let m = greyC.get(im);
    if (!m) { m = {}; greyC.set(im, m); }
    const q = Math.round(k * 100);
    if (m[q]) return m[q];
    try {
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'), C = AA.RIESEN.greyCol;
      g.drawImage(im, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(' + C[0] + ',' + C[1] + ',' + C[2] + ',' + k.toFixed(2) + ')'; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
      (eyes || []).forEach(function (e) { g.save(); g.beginPath(); g.arc(e[0], e[1], e[2], 0, TAU); g.clip(); g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); g.restore(); });
      m[q] = c;
    } catch (e) { m[q] = im; }
    return m[q];
  }
  function greyK(f) { return f.def.greyTeen && !f.d.adult && f.ph >= 2 ? AA.RIESEN.grey[Math.min(1, f.ph - 2)] : 0; }
  const img0 = F.img, df0 = F.drawFish;
  let curGrey = 0;
  F.img = function () {
    const im = img0.call(this), k = greyK(this);
    if (!k || !im) return im;
    const rig = this.rig(), W = im.width, H = im.height;
    return greyed(im, k, (rig.eyes || []).map(function (e) { return [e[0] * W, e[1] * H, e[2] * W * 1.25]; }));
  };
  F.drawFish = function (ctx, t) { curGrey = greyK(this); try { df0.call(this, ctx, t); } finally { curGrey = 0; } };
  AA.sadTint = function (im, id) {                     // id = Sprite ohne „sad/“
    if (!curGrey || !im) return im;
    const m = AA.SAD && AA.SAD[id];
    const eyes = m && m.eye ? m.eye.map(function (e) { const w = m.r[2] - m.r[0], h = m.r[3] - m.r[1]; return [(e[0] - m.r[0]) / w * im.width, (e[1] - m.r[1]) / h * im.height, e[2] / w * im.width * 1.25]; }) : [];
    return greyed(im, curGrey, eyes);
  };

  /* ---------- Verhalten: Alligatorhecht treibt ---------- */
  BEH.drift = 1;
  const bh0 = F.behave;
  F.behave = function (dt, V2, tank, night) {
    const o = bh0.call(this, dt, V2, tank, night);
    if (o || !this.def.log) return o;
    const d = this.d;
    if (d.sick || this.ghost || night || d.hunger < 0.3 || V2.photoMode) return null;
    if (this.state === 'drift') {
      this.logT -= dt;
      if (this.logT <= 0) { this.logW = AA.rand(9, 22); this.wait = 0; return null; }      // genug getrieben: eine Runde schwimmen
      const lim = AA.xLimits(this.z), m = this.size() * 0.5;
      this.logX += this.logV * dt;
      if (this.logX < lim[0] + m || this.logX > lim[1] - m) { this.logV = -this.logV; this.logX = AA.clamp(this.logX, lim[0] + m, lim[1] - m); }
      this.resting = true;                           // Flossen fast still
      return { tx: this.logX, ty: this.logY, b: 0.3, r: 1.5 };
    }
    if (this.state !== 'wander') return null;
    this.logW = (this.logW === undefined ? AA.rand(2, 9) : this.logW) - dt;
    if (this.logW > 0) return null;
    const s = this.size(), h = s * this.ar(), top = G.top + h * 0.5 + 30, bot = AA.floorY(this.z, this.x) - h * 0.5 - 60;
    this.state = 'drift'; this.logT = AA.rand(26, 64);
    this.logX = this.x; this.logY = AA.clamp(this.y, top, Math.max(top, top + (bot - top) * 0.6)); this.logV = (Math.random() < 0.5 ? -1 : 1) * AA.rand(2, 5);
    return { tx: this.logX, ty: this.logY, b: 0.3, r: 1.5 };
  };

  /* ---------- Riesenhai, Riesenmaulhai: sieben ---------- */
  const up0 = F.update;
  F.update = function (dt, V2, tank) {
    up0.call(this, dt, V2, tank);
    const def = this.def, d = this.d;
    if (def.walker && !this.ghost && this.state === 'wander') {      // Riesensalamander läuft
      const hh = this.size() * this.ar() * 0.5, fyT = AA.floorY(this.zT !== undefined ? this.zT : this.z, this.tx) - hh, fy = AA.floorY(this.z, this.x) - hh;
      if (this.ty < fyT - 5 || this.ty > fyT) this.ty = fyT - 2;      // jedes Ziel liegt am Boden – auch das erste nach dem Einsetzen, eins nach einem Schreck oder eins, das unter den Boden geraten ist (neue Boden-Form): Ein Ziel, das er nicht erreicht, hielte ihn für immer fest
      if (this.y < fy - 3) this.y = Math.min(fy - 3, this.y + 70 * dt);      // wechselt er unterwegs die Tiefe (oder kommt vom Fressen): sacht auf den Grund sinken
    }
    if (!def.sieve || this.ghost || this.dead || this.state === 'enter' || this.state === 'leave' || !V2.food.length || d.hunger >= 0.97) return;
    const m = this.mouth(), R = 14 + this.size() * AA.RIESEN.sieveR;
    let n = 0, rec = false;
    for (let i = 0; i < V2.food.length && n < AA.RIESEN.sieveMax; i++) {
      const fl = V2.food[i];
      if (fl.eaten || fl.kind) continue;             // Spezialfutter frisst er wie alle anderen, Bissen für Bissen
      if (Math.hypot(fl.x - m.x, fl.y - m.y) > R) continue;
      fl.eaten = true; n++;
      if (AA.bite(d)) rec = true;
      if (d.hunger >= 0.97) break;
    }
    if (!n) return;
    this.chomp = Math.max(this.chomp, 0.7);
    AA.audio.play('eat');
    if (rec) { this.say('💚', 1.6); AA.emit('recovered', d, tank); }
  };

  /* ---------- Riesensalamander: läuft über den Grund ----------
     Jedes Ziel beim Umherstreifen liegt direkt auf dem Boden – nachts, wenn er unterwegs ist, und auf dem Ausflug am Tag. */
  const pt0 = F.pickTarget;
  F.pickTarget = function (V2, night) {
    pt0.call(this, V2, night);
    if (!this.def.walker || this.def.still) return;
    const h = this.size() * this.ar(), z = this.zT !== undefined ? this.zT : this.z, bot = AA.floorY(z, this.tx) - h * 0.5;
    this.ty = Math.max(G.top + h * 0.5, AA.rand(bot - 4, bot));
  };

  /* ---------- Lederschildkröte: die nächste Qualle zum Anknabbern (js/fish.js ruft AA.nibblePartner) ---------- */
  AA.nibblePartner = function (f) {
    let best = null, bd = 1e9;
    for (let i = 0; i < V.fish.length; i++) {
      const o = V.fish[i];
      if (o === f || o.ghost || !(o.def.jelly || o.def.id === 'jellyfish') || o.state === 'enter' || o.state === 'leave') continue;      // jelly = die Quallen seit Runde 20; die rosa Qualle von früher trägt das Zeichen nicht
      const dd = Math.hypot(o.x - f.x, o.y - f.y);
      if (dd < bd) { bd = dd; best = o; }
    }
    return best;
  };

  /* ---------- Mars-Rover: die Antenne dreht sich noch ----------
     Das Teil (deco/<id>_spin) ist aus dem Rover-Bild ausgeschnitten. Von der Seite gesehen dreht sich eine Schüssel, indem sie um ihren Mast
     schmaler wird, umklappt und wieder breiter wird. Gerufen aus drawDeco (js/tankview.js), im Rahmen des Stücks: Fuß-Mitte = (0, 0). */
  AA.drawSpin = function (ctx, def, o, b, t) {
    const im = AA.assets.get('deco/' + def.id + '_spin'), R = def.spin;
    if (!im || !R) return;
    const x0 = -b.w / 2 + R[0] * b.w, y0 = -b.h + R[1] * b.h, w = R[2] * b.w, h = R[3] * b.h, ax = x0 + R[4] * w;
    let k = Math.cos(t * AA.RIESEN.spin + (o.x * 0.01) % TAU);
    if (Math.abs(k) < 0.06) k = k < 0 ? -0.06 : 0.06;
    ctx.save();
    ctx.translate(ax, 0); ctx.scale(k, 1);
    ctx.drawImage(im, x0 - ax, y0, w, h);
    ctx.restore();
  };

  /* ---------- Fisch-Karte: Schildchen ---------- */
  const wc0 = UI.wildChips;
  UI.wildChips = function (d, def, t, chip) {
    if (wc0) wc0(d, def, t, chip);
    if (def.ageValue) {
      const n = AA.monthsWith(d), A = AA.AGE_VALUE;
      chip('🕰️ ' + (n ? n + (n === 1 ? ' Monat' : ' Monate') + ' bei dir · +' + Math.round(n * A.step * 100) + ' %' : 'Wird mit der Zeit wertvoller'),
        'Sein Wert steigt mit jedem vollen Monat (30 Tage), den er bei dir lebt, um ' + Math.round(A.step * 100) + ' % – höchstens ' + A.max + ' Monate lang.', n ? 'ok' : '');
    }
    if (AA.isFull(d)) chip('🎈 Kugelbauch', 'Hat Lebendfutter verschluckt – der Bauch bleibt noch ' + AA.fmtShort((d.fullT - S().clock) / AA.speed()) + ' rund.', 'ok');
    else if (def.fullSprite) chip('🐟 Mag Lebendfutter', 'Nach Lebendfutter (Shop → Futter) trägt er eine Weile einen Kugelbauch.');
    if (def.greyTeen && !d.adult) chip('🌸 Wird noch rosa', 'Kommt grau zur Welt und wird erst mit dem Alter rosa.');
    if (def.sieve) chip('🫧 Siebt Futter', 'Schwimmt mit offenem Maul durch die Flocken und erwischt mehrere auf einmal.');
    if (def.log) chip('🪵 Treibt', 'Steht die meiste Zeit reglos im Wasser wie ein Baumstamm.');
    if (def.nibble) chip('🎐 Knabbert an Quallen', 'Leben Quallen im selben Becken, schwimmt sie ab und zu hin und knabbert – ganz harmlos.');
    if (def.rootcoil) chip('🌿 Mag Wurzeln', 'Ringelt sich halb unter Holz und Wurzeln ein (Shop → Deko) – nur die Nase schaut heraus. Ohne Holz nimmt sie einen Felsen.');
    if (def.walker) chip('🦎 Läuft über den Grund', 'Schwimmt nicht durchs freie Wasser: Er läuft auf vier Beinen über den Boden. Tagsüber sitzt er meist im Versteck, nachts ist er unterwegs.');
  };
})(window.AA);
