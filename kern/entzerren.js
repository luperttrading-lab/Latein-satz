// Der ganze Weg: Foto → Zeilen → Flächenmodell → Feinkorrektur → gerade Seite → Licht angleichen.
// Läuft unverändert im Browser und in Node. Bild = {w, h, data: Uint8ClampedArray RGBA}.
import { findeZeilen } from './zeilen.js';
import { passeAn } from './anpassen.js';
import { feinkorrektur } from './fein.js';
import { gleicheLichtAn } from './licht.js';
import { quantil } from './bild.js';

/**
 * @param bild  Foto
 * @param opt   { brennweite: Pixel (aus den Fotodaten) | undefined, hauptpunkt: [cx,cy] | undefined,
 *                rand: Rand um den Text in Zeilenhöhen (Vorgabe 2.5), maxPixel: Obergrenze der Ausgabe,
 *                licht: true|false, fein: true|false }
 * @returns { bild, karte, diag }   karte: Ausgabepixel → Fotopixel auf einem Raster
 */
export function entzerre(bild, opt = {}) {
  const zeit = { start: Date.now() };
  const fund = findeZeilen(bild, opt.zeilen);
  zeit.zeilen = Date.now();
  const fBekannt = opt.brennweite > 0, kante = Math.max(bild.w, bild.h);
  const kam = { f: fBekannt ? opt.brennweite : 0.74 * kante, cx: opt.hauptpunkt?.[0] ?? (bild.w - 1) / 2, cy: opt.hauptpunkt?.[1] ?? (bild.h - 1) / 2, kante };
  // Die Brennweite lässt sich aus der Seite selbst schätzen, wenn zwei Fluchtrichtungen feststehen: ein senkrechter
  // Textrand und dazu ein zweiter Rand oder ein langer Block gleichen Zeilenabstands. Die Bildmitte lässt sich nicht
  // schätzen (bei flacher Seite grundsätzlich nicht, getestet: der Versuch schadet).
  const legtFest = (k) => {
    const stark = (s) => k.raender.filter(r => r.seite === s).reduce((m, r) => Math.max(m, r.idx.length), 0) >= 8;
    return (stark('a') && stark('e')) || ((stark('a') || stark('e')) && k.bloecke.reduce((m, b) => Math.max(m, b.idx.length), 0) >= 10);
  };
  let fit = passeAn(fund.zeilen, kam, opt.anpassen), geschaetzt = false;
  if (!fBekannt && opt.brennweiteSchaetzen !== false) {
    // unbekannte Kamera: erst mit Handy-Weitwinkel rechnen; legt die Seite die Brennweite fest, mitschätzen.
    // Tut sie es mit diesem Startwert nicht, einmal mit längerer Brennweite versuchen (beschnittenes oder gezoomtes Foto).
    for (const start of [0.74, 1.5]) {
      const k = start === 0.74 ? fit : passeAn(fund.zeilen, { ...kam, f: start * kante }, opt.anpassen);
      if (!legtFest(k)) continue;
      const frei = passeAn(fund.zeilen, { ...kam, f: start * kante }, { ...opt.anpassen, brennweiteFrei: true });
      if (legtFest(frei) && frei.f > 0.4 * kante && frei.f < 2.6 * kante) { fit = frei; geschaetzt = true; }
      break;
    }
  }
  zeit.modell = Date.now();
  const fein = opt.fein === false ? null : feinkorrektur(fit);
  const mod = fit.modell, tmp = [0, 0, 0];
  const xh = fein ? fein.xh : fit.xhPx / mod.f;
  const du = fein ? fein.du : () => 0, dv = fein ? fein.dv : () => 0;

  // Rahmen: Hülle des Textes in korrigierten Koordinaten plus Rand
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const tiefen = [];
  for (const z of fit.zeilen) for (const q of [z.anfang, z.ende, ...z.basis]) {
    mod.rueck(q[0], q[1], tmp); tiefen.push(tmp[2]);
    const u = tmp[0] - du(tmp[0], tmp[1]), v = tmp[1] - dv(tmp[0], tmp[1]);
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  // Zeilenhöhe: gemessener Abstand in den Blöcken, sonst das Dreifache der Mittellänge
  const abst = fit.bloecke.map(b => (fit.lage[b.idx[b.idx.length - 1]].v - fit.lage[b.idx[0]].v) / (b.idx.length - 1));
  const zeilenhoehe = abst.length ? quantil(abst, 0.5) : 3 * xh, rand = (opt.rand ?? 8) * zeilenhoehe;
  const text = { u0, u1, v0: v0 - xh, v1 };
  let rahmen = { u0: u0 - rand, u1: u1 + rand, v0: v0 - xh - rand, v1: v1 + rand };
  // (u',v') → Foto
  const zuFoto = (us, vs, aus) => {
    let u = us, v = vs;
    for (let k = 0; k < 3; k++) { const nu = us + du(u, v), nv = vs + dv(u, v); u = nu; v = nv; }
    return mod.vor(u, v, aus);
  };
  // Rahmen einziehen, wo er aus dem Foto läuft: immer die Seite, die am weitesten draußen liegt
  const drin = (us, vs) => { zuFoto(us, vs, tmp); return tmp[0] >= 0 && tmp[1] >= 0 && tmp[0] <= bild.w - 1 && tmp[1] <= bild.h - 1 && tmp[2] > 0; };
  const draussen = (fn) => { let n = 0; for (let k = 0; k <= 40; k++) if (!fn(k / 40)) n++; return n / 41; };
  for (let runde = 0; runde < 200; runde++) {
    const s = 0.25 * zeilenhoehe, r = rahmen;
    const seiten = [
      ['v0', r.v0 < text.v0 ? draussen(t => drin(r.u0 + t * (r.u1 - r.u0), r.v0)) : 0, () => { r.v0 = Math.min(text.v0, r.v0 + s); }],
      ['v1', r.v1 > text.v1 ? draussen(t => drin(r.u0 + t * (r.u1 - r.u0), r.v1)) : 0, () => { r.v1 = Math.max(text.v1, r.v1 - s); }],
      ['u0', r.u0 < text.u0 ? draussen(t => drin(r.u0, r.v0 + t * (r.v1 - r.v0))) : 0, () => { r.u0 = Math.min(text.u0, r.u0 + s); }],
      ['u1', r.u1 > text.u1 ? draussen(t => drin(r.u1, r.v0 + t * (r.v1 - r.v0))) : 0, () => { r.u1 = Math.max(text.u1, r.u1 - s); }],
    ].sort((p, q) => q[1] - p[1]);
    if (seiten[0][1] <= 0.03) break;
    seiten[0][2]();
  }
  // Maßstab: so fein wie das Foto an der nahen Seite, begrenzt durch maxPixel
  let ppe = mod.f / quantil(tiefen, 0.2);
  const maxPixel = opt.maxPixel || 16e6;
  const flaeche = (rahmen.u1 - rahmen.u0) * (rahmen.v1 - rahmen.v0) * ppe * ppe;
  if (flaeche > maxPixel) ppe *= Math.sqrt(maxPixel / flaeche);
  const W = Math.max(8, Math.round((rahmen.u1 - rahmen.u0) * ppe)), H = Math.max(8, Math.round((rahmen.v1 - rahmen.v0) * ppe));

  // Karte auf grobem Raster, dazwischen linear
  const schritt = 8, gw = Math.ceil((W - 1) / schritt) + 1, gh = Math.ceil((H - 1) / schritt) + 1;
  const sx = new Float32Array(gw * gh), sy = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    zuFoto(rahmen.u0 + i * schritt / ppe, rahmen.v0 + j * schritt / ppe, tmp);
    sx[j * gw + i] = tmp[2] > 0 ? tmp[0] : -1e6; sy[j * gw + i] = tmp[1];
  }
  let karte = { W, H, X0: 0, Y0: 0, schritt, gw, gh, sx, sy, ppe, rahmen };
  zeit.karte = Date.now();
  let roh = taste(bild, karte);
  zeit.abtasten = Date.now();
  // Textpunkte im Ausgabebild (Keime für die Papierfläche)
  const keime = [];
  for (const z of fit.zeilen) for (let k = 0; k < z.basis.length; k += 3) {
    mod.rueck(z.basis[k][0], z.basis[k][1], tmp);
    keime.push([(tmp[0] - du(tmp[0], tmp[1]) - rahmen.u0) * ppe, (tmp[1] - dv(tmp[0], tmp[1]) - rahmen.v0) * ppe - 0.5 * xh * ppe]);
  }
  const licht = gleicheLichtAn(roh, xh * ppe, keime, opt.lichtOpt);
  zeit.licht = Date.now();
  // Zuschnitt auf das Blatt: Tisch und Fotorand abschneiden, aber nie in den Text
  let ergebnis = opt.licht === false ? roh : licht.bild;
  if (opt.zuschnitt !== false) {
    let t = { x0: (text.u0 - rahmen.u0) * ppe, x1: (text.u1 - rahmen.u0) * ppe, y0: (text.v0 - rahmen.v0) * ppe, y1: (text.v1 - rahmen.v0) * ppe };
    // Als Text, der im Bild bleiben muss, zählt nur, was auf dem Papier steht. Scheinzeilen auf Tisch oder Stoff
    // dürfen den Zuschnitt nicht aufhalten.
    {
      const r = licht.raster, aufPapier = keime.filter(q => {
        const X = Math.floor(q[0] / r.D), Y = Math.floor(q[1] / r.D);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = X + dx, yy = Y + dy; if (xx >= 0 && yy >= 0 && xx < r.W && yy < r.H && r.papier[yy * r.W + xx]) return true; }
        return false;
      });
      if (aufPapier.length >= 0.5 * keime.length && aufPapier.length < keime.length) {
        const hx = aufPapier.map(q => q[0]), hy = aufPapier.map(q => q[1]), saum = 1.5 * xh * ppe;
        t = { x0: Math.max(t.x0, Math.min(...hx) - saum), x1: Math.min(t.x1, Math.max(...hx) + saum), y0: Math.max(t.y0, Math.min(...hy) - saum), y1: Math.min(t.y1, Math.max(...hy) + saum) };
      }
    }
    const k = blattKasten(licht.raster, t, zeilenhoehe * ppe);
    if (k.x0 > 0 || k.y0 > 0 || k.x1 < W - 1 || k.y1 < H - 1) {
      ergebnis = schneide(ergebnis, k); roh = schneide(roh, k);
      karte = { ...karte, W: k.x1 - k.x0 + 1, H: k.y1 - k.y0 + 1, X0: k.x0, Y0: k.y0 };
      for (const q of keime) { q[0] -= k.x0; q[1] -= k.y0; }
    }
  }
  return {
    bild: ergebnis, roh, karte, licht, keime,
    diag: {
      zeilen: fit.zeilen.length, raender: fit.raender.map(r => r.seite + r.idx.length), bloecke: fit.bloecke.map(b => b.idx.length),
      brennweite: fit.f, brennweiteGeschaetzt: geschaetzt, hauptpunkt: [fit.modell.cx, fit.modell.cy], kostenGrund: fit.kostenGrund, xhAusgabe: xh * ppe, protokoll: fit.protokoll,
      zeit: { zeilen: zeit.zeilen - zeit.start, modell: zeit.modell - zeit.zeilen, karte: zeit.karte - zeit.modell, abtasten: zeit.abtasten - zeit.karte, licht: zeit.licht - zeit.abtasten },
    },
    fit, fein,
  };
}

// Karte an einer Ausgabestelle auswerten → Fotokoordinate
export function karteBei(karte, X, Y, aus) {
  const { schritt, gw, gh, sx, sy } = karte;
  const gx = (X + (karte.X0 || 0)) / schritt, gy = (Y + (karte.Y0 || 0)) / schritt;
  const ix = Math.min(gw - 2, Math.max(0, Math.floor(gx))), iy = Math.min(gh - 2, Math.max(0, Math.floor(gy))), tx = gx - ix, ty = gy - iy, o = iy * gw + ix;
  aus[0] = (sx[o] * (1 - tx) + sx[o + 1] * tx) * (1 - ty) + (sx[o + gw] * (1 - tx) + sx[o + gw + 1] * tx) * ty;
  aus[1] = (sy[o] * (1 - tx) + sy[o + 1] * tx) * (1 - ty) + (sy[o + gw] * (1 - tx) + sy[o + gw + 1] * tx) * ty;
  return aus;
}

// Foto nach der Karte abtasten (bikubisch nach Catmull-Rom; außerhalb des Fotos Alpha 0)
export function taste(bild, karte) {
  const { W, H } = karte, { w, h, data } = bild, aus = new Uint8ClampedArray(W * H * 4), p = [0, 0];
  const gewichte = (t, g) => { const t2 = t * t, t3 = t2 * t; g[0] = -0.5 * t3 + t2 - 0.5 * t; g[1] = 1.5 * t3 - 2.5 * t2 + 1; g[2] = -1.5 * t3 + 2 * t2 + 0.5 * t; g[3] = 0.5 * t3 - 0.5 * t2; };
  const gx = [0, 0, 0, 0], gy = [0, 0, 0, 0];
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    karteBei(karte, X, Y, p);
    const x = p[0], y = p[1], o = (Y * W + X) * 4;
    if (!(x >= 0 && y >= 0 && x <= w - 1 && y <= h - 1)) continue;
    const ix = Math.floor(x), iy = Math.floor(y);
    gewichte(x - ix, gx); gewichte(y - iy, gy);
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < 4; j++) {
      const yy = Math.min(h - 1, Math.max(0, iy - 1 + j)) * w;
      for (let i = 0; i < 4; i++) {
        const q = (yy + Math.min(w - 1, Math.max(0, ix - 1 + i))) * 4, k = gx[i] * gy[j];
        r += k * data[q]; g += k * data[q + 1]; b += k * data[q + 2];
      }
    }
    aus[o] = r; aus[o + 1] = g; aus[o + 2] = b; aus[o + 3] = 255;
  }
  return { w: W, h: H, data: aus };
}

function schneide(bild, k) {
  const W = k.x1 - k.x0 + 1, H = k.y1 - k.y0 + 1, aus = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) aus.set(bild.data.subarray(((y + k.y0) * bild.w + k.x0) * 4, ((y + k.y0) * bild.w + k.x0 + W) * 4), y * W * 4);
  return { w: W, h: H, data: aus };
}

// Kasten um das Blatt, in zwei Schritten. Der Text bleibt immer drin.
// 1. Fotorand: von jeder Seite Zeilen/Spalten wegnehmen, die über den Rand des Fotos hinausragen.
// 2. Tisch: „draußen“ ist Nicht-Papier, das mit dem Bildrand zusammenhängt. Weggenommen wird nur, was direkt am
//    Rand beginnt und mindestens zwei Zeilenhöhen dick ist – ein Kopfband oder ein Bild, über dem noch Papier
//    liegt, bleibt stehen. Lieber ein Streifen Tisch zu viel als ein Stück Seite zu wenig.
function blattKasten(raster, text, zeilenhoehe) {
  const { W, H, D, papier, gueltig } = raster;
  let x0 = 0, x1 = W - 1, y0 = 0, y1 = H - 1;
  const tx0 = Math.max(0, Math.floor(text.x0 / D)), tx1 = Math.min(W - 1, Math.ceil(text.x1 / D)), ty0 = Math.max(0, Math.floor(text.y0 / D)), ty1 = Math.min(H - 1, Math.ceil(text.y1 / D));
  const zeile = (feld, y) => { let n = 0; for (let x = x0; x <= x1; x++) n += feld[y * W + x]; return n / (x1 - x0 + 1); };
  const spalte = (feld, x) => { let n = 0; for (let y = y0; y <= y1; y++) n += feld[y * W + x]; return n / (y1 - y0 + 1); };
  const ungueltig = Uint8Array.from(gueltig, v => 1 - v);
  for (let runde = 0; runde < W + H; runde++) {
    const s = [[y0 < ty0 ? zeile(ungueltig, y0) : 0, () => y0++], [y1 > ty1 ? zeile(ungueltig, y1) : 0, () => y1--], [x0 < tx0 ? spalte(ungueltig, x0) : 0, () => x0++], [x1 > tx1 ? spalte(ungueltig, x1) : 0, () => x1--]].sort((a, b) => b[0] - a[0]);
    if (s[0][0] <= 0.02) break;
    s[0][1]();
  }
  const aussen = new Uint8Array(W * H), stapel = [];
  const start = (x, y) => { const i = y * W + x; if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && !papier[i] && !aussen[i]) { aussen[i] = 1; stapel.push(i); } };
  for (let x = x0; x <= x1; x++) { start(x, y0); start(x, y1); }
  for (let y = y0; y <= y1; y++) { start(x0, y); start(x1, y); }
  while (stapel.length) {
    const i = stapel.pop(), x = i % W, y = (i - x) / W;
    start(x - 1, y); start(x + 1, y); start(x, y - 1); start(x, y + 1);
  }
  const dick = Math.ceil(2 * zeilenhoehe / D), saum = Math.ceil(1.5 * zeilenhoehe / D);
  for (let runde = 0; runde < 2; runde++) {
    // Lauf vom Rand nach innen, solange überwiegend draußen; nur anwenden, wenn dick genug, dann noch einen Saum
    let n = 0; while (y0 + n < ty0 && zeile(aussen, y0 + n) > 0.5) n++;
    if (n >= dick) { y0 += n; for (let k = 0; k < saum && y0 < ty0 && zeile(aussen, y0) > 0.04; k++) y0++; }
    n = 0; while (y1 - n > ty1 && zeile(aussen, y1 - n) > 0.5) n++;
    if (n >= dick) { y1 -= n; for (let k = 0; k < saum && y1 > ty1 && zeile(aussen, y1) > 0.04; k++) y1--; }
    n = 0; while (x0 + n < tx0 && spalte(aussen, x0 + n) > 0.5) n++;
    if (n >= dick) { x0 += n; for (let k = 0; k < saum && x0 < tx0 && spalte(aussen, x0) > 0.04; k++) x0++; }
    n = 0; while (x1 - n > tx1 && spalte(aussen, x1 - n) > 0.5) n++;
    if (n >= dick) { x1 -= n; for (let k = 0; k < saum && x1 > tx1 && spalte(aussen, x1) > 0.04; k++) x1--; }
  }
  return { x0: x0 * D, y0: y0 * D, x1: Math.min(raster.w - 1, (x1 + 1) * D - 1), y1: Math.min(raster.h - 1, (y1 + 1) * D - 1) };
}
