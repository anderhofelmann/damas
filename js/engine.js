/* DAMAS — regras brasileiras (8x8, peças comem para trás, dama voadora, lei da maioria) e inteligência artificial.
   Funciona na página e em Web Worker. Casas indexadas 0..63 (linha*8+coluna); linha 0 = topo (lado das pretas), linha 7 = base (lado das brancas).
   Peças: 1 pedra branca, 2 dama branca, -1 pedra preta, -2 dama preta. Brancas sobem (linha diminui) e começam. */
(function (root) {
  'use strict';
  const DR = [-1, -1, 1, 1], DC = [-1, 1, -1, 1];
  const RAY = [];   // RAY[sq][dir] = casas na diagonal, em ordem
  for (let sq = 0; sq < 64; sq++) { const r = sq >> 3, c = sq & 7; RAY[sq] = []; for (let d = 0; d < 4; d++) { const a = []; let rr = r + DR[d], cc = c + DC[d]; while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) { a.push(rr * 8 + cc); rr += DR[d]; cc += DC[d]; } RAY[sq].push(a); } }
  const DARK = []; for (let sq = 0; sq < 64; sq++) if (((sq >> 3) + (sq & 7)) % 2 === 1) DARK.push(sq);
  const FILES = 'abcdefgh';
  const sqName = sq => FILES[sq & 7] + (8 - (sq >> 3));
  const nameSq = n => (8 - Number(n[1])) * 8 + FILES.indexOf(n[0]);

  function initialBoard() {
    const b = new Int8Array(64);
    for (const sq of DARK) { const r = sq >> 3; if (r <= 2) b[sq] = -1; else if (r >= 5) b[sq] = 1; }
    return b;
  }
  const sign = v => v > 0 ? 1 : v < 0 ? -1 : 0;

  /* ── geração de lances ─────────────────────────────────────────── */
  function genMoves(b, side) {
    const caps = genCaptures(b, side);
    if (caps.length) return caps;
    const out = [];
    for (let i = 0; i < DARK.length; i++) {
      const sq = DARK[i], p = b[sq]; if (sign(p) !== side) continue;
      if (p === side) {   // pedra: anda uma casa para a frente
        const d0 = side === 1 ? 0 : 2;
        for (let k = 0; k < 2; k++) { const ray = RAY[sq][d0 + k]; if (ray.length && b[ray[0]] === 0) { const to = ray[0], tr = to >> 3; out.push({from: sq, to, path: [to], caps: [], capv: [], promo: (side === 1 && tr === 0) || (side === -1 && tr === 7)}); } }
      } else {            // dama: desliza
        for (let d = 0; d < 4; d++) { const ray = RAY[sq][d]; for (let j = 0; j < ray.length; j++) { if (b[ray[j]] !== 0) break; out.push({from: sq, to: ray[j], path: [ray[j]], caps: [], capv: [], promo: false}); } }
      }
    }
    return out;
  }

  function genCaptures(b, side) {
    let best = 0, res = [];
    for (let i = 0; i < DARK.length; i++) {
      const from = DARK[i], p = b[from]; if (sign(p) !== side) continue;
      const king = p === 2 * side; b[from] = 0;   // a peça sai da casa de origem durante a captura
      const capSet = new Uint8Array(64), path = [], caps = [], capv = [];
      const dfs = (cur) => {
        let found = false;
        for (let d = 0; d < 4; d++) {
          const ray = RAY[cur][d];
          if (!king) {
            if (ray.length < 2) continue; const a = ray[0], l = ray[1], v = b[a];
            if (v !== 0 && sign(v) === -side && !capSet[a] && b[l] === 0) { found = true; capSet[a] = 1; path.push(l); caps.push(a); capv.push(v); dfs(l); path.pop(); caps.pop(); capv.pop(); capSet[a] = 0; }
          } else {
            let j = 0; while (j < ray.length && b[ray[j]] === 0) j++;
            if (j >= ray.length) continue; const a = ray[j], v = b[a];
            if (sign(v) !== -side || capSet[a]) continue;
            for (let k = j + 1; k < ray.length && b[ray[k]] === 0; k++) { const l = ray[k]; found = true; capSet[a] = 1; path.push(l); caps.push(a); capv.push(v); dfs(l); path.pop(); caps.pop(); capv.pop(); capSet[a] = 0; }
          }
        }
        if (!found && caps.length) {   // sequência completa
          if (caps.length > best) { best = caps.length; res = []; }
          if (caps.length === best) { const to = path[path.length - 1], tr = to >> 3; res.push({from, to, path: path.slice(), caps: caps.slice(), capv: capv.slice(), promo: !king && ((side === 1 && tr === 0) || (side === -1 && tr === 7))}); }
        }
      };
      dfs(from); b[from] = p;
    }
    return res;
  }

  function applyMove(b, m) {   // devolve o valor que estava na casa de destino (sempre 0) — o desfazer usa m.capv
    const p = b[m.from]; b[m.from] = 0; for (let i = 0; i < m.caps.length; i++) b[m.caps[i]] = 0;
    b[m.to] = m.promo ? p * 2 : p;
  }
  function undoMove(b, m) {
    const p = b[m.to]; b[m.to] = 0; b[m.from] = m.promo ? p / 2 : p;
    for (let i = 0; i < m.caps.length; i++) b[m.caps[i]] = m.capv[i];
  }

  /* ── avaliação (do ponto de vista das brancas) ─────────────────── */
  function evaluate(b) {
    let s = 0, wm = 0, bm = 0, wk = 0, bk = 0;
    for (let i = 0; i < DARK.length; i++) {
      const sq = DARK[i], v = b[sq]; if (!v) continue; const r = sq >> 3, c = sq & 7, cen = (c >= 2 && c <= 5 ? 1 : 0) + (r >= 2 && r <= 5 ? 1 : 0);
      if (v === 1) { wm++; const adv = 7 - r; s += 100 + adv * 4 + (adv >= 5 ? adv * 3 : 0) + cen * 3 + (r === 7 ? 7 : 0) - ((c === 0 || c === 7) ? 0 : 0); }
      else if (v === -1) { bm++; const adv = r; s -= 100 + adv * 4 + (adv >= 5 ? adv * 3 : 0) + cen * 3 + (r === 0 ? 7 : 0); }
      else if (v === 2) { wk++; s += 310 + cen * 5 + (r + c === 7 ? 14 : 0); }
      else { bk++; s -= 310 + cen * 5 + (r + c === 7 ? 14 : 0); }
    }
    const wt = wm + wk, bt = bm + bk;
    if (wt && bt) { if (wt > bt) s += (wt - bt) * 6 + (bt <= 2 ? 40 : 0); else if (bt > wt) s -= (bt - wt) * 6 + (wt <= 2 ? 40 : 0); }
    return s;
  }

  /* ── hash de Zobrist (2 x 32 bits combinados em 52) ────────────── */
  let seed = 123456789; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed >>> 0; };
  const ZL = [], ZH = []; for (let i = 0; i < 64 * 5; i++) { ZL.push(rnd()); ZH.push(rnd() & 0xFFFFF); }
  const SIDEL = rnd(), SIDEH = rnd() & 0xFFFFF;
  const pidx = v => v + 2;   // -2..2 -> 0..4
  function hashOf(b, side) { let l = side === 1 ? 0 : SIDEL, h = side === 1 ? 0 : SIDEH; for (let i = 0; i < DARK.length; i++) { const sq = DARK[i], v = b[sq]; if (v) { l ^= ZL[sq * 5 + pidx(v)]; h ^= ZH[sq * 5 + pidx(v)]; } } return (l >>> 0) + h * 4294967296; }

  /* ── busca ─────────────────────────────────────────────────────── */
  const MATE = 100000;
  let nodes = 0, deadline = 0, aborted = false, TT = new Map(), hist = new Int32Array(64 * 64), gb = null;
  function orderMoves(moves, ttMove) {
    for (let i = 0; i < moves.length; i++) { const m = moves[i]; let sc = m.caps.length * 1000 + hist[m.from * 64 + m.to]; if (m.promo) sc += 500; const c = m.to & 7, r = m.to >> 3; sc += (c >= 2 && c <= 5 && r >= 2 && r <= 5) ? 8 : 0; if (ttMove && m.from === ttMove.from && m.to === ttMove.to && m.caps.length === ttMove.caps.length) sc += 100000; m.o = sc; }
    moves.sort((a, b) => b.o - a.o);
  }
  function negamax(side, depth, alpha, beta, ply) {
    nodes++; if ((nodes & 1023) === 0 && Date.now() > deadline) aborted = true; if (aborted) return 0;
    const b = gb, moves = genMoves(b, side);
    if (!moves.length) return -MATE + ply;
    const forced = moves[0].caps.length > 0;
    if (depth <= 0) { if (!forced || ply > 40) return side * evaluate(b); depth = 1; }   // extensão: não para no meio de uma troca
    const key = hashOf(b, side), e = TT.get(key); let ttMove = null;
    if (e) { ttMove = e.m; if (e.d >= depth && ply > 0) { if (e.f === 0) return e.s; if (e.f === 1 && e.s >= beta) return e.s; if (e.f === 2 && e.s <= alpha) return e.s; } }
    orderMoves(moves, ttMove);
    let bestS = -Infinity, bestM = null; const a0 = alpha;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i]; applyMove(b, m);
      const s = -negamax(-side, depth - 1, -beta, -alpha, ply + 1);
      undoMove(b, m); if (aborted) return 0;
      if (s > bestS) { bestS = s; bestM = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) { hist[m.from * 64 + m.to] += depth * depth; break; }
    }
    TT.set(key, {d: depth, s: bestS, f: bestS <= a0 ? 2 : bestS >= beta ? 1 : 0, m: bestM});
    return bestS;
  }

  const LEVELS = {
    1: {depth: 1, time: 300, noise: 140, blunder: 0.45},
    2: {depth: 2, time: 400, noise: 70, blunder: 0.15},
    3: {depth: 4, time: 700, noise: 28, blunder: 0},
    4: {depth: 8, time: 1300, noise: 0, blunder: 0},
    5: {depth: 16, time: 2600, noise: 0, blunder: 0},
  };
  /** Melhor lance para `side`. opts: {level, time, depth, noise}. Devolve {move, score, depth, nodes, scores}. */
  function think(board, side, opts) {
    opts = opts || {}; const cfg = Object.assign({}, LEVELS[opts.level || 3], opts);
    gb = Int8Array.from(board); nodes = 0; aborted = false; hist.fill(0); if (TT.size > 400000) TT = new Map();
    const moves = genMoves(gb, side); if (!moves.length) return {move: null, score: -MATE, depth: 0, nodes: 0};
    if (moves.length === 1) return {move: moves[0], score: 0, depth: 0, nodes: 0, scores: [{m: moves[0], s: 0}]};
    deadline = Date.now() + cfg.time;
    let best = null, bestScore = 0, doneDepth = 0, scores = null;
    const useAll = cfg.noise > 0 || cfg.blunder > 0 || cfg.all;
    for (let d = 1; d <= cfg.depth; d++) {
      orderMoves(moves, best);
      let alpha = -Infinity, curBest = null, curScore = -Infinity; const sc = [];
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i]; applyMove(gb, m);
        const s = -negamax(-side, d - 1, -Infinity, useAll ? Infinity : -alpha, 1);
        undoMove(gb, m); if (aborted) break;
        sc.push({m, s}); if (s > curScore) { curScore = s; curBest = m; }
        if (!useAll && s > alpha) alpha = s;
      }
      if (aborted) break;
      best = curBest; bestScore = curScore; doneDepth = d; scores = sc;
      if (Math.abs(bestScore) > MATE - 100) break;
    }
    if (!best) { best = moves[0]; scores = moves.map(m => ({m, s: 0})); }
    let chosen = best;
    if (useAll && scores) {
      const rs = scores.map(x => ({m: x.m, s: x.s + (cfg.noise ? (Math.random() + Math.random() + Math.random() - 1.5) * 2 * cfg.noise : 0)}));
      rs.sort((a, b2) => b2.s - a.s); chosen = rs[0].m;
      if (cfg.blunder && Math.random() < cfg.blunder) { const pool = rs.slice(0, Math.min(rs.length, 4)); chosen = pool[Math.floor(Math.random() * pool.length)].m; }
    } else if (cfg.varied && scores) {   // varia a abertura: entre lances quase iguais, sorteia um
      const near = scores.filter(x => x.s >= bestScore - cfg.varied); chosen = near[Math.floor(Math.random() * near.length)].m;
    }
    return {move: chosen, score: bestScore, depth: doneDepth, nodes, scores};
  }

  root.Damas = {initialBoard, genMoves, applyMove, undoMove, evaluate, think, hashOf, sqName, nameSq, DARK, LEVELS, sign, RAY};
  if (typeof module !== 'undefined') module.exports = root.Damas;
})(typeof self !== 'undefined' ? self : this);
