# PinPoint

Geographie-Spiel für 1–2 Spieler: Setz deinen Pin auf der Karte – wer näher dran ist, gewinnt die Runde.

**Spielen:** https://albinreiter-cpu.github.io/PinPoint/

- Funktioniert offline (PWA): einmal öffnen, danach auch ohne Internet. Am Handy über „Zum Startbildschirm hinzufügen“ installierbar.
- Einzelspieler mit Punkten (max. 1000 pro Runde) und lokalen Highscores.
- 2 Spieler auf einem Gerät: abwechselnd verdeckt tippen, danach Auflösung. Wer näher dran ist, gewinnt die Runde; am Ende zählen die Rundensiege.

## Spielmodi

Regionen: **Welt, Europa, Afrika, Asien, Australien & Ozeanien, USA**. Gesucht werden jeweils
**Hauptstädte**, **Länder** (in den USA: **Bundesstaaten**) oder beides **gemischt**.

- Länder und Bundesstaaten: Pin im Gebiet = 0 km und volle Punkte, sonst zählt die Distanz zur Grenze.
- Hauptstädte: Distanz zur Stadt, plus **200 Bonuspunkte**, wenn der Pin im richtigen Land bzw. Bundesstaat liegt.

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

Technik: Vite, Svelte 5, TypeScript, D3-geo, vite-plugin-pwa. Karten- und Städtedaten stammen von [Natural Earth](https://www.naturalearthdata.com/) (Public Domain) und liegen gebündelt in `src/data/`.

Regionen, Kategorien und Schwierigkeiten stehen in `src/lib/modes.ts`. Ziele sind Punkte (Städte) oder Gebiete (`area`); Städte können über `bonusArea` Bonuspunkte für das richtige Land vergeben.

## Deployment

Jeder Push auf `main` baut die App und veröffentlicht sie über GitHub Actions auf GitHub Pages (Einstellung: *Settings → Pages → Source: GitHub Actions*).
