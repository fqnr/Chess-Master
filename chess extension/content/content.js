(() => {
  if (window.__chessHelperLoaded) return;
  window.__chessHelperLoaded = true;

  const HOST_ID = 'chess-helper-host';
  const DEPTH = 18;
  const MIN_ARROW_DEPTH = 10;

  const state = {
    analyze: false,
    autoMove: false,
    minimized: false,
    closed: false,
    boardFound: false,
    fen: null,
    playingAs: null,
    legal: null,
    pendingFen: null,
    analyzedFen: null,
    best: null,
    bestSan: null,
    lines: [],
    linesFen: null,
    linesDepth: 0,
    score: null,
    depth: 0,
    moving: false,
    moveToken: 0,
    inSync: true,
    status: 'Idle',
    delay: 0,
    think: 1000,
    pick: 0,
    random: false,
    randomFor: null,
    attempts: new Map(),
    blockedKey: null,
    historyLen: 0
  };

  let host = null;
  let root = null;
  const el = {};

  const css = `
    :host { all: initial; }
    .panel {
      position: fixed; width: 250px; box-sizing: border-box;
      top: 90px; right: 16px; left: auto;
      background: #262421; color: #d9d6d1;
      border: 1px solid #3c3934; border-radius: 6px;
      box-shadow: 0 6px 18px rgba(0,0,0,.35);
      font: 12.5px/1.4 system-ui, "Segoe UI", -apple-system, sans-serif;
      user-select: none; overflow: hidden;
    }
    .num { font-variant-numeric: tabular-nums; }

    .bar {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 6px 6px 10px; background: #1e1c1a;
      border-bottom: 1px solid #3c3934; cursor: move;
    }
    .title { font-weight: 600; font-size: 12.5px; color: #ece9e4; }
    .engine-st { flex: 1; font-size: 11px; color: #8c877f; }
    .panel.live .engine-st { color: #9fbf7a; }
    .iconbtn {
      all: unset; box-sizing: border-box; width: 20px; height: 20px; border-radius: 3px;
      display: flex; align-items: center; justify-content: center;
      font-size: 12px; line-height: 1; color: #8c877f; cursor: pointer;
    }
    .iconbtn:hover { background: #34312d; color: #ece9e4; }
    .iconbtn.close:hover { background: #8e3b32; color: #fff; }

    .body { display: flex; flex-direction: column; }
    .panel.min .body { display: none; }
    .sec { padding: 8px 10px; border-bottom: 1px solid #34312d; }
    .sec:last-child { border-bottom: 0; }
    .lbl { font-size: 10.5px; color: #8c877f; margin-bottom: 4px; }

    .row-sw { display: flex; align-items: center; justify-content: space-between; padding: 3px 0; cursor: pointer; }
    .row-sw .nm { color: #ece9e4; }
    .row-sw .st { font-size: 11px; color: #8c877f; margin-left: auto; margin-right: 8px; }
    .row-sw input { position: absolute; opacity: 0; pointer-events: none; }
    .sw {
      position: relative; width: 30px; height: 16px; border-radius: 8px; flex: 0 0 auto;
      background: #4a4640; transition: background .12s;
    }
    .sw::after {
      content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px;
      border-radius: 50%; background: #d9d6d1; transition: transform .12s;
    }
    .row-sw input:checked + .sw { background: #6f9a45; }
    .row-sw input:checked + .sw::after { transform: translateX(14px); background: #fff; }

    .bestrow { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .best { font-size: 22px; font-weight: 700; color: #fff; letter-spacing: .2px; }
    .best.dim { color: #5f5a53; font-weight: 600; font-size: 15px; }
    .ev {
      font-size: 12px; font-weight: 700; padding: 1px 6px; border-radius: 3px;
      background: #eeece8; color: #262421;
    }
    .ev.neg { background: #11100f; color: #eeece8; box-shadow: 0 0 0 1px #4a4640 inset; }
    .ev.none { background: transparent; color: #5f5a53; box-shadow: none; }
    .evalbar { position: relative; height: 6px; margin: 7px 0 4px; background: #403c37; border-radius: 1px; overflow: hidden; }
    .evalbar .fill { position: absolute; left: 0; top: 0; bottom: 0; width: 50%; background: #eeece8; transition: width .3s ease; }
    .evalbar .mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: #8c877f; }
    .meta { display: flex; justify-content: space-between; font-size: 11px; color: #8c877f; }

    .ln { display: flex; align-items: center; gap: 7px; padding: 3px 0; }
    .ln .sq { width: 9px; height: 9px; flex: 0 0 auto; background: var(--c); border: 1px solid rgba(0,0,0,.35); }
    .ln .nm { width: 58px; flex: 0 0 auto; color: #8c877f; font-size: 11.5px; }
    .ln .mv { flex: 1; color: #ece9e4; font-weight: 600; }
    .ln .lev { font-size: 11.5px; color: #b8b3ac; }
    .ln.off .mv, .ln.off .lev { color: #5f5a53; font-weight: 400; }
    .ln .tag { display: none; font-size: 10px; color: #262421; background: #c9a45c; padding: 0 4px; border-radius: 2px; margin-right: 4px; }
    .ln.chosen .tag { display: inline; }

    .auto { display: none; }
    .panel.auto-on .auto { display: block; }
    .pick { display: flex; border: 1px solid #4a4640; border-radius: 4px; overflow: hidden; margin-bottom: 6px; }
    .pick button {
      all: unset; box-sizing: border-box; flex: 1; cursor: pointer; text-align: center;
      padding: 4px 0; font-size: 11.5px; color: #b8b3ac; background: #2c2a26;
      border-right: 1px solid #4a4640; border-bottom: 2px solid transparent;
    }
    .pick button:last-child { border-right: 0; }
    .pick button:hover { background: #34312d; color: #ece9e4; }
    .pick button.on { background: #3a3631; color: #fff; font-weight: 600; border-bottom-color: var(--c); }
    .pick.off { opacity: .4; pointer-events: none; }
    .rnd .hint { display: block; font-size: 10.5px; color: #8c877f; margin-top: -1px; }

    .sl { margin-top: 6px; }
    .sl .row { display: flex; justify-content: space-between; font-size: 11px; color: #8c877f; }
    .sl .v { color: #ece9e4; }
    .sl input[type=range] {
      -webkit-appearance: none; appearance: none; width: 100%; height: 4px; margin: 6px 0 2px;
      border-radius: 2px; outline: none; cursor: pointer;
      background: linear-gradient(90deg, #8c877f 0, #8c877f var(--p, 50%), #403c37 var(--p, 50%));
    }
    .sl input[type=range]::-webkit-slider-thumb {
      -webkit-appearance: none; appearance: none; width: 12px; height: 12px; border-radius: 50%;
      background: #eeece8; border: 1px solid #1e1c1a;
    }

    .foot { font-size: 11px; color: #8c877f; display: flex; flex-direction: column; gap: 2px; }
    .foot b { color: #d9d6d1; font-weight: 600; }
    .boardline.warn .bsync { color: #d7a84a; }
    .status { color: #b8b3ac; min-height: 15px; }
    .status.err { color: #e08a7a; }
  `;

  function buildPanel() {
    if (document.getElementById(HOST_ID)) {
      host = document.getElementById(HOST_ID);
      return;
    }
    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all: initial; position: fixed; z-index: 2147483000; top: 0; left: 0;';
    root = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = css;

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML = `
      <div class="bar">
        <span class="title">Chess Helper</span>
        <span class="engine-st">idle</span>
        <button class="iconbtn min" type="button" title="Minimize">&#8211;</button>
        <button class="iconbtn close" type="button" title="Close">&#10005;</button>
      </div>
      <div class="body">
        <div class="sec">
          <label class="row-sw mode">
            <span class="nm">Analyze</span><span class="st">off</span>
            <input type="checkbox" class="cb-analyze"><span class="sw"></span>
          </label>
          <label class="row-sw mode">
            <span class="nm">AutoMove</span><span class="st">off</span>
            <input type="checkbox" class="cb-auto"><span class="sw"></span>
          </label>
        </div>

        <div class="sec">
          <div class="lbl">Best move</div>
          <div class="bestrow">
            <span class="best dim">-</span>
            <span class="ev none num">-</span>
          </div>
          <div class="evalbar"><div class="fill"></div><div class="mid"></div></div>
          <div class="meta"><span>White / Black</span><span class="dep num">depth -</span></div>
        </div>

        <div class="sec legend">
          <div class="lbl">Arrows</div>
          <div class="ln" style="--c:#3d8bf2"><span class="sq"></span><span class="nm">Best</span><span class="mv">-</span><span class="tag">auto</span><span class="lev num"></span></div>
          <div class="ln" style="--c:#3ec45a"><span class="sq"></span><span class="nm">2nd best</span><span class="mv">-</span><span class="tag">auto</span><span class="lev num"></span></div>
          <div class="ln" style="--c:#f25cb4"><span class="sq"></span><span class="nm">3rd best</span><span class="mv">-</span><span class="tag">auto</span><span class="lev num"></span></div>
        </div>

        <div class="sec auto">
          <div class="lbl">AutoMove plays</div>
          <div class="pick">
            <button type="button" data-pick="0" style="--c:#3d8bf2">Best</button>
            <button type="button" data-pick="1" style="--c:#3ec45a">2nd</button>
            <button type="button" data-pick="2" style="--c:#f25cb4">3rd</button>
          </div>
          <label class="row-sw rnd">
            <span><span class="nm">Random</span><span class="hint">Best, 2nd or 3rd, rolled each move</span></span>
            <input type="checkbox" class="cb-random"><span class="sw"></span>
          </label>
          <div class="sl">
            <div class="row"><span>Delay before move</span><span class="v dval num">0.0 s</span></div>
            <input type="range" class="delay" min="0" max="5" step="0.1" value="0">
          </div>
        </div>

        <div class="sec">
          <div class="sl" style="margin-top:0">
            <div class="row"><span>Engine think time</span><span class="v tval num">1.0 s</span></div>
            <input type="range" class="think" min="0.3" max="5" step="0.1" value="1">
          </div>
        </div>

        <div class="sec foot">
          <span>You play <b class="side">-</b><span class="side-pc"></span></span>
          <span class="boardline">Board <b class="bsync">-</b></span>
          <span class="status">Idle</span>
        </div>
      </div>
    `;

    root.append(style, panel);
    (document.documentElement || document.body).appendChild(host);

    el.panel = panel;
    el.best = panel.querySelector('.best');
    el.ev = panel.querySelector('.ev');
    el.dep = panel.querySelector('.dep');
    el.status = panel.querySelector('.status');
    el.side = panel.querySelector('.side');
    el.boardline = panel.querySelector('.boardline');
    el.bsync = panel.querySelector('.bsync');
    el.cbAnalyze = panel.querySelector('.cb-analyze');
    el.cbAuto = panel.querySelector('.cb-auto');
    el.delay = panel.querySelector('.delay');
    el.delayVal = panel.querySelector('.dval');
    el.think = panel.querySelector('.think');
    el.thinkVal = panel.querySelector('.tval');
    el.evFill = panel.querySelector('.evalbar .fill');
    el.dFill = panel.querySelector('.dfill');
    el.engineSt = panel.querySelector('.engine-st');
    el.sidePc = panel.querySelector('.side-pc');
    el.modeSt = Array.from(panel.querySelectorAll('.mode .st'));
    el.min = panel.querySelector('.min');
    el.close = panel.querySelector('.close');
    el.bar = panel.querySelector('.bar');
    el.legend = Array.from(panel.querySelectorAll('.legend .ln'));
    el.pickBox = panel.querySelector('.pick');
    el.cbRandom = panel.querySelector('.cb-random');
    el.cbRandom.addEventListener('change', () => {
      state.random = el.cbRandom.checked;
      state.randomFor = null;
      state.attempts.clear();
      state.blockedKey = null;
      saveSettings();
      render();
    });
    el.pick = Array.from(panel.querySelectorAll('.pick button'));
    el.pick.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.pick = Number(btn.dataset.pick) || 0;
        state.attempts.clear();
        state.blockedKey = null;
        saveSettings();
        render();
        maybeAutoPlay();
      });
    });

    el.min.addEventListener('click', (e) => {
      e.stopPropagation();
      state.minimized = !state.minimized;
      render();
      saveSettings();
    });

    el.close.addEventListener('click', (e) => {
      e.stopPropagation();
      state.closed = true;
      saveSettings();
      if (host) host.remove();
      host = null;
      state.analyze = false;
      state.autoMove = false;
      state.best = null;
      state.bestSan = null;
      state.depth = 0;
      state.score = null;
      state.status = 'Idle';
      el.panel = null;
      sendArrow();
      stopAnalysis();
    });

    el.cbAnalyze.addEventListener('change', () => {
      state.analyze = el.cbAnalyze.checked;
      startIfNeeded(state.analyze);
      saveSettings();
      render();
    });

    el.cbAuto.addEventListener('change', () => {
      state.autoMove = el.cbAuto.checked;
      startIfNeeded(state.autoMove);
      saveSettings();
      render();
    });

    el.delay.addEventListener('input', () => {
      state.delay = Math.max(0, Number(el.delay.value) * 1000);
      paintSliders();
      saveSettings();
    });

    el.think.addEventListener('input', () => {
      state.think = Math.max(300, Number(el.think.value) * 1000);
      paintSliders();
      saveSettings();
    });

    makeDraggable(panel, el.bar);
  }

  function startIfNeeded(on) {
    if (!on) {
      if (!state.analyze && !state.autoMove) {
        stopAnalysis();
        state.best = null;
        state.bestSan = null;
        state.depth = 0;
        state.score = null;
        sendArrow();
        setStatus('Idle');
      }
      render();
      return;
    }
    state.attempts.clear();
    state.blockedKey = null;
    if (state.fen) requestAnalysis(state.fen);
    if (state.autoMove) maybeAutoPlay();
  }

  function sendArrow() {
    const active = (state.analyze || state.autoMove) && !state.closed;
    let ucis = [];
    if (active && state.lines.length && state.linesFen === state.fen) {
      ucis = state.lines.map((l) => l.uci).filter(Boolean).slice(0, 3);
    } else if (active && state.best) {
      ucis = [state.best];
    }
    window.postMessage({ __ccHelper: true, type: 'arrow', data: { ucis } }, '*');
  }

  function setLines(msg, final) {
    const lines = Array.isArray(msg.lines) ? msg.lines.filter((l) => l && l.uci) : [];
    if (!final) {
      const d = msg.linesDepth || 0;
      if (!lines.length || d < MIN_ARROW_DEPTH) return;
      if (state.linesFen === msg.fen && d <= state.linesDepth) return;
      state.linesDepth = d;
    } else {
      state.linesDepth = 99;
    }
    const same =
      state.linesFen === msg.fen &&
      state.lines.length === lines.length &&
      state.lines.every((l, i) => l.uci === lines[i].uci);
    state.lines = lines;
    state.linesFen = msg.fen;
    if (!same) sendArrow();
  }

  function throwsGame(best, line) {
    if (!best || !line || best === line || !line.score || !best.score) return false;
    if (line.score.type === 'mate') return line.score.value < 0 && !(best.score.type === 'mate' && best.score.value < 0);
    if (best.score.type === 'mate') return best.score.value > 0 && line.score.value < 300;
    return best.score.value - line.score.value > 200;
  }

  function chosenMove() {
    const lines = state.linesFen === state.fen ? state.lines : [];
    if (state.random && lines.length) {
      if (!state.randomFor || state.randomFor.fen !== state.fen) {
        const ok = lines
          .map((l, i) => (l && l.uci && !throwsGame(lines[0], l) ? i : -1))
          .filter((i) => i >= 0);
        const pool = ok.length ? ok : [0];
        state.randomFor = { fen: state.fen, idx: pool[Math.floor(Math.random() * pool.length)] };
      }
      const l = lines[state.randomFor.idx] || lines[0];
      if (l && l.uci) return l.uci;
    }
    for (let i = Math.min(state.pick, lines.length - 1); i >= 0; i--) {
      if (lines[i] && lines[i].uci) return lines[i].uci;
    }
    return state.best;
  }

  function maybeAutoPlay() {
    if (!state.autoMove || state.moving || !state.best || !state.fen) return false;
    if (!state.boardFound || !state.inSync) return false;
    if (!state.playingAs) {
      setStatus('Reading your colour...');
      return false;
    }
    if (!isMyTurn()) return false;
    if (state.analyzedFen && state.analyzedFen !== state.fen) return false;
    const uci = chosenMove();
    const key = state.fen + '|' + uci;
    const tries = state.attempts.get(key) || 0;
    if (tries >= 2) {
      if (state.blockedKey !== key) {
        state.blockedKey = key;
        setStatus('Could not play this move safely');
      }
      return false;
    }
    state.attempts.set(key, tries + 1);
    if (state.attempts.size > 40) {
      state.attempts.delete(state.attempts.keys().next().value);
    }
    const fen = state.fen;
    const token = ++state.moveToken;
    state.moving = true;
    render();
    setTimeout(() => {
      if (token !== state.moveToken) return;
      if (!state.autoMove) {
        state.moving = false;
        render();
        return;
      }
      if (state.fen !== fen || !state.inSync || !isMyTurn() || !state.analyzedFen) {
        state.moving = false;
        setStatus('Board changed - checking again');
        requestAnalysis(state.fen);
        render();
        return;
      }
      window.postMessage({ __ccHelper: true, type: 'play', data: { uci, fen } }, '*');
    }, state.delay);
    setTimeout(() => {
      if (token !== state.moveToken || !state.moving) return;
      state.moving = false;
      setStatus('Board check timed out - reading board');
      render();
    }, state.delay + 9000);
    return true;
  }

  function applySettings(set) {
    if (!set) return;
    state.analyze = !!set.analyze;
    state.autoMove = !!set.autoMove;
    state.minimized = !!set.minimized;
    if (typeof set.delay === 'number') state.delay = Math.max(0, Math.min(5000, set.delay));
    if (typeof set.think === 'number') state.think = Math.max(300, Math.min(5000, set.think));
    if (set.pick === 0 || set.pick === 1 || set.pick === 2) state.pick = set.pick;
    if (typeof set.random === 'boolean') state.random = set.random;
    if (el.cbRandom) el.cbRandom.checked = state.random;
    if (el.cbAnalyze) el.cbAnalyze.checked = state.analyze;
    if (el.cbAuto) el.cbAuto.checked = state.autoMove;
    if (el.delay) el.delay.value = String(state.delay / 1000);
    if (el.think) el.think.value = String(state.think / 1000);
    paintSliders();
    if (set.pos && set.pos.left != null && el.panel) {
      el.panel.style.left = set.pos.left + 'px';
      el.panel.style.top = set.pos.top + 'px';
      el.panel.style.right = 'auto';
    }
  }

  function saveSettings() {
    try {
      let pos = null;
      if (el.panel) {
        const left = parseInt(el.panel.style.left, 10);
        const top = parseInt(el.panel.style.top, 10);
        if (!isNaN(left) && !isNaN(top)) pos = { left, top };
      }
      chrome.storage.local.set({
        ccSettings: {
          analyze: state.analyze,
          autoMove: state.autoMove,
          minimized: state.minimized,
          closed: state.closed,
          delay: state.delay,
          think: state.think,
          pick: state.pick,
          random: state.random,
          pos
        }
      });
    } catch (e) {
    }
  }

  function render() {
    if (!el.panel) return;
    el.panel.classList.toggle('min', state.minimized);
    el.panel.classList.toggle('auto-on', state.autoMove);
    const active = state.analyze || state.autoMove;
    el.panel.classList.toggle('live', active);
    el.min.innerHTML = state.minimized ? '&#9633;' : '&#8211;';
    el.min.title = state.minimized ? 'Restore' : 'Minimize';
    if (el.modeSt) {
      el.modeSt[0].textContent = state.analyze ? 'on' : 'off';
      el.modeSt[1].textContent = state.autoMove ? (state.moving ? 'moving' : 'on') : 'off';
    }
    if (el.engineSt) {
      el.engineSt.textContent = !active ? 'idle' : state.pendingFen ? 'thinking...' : 'ready';
    }
    if (state.best) {
      el.best.textContent = state.bestSan || state.best;
      el.best.classList.remove('dim');
    } else {
      el.best.textContent = state.moving ? 'playing...' : active ? 'thinking...' : '-';
      el.best.classList.add('dim');
    }
    const shownScore = whiteScore();
    el.ev.textContent = formatScore(shownScore) || '-';
    el.ev.classList.toggle('neg', isNegative(shownScore));
    el.ev.classList.toggle('none', !shownScore);
    if (el.evFill) el.evFill.style.width = evalPercent(shownScore) + '%';
    el.dep.textContent = state.depth ? 'depth ' + state.depth : 'depth -';
    if (el.dFill) el.dFill.style.width = Math.min(100, (state.depth / DEPTH) * 100) + '%';
    renderLegend();
    if (el.pick) el.pick.forEach((b, i) => b.classList.toggle('on', i === state.pick));
    if (el.legend) {
      const mark = state.random ? (state.randomFor && state.randomFor.fen === state.fen ? state.randomFor.idx : -1) : state.pick;
      el.legend.forEach((row, i) => row.classList.toggle('chosen', state.autoMove && i === mark));
    }
    if (el.pickBox) el.pickBox.classList.toggle('off', state.random);
    if (el.cbRandom && el.cbRandom.checked !== state.random) el.cbRandom.checked = state.random;
    el.side.textContent =
      state.playingAs === 'w' ? 'White' : state.playingAs === 'b' ? 'Black' : state.boardFound ? 'unknown' : '-';
    if (el.bsync) {
      el.bsync.textContent = !state.boardFound ? 'not found' : state.inSync ? 'in sync' : 'checking';
      el.boardline.classList.toggle('warn', !state.boardFound || !state.inSync);
    }
    el.status.textContent = state.status;
    el.status.classList.toggle('err', /fail|error|not available|waiting/i.test(state.status));
  }

  function evalPercent(score) {
    if (!score) return 50;
    if (score.type === 'mate') return score.value >= 0 ? 100 : 0;
    return Math.round(50 + 50 * Math.tanh(score.value / 400));
  }

  function paintSliders() {
    if (el.delay) {
      const p = (Number(el.delay.value) - 0) / 5;
      el.delay.style.setProperty('--p', p * 100 + '%');
      el.delayVal.textContent = state.delay === 0 ? 'instant' : (state.delay / 1000).toFixed(1) + ' s';
    }
    if (el.think) {
      const p = (Number(el.think.value) - 0.3) / 4.7;
      el.think.style.setProperty('--p', p * 100 + '%');
      el.thinkVal.textContent = (state.think / 1000).toFixed(1) + ' s';
    }
  }

  function renderLegend() {
    if (!el.legend) return;
    const show = state.linesFen === state.fen ? state.lines : [];
    const sign = (state.fen || '').split(' ')[1] === 'b' ? -1 : 1;
    el.legend.forEach((row, i) => {
      const line = show[i];
      const mv = row.querySelector('.mv');
      const ev = row.querySelector('.lev');
      row.classList.toggle('off', !line);
      if (!line) {
        mv.textContent = '-';
        ev.textContent = '';
        return;
      }
      mv.textContent = sanForUci(line.uci) || line.uci;
      const s = line.score ? { type: line.score.type, value: line.score.value * sign } : null;
      ev.textContent = formatScore(s);
      ev.classList.toggle('neg', isNegative(s));
    });
  }

  function setStatus(text) {
    state.status = text;
    if (el.status) {
      el.status.textContent = text;
      el.status.classList.toggle('err', /fail|error|not available|waiting/i.test(text));
    }
  }

  function whiteScore() {
    if (!state.score) return null;
    const turn = (state.fen || '').split(' ')[1];
    const sign = turn === 'b' ? -1 : 1;
    return { type: state.score.type, value: state.score.value * sign };
  }

  function isNegative(score) {
    return !!score && score.value < 0;
  }

  function formatScore(score) {
    if (!score) return '';
    if (score.type === 'mate') {
      if (!score.value) return '#';
      return (score.value > 0 ? '#' : '-#') + Math.abs(score.value);
    }
    const n = score.value / 100;
    return (n >= 0 ? '+' : '') + n.toFixed(2);
  }

  function makeDraggable(panel, handle) {
    let drag = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.iconbtn')) return;
      const r = panel.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      panel.style.left = r.left + 'px';
      panel.style.top = r.top + 'px';
      panel.style.right = 'auto';
      try {
        handle.setPointerCapture(e.pointerId);
      } catch (err) {
      }
      e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const left = Math.max(0, Math.min(window.innerWidth - panel.offsetWidth, e.clientX - drag.dx));
      const top = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - drag.dy));
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
    });
    handle.addEventListener('pointerup', () => {
      if (!drag) return;
      drag = null;
      saveSettings();
    });
  }

  function isMyTurn() {
    const turn = (state.fen || '').split(' ')[1];
    if (!turn) return false;
    if (!state.playingAs) return turn === 'w';
    return turn === state.playingAs;
  }

  function sanForUci(uci) {
    if (!uci || !Array.isArray(state.legal)) return uci;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = uci[4] || '';
    const hits = state.legal.filter((m) => m[0] === from && m[1] === to);
    if (!hits.length) return uci;
    if (promo) {
      const withPromo = hits.find((m) => (m[2] || '').toLowerCase() === promo);
      return (withPromo || hits[0])[3] || uci;
    }
    return hits[0][3] || uci;
  }

  function requestAnalysis(fen) {
    if (!fen) return;
    if (state.pendingFen === fen) return;
    if (state.analyzedFen === fen && state.best) return;
    state.pendingFen = fen;
    try {
      chrome.runtime.sendMessage({ type: 'cc:analyze', fen, depth: DEPTH, movetime: state.think }, () =>
        void chrome.runtime.lastError
      );
    } catch (e) {
      setStatus('Engine not available');
      render();
    }
  }

  function stopAnalysis() {
    state.pendingFen = null;
    try {
      chrome.runtime.sendMessage({ type: 'cc:stop' }, () => void chrome.runtime.lastError);
    } catch (e) {
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'cc:progress') onProgress(msg);
    else if (msg.type === 'cc:result') onResult(msg);
    else if (msg.type === 'cc:toggle-panel') togglePanel();
  });

  function togglePanel() {
    if (state.closed || !host) {
      state.closed = false;
      saveSettings();
      buildPanel();
      applySettings({
        analyze: state.analyze,
        autoMove: state.autoMove,
        minimized: state.minimized,
        pos: null
      });
      render();
      return;
    }
    host.style.display = host.style.display === 'none' ? '' : 'none';
  }

  function onProgress(msg) {
    if (state.closed || (!state.analyze && !state.autoMove)) return;
    if (!msg.fen || msg.fen !== state.fen) return;
    if (msg.depth) state.depth = msg.depth;
    if (msg.score) state.score = msg.score;
    setLines(msg, false);
    render();
  }

  function onResult(msg) {
    if (state.closed || (!state.analyze && !state.autoMove)) return;
    if (!msg.fen || msg.fen !== state.fen) return;
    if (!msg.best) {
      state.best = null;
      state.bestSan = null;
      state.lines = [];
      state.linesDepth = 0;
      sendArrow();
      if (msg.depth) state.depth = msg.depth;
      setStatus('Game over - no move');
      render();
      return;
    }
    state.pendingFen = null;
    state.analyzedFen = msg.fen;
    state.best = msg.best;
    state.bestSan = sanForUci(msg.best);
    if (msg.depth) state.depth = msg.depth;
    if (msg.score) state.score = msg.score;
    setStatus(isMyTurn() ? 'Your move' : "Opponent's turn");
    setLines(msg, true);
    sendArrow();
    render();

    maybeAutoPlay();
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.__ccHelper !== true) return;
    if (e.data.type === 'state') {
      onBoardState(e.data.data);
    } else if (e.data.type === 'move-done') {
      state.moving = false;
      state.bestSan = null;
      setStatus('Move played: ' + e.data.data.uci);
      render();
    } else if (e.data.type === 'move-stale') {
      state.moving = false;
      state.best = null;
      state.bestSan = null;
      state.analyzedFen = null;
      state.pendingFen = null;
      state.depth = 0;
      state.score = null;
      state.lines = [];
      state.linesDepth = 0;
      sendArrow();
      setStatus('Board changed - checking again');
      if (e.data.data && e.data.data.reason) {
        console.info('[Chess Helper] move stopped:', e.data.data.reason);
      }
      if (state.analyze || state.autoMove) requestAnalysis(state.fen);
      render();
    } else if (e.data.type === 'move-failed') {
      state.moving = false;
      state.best = null;
      state.bestSan = null;
      state.analyzedFen = null;
      state.lines = [];
      state.linesDepth = 0;
      sendArrow();
      setStatus('Move not accepted - checking board');
      if (state.analyze || state.autoMove) requestAnalysis(state.fen);
      render();
    }
  });

  function onBoardState(snap) {
    if (!snap || !snap.board || !snap.fen) {
      state.boardFound = false;
      state.inSync = false;
      if (state.analyze || state.autoMove) {
        setStatus('Waiting for board...');
        render();
      }
      return;
    }
    state.boardFound = true;
    const len = snap.historyLength || 0;
    if (len < state.historyLen) {
      state.attempts.clear();
      state.blockedKey = null;
      state.playingAs = null;
    }
    state.historyLen = len;
    if (snap.playingAs) state.playingAs = snap.playingAs;
    state.legal = snap.legal || null;
    state.inSync = snap.inSync !== false;
    if (state.best && !state.bestSan) state.bestSan = sanForUci(state.best);

    if (snap.fen !== state.fen) {
      state.fen = snap.fen;
      state.best = null;
      state.bestSan = null;
      state.depth = 0;
      state.score = null;
      state.pendingFen = null;
      state.analyzedFen = null;
      state.moveToken++;
      state.moving = false;
      sendArrow();
    }

    const active = state.analyze || state.autoMove;
    if (active) {
      if (!state.best) {
        setStatus(
          !state.playingAs ? 'Reading your colour...' : isMyTurn() ? 'Your move' : "Opponent's turn"
        );
      }
      requestAnalysis(state.fen);
    } else if (state.status !== 'Idle') {
      setStatus('Ready');
    }
    render();
  }

  function init() {
    const show = (set) => {
      buildPanel();
      applySettings(set);
      render();
      if (state.analyze || state.autoMove) {
        window.postMessage({ __ccHelper: true, type: 'state-request' }, '*');
      }
    };
    try {
      chrome.storage.local.get('ccSettings', (data) => {
        const set = data && data.ccSettings;
        if (set) {
          state.analyze = !!(set.analyze && !set.closed);
          state.autoMove = !!(set.autoMove && !set.closed);
          state.minimized = !!set.minimized;
          state.closed = !!set.closed;
          if (typeof set.delay === 'number') state.delay = Math.max(0, Math.min(5000, set.delay));
          if (typeof set.think === 'number') state.think = Math.max(300, Math.min(5000, set.think));
          if (set.pick === 0 || set.pick === 1 || set.pick === 2) state.pick = set.pick;
          if (typeof set.random === 'boolean') state.random = set.random;
        }
        if (state.closed) return;
        show(set);
      });
    } catch (e) {
      show(null);
    }
  }

  init();
})();
