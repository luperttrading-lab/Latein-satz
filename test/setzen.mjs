// Setzt die flachen Testseiten selbst (eigener Fülltext, eigene Zeichnungen) und speichert sie als PNG.
// Aufruf: node test/setzen.mjs   →  test/aus/seiten/<name>.png
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const hier = path.dirname(fileURLToPath(import.meta.url));
const ziel = path.join(hier, 'aus', 'seiten');
mkdirSync(ziel, { recursive: true });

export const SEITE_B = 1600, SEITE_H = 2240;

// Fülltext aus Silben, fester Zufall: kein fremder Inhalt.
function zufall(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const SILBEN = ('ta re mi lo qua tem po rum is que ad ver sus pro fec to mil es dux ca stra por tam ne gle ' +
  'xit vi am lon gam per ag ros ur be col le flu men sil va no cte di em pri mum se cun dum gra vi ter ' +
  'bel lum pa cem ar ma con si li um pe ti vit de di tra xit ce pit fu git ma net ho stes so ci os').split(' ');
function wort(r) {
  const n = 1 + Math.floor(r() * 3.2);
  let w = '';
  for (let i = 0; i < n; i++) w += SILBEN[Math.floor(r() * SILBEN.length)];
  return w;
}
function satz(r, gross = true) {
  const n = 5 + Math.floor(r() * 9);
  const ws = [];
  for (let i = 0; i < n; i++) ws.push(wort(r));
  if (gross) ws[0] = ws[0][0].toUpperCase() + ws[0].slice(1);
  if (r() < 0.25) { const k = 1 + Math.floor(r() * (n - 1)); ws[k] = ws[k][0].toUpperCase() + ws[k].slice(1); }
  if (n > 7 && r() < 0.6) ws[2 + Math.floor(r() * 3)] += ',';
  return ws.join(' ') + (r() < 0.12 ? '?' : '.');
}
function absatz(r, saetze) {
  const s = [];
  for (let i = 0; i < saetze; i++) s.push(satz(r));
  return s.join(' ');
}

const KOPF = `<!doctype html><html lang="la"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${SEITE_B}px;height:${SEITE_H}px;overflow:hidden}
body{background:#f1ede2;color:#2a2622;font-family:'Liberation Serif',serif;font-size:38px;line-height:52px;position:relative;hyphens:none}
.rand{position:absolute;left:150px;right:130px;top:130px;bottom:130px}
h1{font-family:'Liberation Sans',sans-serif;font-size:50px;line-height:64px;color:#a83a3a;font-weight:bold}
.vor{font-family:'Liberation Sans',sans-serif;font-size:32px;line-height:46px;color:#3a3a3a}
.block{text-align:justify}
.flat{text-align:left}
.seitenzahl{position:absolute;right:130px;bottom:60px;font-family:'Liberation Sans',sans-serif;font-size:30px;line-height:36px}
.band{position:absolute;left:0;top:50px;height:44px;width:760px;background:linear-gradient(90deg,#c9cfdf 0 28%,#d9b55a 28% 88%,#c9d3cf 88%)}
</style></head><body>`;

function bildSvg(b, h, art) {
  // gezeichnetes „Foto“: Himmel, Hügel, Sonne oder Schachbrett mit Kreis – dunkle und farbige Flächen
  if (art === 'landschaft') return `<svg width="${b}" height="${h}" viewBox="0 0 400 260" preserveAspectRatio="none">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27456e"/><stop offset="1" stop-color="#d8b98a"/></linearGradient></defs>
    <rect width="400" height="260" fill="url(#g)"/><circle cx="300" cy="70" r="34" fill="#f3dc9a"/>
    <path d="M0 190 Q90 110 180 180 T400 150 V260 H0Z" fill="#3d5a36"/><path d="M0 220 Q120 170 240 225 T400 200 V260 H0Z" fill="#1f2f1c"/></svg>`;
  return `<svg width="${b}" height="${h}" viewBox="0 0 300 300" preserveAspectRatio="none">
    <rect width="300" height="300" fill="#5b3a2a"/><circle cx="150" cy="150" r="118" fill="#b88a4a"/>
    <circle cx="150" cy="150" r="96" fill="#8a6230"/><path d="M110 200 L150 80 L190 200 Z" fill="#d7b77a"/></svg>`;
}

const seiten = {
  // 1) wie das Lehrbuch: Überschrift, Vorspann, Blocksatz mit Zeilenzählern
  einspaltig() {
    const r = zufall(11);
    let z = '';
    for (let i = 3; i <= 18; i += 3) z += `<div style="position:absolute;left:104px;top:${470 + 52 * (i - 1) + 12}px;font:22px/28px 'Liberation Sans',sans-serif;color:#777">${i}</div>`;
    return KOPF + `<div class="band"></div><div class="rand" style="top:170px">
      <h1>Portam neglexit dux?</h1><div style="height:36px"></div>
      <p class="vor">${absatz(r, 3)}</p><div style="height:42px"></div>
      <p class="block" style="height:${52 * 18}px;overflow:hidden">${absatz(r, 30)}</p>
      <div style="height:60px"></div><p class="vor">${absatz(r, 2)}</p>
      <div style="height:30px"></div><p class="block">${absatz(r, 5)}</p>
      </div>${z}<div class="seitenzahl">18</div></body></html>`;
  },
  // 2) zwei Spalten, Raster der Spalten gegeneinander versetzt
  zweispaltig() {
    const r = zufall(23);
    return KOPF + `<div class="rand"><h1>Castra et flumen</h1><div style="height:30px"></div>
      <div style="display:flex;gap:70px;font-size:30px;line-height:42px">
        <div style="flex:1" class="block"><p>${absatz(r, 14)}</p><p style="margin-top:20px">${absatz(r, 16)}</p></div>
        <div style="flex:1;padding-top:17px" class="block"><p>${absatz(r, 9)}</p>
          <h1 style="font-size:34px;line-height:60px;margin-top:14px">Secundum</h1><p>${absatz(r, 19)}</p></div>
      </div></div><div class="seitenzahl">42</div></body></html>`;
  },
  // 3) Text mit Bildern, farbigem Kasten und Bildunterschrift
  bilder() {
    const r = zufall(37);
    return KOPF + `<div class="rand"><h1>Silva nocte</h1><div style="height:26px"></div>
      <div style="float:right;margin:8px 0 18px 40px;width:560px">${bildSvg(560, 380, 'landschaft')}
        <div class="vor" style="font-size:24px;line-height:32px;margin-top:6px">${satz(r)}</div></div>
      <p class="block">${absatz(r, 12)}</p>
      <div style="clear:both;height:34px"></div>
      <div style="background:#dfe7d2;border:3px solid #7d9a62;padding:24px 30px" class="vor">${absatz(r, 4)}</div>
      <div style="height:34px"></div>
      <div style="float:left;margin:8px 44px 10px 0">${bildSvg(360, 360, 'muenze')}</div>
      <p class="block">${absatz(r, 14)}</p>
      </div><div class="seitenzahl">7</div></body></html>`;
  },
  // 4) wenig Text: Titel und ein kurzes Gedicht im Flattersatz
  wenig() {
    const r = zufall(51);
    let verse = '';
    for (let i = 0; i < 9; i++) { const n = 3 + Math.floor(r() * 4); const w = []; for (let k = 0; k < n; k++) w.push(wort(r)); w[0] = w[0][0].toUpperCase() + w[0].slice(1); verse += w.join(' ') + (i % 3 === 2 ? '.' : ',') + '<br>' + (i % 3 === 2 ? '<span style="display:block;height:30px"></span>' : ''); }
    return KOPF + `<div class="rand" style="top:420px;left:330px"><h1 style="color:#2a2622">Carmen breve</h1><div style="height:70px"></div>
      <p class="flat" style="font-style:italic;font-size:42px;line-height:60px">${verse}</p>
      <div style="height:90px"></div><p class="vor">${satz(r)}</p></div></body></html>`;
  },
  // 5) Flattersatz ohne Serifen, Absätze mit Abstand und Einzug
  flatter() {
    const r = zufall(64);
    let abs = '';
    for (let i = 0; i < 7; i++) abs += `<p class="flat" style="text-indent:${i % 2 ? 60 : 0}px;margin-bottom:${i % 3 === 1 ? 46 : 24}px">${absatz(r, 3 + (i % 3))}</p>`;
    return KOPF + `<div class="rand" style="font-family:'Liberation Sans',sans-serif;font-size:34px;line-height:50px">
      <h1>Consilium sociorum</h1><div style="height:34px"></div>${abs}</div><div class="seitenzahl">103</div></body></html>`;
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // Playwright ist auf dem Rechner allgemein eingerichtet; require findet es dort, import nicht.
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: SEITE_B, height: SEITE_H }, deviceScaleFactor: 1 });
  for (const [name, bau] of Object.entries(seiten)) {
    await page.setContent(bau());
    await page.screenshot({ path: path.join(ziel, name + '.png') });
    console.log('gesetzt:', name);
  }
  await browser.close();
}
