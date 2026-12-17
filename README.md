# Chess Helper

A Chrome/Edge extension that shows the best moves on chess.com and can play them for you. Analysis runs locally with Stockfish 19 (WASM), nothing is sent to a server.

Only runs on `https://www.chess.com/*`.

## Installation

The extension is not on the Chrome Web Store, you load it unpacked.

1. Clone the repo or download it as a ZIP and extract it.
   ```
   git clone https://github.com/<user>/chess-helper.git
   ```
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on Developer mode (top right).
4. Click "Load unpacked" and pick the folder that contains `manifest.json`.
5. Open chess.com and start a game. The panel shows up in the top right corner.

After changing the code, click "Reload" on the extensions page and reload the chess.com tab.

Requires Chrome or Edge 116 or newer.

## Usage

### Analyze

Analyzes the current position and draws the three best moves as arrows on the board:

| Color | Move |
|-------|------|
| Blue  | best move |
| Green | second best |
| Pink  | third best |

The panel lists the same three moves with their evaluation (from White's side), plus an eval bar and the search depth. Knight moves get an L-shaped arrow.

Arrows appear once Stockfish has finished depth 10 and are only replaced by results from a deeper search after that, so they don't jump around while the engine is thinking.

### AutoMove

Plays a move automatically when it's your turn. With AutoMove on, a few more settings show up:

- **AutoMove plays**: which of the three moves gets played (Best, 2nd, 3rd).
- **Random**: picks Best, 2nd or 3rd at random on every move. Moves that lose more than 2 pawns compared to the best move, or walk into a mate, are skipped.
- **Delay before move**: wait time before the move, 0 to 5 seconds.

The move AutoMove is going to play is tagged "auto" in the list.

### Engine think time

How long Stockfish may think per position, 0.3 to 5 seconds (default 1 s). The search stops at depth 18 or when the time is up, whichever comes first. More time gives stronger moves, less time makes AutoMove faster.

### Panel

- Drag it by the title bar.
- `–` collapses the panel, `✕` closes it.
- Clicking the extension icon in the toolbar brings it back.
- Settings and panel position are saved.

## How it works

**Reading the board.** `content/page.js` runs in the page context of chess.com and reads the position straight from the board element (FEN with castling rights and en passant, side to move, your color, legal moves). It reads on every change to the board and also every 350 ms. "Board: in sync" means the pieces on the board match the game data.

**Analysis.** `background.js` opens an offscreen document (`engine/host.html`) that runs Stockfish in a web worker. The engine uses MultiPV 3 (three lines at once) and 128 MB of hash. A new position stops the running search.

**Making moves.** Before every move the board is checked again: same position, your color to move, your piece on the start square, move in the list of legal moves. If anything doesn't match, no move is made, the board is read again and the position is re-analyzed. Moves are made with mouse clicks on the start and target square, for promotions the piece is picked as well.

## Project structure

```
manifest.json                  Manifest V3
background.js                  service worker, starts the engine and relays messages
content/page.js                reads the board, draws the arrows, makes moves
content/content.js             panel, settings, engine requests
engine/host.html, host.js      offscreen document with the Stockfish worker
engine/stockfish-19-lite-*     Stockfish 19 Lite (JS + WASM)
icons/                         extension icons
```

No build step and no dependencies. The folder is loaded as is.

## Known limitations

- Only works on chess.com. If chess.com changes how the board is built, reading the position may break.
- Stockfish runs as the single-threaded lite build. Moves are still very strong, but not at the level of a full Stockfish install.
- With three lines at once the engine needs more time to reach the same depth than with one.

## Fair play

Using engine help in live games against people breaks chess.com's rules and usually gets the account banned. The extension is meant for analysis, games against bots and trying things out. If you use it in rated games, that's on you.

## License

Stockfish is licensed under GPLv3 (see the notice in `engine/stockfish-19-lite-single.js`). Since Stockfish is bundled, any version of this extension you share has to be under a GPLv3-compatible license as well.
