// Messung des Rechenkerns gegen die bekannte Wahrheit der selbst erzeugten Testfotos.
// Aufruf: node test/messen.mjs [Namensteil] [--bilder] [--pruefen]      (vorher: node test/setzen.mjs)
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { lese, schreibe, alsJpeg } from './bildio.mjs';
import { verbiege } from './verbiegen.mjs';
import { faelle } from './faelle.mjs';
import { vergleiche } from './wahrheit.mjs';
import { entzerre, karteBei } from '../kern/entzerren.js';
import { quantil } from '../kern/bild.js';

const hier = path.dirname(fileURLToPath(import.meta.url));
const VERBIEGER = readFileSync(path.join(hier, 'verbiegen.mjs'), 'utf8') + readFileSync(path.join(hier, 'setzen.mjs'), 'utf8');
const aus = path.join(hier, 'aus', 'messung');
mkdirSync(aus, { recursive: true });

function wahrBei(wahr, x, y) { // bilinear, NaN wenn ein Nachbar kein Papier ist
  const ix = Math.floor(x), iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= wahr.w - 1 || iy >= wahr.h - 1) return null;
  const o = iy * wahr.w + ix, tx = x - ix, ty = y - iy;
  const f = (a) => (a[o] * (1 - tx) + a[o + 1] * tx) * (1 - ty) + (a[o + wahr.w] * (1 - tx) + a[o + wahr.w + 1] * tx) * ty;
  const p = f(wahr.p), q = f(wahr.q);
  return p === p && q === q ? [p, q] : null;
}

export async function messeFall(fall, opt = {}) {
  const seite = await lese(fall.seitePfad || path.join(hier, 'aus', 'seiten', fall.seite + '.png'));
  // Testfoto und Wahrheit nur neu erzeugen, wenn sich die Beschreibung des Falls geändert hat
  const lager = path.join(hier, 'aus', 'lager'), marke = createHash('sha1').update(JSON.stringify(fall) + VERBIEGER).digest('hex').slice(0, 12);
  const basis = path.join(lager, fall.name + '.' + marke);
  let foto, wahr;
  if (existsSync(basis + '.png')) {
    foto = await lese(basis + '.png');
    const lies = (e) => { const b = readFileSync(basis + e); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
    wahr = { w: foto.w, h: foto.h, p: lies('.p'), q: lies('.q') };
  } else {
    mkdirSync(lager, { recursive: true });
    const v = verbiege(seite, fall);
    foto = await alsJpeg(v.bild, fall.jpeg ?? 85); wahr = v.wahr;
    await schreibe(basis + '.png', foto);
    writeFileSync(basis + '.p', Buffer.from(wahr.p.buffer)); writeFileSync(basis + '.q', Buffer.from(wahr.q.buffer));
  }
  const t0 = Date.now();
  const erg = entzerre(foto, { brennweite: fall.ohneBrennweite ? undefined : fall.f * (fall.fFehler || 1), ...(fall.kernOpt || {}), ...(opt.kernOpt || {}) });
  const dauer = Date.now() - t0;
  // Geometrie: Ausgaberaster → Foto → wahre Seitenkoordinate; nur im Textbereich (dort soll die Seite stimmen)
  const k = erg.karte, paare = [], p = [0, 0];
  for (let Y = 4; Y < k.H; Y += 12) for (let X = 4; X < k.W; X += 12) {
    karteBei(k, X, Y, p);
    const w = wahrBei(wahr, p[0], p[1]);
    if (w) paare.push([X, Y, w[0], w[1]]);
  }
  const g = vergleiche(paare);
  // dasselbe nur dort, wo Text steht (Hülle der gefundenen Zeilen): dort ist die Seite vermessen, der Rand ist fortgesetzt
  const kx = erg.keime.map(q => q[0]), ky = erg.keime.map(q => q[1]);
  const tx0 = Math.min(...kx), tx1 = Math.max(...kx), ty0 = Math.min(...ky), ty1 = Math.max(...ky);
  const gT = vergleiche(paare.filter(q => q[0] >= tx0 && q[0] <= tx1 && q[1] >= ty0 && q[1] <= ty1));
  const seitenB = seite.w;
  // Licht: Papierstellen (laut wahrer Seite) im Ergebnis und im Foto vergleichen
  const papier = [seite.data[0], seite.data[1], seite.data[2]];
  const istPapier = (pp, qq) => { // Umgebung der wahren Stelle ist reines Papier
    const x = Math.round(pp), y = Math.round(qq);
    for (let dy = -6; dy <= 6; dy += 3) for (let dx = -6; dx <= 6; dx += 3) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= seite.w || yy >= seite.h) return false;
      const o = (yy * seite.w + xx) * 4; if (Math.abs(seite.data[o] - papier[0]) + Math.abs(seite.data[o + 1] - papier[1]) + Math.abs(seite.data[o + 2] - papier[2]) > 6) return false;
    }
    return true;
  };
  // Tinte in der Nähe? (wahre Seite) – trennt Papier zwischen den Zeilen von leerem Papier
  const tinteNah = (pp, qq, weite, schritt) => {
    const x = Math.round(pp), y = Math.round(qq);
    for (let dy = -weite; dy <= weite; dy += schritt) for (let dx = -weite; dx <= weite; dx += schritt) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= seite.w || yy >= seite.h) continue;
      const o = (yy * seite.w + xx) * 4; if (0.299 * seite.data[o] + 0.587 * seite.data[o + 1] + 0.114 * seite.data[o + 2] < 0.6 * (0.299 * papier[0] + 0.587 * papier[1] + 0.114 * papier[2])) return true;
    }
    return false;
  };
  const hellZeilen = [], hellLeer = [];
  const hellNach = [], hellVor = [], farbe = [[], [], []];
  for (let Y = 6; Y < k.H; Y += 10) for (let X = 6; X < k.W; X += 10) {
    karteBei(k, X, Y, p);
    const w = wahrBei(wahr, p[0], p[1]);
    if (!w || !istPapier(w[0], w[1])) continue;
    const o = (Y * k.W + X) * 4, d = erg.bild.data, r = erg.roh.data;
    hellNach.push(0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]);
    hellVor.push(0.299 * r[o] + 0.587 * r[o + 1] + 0.114 * r[o + 2]);
    for (let c = 0; c < 3; c++) farbe[c].push(d[o + c]);
    if (tinteNah(w[0], w[1], 30, 3)) hellZeilen.push(hellNach[hellNach.length - 1]);
    else if (!tinteNah(w[0], w[1], 72, 8)) hellLeer.push(hellNach[hellNach.length - 1]);
  }
  // Anteil des Ergebnisbilds, der nicht Seite ist (Tisch oder außerhalb des Fotos): misst den Zuschnitt
  let ausserhalb = 0, gesamt = 0;
  for (let Y = 4; Y < k.H; Y += 8) for (let X = 4; X < k.W; X += 8) { karteBei(k, X, Y, p); gesamt++; if (!wahrBei(wahr, p[0], p[1])) ausserhalb++; }
  const spanne = (a) => [quantil(a, 0.02), quantil(a, 0.5), quantil(a, 0.98)];
  const mess = {
    name: fall.name, dauer, zeilen: erg.diag.zeilen, raender: erg.diag.raender.join(' '), bloecke: erg.diag.bloecke.join(' '),
    ausgabe: `${k.W}×${k.H}`,
    rmsProzent: 100 * g.rms / seitenB, p95Prozent: 100 * g.p95 / seitenB, maxProzent: 100 * g.max / seitenB,
    rmsPx: g.rms / g.massstab, maxPx: g.max / g.massstab, // in Ausgabepixeln
    textRmsProzent: 100 * gT.rms / seitenB, textMaxProzent: 100 * gT.max / seitenB, textRmsPx: gT.rms / gT.massstab, textMaxPx: gT.max / gT.massstab,
    seitenverhaeltnis: 100 * g.seitenverhaeltnis, scherung: g.scherung, drehung: g.drehung,
    hellVor: spanne(hellVor), hellNach: spanne(hellNach), papierWahr: papier, papierErg: farbe.map(a => quantil(a, 0.5)),
    // Papier zwischen den Zeilen gegen leeres Papier, in Prozent (0 = gleich hell)
    hof: hellZeilen.length > 50 && hellLeer.length > 50 ? 100 * (quantil(hellZeilen, 0.5) / quantil(hellLeer, 0.5) - 1) : NaN,
    tisch: 100 * ausserhalb / gesamt,
    brennweite: erg.diag.brennweite / fall.f, zeit: erg.diag.zeit,
  };
  if (opt.bilder) {
    await schreibe(path.join(aus, fall.name + '.0-foto.jpg'), foto, { qualitaet: 90 });
    await schreibe(path.join(aus, fall.name + '.1-ergebnis.jpg'), erg.bild, { qualitaet: 90 });
  }
  return mess;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!existsSync(path.join(hier, 'aus', 'seiten'))) { console.error('Erst die Testseiten setzen: node test/setzen.mjs'); process.exit(1); }
  const nur = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null, bilder = process.argv.includes('--bilder');
  const alle = [];
  console.log('Fall                  Zeilen | Fehler im Textbereich        | ganzes Blatt inkl. Rand | Seiten-  Scherung | Papierhelligkeit 2%..98%  | Zeilen-  | Tisch  | Brennw.  Zeit');
  console.log('                              | rms %  größter %  rms px  gr. px | rms %  größter %        | verh.             | Foto      → Ergebnis      | hof %    | %      | gesch.    s');
  for (const fall of faelle) {
    if (nur && !fall.name.includes(nur)) continue;
    let m;
    try { m = await messeFall(fall, { bilder }); } catch (e) { console.log(fall.name.padEnd(22), 'FEHLER:', e.message); continue; }
    alle.push(m);
    const z = (v, n = 3, b = 7) => v.toFixed(n).padStart(b);
    console.log(m.name.padEnd(22), String(m.zeilen).padStart(4), ' |', z(m.textRmsProzent), z(m.textMaxProzent, 3, 8), z(m.textRmsPx, 2, 8), z(m.textMaxPx, 2), '|', z(m.rmsProzent), z(m.maxProzent, 3, 8), '        |', z(m.seitenverhaeltnis, 2, 6) + ' %', z(m.scherung, 2, 6) + '°', ' |',
      `${m.hellVor[0].toFixed(0)}..${m.hellVor[2].toFixed(0)}`.padStart(8), '→', `${m.hellNach[0].toFixed(0)}..${m.hellNach[2].toFixed(0)}`.padEnd(13), '|', z(m.hof, 2, 6), '  |', z(m.tisch, 1, 5), ' |', (fall.ohneBrennweite ? z(m.brennweite, 2, 6) : '     –'), z(m.dauer / 1000, 1, 6));
  }
  writeFileSync(path.join(aus, 'messung.json'), JSON.stringify(alle, null, 1));
  // Grenzen als Wächter gegen Rückschritte: Fehler im Textbereich (rms, % der Seitenbreite)
  if (process.argv.includes('--pruefen')) {
    // dazu: Papier zwischen den Zeilen höchstens 1,5 % heller oder dunkler als leeres Papier
    const schlecht = alle.filter(m => m.textRmsProzent > (faelle.find(f => f.name === m.name).hauptpunkt ? 0.4 : 0.12) || Math.abs(m.hof) > 1.5);
    if (schlecht.length || alle.length < (nur ? 1 : faelle.length)) { console.error('NICHT BESTANDEN:', schlecht.map(m => m.name).join(', ') || 'Fälle fehlen'); process.exit(1); }
    console.log('bestanden: alle', alle.length, 'Fälle innerhalb der Grenzen (Lage: 0,12 % bei bekannter Kamera, 0,4 % beim beschnittenen Foto; Zeilenhof: 1,5 %)');
  }
}
