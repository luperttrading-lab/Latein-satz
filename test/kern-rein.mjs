// Wächter: kern/ muss ohne DOM und ohne Node laufen und sich zu einem einzigen Skript zusammenziehen lassen
// (so bindet die Übersetzungs-App den Kern ein). Aufruf: node test/kern-rein.mjs
import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const kern = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kern');
const verboten = /\b(document|window|navigator|process|Buffer|require|__dirname|localStorage|fetch|ImageData|OffscreenCanvas|HTMLCanvasElement|createImageBitmap)\b/;
const fehler = [], quelle = {}, braucht = {};
for (const datei of readdirSync(kern).filter(d => d.endsWith('.js'))) {
  const text = readFileSync(path.join(kern, datei), 'utf8');
  quelle[datei] = text; braucht[datei] = [];
  text.split('\n').forEach((zeile, i) => {
    const ohneKommentar = zeile.replace(/\/\/.*$/, '');
    const imp = ohneKommentar.match(/^\s*import\b.*?from\s+['"](.+?)['"]/);
    if (imp) { if (!/^\.\/[a-z]+\.js$/.test(imp[1])) fehler.push(`${datei}:${i + 1} fremder Import ${imp[1]}`); else braucht[datei].push(imp[1].slice(2)); }
    else if (/\bimport\s*\(/.test(ohneKommentar)) fehler.push(`${datei}:${i + 1} Nachlade-Import`);
    const v = ohneKommentar.match(verboten);
    if (v) fehler.push(`${datei}:${i + 1} benutzt ${v[1]}`);
  });
}
// Reihenfolge nach Abhängigkeit, dann Importe streichen und als ein Skript ohne Modulsystem auswerten
const reihe = [], besuche = (d) => { if (reihe.includes(d)) return; braucht[d].forEach(besuche); reihe.push(d); };
Object.keys(quelle).forEach(besuche);
const einSkript = reihe.map(d => quelle[d].replace(/^\s*import\b.*$/gm, '').replace(/^export\s+/gm, '')).join('\n');
try {
  const entzerre = new Function(`'use strict';\n${einSkript}\nreturn entzerre;`)();
  if (typeof entzerre !== 'function') fehler.push('entzerre fehlt im zusammengezogenen Skript');
} catch (f) { fehler.push('zusammengezogenes Skript läuft nicht: ' + f.message); }

if (fehler.length) { console.error('kern/ ist nicht rein:\n' + fehler.join('\n')); process.exit(1); }
console.log(`kern/ ist rein: ${reihe.length} Dateien (${reihe.join(', ')}), nur eigene Importe, kein DOM, kein Node, als ein Skript lauffähig (${Math.round(einSkript.length / 1024)} kB)`);
