(() => {
  if (window.__ccHelperBridge) return;
  window.__ccHelperBridge = true;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const post = (type, data) => window.postMessage({ __ccHelper: true, type, data }, '*');
  const safe = (fn) => {
    try {
      return fn();
    } catch (e) {
      return null;
    }
  };

  function getBoard() {
    const boards = Array.from(document.querySelectorAll('wc-chess-board'));
    let best = null;
    let bestArea = 0;
    for (const b of boards) {
      const r = b.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width > 160 && area > bestArea) {
        best = b;
        bestArea = area;
      }
    }
    return best;
  }

  function getGame(board) {
    const g = board && board.game;
    return g && typeof g.getFEN === 'function' ? g : null;
  }

  function fenFromDom(board) {
    const grid = Array.from({ length: 8 }, () => new Array(8).fill(''));
    for (const piece of board.querySelectorAll('.piece')) {
      const sq = piece.className.match(/square-(\d)(\d)/);
      if (!sq) continue;
      const letter = pieceLetter(piece);
      if (!letter) continue;
      const file = Number(sq[1]);
      const rank = Number(sq[2]);
      if (file < 1 || file > 8 || rank < 1 || rank > 8) continue;
      grid[8 - rank][file - 1] = letter;
    }
    let pieces = 0;
    const rows = grid.map((row) => {
      let out = '';
      let empty = 0;
      for (const cell of row) {
        if (!cell) {
          empty++;
        } else {
          pieces++;
          if (empty) out += empty;
          empty = 0;
          out += cell;
        }
      }
      if (empty) out += empty;
      return out;
    });
    if (!pieces) return null;
    return rows.join('/') + ' w - - 0 1';
  }

  function detectColor(board, game) {
    const toLetter = (v) => {
      if (v === 1 || v === '1' || v === 'w' || v === 'white' || v === 'W') return 'w';
      if (v === 2 || v === '2' || v === 'b' || v === 'black' || v === 'B') return 'b';
      return null;
    };
    const fromGame = safe(() => (game && game.getPlayingAs ? toLetter(game.getPlayingAs()) : null));
    if (fromGame) return fromGame;
    const own = safe(() => (game && game.getPlayingAs2 ? toLetter(game.getPlayingAs2()) : null));
    if (own) return own;
    const bottom = board && board.querySelector('.clock-player-turn, .clock-bottom, [class*="clock-bottom"]');
    if (bottom) {
      const cls = bottom.className;
      if (/white|\bw\b/.test(cls)) return 'w';
      if (/black|\bb\b/.test(cls)) return 'b';
    }
    return null;
  }

  function readState() {
    const board = getBoard();
    if (!board) return { board: false };
    const game = getGame(board);
    const flipped = boardFlipped(board);
    let fen = safe(() => (game ? game.getFEN() : null));
    const domFen = fenFromDom(board);
    if (!fen || String(fen).split(' ').length < 4) {
      fen = domFen;
    } else if (domFen) {
      const a = fenPieceMap(fen);
      const b = fenPieceMap(domFen);
      if (a && b && !samePieceMap(a, b)) {
        const fenTurn = String(fen).split(' ')[1];
        fen = withTurn(domFen, /[bw]/.test(fenTurn) ? fenTurn : 'w');
      }
    }
    const legal = legalMovesOf(game);
    const history = safe(() => (game && game.getHistorySANs ? game.getHistorySANs() : null));
    const myColor = detectColor(board, game);
    return {
      board: true,
      fen: fen || null,
      flipped,
      historyLength: Array.isArray(history) ? history.length : 0,
      inSync: fen ? samePieceMap(piecesOnScreen(board, flipped), fenPieceMap(fen) || {}) : false,
      playingAs: myColor,
      moveCount: Array.isArray(history) ? history.length : 0,
      clocks: !!document.querySelector('.clock-component, [class*="clock-component"], [class*="clock-player"]'),
      legal
    };
  }

  function boardFlipped(board) {
    const rect = board.getBoundingClientRect();
    const size = rect.width / 8;
    let normal = 0;
    let mirrored = 0;
    let checked = 0;
    for (const piece of board.querySelectorAll('.piece')) {
      if (checked++ > 20) break;
      const sq = piece.className.match(/square-(\d)(\d)/);
      if (!sq) continue;
      const pr = piece.getBoundingClientRect();
      if (!pr.width) continue;
      const file = Number(sq[1]);
      const rank = Number(sq[2]);
      const cx = (pr.x + pr.width / 2 - rect.x) / size;
      const cy = (pr.y + pr.height / 2 - rect.y) / size;
      if (cx < -0.6 || cx > 8.6 || cy < -0.6 || cy > 8.6) continue;
      const dNormal = Math.hypot(cx - (file - 0.5), cy - (8 - rank + 0.5));
      const dMirror = Math.hypot(cx - (8 - file + 0.5), cy - (rank - 0.5));
      if (dNormal < dMirror) normal++;
      else if (dMirror < dNormal) mirrored++;
    }
    return mirrored > normal;
  }

  function squareCenter(board, file, rank, flipped) {
    const rect = board.getBoundingClientRect();
    const size = rect.width / 8;
    const col = flipped ? 8 - file : file - 1;
    const row = flipped ? rank - 1 : 8 - rank;
    return { x: rect.x + (col + 0.5) * size, y: rect.y + (row + 0.5) * size };
  }

  function synthClick(x, y, kind) {
    const target = document.elementFromPoint(x, y);
    if (!target) return false;
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      view: window,
      button: 0,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true
    };
    target.dispatchEvent(new MouseEvent('pointermove', { ...base, buttons: 0 }));
    target.dispatchEvent(new MouseEvent('mousemove', { ...base, buttons: 0 }));
    target.dispatchEvent(new MouseEvent('pointerdown', { ...base, buttons: 1 }));
    target.dispatchEvent(new MouseEvent('mousedown', { ...base, buttons: 1 }));
    target.dispatchEvent(new MouseEvent('pointerup', { ...base, buttons: 0 }));
    target.dispatchEvent(new MouseEvent('mouseup', { ...base, buttons: 0 }));
    if (kind !== 'select') target.dispatchEvent(new MouseEvent('click', { ...base, buttons: 0 }));
    return true;
  }

  const sleepShort = (ms) => new Promise((r) => setTimeout(r, ms));

  function squareNameOf(piece, board, flipped) {
    const m = (piece.className || '').match(/square-(\d)(\d)/);
    if (m) {
      const file = Number(m[1]);
      const rank = Number(m[2]);
      if (file >= 1 && file <= 8 && rank >= 1 && rank <= 8) {
        return String.fromCharCode(96 + file) + rank;
      }
    }
    const br = board.getBoundingClientRect();
    const pr = piece.getBoundingClientRect();
    const size = br.width / 8;
    if (!size || !pr.width) return null;
    let col = Math.floor((pr.x + pr.width / 2 - br.x) / size);
    let row = Math.floor((pr.y + pr.height / 2 - br.y) / size);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const file = flipped ? 8 - col : col + 1;
    const rank = flipped ? row + 1 : 8 - row;
    return String.fromCharCode(96 + file) + rank;
  }

  function pieceLetter(piece) {
    const m = (piece.className || '').match(/(?:^|\s)([wb])([pnbrqk])(?:\s|$)/);
    if (!m) return null;
    return m[1] === 'w' ? m[2].toUpperCase() : m[2];
  }

  function piecesOnScreen(board, flipped) {
    const map = {};
    for (const piece of board.querySelectorAll('.piece')) {
      if (piece.closest('[class*="promotion"]')) continue;
      const sq = squareNameOf(piece, board, flipped);
      const letter = pieceLetter(piece);
      if (sq && letter) map[sq] = letter;
    }
    return map;
  }

  function fenPieceMap(fen) {
    const map = {};
    const rows = String(fen || '').split(' ')[0].split('/');
    if (rows.length !== 8) return null;
    rows.forEach((row, i) => {
      let file = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) {
          file += Number(ch);
        } else {
          const rank = 8 - i;
          if (file < 8) map[String.fromCharCode(97 + file) + rank] = ch;
          file++;
        }
      }
    });
    return map;
  }

  function samePieceMap(a, b) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => a[k] === b[k]);
  }

  function boardMatches(fen, flipped) {
    const board = getBoard();
    if (!board || !fen) return false;
    const onScreen = piecesOnScreen(board, flipped);
    const inFen = fenPieceMap(fen);
    if (!inFen) return false;
    return samePieceMap(onScreen, inFen);
  }

  function fenBoard(fen) {
    return String(fen || '').split(' ')[0] || '';
  }

  function positionKey(fen) {
    const parts = String(fen || '').split(' ');
    return parts[0] && parts[1] ? parts[0] + ' ' + parts[1] : '';
  }

  function legalMovesOf(game) {
    const legal = safe(() => (game && game.getLegalMoves ? game.getLegalMoves() : null));
    if (!Array.isArray(legal)) return null;
    return legal
      .map((m) => {
        if (typeof m === 'string') return [m.slice(0, 2), m.slice(2, 4), m.slice(4, 5), ''];
        return [
          String((m && m.from) || ''),
          String((m && m.to) || ''),
          String((m && m.promotion) || ''),
          String((m && m.san) || '')
        ];
      })
      .filter((m) => /^[a-h][1-8]$/.test(m[0]) && /^[a-h][1-8]$/.test(m[1]));
  }

  function isLegalUci(uci, legal) {
    if (!Array.isArray(legal) || !legal.length) return true;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = (uci[4] || '').toLowerCase();
    const hits = legal.filter((m) => m[0] === from && m[1] === to);
    if (!hits.length) return false;
    if (!promo) return true;
    return hits.some((m) => !m[2] || String(m[2]).toLowerCase() === promo);
  }

  function stableKey(snap) {
    if (!snap || !snap.board || !snap.fen) return '';
    return [
      fenBoard(snap.fen),
      String(snap.fen).split(' ')[1] || '',
      snap.inSync === true,
      snap.flipped === true,
      Array.isArray(snap.legal) ? snap.legal.length : -1
    ].join('|');
  }

  async function waitForStable(ms) {
    const end = Date.now() + ms;
    let last = '';
    let same = 0;
    while (Date.now() < end) {
      const snap = readState();
      const key = stableKey(snap);
      if (key && key === last) {
        same++;
        if (same >= 2 && snap.inSync !== false) return snap;
      } else {
        same = 0;
        last = key;
      }
      await sleep(90);
    }
    return null;
  }

  function withTurn(fen, turn) {
    const parts = String(fen || '').split(' ');
    if (parts.length < 2) return null;
    const out = parts.slice(0, 6);
    while (out.length < 6) out.push('-');
    out[1] = turn;
    if (!out[2]) out[2] = '-';
    if (!out[3]) out[3] = '-';
    if (!out[4]) out[4] = '0';
    if (!out[5]) out[5] = '1';
    return out.join(' ');
  }

  function centerOf(p) {
    const r = p.getBoundingClientRect();
    return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }

  async function tryClickMove(board, from, to, flipped) {
    const a = squareCenter(board, from.charCodeAt(0) - 96, Number(from[1]), flipped);
    const b = squareCenter(board, to.charCodeAt(0) - 96, Number(to[1]), flipped);
    synthClick(a.x, a.y, 'select');
    await sleepShort(200);
    synthClick(b.x, b.y);
    await sleepShort(150);
  }

  async function tryDragMove(board, from, to, flipped) {
    const a = squareCenter(board, from.charCodeAt(0) - 96, Number(from[1]), flipped);
    const b = squareCenter(board, to.charCodeAt(0) - 96, Number(to[1]), flipped);
    const el = document.elementFromPoint(a.x, a.y);
    if (!el) return;
    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      button: 0,
      pointerId: 7,
      pointerType: 'mouse',
      isPrimary: true
    };
    el.dispatchEvent(new MouseEvent('pointermove', { ...base, clientX: a.x, clientY: a.y, buttons: 0 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...base, clientX: a.x, clientY: a.y, buttons: 1 }));
    el.dispatchEvent(new MouseEvent('pointerdown', { ...base, clientX: a.x, clientY: a.y, buttons: 1 }));
    await sleepShort(120);
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps;
      const y = a.y + ((b.y - a.y) * i) / steps;
      const t = document.elementFromPoint(x, y) || el;
      t.dispatchEvent(new MouseEvent('pointermove', { ...base, clientX: x, clientY: y, buttons: 1 }));
      t.dispatchEvent(new MouseEvent('mousemove', { ...base, clientX: x, clientY: y, buttons: 1 }));
      await sleepShort(40);
    }
    const t = document.elementFromPoint(b.x, b.y) || el;
    t.dispatchEvent(new MouseEvent('pointerup', { ...base, clientX: b.x, clientY: b.y, buttons: 0 }));
    t.dispatchEvent(new MouseEvent('mouseup', { ...base, clientX: b.x, clientY: b.y, buttons: 0 }));
    await sleepShort(150);
  }

  function clickPromotion(promo) {
    const letter = (promo || 'q').toLowerCase();
    const nodes = Array.from(
      document.querySelectorAll('[class*="promotion"] .piece, [class*="promotion"] [class*="piece"]')
    );
    const pick = nodes.find((n) => new RegExp('(^|\\s)' + letter + '(\\s|$)').test(n.className));
    if (!pick) return false;
    const r = pick.getBoundingClientRect();
    if (!r.width) return false;
    return synthClick(r.x + r.width / 2, r.y + r.height / 2);
  }

  let busy = false;

  async function waitForMove(before, ms) {
    const board = getBoard();
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const snap = readState();
      if (snap.fen && snap.fen !== before && board && boardMatches(snap.fen, boardFlipped(board))) {
        return snap.fen;
      }
      await sleep(100);
    }
    return null;
  }

  async function play(uci, expectedFen) {
    const board = getBoard();
    if (!board || !uci || uci.length < 4) {
      post('move-failed', { uci, reason: 'no board or move' });
      return;
    }
    if (busy) {
      post('move-stale', { uci, reason: 'another move is still running' });
      return;
    }
    busy = true;
    try {
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promo = uci[4] || '';
      const flipped = boardFlipped(board);

      const snap = await waitForStable(1600);
      if (!snap) {
        post('move-stale', { uci, reason: 'board is still moving' });
        return;
      }
      const before = snap.fen;

      if (expectedFen && positionKey(expectedFen) !== positionKey(before)) {
        post('move-stale', { uci, fen: before, reason: 'position changed' });
        return;
      }

      if (!boardMatches(before, boardFlipped(board))) {
        post('move-stale', { uci, fen: before, reason: 'board and game data differ' });
        return;
      }

      const onScreen = piecesOnScreen(board, boardFlipped(board));
      const piece = onScreen[from];
      if (!piece) {
        post('move-stale', { uci, fen: before, reason: 'no piece on ' + from });
        return;
      }
      const turn = String(before || '').split(' ')[1];
      if (stateTurn(piece) !== turn) {
        post('move-stale', { uci, fen: before, reason: 'not my turn' });
        return;
      }
      const myColor = detectColor(board, getGame(board));
      if (myColor && turn && myColor !== turn) {
        post('move-stale', { uci, fen: before, reason: 'not my turn' });
        return;
      }

      let legal = snap.legal;
      if (!isLegalUci(uci, legal)) {
        await sleep(250);
        const later = readState();
        if (!later.fen || positionKey(later.fen) !== positionKey(before) || later.inSync === false) {
          post('move-stale', { uci, fen: later.fen || before, reason: 'board changed' });
          return;
        }
        legal = later.legal;
        if (!isLegalUci(uci, legal)) {
          post('move-stale', { uci, fen: before, reason: 'move is not legal' });
          return;
        }
      }
      const target = onScreen[to];
      if (target && stateTurn(target) === turn) {
        post('move-stale', { uci, fen: before, reason: 'own piece on ' + to });
        return;
      }

      const again = readState();
      if (!again.fen || positionKey(again.fen) !== positionKey(before) || again.inSync === false) {
        post('move-stale', { uci, fen: again.fen || before, reason: 'board changed' });
        return;
      }

      await tryClickMove(board, from, to, flipped);
      let now = await waitForMove(before, 900);

      if (!now) {
        clearSelection(board);
        await sleep(150);
        const still = readState();
        if (!still.fen || positionKey(still.fen) !== positionKey(before)) {
          post('move-stale', { uci, fen: still.fen || before, reason: 'board changed' });
          return;
        }
        await tryDragMove(board, from, to, flipped);
        now = await waitForMove(before, 1200);
      }

      if (!now && moveByApi(board, uci)) now = await waitForMove(before, 1200);

      if (!now) {
        clearSelection(board);
        post('move-failed', { uci, reason: 'chess.com did not accept the move' });
        return;
      }

      if (promo) {
        await sleep(250);
        clickPromotion(promo);
      }
      if (!boardMatches(now, flipped)) {
        post('move-done', { uci, fen: now, inSync: false });
        return;
      }
      post('move-done', { uci, fen: now, inSync: true });
    } finally {
      busy = false;
    }
  }

  function stateTurn(letter) {
    return letter === letter.toUpperCase() ? 'w' : 'b';
  }

  function clearSelection(board) {
    const sel = board.querySelector('.selected, .selected-square');
    if (sel) {
      const c = centerOf(sel);
      if (c) synthClick(c.x, c.y, 'select');
    }
  }

  function moveByApi(board, uci) {
    const game = getGame(board);
    if (!game) return false;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = (uci[4] || 'q').toLowerCase();
    const tries = [
      () => game.move({ from, to, promotion: promo }),
      () => game.move(from, to, promo),
      () => game.move(from + to + (uci[4] || ''))
    ];
    for (const fn of tries) {
      try {
        const r = fn();
        if (r !== false && r !== null && r !== undefined) return true;
      } catch (e) {
      }
    }
    return false;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__ccHelper !== true) return;
    if (e.data.type === 'play') {
      play(e.data.data && e.data.data.uci, e.data.data && e.data.data.fen);
    }
    if (e.data.type === 'state-request') post('state', readState());
    if (e.data.type === 'arrow') {
      const d = e.data.data || {};
      drawArrow(Array.isArray(d.ucis) ? d.ucis : d.uci ? [d.uci] : []);
    }
  });

  const ARROW_ID = 'cc-helper-arrow';

  function removeArrow() {
    const old = document.getElementById(ARROW_ID);
    if (old) old.remove();
  }

  const ARROW_COLORS = [
    { fill: '#3d8bf2', edge: '#0f3f8c' },
    { fill: '#3ec45a', edge: '#13692a' },
    { fill: '#f25cb4', edge: '#8c1a5c' }
  ];

  function arrowGroup(ns, board, rect, flipped, uci, color) {
    const ff = uci.charCodeAt(0) - 96;
    const fr = Number(uci[1]);
    const tf = uci.charCodeAt(2) - 96;
    const tr = Number(uci[3]);
    const off = (p) => ({ x: p.x - rect.x, y: p.y - rect.y });
    const a = off(squareCenter(board, ff, fr, flipped));
    const b = off(squareCenter(board, tf, tr, flipped));
    const size = rect.width / 8;

    const pts = [a];
    const df = Math.abs(tf - ff);
    const dr = Math.abs(tr - fr);
    if ((df === 1 && dr === 2) || (df === 2 && dr === 1)) {
      const corner = df === 2
        ? off(squareCenter(board, tf, fr, flipped))
        : off(squareCenter(board, ff, tr, flipped));
      pts.push(corner);
    }

    const prev = pts[pts.length - 1];
    const dx = b.x - prev.x;
    const dy = b.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    const shaft = size * 0.22;
    const headW = size * 0.52;
    const headL = Math.min(size * 0.42, len * 0.7);
    const edge = Math.max(1.5, size * 0.03);
    const tipOut = size * 0.18;
    const tip = { x: b.x + ux * tipOut, y: b.y + uy * tipOut };
    const base = { x: tip.x - ux * headL, y: tip.y - uy * headL };
    const nx = -uy;
    const ny = ux;
    const headPts = [
      tip,
      { x: base.x + nx * headW / 2, y: base.y + ny * headW / 2 },
      { x: base.x - nx * headW / 2, y: base.y - ny * headW / 2 }
    ];

    const shaftEnd = { x: base.x + ux * 1, y: base.y + uy * 1 };
    const shaftD = 'M' + pts.map((p) => p.x + ',' + p.y).join(' L') +
      ' L' + shaftEnd.x + ',' + shaftEnd.y;
    const headD = 'M' + headPts.map((p) => p.x + ',' + p.y).join(' L') + ' Z';

    const g = document.createElementNS(ns, 'g');
    g.setAttribute('opacity', '0.9');
    const mk = (d, fill, stroke, width) => {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', fill);
      p.setAttribute('stroke', stroke);
      p.setAttribute('stroke-width', String(width));
      p.setAttribute('stroke-linejoin', 'miter');
      p.setAttribute('stroke-linecap', 'butt');
      return p;
    };
    g.append(
      mk(shaftD, 'none', color.edge, shaft + edge * 2),
      mk(headD, color.edge, color.edge, edge * 2),
      mk(shaftD, 'none', color.fill, shaft),
      mk(headD, color.fill, 'none', 0)
    );
    return g;
  }

  function arrowSvg(ucis) {
    const board = getBoard();
    const list = (ucis || []).filter((u) => typeof u === 'string' && u.length >= 4).slice(0, 3);
    if (!board || !list.length) return null;
    const rect = board.getBoundingClientRect();
    const flipped = boardFlipped(board);

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.id = ARROW_ID;
    svg.setAttribute('width', String(rect.width));
    svg.setAttribute('height', String(rect.height));
    svg.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);
    svg.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:999;overflow:visible;';
    for (let i = list.length - 1; i >= 0; i--) {
      svg.appendChild(arrowGroup(ns, board, rect, flipped, list[i], ARROW_COLORS[i]));
    }
    svg.setAttribute('data-uci', list.join(','));
    svg.setAttribute(
      'data-sig',
      [rect.x, rect.y, rect.width, flipped, readState().fen].join('|')
    );
    if (getComputedStyle(board).position === 'static') board.style.position = 'relative';
    board.appendChild(svg);
    return svg;
  }

  function drawArrow(ucis) {
    removeArrow();
    if (!ucis || !ucis.length) return;
    arrowSvg(ucis);
  }

  function refreshArrow(snap) {
    const svg = document.getElementById(ARROW_ID);
    if (!svg) return;
    const board = getBoard();
    const uci = svg.getAttribute('data-uci');
    const br = board && board.getBoundingClientRect();
    const fen = snap && snap.fen ? snap.fen : readState().fen;
    const sig = board && br ? [br.x, br.y, br.width, boardFlipped(board), fen].join('|') : '';
    const moved = !board || !svg.parentNode || svg.parentNode.nodeName !== 'WC-CHESS-BOARD';
    if (moved || sig !== svg.getAttribute('data-sig')) {
      removeArrow();
      if (uci && board) arrowSvg(uci.split(','));
    }
  }

  let lastKey = '';
  let lastPost = 0;
  function sendState(force, snapshot) {
    const snap = snapshot || readState();
    const key = snap && snap.board
      ? [fenBoard(snap.fen), snap.inSync, snap.flipped, snap.playingAs, snap.moveCount,
          Array.isArray(snap.legal) ? snap.legal.length : -1].join('|')
      : 'no-board';
    const now = Date.now();
    if (force || key !== lastKey || now - lastPost > 500) {
      lastKey = key;
      lastPost = now;
      post('state', snap);
    }
  }

  setInterval(() => {
    const snap = readState();
    sendState(false, snap);
    refreshArrow(snap);
  }, 350);

  function startBoardWatch() {
    if (!document.body) {
      setTimeout(startBoardWatch, 150);
      return;
    }
    let timer = null;
    const inBoard = (node) => {
      const el = node && node.nodeType === 1 ? node : node && node.parentElement;
      return !!(el && el.closest && el.closest('wc-chess-board'));
    };
    const observer = new MutationObserver((records) => {
      let hit = false;
      for (const rec of records) {
        if (inBoard(rec.target)) {
          hit = true;
          break;
        }
        for (const n of rec.addedNodes || []) {
          if (inBoard(n)) {
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      if (!hit) return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        const snap = readState();
        sendState(false, snap);
        refreshArrow(snap);
      }, 120);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
  }
  startBoardWatch();
  sendState(true);
})();
