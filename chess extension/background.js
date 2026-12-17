let creating = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureEngine() {
  if (creating) return creating;
  creating = (async () => {
    try {
      if (!(await chrome.offscreen.hasDocument())) {
        await chrome.offscreen.createDocument({
          url: 'engine/host.html',
          reasons: ['WORKERS'],
          justification: 'Run the local Stockfish chess engine in a web worker.'
        });
      }
    } catch (err) {
      if (!String(err).includes('single offscreen')) throw err;
    }
  })().finally(() => {
    creating = null;
  });
  return creating;
}

async function forwardToEngine(msg, tries = 25) {
  await ensureEngine();
  for (let i = 0; i < tries; i++) {
    try {
      await chrome.runtime.sendMessage(msg);
      return;
    } catch (e) {
      await sleep(200);
    }
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'cc:analyze') {
    const tabId = sender.tab && sender.tab.id;
    if (tabId == null) return;
    forwardToEngine({ type: 'cc:run', tabId, fen: msg.fen, depth: msg.depth, movetime: msg.movetime }).catch((err) =>
      console.warn('[Chess Helper]', err)
    );
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'cc:stop') {
    const tabId = sender.tab && sender.tab.id;
    forwardToEngine({ type: 'cc:run-stop', tabId }).catch(() => {});
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'cc:result' || msg.type === 'cc:progress') {
    if (msg.tabId == null) return;
    chrome.tabs.sendMessage(msg.tabId, msg).catch(() => {});
    return;
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab || tab.id == null) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'cc:toggle-panel' });
  } catch (e) {
  }
});
