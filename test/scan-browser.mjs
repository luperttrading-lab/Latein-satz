// Prüft scan.js im Browser, so wie eine fremde App es einbindet: als gewöhnliches Skript, mit strenger
// Inhaltsrichtlinie (kein eval, Worker nur über blob:), mit und ohne Fotodaten, mit verbotenem Worker.
// Aufruf: node test/scan-browser.mjs      (vorher: node test/setzen.mjs, node test/messen.mjs --bilder, node tools/baue_scan.mjs)
import { createRequire } from 'module';
import http from 'http'; import fs from 'fs'; import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), { chromium } = require('playwright'), sharp = require('sharp');
const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const foto = path.join(wurzel, 'test', 'aus', 'messung', 'buch-einspaltig.0-foto.jpg');
if (!fs.existsSync(foto)) { console.error('Testfoto fehlt: node test/setzen.mjs && node test/messen.mjs --bilder'); process.exit(1); }
const { faelle } = await import('./faelle.mjs');
const fall = faelle.find(f => f.name === 'buch-einspaltig'), f35 = Math.round(fall.f / Math.hypot(fall.breite, fall.hoehe) * 43.27);
const mitExif = await sharp(foto).withExif({ IFD2: { FocalLengthIn35mmFilm: String(f35) } }).jpeg({ quality: 92 }).toBuffer();
const ohneExif = await sharp(foto).png().toBuffer();                       // wie aus der Zwischenablage eingefügt
const leer = await sharp({ create: { width: 800, height: 1000, channels: 3, background: '#e8e2d2' } }).jpeg().toBuffer();

const seite = '<!DOCTYPE html><meta charset="utf-8"><script src="/scan.js"></script><input id="d" type="file">';
const starte = (richtlinie) => new Promise((gut) => {
  const s = http.createServer((q, a) => {
    if (q.url === '/scan.js') { a.writeHead(200, { 'content-type': 'text/javascript' }); return a.end(fs.readFileSync(path.join(wurzel, 'scan.js'))); }
    a.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': richtlinie }); a.end(seite);
  }).listen(0, () => gut(s));
});
const browser = await chromium.launch(), fehler = [];
async function lauf(name, richtlinie, datei, erwartet) {
  const srv = await starte(richtlinie), s = await browser.newPage();
  await s.goto(`http://localhost:${srv.address().port}/`);
  await s.setInputFiles('#d', { name: datei.name, mimeType: datei.typ, buffer: datei.daten });
  const erg = await s.evaluate(async () => {
    try {
      const blob = await Scan.begradige(document.getElementById('d').files[0]);
      const b = await createImageBitmap(blob);
      return { ok: true, typ: blob.type, kB: Math.round(blob.size / 1024), breit: b.width, hoch: b.height, letzte: Scan.letzte };
    } catch (f) { return { ok: false, fehler: String(f.message || f) }; }
  });
  await s.close(); srv.close();
  const l = erg.letzte;
  console.log(name.padEnd(34), erg.ok ? `${erg.breit} × ${erg.hoch}, ${erg.kB} kB, ${(l.msRechnen / 1000).toFixed(1)} s rechnen, ${(l.msGesamt / 1000).toFixed(1)} s gesamt, ${l.imWorker ? 'Worker' : 'Hauptfaden'}, Brennweite ${l.brennweiteBenutzt ? 'aus Fotodaten (' + l.brennweite35 + ' mm)' : 'geschätzt'}, ${l.diag.zeilen} Zeilen` : 'wirft: ' + erg.fehler);
  const p = erwartet(erg); if (p) fehler.push(`${name}: ${p}`);
}
const streng = "default-src 'none'; script-src 'self'; worker-src blob:; img-src blob: data:";
await lauf('JPEG mit Fotodaten, Worker', streng, { name: 'a.jpg', typ: 'image/jpeg', daten: mitExif },
  e => !e.ok ? e.fehler : e.typ !== 'image/jpeg' ? 'kein JPEG' : !e.letzte.imWorker ? 'nicht im Worker' : !e.letzte.brennweiteBenutzt || e.letzte.brennweite35 !== f35 ? 'Brennweite nicht gelesen' : e.letzte.diag.brennweiteGeschaetzt ? 'Brennweite trotzdem geschätzt' : e.letzte.diag.zeilen < 25 ? 'zu wenig Zeilen' : '');
await lauf('PNG ohne Fotodaten (eingefügt)', streng, { name: 'b.png', typ: 'image/png', daten: ohneExif },
  e => !e.ok ? e.fehler : e.letzte.brennweiteBenutzt ? 'Brennweite erfunden' : e.letzte.diag.zeilen < 25 ? 'zu wenig Zeilen' : '');
await lauf('Worker verboten', "default-src 'none'; script-src 'self'; worker-src 'none'; img-src blob: data:", { name: 'a.jpg', typ: 'image/jpeg', daten: mitExif },
  e => !e.ok ? e.fehler : e.letzte.imWorker ? 'Worker lief trotz Verbot' : e.letzte.diag.zeilen < 25 ? 'zu wenig Zeilen' : '');
await lauf('leeres Blatt', streng, { name: 'c.jpg', typ: 'image/jpeg', daten: leer },
  e => e.ok ? 'hätte werfen müssen' : /Text/.test(e.fehler) ? '' : 'unerwartete Meldung: ' + e.fehler);
await browser.close();
if (fehler.length) { console.error('NICHT BESTANDEN:\n' + fehler.join('\n')); process.exit(1); }
console.log('scan.js im Browser: alle vier Läufe bestanden');
