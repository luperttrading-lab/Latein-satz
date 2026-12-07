// Vergleich mit der Wahrheit: Punktpaare (berechnete Seitenkoordinate ↔ wahre Seitenkoordinate).
// Die ideale Entzerrung ist die wahre Seite bis auf Verschieben, Drehen und einen gemeinsamen Maßstab.
export function vergleiche(paare) { // [[X, Y, p, q], …]
  const n = paare.length;
  let mx = 0, my = 0, mp = 0, mq = 0;
  for (const [x, y, p, q] of paare) { mx += x; my += y; mp += p; mq += q; }
  mx /= n; my /= n; mp /= n; mq /= n;
  // Ähnlichkeit (4 Freiheitsgrade), geschlossen über komplexe Zahlen: w ≈ a·z
  let zr = 0, zi = 0, zz = 0;
  for (const [x, y, p, q] of paare) { const a = x - mx, b = y - my, c = p - mp, d = q - mq; zr += a * c + b * d; zi += a * d - b * c; zz += a * a + b * b; }
  const ar = zr / zz, ai = zi / zz;
  let s2 = 0, max = 0; const fehler = [];
  for (const [x, y, p, q] of paare) {
    const a = x - mx, b = y - my, ex = ar * a - ai * b - (p - mp), ey = ai * a + ar * b - (q - mq), e = Math.hypot(ex, ey);
    s2 += e * e; if (e > max) max = e; fehler.push(e);
  }
  fehler.sort((a, b) => a - b);
  // Affin (6 Freiheitsgrade): zeigt, ob Breite und Höhe verschieden skaliert sind oder die Seite geschert ist
  let sxx = 0, sxy = 0, syy = 0, sxp = 0, syp = 0, sxq = 0, syq = 0;
  for (const [x, y, p, q] of paare) { const a = x - mx, b = y - my, c = p - mp, d = q - mq; sxx += a * a; sxy += a * b; syy += b * b; sxp += a * c; syp += b * c; sxq += a * d; syq += b * d; }
  const det = sxx * syy - sxy * sxy;
  const A = [(sxp * syy - syp * sxy) / det, (syp * sxx - sxp * sxy) / det, (sxq * syy - syq * sxy) / det, (syq * sxx - sxq * sxy) / det]; // p = A0 x + A1 y, q = A2 x + A3 y
  const lx = Math.hypot(A[0], A[2]), ly = Math.hypot(A[1], A[3]);
  let s2a = 0;
  for (const [x, y, p, q] of paare) { const a = x - mx, b = y - my; s2a += (A[0] * a + A[1] * b - (p - mp)) ** 2 + (A[2] * a + A[3] * b - (q - mq)) ** 2; }
  return {
    n, rms: Math.sqrt(s2 / n), max, p95: fehler[Math.floor(0.95 * (n - 1))],
    massstab: Math.hypot(ar, ai), drehung: Math.atan2(ai, ar) * 180 / Math.PI,
    seitenverhaeltnis: lx / ly - 1, scherung: Math.asin((A[0] * A[1] + A[2] * A[3]) / (lx * ly)) * 180 / Math.PI, rmsAffin: Math.sqrt(s2a / n),
  };
}
