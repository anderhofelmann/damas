/* DAMAS — interface, contas, partida contra o computador, dicas e treinador. */
(function () {
  'use strict';
  const D = window.Damas, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const LV = [
    {n: 1, name: 'Aprendiz', desc: 'Erra bastante e deixa peças soltas. Ideal para aprender as regras.', stars: '★☆☆☆☆'},
    {n: 2, name: 'Amador', desc: 'Joga o básico, mas ainda cai em armadilhas simples.', stars: '★★☆☆☆'},
    {n: 3, name: 'Intermediário', desc: 'Enxerga trocas curtas e pune descuidos.', stars: '★★★☆☆'},
    {n: 4, name: 'Avançado', desc: 'Calcula várias jogadas à frente. Exige atenção.', stars: '★★★★☆'},
    {n: 5, name: 'Mestre', desc: 'Joga no limite do tempo, quase sem erros.', stars: '★★★★★'},
  ];
  const THEMES = ['madeira', 'verde', 'azul', 'grafite'];
  const S = {user: null, csrf: '', google: '', prefs: {theme: 'madeira', sound: true, hints: false}};
  try { const p = JSON.parse(localStorage.getItem('dm_prefs') || 'null'); if (p) Object.assign(S.prefs, p); } catch (e) {}
  let menuLevel = Number(localStorage.getItem('dm_level')) || 2, menuColor = localStorage.getItem('dm_color') || 'w', menuMode = localStorage.getItem('dm_mode') === '2p' ? '2p' : 'ai';

  /* ── API ─────────────────────────────────────────────────────── */
  // GET com endereço único e sem cache: o service worker do site (WordPress) devolvia respostas antigas,
  // com o login e o código de segurança vencidos
  async function api(path, body, retried) {
    const get = body === undefined;
    const opt = get ? {credentials: 'same-origin', cache: 'no-store'} : {method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': S.csrf}, body: JSON.stringify(body)};
    const url = 'api/' + path + (get ? (path.includes('?') ? '&' : '?') + '_=' + Date.now() : '');
    try {
      const r = await fetch(url, opt); const j = await r.json().catch(() => ({}));
      // código de segurança vencido: busca um novo e tenta mais uma vez
      if (r.status === 403 && !get && !retried) { const me = await api('me.php'); if (me.csrf) { S.csrf = me.csrf; return api(path, body, true); } }
      if (!r.ok && !j.error) j.error = 'Erro ' + r.status; return j;
    } catch (e) { return {error: 'Sem conexão com o servidor.'}; }
  }
  async function loadMe() { const j = await api('me.php'); if (j.csrf) S.csrf = j.csrf; S.google = j.google_client_id || ''; S.user = j.logged ? j.user : null; if (S.user && S.user.prefs) { Object.assign(S.prefs, S.user.prefs); } return j; }
  function savePrefs() { try { localStorage.setItem('dm_prefs', JSON.stringify(S.prefs)); } catch (e) {} if (S.user) api('save.php', {action: 'prefs', prefs: S.prefs}); }

  /* ── tela, aviso, modal ───────────────────────────────────────── */
  function show(id) { for (const s of ['auth', 'menu', 'game']) $('#' + s).hidden = s !== id; $('#loading').hidden = true; window.scrollTo(0, 0); }
  let toastT; function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 3200); }
  function modal(html, onClose) { $('#mBody').innerHTML = html; $('#modal').hidden = false; modal.onClose = onClose || null; const f = $('#mBody').querySelector('input,button'); if (f && window.innerWidth > 700) f.focus(); }
  function closeModal() { $('#modal').hidden = true; const cb = modal.onClose; modal.onClose = null; if (cb) cb(); }
  $('#mClose').onclick = closeModal; $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  /* ── som (tudo sintetizado) ───────────────────────────────────── */
  let AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
  function tone(f, t0, dur, type, vol) { const a = ac(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, a.currentTime + t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur); o.connect(g); g.connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05); }
  function knock(vol) { const a = ac(); if (!a) return; const n = a.createBufferSource(), len = a.sampleRate * 0.08, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); n.buffer = b; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = a.createGain(); g.gain.value = vol || 0.5; n.connect(f); f.connect(g); g.connect(a.destination); n.start(); tone(140, 0, 0.09, 'sine', 0.25); }
  function sfx(n) { if (!S.prefs.sound) return; if (n === 'move') knock(0.5); else if (n === 'cap') { knock(0.7); setTimeout(() => knock(0.5), 70); } else if (n === 'king') { [660, 880, 1320].forEach((f, i) => tone(f, i * 0.09, 0.3, 'triangle', 0.16)); } else if (n === 'win') { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.4, 'triangle', 0.18)); } else if (n === 'lose') { [392, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.5, 'sine', 0.18)); } else if (n === 'click') tone(700, 0, 0.05, 'square', 0.05); else if (n === 'bad') tone(160, 0, 0.18, 'sawtooth', 0.1); }
  function syncTop() { $('#btnSound').textContent = S.prefs.sound ? '🔊' : '🔇'; document.body.className = 'theme-' + S.prefs.theme; }

  /* ── motor: worker com reserva ────────────────────────────────── */
  let worker = null, wid = 0; const pend = new Map();
  try { worker = new Worker('js/worker.js?v=2'); worker.onmessage = e => { const p = pend.get(e.data.id); if (p) { pend.delete(e.data.id); p(e.data); } }; worker.onerror = () => { worker = null; }; } catch (e) { worker = null; }
  function think(board, side, opts) {
    if (worker) return new Promise(res => { const id = ++wid; pend.set(id, res); worker.postMessage({id, board: Array.from(board), side, opts}); });
    return new Promise(res => setTimeout(() => { const r = D.think(board, side, opts); res({move: r.move, score: r.score, depth: r.depth, scores: opts && opts.wantScores ? r.scores : undefined}); }, 30));
  }

  /* ── partida ──────────────────────────────────────────────────── */
  const G = {mode: 'ai', level: 2, me: 1, board: null, side: 1, hist: [], log: [], over: false, busy: false, sel: null, token: 0, hint: null, hintsUsed: false, undoUsed: false, hints: false, kingOnly: 0, hashes: [], last: null, moves: []};
  const els = new Map(); let sqEls = [];
  const vsAI = () => G.mode !== '2p';
  const flip = () => vsAI() && G.me === -1;   // a dois, as brancas ficam sempre embaixo
  const disp = sq => { const r = sq >> 3, c = sq & 7; return flip() ? [7 - r, 7 - c] : [r, c]; };
  const fmt = m => { const names = [D.sqName(m.from)].concat(m.path.map(D.sqName)); return names.join(m.caps.length ? ':' : '-'); };
  const sameMove = (a, b) => a.from === b.from && a.path.join() === b.path.join();

  function buildBoard() {
    const bd = $('#board'); bd.innerHTML = ''; sqEls = [];
    for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) { const sq = flip() ? (7 - dr) * 8 + (7 - dc) : dr * 8 + dc, d = document.createElement('div'); d.className = 'sq' + ((dr + dc) % 2 ? ' d' : ''); d.dataset.sq = sq; bd.appendChild(d); sqEls[sq] = d; }
    const fr = $('#frame'); let pc = $('#pieces'); if (pc) pc.remove(); pc = document.createElement('div'); pc.id = 'pieces'; pc.className = 'pieces'; fr.insertBefore(pc, $('#arrow'));
    $('#files').innerHTML = [...'abcdefgh'].map((l, i) => `<span>${flip() ? 'abcdefgh'[7 - i] : l}</span>`).join('');
    $('#ranks').innerHTML = [8, 7, 6, 5, 4, 3, 2, 1].map(n => `<span>${flip() ? 9 - n : n}</span>`).join('');
  }
  function setPos(el, sq) { const [r, c] = disp(sq); el.style.setProperty('--x', c); el.style.setProperty('--y', r); el.dataset.sq = sq; }
  function mkPiece(sq, v) { const el = document.createElement('div'); el.className = 'piece ' + (v > 0 ? 'w' : 'b') + (Math.abs(v) === 2 ? ' k' : ''); el.innerHTML = '<div class="disc"></div>'; setPos(el, sq); $('#pieces').appendChild(el); els.set(sq, el); return el; }
  function syncPieces() { $('#pieces').innerHTML = ''; els.clear(); for (const sq of D.DARK) if (G.board[sq]) mkPiece(sq, G.board[sq]); }
  function clearMarks() { for (const e of sqEls) if (e) e.classList.remove('sel', 'tg', 'hf', 'ht'); els.forEach(e => e.classList.remove('sel', 'can')); $('#arrow').classList.remove('on'); }
  function markLast() { sqEls.forEach(e => e && e.classList.remove('last')); if (G.last) G.last.forEach(sq => sqEls[sq].classList.add('last')); }

  function newGame(opts) {
    Object.assign(G, {mode: opts.mode === '2p' ? '2p' : 'ai', level: opts.level, me: opts.me, board: D.initialBoard(), side: 1, hist: [], log: [], over: false, busy: false, sel: null, token: G.token + 1, hint: null, hintsUsed: !!opts.hintsUsed, undoUsed: !!opts.undoUsed, hints: !!opts.hints, kingOnly: 0, last: null});
    G.hashes = [D.hashOf(G.board, 1)];
    buildBoard(); syncPieces(); renderMoves(); updateBars(); $('#btnDraw').hidden = !vsAI(); $('#optHintsGame').checked = G.hints; $('#coachCard').hidden = !G.hints; $('#coachText').innerHTML = '';
    show('game'); markLast();
  }
  function restoreGame(sv) {
    newGame({mode: sv.mode, level: sv.level, me: sv.color === 'b' ? -1 : 1, hints: sv.hints, hintsUsed: sv.hints_used, undoUsed: sv.undo_used});
    for (const arr of sv.moves) { const mvs = D.genMoves(G.board, G.side), m = mvs.find(x => x.from === arr[0] && x.path.join() === arr.slice(1).join()); if (!m) break; applyLogic(m); }
    syncPieces(); renderMoves(); updateBars(); markLast();
  }
  /* aplica o lance só na lógica (sem animação) */
  function applyLogic(m) {
    const wasKing = Math.abs(G.board[m.from]) === 2;
    G.hist.push({board: Int8Array.from(G.board), side: G.side, kingOnly: G.kingOnly, last: G.last, hashes: G.hashes.length});
    G.log.push({t: fmt(m), p: [m.from].concat(m.path), side: G.side});
    D.applyMove(G.board, m); G.kingOnly = (wasKing && !m.caps.length) ? G.kingOnly + 1 : 0; G.side = -G.side; G.last = [m.from].concat(m.path); G.hashes.push(D.hashOf(G.board, G.side));
  }
  async function doMove(m) {
    G.busy = true; clearMarks(); G.hint = null; const my = G.token;
    const el = els.get(m.from); els.delete(m.from); const ap = D.sqName(m.from);
    if (el) { el.style.zIndex = 5; for (let i = 0; i < m.path.length; i++) { setPos(el, m.path[i]); await sleep(m.caps.length ? 250 : 240); if (G.token !== my) return; if (m.caps[i] !== undefined) { const ce = els.get(m.caps[i]); els.delete(m.caps[i]); if (ce) { ce.classList.add('gone'); setTimeout(() => ce.remove(), 320); } sfx('cap'); } else sfx('move'); } el.style.zIndex = ''; }
    applyLogic(m); if (el) { els.set(m.to, el); if (m.promo) { el.classList.add('k', 'crown'); sfx('king'); setTimeout(() => el.classList.remove('crown'), 700); } }
    markLast(); renderMoves(); updateBars(); G.busy = false; persist(); afterMove();
  }
  function counts() { let w = 0, b = 0; for (const sq of D.DARK) { const v = G.board[sq]; if (v > 0) w++; else if (v < 0) b++; } return {w, b}; }
  function updateBars() {
    const c = counts(), me = G.me, opp = -me, mine = me === 1 ? c.w : c.b, theirs = me === 1 ? c.b : c.w, lv = LV[G.level - 1];
    const cap = (n, col) => `<span class="cap">${('<i class="' + col + '"></i>').repeat(12 - n)}</span>`;
    if (!vsAI()) {   // a dois: pretas em cima, brancas embaixo
      $('#barOpp').innerHTML = `<div class="av">⚫</div><div class="nm">Jogador 2<small>Pretas</small></div>${cap(c.w, 'w')}`;
      $('#barMe').innerHTML = `<div class="av">⚪</div><div class="nm">Jogador 1<small>Brancas</small></div>${cap(c.b, 'b')}`;
      $('#barOpp').classList.toggle('active', !G.over && G.side === -1); $('#barMe').classList.toggle('active', !G.over && G.side === 1);
      return;
    }
    $('#barOpp').innerHTML = `<div class="av">💻</div><div class="nm">Computador<small>Nível ${lv.n} · ${lv.name}</small></div>${cap(mine, me === 1 ? 'w' : 'b')}`;
    $('#barMe').innerHTML = `<div class="av">🙂</div><div class="nm">${esc(S.user ? S.user.name : 'Você')}<small>${me === 1 ? 'Brancas' : 'Pretas'}</small></div>${cap(theirs, me === 1 ? 'b' : 'w')}`;
    $('#barOpp').classList.toggle('active', !G.over && G.side === opp); $('#barMe').classList.toggle('active', !G.over && G.side === me);
  }
  function renderMoves() {
    const ol = $('#moveList'); let h = ''; for (let i = 0; i < G.log.length; i += 2) h += `<li><span class="no">${i / 2 + 1}.</span><span class="mv${i === G.log.length - 1 ? ' cur' : ''}">${G.log[i].t}</span><span class="mv${i + 1 === G.log.length - 1 ? ' cur' : ''}">${G.log[i + 1] ? G.log[i + 1].t : ''}</span></li>`;
    ol.innerHTML = h; const mv = $('.moves'); mv.scrollTop = mv.scrollHeight;
  }
  function setTurn(html, me) { $('#turnText').innerHTML = html; $('#turnCard').classList.toggle('me', !!me); }

  async function afterMove() {
    if (G.over) return;
    const moves = D.genMoves(G.board, G.side);
    if (!vsAI()) G.me = G.side;   // a dois: quem joga é sempre "a vez"
    if (!moves.length) return vsAI() ? finish(G.side === G.me ? 'loss' : 'win', G.side === G.me ? 'Você ficou sem lances.' : 'O computador ficou sem lances.') : finish2(-G.side, `As ${G.side === 1 ? 'brancas' : 'pretas'} ficaram sem lances.`);
    if (G.kingOnly >= 40) return finish('draw', '20 lances seguidos só com damas, sem captura.');
    const h = G.hashes[G.hashes.length - 1]; if (G.hashes.filter(x => x === h).length >= 3) return finish('draw', 'A mesma posição se repetiu 3 vezes.');
    G.moves = moves;
    if (G.side === G.me) humanTurn(moves); else aiTurn();
  }
  function humanTurn(moves) {
    G.busy = false; G.sel = null; const forced = moves[0].caps.length > 0;
    setTurn(`<b>${vsAI() ? 'Sua vez' : 'Vez do jogador ' + (G.me === 1 ? '1' : '2')}</b> (${G.me === 1 ? 'brancas' : 'pretas'})<small>${forced ? '⚠ Captura obrigatória' + (moves[0].caps.length > 1 ? ' — a que come mais peças' : '') : 'Toque em uma peça para ver as jogadas.'}</small>`, true);
    if (forced) new Set(moves.map(m => m.from)).forEach(sq => { const e = els.get(sq); if (e) e.classList.add('can'); });
    if (G.hints) requestHint();
  }
  async function aiTurn() {
    G.busy = true; const my = G.token, lv = LV[G.level - 1]; setTurn(`<b>Computador</b> está jogando…<small>Nível ${lv.n} · ${lv.name}</small>`, false); $('#thinking').hidden = false;
    const t0 = performance.now(), r = await think(G.board, G.side, {level: G.level, varied: (G.level >= 3 && G.log.length < 8) ? 8 : 0});
    await sleep(Math.max(0, 520 - (performance.now() - t0))); $('#thinking').hidden = true; if (G.token !== my || G.over) return;
    if (!r.move) return finish('win', 'O computador ficou sem lances.');
    await doMove(r.move);
  }

  /* ── entrada do jogador ───────────────────────────────────────── */
  $('#frame').addEventListener('click', e => { const t = e.target.closest('.piece') || e.target.closest('.sq'); if (!t) return; onSquare(Number(t.dataset.sq)); });
  function onSquare(sq) {
    if (G.over || G.busy || G.side !== G.me || !G.moves.length) return;
    const own = Math.sign(G.board[sq]) === G.me;
    if (G.sel) {
      const nxt = G.sel.cands.filter(m => m.path[G.sel.step] === sq);
      if (nxt.length) { G.sel.cands = nxt; G.sel.step++; if (nxt.length === 1 && nxt[0].path.length === G.sel.step) { const m = nxt[0]; G.sel = null; coachAfter(m); if (G.coachNote) $('#coachText').innerHTML = G.coachNote + (vsAI() ? '<p class="sub">Aguarde a resposta do computador…</p>' : ''); return doMove(m); } return showTargets(); }
    }
    if (own) { const c = G.moves.filter(m => m.from === sq); if (!c.length) { if (G.moves[0].caps.length) toast('Você precisa fazer a captura obrigatória.', true); else toast('Essa peça está bloqueada.', true); sfx('bad'); return; } clearMarks(); if (G.moves[0].caps.length) new Set(G.moves.map(m => m.from)).forEach(s => { const e = els.get(s); if (e) e.classList.add('can'); }); G.sel = {from: sq, cands: c, step: 0}; sfx('click'); return showTargets(); }
    if (G.sel) { G.sel = null; clearMarks(); if (G.hints && G.hint) showHint(G.hint); }
  }
  function showTargets() {
    clearMarks(); const s = G.sel, el = els.get(s.from); sqEls[s.from].classList.add('sel'); if (el) el.classList.add('sel');
    for (let i = 0; i < s.step; i++) sqEls[s.cands[0].path[i]].classList.add('sel');
    new Set(s.cands.map(m => m.path[s.step])).forEach(t => sqEls[t].classList.add('tg'));
    if (s.step) toast('Continue a captura: escolha a próxima casa.');
  }

  /* ── dicas e treinador ────────────────────────────────────────── */
  async function requestHint(force) {
    if (!G.hints && !force) return; const my = G.token; $('#coachCard').hidden = false;
    $('#coachText').innerHTML = '<p class="sub">Analisando a posição…</p>';
    G.hintP = think(G.board, G.me, {level: 4, depth: 9, time: 1000, all: true, noise: 0, blunder: 0, wantScores: true}); const r = await G.hintP;
    if (G.token !== my || G.side !== G.me || !r.move) return;
    G.hint = r; G.hintsUsed = true; showHint(r);
  }
  function showHint(r) {
    clearMarks(); const m = r.move; sqEls[m.from].classList.add('hf'); sqEls[m.path[0]].classList.add('ht'); m.path.forEach(s => sqEls[s].classList.add('ht'));
    const pts = [m.from].concat(m.path).map(sq => { const [rr, cc] = disp(sq); return (cc + 0.5) + ',' + (rr + 0.5); }); $('#arrowLine').setAttribute('points', pts.join(' ')); $('#arrow').classList.add('on');
    if (G.moves[0] && G.moves[0].caps.length) new Set(G.moves.map(x => x.from)).forEach(sq => { const e = els.get(sq); if (e) e.classList.add('can'); });
    $('#coachText').innerHTML = (G.coachNote || '') + `<p><span class="tag good">Dica</span><b>${fmt(m)}</b></p><p>${explain(m, r)}</p>`;
  }
  function explain(m, r) {
    const side = G.me, parts = [], n = G.moves.length;
    if (n === 1) return 'É a única jogada possível' + (m.caps.length ? ' (captura obrigatória).' : '.');
    if (m.caps.length) parts.push(`Captura ${m.caps.length} peça${m.caps.length > 1 ? 's' : ''}${m.caps.length > 1 ? ' — a regra da maioria obriga a escolher o caminho que come mais' : ' (captura obrigatória)'}.`);
    if (m.promo) parts.push('A pedra chega à última casa e vira <b>dama</b>: ela anda e captura por toda a diagonal.');
    const b2 = Int8Array.from(G.board); D.applyMove(b2, m); const reply = D.genMoves(b2, -side), threats = reply.filter(x => x.caps.length), hit = threats.some(x => x.caps.includes(m.to)), lose = threats.length ? Math.max(...threats.map(x => x.caps.length)) : 0;
    if (!threats.length) parts.push('Jogada <b>segura</b>: o adversário não consegue capturar nada em seguida.');
    else if (r.score > 120 || (m.caps.length && lose < m.caps.length)) parts.push(`O adversário pode responder capturando ${lose}, mas a troca compensa: você sai na frente.`);
    else if (hit) parts.push('A peça movida pode ser capturada, porém é a troca que o computador avalia como a melhor.');
    const cc = m.to & 7, rr = m.to >> 3; if (!m.caps.length && !m.promo) { if (cc >= 2 && cc <= 5 && rr >= 2 && rr <= 5) parts.push('Ocupa o <b>centro</b> do tabuleiro, onde as peças têm mais opções.'); else if (cc === 0 || cc === 7) parts.push('Peça na borda: não pode ser capturada de lado.'); if ((side === 1 && m.from >> 3 === 7) || (side === -1 && m.from >> 3 === 0)) parts.push('Atenção: sair da fileira de trás abre caminho para o adversário virar dama; só vale se for necessário.'); }
    if (r.score >= 180) parts.push('A análise indica <b>vantagem de material</b> nessa linha.'); else if (r.score <= -180) parts.push('A posição está difícil; este é o lance que mais resiste.');
    return parts.join(' ') || 'É o lance que a análise considera mais forte neste momento.';
  }
  function coachAfter(m) {   // avalia o lance que o jogador acabou de fazer, usando a análise da posição
    if (!G.hints || !G.hint || !G.hint.scores) { G.coachNote = ''; return; }
    const sc = G.hint.scores, best = sc.reduce((a, b) => (b.s > a.s ? b : a), sc[0]), played = sc.find(x => sameMove(x.m, m)); if (!played) { G.coachNote = ''; return; }
    const d = best.s - played.s; let tag, txt;
    if (d <= 6) { tag = '<span class="tag good">Melhor lance!</span>'; txt = 'Você achou a melhor jogada.'; }
    else if (d <= 60) { tag = '<span class="tag good">Boa jogada</span>'; txt = `Quase perfeita. A análise preferia <b>${fmt(best.m)}</b>.`; }
    else if (d <= 160) { tag = '<span class="tag mid">Imprecisão</span>'; txt = `Houve algo melhor: <b>${fmt(best.m)}</b>.`; }
    else { tag = '<span class="tag bad">Erro</span>'; txt = `Esse lance custa material. O melhor era <b>${fmt(best.m)}</b>.`; }
    G.coachNote = `<p>${tag}<b>${fmt(m)}</b></p><p>${txt}</p><hr style="border:0;border-top:1px solid var(--line);margin:8px 0">`;
  }

  /* ── fim de jogo ──────────────────────────────────────────────── */
  // a dois: winner = 1 (brancas), -1 (pretas) ou 0 (empate). Não entra nas estatísticas nem no ranking.
  function finish2(winner, reason) {
    if (G.over) return; G.over = true; G.busy = false; G.token++; clearMarks(); $('#thinking').hidden = true; updateBars();
    const title = winner ? `Jogador ${winner === 1 ? '1 (brancas)' : '2 (pretas)'} venceu!` : 'Empate';
    setTurn(`<b>${title}</b><small>${esc(reason)}</small>`, false); sfx(winner ? 'win' : 'click');
    if (S.user) { api('save.php', {action: 'clear'}); S.user.game = null; }
    modal(`<div class="res"><div class="big">${winner ? '🏆' : '🤝'}</div><h2>${title}</h2><p>${esc(reason)}</p><p class="sub">2 jogadores · ${Math.ceil(G.log.length / 2)} lances</p>
      <div class="row"><button class="btn primary" id="rAgain" type="button">Jogar de novo</button><button class="btn" id="rMenu" type="button">Menu</button></div></div>`, null);
    $('#rAgain').onclick = () => { closeModal(); newGame({mode: '2p', level: G.level, me: 1, hints: G.hints}); afterMove(); };
    $('#rMenu').onclick = () => { closeModal(); goMenu(); };
  }
  async function finish(result, reason) {
    if (!vsAI()) return finish2(result === 'draw' ? 0 : result === 'win' ? G.me : -G.me, reason);
    if (G.over) return; G.over = true; G.busy = false; G.token++; clearMarks(); $('#thinking').hidden = true; updateBars();
    setTurn(`<b>${result === 'win' ? 'Você venceu!' : result === 'loss' ? 'Você perdeu' : 'Empate'}</b><small>${reason}</small>`, false);
    sfx(result === 'win' ? 'win' : result === 'loss' ? 'lose' : 'click');
    let pts = 0, extra = '';
    if (S.user) { const r = await api('save.php', {action: 'result', level: G.level, result, plies: G.log.length, hints: G.hintsUsed, undo: G.undoUsed}); if (r.ok) { pts = r.points; S.user.stats = r.stats; S.user.game = null; } else if (r.error && r.error !== 'Resultado repetido.') extra = `<p class="tiny">${esc(r.error)}</p>`; }
    const assisted = G.hintsUsed || G.undoUsed;
    modal(`<div class="res"><div class="big">${result === 'win' ? '🏆' : result === 'loss' ? '😔' : '🤝'}</div><h2>${result === 'win' ? 'Vitória!' : result === 'loss' ? 'Derrota' : 'Empate'}</h2><p>${esc(reason)}</p>${pts ? `<div class="pts">+${pts} ponto${pts > 1 ? 's' : ''}${assisted ? ' (com ajuda: metade)' : ''}</div>` : ''}${extra}<p class="sub">Nível ${G.level} · ${LV[G.level - 1].name} · ${Math.ceil(G.log.length / 2)} lances</p>
      <div class="row"><button class="btn primary" id="rAgain" type="button">Jogar de novo</button><button class="btn" id="rMenu" type="button">Menu</button></div></div>`, null);
    $('#rAgain').onclick = () => { closeModal(); const lv = G.level, me = G.me, h = G.hints; newGame({mode: 'ai', level: lv, me, hints: h}); afterMove(); };
    $('#rMenu').onclick = () => { closeModal(); goMenu(); };
  }
  let saveT = null;
  function persist() { if (!S.user || G.over) return; clearTimeout(saveT); saveT = setTimeout(() => { const g = {mode: G.mode, level: G.level, color: vsAI() && G.me === -1 ? 'b' : 'w', hints: G.hints, hints_used: G.hintsUsed, undo_used: G.undoUsed, moves: G.log.map(x => x.p)}; S.user.game = g; api('save.php', {action: 'save', game: g}); }, 350); }

  /* ── controles da partida ─────────────────────────────────────── */
  $('#btnUndo').onclick = () => {
    if (G.over) return; let i = -1; if (!vsAI()) i = G.hist.length - 1; else for (let k = G.hist.length - 1; k >= 0; k--) if (G.hist[k].side === G.me) { i = k; break; }
    if (i < 0) return toast('Ainda não há lance seu para desfazer.', true);
    G.token++; const h = G.hist[i]; G.board = Int8Array.from(h.board); G.side = h.side; G.kingOnly = h.kingOnly; G.last = h.last; G.hashes.length = h.hashes; G.hist.length = i; G.log.length = i; if (vsAI()) G.undoUsed = true; if (!vsAI()) G.me = G.side; G.hint = null; G.coachNote = '';
    $('#thinking').hidden = true; syncPieces(); markLast(); renderMoves(); updateBars(); clearMarks(); G.busy = false; persist(); G.moves = D.genMoves(G.board, G.side); humanTurn(G.moves); toast(vsAI() ? 'Lance desfeito. (Partidas com desfazer valem metade dos pontos.)' : 'Lance desfeito.');
  };
  $('#btnHintNow').onclick = () => { if (G.over || G.side !== G.me) return toast('Aguarde a sua vez.', true); G.hint ? showHint(G.hint) : requestHint(true); };
  $('#optHintsGame').onchange = e => { G.hints = e.target.checked; S.prefs.hints = G.hints; savePrefs(); $('#coachCard').hidden = !G.hints; if (!G.hints) { clearMarks(); G.hint = null; $('#coachText').innerHTML = ''; } else if (!G.over && G.side === G.me) requestHint(); persist(); };
  $('#btnDraw').onclick = async () => {
    if (G.over || G.side !== G.me) return toast('Proponha o empate na sua vez.', true); if (G.log.length < 20) return toast('É cedo para propor empate (jogue pelo menos 10 lances).', true);
    toast('Propondo empate…'); const r = await think(G.board, G.side, {level: 4, depth: 6, time: 600, noise: 0, blunder: 0}); const aiScore = -r.score;   // visão do computador
    if (aiScore <= 25) finish('draw', 'O computador aceitou o empate.'); else toast('O computador recusou o empate.', true);
  };
  $('#btnResign').onclick = () => { if (G.over) return; modal('<h2>Desistir da partida?</h2><p>' + (vsAI() ? 'Conta como derrota.' : `A vitória vai para as ${G.side === 1 ? 'pretas' : 'brancas'}.`) + '</p><div class="row"><button class="btn danger" id="yRes" type="button">Desistir</button><button class="btn" id="nRes" type="button">Continuar jogando</button></div>'); $('#nRes').onclick = closeModal; $('#yRes').onclick = () => { closeModal(); if (vsAI()) finish('loss', 'Você desistiu.'); else finish2(-G.side, `O jogador ${G.side === 1 ? '1 (brancas)' : '2 (pretas)'} desistiu.`); }; };
  $('#btnMenu').onclick = () => { if (!G.over && G.log.length) { modal('<h2>Voltar ao menu?</h2><p>A partida fica salva e você poderá continuar depois.</p><div class="row"><button class="btn primary" id="yMenu" type="button">Ir ao menu</button><button class="btn" id="nMenu" type="button">Ficar</button></div>'); $('#nMenu').onclick = closeModal; $('#yMenu').onclick = () => { closeModal(); G.token++; goMenu(); }; } else { G.token++; goMenu(); } };

  /* ── menu ─────────────────────────────────────────────────────── */
  function renderLevels() {
    $('#levels').innerHTML = LV.map(l => `<button type="button" class="lvl${l.n === menuLevel ? ' on' : ''}" data-l="${l.n}"><span class="n">${l.n}</span><span><b>${l.name}</b><small>${l.desc}</small></span><span class="st">${l.stars}</span></button>`).join('');
    $$('.lvl').forEach(b => b.onclick = () => { menuLevel = Number(b.dataset.l); localStorage.setItem('dm_level', menuLevel); renderLevels(); sfx('click'); });
  }
  function renderStats() {
    const s = (S.user && S.user.stats) || {games: 0, wins: 0, losses: 0, draws: 0, points: 0, best_streak: 0, by_level: {}};
    const rows = LV.map(l => { const x = (s.by_level && s.by_level[l.n]) || {w: 0, l: 0, d: 0}, t = x.w + x.l + x.d || 1; return `<div class="bar"><span>${l.n} · ${l.name}</span><span class="t"><i class="w" style="width:${x.w / t * 100}%"></i><i class="d" style="width:${x.d / t * 100}%"></i><i class="l" style="width:${x.l / t * 100}%"></i></span><span>${x.w}-${x.d}-${x.l}</span></div>`; }).join('');
    $('#statsCard').innerHTML = `<h2>Seu desempenho</h2><div class="kpi"><div><b>${s.points}</b><span>Pontos</span></div><div><b>${s.wins}</b><span>Vitórias</span></div><div><b>${s.best_streak}</b><span>Melhor sequência</span></div></div><h3>Por nível (V-E-D)</h3><div class="bars">${rows}</div><div class="row" style="margin-top:14px"><button class="btn" id="stRank" type="button">🏆 Ver ranking</button><button class="btn ghost" id="stHelp" type="button">📖 Regras</button></div><p class="tiny">Vitória vale 10 pontos × nível. Com dicas ou desfazer, vale metade.</p>`;
    $('#stRank').onclick = showRanking; $('#stHelp').onclick = showHelp;
  }
  function goMenu() {
    renderLevels(); renderStats(); $$('#colorSeg button').forEach(b => b.classList.toggle('on', b.dataset.c === menuColor)); syncMode(); $('#optHints').checked = !!S.prefs.hints;
    const r = $('#btnResume'), g = S.user && S.user.game; if (g && g.moves) { r.hidden = false; r.textContent = `↻ Continuar partida (${g.mode === '2p' ? '2 jogadores' : 'nível ' + g.level} · ${Math.ceil(g.moves.length / 2)} lances)`; } else r.hidden = true;
    show('menu');
  }
  function syncMode() { $$('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.m === menuMode)); $('#aiOpts').hidden = menuMode !== 'ai'; }
  $$('#modeSeg button').forEach(b => b.onclick = () => { menuMode = b.dataset.m; localStorage.setItem('dm_mode', menuMode); syncMode(); sfx('click'); });
  $$('#colorSeg button').forEach(b => b.onclick = () => { menuColor = b.dataset.c; localStorage.setItem('dm_color', menuColor); $$('#colorSeg button').forEach(x => x.classList.toggle('on', x === b)); sfx('click'); });
  $('#btnStart').onclick = () => { ac(); const c = menuColor === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : menuColor, hints = $('#optHints').checked; S.prefs.hints = hints; savePrefs(); if (S.user) api('save.php', {action: 'clear'}); newGame({mode: menuMode, level: menuLevel, me: menuMode === 'ai' && c === 'b' ? -1 : 1, hints}); afterMove(); };
  $('#btnResume').onclick = () => { ac(); restoreGame(S.user.game); afterMove(); };

  /* ── ranking, regras, usuário, tema, som ──────────────────────── */
  async function showRanking() {
    modal('<h2>🏆 Ranking</h2><p class="sub">Carregando…</p>'); const j = await api('ranking.php'); const me = S.user ? S.user.name : '';
    const rows = (j.ranking || []).map((r, i) => `<tr class="${r.name === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.points}</td><td>${r.wins}/${r.games}</td></tr>`).join('');
    $('#mBody').innerHTML = `<h2>🏆 Ranking</h2>${rows ? `<table class="rk"><thead><tr><th>#</th><th>Jogador</th><th>Pontos</th><th>V/Jogos</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="sub">Ninguém pontuou ainda. Seja o primeiro!</p>'}`;
  }
  function showHelp() {
    modal(`<h2>📖 Regras das damas brasileiras</h2><ul>
      <li>Tabuleiro 8×8, jogando só nas casas escuras. 12 peças para cada lado. As <b>brancas começam</b>.</li>
      <li>A <b>pedra</b> anda uma casa na diagonal, <b>para a frente</b>. Ao chegar na última fileira, vira <b>dama</b>.</li>
      <li>A <b>dama</b> anda quantas casas quiser na diagonal, para frente ou para trás.</li>
      <li><b>Captura:</b> pulando uma peça adversária que tenha casa vazia logo atrás. A pedra captura <b>para frente e para trás</b>; a dama captura de longe e pode parar em qualquer casa vazia depois da peça.</li>
      <li>A captura é <b>obrigatória</b>, e vale a <b>lei da maioria</b>: você deve escolher o caminho que come mais peças.</li>
      <li>Em capturas múltiplas, a peça continua até não poder mais; as peças capturadas só saem no fim e não podem ser saltadas duas vezes.</li>
      <li>Se uma pedra chega à última fileira no meio da captura e ainda pode capturar, ela continua como pedra; só vira dama se terminar ali.</li>
      <li>Vence quem deixar o adversário sem peças ou sem lances. <b>Empate:</b> mesma posição 3 vezes, ou 20 lances seguidos só de damas sem captura, ou acordo.</li></ul>
      <h3>Como usar o treinador</h3><ul><li><b>Dicas</b>: mostram o melhor lance (seta azul), explicam por quê e avaliam o lance que você fez.</li><li><b>Desfazer</b> volta o seu último lance. Com dicas ou desfazer, a vitória vale metade dos pontos.</li></ul>`);
  }
  $('#btnHelp').onclick = showHelp; $('#btnRank').onclick = showRanking;
  $('#btnSound').onclick = () => { S.prefs.sound = !S.prefs.sound; syncTop(); savePrefs(); if (S.prefs.sound) { ac(); sfx('click'); } };
  $('#btnTheme').onclick = () => { S.prefs.theme = THEMES[(THEMES.indexOf(S.prefs.theme) + 1) % THEMES.length]; syncTop(); savePrefs(); toast('Tema: ' + S.prefs.theme); };
  $('#btnUser').onclick = () => { const s = S.user.stats; modal(`<h2>${esc(S.user.name)}</h2><p class="sub">${esc(S.user.email)}${S.user.via === 'google' ? ' · conta Google' : ''}</p><div class="kpi"><div><b>${s.points}</b><span>Pontos</span></div><div><b>${s.games}</b><span>Partidas</span></div><div><b>${s.wins}</b><span>Vitórias</span></div></div><div class="row"><button class="btn danger" id="doOut" type="button">Sair da conta</button><button class="btn" id="noOut" type="button">Fechar</button></div>`); $('#noOut').onclick = closeModal; $('#doOut').onclick = async () => { const j = await api('logout.php', {}); if (j.csrf) S.csrf = j.csrf; S.user = null; closeModal(); G.token++; enterAuth(); }; };

  /* ── cadastro / login ─────────────────────────────────────────── */
  let regMode = false;
  function setMode(reg) { regMode = reg; $('#tabLogin').classList.toggle('on', !reg); $('#tabReg').classList.toggle('on', reg); $('#lblName').hidden = !reg; $('#authGo').textContent = reg ? 'Criar conta' : 'Entrar'; $('#fPass').autocomplete = reg ? 'new-password' : 'current-password'; $('#authErr').hidden = true; }
  $('#tabLogin').onclick = () => setMode(false); $('#tabReg').onclick = () => setMode(true);
  $('#pwEye').onclick = () => { const f = $('#fPass'); f.type = f.type === 'password' ? 'text' : 'password'; };
  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault(); const err = $('#authErr'); err.hidden = true; const btn = $('#authGo'); btn.disabled = true;
    const email = $('#fEmail').value.trim(), password = $('#fPass').value, name = $('#fName').value.trim();
    const j = await api(regMode ? 'register.php' : 'login.php', regMode ? {name, email, password} : {email, password}); btn.disabled = false;
    if (j.error) { err.textContent = j.error; err.hidden = false; return; }
    await afterLogin();
  });
  async function afterLogin() { await loadMe(); if (!S.user) return enterAuth(); syncTop(); $('#btnUser').hidden = false; $('#btnUser').innerHTML = '👤<span class="unm"> ' + esc(S.user.name.split(' ')[0]) + '</span>'; goMenu(); }
  function enterAuth() { $('#btnUser').hidden = true; show('auth'); setMode(false); initGoogle(); }
  let gLoaded = false;
  function initGoogle() {
    if (!S.google) return; const go = () => { try { window.google.accounts.id.initialize({client_id: S.google, callback: async resp => { const j = await api('google.php', {credential: resp.credential}); if (j.error) { $('#authErr').textContent = j.error; $('#authErr').hidden = false; return; } await afterLogin(); }, auto_select: false}); $('#googleBtn').innerHTML = ''; window.google.accounts.id.renderButton($('#googleBtn'), {theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'pill', locale: 'pt-BR', width: 300}); $('#googleBox').hidden = false; } catch (e) {} };
    if (window.google && window.google.accounts) return go(); if (gLoaded) return; gLoaded = true; const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true; s.onload = go; document.head.appendChild(s);
  }

  /* ── início ───────────────────────────────────────────────────── */
  (async function boot() {
    syncTop(); await loadMe(); syncTop();
    if (S.user) { $('#btnUser').hidden = false; $('#btnUser').innerHTML = '👤<span class="unm"> ' + esc(S.user.name.split(' ')[0]) + '</span>'; goMenu(); const a = (location.search.match(/[?&]auto=([^&]+)/) || [])[1]; if (a) { const [lv, c, h] = a.split(','); newGame({level: Number(lv) || 1, me: c === 'b' ? -1 : 1, hints: h === '1'}); afterMove(); } } else enterAuth();
  })();
  window.__damas = {G, D, S, afterMove, syncPieces: () => syncPieces()};   // depuração
})();
