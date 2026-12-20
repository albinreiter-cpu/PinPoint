# PinPoint

Geographie-Spiel für 1–2 Spieler: Setz deinen Pin auf der Karte – wer näher dran ist, gewinnt die Runde.

**Spielen:** https://albinreiter-cpu.github.io/PinPoint/

- Funktioniert offline (PWA): einmal öffnen, danach auch ohne Internet. Am Handy über „Zum Startbildschirm hinzufügen“ installierbar.
- Einzelspieler mit Punkten (max. 1000 pro Runde) und lokalen Highscores.
- 2 Spieler auf einem Gerät: abwechselnd verdeckt tippen, danach Auflösung. Wer näher dran ist, gewinnt die Runde; am Ende zählen die Rundensiege.

## Spielmodi

Regionen: **Welt, Europa, Afrika, Asien, Australien & Ozeanien, USA**. Gesucht werden
**Hauptstädte**, **Länder** (in den USA: **Bundesstaaten**), beides **gemischt**, **Skigebiete** oder
**Sehenswürdigkeiten** (inkl. historischer Orte und Naturwunder). Skigebiete gibt es nur in Regionen mit genug Zielen
(Welt, Europa, Asien, USA).

- Länder und Bundesstaaten: Pin im Gebiet = 0 km und volle Punkte, sonst zählt die Distanz zur Grenze.
- Hauptstädte, Skigebiete und Sehenswürdigkeiten: Distanz zum Ort, plus **200 Bonuspunkte**, wenn der Pin im richtigen Land bzw. Bundesstaat liegt.
- Die Weltkarte ist auf 11° Ost zentriert, damit Ozeanien zusammenhängt. Liegen Pin und Ziel trotzdem auf beiden Seiten des Kartenrands, dreht sich die Karte bei der Auflösung, sodass die Linie den kürzeren Weg zeigt.

| Schwierigkeit | Ziele | Grenzen | Zeit |
| --- | --- | --- | --- |
| Leicht | nur die bekanntesten (nach Einwohnern) | sichtbar | ohne Limit |
| Mittel | alle | sichtbar | ohne Limit |
| Schwer | alle | nur Küsten | 15 Sekunden pro Zug |

Highscores (Einzelspieler) werden pro Region, Kategorie und Schwierigkeit lokal gespeichert.

Geplant: Online-Duell mit Raumcode.

## Entwicklung

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Unit-Tests
npm run check    # Typprüfung
npm run build    # Produktions-Build nach dist/
npm run data     # Kartendaten neu aus Natural Earth erzeugen
```

Skigebiete und Sehenswürdigkeiten sind von Hand gepflegt in `src/data/places.json` (Name, Land, Koordinaten, Bekanntheit 1–3).

Technik: Vite, Svelte 5, TypeScript, D3-geo, vite-plugin-pwa. Karten- und Städtedaten stammen von [Natural Earth](https://www.naturalearthdata.com/) (Public Domain) und liegen gebündelt in `src/data/`.

Regionen, Kategorien und Schwierigkeiten stehen in `src/lib/modes.ts`. Ziele sind Punkte (Städte) oder Gebiete (`area`); Städte können über `bonusArea` Bonuspunkte für das richtige Land vergeben.

## Deployment

Jeder Push auf `main` baut die App und veröffentlicht sie über GitHub Actions auf GitHub Pages (Einstellung: *Settings → Pages → Source: GitHub Actions*).
