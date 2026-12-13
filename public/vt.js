// Loaded blocking in <head>, before anything else: the browser can abort a cross-document view transition
// (e.g. "opt-in disabled") and reject its promises at pageswap/pagereveal. Nothing awaits them, so mark them handled.
for (const ev of ['pageswap', 'pagereveal']) addEventListener(ev, (e) => { const vt = e.viewTransition; if (vt) for (const p of ['ready', 'finished', 'updateCallbackDone']) vt[p]?.catch?.(() => {}); });
