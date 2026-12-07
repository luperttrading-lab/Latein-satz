// Testfälle: welche Seite, welche Fläche, welche Kamera, welches Licht. f in Pixeln (0,74 × lange Kante ≈ Handy, 26 mm).
const B = 1512, H = 2016, F = 0.74 * H;
const B2 = 3024, H2 = 4032, F2 = 0.74 * H2; // volle Handyauflösung, nötig für kleine Schrift
const grad = Math.PI / 180;
const warm = { richtung: [0.35, -0.25, 1], umgebung: 0.35, farbe: [1, 0.96, 0.87], abfall: { mitte: [0.7, 0.3], staerke: 0.25 } };

export const faelle = [
  { name: 'buch-einspaltig', seite: 'einspaltig', breite: B, hoehe: H, f: F, saat: 1,
    flaeche: { art: 'buch', tiefe: 0.10, laenge: 0.16, durchhang: 0.03, falz: 'links' },
    kamera: { nick: 18 * grad, gier: 6 * grad, roll: -2 * grad, abstand: 1.35 },
    licht: { ...warm, schatten: [{ mitte: [0.15, 0.95], radius: [0.35, 0.22], weich: 0.5, staerke: 0.35 }] } },
  { name: 'buch-rechts-steil', seite: 'einspaltig', breite: B, hoehe: H, f: F, saat: 2,
    flaeche: { art: 'buch', tiefe: 0.14, laenge: 0.12, durchhang: 0.05, falz: 'rechts' },
    kamera: { nick: 28 * grad, gier: -9 * grad, roll: 3 * grad, abstand: 1.45 },
    licht: { ...warm, richtung: [-0.5, -0.1, 1] } },
  { name: 'kegel-zweispaltig', seite: 'zweispaltig', breite: B2, hoehe: H2, f: F2, saat: 3,
    flaeche: { art: 'kegel', spitze: [-0.05, 5], staerke: 9, breite: 0.05 },
    kamera: { nick: 14 * grad, gier: 4 * grad, roll: 1.5 * grad, abstand: 1.4 },
    licht: { ...warm, schatten: [{ mitte: [0.9, 0.1], radius: [0.3, 0.2], weich: 0.6, staerke: 0.3 }] } },
  { name: 'schief-bilder', seite: 'bilder', breite: B, hoehe: H, f: F, saat: 4,
    flaeche: { art: 'buch', tiefe: 0.09, laenge: 0.2, durchhang: 0.02, falz: 'links', schief: 4 * grad },
    kamera: { nick: 22 * grad, gier: -5 * grad, roll: -4 * grad, abstand: 1.4 },
    licht: { ...warm, richtung: [0.1, -0.5, 1] } },
  { name: 'welle-flatter', seite: 'flatter', breite: B, hoehe: H, f: F, saat: 5,
    flaeche: { art: 'welle', hub: 0.035, wellen: 1.1, phase: 0.35, bogen: 0.05, beulen: 0.003 },
    kamera: { nick: 10 * grad, gier: 12 * grad, roll: 2 * grad, abstand: 1.4 },
    licht: { ...warm, schatten: [{ mitte: [0.5, 1.0], radius: [0.6, 0.25], weich: 0.5, staerke: 0.4 }] } },
  { name: 'buch-wenig', seite: 'wenig', breite: B, hoehe: H, f: F, saat: 6,
    flaeche: { art: 'buch', tiefe: 0.10, laenge: 0.15, durchhang: 0.03, falz: 'links' },
    kamera: { nick: 20 * grad, gier: 5 * grad, roll: 2 * grad, abstand: 1.4 },
    licht: warm },
  { name: 'flach-schraeg', seite: 'zweispaltig', breite: B2, hoehe: H2, f: F2, saat: 7,
    flaeche: { art: 'flach' },
    kamera: { nick: 25 * grad, gier: 15 * grad, roll: 5 * grad, abstand: 1.55 },
    licht: warm },
  // wie das echte Foto des Nutzers: nah dran, Seitenränder außerhalb, aus einem größeren Foto herausgeschnitten.
  // Der Löser erfährt weder die Brennweite noch, wo die Bildmitte des ganzen Fotos lag.
  { name: 'nah-beschnitten', seite: 'einspaltig', breite: 1369, hoehe: 1375, f: F, saat: 8, hauptpunkt: [60, 240], ohneBrennweite: true,
    flaeche: { art: 'kegel', spitze: [-0.08, -3.5], staerke: 7, breite: 0.07 },
    kamera: { nick: 16 * grad, gier: 5 * grad, roll: -1 * grad, abstand: 1.15, blick: [0.5, 0.62] },
    licht: { ...warm, schatten: [{ mitte: [0.0, 0.5], radius: [0.25, 0.6], weich: 0.7, staerke: 0.45 }] } },
  // schlechtes Foto: unscharf, verrauscht, stark komprimiert
  { name: 'unscharf-verrauscht', seite: 'einspaltig', breite: B, hoehe: H, f: F, saat: 9, unschaerfe: 1.5, rauschen: 6, jpeg: 55,
    flaeche: { art: 'buch', tiefe: 0.11, laenge: 0.15, durchhang: 0.03, falz: 'links' },
    kamera: { nick: 15 * grad, gier: -4 * grad, roll: 2 * grad, abstand: 1.3 },
    licht: { ...warm, umgebung: 0.25 } },
  // Handykamera schärft nach: helle Säume um die Buchstaben (prüft den Lichtausgleich zwischen den Zeilen)
  { name: 'nachgeschaerft', seite: 'einspaltig', breite: B, hoehe: H, f: F, saat: 12, unschaerfe: 1.0, schaerfen: { staerke: 1.5, radius: 2 },
    flaeche: { art: 'buch', tiefe: 0.1, laenge: 0.16, durchhang: 0.03, falz: 'links' },
    kamera: { nick: 14 * grad, gier: -3 * grad, roll: 1 * grad, abstand: 1.3 },
    licht: { ...warm } },
  // Buch auf dunklem, gewebtem Stoff, viel Untergrund im Bild: der Stoff darf nicht als Text zählen.
  // Achtung: Dieser künstliche Stoff löst den Fehler des echten Fotos (Scheinzeilen im Stoff, Tisch bleibt im Bild)
  // nicht aus, auch nicht im alten Stand. Der Fall sichert nur ab, dass viel dunkler Untergrund nichts verdirbt.
  { name: 'stoff-dunkel', seite: 'einspaltig', breite: B, hoehe: H, f: F, saat: 13, tisch: [20, 20, 23], tischMuster: true,
    flaeche: { art: 'buch', tiefe: 0.09, laenge: 0.16, durchhang: 0.03, falz: 'links' },
    kamera: { nick: 20 * grad, gier: 4 * grad, roll: -2 * grad, abstand: 1.75 },
    licht: { ...warm } },
  // harter Schlagschatten quer über den Text
  { name: 'harter-schatten', seite: 'flatter', breite: B, hoehe: H, f: F, saat: 10,
    flaeche: { art: 'buch', tiefe: 0.08, laenge: 0.18, durchhang: 0.02, falz: 'rechts' },
    kamera: { nick: 17 * grad, gier: 3 * grad, roll: -3 * grad, abstand: 1.3 },
    licht: { ...warm, schatten: [{ mitte: [0.2, 0.45], radius: [0.45, 0.3], weich: 0.12, staerke: 0.5 }] } },
  // Foto ohne Fotodaten und mit anderer Brennweite als ein Handy-Weitwinkel (Zoom 1,6-fach, weiter weg)
  { name: 'ohne-fotodaten', seite: 'bilder', breite: B, hoehe: H, f: 1.6 * F, saat: 11, ohneBrennweite: true,
    flaeche: { art: 'buch', tiefe: 0.10, laenge: 0.16, durchhang: 0.03, falz: 'links' },
    kamera: { nick: 20 * grad, gier: 7 * grad, roll: 2 * grad, abstand: 2.1 },
    licht: warm },
];
