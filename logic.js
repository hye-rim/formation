'use strict';
// 진형 대결: 6색 × 1~10 카드 60장. 깃발 9개 앞에 각자 카드를 3장씩 놓아 진형을 만들고, 더 센 진형이 깃발을 가져간다.
// 깃발 5개, 또는 이웃한 깃발 3개를 먼저 가지면 승리. 진형이 다 차기 전이라도 "상대가 어떤 카드를 받아도 못 이긴다"가
// 판에 나온 카드만으로 증명되면 그 깃발을 가져간다.
// 규칙·증명·컴퓨터는 화면 없이 여기서 (LOGIC_JH).
const LOGIC_JH = (() => {
  const COLORS = 6, VALUES = 10, FLAGS = 9, HAND = 7, SLOTS = 3, TOTAL = COLORS * VALUES;
  const COLOR_NAMES = ['빨강', '주황', '노랑', '초록', '파랑', '보라'];
  const RANK_NAMES = ['합', '연속', '같은 색', '같은 숫자', '같은 색 연속'];
  const colorOf = (id) => Math.floor(id / VALUES), valueOf = (id) => (id % VALUES) + 1;
  const cardId = (color, value) => color * VALUES + value - 1;
  const other = (s) => (s === 'you' ? 'cpu' : 'you');

  function rng(seed) {
    let t = (seed >>> 0) || 1;
    return () => {
      t = (t + 0x6D2B79F5) | 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  const shuffle = (a, rand) => { const o = a.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };

  // ---------- 진형 ----------
  // 세 장의 점수: 등급 × 1000 + 숫자 합. 등급: 4 같은 색 연속 · 3 같은 숫자 · 2 같은 색 · 1 연속 · 0 합
  function rankOf(cards) {
    const v = cards.map(valueOf).sort((a, b) => a - b), c = cards.map(colorOf);
    const flush = c[0] === c[1] && c[1] === c[2], run = v[1] === v[0] + 1 && v[2] === v[1] + 1, trips = v[0] === v[2];
    return flush && run ? 4 : trips ? 3 : flush ? 2 : run ? 1 : 0;
  }
  function score(cards) { return rankOf(cards) * 1000 + cards.reduce((a, x) => a + valueOf(x), 0); }

  // 지금 카드(cards, 0~3장)에 avail 의 카드를 더해 만들 수 있는 가장 센 점수. 등급이 높은 것부터 따져 첫 번째가 답
  function maxScore(cards, avail) {
    if (cards.length === SLOTS) return score(cards);
    const need = SLOTS - cards.length, has = new Set(avail);
    const vals = cards.map(valueOf), cols = cards.map(colorOf), sumC = vals.reduce((a, b) => a + b, 0);
    const oneColor = cols.every((c) => c === cols[0]) ? (cols.length ? [cols[0]] : [...Array(COLORS).keys()]) : [];
    // 4: 같은 색 연속
    for (let s = VALUES - 2; s >= 1; s--) {
      for (const c of oneColor) {
        const run = [s, s + 1, s + 2];
        if (!vals.every((x) => run.includes(x)) || new Set(vals).size !== vals.length) continue;
        if (run.every((x) => vals.includes(x) || has.has(cardId(c, x)))) return 4000 + 3 * s + 3;
      }
    }
    // 3: 같은 숫자
    if (vals.every((x) => x === vals[0])) {
      for (let x = VALUES; x >= 1; x--) {
        if (vals.length && vals[0] !== x) continue;
        let k = 0; for (let c = 0; c < COLORS; c++) if (has.has(cardId(c, x))) k++;
        if (k >= need) return 3000 + 3 * x;
      }
    }
    // 2: 같은 색(가장 큰 숫자들로)
    let best2 = -1;
    for (const c of oneColor) {
      const pool = []; for (let x = VALUES; x >= 1; x--) if (has.has(cardId(c, x))) pool.push(x);
      if (pool.length >= need) best2 = Math.max(best2, 2000 + sumC + pool.slice(0, need).reduce((a, b) => a + b, 0));
    }
    if (best2 >= 0) return best2;
    // 1: 연속(색은 아무거나)
    if (new Set(vals).size === vals.length) {
      for (let s = VALUES - 2; s >= 1; s--) {
        const run = [s, s + 1, s + 2];
        if (!vals.every((x) => run.includes(x))) continue;
        if (run.every((x) => vals.includes(x) || [...Array(COLORS).keys()].some((c) => has.has(cardId(c, x))))) return 1000 + 3 * s + 3;
      }
    }
    // 0: 합
    const top = avail.map(valueOf).sort((a, b) => b - a);
    if (top.length < need) return -1;                                      // 채울 카드가 없다
    return sumC + top.slice(0, need).reduce((a, b) => a + b, 0);
  }

  // ---------- 판 ----------
  function newGame(opts = {}) {
    const rand = opts.rand || rng(opts.seed || 1);
    const deck = opts.deck ? opts.deck.slice() : shuffle([...Array(TOTAL).keys()], rand);
    const st = {
      rand, level: opts.level || 'normal', deck, hands: { you: [], cpu: [] },
      flags: Array.from({ length: FLAGS }, () => ({ you: [], cpu: [], done: { you: 0, cpu: 0 }, owner: null })),
      turn: opts.first || 'you', seq: 0, over: false, winner: null, why: null, events: [], log: [],
    };
    for (let k = 0; k < HAND; k++) { st.hands.you.push(st.deck.shift()); st.hands.cpu.push(st.deck.shift()); }
    return st;
  }
  const onBoard = (st) => { const s = new Set(); for (const f of st.flags) { for (const x of f.you) s.add(x); for (const x of f.cpu) s.add(x); } return s; };
  const openFlags = (st, side) => st.flags.map((f, i) => (f.owner === null && f[side].length < SLOTS ? i : -1)).filter((i) => i >= 0);
  const canPlay = (st, side) => st.hands[side].length > 0 && openFlags(st, side).length > 0;
  function legal(st, side) { const out = []; for (const id of st.hands[side]) for (const f of openFlags(st, side)) out.push({ card: id, flag: f }); return out; }

  // 깃발 f 를 side 가 지금 가져갈 수 있는가: 내 진형이 다 찼고, 상대가 판에 안 나온 어떤 카드를 받아도 나를 못 이긴다
  function canClaim(st, side, f, board = onBoard(st)) {
    const fl = st.flags[f], foe = other(side);
    if (fl.owner !== null || fl[side].length < SLOTS) return false;
    const mine = score(fl[side]);
    if (fl[foe].length === SLOTS) { const t = score(fl[foe]); return mine > t || (mine === t && fl.done[side] < fl.done[foe]); }
    const avail = []; for (let id = 0; id < TOTAL; id++) if (!board.has(id)) avail.push(id);
    return mine >= maxScore(fl[foe], avail);                                // 같으면 먼저 다 채운 내가 이긴다
  }
  function claimAll(st) {
    const board = onBoard(st);
    for (const side of [st.turn, other(st.turn)]) for (let f = 0; f < FLAGS; f++) if (canClaim(st, side, f, board)) { st.flags[f].owner = side; st.events.push({ t: 'claim', side, flag: f }); }
  }
  function checkWin(st) {
    for (const side of ['you', 'cpu']) {
      const own = st.flags.map((f) => f.owner === side);
      const n = own.filter(Boolean).length;
      let adj = false; for (let i = 0; i + 2 < FLAGS; i++) if (own[i] && own[i + 1] && own[i + 2]) adj = true;
      if (n >= 5 || adj) { st.over = true; st.winner = side; st.why = adj ? 'three' : 'five'; st.events.push({ t: 'over', winner: side, why: st.why }); return true; }
    }
    return false;
  }
  // 둘 다 더 낼 수 없으면: 남은 깃발은 다 찬 진형끼리 겨루고(한쪽만 찼으면 그쪽), 승리 조건 → 없으면 깃발 수
  function finish(st) {
    for (const fl of st.flags) {
      if (fl.owner !== null) continue;
      const a = fl.you.length === SLOTS, b = fl.cpu.length === SLOTS;
      if (a && b) { const x = score(fl.you), y = score(fl.cpu); fl.owner = x > y || (x === y && fl.done.you < fl.done.cpu) ? 'you' : 'cpu'; }
      else if (a) fl.owner = 'you'; else if (b) fl.owner = 'cpu';
    }
    if (checkWin(st)) return;
    const n = (s) => st.flags.filter((f) => f.owner === s).length;
    st.over = true; st.why = 'count'; st.winner = n('you') > n('cpu') ? 'you' : n('cpu') > n('you') ? 'cpu' : null; st.events.push({ t: 'over', winner: st.winner, why: 'count' });
  }

  // 한 차례: 손의 카드 한 장을 내 쪽 깃발(3장 미만, 아직 주인 없음)에 놓고, 더미가 있으면 한 장 뽑는다
  function play(st, side, card, flag) {
    st.events = [];
    if (st.over) return { ok: false, why: 'over' };
    if (st.turn !== side) return { ok: false, why: 'turn' };
    if (!st.hands[side].includes(card)) return { ok: false, why: 'card' };
    const fl = st.flags[flag];
    if (!fl || fl.owner !== null) return { ok: false, why: 'flag' };
    if (fl[side].length >= SLOTS) return { ok: false, why: 'full' };
    st.hands[side] = st.hands[side].filter((x) => x !== card); fl[side].push(card);
    if (fl[side].length === SLOTS) fl.done[side] = ++st.seq;
    st.events.push({ t: 'play', side, card, flag }); st.log.push({ side, card, flag });
    let drew = null; if (st.deck.length) { drew = st.deck.shift(); st.hands[side].push(drew); st.events.push({ t: 'draw', side }); }
    claimAll(st);
    if (checkWin(st)) return { ok: true, drew };
    advance(st, side);
    return { ok: true, drew };
  }
  function advance(st, side) {
    const nx = other(side);
    if (canPlay(st, nx)) { st.turn = nx; return; }
    if (canPlay(st, side)) { st.turn = side; st.events.push({ t: 'pass', side: nx }); return; }
    finish(st);
  }

  // ---------- 컴퓨터 ----------
  // 깃발마다 내가 이길 확률을 어림한다: 빈 자리를 '보이지 않는 카드'(상대 손 + 더미)로 채워 보기를 여러 번.
  // 내 빈 자리는 내 손 카드도 쓸 수 있고, 나와 상대 모두 몇 번 채워 본 것 중 가장 센 것을 고른다고 본다(고를 수 있으니까)
  function flagChance(mine, theirs, myPool, foePool, samples, tries, rand, iFirst, floor = -1) {
    if (mine.length === SLOTS && theirs.length === SLOTS) { const a = score(mine), b = score(theirs); return a > b ? 1 : a < b ? 0 : iFirst ? 1 : 0; }
    const fill = (have, pool, k) => {
      let best = -1;
      for (let t = 0; t < k; t++) {
        const c = have.slice(), used = new Set();
        while (c.length < SLOTS && used.size < pool.length) { const x = pool[Math.floor(rand() * pool.length)]; if (!used.has(x)) { used.add(x); c.push(x); } }
        if (c.length < SLOTS) return -1;
        best = Math.max(best, score(c));
      }
      return best;
    };
    let win = 0;
    for (let s = 0; s < samples; s++) {
      const a = mine.length === SLOTS ? score(mine) : Math.max(floor, fill(mine, myPool, tries)), b = theirs.length === SLOTS ? score(theirs) : fill(theirs, foePool, tries);
      win += a > b ? 1 : a < b ? 0 : 0.5;
    }
    return win / samples;
  }
  // 깃발별 이길 확률로 경기를 이길 확률: 깃발마다 따로 굴려 보아 5개 또는 이웃 3개
  // 깃발별 이길 확률로 경기를 이길 확률: 깃발 9개의 승패 512가지를 모두 따져 5개 또는 이웃 3개(둘 다면 반반)
  const OUTCOME = Array.from({ length: 1 << FLAGS }, (_, mask) => {
    const own = [...Array(FLAGS).keys()].map((i) => (mask >> i) & 1);
    const mine = own.reduce((a, b) => a + b, 0);
    let a3 = false, b3 = false; for (let i = 0; i + 2 < FLAGS; i++) { if (own[i] && own[i + 1] && own[i + 2]) a3 = true; if (!own[i] && !own[i + 1] && !own[i + 2]) b3 = true; }
    const a = a3 || mine >= 5, b = b3 || FLAGS - mine >= 5;
    return a && !b ? 1 : b && !a ? 0 : 0.5;
  });
  function matchChance(ps) {
    let w = 0;
    for (let mask = 0; mask < OUTCOME.length; mask++) {
      if (!OUTCOME[mask]) continue;
      let p = 1; for (let i = 0; i < FLAGS && p > 0; i++) p *= (mask >> i) & 1 ? ps[i] : 1 - ps[i];
      w += p * OUTCOME[mask];
    }
    return w;
  }
  const CFG = { easy: { samples: 12, tries: 1, random: 0.45 }, normal: { samples: 40, tries: 2, random: 0 }, hard: { samples: 120, tries: 3, random: 0 } };
  function chooseMove(st, side) {
    const moves = legal(st, side), rand = st.rand, cfg = CFG[st.level] || CFG.normal;
    if (!moves.length) return null;
    if (rand() < cfg.random) return moves[Math.floor(rand() * moves.length)];
    const foe = other(side), board = onBoard(st), hand = st.hands[side];
    const unseen = []; for (let id = 0; id < TOTAL; id++) if (!board.has(id) && !hand.includes(id)) unseen.push(id);   // 상대 손 + 더미(나는 구별 못 함)
    const chance = (f, mine, myHand) => {
      const fl = st.flags[f];
      if (fl.owner !== null) return fl.owner === side ? 1 : 0;
      const r = st.level === 'hard' ? rng(st.log.length * 131 + f * 7 + 1) : rand;            // 어려움: 후보끼리 같은 난수로 비교해 흔들림을 줄인다
      const floor = st.level === 'hard' && mine.length < SLOTS ? maxScore(mine, myHand) : -1;   // 어려움: 내 손만으로 만들 수 있는 진형은 확실히 된다
      return flagChance(mine, fl[foe], myHand.concat(unseen), unseen, cfg.samples, cfg.tries, r, mine.length === SLOTS && fl[foe].length < SLOTS, floor);
    };
    const base = st.flags.map((fl, f) => chance(f, fl[side], hand));
    let best = null;
    for (const m of moves) {
      const ps = base.slice(), rest = hand.filter((x) => x !== m.card);
      ps[m.flag] = chance(m.flag, st.flags[m.flag][side].concat([m.card]), rest);
      let v;
      if (st.level === 'hard') {
        v = matchChance(ps);
        // 이번 수로 깃발을 곧바로 증명해 가져갈 수 있으면 더 좋다(상대가 그 깃발로 따라잡을 길이 막힌다)
        const fl = st.flags[m.flag];
        if (fl[side].length === SLOTS - 1) { const after = fl[side].concat([m.card]); const t = { ...st, flags: st.flags.map((x, i) => (i === m.flag ? { ...x, [side]: after, done: { ...x.done, [side]: st.seq + 1 } } : x)) }; const b2 = new Set(board); b2.add(m.card); if (canClaim(t, side, m.flag, b2)) v += 0.03; }
        // 센 카드를 진형이 약한 곳에 버리지 않게: 낸 카드가 이 깃발을 얼마나 올렸는지도 조금 본다
        v += (ps[m.flag] - base[m.flag]) * 0.05;
      } else {
        v = ps.reduce((a, b) => a + b, 0) + (ps[m.flag] - base[m.flag]) * 0.5;
        for (let i = 0; i + 2 < FLAGS; i++) v += ps[i] * ps[i + 1] * ps[i + 2] * 0.5;
      }
      v += rand() * 0.002;
      if (!best || v > best.v) best = { v, m };
    }
    return best.m;
  }

  return { COLORS, VALUES, FLAGS, HAND, SLOTS, TOTAL, COLOR_NAMES, RANK_NAMES, colorOf, valueOf, cardId, other, rng, rankOf, score, maxScore, newGame, onBoard, openFlags, canPlay, legal, canClaim, play, chooseMove, flagChance, matchChance };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LOGIC_JH;
