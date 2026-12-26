# PinPoint

Geographie-Spiel für 1–8 Spieler: Setz deinen Pin auf der Karte – wer näher dran ist, gewinnt die Runde.

**Spielen:** https://albinreiter-cpu.github.io/PinPoint/

- Funktioniert offline (PWA): einmal öffnen, danach auch ohne Internet. Am Handy über „Zum Startbildschirm hinzufügen“ installierbar.
- Einzelspieler mit Punkten (max. 1000 pro Runde) und lokalen Highscores.
- 2 Spieler auf einem Gerät: abwechselnd verdeckt tippen, danach Auflösung. Wer näher dran ist, gewinnt die Runde; am Ende zählen die Rundensiege.

## Spielmodi

Regionen: **Welt, Europa, Afrika, Asien, Australien & Ozeanien, Mittel- & Südamerika, USA**. Gesucht werden
**Hauptstädte**, **Länder** (in den USA: **Bundesstaaten**), beides **gemischt**, **Skigebiete** oder
**Sehenswürdigkeiten** (inkl. historischer Orte und Naturwunder). Skigebiete gibt es nur in Regionen mit genug Zielen
(Welt, Europa, Asien, USA).

- Länder und Bundesstaaten: Pin im Gebiet = 0 km und volle Punkte, sonst zählt die Distanz zur Grenze.
- Hauptstädte, Skigebiete und Sehenswürdigkeiten: Distanz zum Ort, plus **200 Bonuspunkte**, wenn der Pin im richtigen Land bzw. Bundesstaat liegt.
- Zu Mittel- & Südamerika zählen auch Mexiko und die Karibik.
- Die Weltkarte ist auf 11° Ost zentriert, damit Ozeanien zusammenhängt. Liegen Pin und Ziel trotzdem auf beiden Seiten des Kartenrands, dreht sich die Karte bei der Auflösung, sodass die Linie den kürzeren Weg zeigt.

| Schwierigkeit | Ziele | Grenzen | Zeit |
| --- | --- | --- | --- |
| Leicht | nur die bekanntesten (nach Einwohnern) | sichtbar | ohne Limit |
| Mittel | alle | sichtbar | ohne Limit |
| Schwer | alle | nur Küsten | 15 Sekunden pro Zug |

Highscores (Einzelspieler) werden pro Region, Kategorie und Schwierigkeit lokal gespeichert.

## Training

Unter **Training** auf der Startseite lernst du die Karte ohne Punkte und Zeitlimit, in jeder Region:

- **Entdecken:** Auf ein Land (in den USA auf einen Bundesstaat) tippen und den Namen sehen.
- **Karte füllen:** Alle Länder der Region suchen, Richtige werden grün. Der Zwischenstand bleibt gespeichert.
- **Umgekehrt raten:** Ein Land leuchtet auf, du wählst den Namen oder die Hauptstadt aus vier Antworten.
- **Fehler wiederholen:** Übt gezielt, was du nicht gewusst hast. Nach zwei richtigen Antworten in Folge gilt ein Ort als gelernt.

Gemerkt werden Fehler aus dem Training, aus Einzelspielen und aus Online-Spielen (nur die eigenen), lokal auf dem Gerät.
Ein Land gilt als Fehler, wenn der Pin nicht darin liegt, alle anderen Ziele ab 300 km Abstand.

## Online spielen

Unter „Spieler“ **2–8 Spieler (online)** wählen und ein Spiel erstellen, dann QR-Code, Raumcode oder Link teilen. Alle
sehen dieselben Ziele und setzen gleichzeitig ihren Pin; aufgedeckt wird, sobald alle fertig sind.

- **Duell (2 Spieler):** Es zählen die Rundensiege.
- **Party (3 bis 8 Spieler):** Es zählen die Punkte, mit Rangliste.

Nach der Partie führt **Revanche** alle zurück in die Lobby desselben Raums. Wer ihn erstellt hat, kann dort die
Einstellungen ändern und startet die nächste Partie; solange können auch neue Mitspieler einsteigen.

Wer kurz die Verbindung verliert oder die App schließt, kann ins laufende Spiel zurück. Eine Party wartet 20 Sekunden auf
Spieler, die offline sind, und spielt dann ohne sie weiter; versäumte Runden zählen 0 Punkte. Ein Duell wartet.

Die Räume liegen in einer Firebase Realtime Database (Spark-Tarif), die Anmeldung ist anonym. Zum Einrichten:

1. Realtime Database anlegen und unter *Authentication → Sign-in method* **Anonymous** aktivieren.
2. Inhalt von `database.rules.json` unter *Realtime Database → Rules* einfügen und veröffentlichen.
   Das ist nach jeder Änderung an dieser Datei nötig, und zwar vor dem Deployment der App.
3. Die `firebaseConfig` der Web-App (inklusive `databaseURL`) in `src/lib/online/config.ts` eintragen. Ohne sie ist der
   Online-Modus ausgeblendet.

Räume verfallen nach 24 Stunden. Gelöscht werden sie, wenn der Ersteller als Letzter geht oder später ein neues Duell anlegt.

## Entwicklung

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Unit-Tests
npm run check    # Typprüfung
npm run build    # Produktions-Build nach dist/
npm run emulators   # lokaler Firebase-Emulator (braucht Java 25)
npm run dev:online  # Entwicklungsserver gegen den Emulator
npm run test:rules  # Tests der Datenbank-Regeln (startet den Emulator selbst)
npm run data     # Kartendaten neu aus Natural Earth erzeugen
```

Skigebiete und Sehenswürdigkeiten sind von Hand gepflegt in `src/data/places.json` (Name, Land, Koordinaten, Bekanntheit 1–3).

Technik: Vite, Svelte 5, TypeScript, D3-geo, vite-plugin-pwa. Karten- und Städtedaten stammen von [Natural Earth](https://www.naturalearthdata.com/) (Public Domain) und liegen gebündelt in `src/data/`.

Regionen, Kategorien und Schwierigkeiten stehen in `src/lib/modes.ts`. Ziele sind Punkte (Städte) oder Gebiete (`area`); Städte können über `bonusArea` Bonuspunkte für das richtige Land vergeben.

## Deployment

Jeder Push auf `main` baut die App und veröffentlicht sie über GitHub Actions auf GitHub Pages (Einstellung: *Settings → Pages → Source: GitHub Actions*).
