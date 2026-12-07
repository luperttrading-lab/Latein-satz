// Flächenmodell und Ausgleichsrechnung.
//
// Kamera: Lochkamera mit Brennweite f (Pixel) und Hauptpunkt (cx, cy), Blick entlang +z, x rechts, y unten.
// Seite: Zylinder. Im Seitensystem läuft a quer zur Mantellinie (Bogenlänge), b entlang der Mantellinie.
//   Profil: Neigungswinkel θ(a), stückweise linear über K Stützstellen;  X(a) = ∫cos θ,  Z(a) = ∫sin θ.
//   Raumpunkt:  S(a,b) = T + R · (X(a), b, Z(a)).   T liegt fest auf dem Sehstrahl durch den Schwerpunkt der
//   Messpunkte im Abstand 1 (legt Maßstab und Nullpunkt fest), R ist die Lage (3 Drehwinkel).
//   Die Druckzeilen dürfen um α gegen den Zylinder verdreht sein: (u,v) = Drehung(−α)·(a,b).
// Unbekannte: 3 Drehwinkel, α, K Profilwerte; wahlweise Brennweite (ln f/f0) und Hauptpunkt, wenn das Foto keine
// Angaben mitbringt oder beschnitten ist. Die Seitenkoordinaten jedes Messpunkts folgen aus dem Schnitt
// seines Sehstrahls mit der Fläche, sie sind keine eigenen Unbekannten.

const M = 384; // Stützpunkte der Profiltabelle
const AUS = 1.4; // Auslauflänge der Krümmung jenseits des Textes, in Stützabständen

export function dreh(w) { // Drehvektor → Matrix (Rodrigues), zeilenweise
  const t = Math.hypot(w[0], w[1], w[2]);
  if (t < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const x = w[0] / t, y = w[1] / t, z = w[2] / t, c = Math.cos(t), s = Math.sin(t), C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}
export function mal(A, B) {
  const C = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return C;
}

/**
 * @param par  [w0,w1,w2, alpha, c_0..c_{K-1}, ln(f/f0), dcx, dcy]
 * @param cfg  {f0, cx, cy, kante (lange Bildkante), p0:[x,y] Schwerpunkt der Messpunkte, R0:[9], a0, da, K}
 */
export function baueModell(par, cfg) {
  const { a0, da, K } = cfg;
  const f = cfg.f0 * Math.exp(par[4 + K] || 0);
  const cx = cfg.cx + (par[5 + K] || 0) * cfg.kante, cy = cfg.cy + (par[6 + K] || 0) * cfg.kante; // Hauptpunkt, Versatz in Anteilen der langen Bildkante
  const T = [(cfg.p0[0] - cx) / f, (cfg.p0[1] - cy) / f, 1]; { const l = Math.hypot(T[0], T[1], T[2]); T[0] /= l; T[1] /= l; T[2] /= l; }
  const R = mal(cfg.R0, dreh(par));
  const alpha = par[3], ca = Math.cos(alpha), sa = Math.sin(alpha);
  const c = par.subarray ? par.subarray(4, 4 + K) : par.slice(4, 4 + K);
  const theta = (a) => {
    const t = (a - a0) / da;
    // außerhalb der Stützstellen läuft die Krümmung des letzten Stücks aus (Vorgabe: halbiert je Stützabstand)
    if (t <= 0) return c[0] + (K > 2 ? (c[0] - c[1]) * AUS * (1 - Math.exp(t / AUS)) : 0);
    if (t >= K - 1) return c[K - 1] + (K > 2 ? (c[K - 1] - c[K - 2]) * AUS * (1 - Math.exp(-(t - K + 1) / AUS)) : 0);
    const i = Math.floor(t), g = t - i;
    return c[i] + g * (c[i + 1] - c[i]);
  };
  // Tabelle über [tA, tB], reichlich über die Stützstellen hinaus
  const spann = da * (K - 1), tA = Math.min(a0 - 0.6 * spann, -0.2), tB = Math.max(a0 + 1.6 * spann, 0.2), dt = (tB - tA) / (M - 1);
  const th0 = theta(0);
  const tabT = new Float64Array(M), tabX = new Float64Array(M), tabZ = new Float64Array(M);
  for (let i = 0; i < M; i++) tabT[i] = theta(tA + i * dt) - th0;
  for (let i = 1; i < M; i++) {
    // Mittelpunktregel, dieselbe wie unten in profil(): so bleibt das Profil an den Tabellenstellen stetig
    const tm = 0.5 * (tabT[i - 1] + tabT[i]);
    tabX[i] = tabX[i - 1] + dt * Math.cos(tm);
    tabZ[i] = tabZ[i - 1] + dt * Math.sin(tm);
  }
  const i0 = -tA / dt, j0 = Math.floor(i0), g0 = i0 - j0;
  const X0 = tabX[j0] + g0 * (tabX[j0 + 1] - tabX[j0]), Z0 = tabZ[j0] + g0 * (tabZ[j0 + 1] - tabZ[j0]);
  for (let i = 0; i < M; i++) { tabX[i] -= X0; tabZ[i] -= Z0; }
  const profil = (a, aus) => { // X, Z, θ an der Stelle a; außerhalb der Tabelle gerade fortgesetzt
    let t = (a - tA) / dt;
    if (t <= 0) { aus[2] = tabT[0]; aus[0] = tabX[0] + (a - tA) * Math.cos(tabT[0]); aus[1] = tabZ[0] + (a - tA) * Math.sin(tabT[0]); return; }
    if (t >= M - 1) { aus[2] = tabT[M - 1]; aus[0] = tabX[M - 1] + (a - tB) * Math.cos(tabT[M - 1]); aus[1] = tabZ[M - 1] + (a - tB) * Math.sin(tabT[M - 1]); return; }
    const i = Math.floor(t), g = t - i;
    aus[2] = tabT[i] + g * (tabT[i + 1] - tabT[i]);
    // von der Stützstelle aus mit dem Winkel in der Mitte des Wegs weitergehen
    const h = g * dt, tm = tabT[i] + 0.5 * g * (tabT[i + 1] - tabT[i]);
    aus[0] = tabX[i] + h * Math.cos(tm); aus[1] = tabZ[i] + h * Math.sin(tm);
  };
  // Kamerapunkt im Seitensystem: o = Rᵀ(−T)
  const ox = -(R[0] * T[0] + R[3] * T[1] + R[6] * T[2]), oy = -(R[1] * T[0] + R[4] * T[1] + R[7] * T[2]), oz = -(R[2] * T[0] + R[5] * T[1] + R[8] * T[2]);
  const pr = [0, 0, 0];

  // Bildpunkt → Seite: aus = [u, v, Tiefe]
  function rueck(x, y, aus) {
    const rx = (x - cx) / f, ry = (y - cy) / f;
    const dx = R[0] * rx + R[3] * ry + R[6], dy = R[1] * rx + R[4] * ry + R[7], dz = R[2] * rx + R[5] * ry + R[8];
    let a = Math.abs(dz) > 1e-9 ? ox - oz / dz * dx : 0;
    if (a < tA) a = tA; else if (a > tB) a = tB;
    for (let it = 0; it < 12; it++) {
      profil(a, pr);
      const F = (pr[0] - ox) * dz - (pr[1] - oz) * dx, dF = Math.cos(pr[2]) * dz - Math.sin(pr[2]) * dx;
      if (Math.abs(dF) < 1e-12) break;
      let schritt = F / dF;
      if (schritt > 0.3) schritt = 0.3; else if (schritt < -0.3) schritt = -0.3;
      a -= schritt;
      if (Math.abs(schritt) < 1e-10) break;
    }
    profil(a, pr);
    const t = ((pr[0] - ox) * dx + (pr[1] - oz) * dz) / (dx * dx + dz * dz), b = oy + t * dy;
    aus[0] = ca * a + sa * b; aus[1] = -sa * a + ca * b; aus[2] = t;
    return aus;
  }
  // Seite → Bildpunkt: aus = [x, y, Tiefe]
  function vor(u, v, aus) {
    const a = ca * u - sa * v, b = sa * u + ca * v;
    profil(a, pr);
    const X = T[0] + R[0] * pr[0] + R[1] * b + R[2] * pr[1], Y = T[1] + R[3] * pr[0] + R[4] * b + R[5] * pr[1], Z = T[2] + R[6] * pr[0] + R[7] * b + R[8] * pr[1];
    aus[0] = cx + f * X / Z; aus[1] = cy + f * Y / Z; aus[2] = Z;
    return aus;
  }
  return { rueck, vor, R, alpha, f, cx, cy, theta: (a) => theta(a) - th0 };
}

// Levenberg-Marquardt mit Zahlen-Ableitung und Huber-Gewichten.
// resFn(p) → {r: Float64Array, delta: Float64Array|number}  (delta = Huber-Schwelle je Rest, Infinity = quadratisch)
export function lm(resFn, p0, opt = {}) {
  const P = p0.length, schritt = opt.schritt || 1e-6, maxIt = opt.maxIt || 40;
  let p = Float64Array.from(p0), cur = resFn(p), mu = opt.mu || 1e-3;
  const deltaVon = (res, i) => (typeof res.delta === 'number' ? res.delta : res.delta[i]);
  const kosten = (res) => { let s = 0; for (let i = 0; i < res.r.length; i++) { const a = Math.abs(res.r[i]), d = deltaVon(res, i); s += a <= d ? 0.5 * a * a : d * (a - 0.5 * d); } return s; };
  let K = kosten(cur), verlauf = [K];
  for (let it = 0; it < maxIt; it++) {
    const N = cur.r.length, J = new Float64Array(N * P), wgt = new Float64Array(N);
    for (let i = 0; i < N; i++) { const a = Math.abs(cur.r[i]), d = deltaVon(cur, i); wgt[i] = a <= d ? 1 : d / a; }
    for (let k = 0; k < P; k++) {
      const q = Float64Array.from(p); q[k] += schritt;
      const rk = resFn(q).r;
      if (rk.length !== N) throw new Error('Restzahl ändert sich');
      for (let i = 0; i < N; i++) J[i * P + k] = (rk[i] - cur.r[i]) / schritt;
    }
    const A = new Float64Array(P * P), g = new Float64Array(P);
    for (let i = 0; i < N; i++) {
      const wi = wgt[i], ri = cur.r[i], z = i * P;
      for (let k = 0; k < P; k++) {
        const jk = J[z + k] * wi; if (jk === 0) continue;
        g[k] += jk * ri;
        for (let l = k; l < P; l++) A[k * P + l] += jk * J[z + l];
      }
    }
    for (let k = 0; k < P; k++) for (let l = 0; l < k; l++) A[k * P + l] = A[l * P + k];
    let besser = false;
    for (let versuch = 0; versuch < 8; versuch++) {
      const B = Float64Array.from(A), rhs = Float64Array.from(g, v => -v);
      for (let k = 0; k < P; k++) B[k * P + k] += mu * (A[k * P + k] + 1e-12);
      const d = loese(B, rhs, P);
      if (d) {
        const q = Float64Array.from(p, (v, k) => v + d[k]), neu = resFn(q), Kn = kosten(neu);
        if (Kn < K) {
          const gewinn = (K - Kn) / K;
          p = q; cur = neu; K = Kn; mu = Math.max(1e-9, mu * 0.3); besser = true; verlauf.push(K);
          if (gewinn < (opt.tol || 1e-7)) it = maxIt;
          break;
        }
      }
      mu *= 5;
    }
    if (!besser) break;
  }
  return { p, kosten: K, res: cur, verlauf };
}

// lineares Gleichungssystem, Gauß mit Zeilentausch; null bei singulärer Matrix
export function loese(A, b, n) {
  A = Float64Array.from(A); b = Float64Array.from(b);
  for (let k = 0; k < n; k++) {
    let piv = k, max = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > max) { max = Math.abs(A[i * n + k]); piv = i; }
    if (max < 1e-300) return null;
    if (piv !== k) { for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[piv * n + j]; A[piv * n + j] = t; } const t = b[k]; b[k] = b[piv]; b[piv] = t; }
    for (let i = k + 1; i < n; i++) {
      const fak = A[i * n + k] / A[k * n + k]; if (fak === 0) continue;
      for (let j = k; j < n; j++) A[i * n + j] -= fak * A[k * n + j];
      b[i] -= fak * b[k];
    }
  }
  const x = new Float64Array(n);
  for (let k = n - 1; k >= 0; k--) { let s = b[k]; for (let j = k + 1; j < n; j++) s -= A[k * n + j] * x[j]; x[k] = s / A[k * n + k]; }
  return x;
}
