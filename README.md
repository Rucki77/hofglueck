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

Der Spielstand wird automatisch im Browser gespeichert. Unter ⚙️ lässt er sich als Code exportieren und auf einem anderen Gerät importieren.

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

Das Spielkonzept steht in [GAME_DESIGN.md](GAME_DESIGN.md).

## Deployment

Vercel erkennt das Projekt automatisch als Vite-App (Build: `npm run build`, Output: `dist`).
