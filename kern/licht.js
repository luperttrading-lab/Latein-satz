// Licht angleichen, Farben belassen: Die Papierhelligkeit wird als glattes Feld geschätzt und herausgeteilt.
// Papier- und Druckfarben bleiben, nur der Verlauf durch Lampe, Schatten und Wölbung verschwindet.
// Bilder und farbige Kästen zählen nicht als Papier: Sie sind von scharfen Kanten umschlossen, das Lichtfeld wird
// über sie hinweg aus dem Papier ringsum fortgesetzt.
import { extrem, kasten, strecke, flaechen, quantil } from './bild.js';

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
  const felder = zu.map((z) => {
    const wert = new Float32Array(W * H);
    for (let i = 0; i < wert.length; i++) wert[i] = papier[i] ? Math.log(Math.max(4, z[i])) : 0;
    let erg = new Float32Array(W * H), offen = new Uint8Array(W * H).fill(1), rest = W * H;
    for (let r = R; rest > 0 && r < 4 * Math.max(W, H); r *= 2) {
      // dreimal Kasten ≈ Gauß
      let zs = wert, ns = papier;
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
