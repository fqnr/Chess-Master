const MULTI_PV = 3;
const DEFAULT_DEPTH = 18;
const DEFAULT_MOVETIME = 3000;

let worker = null;
let current = null;
let queue = null;
let lastProgress = 0;

function startWorker() {
  worker = new Worker('stockfish-19-lite-single.js');
  worker.onmessage = (event) => {
    const line = typeof event.data === 'string' ? event.data : (event.data && event.data.data) || '';
    if (typeof line === 'string') onLine(line);
  };
  worker.onerror = (err) => {
    console.warn('[Chess Helper] engine error', err && err.message);
  };
  send('uci');
  send('setoption name Threads value 1');
  send('setoption name Hash value 128');
  send('setoption name MultiPV value ' + MULTI_PV);
  send('isready');
}

function send(cmd) {
  if (worker) worker.postMessage(cmd);
}

function parseInfo(line) {
  const info = {};
  const depth = line.match(/\bdepth (\d+)/);
  if (depth) info.depth = Number(depth[1]);
  const cp = line.match(/\bscore cp (-?\d+)/);
  const mate = line.match(/\bscore mate (-?\d+)/);
  if (cp) info.score = { type: 'cp', value: Number(cp[1]) };
  if (mate) info.score = { type: 'mate', value: Number(mate[1]) };
  info.bound = /\b(lowerbound|upperbound)\b/.test(line);
  const multipv = line.match(/\bmultipv (\d+)/);
  info.multipv = multipv ? Number(multipv[1]) : 1;
  const pv = line.match(/\bpv (.+)$/);
  if (pv) info.pv = pv[1].trim().split(' ');
  return info;
}

function copyLines(lines) {
  return lines.filter(Boolean).map((l) => ({ uci: l.uci, score: l.score, depth: l.depth }));
}

function sameDepth(lines, depth) {
  const got = lines.filter(Boolean);
  return got.length > 0 && got.every((l) => l.depth === depth);
}

function sendProgress(job, force) {
  if (job.tabId == null) return;
  const now = Date.now();
  if (!force && now - lastProgress < 150) return;
  lastProgress = now;
  chrome.runtime
    .sendMessage({
      type: 'cc:progress',
      tabId: job.tabId,
      fen: job.fen,
      depth: job.lastDepth || 0,
      score: job.lastScore || null,
      pv: job.lastPv || [],
      lines: job.stable ? job.stable.lines : [],
      linesDepth: job.stable ? job.stable.depth : 0
    })
    .catch(() => {});
}

function finalLines(job, best) {
  let lines = job.stable ? job.stable.lines.slice() : copyLines(job.lines);
  if (best && (!lines.length || lines[0].uci !== best)) {
    const fresh = job.lines[0] && job.lines[0].uci === best ? job.lines[0] : { uci: best, score: job.lastScore, depth: job.lastDepth };
    lines = [{ uci: fresh.uci, score: fresh.score, depth: fresh.depth }].concat(
      lines.filter((l) => l.uci !== best)
    );
  }
  return lines.slice(0, MULTI_PV);
}

function report(job, best) {
  if (job.tabId == null) return;
  chrome.runtime
    .sendMessage({
      type: 'cc:result',
      tabId: job.tabId,
      fen: job.fen,
      best,
      depth: job.lastDepth || 0,
      score: job.lastScore || null,
      pv: job.lastPv || [],
      lines: finalLines(job, best)
    })
    .catch(() => {});
}

function startJob(job) {
  current = job;
  lastProgress = 0;
  send('position fen ' + job.fen);
  send('go depth ' + job.depth + (job.movetime ? ' movetime ' + job.movetime : ''));
}

function onLine(line) {
  if (line.startsWith('bestmove')) {
    const parts = line.split(/\s+/);
    const best = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
    const finished = current;
    current = null;
    if (finished) report(finished, best);
    if (queue) {
      const next = queue;
      queue = null;
      startJob(next);
    }
    return;
  }

  if (!current || !line.startsWith('info')) return;
  const info = parseInfo(line);
  if (info.bound || !info.pv || !info.pv.length || !info.depth) return;
  if (info.multipv < 1 || info.multipv > MULTI_PV) return;

  const job = current;
  if (info.multipv === 1 && info.depth > job.workDepth && job.workDepth > 0 &&
      sameDepth(job.lines, job.workDepth)) {
    job.stable = { depth: job.workDepth, lines: copyLines(job.lines) };
  }
  if (info.multipv === 1) job.workDepth = Math.max(job.workDepth, info.depth);

  job.lines[info.multipv - 1] = { uci: info.pv[0], score: info.score || null, depth: info.depth };

  let finishedDepth = false;
  if (info.multipv === MULTI_PV && sameDepth(job.lines, info.depth) &&
      (!job.stable || job.stable.depth < info.depth)) {
    job.stable = { depth: info.depth, lines: copyLines(job.lines) };
    finishedDepth = true;
  }

  if (info.multipv === 1) {
    job.lastDepth = info.depth;
    if (info.score) job.lastScore = info.score;
    job.lastPv = info.pv;
  }
  sendProgress(job, finishedDepth);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'cc:run') {
    if (!worker) startWorker();
    const job = {
      tabId: msg.tabId,
      fen: msg.fen,
      depth: msg.depth || DEFAULT_DEPTH,
      movetime: msg.movetime || DEFAULT_MOVETIME,
      lastDepth: 0,
      lastScore: null,
      lastPv: [],
      lines: [],
      workDepth: 0,
      stable: null
    };
    if (current) {
      queue = job;
      send('stop');
    } else {
      startJob(job);
    }
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'cc:run-stop') {
    if (msg.tabId == null || (current && current.tabId === msg.tabId)) {
      queue = null;
      if (current) send('stop');
    }
    sendResponse({ ok: true });
    return true;
  }
});

setInterval(() => {}, 60 * 1000);
