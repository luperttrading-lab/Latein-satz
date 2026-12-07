// Rechnet im Hintergrund, damit die Seite bedienbar bleibt. So bindet auch eine andere App den Kern ein.
import { entzerre } from './kern/entzerren.js';

self.onmessage = (e) => {
  const { w, h, puffer, opt } = e.data, t0 = performance.now();
  try {
    const erg = entzerre({ w, h, data: new Uint8ClampedArray(puffer) }, opt || {});
    const aus = erg.bild.data.buffer;
    self.postMessage({ ok: true, w: erg.bild.w, h: erg.bild.h, puffer: aus, diag: erg.diag, ms: performance.now() - t0 }, [aus]);
  } catch (f) {
    self.postMessage({ ok: false, fehler: String(f && f.message || f), ms: performance.now() - t0 });
  }
};
