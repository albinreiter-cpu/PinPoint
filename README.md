# PinPoint

Geographie-Spiel für 1–2 Spieler: Setz deinen Pin auf der Karte – wer näher dran ist, gewinnt die Runde.

**Spielen:** https://albinreiter-cpu.github.io/PinPoint/

- Funktioniert offline (PWA): einmal öffnen, danach auch ohne Internet. Am Handy über „Zum Startbildschirm hinzufügen“ installierbar.
- Einzelspieler mit Punkten (max. 1000 pro Runde) und lokalen Highscores.
- 2 Spieler auf einem Gerät: abwechselnd verdeckt tippen, danach Auflösung. Wer näher dran ist, gewinnt die Runde; am Ende zählen die Rundensiege.

## Spielmodi

| Modus | Status |
| --- | --- |
| Hauptstädte international | ✅ |
| Länder international (Pin im Land = 0 km) | geplant |
| USA: Bundesstaaten & Hauptstädte | geplant |
| Europa, Afrika, Asien, Australien & Ozeanien | geplant |
| Online-Duell mit Raumcode | geplant |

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

Neue Spielmodi werden in `src/lib/modes.ts` eingetragen: ein Modus liefert eine Liste von Zielen (`targets`). Gebiets-Ziele setzen `areaId` und werden mit 0 km gewertet, wenn der Pin im Gebiet liegt.

## Deployment

Jeder Push auf `main` baut die App und veröffentlicht sie über GitHub Actions auf GitHub Pages (Einstellung: *Settings → Pages → Source: GitHub Actions*).
