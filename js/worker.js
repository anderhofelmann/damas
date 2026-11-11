/* Web Worker: pensa sem travar a tela. */
importScripts('engine.js');
self.onmessage = (e) => {
  const {id, board, side, opts} = e.data;
  try { const r = Damas.think(new Int8Array(board), side, opts); self.postMessage({id, move: r.move, score: r.score, depth: r.depth, nodes: r.nodes, scores: (opts && opts.wantScores && r.scores) ? r.scores.map(x => ({m: x.m, s: x.s})) : undefined}); }
  catch (err) { self.postMessage({id, error: String(err && err.message || err)}); }
};
