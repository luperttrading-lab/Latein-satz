// Textzeilen im Foto finden: Tinte vom Papier trennen, Buchstaben zu Zeilen ketten, je Zeile Grundlinie,
// Mittellänge (x-Höhe) und Zeilenenden messen. Alle Ergebnisse in Pixeln des Originalbilds.
import { grau, verkleinere, extrem, strecke, flaechen, median } from './bild.js';

// Papierhelligkeit ohne Schrift: größter Wert der Umgebung, danach kleinster (Schließen), grob gerastert
export function papierGrob(g, w, h, block = 4, radius = 3) {
  const W = Math.ceil(w / block), H = Math.ceil(h / block), grob = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    let m = 0;
    for (let y = Y * block; y < Math.min(h, (Y + 1) * block); y++) for (let x = X * block; x < Math.min(w, (X + 1) * block); x++) if (g[y * w + x] > m) m = g[y * w + x];
    grob[Y * W + X] = m;
  }
  const zu = extrem(extrem(grob, W, H, radius, true), W, H, radius, false);
  return strecke(zu, W, H, w, h);
}

function schwelleOtsu(N, lo, hi) {
  const bins = 128, hist = new Float64Array(bins);
  for (let i = 0; i < N.length; i++) { const b = Math.min(bins - 1, Math.max(0, Math.floor(N[i] / 1.1 * bins))); hist[b]++; }
  let sum = 0, tot = 0; for (let b = 0; b < bins; b++) { sum += b * hist[b]; tot += hist[b]; }
  let wB = 0, sB = 0, best = -1, bb = 0;
  for (let b = 0; b < bins; b++) {
    wB += hist[b]; if (!wB) continue; const wF = tot - wB; if (!wF) break;
    sB += b * hist[b];
    const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; bb = b; }
  }
  return Math.min(hi, Math.max(lo, (bb + 0.5) / bins * 1.1));
}

// Gerade durch Punkte, unempfindlich gegen Ausreißer (Median der Steigungen aller Paare)
function theilSen(xs, ys) {
  const st = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (xs[j] !== xs[i]) st.push((ys[j] - ys[i]) / (xs[j] - xs[i]));
  const m = st.length ? median(st) : 0;
  const b = median(xs.map((x, i) => ys[i] - m * x));
  return [m, b];
}

export function findeZeilen(bild, opt = {}) {
  const g0 = grau(bild);
  const kl = verkleinere(g0, bild.w, bild.h, Math.max(1, Math.max(bild.w, bild.h) / (opt.arbeitskante || 2000)));
  const { g, w, h } = kl, fx = kl.fx || 1, fy = kl.fy || 1;
  const papier = papierGrob(g, w, h);
  const N = new Float32Array(w * h);
  for (let i = 0; i < N.length; i++) N[i] = g[i] / Math.max(8, papier[i]);
  const schwelle = schwelleOtsu(N, 0.55, 0.85);
  const tinte = new Uint8Array(w * h);
  for (let i = 0; i < N.length; i++) tinte[i] = N[i] < schwelle ? 1 : 0;
  const { liste, marke } = flaechen(tinte, w, h);

  const kand = liste.filter(c => { const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1; return ch >= 5 && c.n >= 8 && cw <= 12 * ch && ch <= 10 * cw; });
  if (kand.length < 20) return { zeilen: [], hBuchstabe: 0, arbeit: { w, h, fx, fy, schwelle }, tinte };
  const hMed = median(kand.map(c => c.y1 - c.y0 + 1));
  // Die Schrift ist im Foto nicht überall gleich groß (Kippung, Wölbung): Buchstabenhöhe örtlich schätzen
  const KX = 5, KY = 6, feld = new Float64Array(KX * KY);
  {
    const topf = Array.from({ length: KX * KY }, () => []);
    for (const c of kand) topf[Math.min(KY - 1, Math.floor((c.y0 + c.y1) / 2 / h * KY)) * KX + Math.min(KX - 1, Math.floor(c.cx / w * KX))].push(c.y1 - c.y0 + 1);
    for (let i = 0; i < feld.length; i++) feld[i] = topf[i].length >= 25 ? median(topf[i]) : NaN;
    // Lücken aus den Nachbarn füllen, dann einmal glätten
    for (let runde = 0; runde < KX + KY; runde++) {
      const alt = Float64Array.from(feld);
      for (let y = 0; y < KY; y++) for (let x = 0; x < KX; x++) {
        if (alt[y * KX + x] === alt[y * KX + x]) continue;
        let sum = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < KX && yy < KY && alt[yy * KX + xx] === alt[yy * KX + xx]) { sum += alt[yy * KX + xx]; n++; } }
        if (n) feld[y * KX + x] = sum / n;
      }
    }
    for (let i = 0; i < feld.length; i++) if (feld[i] !== feld[i]) feld[i] = hMed;
  }
  const hBei = (x, y) => {
    const gx = Math.min(KX - 1, Math.max(0, x / w * KX - 0.5)), gy = Math.min(KY - 1, Math.max(0, y / h * KY - 0.5));
    const ix = Math.min(KX - 2, Math.floor(gx)), iy = Math.min(KY - 2, Math.floor(gy)), tx = gx - ix, ty = gy - iy;
    return (feld[iy * KX + ix] * (1 - tx) + feld[iy * KX + ix + 1] * tx) * (1 - ty) + (feld[(iy + 1) * KX + ix] * (1 - tx) + feld[(iy + 1) * KX + ix + 1] * tx) * ty;
  };
  // „Buchstaben“ dürfen auch zusammengelaufene Wörter sein (kleine oder unscharfe Schrift), deshalb breite Flächen zulassen
  const bst = kand.filter(c => { const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1, hl = hBei(c.cx, (c.y0 + c.y1) / 2); c.hl = hl; return ch >= 0.5 * hl && ch <= 2.5 * hl && cw <= 40 * hl; });
  bst.forEach((c, i) => { c.i = i; c.w = c.x1 - c.x0 + 1; c.h = c.y1 - c.y0 + 1; });

  // Nachbarsuche über ein Raster
  const zelle = Math.max(8, Math.round(2 * hMed)), GW = Math.ceil(w / zelle), GH = Math.ceil(h / zelle);
  const raster = Array.from({ length: GW * GH }, () => []);
  for (const c of bst) raster[Math.floor(((c.y0 + c.y1) / 2) / zelle) * GW + Math.floor(c.cx / zelle)].push(c);
  const fLuecke = opt.luecke || 1.3;
  const wertung = (a, b) => { // a links, b rechts
    if (b.cx <= a.cx) return Infinity;
    const luecke = b.x0 - a.x1 - 1;
    if (luecke > fLuecke * a.hl || luecke < -0.6 * Math.min(a.w, b.w)) return Infinity;
    const ueber = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1;
    if (ueber < 0.4 * Math.min(a.h, b.h)) return Infinity;
    return Math.max(0, luecke) + 1.5 * Math.abs(b.y1 - a.y1);
  };
  const rechts = new Int32Array(bst.length).fill(-1), links = new Int32Array(bst.length).fill(-1);
  const rW = new Float64Array(bst.length).fill(Infinity), lW = new Float64Array(bst.length).fill(Infinity);
  for (const a of bst) {
    const gx = Math.floor(a.cx / zelle), gy = Math.floor(((a.y0 + a.y1) / 2) / zelle);
    for (let yy = Math.max(0, gy - 1); yy <= Math.min(GH - 1, gy + 1); yy++) for (let xx = gx; xx <= Math.min(GW - 1, gx + 4); xx++) {
      for (const b of raster[yy * GW + xx]) {
        if (b === a) continue;
        const s = wertung(a, b);
        if (s < rW[a.i]) { rW[a.i] = s; rechts[a.i] = b.i; }
        if (s < lW[b.i]) { lW[b.i] = s; links[b.i] = a.i; }
      }
    }
  }
  // Ketten aus den gegenseitig besten Nachbarn
  let ketten = [];
  for (const start of bst) {
    const vor = links[start.i];
    if (vor >= 0 && rechts[vor] === start.i) continue; // nicht der Anfang einer Kette
    const kette = [start];
    for (let c = start; ;) {
      const n = rechts[c.i];
      if (n < 0 || links[n] !== c.i) break;
      c = bst[n]; kette.push(c);
    }
    ketten.push(kette);
  }
  // Bruchstücke einer Zeile verbinden (Komma, Fußnotenziffer, weite Wortlücke): das Ende der einen Kette muss auf
  // der verlängerten Grundlinie der anderen liegen
  const endGerade = (kette, vorn) => {
    const teil = vorn ? kette.slice(0, 8) : kette.slice(-8);
    if (teil.length < 3) return [null, median(teil.map(c => c.y1 + 0.5))];
    return theilSen(teil.map(c => c.cx), teil.map(c => c.y1 + 0.5));
  };
  const fBruch = opt.bruch || 2.2;
  for (let runde = 0; runde < 4; runde++) {
    const info = ketten.map(k => ({ k, xa: k[0].x0, xe: k[k.length - 1].x1, vorn: endGerade(k, true), hinten: endGerade(k, false) }));
    const bestR = new Int32Array(info.length).fill(-1), bestL = new Int32Array(info.length).fill(-1);
    const wR = new Float64Array(info.length).fill(Infinity), wL = new Float64Array(info.length).fill(Infinity);
    for (let i = 0; i < info.length; i++) for (let j = 0; j < info.length; j++) {
      if (i === j) continue;
      const A = info[i], B = info[j], luecke = B.xa - A.xe;
      const hl = A.k[A.k.length - 1].hl;
      if (luecke > fBruch * hl || luecke < -0.3 * hl) continue;
      const m = A.k.length >= B.k.length ? (A.hinten[0] ?? B.vorn[0] ?? 0) : (B.vorn[0] ?? A.hinten[0] ?? 0);
      const xm = (A.xe + B.xa) / 2;
      const yA = A.hinten[0] === null ? A.hinten[1] + m * (xm - (A.xa + A.xe) / 2) : m * xm + (A.hinten[1] + (A.hinten[0] - m) * A.xe);
      const yB = B.vorn[0] === null ? B.vorn[1] + m * (xm - (B.xa + B.xe) / 2) : m * xm + (B.vorn[1] + (B.vorn[0] - m) * B.xa);
      const dy = Math.abs(yA - yB);
      if (dy > 0.25 * hl) continue;
      const s = Math.max(0, luecke) + 3 * dy;
      if (s < wR[i]) { wR[i] = s; bestR[i] = j; }
      if (s < wL[j]) { wL[j] = s; bestL[j] = i; }
    }
    const neu = [], verbraucht = new Uint8Array(info.length);
    let etwas = false;
    for (let i = 0; i < info.length; i++) {
      if (verbraucht[i]) continue;
      if (bestL[i] >= 0 && bestR[bestL[i]] === i) continue; // wird von links angehängt
      let k = info[i].k.slice(), c = i; verbraucht[i] = 1;
      while (bestR[c] >= 0 && bestL[bestR[c]] === c && !verbraucht[bestR[c]]) { c = bestR[c]; verbraucht[c] = 1; k = k.concat(info[c].k); etwas = true; }
      neu.push(k);
    }
    for (let i = 0; i < info.length; i++) if (!verbraucht[i]) neu.push(info[i].k); // Ringe und Reste
    ketten = neu;
    if (!etwas) break;
  }

  // Jede Fläche in senkrechte Streifen teilen: je Streifen die tiefste und die höchste Tinte. So liefern auch
  // zusammengelaufene Wörter mehrere Messpunkte; Unterlängen und Oberlängen fallen später als Ausreißer heraus.
  const streifen = (c) => {
    const n = Math.max(1, Math.round(c.w / Math.max(3, 0.6 * c.hl))), aus = [];
    for (let k = 0; k < n; k++) {
      const xa = c.x0 + Math.round(k * c.w / n), xe = c.x0 + Math.round((k + 1) * c.w / n) - 1;
      const unten = [], oben = [];
      for (let x = xa; x <= xe; x++) {
        let yu = -1, yo = -1;
        for (let y = c.y1; y >= c.y0; y--) if (marke[y * w + x] === c.nr) { yu = y; break; }
        if (yu < 0) continue;
        for (let y = c.y0; y <= yu; y++) if (marke[y * w + x] === c.nr) { yo = y; break; }
        unten.push(yu); oben.push(yo);
      }
      if (!unten.length) continue;
      unten.sort((p, q) => p - q); oben.sort((p, q) => p - q);
      const yb = unten[Math.min(unten.length - 1, Math.floor(0.9 * unten.length))], yt = oben[Math.floor(0.1 * (oben.length - 1))];
      aus.push({ cx: (xa + xe) / 2, yb: yb + 0.5, yt: yt - 0.5, hl: c.hl });
    }
    return aus;
  };

  const zeilen = [];
  const zuX = (x) => (x + 0.5) * fx - 0.5, zuY = (y) => (y + 0.5) * fy - 0.5;
  for (const kette of ketten) {
    const st = kette.flatMap(streifen);
    if (kette.reduce((s, c) => s + c.w, 0) < (opt.minLaenge || 4) * kette[0].hl || st.length < 5) continue;
    const xs = st.map(c => c.cx), yb = st.map(c => c.yb), yt = st.map(c => c.yt);
    // Grundlinie: örtliche robuste Gerade je Streifen, Unterlängen fallen heraus
    const ref = new Float64Array(st.length), steig = new Float64Array(st.length);
    for (let k = 0; k < st.length; k++) {
      let a = Math.max(0, k - 6), b = Math.min(st.length, k + 7);
      if (b - a < 13) { if (a === 0) b = Math.min(st.length, 13); else a = Math.max(0, st.length - 13); }
      const [m, c0] = theilSen(xs.slice(a, b), yb.slice(a, b));
      ref[k] = m * xs[k] + c0; steig[k] = m;
    }
    const gut = st.map((c, k) => Math.abs(yb[k] - ref[k]) < 0.14 * c.hl);
    const anz = gut.filter(Boolean).length;
    if (anz < 4) continue;
    // Mittellänge: kleinste deutliche Häufung der Höhen (Oberlängen bilden eine zweite, höhere Häufung)
    const hoehen = st.map((c, k) => yb[k] - yt[k]).filter((v, k) => gut[k]).sort((a, b) => a - b);
    const haeuf = [];
    let dichte = 0;
    for (let i = 0; i < hoehen.length; i++) {
      let j = i; while (j < hoehen.length && hoehen[j] <= hoehen[i] * 1.12 + 0.5) j++;
      haeuf.push([j - i, median(hoehen.slice(i, j))]);
      if (j - i > dichte) dichte = j - i;
    }
    const xh = haeuf.find(e => e[0] >= 0.6 * dichte)[1];
    const basis = [], oben = [];
    for (let k = 0; k < st.length; k++) {
      if (!gut[k]) continue;
      basis.push([zuX(xs[k]), zuY(yb[k])]);
      if (Math.abs(yb[k] - yt[k] - xh) < 0.08 * xh + 0.6) oben.push([zuX(xs[k]), zuY(yt[k]), zuY(yb[k])]);
    }
    const xa = kette[0].x0 - 0.5, xe = kette[kette.length - 1].x1 + 0.5, L = st.length - 1;
    // Zeile läuft aus dem Foto: ihr Ende (oder Anfang) ist kein Textrand
    const hl0 = kette[0].hl, hl1 = kette[kette.length - 1].hl;
    // Helligkeit des Untergrunds an der Zeile (für die Frage: steht sie überhaupt auf Papier?)
    const grund = median(st.map((c, k) => papier[Math.max(0, Math.min(h - 1, Math.round(yb[k]))) * w + Math.max(0, Math.min(w - 1, Math.round(xs[k])))]).filter((v, k) => gut[k]));
    zeilen.push({
      basis, oben, xh: xh * fy, n: st.length, grund,
      anfangAmRand: xa < 1.5 * hl0, endeAmRand: xe > w - 1 - 1.5 * hl1,
      anfang: [zuX(xa), zuY(ref[0] + steig[0] * (xa - xs[0]))],
      ende: [zuX(xe), zuY(ref[L] + steig[L] * (xe - xs[L]))],
    });
  }
  // Scheinzeilen im Hintergrund verwerfen: Stoff, Tischmaserung oder Teppich ergeben nach der Normierung kurze
  // „Zeilen“. Ihr Untergrund ist viel dunkler als das Papier, auf dem die Masse des Textes steht (auch im Schatten
  // bleibt Papier über einem Drittel der Helligkeit).
  if (zeilen.length) {
    const alle = []; for (const z of zeilen) for (let k = 0; k < z.basis.length; k++) alle.push(z.grund);
    const papierhell = median(alle);
    for (let i = zeilen.length - 1; i >= 0; i--) if (zeilen[i].grund < 0.35 * papierhell) zeilen.splice(i, 1);
  }
  zeilen.sort((a, b) => a.anfang[1] - b.anfang[1]);
  return { zeilen, hBuchstabe: hMed * fy, arbeit: { w, h, fx, fy, schwelle }, tinte };
}
