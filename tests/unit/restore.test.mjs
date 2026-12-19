// restoreState: snapshots are untrusted and must never produce an unusable state.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../dist/js/rules.js';

const full = (t) => Array(12).fill(t);
function saved(patch = {}) {
  const g = R.newGame('two', true);
  g.players[0].coins = full('q');
  g.players[1].coins = ['p', 'n', 'd', null, null, null, null, null, null, null, null, null];
  return JSON.parse(JSON.stringify({ ...g, ...patch }));
}
/** Invariants every restored state must satisfy so the controller can't crash on it. */
function assertUsable(s) {
  assert.ok(s, 'state restored');
  assert.ok(Number.isInteger(s.turn) && s.turn >= 0 && s.turn < s.players.length, `turn ${s.turn}`);
  assert.ok(Number.isInteger(s.countP) && s.countP >= 0 && s.countP < s.players.length, `countP ${s.countP}`);
  const n = R.sortedCoins(s.players[s.countP]).length;
  for (const k of s.tally) assert.ok(Number.isInteger(k) && k >= 0 && k < n, `tally index ${k}`);
  assert.equal(new Set(s.tally).size, s.tally.length, 'tally has no duplicates');
  for (const key of ['wrong', 'hint', 'countWrong', 'spins'])
    assert.ok(Number.isInteger(s[key]) && s[key] >= 0, `${key} ${s[key]}`);
  assert.match(s.entry, /^(|0|[1-9]\d{0,2})$/, `entry ${JSON.stringify(s.entry)}`);
  for (const p of s.players)
    assert.ok(p.total === null || (Number.isInteger(p.total) && p.total >= 0), `total ${p.total}`);
  // activePlayer must exist in every phase
  assert.ok(R.activePlayer(s));
}

describe('restoreState: rejects garbage', () => {
  const bad = [
    undefined,
    null,
    0,
    1,
    'x',
    true,
    [],
    () => {},
    {},
    { started: false, players: [] },
    { started: 'true', players: [R.newPlayer('a')] },
    { started: true },
    { started: true, players: [] },
    { started: true, players: 'x' },
    { started: true, players: [R.newPlayer('a'), R.newPlayer('b'), R.newPlayer('c')] },
    { started: true, players: [null] },
    { started: true, players: [5] },
    { started: true, players: [{ name: 5, coins: full(null) }] },
    { started: true, players: [{ name: 'a', coins: full(null).slice(1) }] },
    { started: true, players: [{ name: 'a', coins: [...full(null), null] }] },
    { started: true, players: [{ name: 'a', coins: 'pppppppppppp' }] },
    { started: true, players: [{ name: 'a', coins: [...full(null).slice(1), 'x'] }] },
    { started: true, players: [{ name: 'a', coins: [...full(null).slice(1), 1] }] },
    { started: true, players: [{ name: 'a', coins: [...full(null).slice(1), undefined] }] },
  ];
  bad.forEach((raw, i) => test(`garbage #${i} -> null`, () => assert.equal(R.restoreState(raw), null)));
});

describe('restoreState: valid snapshots', () => {
  test('round trip of a fresh game', () => {
    const g = R.newGame('pig', false);
    const s = R.restoreState(JSON.parse(JSON.stringify(g)));
    assert.deepEqual(s, g);
  });
  test('round trip of a mid-game state', () => {
    const raw = saved({ phase: 'place', roll: 4, picked: 'q', turn: 1, wrong: 2, hint: 1, spins: 14, msg: 'hello' });
    const s = R.restoreState(raw);
    assert.equal(s.phase, 'place');
    assert.equal(s.roll, 4);
    assert.equal(s.picked, 'q');
    assert.equal(s.turn, 1);
    assert.equal(s.wrong, 2);
    assert.equal(s.hint, 1);
    assert.equal(s.spins, 14);
    assert.equal(s.msg, 'hello');
    assert.equal(s.mode, 'two');
    assert.equal(s.quarters, true);
    assertUsable(s);
  });
  test('every phase survives', () => {
    for (const phase of ['roll', 'rolling', 'pick', 'place', 'pig', 'count', 'done']) {
      const s = R.restoreState(saved({ phase, roll: 2, picked: 'n' }));
      assert.equal(s.phase, phase);
      assertUsable(s);
    }
  });
  test('unknown phase falls back to roll', () => {
    assert.equal(R.restoreState(saved({ phase: 'party' })).phase, 'roll');
    assert.equal(R.restoreState(saved({ phase: undefined })).phase, 'roll');
  });
  test('phases that need a roll fall back to roll without one', () => {
    for (const phase of ['pick', 'place', 'pig']) {
      assert.equal(R.restoreState(saved({ phase, roll: null, picked: 'p' })).phase, 'roll', phase);
      assert.equal(R.restoreState(saved({ phase, roll: 7, picked: 'p' })).phase, 'roll', `${phase} roll 7`);
      assert.equal(R.restoreState(saved({ phase, roll: '3', picked: 'p' })).phase, 'roll', `${phase} roll "3"`);
    }
  });
  test('invalid picked is dropped', () => {
    const s = R.restoreState(saved({ phase: 'pick', roll: 3, picked: 'x' }));
    assert.equal(s.picked, null);
  });
  test('unknown mode falls back to solo', () => {
    assert.equal(R.restoreState(saved({ mode: 'party' })).mode, 'solo');
  });
  test('player fields are cleaned', () => {
    const raw = saved();
    raw.players[0].pig = 'yes';
    raw.players[0].total = '300';
    raw.players[1].total = 47;
    const s = R.restoreState(raw);
    assert.equal(s.players[0].pig, false);
    assert.equal(s.players[0].total, null);
    assert.equal(s.players[1].total, 47);
  });
  test('turn and countP are clamped to the players', () => {
    let s = R.restoreState(saved({ turn: 5, countP: 9 }));
    assert.equal(s.turn, 1);
    assert.equal(s.countP, 1);
    s = R.restoreState(saved({ turn: -3, countP: -1 }));
    assert.equal(s.turn, 0);
    assert.equal(s.countP, 0);
    s = R.restoreState(saved({ turn: 'x', countP: Infinity }));
    assert.equal(s.turn, 0);
    assert.equal(s.countP, 0);
  });
  test('tally: non-numbers, out of range and duplicates are dropped', () => {
    const s = R.restoreState(saved({ phase: 'count', countP: 0, tally: [0, 0, 'a', -1, 12, 11, 3, null] }));
    assert.deepEqual(s.tally, [0, 11, 3]);
  });
  test('tally is checked against the counting player board', () => {
    // Player 2 has only 3 coins.
    const s = R.restoreState(saved({ phase: 'count', countP: 1, tally: [0, 2, 3, 5] }));
    assert.deepEqual(s.tally, [0, 2]);
  });
  test('tally that is not an array becomes empty', () => {
    assert.deepEqual(R.restoreState(saved({ tally: '012' })).tally, []);
  });
  test('entry: digits only, at most 3', () => {
    assert.equal(R.restoreState(saved({ entry: '12a34' })).entry, '123');
    assert.equal(R.restoreState(saved({ entry: 42 })).entry, '');
    assert.equal(R.restoreState(saved({ entry: '-7' })).entry, '7');
  });
  test('non-number counters become 0', () => {
    const s = R.restoreState(saved({ wrong: 'x', hint: null, countWrong: NaN, spins: Infinity }));
    assert.deepEqual([s.wrong, s.hint, s.countWrong, s.spins], [0, 0, 0, 0]);
  });
  test('msg must be a string', () => {
    assert.equal(R.restoreState(saved({ msg: 5 })).msg, '');
  });
  test('old format: q and cw are converted', () => {
    const raw = saved({ cw: 2 });
    delete raw.quarters;
    delete raw.countWrong;
    raw.q = true;
    const s = R.restoreState(raw);
    assert.equal(s.quarters, true);
    assert.equal(s.countWrong, 2);
    assert.equal(s.q, undefined, 'old key not copied');
    assert.equal(s.cw, undefined, 'old key not copied');
  });
  test('old format without q is classic', () => {
    const raw = saved();
    delete raw.quarters;
    assert.equal(R.restoreState(raw).quarters, false);
  });
  test('countWrong wins over cw when both are present', () => {
    assert.equal(R.restoreState(saved({ countWrong: 1, cw: 2 })).countWrong, 1);
  });
  test('quarters must be exactly true', () => {
    assert.equal(R.restoreState(saved({ quarters: 'true' })).quarters, false);
  });
  test('one-player snapshot', () => {
    const g = R.newGame('solo', true);
    g.players[0].coins = full('d');
    const s = R.restoreState(JSON.parse(JSON.stringify({ ...g, phase: 'count', turn: 1, countP: 1, tally: [11, 12] })));
    assert.equal(s.turn, 0);
    assert.equal(s.countP, 0);
    assert.deepEqual(s.tally, [11]);
    assertUsable(s);
  });
  test('does not keep a reference to the raw players array', () => {
    const raw = saved();
    const s = R.restoreState(raw);
    assert.notEqual(s.players, raw.players);
  });
});

describe('restoreState: boundary values that must not produce a broken state', () => {
  test('fractional countP does not throw', () => {
    let s;
    assert.doesNotThrow(() => {
      s = R.restoreState(saved({ countP: 0.5 }));
    });
    assertUsable(s);
  });
  test('fractional turn is made a whole player index', () => {
    const s = R.restoreState(saved({ turn: 0.5 }));
    assertUsable(s);
  });
  test('fractional tally indexes are dropped', () => {
    const s = R.restoreState(saved({ phase: 'count', countP: 0, tally: [1.5, 2] }));
    assert.deepEqual(s.tally, [2]);
    assert.doesNotThrow(() => R.runningTotals(R.sortedCoins(s.players[0]), s.tally));
  });
  test('negative or fractional counters are not kept', () => {
    const s = R.restoreState(saved({ wrong: -3, hint: -1, countWrong: 1.5, spins: -2 }));
    assertUsable(s);
  });
  test('NaN or negative player totals are not kept', () => {
    // Structured clone (window.claude.hot) can carry NaN, unlike JSON.
    const raw = saved();
    raw.players[0].total = NaN;
    raw.players[1].total = -5;
    const s = R.restoreState(raw);
    assertUsable(s);
  });
  test('restored entry has no leading zeros (same rule as typeKey)', () => {
    assert.equal(R.restoreState(saved({ entry: '007' })).entry, '7');
  });
});
