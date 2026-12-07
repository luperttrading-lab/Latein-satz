// Verbieger für die Tests: fotografiert eine flache Seite als gewölbtes Blatt und liefert die Wahrheit mit.
//
// Absichtlich ein ANDERES Modell als der Löser in kern/: Der Löser beschreibt die Seite als Zylinder über den
// Neigungswinkel θ(Bogenlänge). Hier entsteht die Fläche als Höhenprofil z(x) (Buchfalz mit e-Funktion, Welle),
// als Kegel über eine Kurve auf der Einheitskugel, schräg zur Seite gelegt und wahlweise leicht verbeult – und sie
// wird vorwärts gerechnet (Gitter → Kamera → Dreiecke füllen), nicht über Sehstrahl-Schnitte wie im Löser.
//
// Einheiten: Seitenbreite = 1. Seitenpunkt (p, q): p nach rechts 0..1, q nach unten 0..hoehe.

function profilTabelle(zVonX, xMax, n = 4000) {
  // Bogenlänge s(x) für das Höhenprofil, damit das Papier nicht gedehnt wird
  const xs = new Float64Array(n + 1), ss = new Float64Array(n + 1), zs = new Float64Array(n + 1);
  const dx = xMax / n;
  let s = 0, zAlt = zVonX(0);
  zs[0] = zAlt;
  for (let i = 1; i <= n; i++) {
    const x = i * dx, z = zVonX(x);
    s += Math.hypot(dx, z - zAlt);
    xs[i] = x; ss[i] = s; zs[i] = z; zAlt = z;
  }
  return (sGes) => {
    // x und z zur Bogenlänge sGes (außerhalb linear fortgesetzt)
    if (sGes <= 0) return [sGes, zs[0]];
    if (sGes >= ss[n]) return [xs[n] + (sGes - ss[n]), zs[n]];
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ss[m] <= sGes) lo = m; else hi = m; }
    const t = (sGes - ss[lo]) / (ss[hi] - ss[lo]);
    return [xs[lo] + t * (xs[hi] - xs[lo]), zs[lo] + t * (zs[hi] - zs[lo])];
  };
}

function kegelTabelle(kappa, phiA, phiB, n = 3000) {
  // Kurve d(φ) auf der Einheitskugel mit Bogenlänge φ und geodätischer Krümmung kappa(φ): Kegel = Spitze + r·d(φ)
  const phi0 = (phiA + phiB) / 2;
  const tab = new Array(n + 1);
  const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const f = (ph, d, T) => { const N = kreuz(d, T), k = kappa(ph); return [T, [-d[0] + k * N[0], -d[1] + k * N[1], -d[2] + k * N[2]]]; };
  const lauf = (richtung) => {
    let d = [Math.sin(phi0), -Math.cos(phi0), 0], T = [Math.cos(phi0), Math.sin(phi0), 0], ph = phi0;
    const m = n / 2, h = richtung * (phiB - phiA) / n;
    tab[m] = d.slice();
    for (let i = 1; i <= m; i++) {
      const add = (v, w, c) => [v[0] + c * w[0], v[1] + c * w[1], v[2] + c * w[2]];
      const [a1, b1] = f(ph, d, T);
      const [a2, b2] = f(ph + h / 2, add(d, a1, h / 2), add(T, b1, h / 2));
      const [a3, b3] = f(ph + h / 2, add(d, a2, h / 2), add(T, b2, h / 2));
      const [a4, b4] = f(ph + h, add(d, a3, h), add(T, b3, h));
      d = d.map((v, k) => v + h / 6 * (a1[k] + 2 * a2[k] + 2 * a3[k] + a4[k]));
      T = T.map((v, k) => v + h / 6 * (b1[k] + 2 * b2[k] + 2 * b3[k] + b4[k]));
      const ld = Math.hypot(...d); d = d.map(v => v / ld);
      const dt = d[0] * T[0] + d[1] * T[1] + d[2] * T[2]; T = T.map((v, k) => v - dt * d[k]);
      const lt = Math.hypot(...T); T = T.map(v => v / lt);
      ph += h;
      tab[m + richtung * i] = d.slice();
    }
  };
  lauf(1); lauf(-1);
  return (ph) => {
    const t = Math.min(n - 1e-9, Math.max(0, (ph - phiA) / (phiB - phiA) * n));
    const i = Math.floor(t), g = t - i, a = tab[i], b = tab[i + 1];
    return [a[0] + g * (b[0] - a[0]), a[1] + g * (b[1] - a[1]), a[2] + g * (b[2] - a[2])];
  };
}

// Fläche: (p,q) → Raumpunkt [x, y, z]; z zeigt zur Kamera, y nach unten.
function baueFlaeche(fl, hoehe) {
  const mitte = [0.5, hoehe / 2];
  const cs = Math.cos(fl.schief || 0), sn = Math.sin(fl.schief || 0);
  const drehe = (p, q) => { const a = p - mitte[0], b = q - mitte[1]; return [mitte[0] + cs * a - sn * b, mitte[1] + sn * a + cs * b]; };
  const beule = (p, q) => (fl.beulen || 0) * Math.sin(2 * Math.PI * (2.3 * p + 0.2)) * Math.sin(2 * Math.PI * (1.7 * q / hoehe + 0.6));
  let kern;
  if (fl.art === 'flach') {
    kern = (a, b) => [a, b, 0];
  } else if (fl.art === 'buch') {
    // Falz bei a = falz (links: -Überstand, rechts: 1+Überstand); Seite taucht zum Falz hin ab
    const { tiefe = 0.1, laenge = 0.15, durchhang = 0.02, falz = 'links', ueberstand = 0.05 } = fl;
    const z = (x) => tiefe * (1 - Math.exp(-x / laenge)) - durchhang * x * x;
    const tab = profilTabelle(z, 1.6);
    kern = (a, b) => {
      const s = falz === 'links' ? a + ueberstand : 1 + ueberstand - a;
      const [x, zz] = tab(s);
      return [falz === 'links' ? x - ueberstand : 1 + ueberstand - x, b, zz];
    };
  } else if (fl.art === 'welle') {
    const { hub = 0.04, wellen = 1.2, phase = 0.5 } = fl;
    const z = (x) => hub * Math.sin(2 * Math.PI * (wellen * x / 1.6 + phase)) + (fl.bogen || 0) * (x - 0.8) * (x - 0.8);
    const tab = profilTabelle(z, 1.6);
    kern = (a, b) => { const [x, zz] = tab(a + 0.3); return [x - 0.3, b, zz]; };
  } else if (fl.art === 'kegel') {
    // Spitze weit unter (oder über) der Seite; Krümmung fällt mit dem Winkelabstand vom Falz
    const { spitze = [-0.05, 5], staerke = 9, breite = 0.05 } = fl;
    const winkel = (a, b) => Math.atan2(a - spitze[0], -(b - spitze[1]) * Math.sign(spitze[1]));
    const phiG = winkel(-0.1, hoehe / 2);
    const kap = (ph) => -staerke * Math.exp(-Math.max(0, ph - phiG) / breite) + (fl.gegen || 0);
    const d = kegelTabelle(kap, phiG - 0.3, phiG + 0.9);
    const vz = Math.sign(spitze[1]);
    kern = (a, b) => {
      const r = Math.hypot(a - spitze[0], b - spitze[1]);
      const dd = d(winkel(a, b));
      return [spitze[0] + r * dd[0], spitze[1] + vz * r * dd[1], r * dd[2]];
    };
  } else throw new Error('unbekannte Fläche ' + fl.art);
  return (p, q) => { const [a, b] = drehe(p, q); const P = kern(a, b); P[2] += beule(p, q); return P; };
}

function zufall(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/**
 * @param seite  {w,h,data} flache Seite (RGBA, 8 Bit)
 * @param fall   Beschreibung des Fotos, siehe test/faelle.mjs
 * @returns {bild:{w,h,data}, wahr:{w,h,p,q}}  p,q = Seitenpunkt in Seitenpixeln je Kamerapixel (NaN = kein Papier)
 */
export function verbiege(seite, fall) {
  const W = fall.breite, H = fall.hoehe, SS = 2;
  const hoehe = seite.h / seite.w;
  const fl = baueFlaeche(fall.flaeche, hoehe);
  const f = fall.f;
  const cx = (W - 1) / 2 + (fall.hauptpunkt?.[0] || 0), cy = (H - 1) / 2 + (fall.hauptpunkt?.[1] || 0);

  // Kamera: schaut auf blick (Seitenpunkt), aus Richtung (nick, gier) gegen die Flächennormale, Abstand in Seitenbreiten
  const { nick = 0, gier = 0, roll = 0, abstand = 1.5, blick = [0.5, hoehe / 2] } = fall.kamera;
  const ziel = fl(blick[0], blick[1]);
  const richt = [Math.sin(gier) * Math.cos(nick), Math.sin(nick), Math.cos(gier) * Math.cos(nick)]; // vom Ziel zur Kamera
  const C = [ziel[0] + abstand * richt[0], ziel[1] + abstand * richt[1], ziel[2] + abstand * richt[2]];
  const zc = richt.map(v => -v); // Blickrichtung
  const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return a.map(v => v / l); };
  // Achsen (x rechts, y unten, z zur Kamera) bilden ein Linkssystem, deshalb die Reihenfolge der Kreuzprodukte
  let xc = norm(kreuz(zc, [0, 1, 0])); // Bild-x
  let yc = kreuz(xc, zc);              // Bild-y (nach unten)
  const cr = Math.cos(roll), sr = Math.sin(roll);
  [xc, yc] = [xc.map((v, i) => cr * v + sr * yc[i]), yc.map((v, i) => -sr * xc[i] + cr * v)];
  const proj = (P) => {
    const d = [P[0] - C[0], P[1] - C[1], P[2] - C[2]];
    const X = d[0] * xc[0] + d[1] * xc[1] + d[2] * xc[2], Y = d[0] * yc[0] + d[1] * yc[1] + d[2] * yc[2], Z = d[0] * zc[0] + d[1] * zc[1] + d[2] * zc[2];
    return [cx + f * X / Z, cy + f * Y / Z, Z];
  };

  // Licht
  const L = fall.licht || {};
  const lr = norm(L.richtung || [0.2, -0.3, 1]);
  const amb = L.umgebung ?? 0.35, farbe = L.farbe || [1, 0.97, 0.9], schattenfarbe = L.schattenfarbe || [0.92, 0.96, 1.05];
  const rz = zufall(fall.saat || 1);

  // Gitter
  const NX = 260, NY = Math.round(260 * hoehe);
  const gx = new Float64Array((NX + 1) * (NY + 1)), gy = new Float64Array(gx.length), gz = new Float64Array(gx.length), gl = new Float64Array(gx.length);
  const e = 1e-3;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const p = i / NX, q = j / NY * hoehe, k = j * (NX + 1) + i;
    const P = fl(p, q), pr = proj(P);
    gx[k] = pr[0]; gy[k] = pr[1]; gz[k] = pr[2];
    const Pp = fl(p + e, q), Pq = fl(p, q + e);
    let n = norm(kreuz([Pp[0] - P[0], Pp[1] - P[1], Pp[2] - P[2]], [Pq[0] - P[0], Pq[1] - P[1], Pq[2] - P[2]]));
    if (n[2] < 0) n = n.map(v => -v);
    let hell = amb + (1 - amb) * Math.max(0, n[0] * lr[0] + n[1] * lr[1] + n[2] * lr[2]) / lr[2];
    if (L.abfall) { const dp = p - L.abfall.mitte[0], dq = q / hoehe - L.abfall.mitte[1]; hell *= 1 - L.abfall.staerke * (dp * dp + dq * dq); }
    gl[k] = hell;
  }
  const schatten = (p, q) => {
    // weicher Schlagschatten (Hand, Handy): Ellipse mit breitem Halbschatten
    if (!L.schatten) return 0;
    let s = 0;
    for (const sc of L.schatten) {
      const dp = (p - sc.mitte[0]) / sc.radius[0], dq = (q / hoehe - sc.mitte[1]) / sc.radius[1];
      const r = Math.sqrt(dp * dp + dq * dq);
      const t = Math.min(1, Math.max(0, (1 + sc.weich - r) / (2 * sc.weich)));
      s = Math.max(s, sc.staerke * t * t * (3 - 2 * t));
    }
    return s;
  };

  // Dreiecke füllen (überabgetastet), Tiefenpuffer
  const w2 = W * SS, h2 = H * SS;
  const bp = new Float32Array(w2 * h2).fill(NaN), bq = new Float32Array(w2 * h2), bl = new Float32Array(w2 * h2), bz = new Float32Array(w2 * h2).fill(Infinity);
  const dreieck = (k0, k1, k2, p0, q0, p1, q1, p2, q2) => {
    const x0 = (gx[k0] + 0.5) * SS - 0.5, y0 = (gy[k0] + 0.5) * SS - 0.5, x1 = (gx[k1] + 0.5) * SS - 0.5, y1 = (gy[k1] + 0.5) * SS - 0.5, x2 = (gx[k2] + 0.5) * SS - 0.5, y2 = (gy[k2] + 0.5) * SS - 0.5;
    const fläche = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(fläche) < 1e-12) return;
    const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), xb = Math.min(w2 - 1, Math.floor(Math.max(x0, x1, x2)));
    const ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), yb = Math.min(h2 - 1, Math.floor(Math.max(y0, y1, y2)));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / fläche;
      const w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / fläche;
      const w2_ = 1 - w0 - w1;
      if (w0 < -1e-9 || w1 < -1e-9 || w2_ < -1e-9) continue;
      const z = w0 * gz[k0] + w1 * gz[k1] + w2_ * gz[k2], o = y * w2 + x;
      if (z >= bz[o]) continue;
      bz[o] = z; bp[o] = w0 * p0 + w1 * p1 + w2_ * p2; bq[o] = w0 * q0 + w1 * q1 + w2_ * q2;
      bl[o] = w0 * gl[k0] + w1 * gl[k1] + w2_ * gl[k2];
    }
  };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const k00 = j * (NX + 1) + i, k10 = k00 + 1, k01 = k00 + NX + 1, k11 = k01 + 1;
    const p0 = i / NX, p1 = (i + 1) / NX, q0 = j / NY * hoehe, q1 = (j + 1) / NY * hoehe;
    dreieck(k00, k10, k11, p0, q0, p1, q0, p1, q1);
    dreieck(k00, k11, k01, p0, q0, p1, q1, p0, q1);
  }

  // Farbe holen, beleuchten, herunterrechnen
  const aus = new Uint8ClampedArray(W * H * 4), wp = new Float32Array(W * H).fill(NaN), wq = new Float32Array(W * H).fill(NaN);
  const sd = seite.data, sw = seite.w, sh = seite.h;
  const tisch = fall.tisch || [96, 78, 62];
  // gewebter Stoff: Reihen kurzer heller Striche mit Lücken; nach der Helligkeitsnormierung sieht das wie Schrift aus
  const stoff = (x, y) => {
    const reihe = Math.floor(y / 15), xv = x + (reihe % 2) * 7, feld = Math.floor(xv / 13);
    const zufall = Math.abs(Math.sin(feld * 12.9898 + reihe * 78.233) * 43758.5453) % 1;
    const hell = (y % 15) < 8 && (xv % 13) < 9 && zufall > 0.3;
    return hell ? 1.9 + 0.5 * zufall : 0.75;
  };
  const rauschen = fall.rauschen ?? 2;
  const acc = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, sp = 0, sq = 0, n = 0;
    for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) {
      const o = (y * SS + v) * w2 + x * SS + u, p = bp[o];
      if (p !== p) { const t = fall.tischMuster ? stoff(x, y) : 1 + 0.05 * Math.sin(x * 0.011 + y * 0.004); r += tisch[0] * t; g += tisch[1] * t; b += tisch[2] * t; continue; }
      const q = bq[o];
      const fx = Math.min(sw - 1.001, Math.max(0, p * sw - 0.5)), fy = Math.min(sh - 1.001, Math.max(0, q * sw - 0.5));
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, a = (iy * sw + ix) * 4;
      const s = schatten(p, q), l = bl[o] * (1 - s);
      for (let c = 0; c < 3; c++) {
        const val = (sd[a + c] * (1 - tx) + sd[a + 4 + c] * tx) * (1 - ty) + (sd[a + sw * 4 + c] * (1 - tx) + sd[a + sw * 4 + 4 + c] * tx) * ty;
        // sRGB grob linear rechnen, damit Schatten wie Licht wirkt und nicht wie Farbe
        const lin = Math.pow(val / 255, 2.2) * l * (farbe[c] * (1 - s) + schattenfarbe[c] * s);
        if (c === 0) r += 255 * Math.pow(Math.min(1, lin), 1 / 2.2); else if (c === 1) g += 255 * Math.pow(Math.min(1, lin), 1 / 2.2); else b += 255 * Math.pow(Math.min(1, lin), 1 / 2.2);
      }
      sp += p; sq += q; n++;
    }
    const o = y * W + x, m = SS * SS;
    acc[o * 3] = r / m; acc[o * 3 + 1] = g / m; acc[o * 3 + 2] = b / m;
    if (n === m) { wp[o] = sp / m * sw - 0.5; wq[o] = sq / m * sw - 0.5; }
  }
  // Unschärfe (Kasten zweimal ≈ Gauß) und Rauschen
  const sig = fall.unschaerfe ?? 0.6;
  if (sig > 0) {
    const rad = Math.max(1, Math.round(sig * 1.2)), tmp = new Float32Array(acc.length);
    for (let durch = 0; durch < 2; durch++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
        let s = 0, n = 0;
        for (let d = -rad; d <= rad; d++) { const xx = x + d; if (xx >= 0 && xx < W) { const wgt = d === 0 ? 1 : sig / rad * 0.5; s += wgt * acc[(y * W + xx) * 3 + c]; n += wgt; } }
        tmp[(y * W + x) * 3 + c] = s / n;
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
        let s = 0, n = 0;
        for (let d = -rad; d <= rad; d++) { const yy = y + d; if (yy >= 0 && yy < H) { const wgt = d === 0 ? 1 : sig / rad * 0.5; s += wgt * tmp[(yy * W + x) * 3 + c]; n += wgt; } }
        acc[(y * W + x) * 3 + c] = s / n;
      }
    }
  }
  // Nachschärfen wie in der Handykamera (unscharfe Maske): hellt das Papier direkt neben den Buchstaben auf
  if (fall.schaerfen) {
    const { staerke, radius } = fall.schaerfen, rad = Math.max(1, Math.round(radius));
    let weich = Float32Array.from(acc), tmp = new Float32Array(acc.length);
    for (let durch = 0; durch < 2; durch++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
        let s = 0, n = 0;
        for (let d = -rad; d <= rad; d++) { const xx = x + d; if (xx >= 0 && xx < W) { s += weich[(y * W + xx) * 3 + c]; n++; } }
        tmp[(y * W + x) * 3 + c] = s / n;
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
        let s = 0, n = 0;
        for (let d = -rad; d <= rad; d++) { const yy = y + d; if (yy >= 0 && yy < H) { s += tmp[(yy * W + x) * 3 + c]; n++; } }
        weich[(y * W + x) * 3 + c] = s / n;
      }
    }
    for (let i = 0; i < acc.length; i++) acc[i] += staerke * (acc[i] - weich[i]);
  }
  for (let o = 0; o < W * H; o++) {
    const gauss = () => (rz() + rz() + rz() + rz() - 2) * 1.73;
    aus[o * 4] = acc[o * 3] + rauschen * gauss(); aus[o * 4 + 1] = acc[o * 3 + 1] + rauschen * gauss(); aus[o * 4 + 2] = acc[o * 3 + 2] + rauschen * gauss(); aus[o * 4 + 3] = 255;
  }
  return { bild: { w: W, h: H, data: aus }, wahr: { w: W, h: H, p: wp, q: wq } };
}
