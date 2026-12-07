// scan.js – Buchseite aus einem Foto begradigen und gleichmäßig ausleuchten.
// ERZEUGT von tools/baue_scan.mjs aus kern/ und tools/scan-huelle.js (Repo luperttrading-lab/Latein-satz).
// Nicht von Hand ändern, sondern dort ändern und neu bauen.
//
//   const blob = await Scan.begradige(datei);        // datei: File oder Blob (JPEG, PNG, auch aus der Zwischenablage)
//   Scan.letzte                                      // Diagnose des letzten Laufs: Zeiten, Zeilen, Brennweite
//
// begradige() wirft, wenn keine Seite erkannt wird (zu wenig Text) oder das Zeitlimit abläuft. Die aufrufende App
// nimmt dann das Foto unverändert. Gerechnet wird in einem Web Worker (blob:-URL); wo das nicht geht, im Hauptfaden.
(function (wurzel) {
  'use strict';

  // Der ganze Rechenkern in einer Funktion ohne Bezug nach außen: so läuft er hier und, über toString(), im Worker.
  function kern() {
    'use strict';
/*KERN*/
    return entzerre;
  }

  function imArbeiter(kern) {
    const entzerre = kern();
    self.onmessage = (e) => {
      const { w, h, puffer, opt } = e.data, t0 = Date.now();
      try {
        const erg = entzerre({ w, h, data: new Uint8ClampedArray(puffer) }, opt || {}), aus = erg.bild.data.buffer;
        self.postMessage({ ok: true, w: erg.bild.w, h: erg.bild.h, puffer: aus, diag: erg.diag, ms: Date.now() - t0 }, [aus]);
      } catch (f) { self.postMessage({ ok: false, fehler: String(f && f.message || f), ms: Date.now() - t0 }); }
    };
  }

  let ohneArbeiter = false;
  function rechne(w, h, puffer, opt, zeitlimit) {
    const imHauptfaden = () => new Promise((gut, schlecht) => setTimeout(() => {
      const t0 = Date.now();
      try { const erg = kern()({ w, h, data: new Uint8ClampedArray(puffer) }, opt); gut({ ok: true, w: erg.bild.w, h: erg.bild.h, puffer: erg.bild.data.buffer, diag: erg.diag, ms: Date.now() - t0, hauptfaden: true }); }
      catch (f) { schlecht(f); }
    }, 30));
    if (ohneArbeiter || typeof Worker === 'undefined') return imHauptfaden();
    let arbeiter, adresse;
    try {
      adresse = URL.createObjectURL(new Blob(['(' + imArbeiter.toString() + ')(' + kern.toString() + ')'], { type: 'text/javascript' }));
      arbeiter = new Worker(adresse);
    } catch (f) { ohneArbeiter = true; if (adresse) URL.revokeObjectURL(adresse); return imHauptfaden(); }
    return new Promise((gut, schlecht) => {
      let gestartet = false;
      const ende = () => { clearTimeout(uhr); arbeiter.terminate(); URL.revokeObjectURL(adresse); };
      const uhr = setTimeout(() => { ende(); schlecht(new Error('Begradigen hat zu lange gedauert.')); }, zeitlimit);
      arbeiter.onmessage = (n) => { gestartet = true; ende(); n.data.ok ? gut(n.data) : schlecht(new Error(n.data.fehler)); };
      // Worker startet nicht (z. B. von der Seite verboten): einmal im Hauptfaden rechnen und es sich merken
      arbeiter.onerror = (f) => { ende(); if (gestartet) return schlecht(new Error(f.message || 'Fehler im Worker')); ohneArbeiter = true; imHauptfaden().then(gut, schlecht); };
      // Kopie schicken, damit der Puffer für den Notweg im Hauptfaden erhalten bleibt
      arbeiter.postMessage({ w, h, puffer, opt });
    });
  }

  // Brennweite aus den Fotodaten eines JPEG: FocalLengthIn35mmFilm (Exif 0xA405). null, wenn nicht vorhanden.
  async function liesBrennweite35(datei) {
    const b = new DataView(await datei.slice(0, 262144).arrayBuffer());
    if (b.byteLength < 4 || b.getUint16(0) !== 0xFFD8) return null;
    let p = 2;
    while (p + 4 <= b.byteLength) {
      const marke = b.getUint16(p), laenge = b.getUint16(p + 2);
      if ((marke & 0xFF00) !== 0xFF00 || marke === 0xFFDA) return null;
      if (marke === 0xFFE1 && p + 10 <= b.byteLength && b.getUint32(p + 4) === 0x45786966) { // "Exif"
        const t = p + 10, ende = Math.min(b.byteLength, p + 2 + laenge);
        if (t + 8 > ende) return null;
        const klein = b.getUint16(t) === 0x4949;
        const u16 = (o) => b.getUint16(o, klein), u32 = (o) => b.getUint32(o, klein);
        const suche = (ifd, kennung) => {
          if (ifd + 2 > ende) return null;
          const n = u16(ifd);
          for (let i = 0; i < n; i++) { const e = ifd + 2 + 12 * i; if (e + 12 > ende) return null; if (u16(e) === kennung) return e; }
          return null;
        };
        const zeiger = suche(t + u32(t + 4), 0x8769);
        if (zeiger === null) return null;
        const e = suche(t + u32(zeiger + 8), 0xA405);
        if (e === null) return null;
        const f = u16(e + 2) === 4 ? u32(e + 8) : u16(e + 8);
        return f > 0 && f < 2000 ? f : null;
      }
      p += 2 + laenge;
    }
    return null;
  }

  async function ladeBild(datei) {
    if (typeof createImageBitmap === 'function') {
      try { return await createImageBitmap(datei, { imageOrientation: 'from-image' }); } catch (f) { /* ältere Browser: nächster Weg */ }
      try { return await createImageBitmap(datei); } catch (f) { /* nächster Weg */ }
    }
    const adresse = URL.createObjectURL(datei);
    try {
      const bild = new Image();
      await new Promise((gut, schlecht) => { bild.onload = gut; bild.onerror = () => schlecht(new Error('Das Bild lässt sich nicht lesen.')); bild.src = adresse; });
      return bild;
    } finally { URL.revokeObjectURL(adresse); }
  }

  /**
   * @param datei  File oder Blob mit einem Foto
   * @param opt    kante: längste Kante, mit der gerechnet wird (Vorgabe 2016); qualitaet: JPEG 0..1 (0,9);
   *               zeitlimit in ms (60000); brennweite35: Kleinbild-Brennweite, falls die App sie schon kennt
   * @returns Blob (image/jpeg) der begradigten Seite
   */
  async function begradige(datei, opt = {}) {
    const t0 = Date.now();
    const [quelle, f35] = await Promise.all([ladeBild(datei), opt.brennweite35 ? opt.brennweite35 : liesBrennweite35(datei).catch(() => null)]);
    const bw = quelle.width || quelle.naturalWidth, bh = quelle.height || quelle.naturalHeight;
    const m = Math.min(1, (opt.kante || 2016) / Math.max(bw, bh)), w = Math.round(bw * m), h = Math.round(bh * m);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(quelle, 0, 0, w, h);
    if (quelle.close) quelle.close();
    const daten = g.getImageData(0, 0, w, h);
    c.width = c.height = 0;
    // Die Kleinbild-Brennweite gilt für das volle Sensorbild. Nur bei 4:3 ist das Foto sicher unbeschnitten.
    const vierDrei = Math.abs(Math.max(w, h) / Math.min(w, h) - 4 / 3) < 0.02;
    const brennweite = f35 && vierDrei ? f35 / 43.27 * Math.hypot(w, h) : undefined;
    const antwort = await rechne(w, h, daten.data.buffer, brennweite ? { brennweite } : {}, opt.zeitlimit || 60000);
    const c2 = document.createElement('canvas'); c2.width = antwort.w; c2.height = antwort.h;
    c2.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(antwort.puffer), antwort.w, antwort.h), 0, 0);
    const blob = await new Promise((gut, schlecht) => c2.toBlob(b => b ? gut(b) : schlecht(new Error('Das Ergebnis lässt sich nicht speichern.')), 'image/jpeg', opt.qualitaet || 0.9));
    c2.width = c2.height = 0;
    Scan.letzte = {
      eingabe: [bw, bh], gerechnet: [w, h], ausgabe: [antwort.w, antwort.h], brennweite35: f35 || null, brennweiteBenutzt: !!brennweite,
      msRechnen: antwort.ms, msGesamt: Date.now() - t0, imWorker: !antwort.hauptfaden, diag: antwort.diag,
    };
    return blob;
  }

  const Scan = { begradige, liesBrennweite35, kern, letzte: null, version: '/*VERSION*/' };
  wurzel.Scan = Scan;
})(typeof self !== 'undefined' ? self : this);
