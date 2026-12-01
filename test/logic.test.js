'use strict';

// 진형 대결 규칙·증명·컴퓨터 시험. 실행: node --test (디렉터리)
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logic.js');

const C = (color, value) => L.cardId(color, value);
// 판을 직접 꾸민다: flags 는 { 깃발 번호: { you: [...], cpu: [...] } }, 손은 hands
function setup({ flags = {}, hands = { you: [], cpu: [] }, deck = [], turn = 'you' } = {}) {
  const st = L.newGame({ seed: 1, first: turn });
  st.hands = { you: hands.you.slice(), cpu: hands.cpu.slice() }; st.deck = deck.slice();
  let seq = 0;
  for (const [f, v] of Object.entries(flags)) {
    const fl = st.flags[f]; fl.you = (v.you || []).slice(); fl.cpu = (v.cpu || []).slice();
    for (const s of v.order || ['you', 'cpu']) if (fl[s].length === 3) fl.done[s] = ++seq;
  }
  st.seq = seq; return st;
}

test('setup: 60 cards, 7 in each hand, 46 in the deck, 9 empty flags', () => {
  const st = L.newGame({ seed: 3 });
  assert.strictEqual(L.TOTAL, 60); assert.strictEqual(st.hands.you.length, 7); assert.strictEqual(st.hands.cpu.length, 7); assert.strictEqual(st.deck.length, 46);
  assert.strictEqual(new Set(st.deck.concat(st.hands.you, st.hands.cpu)).size, 60);
  assert.strictEqual(st.flags.length, 9); assert.ok(st.flags.every((f) => !f.you.length && !f.cpu.length && f.owner === null));
});

test('formations: colour run > three of a kind > one colour > run > sum, then the sum', () => {
  const run3 = [C(0, 4), C(0, 5), C(0, 6)], trips = [C(0, 2), C(1, 2), C(2, 2)], flush = [C(3, 1), C(3, 5), C(3, 9)], run = [C(0, 8), C(1, 9), C(2, 10)], sum = [C(0, 10), C(1, 10), C(2, 9)];
  assert.deepStrictEqual([run3, trips, flush, run, sum].map(L.rankOf), [4, 3, 2, 1, 0]);
  const s = [run3, trips, flush, run, sum].map(L.score);
  for (let i = 0; i + 1 < s.length; i++) assert.ok(s[i] > s[i + 1], `rank ${4 - i} beats rank ${3 - i}`);
  assert.ok(L.score([C(1, 5), C(1, 6), C(1, 7)]) > L.score([C(0, 4), C(0, 5), C(0, 6)]), 'higher colour run wins');
  assert.strictEqual(L.rankOf([C(0, 9), C(0, 10), C(0, 1)]), 2, 'no wrap-around run');
});

test('best possible formation from the cards still out', () => {
  const all = [...Array(60).keys()];
  assert.strictEqual(L.maxScore([], all), 4027, 'an empty side can still make 8-9-10 of one colour');
  assert.strictEqual(L.maxScore([C(2, 1), C(4, 1)], all), 3003, 'two 1s of different colours: best is three 1s');
  const noOnes = all.filter((x) => L.valueOf(x) !== 1);
  assert.strictEqual(L.maxScore([C(2, 1), C(4, 1)], noOnes), 1 + 1 + 10, 'no 1 left and two colours: only a sum');
  assert.strictEqual(L.maxScore([C(5, 3)], all), 4000 + 3 + 4 + 5, 'purple 3 can still become purple 3-4-5');
});

test('playing: own turn, a card from the hand, a flag with room and no owner, then draw one', () => {
  const st = L.newGame({ seed: 5, first: 'you' }); const c = st.hands.you[0];
  assert.strictEqual(L.play(st, 'cpu', st.hands.cpu[0], 0).why, 'turn');
  assert.strictEqual(L.play(st, 'you', st.hands.cpu[0], 0).why, 'card');
  assert.ok(L.play(st, 'you', c, 4).ok); assert.deepStrictEqual(st.flags[4].you, [c]); assert.strictEqual(st.hands.you.length, 7); assert.strictEqual(st.deck.length, 45); assert.strictEqual(st.turn, 'cpu');
  const full = setup({ flags: { 0: { you: [C(0, 1), C(0, 2), C(1, 3)] } }, hands: { you: [C(5, 5)], cpu: [C(5, 6)] } });
  assert.strictEqual(L.play(full, 'you', C(5, 5), 0).why, 'full');
  full.flags[1].owner = 'cpu'; assert.strictEqual(L.play(full, 'you', C(5, 5), 1).why, 'flag');
});

test('claiming: complete against complete, and a tie goes to whoever finished first', () => {
  const st = setup({ flags: { 2: { you: [C(0, 1), C(1, 1)], cpu: [C(3, 2), C(4, 2), C(5, 2)] } }, hands: { you: [C(2, 1), C(0, 9)], cpu: [C(0, 8)] } });
  assert.ok(L.play(st, 'you', C(2, 1), 2).ok); assert.strictEqual(st.flags[2].owner, 'cpu', 'three 2s beat three 1s');
  const tie = setup({ flags: { 0: { you: [C(0, 5), C(1, 7)], cpu: [C(2, 5), C(3, 7), C(4, 3)] } }, hands: { you: [C(5, 3), C(0, 9)], cpu: [C(0, 8)] } });
  assert.ok(L.play(tie, 'you', C(5, 3), 0).ok); assert.strictEqual(tie.flags[0].owner, 'cpu', 'same sum: the computer finished first');
});

test('claiming early: only when no unseen card can let the other side win', () => {
  // 내 쪽 빨강 8-9-10(가장 센 진형) → 상대가 2장이든 0장이든 바로 가져간다
  const a = setup({ flags: { 4: { you: [C(0, 8), C(0, 9)], cpu: [C(1, 4)] } }, hands: { you: [C(0, 10), C(2, 2)], cpu: [C(3, 3)] }, deck: [C(4, 4)] });
  assert.ok(L.play(a, 'you', C(0, 10), 4).ok); assert.strictEqual(a.flags[4].owner, 'you');
  // 내 쪽 세 2(같은 숫자): 상대 주황 4·5 는 주황 3 이나 6 이 아직 나오지 않았으면 같은 색 연속이 될 수 있다 → 못 가져감
  const b = setup({ flags: { 1: { you: [C(0, 2), C(1, 2)], cpu: [C(1, 4), C(1, 5)] } }, hands: { you: [C(2, 2), C(5, 9)], cpu: [C(5, 8)] }, deck: [C(4, 4)] });
  assert.ok(L.play(b, 'you', C(2, 2), 1).ok); assert.strictEqual(b.flags[1].owner, null);
  // 주황 3 과 6 이 모두 판에 나와 있으면 상대는 같은 색(2000대)이 최고 → 세 2(3006)로 가져간다
  const c = setup({ flags: { 1: { you: [C(0, 2), C(1, 2)], cpu: [C(1, 4), C(1, 5)] }, 7: { you: [C(1, 3)], cpu: [C(1, 6)] } }, hands: { you: [C(2, 2), C(5, 9)], cpu: [C(5, 8)] }, deck: [C(4, 4)] });
  assert.ok(L.play(c, 'you', C(2, 2), 1).ok); assert.strictEqual(c.flags[1].owner, 'you');
});

test('winning: three flags side by side, or any five', () => {
  const st = setup({ flags: { 3: { you: [C(0, 8), C(0, 9), C(0, 10)] }, 4: { you: [C(1, 8), C(1, 9), C(1, 10)] }, 5: { you: [C(2, 8), C(2, 9)] } }, hands: { you: [C(2, 10), C(3, 1)], cpu: [C(4, 1)] }, deck: [C(5, 1)] });
  assert.ok(L.play(st, 'you', C(2, 10), 5).ok); assert.ok(st.over); assert.strictEqual(st.winner, 'you'); assert.strictEqual(st.why, 'three');
  const five = setup({ hands: { you: [C(0, 1)], cpu: [C(1, 1)] }, deck: [C(2, 1)] });
  for (const f of [0, 2, 4, 6]) five.flags[f].owner = 'cpu';
  five.flags[8].cpu = [C(3, 8), C(3, 9)]; five.hands.cpu = [C(3, 10)]; five.turn = 'cpu';
  assert.ok(L.play(five, 'cpu', C(3, 10), 8).ok); assert.strictEqual(five.winner, 'cpu'); assert.strictEqual(five.why, 'five');
});

test('a player with nothing to play passes; when neither can play the rest is settled', () => {
  const st = setup({ flags: { 0: { you: [C(0, 1), C(0, 2), C(0, 3)], cpu: [C(1, 5), C(2, 5)] } }, hands: { you: [], cpu: [C(3, 5)] }, turn: 'cpu' });
  for (let f = 1; f < 9; f++) { st.flags[f].you = [C(4, f), C(4, f), C(4, f)]; st.flags[f].cpu = [C(5, f), C(5, f), C(5, f)]; st.flags[f].owner = f % 2 ? 'you' : 'cpu'; }
  assert.ok(L.play(st, 'cpu', C(3, 5), 0).ok);
  assert.ok(st.over); assert.strictEqual(st.flags[0].owner, 'you', 'red 1-2-3 (colour run) beats three 5s'); assert.strictEqual(st.winner, 'you'); assert.strictEqual(st.why, 'five');
});

test('the computer only plays legal moves and every game ends (all levels, fixed seeds)', () => {
  for (const [a, b] of [['easy', 'hard'], ['normal', 'normal']]) for (let seed = 1; seed <= 3; seed++) {
    const st = L.newGame({ seed, first: seed % 2 ? 'you' : 'cpu' }); const lv = { you: a, cpu: b }; let g = 0;
    while (!st.over && g++ < 200) { const s = st.turn; st.level = lv[s]; const m = L.chooseMove(st, s); assert.ok(L.play(st, s, m.card, m.flag).ok); }
    assert.ok(st.over, `${a}/${b}/${seed}`);
  }
});

test('the computer never peeks: a different foe hand and deck order give the same choice', () => {
  for (const level of ['normal', 'hard']) for (let seed = 1; seed <= 4; seed++) {
    const mk = (swap) => {
      const st = L.newGame({ seed, first: 'cpu', level });
      if (swap) { const pool = st.hands.you.concat(st.deck); const r = L.rng(seed + 99); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } st.hands.you = pool.slice(0, 7); st.deck = pool.slice(7); }
      st.rand = L.rng(42); return st;
    };
    assert.deepStrictEqual(L.chooseMove(mk(false), 'cpu'), L.chooseMove(mk(true), 'cpu'), `${level}/${seed}`);
  }
});

test('stronger levels win more (computer against computer, fixed seeds)', () => {
  const games = (A, B, n) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const swap = i % 2, lv = swap ? { you: B, cpu: A } : { you: A, cpu: B }; const st = L.newGame({ seed: 700 + i, first: i % 4 < 2 ? 'you' : 'cpu' }); let g = 0; while (!st.over && g++ < 200) { const s = st.turn; st.level = lv[s]; const m = L.chooseMove(st, s); L.play(st, s, m.card, m.flag); } const wa = swap ? 'cpu' : 'you'; if (st.winner === wa) a++; else if (st.winner) b++; } return [a, b]; };
  const [n1, e1] = games('normal', 'easy', 16); assert.ok(n1 > e1 * 3, `normal ${n1} vs easy ${e1}`);
  const [h2, n2] = games('hard', 'normal', 24); assert.ok(h2 > n2 * 1.8, `hard ${h2} vs normal ${n2}`);
});
