# Hofglück – Spielkonzept

## Leitidee
FarmVille-Spielgefühl (Felder, Tiere, Produktion, Hof verschönern, Land erweitern) – aber für durchgehendes Spielen gebaut:

- **Keine Wartezeit-Mauern.** Pflanzen wachsen in 15 s bis ca. 6 min, Produktionen dauern 30 s bis ca. 7 min.
- **Keine Strafen.** Nichts verdorrt, nichts verdirbt. Wer pausiert, findet beim Zurückkommen alles fertig vor.
- **Komfort.** Ernten und Säen per Wischgeste, „Alles ernten / nachsäen / einsammeln“ im Werkzeugmenü.

## Kernschleife
1. Felder bepflanzen → ernten (Münzen über Verkauf, XP direkt)
2. Ernte an Tiere verfüttern → Tierprodukte
3. Rohwaren in Gebäuden zu Produkten verarbeiten (mehrstufige Ketten)
4. Waren über die **Auftragstafel** liefern → viele Münzen + XP, gelegentlich 💎
5. Münzen in neue Gebäude, Tiere, Bäume, Deko und Land investieren → neue Ziele

## Inhalte
| Bereich | Umfang |
|---|---|
| Pflanzen | 33 (Weizen bis Sternfrucht) |
| Obstbäume | 12 (u. a. Pfälzer Keschde) |
| Tierarten | 12 (Huhn bis Pfau), je bis zu 8 Tiere pro Gehege |
| Produktionsgebäude | 22, je 5 Ausbaustufen (mehr Warteschlange, schneller) |
| Rezepte | 95, Ketten bis zu 4 Stufen tief (z. B. Weizen → Mehl → Brot → Präsentkorb → Festmahl) |
| Deko & Wege | 44 Objekte, erhöhen die **Hofschönheit** (+ bis 60 % Münzen) |
| Landerweiterungen | 14 Stufen von 12×12 bis 40×40 Felder, mit See und Wald |
| Ziele | über 300 Quests als roter Faden, 11 Erfolge à 5 Stufen |
| Level | 150 (Freischaltungen bis Level 94) |

## Balancing für 100+ Stunden
Die XP-Kurve wird nicht von Hand gesetzt, sondern aus einem Spielermodell abgeleitet (`src/data.ts`):

- Aktiver Spieler mit der jeweils besten Pflanze auf allen erlaubten Feldern (Felderlimit `10 + 2 × Level`), ca. 0,9 s Bedienzeit pro Feld und Zyklus, Produktion und Aufträge als Faktor 2.
- Ziel-Zeitkurve: `Stunden bis Level L = 100 × ((L−1)/99)^1,7` – frühe Level gehen schnell (Level 5 nach ~30 min), später wird jedes Level zum Projekt.
- Wirkungsgrad 75 %: Selbst sehr effiziente Spieler brauchen damit rund 100 Stunden bis Level 100, gemütliche Spieler deutlich länger.
- Preise für Gebäude, Tiere, Bäume, Deko und Land skalieren mit dem modellierten Münzeinkommen des jeweiligen Levels.
- Itemwerte und XP verarbeiteter Waren werden aus ihren Zutaten berechnet (Wert × 1,25 + Zeitbonus), damit jede Verarbeitungsstufe lohnt.

## Grafik
- Isometrische 2:1-Ansicht, alle Sprites prozedural gezeichnet: Farbverläufe, weiche Schatten, wiegende Pflanzen in 4 Wachstumsstufen.
- Animierte Windmühle, Wasserrad, Windrad, Springbrunnen, Heißluftballon, Rauch aus Schornsteinen.
- Herumlaufende Tiere, Bienen, schwimmende Fische und Enten, Schmetterlinge, ziehende Wolkenschatten.
- Tag-Nacht-Zyklus (16 min) mit leuchtenden Laternen und Fenstern.

## Technik
- Vite + TypeScript, kein Framework; Canvas 2D mit Sprite-Cache und Sichtbarkeits-Culling.
- Speicherstand in `localStorage`, Export/Import als komprimierter Code.
- Statisches Hosting (Vercel).

## Mini-Spiel Hofladen
- Ab Level 6 baubar, eigener Laden-Screen. Verkauft wird nur, solange das Spiel geöffnet ist.
- Regaltypen: Holzregal (Obst & Gemüse), Kühltheke (Eier, Milch, Milchprodukte), Feinkosttheke (Backwaren & Hofprodukte).
- Kundschaft nimmt 1–3 Waren und stellt sich an; Geduld in der Schlange ca. 50–65 s (Extras verlängern sie). Wer zu lange wartet, geht und kostet Ruf.
- Ladenpreis ≈ 1,4 × Warenwert (Markt: 0,8 ×). Erfüllte Wünsche (Sprechblase) bringen 25 % Trinkgeld.
- Personal: Kassiererin (Laden läuft dann auch, während man auf dem Hof ist), Lagerist (füllt automatisch nach), Marktschreier (mehr Kundschaft). Löhne pro Minute ≈ 6 % des erwarteten Umsatzes je Stufe.
- 5 Ladenstufen (3 → 10 Regale), 6 Extras, Ruf 1–5 Sterne, 6 Stammkunden mit Herzen (5 Herzen = +10 💎 und Dauer-Trinkgeld).
- Der Laden ist durch die Warenmenge begrenzt und ergänzt die Aufträge, statt die 100-Stunden-Kurve zu verkürzen.

## Betriebe mit Lieferkette
Jedes Gebäude und jedes Gehege hat einen eigenen Betrieb (Knopf „🏭 Betrieb öffnen“) – wie der Hofladen mit eigenem Screen.
- **Lieferkette:** vier Stationen hintereinander, oben als Leiste. Station 1 holt die Rohstoffe aus dem Lager, die letzte liefert die fertige Ware ins Lager. Zwischen den Stationen liegen Ablagen (2 + Betriebsstufe Plätze).
- **Handarbeit:** Jede Station ist ein eigenes Handgriff-Spiel. Es gibt 16 Arten (Einsammeln, Auffangen, Bürsten/Scheren, Kurbeln, Temperatur halten, Ofen, Fließband, Verpacken, Abfüllen, Rühren, Schneiden, Takt, Rezept zusammenstellen, Gärkeller, Melken, Ausliefern). Jedes Gebäude kombiniert sie zu einer eigenen Kette mit eigenen Namen, Motiven, Personal und Maschinen.
- **Betriebsstufen 1–5:** 1 alles von Hand · 2 erstes Personal · 3 Maschinen und Schulung · 4 Vorarbeiterin und Profi-Personal · 5 automatische Lieferkette. Jede Stufe braucht ein höheres Spielerlevel.
- **Personal:** je Station eine Person, Stufe 1–3 (9/6/4 s pro Stück). Lohn ca. 9 % des Warenwerts pro Minute und Stufe – nur, wenn sie wirklich arbeitet. Fehlen Münzen, macht das Personal Pause.
- **Maschinen:** arbeiten allein (16 s pro Stück, ohne Lohn), machen Personal 50 % schneller und Handgriffe 25 % ergiebiger.
- **Vorarbeiterin:** Ist an jeder Station Personal oder eine Maschine, läuft der Betrieb weiter, während man auf dem Hof spielt (⚙️ über dem Gebäude). Bei geschlossenem Spiel läuft nichts.
- **Automatische Lieferkette (Stufe 5):** Der Betrieb stellt selbst auf das Produkt um, das andere Betriebe, der Hofladen oder Aufträge gerade brauchen.
- Die normale Produktion per Warteschlange bleibt zusätzlich erhalten. Rohstoffe werden in beiden Fällen gleich verbraucht.
- Produktionszeiten der Warteschlange: halbiert (Rezepte mind. 15 s), Tierprodukte 40 % schneller.

## Betriebsgelände (Tycoon) – Mühle, Bäckerei, Hühnerstall
Statt der Stationsleiste gibt es hier ein eigenes Gelände mit Spielfigur:
- **Steuerung:** Finger auflegen und ziehen (Joystick). Über Felder und an Kisten laufen = aufnehmen, an Maschinen = abgeben und Fertiges abholen. Ein gelber Pfeil zeigt den nächsten Schritt.
- **Rohstoffe:** eigenes Feld, das von selbst nachwächst (nie Stillstand) plus Lagerkiste mit Ware aus dem Hoflager.
- **Ketten:** Mühle: Weizen → Mahlwerk → Absackstation → Lieferwagen. Bäckerei: Mehl → Knetmaschine → Backofen → Brotkörbe → Lieferwagen. Hühnerstall: Weizen → Futtertrog → Hühner legen Eier → Packtisch → Lieferwagen.
- **Lieferwagen:** fährt bei voller Ladung (oder nach kurzer Pause) und bringt die Ware ins Hoflager.
- **Bauplätze mit Preisschild:** Draufstellen, bis bezahlt ist: Mitarbeiter (tragen selbst), zweite Maschinen, Förderbänder, Dünger, Wassertränke, Vorarbeiterin (Gelände läuft weiter, während man auf dem Hof ist).
- **Verbessern:** Tragkraft, Laufschuhe, Maschinen ölen, Personal schulen.
- **Selbst anpacken:** An Maschinen öffnet 🎮 das passende Handgriff-Spiel als Turbo.
- Alte Betriebe dieser drei Gebäude werden beim ersten Öffnen umgebaut, die Ausgaben dafür werden erstattet.
