// Licht angleichen, Farben belassen: Die Papierhelligkeit wird als glattes Feld geschätzt und herausgeteilt.
// Papier- und Druckfarben bleiben, nur der Verlauf durch Lampe, Schatten und Wölbung verschwindet.
// Bilder und farbige Kästen zählen nicht als Papier: Sie sind von scharfen Kanten umschlossen, das Lichtfeld wird
// über sie hinweg aus dem Papier ringsum fortgesetzt.
import { extrem, kasten, strecke, flaechen, quantil } from './bild.js';

// dichteste Häufung: Mittel der kürzesten Bereiche, die 40 % der Werte fassen (bei Gleichstand über alle gemittelt)
function haeufung(werte) {
  const v = Float32Array.from(werte).sort(), n = v.length, k = Math.max(3, Math.ceil(0.4 * n));
  if (n <= k) { let s = 0; for (const x of v) s += x; return s / n; }
  let best = Infinity, summe = 0, zahl = 0, lauf = 0;
  for (let i = 0; i < k; i++) lauf += v[i];
  for (let i = 0; ; i++) {
    const breite = v[i + k - 1] - v[i];
    if (breite < best) { best = breite; summe = lauf / k; zahl = 1; } else if (breite === best) { summe += lauf / k; zahl++; }
    if (i + k >= n) break;
    lauf += v[i + k] - v[i];
  }
  return summe / zahl;
}

/**
 * @param bild   entzerrtes Bild {w,h,data}; Alpha 0 = außerhalb des Fotos
 * @param xhPx   Mittellänge der Schrift im Bild (Pixel)
 * @param tinte  wahlweise Punkte [[x,y],…], an denen sicher Text steht (Keime für „hier ist Papier“)
 */
export function gleicheLichtAn(bild, xhPx, tinte = [], opt = {}) {
  const { w, h, data } = bild;
  const D = Math.max(2, Math.round(xhPx / 3)), W = Math.ceil(w / D), H = Math.ceil(h / D);
  // 1) je Farbkanal das Papier ohne Schrift: Blockmaximum, dann Schließen über etwa eine Zeilenhöhe
  const zu = [], gueltig = new Uint8Array(W * H);
  for (let c = 0; c < 3; c++) {
    const g = new Float32Array(W * H);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      let m = 0, n = 0;
      for (let y = Y * D; y < Math.min(h, (Y + 1) * D); y++) for (let x = X * D; x < Math.min(w, (X + 1) * D); x++) { const o = (y * w + x) * 4; if (data[o + 3]) { n++; if (data[o + c] > m) m = data[o + c]; } }
      g[Y * W + X] = m; if (c === 0) gueltig[Y * W + X] = n >= 0.75 * D * D ? 1 : 0;
    }
    zu.push(extrem(extrem(g, W, H, 4, true), W, H, 4, false));
  }
  // 1b) Das Maximum liegt zu hoch, wo Schrift steht: Kameras schärfen nach und hellen das Papier direkt neben den
  //     Buchstaben auf. Der Median der schriftfreien Pixel liegt umgekehrt zu tief (unscharfe Buchstabenränder).
  //     Als Papierwert zählt deshalb die dichteste Häufung der Pixel, die keine Schrift sind (heller als 88 %
  //     der Hülle): Mittel des kürzesten Bereichs, der 40 % der Werte fasst. Felder fast ohne Papier bekommen
  //     kein Gewicht.
  const mitte = [0, 1, 2].map(() => new Float32Array(W * H)), gewicht = new Float32Array(W * H), sammel = [[], [], []];
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const i = Y * W + X, hl = 0.88 * (0.299 * zu[0][i] + 0.587 * zu[1][i] + 0.114 * zu[2][i]);
    let n = 0; sammel[0].length = sammel[1].length = sammel[2].length = 0;
    for (let y = Y * D; y < Math.min(h, (Y + 1) * D); y++) for (let x = X * D; x < Math.min(w, (X + 1) * D); x++) {
      const o = (y * w + x) * 4; if (!data[o + 3]) continue;
      n++;
      if (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2] >= hl) { sammel[0].push(data[o]); sammel[1].push(data[o + 1]); sammel[2].push(data[o + 2]); }
    }
    if (n && sammel[0].length >= 0.4 * n) { gewicht[i] = sammel[0].length >= 0.97 * n ? 1 : 0.5; for (let c = 0; c < 3; c++) mitte[c][i] = haeufung(sammel[c]); }
    else for (let c = 0; c < 3; c++) mitte[c][i] = zu[c][i];
  }
  // Felder mit Schrift und ihre direkten Nachbarn liegen im aufgehellten Saum und zählen deshalb weniger als
  // das Papier zwischen den Zeilen und am Rand. Das Gewicht 0,15 ist ein Mittelweg aus zwei Messungen:
  // 0,03 trifft die künstlich nachgeschärfte Seite genau, macht am echten Foto den Textblock aber 1,5 % zu hell;
  // 0,4 trifft das echte Foto, lässt am künstlichen Fall aber 1,6 % Hof.
  {
    const schrift = new Float32Array(W * H);
    for (let i = 0; i < schrift.length; i++) schrift[i] = gueltig[i] && gewicht[i] < 1 ? 1 : 0;
    const nah = extrem(schrift, W, H, 1, true);
    for (let i = 0; i < gewicht.length; i++) if (gewicht[i] > 0 && nah[i]) gewicht[i] = opt.schrift ?? 0.15;
  }
  const lum = new Float32Array(W * H);
  for (let i = 0; i < lum.length; i++) lum[i] = Math.log(Math.max(4, 0.299 * zu[0][i] + 0.587 * zu[1][i] + 0.114 * zu[2][i]));
  // 2) scharfe Kanten = Grenzen von Bildern, Kästen, Gegenständen (Licht ändert sich nie so schnell)
  const kante = new Uint8Array(W * H), schwelleK = opt.kante || 0.07;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!gueltig[i]) { kante[i] = 1; continue; }
    const gx = x + 1 < W ? Math.abs(lum[i + 1] - lum[i]) : 0, gy = y + 1 < H ? Math.abs(lum[i + W] - lum[i]) : 0;
    // auch Farbkanten zählen (ein heller farbiger Kasten ist kaum dunkler als Papier)
    let gf = 0;
    if (x + 1 < W) for (let c = 0; c < 3; c++) gf = Math.max(gf, Math.abs(Math.log((zu[c][i + 1] + 4) / (zu[c][i] + 4))));
    if (y + 1 < H) for (let c = 0; c < 3; c++) gf = Math.max(gf, Math.abs(Math.log((zu[c][i + W] + 4) / (zu[c][i] + 4))));
    if (Math.max(gx, gy, gf) > schwelleK) kante[i] = 1;
  }
  const kanteBreit = extrem(Float32Array.from(kante), W, H, 1, true);
  // 3) Papier = die zusammenhängende kantenfreie Fläche, in der der meiste Text steht
  const frei = new Uint8Array(W * H);
  for (let i = 0; i < frei.length; i++) frei[i] = kanteBreit[i] ? 0 : 1;
  const { liste, marke } = flaechen(frei, W, H);
  const stimmen = new Float64Array(liste.length + 1);
  for (const [x, y] of tinte) { const X = Math.floor(x / D), Y = Math.floor(y / D); if (X >= 0 && Y >= 0 && X < W && Y < H) stimmen[marke[Y * W + X]]++; }
  let haupt = 0, best = -1;
  for (const fl of liste) { const s = tinte.length ? stimmen[fl.nr] * 1e6 + fl.n : fl.n; if (s > best) { best = s; haupt = fl.nr; } }
  const papier = new Float32Array(W * H);
  for (let i = 0; i < papier.length; i++) papier[i] = marke[i] === haupt ? 1 : 0;
  // 4) Lichtfeld: Mittel über das Papier, Löcher (Bilder) aus immer weiteren Umgebungen füllen
  const R = Math.max(2, Math.round((opt.glatt || 2) * xhPx / D));
  const stuetze = new Float32Array(W * H);
  for (let i = 0; i < stuetze.length; i++) stuetze[i] = papier[i] * gewicht[i];
  const felder = mitte.map((z) => {
    const wert = new Float32Array(W * H);
    for (let i = 0; i < wert.length; i++) wert[i] = stuetze[i] ? stuetze[i] * Math.log(Math.max(4, z[i])) : 0;
    let erg = new Float32Array(W * H), offen = new Uint8Array(W * H).fill(1), rest = W * H;
    for (let r = R; rest > 0 && r < 4 * Math.max(W, H); r *= 2) {
      // dreimal Kasten ≈ Gauß
      let zs = wert, ns = stuetze;
      for (let k = 0; k < 3; k++) { zs = kasten(zs, W, H, Math.max(1, Math.round(r / 2))); ns = kasten(ns, W, H, Math.max(1, Math.round(r / 2))); }
      for (let i = 0; i < erg.length; i++) if (offen[i] && ns[i] > 0.08) { erg[i] = zs[i] / ns[i]; offen[i] = 0; rest--; }
    }
    return erg;
  });
  // 5) Bezug: das Papier dort, wo es gut beleuchtet ist (oberes Viertel der Helligkeit)
  const hell = [];
  for (let i = 0; i < papier.length; i++) if (papier[i]) hell.push(0.299 * Math.exp(felder[0][i]) + 0.587 * Math.exp(felder[1][i]) + 0.114 * Math.exp(felder[2][i]));
  const grenze = quantil(hell, 0.75);
  const bezug = [0, 1, 2].map((c) => {
    const werte = [];
    for (let i = 0, k = 0; i < papier.length; i++) if (papier[i]) { if (hell[k++] >= grenze) werte.push(felder[c][i]); }
    return quantil(werte, 0.5);
  });
  // 6) anwenden
  const aus = new Uint8ClampedArray(data.length);
  for (let c = 0; c < 3; c++) {
    const gewinn = new Float32Array(W * H);
    for (let i = 0; i < gewinn.length; i++) gewinn[i] = Math.exp(bezug[c] - felder[c][i]);
    const voll = strecke(gewinn, W, H, w, h);
    for (let i = 0, o = c; i < w * h; i++, o += 4) aus[o] = data[o] * voll[i];
  }
  const papierfarbe = bezug.map(b => Math.exp(b));
  for (let o = 0; o < data.length; o += 4) {
    if (data[o + 3]) aus[o + 3] = 255;
    else { aus[o] = papierfarbe[0]; aus[o + 1] = papierfarbe[1]; aus[o + 2] = papierfarbe[2]; aus[o + 3] = 255; }
  }
  return { bild: { w, h, data: aus }, papierfarbe, raster: { W, H, D, w, h, papier, gueltig, kante: kanteBreit } };
}
