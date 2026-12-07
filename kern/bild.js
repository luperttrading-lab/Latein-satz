// Bildgrundlagen ohne fremde Pakete. Bild = {w, h, data: Uint8ClampedArray RGBA}; Ebene = Float32Array (w*h).
// Koordinaten: Pixelmitte liegt auf der ganzen Zahl.

export function grau(bild) {
  const { w, h, data } = bild, g = new Float32Array(w * h);
  for (let i = 0, o = 0; i < g.length; i++, o += 4) g[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  return g;
}

// Verkleinern um einen beliebigen Faktor ≥ 1 durch Flächenmittel
export function verkleinere(src, w, h, faktor) {
  if (faktor <= 1.0001) return { g: src, w, h, faktor: 1 };
  const W = Math.max(1, Math.round(w / faktor)), H = Math.max(1, Math.round(h / faktor));
  const fx = w / W, fy = h / H, aus = new Float32Array(W * H);
  for (let Y = 0; Y < H; Y++) {
    const y0 = Y * fy, y1 = (Y + 1) * fy, ya = Math.floor(y0), yb = Math.min(h, Math.ceil(y1));
    for (let X = 0; X < W; X++) {
      const x0 = X * fx, x1 = (X + 1) * fx, xa = Math.floor(x0), xb = Math.min(w, Math.ceil(x1));
      let s = 0, n = 0;
      for (let y = ya; y < yb; y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = xa; x < xb; x++) { const wx = Math.min(x + 1, x1) - Math.max(x, x0); s += wx * wy * src[y * w + x]; n += wx * wy; }
      }
      aus[Y * W + X] = s / n;
    }
  }
  return { g: aus, w: W, h: H, faktor: (fx + fy) / 2, fx, fy };
}

// Kastenfilter (Mittelwert) mit Radius r, getrennt in x und y
export function kasten(src, w, h, r) {
  if (r < 1) return Float32Array.from(src);
  const tmp = new Float32Array(w * h), aus = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0; const z = y * w;
    for (let x = 0; x <= Math.min(r, w - 1); x++) { s += src[z + x]; n++; }
    for (let x = 0; x < w; x++) {
      tmp[z + x] = s / n;
      const raus = x - r, rein = x + r + 1;
      if (raus >= 0) { s -= src[z + raus]; n--; }
      if (rein < w) { s += src[z + rein]; n++; }
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) { s += tmp[y * w + x]; n++; }
    for (let y = 0; y < h; y++) {
      aus[y * w + x] = s / n;
      const raus = y - r, rein = y + r + 1;
      if (raus >= 0) { s -= tmp[raus * w + x]; n--; }
      if (rein < h) { s += tmp[rein * w + x]; n++; }
    }
  }
  return aus;
}

// größter (max=true) oder kleinster Wert im Fenster mit Radius r, getrennt
export function extrem(src, w, h, r, max = true) {
  const tmp = new Float32Array(w * h), aus = new Float32Array(w * h);
  const besser = max ? (a, b) => (a > b ? a : b) : (a, b) => (a < b ? a : b);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = src[y * w + x];
    for (let d = Math.max(0, x - r); d <= Math.min(w - 1, x + r); d++) m = besser(m, src[y * w + d]);
    tmp[y * w + x] = m;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = tmp[y * w + x];
    for (let d = Math.max(0, y - r); d <= Math.min(h - 1, y + r); d++) m = besser(m, tmp[d * w + x]);
    aus[y * w + x] = m;
  }
  return aus;
}

// bilinear aus einer Ebene lesen (Rand festgehalten)
export function lies(src, w, h, x, y) {
  if (x < 0) x = 0; else if (x > w - 1) x = w - 1;
  if (y < 0) y = 0; else if (y > h - 1) y = h - 1;
  const ix = Math.min(w - 2, Math.floor(x)), iy = Math.min(h - 2, Math.floor(y));
  if (w < 2 || h < 2) return src[Math.round(y) * w + Math.round(x)];
  const tx = x - ix, ty = y - iy, o = iy * w + ix;
  return (src[o] * (1 - tx) + src[o + 1] * tx) * (1 - ty) + (src[o + w] * (1 - tx) + src[o + w + 1] * tx) * ty;
}

// Ebene auf neue Größe bringen (bilinear), für glatte Felder
export function strecke(src, w, h, W, H) {
  const aus = new Float32Array(W * H), fx = w / W, fy = h / H;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) aus[Y * W + X] = lies(src, w, h, (X + 0.5) * fx - 0.5, (Y + 0.5) * fy - 0.5);
  return aus;
}

// zusammenhängende Flächen (8er-Nachbarschaft) einer Maske; liefert Rahmen und Größe je Fläche
export function flaechen(maske, w, h) {
  const marke = new Int32Array(w * h), stapel = new Int32Array(w * h), liste = [];
  let nr = 0;
  for (let start = 0; start < w * h; start++) {
    if (!maske[start] || marke[start]) continue;
    nr++;
    let top = 0, x0 = w, x1 = -1, y0 = h, y1 = -1, n = 0, sx = 0;
    stapel[top++] = start; marke[start] = nr;
    while (top) {
      const p = stapel[--top], x = p % w, y = (p - x) / w;
      n++; sx += x;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (maske[q] && !marke[q]) { marke[q] = nr; stapel[top++] = q; }
        }
      }
    }
    liste.push({ nr, x0, x1, y0, y1, n, cx: sx / n });
  }
  return { liste, marke };
}

export function median(werte) {
  if (!werte.length) return NaN;
  const a = Float64Array.from(werte).sort(), m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
export function quantil(werte, q) {
  if (!werte.length) return NaN;
  const a = Float64Array.from(werte).sort(), t = q * (a.length - 1), i = Math.floor(t);
  return i + 1 < a.length ? a[i] + (t - i) * (a[i + 1] - a[i]) : a[i];
}
