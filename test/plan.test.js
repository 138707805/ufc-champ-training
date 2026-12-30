// 실행: node --test
const test = require('node:test');
const assert = require('node:assert');
global.window = {};
require('../data.js'); require('../moves.js');
const P = require('../plan.js');
const F = window.UFC_DATA.fighters;
const plan = (o) => Object.assign({ id: 'p', fid: F[0].id, level: 3, days: [0, 2, 4], gear: 'gym', partner: true }, o);
const done = (n, o) => Array.from({ length: n }, (_, i) => Object.assign({ plan: 'p', ts: i, rpe: 5 }, o));
const nums = (t) => (t.match(/\d+/g) || []).map(Number);

test('어떤 설정에서도 선수의 일반인용 원본보다 양이 늘지 않는다', () => {
  for (const f of F) for (const level of [1, 2, 3]) for (const gear of ['home', 'gym']) for (const partner of [true, false]) for (let n = 0; n < 16; n++) {
    const s = P.session(f, plan({ fid: f.id, level, gear, partner }), done(n));
    assert.ok(s.tasks.length >= 2);
    s.tasks.forEach((t) => {
      assert.ok(!/\d+R|\d×\d|NaN|undefined/.test(t.text), t.text);
      const max = Math.max(...nums(t.raw), 5);
      nums(t.text).forEach((x) => assert.ok(x <= max, `${t.raw} -> ${t.text}`));
      if (t.timer) assert.ok(t.timer.rounds >= 1 && t.timer.work > 0 && t.timer.rest >= 0);
      assert.ok(window.CHAMP_MOVES.some((m) => m[0].test(t.text)), '설명 없음: ' + t.text);
      assert.ok(!/사우나|감량|수분/.test(t.text), t.text);
    });
  }
});

test('처음이거나, 상대가 없거나, 쉬어 가는 주에는 맞대결이 없다', () => {
  const spar = (o, n) => F.some((f) => P.session(f, plan(Object.assign({ fid: f.id }, o)), done(n)).tasks.some((t) => /스파링|롤링|스파이더/.test(t.text)));
  for (let n = 0; n < 12; n++) { assert.ok(!spar({ level: 1 }, n)); assert.ok(!spar({ partner: false }, n)); }
  for (let n = 9; n < 12; n++) assert.ok(!spar({}, n));
  assert.ok(spar({}, 2));
});

test('기구가 없으면 기구 동작이 남지 않는다', () => {
  for (const f of F) for (let n = 0; n < 4; n++) P.session(f, plan({ fid: f.id, gear: 'home' }), done(n)).tasks
    .forEach((t) => assert.ok(!/미트|샌드백|트랩바|고블릿|바벨|케틀벨|메디신볼|풀업|로잉|배틀|슬레드|익스텐션|페이스 풀|벤치/.test(t.text), t.text));
});

test('주차는 한 횟수로 넘어가고, 4주 뒤 다시 1주차가 된다', () => {
  const at = (n) => P.session(F[0], plan(), done(n));
  assert.deepEqual([at(0).week, at(2).week, at(3).week, at(9).week, at(12).week, at(12).cycle], [1, 1, 2, 4, 1, 2]);
  assert.ok(at(12).cycleEnd && !at(11).cycleEnd && !at(0).cycleEnd);
});

test('힘들었거나 아팠으면 다음 양이 줄어든다', () => {
  const rounds = (l) => nums(P.session(F[0], plan(), l).tasks[1].text)[1];
  const seven = (o) => done(7, o); // 3주차, 미트 6라운드 날
  assert.equal(rounds(seven({ rpe: 5 })), 6);
  assert.equal(rounds(seven({ rpe: 9 })), 4);
  for (const f of F) for (const level of [1, 2, 3]) for (let n = 1; n < 12; n++) { // 줄였다고 말하면 실제로 줄어 있다
    const txt = (o) => P.session(f, plan({ fid: f.id, level, gear: 'home', partner: false }), done(n, o));
    const a = txt({}), b = txt({ pain: true });
    if (/양을 줄였어요/.test(b.adjust)) assert.notDeepEqual(a.tasks.map((x) => x.text), b.tasks.map((x) => x.text));
  }
  assert.match(P.session(F[0], plan(), seven({ rpe: 5, pain: true })).adjust, /통증/);
  assert.equal(P.session(F[0], plan(), done(2, { rpe: 10 })).adjust, ''); // 두 번으로는 바꾸지 않는다
});

test('타이머는 지난 시간만으로 구간을 맞힌다', () => {
  const c = { rounds: 3, work: 180, rest: 60, prep: 10 };
  const at = (s) => { const a = P.timerAt(c, s); return [a.phase, a.round, a.left]; };
  assert.deepEqual(at(0), ['prep', 1, 10]);
  assert.deepEqual(at(10), ['work', 1, 180]);
  assert.deepEqual(at(190), ['rest', 1, 60]);
  assert.deepEqual(at(250), ['work', 2, 180]);
  assert.deepEqual(at(669), ['work', 3, 1]);
  assert.equal(at(670)[0], 'done');
  assert.equal(at(99999)[0], 'done');
  assert.deepEqual(P.segments({ rounds: 2, work: 30, rest: 0 }).map((s) => s.phase), ['work', 'work']);
});

test('이어 온 주 수: 이번 주를 아직 안 했어도 끊기지 않는다', () => {
  const now = new Date(2026, 11, 30); // 수요일
  const e = (d) => ({ date: d });
  assert.deepEqual(P.stats([e('2026-12-22'), e('2026-12-16'), e('2026-12-01')], now), { total: 3, month: 3, streak: 2 });
  assert.equal(P.stats([e('2026-12-28'), e('2026-12-27')], now).streak, 2);
  assert.equal(P.stats([], now).streak, 0);
});

test('처음이면 한 라운드가 2분을 넘지 않는다', () => {
  for (const f of F) for (let n = 0; n < 12; n++) P.session(f, plan({ fid: f.id, level: 1, partner: false }), done(n)).tasks
    .forEach((t) => assert.ok(!t.timer || t.timer.rounds === 1 || t.timer.work <= 120, t.text));
});

test('예전 기록을 옮긴다', () => {
  const got = P.migrate({
    'ufc.rpeLog.joshua-van': JSON.stringify([{ date: '2026-12-30', score: 7, note: '좋음' }, { date: 'x', score: 3 }]),
    'ufc.week.joshua-van.beginner.2026-12-28': JSON.stringify({ 2: true, 5: true }),
    'ufc.main': '"joshua-van"', broken: '{'
  });
  assert.equal(P.migrate({ 'ufc.week.a.model.2026-12-28': '{"6":true}' }, () => true).length, 0);
  assert.deepEqual(got.map((x) => [x.date, x.rpe, x.note]), [['2026-12-30', 7, '좋음'], ['2027-01-02', 0, '']]);
});

test('망가진 백업은 걸러 낸다', () => {
  const ids = F.map((f) => f.id);
  assert.equal(P.cleanLog('x', ids), null);
  assert.equal(P.cleanLog([{ date: ['2026-12-30'], ts: 1, fid: ids[0] }], ids).length, 0);
  assert.equal(P.cleanPlan({ fid: ids[0], level: 'constructor', days: [0, 2] }, ids), null);
  assert.equal(P.cleanLog([{ date: '2026-12-30', fid: 'nobody' }, null, { date: '2026-12-30', fid: ids[0], rpe: 99 }], ids)[0].rpe, 10);
  assert.equal(P.cleanPlan({ fid: ids[0], level: 1, days: [0, 0, 9] }, ids), null);
  assert.deepEqual(P.cleanPlan({ id: 'a', fid: ids[0], level: 1, days: [4, 0] }, ids).days, [0, 4]);
});
