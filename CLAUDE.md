# Latein-satz: Scan-App für Buchseiten

Handy-App: Foto einer gewölbten Buchseite rein, gerade und gleichmäßig ausgeleuchtete Seite raus. Der Rechenkern
(`kern/`, `scan.js`) steckt in der Übersetzungs-App „Latein Satz für Satz“ (Repo `luperttrading-lab/latein-seneca`).
Unter https://luperttrading-lab.github.io/Latein-satz/ (GitHub Pages, Hauptzweig) liegt deren Offline-Fassung:
`index.html`, `sw.js`, `manifest.webmanifest` und die Symbole sind Erzeugnisse aus latein-seneca – dort ändern,
bauen, testen und hierher kopieren, nie hier von Hand.

- Vor jeder Arbeit `README.md` lesen: Stand, Messwerte, Sackgassen und Bauplan stehen dort. Nach jedem Arbeitsschritt
  dort nachtragen, was gilt.
- Das Repo ist öffentlich. Fotos von Buchseiten und daraus gerechnete Bilder nie committen, auch nicht als Testdaten.
  Lehrbuchtexte nur verschlüsselt: `lektionen.enc.json` (erzeugt mit `tools/lektionen_rueber.mjs` in latein-seneca,
  Ablauf „Lektionen rüber“ in dessen CLAUDE.md). Nie Klartext von Lektionen hierher.
- Reihenfolge: erst der Rechenkern ohne Handeingriff, mit Messwerten gegen bekannte Wahrheit, dann die Oberfläche.
  Vor großen Schritten das Go des Nutzers abwarten und die Kosten nennen.
- Tests dürfen nicht dieselbe Annahme treffen wie der geprüfte Code: Testverbiegungen aus einem anderen Modell
  erzeugen als dem, das der Löser anpasst.
- Hintergrund-Aufträge (geplante Aufgabe „Latein: Hintergrund-Aufträge“, feste Arbeitssitzung mit diesem Repo als
  Quelle): Ablauf steht in der CLAUDE.md von latein-seneca. Dabei wird nur `lektionen.enc.json` geändert und direkt auf
  `main` gepusht; README dafür weder lesen noch nachtragen, kein Go abwarten.
- Farben: Papier- und Druckfarben belassen, Licht nur angleichen. Kein Weißziehen als Standard.
- Oberfläche zuerst fürs Handy auslegen.
- Jede genannte Internetadresse als klickbaren Markdown-Link ausgeben.
