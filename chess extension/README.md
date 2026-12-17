# Chess Helper

Browser-Erweiterung für Chrome und Edge, die auf chess.com die besten Züge anzeigt und sie auf Wunsch selbst spielt. Gerechnet wird lokal mit Stockfish 19 (WASM), es geht nichts an einen Server.

Läuft nur auf `https://www.chess.com/*`.

## Installation

Die Erweiterung ist nicht im Chrome Web Store, sie wird entpackt geladen.

1. Repo klonen oder als ZIP herunterladen und entpacken.
   ```
   git clone https://github.com/<user>/chess-helper.git
   ```
2. `chrome://extensions` öffnen (Edge: `edge://extensions`).
3. Oben rechts den Entwicklermodus einschalten.
4. Auf "Entpackte Erweiterung laden" klicken und den Ordner auswählen, in dem `manifest.json` liegt.
5. chess.com öffnen und eine Partie starten. Das Panel erscheint oben rechts.

Nach Änderungen am Code auf der Erweiterungsseite auf "Neu laden" klicken und den chess.com-Tab neu laden.

Voraussetzung: Chrome oder Edge ab Version 116.

## Benutzung

### Analyze

Rechnet die aktuelle Stellung und zeigt die drei besten Züge als Pfeile auf dem Brett:

| Farbe | Zug |
|-------|-----|
| Blau  | bester Zug |
| Grün  | zweitbester Zug |
| Pink  | drittbester Zug |

Im Panel stehen dieselben drei Züge mit Bewertung (aus Sicht von Weiß), dazu der Bewertungsbalken und die erreichte Suchtiefe. Springerzüge werden als L-Pfeil gezeichnet.

Die Pfeile tauchen auf, sobald Stockfish Tiefe 10 fertig gerechnet hat, und werden danach nur durch Ergebnisse aus größerer Tiefe ersetzt. Dadurch springen sie während der Rechnung nicht ständig hin und her.

### AutoMove

Spielt automatisch einen Zug, wenn du am Zug bist. Ist AutoMove an, erscheinen weitere Einstellungen:

- **AutoMove plays**: welcher der drei Züge gespielt wird (Best, 2nd, 3rd).
- **Random**: würfelt bei jedem Zug neu zwischen Best, 2nd und 3rd. Züge, die gegenüber dem besten Zug mehr als 2 Bauern verlieren oder in ein Matt laufen, werden dabei übersprungen.
- **Delay before move**: Wartezeit vor dem Zug, 0 bis 5 Sekunden.

Der Zug, den AutoMove spielen wird, ist in der Liste mit "auto" markiert.

### Engine think time

Wie lange Stockfish pro Stellung rechnen darf, 0,3 bis 5 Sekunden (Standard 1 s). Die Suche hört bei Tiefe 18 oder nach dieser Zeit auf, je nachdem was zuerst kommt. Mehr Zeit ergibt stärkere Züge, weniger Zeit schnelleres AutoMove.

### Panel

- An der Titelleiste verschieben.
- `–` klappt das Panel ein, `✕` schließt es.
- Ein Klick auf das Erweiterungs-Icon in der Symbolleiste blendet es wieder ein.
- Alle Einstellungen und die Position werden gespeichert.

## So funktioniert es

**Brett lesen.** `content/page.js` läuft im Seitenkontext von chess.com und liest die Stellung direkt aus dem Brett-Element (FEN mit Rochaderechten und En-passant, Seite am Zug, eigene Farbe, legale Züge). Gelesen wird bei jeder Änderung am Brett und zusätzlich alle 350 ms. "Board: in sync" heißt, dass die Figuren auf dem Brett zu den Spieldaten passen.

**Rechnen.** `background.js` öffnet ein Offscreen-Dokument (`engine/host.html`), in dem Stockfish als Web Worker läuft. Die Engine rechnet mit MultiPV 3, also drei Varianten gleichzeitig, mit 128 MB Hash. Eine neue Stellung bricht die laufende Suche ab.

**Ziehen.** Vor jedem Zug wird das Brett noch einmal geprüft: Stellung noch dieselbe, eigene Farbe am Zug, Figur auf dem Startfeld, Zug in der Liste der legalen Züge. Passt etwas nicht, wird nicht gezogen, sondern neu gelesen und neu gerechnet. Gezogen wird mit Mausklicks auf Start- und Zielfeld, bei einer Umwandlung wird die Figur ausgewählt.

## Projektstruktur

```
manifest.json                  Manifest V3
background.js                  Service Worker, startet die Engine und leitet Nachrichten weiter
content/page.js                liest das Brett, zeichnet die Pfeile, führt Züge aus
content/content.js             Panel, Einstellungen, Anfragen an die Engine
engine/host.html, host.js      Offscreen-Dokument mit dem Stockfish-Worker
engine/stockfish-19-lite-*     Stockfish 19 Lite (JS + WASM)
icons/                         Icons der Erweiterung
```

Es gibt keinen Build-Schritt und keine Abhängigkeiten. Der Ordner wird so geladen, wie er ist.

## Bekannte Grenzen

- Funktioniert nur auf chess.com. Ändert chess.com den Aufbau des Bretts, kann das Lesen der Stellung kaputtgehen.
- Stockfish läuft in der Lite-Version mit einem Thread. Die Züge sind trotzdem sehr stark, aber nicht auf dem Niveau einer vollen Stockfish-Installation.
- Mit drei Varianten gleichzeitig braucht die Engine länger für dieselbe Tiefe als mit einer.

## Fair Play

Engine-Hilfe in laufenden Partien gegen Menschen verstößt gegen die Regeln von chess.com und führt in der Regel zur Sperre des Kontos. Gedacht ist die Erweiterung zum Analysieren, für Partien gegen Bots und zum Ausprobieren. Wer sie in gewerteten Partien benutzt, tut das auf eigenes Risiko.

## Lizenz

Stockfish steht unter der GPLv3 (Hinweis in `engine/stockfish-19-lite-single.js`). Weil Stockfish mitgeliefert wird, muss auch eine weitergegebene Version dieser Erweiterung unter einer GPLv3-kompatiblen Lizenz stehen.
