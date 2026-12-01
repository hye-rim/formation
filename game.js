'use strict';
// 오락실 튜토리얼이 '진짜로 일어난 일'을 알아채는 신호 (arcade/public/tutorial.js 가 듣는다. 튜토리얼이 아니면 아무도 안 듣는다)
const tutorialSignal = (type) => window.dispatchEvent(new CustomEvent('arcade:tutorial', { detail: { type } }));

// 진형 대결: 화면·입력·소리. 규칙과 컴퓨터는 logic.js (LOGIC_JH)
(() => {
const L = LOGIC_JH;
const $ = (id) => document.getElementById(id);
const TUT = /[?&]tutorial=1/.test(location.search);
const REC_KEY = 'formationRec', WINS_KEY = 'formationWins', MUTE_KEY = 'formationMuted';
const LEVELS = [{ id: 'easy', name: '쉬움', desc: '자주 아무 데나 내요' }, { id: 'normal', name: '보통', desc: '깃발마다 이길 확률을 봐요' }, { id: 'hard', name: '어려움', desc: '경기 전체 승률로 골라요' }];
const SYM = ['●', '▲', '■', '◆', '★', '♥'];
const SHORT = ['합', '연속', '한 색', '같은 수', '색 연속'];
const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
let rec = (() => { try { const o = JSON.parse(store.get(REC_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } })();
let muted = store.get(MUTE_KEY) === '1';
const saveRec = () => { store.set(REC_KEY, JSON.stringify(rec)); store.set(WINS_KEY, String(Object.values(rec).reduce((a, r) => a + (r.w || 0), 0))); };

// ---------- 소리 ----------
let audio = null;
function tone(freq, dur, type = 'sine', vol = 0.08, slide = 0) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime, o = audio.createOscillator(), g2 = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g2.gain.setValueAtTime(vol, t); g2.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g2).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch (_) {}
}
const seq = (notes, step, type = 'triangle', vol = 0.09) => notes.forEach((f, i) => setTimeout(() => tone(f, step * 0.0009, type, vol), i * step));
const sfx = { pick: () => tone(600, 0.04, 'triangle', 0.05), play: () => tone(440, 0.07, 'triangle', 0.08), cpu: () => tone(330, 0.07, 'triangle', 0.07), bad: () => tone(160, 0.14, 'square', 0.06), claim: () => seq([523, 784], 90), lostFlag: () => seq([330, 247], 110, 'sawtooth', 0.05), win: () => seq([523, 659, 784, 1046, 1318], 120), lose: () => seq([392, 330, 262], 150, 'sawtooth', 0.07) };

// ---------- 상태 ----------
let st = null, level = 'normal', phase = 'title', selected = null, timers = [], fresh = new Set(), freshFlags = new Set();
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
const setMsg = (t) => { $('msg').innerHTML = t; };
const label = (id) => L.COLOR_NAMES[L.colorOf(id)] + ' ' + L.valueOf(id);

function startGame(lv) {
  clearTimers(); level = lv; selected = null; fresh = new Set(); freshFlags = new Set();
  st = L.newGame({ seed: TUT ? 11 : (Date.now() % 99991) + 1, level: TUT ? 'easy' : lv, first: 'you' });
  phase = 'play'; $('overlay').classList.add('hidden'); render(); tutorialSignal('start');
  setMsg(TUT ? '연습이에요. 컴퓨터는 쉬움으로 둬요.' : '내가 먼저예요. 손의 카드를 골라 <b>깃발 아래 내 자리</b>에 놓아요.');
}

// ---------- 그리기 ----------
const mini = (id, cls = 'mc') => { const d = document.createElement('div'); d.className = cls + ' k' + L.colorOf(id) + (fresh.has(id) ? ' fresh' : ''); d.innerHTML = '<span class="sy">' + SYM[L.colorOf(id)] + '</span>' + L.valueOf(id); return d; };
function render() {
  const board = $('board'); board.innerHTML = '';
  const myTurn = phase === 'play' && st.turn === 'you' && !st.over;
  st.flags.forEach((fl, f) => {
    const col = document.createElement('div'); col.className = 'fcol' + (myTurn && selected != null && fl.owner === null && fl.you.length < L.SLOTS ? ' target' : '');
    const cpu = document.createElement('div'); cpu.className = 'side cpu' + (fl.owner === 'you' ? ' lost' : '');
    const tagC = document.createElement('div'); tagC.className = 'tag'; tagC.textContent = fl.cpu.length === 3 ? SHORT[L.rankOf(fl.cpu)] : ''; cpu.appendChild(tagC);
    fl.cpu.slice().reverse().forEach((id) => cpu.appendChild(mini(id)));
    const flag = document.createElement('div'); flag.className = 'flag' + (fl.owner ? ' ' + fl.owner : '') + (freshFlags.has(f) ? ' fresh' : ''); flag.textContent = fl.owner ? '🚩' : f + 1;
    const you = document.createElement('div'); you.className = 'side you' + (fl.owner === 'cpu' ? ' lost' : '');
    fl.you.forEach((id) => you.appendChild(mini(id)));
    const tagY = document.createElement('div'); tagY.className = 'tag'; tagY.textContent = fl.you.length === 3 ? SHORT[L.rankOf(fl.you)] : ''; you.appendChild(tagY);
    col.append(cpu, flag, you); col.onclick = () => tapFlag(f); board.appendChild(col);
  });
  const hand = $('hand'); hand.innerHTML = '';
  st.hands.you.slice().sort((a, b) => L.colorOf(a) - L.colorOf(b) || L.valueOf(a) - L.valueOf(b)).forEach((id) => {
    const d = mini(id, 'hc'); if (id === selected) d.classList.add('sel'); d.onclick = () => tapHand(id); hand.appendChild(d);
  });
  const n = (s) => st.flags.filter((f) => f.owner === s).length;
  $('myFlags').textContent = n('you'); $('cpuFlags').textContent = n('cpu'); $('deckCnt').textContent = st.deck.length;
  banner();
}
function banner() {
  const b = $('banner'); if (phase !== 'play' || st.over) return;
  if (st.turn !== 'you') b.innerHTML = '컴퓨터 차례…';
  else b.innerHTML = selected == null ? '내 차례 — <b>카드를 골라요</b>' : '<b>' + label(selected) + '</b> — 놓을 깃발(노란 테두리)을 눌러요';
}

// ---------- 조작 ----------
function tapHand(id) {
  if (phase !== 'play' || st.over || st.turn !== 'you') return;
  selected = selected === id ? null : id; if (selected != null) tutorialSignal('select'); sfx.pick(); render();
}
function tapFlag(f) {
  if (phase !== 'play' || st.over || st.turn !== 'you') return;
  if (selected == null) { setMsg('먼저 아래 <b>손에서 카드</b>를 골라요.'); return; }
  const fl = st.flags[f];
  if (fl.owner !== null) { sfx.bad(); setMsg('이미 주인이 정해진 깃발이에요.'); return; }
  if (fl.you.length >= L.SLOTS) { sfx.bad(); setMsg('이 깃발에는 벌써 <b>3장</b>을 놓았어요.'); return; }
  const id = selected, r = L.play(st, 'you', id, f); if (!r.ok) { sfx.bad(); return; }
  selected = null; fresh = new Set([id]); sfx.play(); tutorialSignal('play');
  after('you', '<b>' + label(id) + '</b>를 ' + (f + 1) + '번 깃발에 놓았어요' + (r.drew != null ? ' · 한 장 뽑음' : ''));
}
// 한 수 뒤: 가져간 깃발을 알리고, 끝났는지 · 다음 차례
function after(side, text) {
  const claims = st.events.filter((e) => e.t === 'claim'); freshFlags = new Set(claims.map((e) => e.flag));
  for (const c of claims) { if (c.side === 'you') { sfx.claim(); tutorialSignal('claim'); } else sfx.lostFlag(); }
  const passed = st.events.find((e) => e.t === 'pass');
  let t = text;
  if (claims.length) t += '. ' + claims.map((c) => (c.side === 'you' ? '🚩 내가 ' : '컴퓨터가 ') + (c.flag + 1) + '번 깃발을 가져갔어요').join(', ');
  if (passed) t += passed.side === 'you' ? ' · 나는 놓을 곳이 없어 건너뛰어요' : ' · 컴퓨터는 놓을 곳이 없어 건너뛰어요';
  render(); setMsg(t);
  if (st.over) return end();
  if (st.turn === 'cpu') { phase = 'cpu'; render(); later(cpuTurn, TUT ? 600 : 800); }
  else phase = 'play';
  render();
}
function cpuTurn() {
  if (!st || st.over) return;
  const m = L.chooseMove(st, 'cpu'); if (!m) return;
  const r = L.play(st, 'cpu', m.card, m.flag); if (!r.ok) return;
  fresh = new Set([m.card]); sfx.cpu(); phase = 'play';
  after('cpu', '컴퓨터가 <b>' + label(m.card) + '</b>를 ' + (m.flag + 1) + '번 깃발에 놓았어요');
}
function end() {
  phase = 'over'; clearTimers(); selected = null; render();
  const w = st.winner, r = rec[level] = rec[level] || { w: 0, l: 0, d: 0 };
  if (!TUT) { if (w === 'you') r.w++; else if (w === 'cpu') r.l++; else r.d++; saveRec(); }
  w === 'you' ? sfx.win() : sfx.lose(); tutorialSignal('over');
  const why = st.why === 'three' ? '이웃한 깃발 3개' : st.why === 'five' ? '깃발 5개' : '남은 깃발을 겨뤄 깃발 수';
  $('banner').innerHTML = w === 'you' ? '🎉 <b>승리!</b> ' + why : w === 'cpu' ? '😢 <b>패배</b> ' + why : '🤝 <b>무승부</b>';
  later(() => {
    const ov = $('overlay'); ov.classList.remove('hidden');
    const n = (s) => st.flags.filter((f) => f.owner === s).length;
    ov.innerHTML = '<h1>' + (w === 'you' ? '🎉 승리!' : w === 'cpu' ? '😢 패배' : '🤝 무승부') + '</h1><p>' + (w ? (w === 'you' ? '내가 ' : '컴퓨터가 ') + '<b>' + why + '</b>를 차지했어요.' : '깃발 수가 같아요.') + '<br>깃발 나 ' + n('you') + ' : 컴퓨터 ' + n('cpu') + (TUT ? '' : '<br>' + LEVELS.find((l) => l.id === level).name + ' 전적 ' + r.w + '승 ' + r.l + '패') + '</p><div class="col"><button id="againBtn">한 판 더</button><button class="sub" id="seeBtn">판 다시 보기</button><button class="sub" id="titleBtn">난이도 고르기</button></div>';
    $('againBtn').onclick = () => startGame(level); $('titleBtn').onclick = showTitle; $('seeBtn').onclick = () => ov.classList.add('hidden');
  }, 1300);
}
const RANK_EX = [[4, [[0, 4], [0, 5], [0, 6]], '같은 색 연속'], [3, [[1, 7], [3, 7], [5, 7]], '같은 숫자 셋'], [2, [[4, 2], [4, 6], [4, 9]], '같은 색'], [1, [[2, 5], [0, 6], [3, 7]], '연속(색은 아무거나)'], [0, [[5, 10], [1, 8], [3, 3]], '그 밖: 숫자 합']];
const ranksHtml = () => '<div class="ranks">' + RANK_EX.map(([, ex, name], i) => '<div><b style="width:16px">' + (i + 1) + '</b><span class="ex">' + ex.map(([c, v]) => '<span class="k' + c + '">' + v + '</span>').join('') + '</span>' + name + '</div>').join('') + '</div>';
function showHelp() {
  if (phase === 'title') return;
  const prev = phase; phase = 'help';
  const ov = $('overlay'); ov.classList.remove('hidden');
  ov.innerHTML = '<h2>진형 순서 (센 것부터)</h2>' + ranksHtml() + '<p>같은 등급이면 <b>숫자 합</b>이 큰 쪽, 합도 같으면 <b>먼저 3장을 채운 쪽</b>이 이겨요.<br>내 진형이 다 찼고 <b>아직 안 나온 카드로는 상대가 절대 못 이기면</b> 상대가 덜 채웠어도 깃발을 바로 가져와요(저절로).</p><div class="col"><button id="closeBtn">계속하기</button></div>';
  $('closeBtn').onclick = () => { phase = prev; ov.classList.add('hidden'); render(); };
}
function showTitle() {
  clearTimers(); phase = 'title';
  const ov = $('overlay'); ov.classList.remove('hidden');
  ov.innerHTML = '<h1>🚩 진형 대결</h1><p>6색 × 1~10 카드 60장. <b>깃발 9개</b> 앞에 각자 카드를 <b>3장씩</b> 놓아 진형을 만들어요. 차례마다 손의 카드 <b>한 장을 놓고 한 장 뽑아요</b>.<br>더 센 진형이 깃발을 가져가고, <b>깃발 5개</b> 또는 <b>이웃한 깃발 3개</b>를 먼저 가지면 승리!</p>' + ranksHtml() +
    '<div class="col" id="lv">' + LEVELS.map((l) => '<button data-lv="' + l.id + '">' + l.name + '<small>' + l.desc + (rec[l.id] ? ' · ' + (rec[l.id].w || 0) + '승 ' + (rec[l.id].l || 0) + '패' : '') + '</small></button>').join('') + '</div>';
  ov.querySelectorAll('#lv button').forEach((b) => { b.onclick = () => startGame(b.dataset.lv); });
}

$('homeBtn').onclick = showTitle;
$('helpBtn').onclick = showHelp;
$('muteBtn').onclick = () => { muted = !muted; store.set(MUTE_KEY, muted ? '1' : '0'); $('muteBtn').textContent = muted ? '🔇' : '🔊'; };
$('muteBtn').textContent = muted ? '🔇' : '🔊';
addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') $('muteBtn').click(); });
/* @test-hooks:start */
window.__jh = { get st() { return st; }, get phase() { return phase; }, startGame, tapHand, tapFlag, cpuTurn, render };
/* @test-hooks:end */

st = L.newGame({ seed: 1 }); phase = 'title'; render(); $('banner').textContent = ''; showTitle();
})();
