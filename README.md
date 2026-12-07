# Buchseite aus Handyfoto entzerren („wie gescannt“)

Die App läuft unter [luperttrading-lab.github.io/Latein-satz](https://luperttrading-lab.github.io/Latein-satz/)
(GitHub Pages, Hauptzweig). Der Nutzer hat dieses Repo am 07.12.2026 eigens dafür angelegt; die Probe entstand
vorher in `fragen-allgemein`.

Stand 07.12.2026: Probe an einer einzigen Seite (Lateinbuch S. 18, Foto 1512 × 2016). Ergebnis und Messwerte:
[Seite 18 als Scan](https://claude.ai/artifact/LNrsEVvLb4fm4XaXPkVbuB) (privat, nur für den Nutzer sichtbar).

**Dieses Repo ist öffentlich.** Fotos von Buchseiten und daraus gerechnete Bilder sind fremder Inhalt und kommen
nicht ins Repo, auch nicht als Testdaten. Der Nutzer lädt sein Foto in der Sitzung hoch; Testbilder im Repo nur aus
selbst gesetzten Seiten.

## Ziel

Handy-App: Foto einer gewölbten Buchseite aufnehmen, heraus kommt die Seite gerade und gleichmäßig ausgeleuchtet.
Vorgabe des Nutzers (07.12.): Papier- und Druckfarben belassen, Licht nur angleichen, wo es erkennbar vom Licht kommt.
Kein Weißziehen als Standard.

## Was die Probe macht (`probe/`, Python, nicht aufgeräumt, Pfade fest verdrahtet)

Arbeitsordner beim Lauf: ein Ordner mit `dw/seite.jpg` (Foto) und `code/` (die Skripte); `s1`, `s1b`, `s2` laufen aus
dem Arbeitsordner, alle anderen aus `code/`.

1. `s1.py`, `s1b.py` – Grobentzerrung mit dem Paket `page-dewarp` (Zylindermodell: Kameralage, zwei
   Wölbungsparameter, je Textzeile eine Höhe; hier 545 Unbekannte aus 507 Punkten auf 30 Zeilen). Ausgabe in Farbe,
   doppelter Maßstab, Fläche nach links und rechts erweitert.
2. `lines2.py` – Textzeilen messen: Grundlinie je Zeile (Unterkanten der Buchstaben, robust), linker Anfang, x-Höhe.
3. `s2.py` – Kippung nach hinten: Zeilenindex i = (A·v + B)/(1 + h·v) aus einem Block mit gleichem Zeilenabstand,
   linker Rand senkrecht, glatte Feinkorrektur der Grundlinien. Die Kippung ist aus waagerechten Zeilen allein nicht
   bestimmbar, deshalb die Zusatzannahme „gleicher Zeilenabstand im Block“.
4. `s3.py` (zweimal) – örtliche Feinkorrektur: gemessene Restabweichung der Grundlinien, kerngeglättet.
   Alle Stufen werden zu einer einzigen Abtastung des Originals verkettet (kein doppeltes Interpolieren).
5. `s5.py` – Papierhelligkeit schätzen: Schließen entfernt Text, Polynom 4. Grades je Farbkanal auf der Papiermaske,
   örtliche Verfeinerung, dunkle Gegenstände (Münze) und Kopfband geschützt.
6. `s6.py` – Ausgabe „Weiß“ (Papier auf Reinweiß). `s7.py` – Ausgabe „Papierfarbe“ (nur Licht angeglichen).
7. `check.py`, `templ.py` – Nachmessung; `templ.py` ist die unabhängige Probe (Breite des Wortteils „templ“ an
   16 Stellen), sie geht nicht in die Korrektur ein.

## Gemessen (Ausgabebild, doppelter Maßstab)

| Merkmal | nach Stufe 1 | Ergebnis |
|---|---|---|
| Zeilenabstand lateinischer Block (18 Zeilen) | 91,9 bis 104,5 px | 97,9 px ± 0,5 |
| linker Textrand (30 Zeilen) | wandert um 52 px | innerhalb 5 px |
| Grundlinie, Streuung der Unterkanten | Bauch bis 7 px | 0,8 px |
| Breite „templ“ (16 Stellen) | Trend 6 % | Streuung 0,9 % |
| Papierhelligkeit (Ausgabe Papierfarbe) | 79 bis 220 | 205,0 bis 205,7 |

## Von Hand eingestellt – das muss eine App selbst finden

- Zuschnitt (`s5.py`: 600 3500 440 4030) und die weggelassene angeschnittene Zeile (600 2430 3982).
- Welche Zeilen einen Block bilden (`blocks` in `s2.py`, `s3.py`).
- Spaltenbereiche für die Zeilenmessung und die Grenze neben der Münze (`check.py`, `lines2.py`).
- Rahmen des Musterworts in `templ.py`.

## Sackgassen und Lehren

- `page-dewarp` allein reicht nicht: Kippung bleibt (Zeilenabstand wächst um 14 %), Ränder laufen schräg; die
  Lösung streut von Lauf zu Lauf (Seitenbreite 1,30 gegen 1,50).
- Papiermaske nur über ein glattes Polynom: schattige Ecken fallen heraus. Maske frei wachsen lassen: sie läuft in
  die Münze. Geholfen hat, dunkle Gegenstände vorab festzuhalten.
- Fünf Nachbesserungsrunden gingen ins Weißziehen. Mit der Vorgabe „Papierfarbe belassen“ ist dieser Teil unkritisch.
- Seitenverhältnis ohne Brennweite auf etwa 2 % unsicher; in der App die Brennweite aus den Fotodaten nehmen.

## Plan für die App

1. Rechenkern ohne Handeingriff. Empfehlung: gleich in JavaScript (läuft in Node zum Testen und unverändert im
   Browser), eigenes Zylindermodell mit Ausgleichsrechnung statt `page-dewarp`.
2. Prüfen mit selbst erzeugten Testfällen, weil nur ein echtes Foto vorliegt: die geglättete Seite und frei
   gesetzte Seiten (zwei Spalten, Bilder, wenig Text) mit bekannter Wölbung, Kippung und Beleuchtung neu verbiegen
   und die Rückrechnung gegen die bekannte Wahrheit messen. Die Verbiegung muss aus einem anderen Modell kommen als
   der Löser (z. B. Kettenlinie oder Spline statt kubischem Profil), sonst bestätigt der Test nur die eigene Annahme.
3. Erst danach die Handy-Oberfläche in `index.html` (zuerst fürs Handy, Skill „app-update-iphone“ für die
   Auslieferung). `index.html` ist bisher ein leerer Platzhalter.
4. Echte Fotos für Unschärfe, Rauschen und Schatten nachziehen, sobald der Nutzer welche hat.

Entschieden vom Nutzer am 07.12.2026: Die App rechnet im Browser (kostenlos über GitHub Pages, Fotos bleiben auf
dem Gerät), gebaut wird in einer frischen Sitzung. Es gibt bisher nur ein echtes Foto, deshalb zuerst Schritt 2.
