// Baut scan.js: der ganze Rechenkern als EIN gewöhnliches Skript (kein Modul, kein Nachladen) mit der Hülle
// Scan.begradige(datei) → JPEG-Blob. Gedacht zum Einbau in andere Apps, z. B. „Latein Satz für Satz“.
// Aufruf: node tools/baue_scan.mjs        (danach: node test/scan-browser.mjs)
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), kern = path.join(wurzel, 'kern');
const quelle = {}, braucht = {};
for (const d of readdirSync(kern).filter(d => d.endsWith('.js'))) {
  quelle[d] = readFileSync(path.join(kern, d), 'utf8');
  braucht[d] = [...quelle[d].matchAll(/^\s*import\b.*?from\s+['"]\.\/(.+?)['"]/gm)].map(m => m[1]);
}
const reihe = [], besuche = (d) => { if (reihe.includes(d)) return; braucht[d].forEach(besuche); reihe.push(d); };
Object.keys(quelle).sort().forEach(besuche);
const einSkript = reihe.map(d => `// ───── kern/${d}\n` + quelle[d].replace(/^\s*import\b.*$/gm, '').replace(/^export\s+/gm, '')).join('\n');
const huelle = readFileSync(path.join(wurzel, 'tools', 'scan-huelle.js'), 'utf8');
const version = JSON.parse(readFileSync(path.join(wurzel, 'package.json'), 'utf8')).version;
const aus = huelle.replace('/*KERN*/', () => einSkript.split('\n').map(z => z ? '    ' + z : z).join('\n')).replace('/*VERSION*/', version);
if (aus === huelle) throw new Error('Platzhalter in tools/scan-huelle.js nicht gefunden');
if (process.argv.includes('--pruefen')) { // Wächter: scan.js im Repo muss zum Kern passen
  let alt = ''; try { alt = readFileSync(path.join(wurzel, 'scan.js'), 'utf8'); } catch (f) { /* fehlt */ }
  if (alt !== aus) { console.error('scan.js ist veraltet: node tools/baue_scan.mjs'); process.exit(1); }
  console.log('scan.js passt zum Kern'); process.exit(0);
}
writeFileSync(path.join(wurzel, 'scan.js'), aus);
console.log(`scan.js geschrieben: ${Math.round(aus.length / 1024)} kB, Kern aus ${reihe.join(', ')}, Version ${version}`);
