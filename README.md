# 🌻 Hofglück

Ein gemütliches Farmspiel im Browser – inspiriert von FarmVille, aber **ohne lange Wartezeiten**.
Alles wächst und entsteht in Sekunden bis wenigen Minuten echter Spielzeit, so dass man einfach durchspielen kann.

Läuft auf Handy, Tablet und PC – keine Installation, keine Anmeldung.

## Spielen

- **Tippen / Wischen** über reife Felder erntet sie.
- **🌱 Säen**: Pflanze wählen, dann über Wiese oder leere Felder wischen.
- **🛒 Bauen**: Produktionsgebäude, Tiergehege, Obstbäume, Deko, Wege und Landerweiterungen.
- **📋 Aufträge**: Waren an das Dorf liefern – die beste Quelle für Münzen und XP.
- **⭐ Ziele**: Eine Questreihe (über 300 Ziele) und Erfolge mit Edelsteinen.
- **Kamera**: Mit einem Finger ziehen, mit zwei Fingern (oder Mausrad) zoomen.

Weitere Funktionen:
- 🎁 Tagesbonus (7-Tage-Serie) und 🎡 Glücksrad
- 🐕 Haustiere (Hund, Katze, Gans) und eine Bäuerin, die über den Hof läuft
- 🌦️ Wetter (Regen lässt Pflanzen schneller wachsen, danach Regenbogen) und Tag-Nacht-Zyklus
- ❄️ Jahreszeiten nach echtem Datum und Events: Weihnachtsmarkt, Osterfest, Pfälzer Weinfest
- 🏪 Hofladen als Mini-Spiel (ab Level 6): Regale befüllen, Kundschaft abkassieren, Personal einstellen, Laden ausbauen, Stammkunden gewinnen
- 🚶 Betriebsgelände als kleines Tycoon-Spiel (Mühle, Bäckerei, Hühnerstall): Spielfigur per Joystick steuern, ernten, zu Maschinen tragen, Lieferwagen beladen; Bauplätze für Mitarbeiter, Maschinen, Förderbänder
- 🏭 Betriebe mit Lieferkette (übrige Gebäude) für jedes Gebäude und Gehege: vier eigene Arbeitsstationen (z. B. Nester absuchen → Eier prüfen → Kartons packen → ausliefern), erst alles von Hand, dann Personal, Maschinen, Vorarbeiterin und automatische Lieferkette
- ⏱️ Countdowns auf dem Hof und eine einblendbare ⭐ Favoritenleiste
- 🎣 Angeln am See, 🐴 Lieferkutsche, 🧩 Sammlungen, 📸 Fotomodus, 🏡 eigener Hofname
- ☁️ Cloud-Speicher, Höfe besuchen und Geschenke schicken
- 📱 Installierbar als App (PWA), auch offline spielbar

Der Spielstand wird automatisch im Browser und in der Cloud gesichert. Mit dem Geräte-Code (⚙️ → Freunde & Cloud) spielt man auf einem anderen Gerät weiter.

## Entwicklung

```bash
npm install
npm run dev      # Entwicklungsserver
npm run build    # Produktions-Build nach dist/
```

Technik: Vite + TypeScript, Canvas-2D-Rendering. Alle Grafiken werden zur Laufzeit prozedural gezeichnet (keine Bilddateien).

| Datei | Inhalt |
|---|---|
| `src/data.ts` | Spieldaten (Pflanzen, Bäume, Tiere, Gebäude, Rezepte, Deko) und Balancing-Modell |
| `src/game.ts` | Spielzustand, Logik, Aufträge, Quests, Erfolge, Speichern |
| `src/sprites.ts` | Prozedurale isometrische Sprites |
| `src/render.ts` | Kamera, Renderer, Animationen, Partikel, Tag & Nacht |
| `src/ui.ts` | HUD und Menüs |
| `src/input.ts` | Touch-/Maussteuerung |
| `src/audio.ts` | Synthetisierte Soundeffekte und Musik |
| `src/yard.ts` | Betriebsgelände: Spielfigur, Joystick, Tragen, Maschinen, Bauplätze, Mitarbeiter |
| `src/yarddata.ts` | Aufbau der Gelände (Mühle, Bäckerei, Hühnerstall) |
| `src/biz.ts` | Betriebe: Lieferkette, Personal, Maschinen, Ausbau, Betriebs-Screen |
| `src/bizdata.ts` | Stationen, Personal und Maschinen je Gebäude/Gehege, Kosten |
| `src/stations.ts` | 16 Handgriff-Spiele der Arbeitsstationen |
| `src/shop.ts` | Mini-Spiel Hofladen (Simulation, Laden-Screen, Personal, Ausbau) |
| `src/cloud.ts` | Cloud-Sync, Besuche, Geschenke (Client) |
| `api/farm.ts` | Vercel-Funktion mit privatem Blob-Speicher |
| `public/sw.js` | Service Worker für Offline-Betrieb |

Testen mit Datum: `?date=2026-04-01` simuliert ein Datum (Jahreszeit/Event).

Das Spielkonzept steht in [GAME_DESIGN.md](GAME_DESIGN.md).

## Deployment

Vercel erkennt das Projekt automatisch als Vite-App (Build: `npm run build`, Output: `dist`). Die Cloud-Funktionen brauchen einen privaten Vercel-Blob-Store, verbunden mit dem Projekt (Umgebungsvariable `BLOB_READ_WRITE_TOKEN`).
