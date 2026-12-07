// Ausgleichsrechnung in Stufen: aus den gemessenen Zeilen die Lage und Wölbung der Seite bestimmen.
//
// Was die Rechnung als Wissen über eine Druckseite benutzt:
//   1. Grundlinien sind gerade und waagerecht.
//   2. Die Mittellänge (x-Höhe) ist in einer Schrift überall gleich groß  → liefert die Kippung nach hinten.
//   3. Zeilenanfänge (und im Blocksatz Zeilenenden) einer Spalte stehen senkrecht übereinander.
//   4. Innerhalb eines Absatzes ist der Zeilenabstand gleich.
// 3 und 4 gelten nicht überall, deshalb werden sie erst nach einer ersten Lösung gesucht und robust gewichtet.
import { baueModell, lm, dreh, mal } from './modell.js';
import { median } from './bild.js';

export function passeAn(zeilenAlle, kam, opt = {}) {
  const { f, cx, cy } = kam;
  const zeilen = zeilenAlle.filter(z => z.basis.length >= 4);
  if (zeilen.length < 3) throw new Error('Zu wenig Text gefunden (weniger als drei Zeilen).');
  // Messpunkte in flache Felder legen
  const nB = zeilen.reduce((s, z) => s + z.basis.length, 0), nO = zeilen.reduce((s, z) => s + z.oben.length, 0);
  const bx = new Float64Array(nB), by = new Float64Array(nB), bz = new Int32Array(nB);
  const ox = new Float64Array(nO), oyT = new Float64Array(nO), oyB = new Float64Array(nO), oz = new Int32Array(nO);
  let k = 0, m = 0, sx = 0, sy = 0;
  zeilen.forEach((z, i) => {
    for (const q of z.basis) { bx[k] = q[0]; by[k] = q[1]; bz[k++] = i; sx += q[0]; sy += q[1]; }
    for (const q of z.oben) { ox[m] = q[0]; oyT[m] = q[1]; oyB[m] = q[2]; oz[m++] = i; }
  });
  const xhPx = median(zeilen.map(z => z.xh));
  const dB = (opt.huber || 0.1) * xhPx;           // Huber-Schwelle in Pixeln
  const x0 = sx / nB, y0 = sy / nB;
  // Startlage: Seite parallel zum Bild, um die mittlere Zeilenrichtung gedreht
  const roll = median(zeilen.filter(z => z.basis.length >= 8).map(z => Math.atan2(z.ende[1] - z.anfang[1], z.ende[0] - z.anfang[0])));
  const R0 = dreh([0, 0, roll || 0]);
  let cfg = { f0: f, cx, cy, kante: kam.kante || 2 * Math.max(cx, cy), p0: [x0, y0], R0, a0: -0.5, da: 1, K: 2 };
  let par = new Float64Array(7 + cfg.K); // die letzten drei: ln(f/f0) und Hauptpunktversatz, bleiben 0, solange die Kamera bekannt ist

  // Zustand, den die Stufen nach und nach füllen
  let xhGruppe = new Uint8Array(zeilen.length).fill(1); // Zeilen, deren Mittellänge zur Hauptschrift gehört
  let raender = [];   // [{idx:[Zeilen], seite:'a'|'e'}]
  let bloecke = [];   // [{idx:[Zeilen in Folge]}]
  const gew = { xh: opt.gewXh ?? 0.7, rand: opt.gewRand ?? 1, abstand: opt.gewAbstand ?? 1.5, glatt: opt.glatt ?? 25, alpha: 40, f: opt.gewF ?? 6, hp: opt.gewHp ?? 60 };
  const tmp = [0, 0, 0];

  function reste(parVoll) {
    const mod = baueModell(parVoll, cfg), f = mod.f;
    const K = cfg.K, nRand = raender.reduce((s, r) => s + r.idx.length, 0), nAbst = bloecke.reduce((s, b) => s + b.idx.length, 0);
    const N = nB + nO + Math.max(0, K - 2) + 4 + nRand + nAbst;
    const r = new Float64Array(N), delta = new Float64Array(N).fill(dB);
    // 1) Grundlinien
    const sum = new Float64Array(zeilen.length), anz = new Float64Array(zeilen.length), vv = new Float64Array(nB), tt = new Float64Array(nB);
    for (let i = 0; i < nB; i++) { mod.rueck(bx[i], by[i], tmp); vv[i] = tmp[1]; tt[i] = tmp[2]; sum[bz[i]] += tmp[1]; anz[bz[i]]++; }
    const vMittel = sum.map((s, i) => s / anz[i]);
    for (let i = 0; i < nB; i++) r[i] = (vv[i] - vMittel[bz[i]]) * f / tt[i];
    // 2) Mittellänge
    let o = nB, se = 0, ne = 0;
    const ee = new Float64Array(nO), te = new Float64Array(nO);
    for (let i = 0; i < nO; i++) {
      mod.rueck(ox[i], oyB[i], tmp); const vb = tmp[1], t1 = tmp[2];
      mod.rueck(ox[i], oyT[i], tmp);
      ee[i] = vb - tmp[1]; te[i] = 0.5 * (t1 + tmp[2]);
      if (xhGruppe[oz[i]]) { se += ee[i]; ne++; }
    }
    const eMittel = ne ? se / ne : 0;
    for (let i = 0; i < nO; i++) r[o + i] = xhGruppe[oz[i]] ? gew.xh * (ee[i] - eMittel) * f / te[i] : 0;
    o += nO;
    // 3) Glätte des Profils und Zügel für die Verdrehung
    for (let j = 1; j < K - 1; j++) { r[o] = gew.glatt * xhPx / 12 * (parVoll[4 + j - 1] - 2 * parVoll[4 + j] + parVoll[4 + j + 1]); delta[o++] = Infinity; }
    { const al = parVoll[3]; r[o] = gew.alpha * al + 3000 * Math.sign(al) * Math.max(0, Math.abs(al) - 0.1); delta[o++] = Infinity; } // mehr als etwa 6° Verdrehung gibt es nicht
    { const lf = parVoll[4 + K]; r[o] = gew.f * lf + 300 * Math.sign(lf) * Math.max(0, Math.abs(lf) - 0.9); delta[o++] = Infinity; } // Brennweite: lose am Startwert, harte Grenze bei Faktor 2,5
    r[o] = gew.hp * parVoll[5 + K]; delta[o++] = Infinity; r[o] = gew.hp * parVoll[6 + K]; delta[o++] = Infinity; // Hauptpunkt: lose an der Bildmitte
    // 4) Ränder: Zeilenanfänge bzw. -enden einer Gruppe haben dasselbe u
    for (const rd of raender) {
      let s = 0; const us = [], ts = [];
      for (const i of rd.idx) { const q = rd.seite === 'a' ? zeilen[i].anfang : zeilen[i].ende; mod.rueck(q[0], q[1], tmp); us.push(tmp[0]); ts.push(tmp[2]); s += tmp[0]; }
      const um = s / us.length;
      for (let j = 0; j < us.length; j++) { r[o] = gew.rand * (us[j] - um) * f / ts[j]; delta[o++] = 2 * dB; }
    }
    // 5) Zeilenabstand: v der Zeilen eines Blocks liegt auf einer Geraden über der Zeilennummer
    for (const bl of bloecke) {
      const n = bl.idx.length; let sv = 0, sk = 0, skk = 0, skv = 0;
      for (let j = 0; j < n; j++) { const v = vMittel[bl.idx[j]], kk = bl.nr[j]; sv += v; sk += kk; skk += kk * kk; skv += kk * v; }
      const d = (n * skv - sk * sv) / (n * skk - sk * sk), a = (sv - d * sk) / n;
      for (let j = 0; j < n; j++) { r[o] = gew.abstand * (vMittel[bl.idx[j]] - a - d * bl.nr[j]) * f; delta[o++] = dB; }
    }
    return { r, delta, mod, vMittel, eMittel, ee };
  }

  const loeseFrei = (frei, maxIt = 40) => {
    const res = lm((q) => { const voll = Float64Array.from(par); frei.forEach((j, i) => { voll[j] = q[i]; }); return reste(voll); }, frei.map(j => par[j]), { maxIt });
    frei.forEach((j, i) => { par[j] = res.p[i]; });
    return res;
  };
  const alle = () => Array.from({ length: 4 + cfg.K }, (_, i) => i);
  const protokoll = [];

  // Stufe 1: ebene Seite, nur die Lage. Mehrere Startkippungen, die beste gewinnt.
  let best = null;
  for (const rx of [0, 0.45, -0.45]) for (const ry of [0, 0.35, -0.35]) {
    par = new Float64Array(7 + cfg.K); par[0] = rx; par[1] = ry;
    const res = loeseFrei([0, 1, 2], 30);
    if (!best || res.kosten < best.kosten) best = { kosten: res.kosten, par: Float64Array.from(par) };
  }
  par = best.par; protokoll.push(['eben', best.kosten]);

  // Stützstellen über die Breite des Textes legen und Wölbung zulassen, erst grob, dann fein
  const stuetzen = (K) => {
    const alt = baueModell(par, cfg);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < nB; i++) { alt.rueck(bx[i], by[i], tmp); const a = Math.cos(alt.alpha) * tmp[0] - Math.sin(alt.alpha) * tmp[1]; if (a < lo) lo = a; if (a > hi) hi = a; }
    const rand = 0.06 * (hi - lo), a0 = lo - rand, da = (hi - lo + 2 * rand) / (K - 1);
    const neu = new Float64Array(7 + K); neu.set(par.subarray(0, 4));
    for (let j = 0; j < K; j++) neu[4 + j] = alt.theta(a0 + j * da);
    for (let j = 0; j < 3; j++) neu[4 + K + j] = par[4 + cfg.K + j];
    cfg = { ...cfg, a0, da, K }; par = neu;
  };
  for (const K of (opt.stufen || [4, 7, 11])) {
    stuetzen(K);
    const res = loeseFrei(alle(), 40);
    protokoll.push(['K=' + K, res.kosten]);
  }

  // Zeilenlage in Seitenkoordinaten
  const lage = () => {
    const R = reste(par), mod = R.mod;
    return zeilen.map((z, i) => {
      mod.rueck(z.anfang[0], z.anfang[1], tmp); const ua = tmp[0], ta = tmp[2];
      mod.rueck(z.ende[0], z.ende[1], tmp);
      return { i, ua, ue: tmp[0], v: R.vMittel[i], t: 0.5 * (ta + tmp[2]), amRandA: z.anfangAmRand, amRandE: z.endeAmRand };
    });
  };

  if (opt.nurGrund) return { par, cfg, modell: baueModell(par, cfg), zeilen, lage: lage(), raender, bloecke, protokoll, xhPx };

  // Stufe 2: Ränder und Blöcke suchen, damit nachrechnen (zweimal, weil die Suche von der Lösung abhängt)
  for (let runde = 0; runde < 2; runde++) {
    const L = lage(), R = reste(par), xhS = R.eMittel || xhPx / f;
    // Mittellänge je Zeile gegen die Hauptschrift prüfen
    { const se = new Float64Array(zeilen.length), ne = new Float64Array(zeilen.length);
      for (let i = 0; i < nO; i++) { se[oz[i]] += R.ee[i]; ne[oz[i]]++; }
      const je = Array.from(se, (s, i) => (ne[i] >= 3 ? s / ne[i] : NaN)), mitte = median(je.filter(v => v === v));
      xhGruppe = Uint8Array.from(je, v => (v === v && Math.abs(v / mitte - 1) < (runde ? 0.08 : 0.15) ? 1 : 0)); }
    raender = [...sucheRaender(L, 'a', xhS), ...sucheRaender(L, 'e', xhS)];
    bloecke = sucheBloecke(L, xhS);
    const frei = alle();
    if (opt.brennweiteFrei) frei.push(4 + cfg.K);
    if (opt.hauptpunktFrei) frei.push(5 + cfg.K, 6 + cfg.K); // nur für Versuche: laut Messung schadet es (README, Sackgassen)
    const res = loeseFrei(frei, 40);
    protokoll.push(['Ränder ' + raender.map(r => r.seite + r.idx.length).join(',') + ' Blöcke ' + bloecke.map(b => b.idx.length).join(','), res.kosten]);
  }
  // Vergleichswert für verschiedene Kamera-Annahmen: Kosten nur aus Grundlinien und Mittellänge, je Messwert
  const merkR = raender, merkB = bloecke; raender = []; bloecke = [];
  const g = reste(par); let kg = 0;
  for (let i = 0; i < nB + nO; i++) { const a = Math.abs(g.r[i]); kg += a <= dB ? 0.5 * a * a : dB * (a - 0.5 * dB); }
  raender = merkR; bloecke = merkB;
  return { par, cfg, modell: baueModell(par, cfg), zeilen, lage: lage(), raender, bloecke, protokoll, xhPx, xhGruppe, f: cfg.f0 * Math.exp(par[4 + cfg.K]), kosten: protokoll[protokoll.length - 1][1], kostenGrund: kg / (nB + nO) };
}

// Gruppen von Zeilen, deren Anfänge (seite 'a') oder Enden ('e') auf einer fast senkrechten Geraden liegen
function sucheRaender(L, seite, xh) {
  const tol = 0.4 * xh, gruppen = [];
  let rest = L.filter(z => z.ue - z.ua > 6 * xh && !(seite === 'a' ? z.amRandA : z.amRandE));
  const uVon = (z) => (seite === 'a' ? z.ua : z.ue);
  for (let g = 0; g < 6 && rest.length >= 5; g++) {
    let best = [];
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
      const dv = rest[j].v - rest[i].v;
      if (Math.abs(dv) < 5 * xh) continue;
      const kk = (uVon(rest[j]) - uVon(rest[i])) / dv;
      if (Math.abs(kk) > 0.12) continue;
      const drin = rest.filter(z => Math.abs(uVon(z) - uVon(rest[i]) - kk * (z.v - rest[i].v)) < tol);
      if (drin.length > best.length) best = drin;
    }
    if (best.length < 5) break;
    gruppen.push({ seite, idx: best.map(z => z.i) });
    const weg = new Set(best.map(z => z.i));
    rest = rest.filter(z => !weg.has(z.i));
  }
  return gruppen;
}

// Folgen untereinander stehender Zeilen mit gleichem Abstand
function sucheBloecke(L, xh) {
  const nach = new Map();
  for (const z of L) {
    let best = null;
    for (const y of L) {
      const dv = y.v - z.v;
      if (dv < 0.8 * xh || dv > 8 * xh) continue;
      const ueber = Math.min(z.ue, y.ue) - Math.max(z.ua, y.ua);
      if (ueber < 0.5 * Math.min(z.ue - z.ua, y.ue - y.ua)) continue;
      if (!best || dv < best.v - z.v) best = y;
    }
    if (best) nach.set(z.i, best);
  }
  const hatVor = new Set([...nach.values()].map(y => y.i)), benutzt = new Set(), bloecke = [];
  const anf = L.filter(z => !hatVor.has(z.i)).concat(L);
  const vonI = new Map(L.map(z => [z.i, z]));
  for (const start of anf) {
    if (benutzt.has(start.i)) continue;
    const folge = [start];
    for (let c = start; nach.has(c.i) && !benutzt.has(nach.get(c.i).i) && folge.length < 400;) { c = nach.get(c.i); folge.push(c); }
    // in Läufe gleichen Abstands teilen
    let lauf = [folge[0]];
    const fertig = () => { if (lauf.length >= 5) { bloecke.push({ idx: lauf.map(z => z.i), nr: lauf.map((z, j) => j) }); lauf.forEach(z => benutzt.add(z.i)); } };
    for (let j = 1; j < folge.length; j++) {
      const d = folge[j].v - folge[j - 1].v;
      const letzte = []; for (let q = lauf.length - 1; q >= 1 && letzte.length < 3; q--) letzte.push(lauf[q].v - lauf[q - 1].v);
      if (!letzte.length || Math.abs(d / median(letzte) - 1) < 0.07) lauf.push(folge[j]);
      else { fertig(); lauf = [folge[j - 1], folge[j]]; }
    }
    fertig();
  }
  return bloecke;
}
