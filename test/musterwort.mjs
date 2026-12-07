// Unabhängige Probe für echte Fotos ohne Wahrheit: Ein Wortteil, der auf der Seite oft vorkommt, muss im Ergebnis
// überall gleich breit sein. Die Breite geht in die Entzerrung nicht ein.
// Aufruf: node test/musterwort.mjs ergebnis.jpg x0 y0 x1 y1     (Rahmen eines Vorkommens im Ergebnisbild, von Hand)
import { lese } from './bildio.mjs';
import { grau } from '../kern/bild.js';
import { findeZeilen } from '../kern/zeilen.js';

const [, , pfad, ...zahlen] = process.argv;
const [x0, y0, x1, y1] = zahlen.map(Number);
const bild = await lese(pfad), g = grau(bild), W = bild.w, H = bild.h;
const tw = x1 - x0 + 1, th = y1 - y0 + 1;
const muster = (skala, breite) => { // Muster waagerecht um skala gedehnt, linear abgetastet
  const aus = new Float32Array(breite * th);
  for (let y = 0; y < th; y++) for (let x = 0; x < breite; x++) {
    const sx = Math.min(tw - 1.001, Math.max(0, (x + 0.5) / skala - 0.5)), ix = Math.floor(sx), t = sx - ix;
    aus[y * breite + x] = g[(y0 + y) * W + x0 + ix] * (1 - t) + g[(y0 + y) * W + x0 + ix + 1] * t;
  }
  return aus;
};
const ncc = (T, breite, X, Y, schritt = 1) => {
  if (X < 0 || Y < 0 || X + breite > W || Y + th > H) return -1;
  let st = 0, si = 0, stt = 0, sii = 0, sti = 0, n = 0;
  for (let y = 0; y < th; y += schritt) for (let x = 0; x < breite; x += schritt) { const a = T[y * breite + x], b = g[(Y + y) * W + X + x]; st += a; si += b; stt += a * a; sii += b * b; sti += a * b; n++; }
  const va = stt - st * st / n, vb = sii - si * si / n;
  return va > 0 && vb > 0 ? (sti - st * si / n) / Math.sqrt(va * vb) : -1;
};
// Zeilen im Ergebnis, damit nur entlang der Grundlinien gesucht wird
const zeilen = findeZeilen(bild).zeilen.filter(z => z.basis.length >= 10);
const grundY = (z, x) => { let best = z.basis[0]; for (const p of z.basis) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p; return best[1]; };
const eigene = zeilen.reduce((b, z) => (Math.abs(grundY(z, x0) - y1) < Math.abs(grundY(b, x0) - y1) && z.anfang[0] < x0 && z.ende[0] > x1 ? z : b), zeilen[0]);
const versatz = grundY(eigene, (x0 + x1) / 2) - y0; // Grundlinie relativ zur Musteroberkante
const T1 = muster(1, tw), funde = [];
for (const z of zeilen) {
  const treffer = [];
  for (let X = Math.max(0, Math.floor(z.anfang[0]) - 5); X + tw <= Math.min(W, z.ende[0] + 5); X++) {
    const Yb = Math.round(grundY(z, X + tw / 2) - versatz);
    let best = -1; for (let dy = -2; dy <= 2; dy++) best = Math.max(best, ncc(T1, tw, X, Yb + dy, 2));
    treffer.push([best, X, Yb]);
  }
  for (let i = 0; i < treffer.length; i++) {
    const [s, X, Yb] = treffer[i];
    if (s < 0.6) continue;
    let istMax = true; for (let k = Math.max(0, i - (tw >> 1)); k < Math.min(treffer.length, i + (tw >> 1)); k++) if (treffer[k][0] > s) istMax = false;
    if (!istMax) continue;
    // Breite fein bestimmen: Bildausschnitt gedehnt auf das Raster des Musters lesen (stufenlos), Lage mitsuchen,
    // am Ende das Maximum über der Dehnung mit einer Parabel verfeinern
    const guete = (sk, xl, yo) => { // Ausschnitt ab (xl, yo), Breite tw·sk
      let st = 0, si = 0, stt = 0, sii = 0, sti = 0, n = 0;
      for (let y = 0; y < th; y++) {
        const yy = yo + y; if (yy < 0 || yy >= H - 1) return -1;
        const iy = Math.floor(yy), ty = yy - iy;
        for (let x = 0; x < tw; x++) {
          const xx = xl + (x + 0.5) * sk - 0.5; if (xx < 0 || xx >= W - 1) return -1;
          const ix = Math.floor(xx), tx = xx - ix, o = iy * W + ix;
          const bv = (g[o] * (1 - tx) + g[o + 1] * tx) * (1 - ty) + (g[o + W] * (1 - tx) + g[o + W + 1] * tx) * ty, a = T1[y * tw + x];
          st += a; si += bv; stt += a * a; sii += bv * bv; sti += a * bv; n++;
        }
      }
      const va = stt - st * st / n, vb = sii - si * si / n;
      return va > 0 && vb > 0 ? (sti - st * si / n) / Math.sqrt(va * vb) : -1;
    };
    let b = [-1, 1, X, Yb];
    for (let sk = 0.9; sk <= 1.1001; sk += 0.005) for (let dx = -5; dx <= 5; dx += 0.5) for (let dy = -2; dy <= 2; dy++) { const v = guete(sk, X + dx, Yb + dy); if (v > b[0]) b = [v, sk, X + dx, Yb + dy]; }
    // feiner um das Maximum: Lage in Zehntelpixeln, Dehnung per Parabel
    const beste = (sk) => { let m = -1; for (let dx = -0.6; dx <= 0.6; dx += 0.1) for (let dy = -0.6; dy <= 0.6; dy += 0.2) m = Math.max(m, guete(sk, b[2] + dx, b[3] + dy)); return m; };
    const h = 0.005, v0 = beste(b[1] - h), v1 = beste(b[1]), v2 = beste(b[1] + h), nenner = v0 - 2 * v1 + v2;
    if (nenner < 0) b[1] += 0.5 * h * (v0 - v2) / nenner;
    b[0] = Math.max(b[0], v1);
    if (b[0] > 0.75) funde.push({ x: b[2], y: b[3], breite: b[1], guete: b[0] });
  }
}
funde.sort((a, b) => a.y - b.y || a.x - b.x);
for (const f of funde) console.log(`x ${f.x.toFixed(0).padStart(5)} y ${f.y.toFixed(0).padStart(5)}  Breite ${(100 * f.breite).toFixed(2)} %  Güte ${f.guete.toFixed(2)}`);
const br = funde.map(f => f.breite), n = br.length, m = br.reduce((a, b) => a + b, 0) / n;
const streu = Math.sqrt(br.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1));
const trend = (wert) => { const xs = funde.map(wert), mx = xs.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (br[i] - m); sxx += (x - mx) ** 2; }); return sxx ? sxy / sxx : 0; };
console.log(`${n} Vorkommen, Breite im Mittel ${(100 * m).toFixed(1)} %, Streuung ${(100 * streu).toFixed(2)} %, Trend quer ${(100 * trend(f => f.x) * W).toFixed(2)} % über die Bildbreite, Trend längs ${(100 * trend(f => f.y) * H).toFixed(2)} % über die Bildhöhe`);
