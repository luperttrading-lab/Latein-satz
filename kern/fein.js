// Örtliche Feinkorrektur: Was das Zylindermodell nicht erklärt (Kegelform, schiefe Lage, Wellen im Papier),
// bleibt als kleine, glatte Restabweichung der Grundlinien und Ränder. Sie wird als geglättetes Feld
// (örtlich lineare Kernregression) von den Seitenkoordinaten abgezogen.
import { loese } from './modell.js';
import { median } from './bild.js';

// Feld aus Stützwerten: punkte = [[u, v, wert, gewicht], …]; Kern mit den Breiten su, sv
function baueFeld(punkte, rahmen, su, sv, nu = 36, nv = 48, nurV = false, daempfung = 0.05) {
  const { u0, u1, v0, v1 } = rahmen, w = new Float32Array(nu * nv);
  if (!punkte.length) return { wert: () => 0 };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = u0 + (u1 - u0) * i / (nu - 1), v = v0 + (v1 - v0) * j / (nv - 1);
    let erg = 0;
    for (let weite = 1; weite <= 8; weite *= 2) {
      // gewichtete Ausgleichsebene  wert ≈ c0 + c1·du + c2·dv
      const A = new Float64Array(9), b = new Float64Array(3);
      let sw = 0;
      for (const p of punkte) {
        const du = (p[0] - u) / (su * weite), dv = (p[1] - v) / (sv * weite);
        const q = (nurV ? 0 : du * du) + dv * dv;
        if (q > 12) continue;
        const g = p[3] * Math.exp(-0.5 * q), x = [1, du, dv];
        sw += g;
        for (let r = 0; r < 3; r++) { b[r] += g * x[r] * p[2]; for (let c = 0; c < 3; c++) A[r * 3 + c] += g * x[r] * x[c]; }
      }
      if (sw < 4) continue; // zu wenig Messung in der Nähe: Kern weiten
      // leichte Dämpfung der Steigungen, damit das Feld bei einseitigen Daten nicht kippt
      A[4] += daempfung * sw; A[8] += daempfung * sw;
      const c = loese(A, b, 3);
      if (c) { erg = c[0]; break; }
    }
    w[j * nu + i] = erg;
  }
  return {
    wert(u, v) {
      let x = (u - u0) / (u1 - u0) * (nu - 1), y = (v - v0) / (v1 - v0) * (nv - 1);
      if (x < 0) x = 0; else if (x > nu - 1) x = nu - 1;
      if (y < 0) y = 0; else if (y > nv - 1) y = nv - 1;
      const ix = Math.min(nu - 2, Math.floor(x)), iy = Math.min(nv - 2, Math.floor(y)), tx = x - ix, ty = y - iy, o = iy * nu + ix;
      return (w[o] * (1 - tx) + w[o + 1] * tx) * (1 - ty) + (w[o + nu] * (1 - tx) + w[o + nu + 1] * tx) * ty;
    },
  };
}

/**
 * @param fit  Ergebnis von passeAn
 * @returns {du(u,v), dv(u,v), rahmen, xh}  korrigierte Koordinate: (u − du, v − dv)
 */
export function feinkorrektur(fit) {
  const { modell: mod, zeilen, lage, raender, bloecke } = fit, tmp = [0, 0, 0];
  // Soll-v je Zeile: Blockraster, wo die Zeile zu einem Block gleichen Abstands gehört, sonst ihr eigenes Mittel
  const soll = lage.map(l => l.v);
  for (const bl of bloecke) {
    const n = bl.idx.length; let sv = 0, sk = 0, skk = 0, skv = 0;
    for (let j = 0; j < n; j++) { const v = lage[bl.idx[j]].v, k = bl.nr[j]; sv += v; sk += k; skk += k * k; skv += k * v; }
    const d = (n * skv - sk * sv) / (n * skk - sk * sk), a = (sv - d * sk) / n;
    for (let j = 0; j < n; j++) soll[bl.idx[j]] = a + d * bl.nr[j];
  }
  const xh = median(zeilen.map(z => z.xh)) / mod.f; // Mittellänge in Seiteneinheiten (bei Abstand 1)
  const pv = [], pu = [];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  zeilen.forEach((z, i) => {
    for (const q of z.basis) {
      mod.rueck(q[0], q[1], tmp);
      const d = tmp[1] - soll[i];
      if (tmp[0] < u0) u0 = tmp[0]; if (tmp[0] > u1) u1 = tmp[0]; if (tmp[1] < v0) v0 = tmp[1]; if (tmp[1] > v1) v1 = tmp[1];
      if (Math.abs(d) < 0.6 * xh) pv.push([tmp[0], soll[i], d, 1]);
    }
  });
  for (const rd of raender) {
    const us = rd.idx.map(i => (rd.seite === 'a' ? lage[i].ua : lage[i].ue)), um = median(us);
    rd.idx.forEach((i, j) => { if (Math.abs(us[j] - um) < 0.5 * xh) pu.push([us[j], lage[i].v, us[j] - um, 1]); });
  }
  const rahmen = { u0, u1, v0, v1 };
  const fv = baueFeld(pv, rahmen, 5 * xh, 5 * xh);
  // Randfeld: nur entlang v örtlich, quer dazu eine Gerade zwischen linkem und rechtem Rand
  const fu = baueFeld(pu, rahmen, u1 - u0, 8 * xh, 6, 48, true, 0.01);
  return { dv: (u, v) => fv.wert(u, v), du: (u, v) => fu.wert(u, v), rahmen, xh, soll, nPunkte: [pv.length, pu.length] };
}
