# Buchseite aus Handyfoto entzerren („wie gescannt“)

Die App läuft unter [luperttrading-lab.github.io/Latein-satz](https://luperttrading-lab.github.io/Latein-satz/)
(GitHub Pages, Hauptzweig). Der Nutzer hat dieses Repo am 07.12.2026 eigens dafür angelegt; die Probe entstand
vorher in `fragen-allgemein`.

**Dieses Repo ist öffentlich.** Fotos von Buchseiten und daraus gerechnete Bilder sind fremder Inhalt und kommen
nicht ins Repo, auch nicht als Testdaten. Der Nutzer lädt sein Foto in der Sitzung hoch; Testbilder im Repo nur aus
selbst gesetzten Seiten (`test/setzen.mjs` erzeugt sie, gespeichert werden sie nicht).

## Unter der Pages-Adresse: Offline-App „Latein Satz für Satz“ (seit 07.12.2026, jetzt Version 3.5)

Entscheidung des Nutzers am 07.12.2026: Die Wurzel dieses Repos trägt die Offline-Fassung der Übersetzungs-App
„Latein Satz für Satz“ – Lektionen aus der claude.ai-Fassung einfügen und ohne Netz Satz für Satz übersetzen. Gebaut wird
sie **nicht hier**, sondern im Repo `luperttrading-lab/latein-seneca` (`node tools/baue_artefakt.mjs` → `artefakt/offline/`,
Tests dort, `tests/webapp_rundgang.mjs`). Hierher kopiert werden nur die Erzeugnisse: `index.html` (alles eingebettet,
nicht von Hand ändern), `manifest.webmanifest`, `sw.js` (Cache `latein-satz-app`, räumt nur eigene Caches) und die
drei Symbole (seit 3.5 eigene: blau mit gelbem L). Seit 3.6 liegt hier auch `lektionen.enc.json`: die Lektionen
des Nutzers, mit seinem Passwort verschlüsselt (AES-GCM-256, Schlüssel aus PBKDF2-SHA-256 mit 600 000 Runden); die
Offline-App holt und entschlüsselt sie. Klartext von Lehrbuchtexten kommt nie hierher (in `.gitignore` ausdrücklich erlaubt). Der Scanner selbst steckt in der claude.ai-Fassung; ohne Claude
nimmt die Offline-App keine Fotos an. `zeit.html` und der Rechenkern bleiben unverändert hier.
Stand Offline-App: 3.17 (nur claude.ai-Fassung geändert: Löschknöpfe und Liste „In der Web App“; 3.16: gleich heißt jetzt: gleicher Titel und gleiche Buchstaben; `lektionen.enc.json`: Einträge tragen ab jetzt eine Marke der Seite, eine erneut abgeschickte Seite ersetzt den alten Eintrag; der verwaiste Eintrag von Lektion 18 aus dem ersten Auftrag ist entfernt; 3.15: dieselbe Seite aus zwei Aufträgen erscheint nur einmal, ein Doppel auf dem Gerät wird beim Holen aufgeräumt, entfernte Lektionen kommen beim Öffnen nicht zurück, „Entfernte wieder holen“; 3.14: Anleitung bei leerer Bibliothek nennt den Hintergrund-Weg, alte Hol-Meldung bleibt nach dem Entfernen nicht stehen, Lösch-Knöpfe nach dem ersten Tipp rot; 3.13: nur claude.ai-Fassung: Hintergrund-Anstoß über die feste Arbeitssitzung; 3.12: Lektionen aus Hintergrund-Aufträgen kommen von selbst: Eine Claude-Code-Sitzung analysiert die in claude.ai abgeschickte Seite und legt sie verschlüsselt in `lektionen.enc.json`; neue Einträge tragen einen Umschlag `kiv`/`k` – Passwort → Zufallsschlüssel → Lektion; 3.11: nur claude.ai-Fassung: unterbrochene Analyse geht beim Öffnen von selbst weiter; 3.10: Änderungen nur in der Werkstatt der claude.ai-Fassung: gespeichertes Foto neu erkennen samt Begradigen, Seite verwerfen, Bildschirm wach während der Analyse; 3.9: Schritte übersetzen nicht mehr vorab).

## Stand 07.12.2026 (abends): Rechenkern steht, Oberfläche fehlt

Der Rechenkern in `kern/` (JavaScript ohne fremde Pakete, läuft in Node und unverändert im Browser) entzerrt ohne
jeden Handeingriff. Gemessen an dreizehn selbst erzeugten Testfotos mit bekannter Wahrheit und an zwei echten Fotos.
`index.html` ist seit Version 3.4 die Offline-App (siehe oben); `zeit.html` misst die Rechenzeit auf dem Gerät. Der Kern liegt seit
07.12. auf dem Hauptzweig. Nächster Schritt: Einbau in die Übersetzungs-App (siehe „Einbau in eine andere App“).

Ergebnisseite mit Bildern: siehe Abschnitt „Ergebnisseiten“ unten.

## Ziel

Handy-App: Foto einer gewölbten Buchseite aufnehmen, heraus kommt die Seite gerade und gleichmäßig ausgeleuchtet.
Vorgabe des Nutzers (07.12.): Papier- und Druckfarben belassen, Licht nur angleichen, wo es erkennbar vom Licht kommt.
Kein Weißziehen als Standard. Die App rechnet im Browser (Fotos bleiben auf dem Gerät).

## Aufbau des Rechenkerns (`kern/`)

Aufruf: `entzerre(bild, { brennweite })` aus `kern/entzerren.js`; `bild = {w, h, data}` (RGBA wie `ImageData`),
`brennweite` in Pixeln, wenn die Fotodaten sie hergeben. Ergebnis: `bild` (fertig), `karte` (Ausgabepixel → Fotopixel),
`diag` (gefundene Zeilen, Ränder, Blöcke, Zeiten).

| Datei | Aufgabe |
|---|---|
| `zeilen.js` | Tinte vom Papier trennen, Flächen zu Zeilen ketten, je Zeile Grundlinie, Mittellänge (x-Höhe), Anfang, Ende. Flächen werden in Streifen gemessen, so zählen auch zusammengelaufene Wörter (kleine, unscharfe Schrift). Buchstabengröße wird örtlich geschätzt. |
| `modell.js` | Lochkamera + Zylinder. Profil über den Neigungswinkel θ(Bogenlänge), 11 Stützstellen, also dehnungsfrei. Sehstrahl-Schnitt per Newton. Levenberg-Marquardt mit Huber-Gewichten. |
| `anpassen.js` | Ausgleichsrechnung in Stufen: eben → Wölbung grob → fein → mit Rändern und Zeilenabstand. 15 Unbekannte (3 Drehwinkel, Verdrehung Zeile gegen Zylinder, 11 Profilwerte), wahlweise die Brennweite. |
| `fein.js` | Örtliche Feinkorrektur: Restabweichung der Grundlinien und Ränder als geglättetes Feld (fängt Kegelform, Wellen). |
| `licht.js` | Papierhelligkeit je Farbkanal als glattes Feld schätzen und herausteilen. Papierwert = dichteste Häufung der schriftfreien Pixel, Felder neben Schrift zählen weniger. Bilder und farbige Kästen sind durch scharfe Kanten vom Papier getrennt und behalten ihre Farbe. |
| `entzerren.js` | Der ganze Weg, Zuschnitt auf das Blatt, Abtastung des Originals in einem einzigen Schritt (bikubisch). |

Was die Rechnung als Wissen über eine Druckseite benutzt (und wie stark es wirkt, Fehler in Seitenpixeln bei
1600 px Seitenbreite, Fall `buch-einspaltig`):

1. Grundlinien sind gerade und waagerecht. 2. Die Mittellänge ist in einer Schrift überall gleich groß (gibt die
   Kippung nach hinten). Nur mit 1 und 2: Fehler 3,5 px.
3. Zeilenanfänge (im Blocksatz auch Zeilenenden) einer Spalte stehen senkrecht übereinander. 4. In einem Absatz ist
   der Zeilenabstand gleich. Mit 3 und 4: Fehler 0,4 px.

3 und 4 gelten nicht überall, deshalb werden sie erst nach einer ersten Lösung gesucht (Ränder per Mehrheits-Gerade,
Blöcke als Läufe gleichen Abstands) und robust gewichtet. Zeilen, die am Fotorand abgeschnitten sind, zählen nicht
als Rand.

## Einbau in eine andere App

Die Übersetzungs-App „Latein Satz für Satz“ (Repo `luperttrading-lab/latein-seneca`, dort `UEBERGABE.md`) will den
Kern in ihren Schritt „Neue Seite“ einbauen. Dafür gilt:

- **Fertig zum Einbinden: `scan.js`** (77 kB, ein gewöhnliches Skript, kein Modul, kein Nachladen, kein `eval`).
  `const blob = await Scan.begradige(datei)` nimmt ein `File` oder `Blob` (JPEG, PNG, auch aus der Zwischenablage)
  und gibt die begradigte Seite als JPEG-Blob zurück. Es liest die Brennweite aus den Fotodaten (nur bei 4:3),
  rechnet im Web Worker über eine `blob:`-Adresse und weicht in den Hauptfaden aus, wenn Worker verboten sind.
  `Scan.letzte` enthält die Diagnose des letzten Laufs. Gebaut mit `node tools/baue_scan.mjs` aus `kern/` und
  `tools/scan-huelle.js`; `npm test` bricht ab, wenn `scan.js` nicht zum Kern passt. `node test/scan-browser.mjs`
  prüft es im Browser unter strenger Inhaltsrichtlinie (mit Fotodaten, eingefügtes PNG, Worker verboten, leeres
  Blatt). Nach jeder Änderung am Kern: neu bauen und die Datei in der anderen App ersetzen.
- Wer den Kern direkt nimmt: `entzerre(bild, opt)` aus `kern/entzerren.js`. `bild = {w, h, data}` mit RGBA wie `ImageData`.
  `opt.brennweite` in Pixeln, wenn die Fotodaten sie hergeben, sonst weglassen. Ergebnis `{bild, karte, diag}`,
  `bild` wieder `{w, h, data}`.
- Wirft `Error('Zu wenig Text gefunden …')`, wenn weniger als drei Zeilen erkannt werden. Die aufrufende App nimmt
  dann das Foto unverändert.
- `kern/` hat nur eigene Importe (`./x.js`), kein DOM, kein Node, und lässt sich zu einem Skript zusammenziehen
  (Importzeilen streichen, `export` entfernen, Reihenfolge: modell, bild, anpassen, zeilen, fein, licht, entzerren;
  63 kB). `node test/kern-rein.mjs` prüft genau das und läuft bei `npm test` mit.
- Rechenzeit im Browser, gemessen am 07.12.2026 mit `zeit.html` in Chromium auf dem Entwicklungsrechner, im Worker,
  je drei Läufe: 1512 × 2016 Pixel 2,8–3,1 s (davon Modell 1,4 s, Licht 0,8 s, Zeilen 0,3 s, Abtasten 0,2 s);
  3024 × 4032 Pixel 6,4–7,4 s. In Node dieselben Fotos 2,0 s und 5,5 s. Auf dem iPhone noch nicht gemessen:
  [zeit.html](https://luperttrading-lab.github.io/Latein-satz/zeit.html) dort öffnen, Foto wählen, Zeiten ablesen.
- Fotos vor dem Rechnen nicht beschneiden und die Brennweite mitgeben (siehe „Grenzen“), sonst 1,6–2 % Fehler im
  Seitenverhältnis.

## Messung gegen bekannte Wahrheit (`node test/setzen.mjs`, dann `npm test`)

`test/verbiegen.mjs` fotografiert selbst gesetzte Seiten als gewölbtes Blatt und liefert je Kamerapixel die wahre
Seitenkoordinate. Es ist absichtlich ein anderes Modell als der Löser: Höhenprofil z(x) mit e-Funktion (Buchfalz)
oder Welle, Kegel über eine Kurve auf der Einheitskugel, schräg gelegter Zylinder, leichte Beulen; vorwärts
gerechnet über ein Dreiecksnetz. Dazu Lampenlicht mit Farbstich, Schatten, Unschärfe, Nachschärfung, Rauschen, JPEG.
Fehler = Abweichung der entzerrten Seite von der wahren Seite nach bester Ähnlichkeitsabbildung (Verschieben, Drehen,
ein Maßstab), in Prozent der Seitenbreite.

| Fall | Zeilen | Text: rms | Text: größter | ganzes Blatt: größter | Seitenverhältnis | Papierhelligkeit Foto → Ergebnis | Zeilenhof |
|---|---|---|---|---|---|---|---|
| buch-einspaltig | 29 | 0,044 % | 0,13 % | 0,51 % | −0,02 % | 168–234 → 230–235 | +0,4 % |
| buch-rechts-steil (Falz rechts, 28° gekippt) | 28 | 0,054 % | 0,20 % | 1,34 % | −0,09 % | 192–233 → 229–234 | +0,3 % |
| kegel-zweispaltig (12 MP) | 89 | 0,035 % | 0,10 % | 0,15 % | −0,03 % | 196–232 → 228–232 | 0,0 % |
| schief-bilder (Bilder, Kasten, 4° schief) | 33 | 0,069 % | 0,18 % | 0,40 % | −0,15 % | 206–233 → 229–234 | +0,1 % |
| welle-flatter (Flattersatz, Beulen) | 22 | 0,075 % | 0,22 % | 0,26 % | −0,05 % | 179–230 → 226–230 | +0,1 % |
| buch-wenig (Gedicht, 11 Zeilen) | 11 | 0,063 % | 0,15 % | 1,23 % | −0,20 % | 210–234 → 231–235 | 0,0 % |
| flach-schraeg (eben, 12 MP) | 85 | 0,045 % | 0,13 % | 0,37 % | −0,08 % | 211–233 → 230–234 | 0,0 % |
| unscharf-verrauscht | 29 | 0,023 % | 0,12 % | 0,58 % | +0,02 % | 197–236 → 228–238 | +0,4 % |
| nachgeschaerft (Handy schärft nach) | 28 | 0,034 % | 0,11 % | 0,36 % | 0,00 % | 202–235 → 228–238 | −0,7 % |
| stoff-dunkel (dunkler gewebter Stoff, viel Untergrund) | 50 | 0,038 % | 0,09 % | 0,64 % | +0,05 % | 203–234 → 230–235 | +0,3 % |
| harter-schatten | 22 | 0,029 % | 0,08 % | 0,19 % | +0,02 % | 159–235 → 229–237 | 0,0 % |
| ohne-fotodaten (Brennweite unbekannt, 1,6-fach) | 35 | 0,050 % | 0,15 % | 0,46 % | −0,02 % | 200–234 → 230–235 | +0,1 % |
| nah-beschnitten (Ausschnitt, Kamera unbekannt) | 23 | 0,284 % | 0,51 % | 0,80 % | −1,60 % | 159–233 → 229–234 | +0,3 % |

Zeilenhof = Papier zwischen den Zeilen gegen leeres Papier im Ergebnis (0 = gleich hell). Die Messung gibt
zusätzlich aus, wie viel Prozent des Ergebnisbilds nicht Seite sind (Spalte Tisch).

Bei bekannter Kamera liegt der Fehler im Textbereich bei 0,02–0,08 % der Seitenbreite (0,3–0,9 Ausgabepixel), der
größte bei 0,22 %. Außerhalb des Textes ist die Seite nur fortgesetzt, dort bis 1,3 %. `npm test` bricht ab, wenn
ein Fall über 0,12 % (beschnitten: 0,4 %) kommt oder der Zeilenhof über 1,5 %. Rechenzeit in Node: 1–3 s bei 3 MP, 4–6 s bei 12 MP.

Zusatzprobe (liegt nicht im Repo, weil echter Buchinhalt): das entzerrte echte Foto als flache Seite neu verbogen
und zurückgerechnet. Buchprofil 0,18 % rms (größter 0,49 %), Kegel 0,05 %, beschnitten ohne Kameradaten 0,39 %.

### Das echte Foto (Lateinbuch S. 18, hochgeladen als 1369 × 1375 ohne Brennweite)

| Merkmal | Probe von Hand (README alt) | Rechenkern ohne Handeingriff |
|---|---|---|
| Zeilenabstand lateinischer Block (18 Zeilen) | 97,9 px ± 0,5 bei doppeltem Maßstab | 49,0 px, einzelne Abstände 48,6–50,2 |
| linker Textrand | innerhalb 5 px (doppelter Maßstab) | innerhalb 2 px (eine Zeile 5 px) |
| Grundlinie, Streuung | 0,8 px (doppelter Maßstab) | 0,1–0,6 px je Zeile |
| Breite „templ“ (16 Stellen), unabhängige Probe | Streuung 0,9 % | Streuung 0,9–1,2 % (`test/musterwort.mjs`) |
| Papier im Textblock gegen leeres Papier | nicht gemessen | +1,1 % (Mittel), +0,5 % (Median) |

Die Breitenprobe hat selbst etwa 0,9 % Messrauschen, sie unterscheidet die Varianten nicht mehr.

### Zweites echtes Foto (ganze Seite 18, 1512 × 2016, schräg, dunkler Stoff, starkes Lichtgefälle)

32 Zeilen, linker Rand über 28 Zeilen, Blöcke von 18 und 6 Zeilen, Brennweite geschätzt 1238 px, 3,1 s.
Zeilenabstand im lateinischen Block 50,4 px (einzeln 49,8–51,0), linker Rand bei 25 Zeilen innerhalb 1 px,
Grundlinien-Streuung 0,1–0,8 px.

**Vergleich beider Fotos derselben Seite (einzige Prüfung an echten Fotos ohne Wahrheit, die bisher etwas fand):**

| Größe, in Einheiten des lateinischen Zeilenabstands | Foto 1 (Ausschnitt) | Foto 2 (ganze Seite) |
|---|---|---|
| Zeilenabstand des deutschen Vorspanns | 0,893 | 0,841 |
| Abstand Überschrift bis erste lateinische Zeile | 5,50 | 5,17 |
| Breite der zweiten lateinischen Zeile | 25,97 | 25,54 |
| Zeilenabstand des deutschen Absatzes unten | nicht im Bild | 0,873 |

Die Breiten stimmen auf 1,6 % (bekannte Unsicherheit des Seitenverhältnisses). Der Bereich über dem lateinischen
Block ist aber 6 % unterschiedlich hoch. In Foto 2 ist „Tempel von Jerusalem“ unten 1,4 % breiter als oben, der
Zeilenabstand derselben Schrift unten aber 3,8 % größer: Indiz, dass der obere Bereich in Foto 2 etwa 4 % zu flach
herauskommt (setzt gleichen Satz beider deutschen Absätze voraus). Eine vorgegebene Brennweite (1200–1700) ändert
daran wenig. Vermutete Ursache: Nur Blöcke ab fünf Zeilen legen die Höhe fest; darüber und darunter trägt allein
das Kameramodell, und die Seite ist wohl auch längs gebogen, was das Zylindermodell nicht kennt. Die künstlichen
Fotos zeigen diesen Fehler nicht (dort eine Schrift, reine Zylinder- und Kegelflächen).

## Grenzen, die gemessen sind

- **Höhe außerhalb des großen Textblocks: etwa 4 % unsicher** (siehe Vergleich oben). Für Texterkennung unerheblich,
  für maßgetreue Scans der größte offene Punkt. Ansätze: Zeilenabstand auch kurzer Absätze nutzen, gleiche Schrift
  über Absätze hinweg erkennen und koppeln, Biegung längs zulassen.
- **Zeilennummern am Rand können angeschnitten werden**, wenn das Foto dort knapp endet (Foto 2 links).

- **Beschnittene Fotos und Fotos ohne Fotodaten.** Die Brennweite schätzt der Kern selbst, wenn die Seite sie
  festlegt (senkrechter Rand plus zweiter Rand oder Block von mindestens 10 Zeilen): `ohne-fotodaten` trifft sie auf
  1 %. Die Bildmitte des ursprünglichen Fotos lässt sich nicht schätzen. Folge beim Ausschnitt: Seitenverhältnis
  1,6–2 % falsch, Fehler 0,3–0,4 % statt 0,05 %. Sichtbar ist das nicht, messbar schon. Abhilfe: das unbeschnittene
  Foto nehmen. Am echten Foto spricht die Rechnung selbst dafür, dass es der obere Teil eines 1512 × 2016-Fotos ist:
  mit Brennweite 1492 und Bildmitte (684, 1008) fallen die Restkosten von 1489 auf 452.
- **Falsche Brennweite** (±20–25 %) kostet 0,3–0,75 % Fehler und bis 3 % Seitenverhältnis. Deshalb in der App die
  Brennweite aus den Fotodaten lesen (EXIF `FocalLengthIn35mmFilm`: f = F35 / 43,27 × Bilddiagonale in Pixeln; nur
  verwenden, wenn das Bild noch 4:3 ist, sonst gilt die Kamera als unbekannt).
- **Kleine Schrift braucht Auflösung.** Zweispaltige Seite mit 30-px-Schrift: bei 3 MP reicht es nicht (Mittellänge
  8 px), bei 12 MP problemlos. Der Zeilenfinder arbeitet mit höchstens 2000 px langer Kante.
- **Harte Schlagschatten** werden gemildert, ein schwacher Ring bleibt. Ist die Schattenkante scharf wie eine
  Bildkante, bleibt der Schatten stehen (das Lichtfeld überspringt scharfe Kanten absichtlich).
- **Zuschnitt.** Vorgabe ist Text plus 8 Zeilenhöhen, eingezogen auf das Foto und auf das Blatt (Tisch weg). Bei
  wenig Text ist das nicht die ganze Seite, ein Kopfband ganz am Blattrand über Tisch kann wegfallen. Die Oberfläche
  braucht deshalb einen Regler oder Griffe für den Zuschnitt.
- **Nicht getestet:** Doppelseite (Nachbarseite mit Text im Bild), Handschrift, Tabellen, Formelsatz, Seiten ohne
  Fließtext, sehr starke Wölbung mit verdecktem Falz, Objektivverzeichnung.

## Sackgassen und Lehren

- Dunkler gewebter Stoff unter dem Buch: Nach der Helligkeitsnormierung sieht das Gewebe wie Schrift aus, am
  zweiten echten Foto entstanden neun Scheinzeilen. Weil Text nie abgeschnitten wird, blieb der Tisch im Bild.
  Jetzt verwirft der Zeilenfinder Zeilen, deren Untergrund unter 35 % der Papierhelligkeit liegt, und der Zuschnitt
  richtet sich nur nach Text auf der Papierfläche. Der künstliche Fall `stoff-dunkel` löst den Fehler nicht aus
  (auch im alten Stand nicht); geprüft ist die Korrektur nur am echten Foto. Ein heller gemusterter Tisch würde
  vom Helligkeitskriterium nicht erfasst, dort hilft nur die zweite Regel.

- Papierhelligkeit als Maximum je Feld: Handys schärfen nach und hellen das Papier neben den Buchstaben auf. Das
  Maximum greift genau diese Säume, die Textblöcke kamen 5–7 % zu dunkel heraus (graue Höfe). Die künstlichen Fotos
  hatten keine Nachschärfung, deshalb fiel es erst am echten Foto auf. Seitdem gibt es den Fall `nachgeschaerft`
  und die Messgröße Zeilenhof. Lehre: jedes neue echte Foto ansehen, nicht nur die Tabelle.

- Ganze Buchstaben als Messpunkte: bei kleiner Schrift laufen sie zu Wörtern zusammen, dann fehlen Punkte.
  Geholfen hat die Messung in Streifen.
- Ein fester Maßstab für die Buchstabengröße: bei schräger Sicht fällt die ferne, kleinere Schrift heraus.
  Geholfen hat der örtliche Maßstab.
- Bildmitte mitschätzen (`hauptpunktFrei`): bei ebener Seite grundsätzlich unbestimmt, im Test bis 7,8 % Fehler.
- Brennweite immer mitschätzen, auch ohne Ränder: `buch-rechts-steil` läuft auf die doppelte Brennweite und 6 %
  Fehler. Deshalb nur, wenn Ränder und Zeilenabstand sie festlegen.
- Zeilen, die am Fotorand enden, als rechten Textrand nehmen: täuscht einen senkrechten Rand vor, Lösung kippt.
- Aus der Probe: `page-dewarp` allein reicht nicht (Kippung bleibt, Lösung streut). Papiermaske über ein glattes
  Polynom verliert schattige Ecken, frei wachsend läuft sie in dunkle Gegenstände. Fünf Runden gingen ins
  Weißziehen; mit „Papierfarbe belassen“ entfällt das.

## Plan

1. ~~Rechenkern ohne Handeingriff, in JavaScript.~~ erledigt 07.12.
2. ~~Prüfen mit selbst erzeugten Testfällen aus einem anderen Modell.~~ erledigt 07.12.
3. Offen, Entscheidung des Nutzers: Die Übergabe der Übersetzungs-App empfiehlt, den Kern dort einzubauen statt
   hier eine eigene Oberfläche zu bauen. Falls doch hier: Handy-Oberfläche in `index.html`: Foto aufnehmen oder wählen, Brennweite aus den Fotodaten lesen, rechnen
   (in einem Web Worker, damit die Seite bedienbar bleibt), Ergebnis zeigen, Zuschnitt nachstellen, speichern und
   teilen. Zuerst fürs Handy, Skill „app-update-iphone“ für die Auslieferung.
4. Echte Fotos nachziehen, sobald der Nutzer welche hat: Doppelseite, Schatten, Unschärfe. Offene Idee für
   beschnittene Fotos: Bildmitte nicht frei schätzen, sondern wenige Annahmen durchprobieren und die Restkosten
   vergleichen.

## Ergebnisseiten

- Rechenkern und Messwerte, 07.12.2026: [Scan-App Rechenkern Messwerte](https://claude.ai/artifact/DG6usfApCWfQPYzoqf7p8m)
  (privat, enthält das Foto der Buchseite).
- Probe von Hand, 07.12.2026: [Seite 18 als Scan](https://claude.ai/artifact/LNrsEVvLb4fm4XaXPkVbuB).

## Die Probe von Hand (`probe/`, Python, nicht aufgeräumt)

Vorläufer vom 07.12.2026 an einer einzigen Seite, mit `page-dewarp` als Grobentzerrung und von Hand gesetzten
Bereichen (Zuschnitt, Blöcke, Spalten). Nur noch zum Nachschlagen; der Rechenkern ersetzt sie.
