// Unit tests for the pure game rules in src/ts/rules.ts (built to dist/js/rules.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../dist/js/rules.js';

const board = (spec) => {
  // spec: string of coin letters, '.' for empty, padded with '.' to 12
  const coins = spec
    .padEnd(R.BOARD_SIZE, '.')
    .split('')
    .map((c) => (c === '.' ? null : c));
  return coins;
};
const player = (spec, extra = {}) => ({ name: 'You', pig: false, coins: board(spec), total: null, ...extra });

describe('constants and coin data', () => {
  test('board size and max entry digits', () => {
    assert.equal(R.BOARD_SIZE, 12);
    assert.equal(R.MAX_ENTRY_DIGITS, 3);
  });
  test('coin values', () => {
    assert.deepEqual(Object.fromEntries(Object.entries(R.COINS).map(([k, v]) => [k, v.value])), {
      p: 1,
      n: 5,
      d: 10,
      q: 25,
    });
  });
  test('coin names and plurals', () => {
    assert.deepEqual(
      ['p', 'n', 'd', 'q'].map((t) => [R.COINS[t].name, R.COINS[t].plural]),
      [
        ['Penny', 'Pennies'],
        ['Nickel', 'Nickels'],
        ['Dime', 'Dimes'],
        ['Quarter', 'Quarters'],
      ],
    );
  });
  test('MAX_MM is the largest coin diameter (the quarter)', () => {
    assert.equal(R.MAX_MM, R.COINS.q.mm);
    for (const c of Object.values(R.COINS)) assert.ok(c.mm <= R.MAX_MM);
    assert.ok(R.COINS.d.mm < R.COINS.p.mm, 'the dime is the smallest coin');
  });
  test('DIE_VALUES is 1..6', () => assert.deepEqual([...R.DIE_VALUES], [1, 2, 3, 4, 5, 6]));
});

describe('die to coin maps', () => {
  test('classic map: 1/4 penny, 2/5 nickel, 3/6 dime', () => {
    assert.deepEqual({ ...R.CLASSIC_MAP }, { 1: 'p', 2: 'n', 3: 'd', 4: 'p', 5: 'n', 6: 'd' });
  });
  test('quarter map: 1 p, 2 n, 3 d, 4 q, 5 p, 6 n', () => {
    assert.deepEqual({ ...R.QUARTER_MAP }, { 1: 'p', 2: 'n', 3: 'd', 4: 'q', 5: 'p', 6: 'n' });
  });
  test('dieMap picks the right map', () => {
    assert.equal(R.dieMap(true), R.QUARTER_MAP);
    assert.equal(R.dieMap(false), R.CLASSIC_MAP);
  });
  test('coinFor for every face in both sets', () => {
    for (const n of R.DIE_VALUES) {
      assert.equal(R.coinFor(n, true), R.QUARTER_MAP[n]);
      assert.equal(R.coinFor(n, false), R.CLASSIC_MAP[n]);
    }
    assert.equal(R.coinFor(4, true), 'q');
    assert.equal(R.coinFor(4, false), 'p');
  });
  test('classic map never yields a quarter', () => {
    assert.ok(!Object.values(R.CLASSIC_MAP).includes('q'));
  });
  test('coinTypes and countOrder', () => {
    assert.deepEqual(R.coinTypes(true), ['p', 'n', 'd', 'q']);
    assert.deepEqual(R.coinTypes(false), ['p', 'n', 'd']);
    assert.deepEqual(R.countOrder(true), ['q', 'd', 'n', 'p']);
    assert.deepEqual(R.countOrder(false), ['d', 'n', 'p']);
  });
  test('countOrder does not mutate a shared array', () => {
    R.countOrder(true);
    assert.deepEqual(R.coinTypes(true), ['p', 'n', 'd', 'q']);
  });
});

describe('type guards', () => {
  test('isDieValue', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) assert.equal(R.isDieValue(n), true);
    for (const v of [0, 7, -1, 1.5, NaN, Infinity, '1', null, undefined, {}, [1]])
      assert.equal(R.isDieValue(v), false, String(v));
  });
  test('isCoinType', () => {
    for (const t of ['p', 'n', 'd', 'q']) assert.equal(R.isCoinType(t), true);
    for (const v of ['P', 'x', '', 'pp', null, undefined, 1, {}]) assert.equal(R.isCoinType(v), false, String(v));
  });
});

describe('rollDie', () => {
  test('rng 0 gives 1', () =>
    assert.equal(
      R.rollDie(() => 0),
      1,
    ));
  test('rng 0.9999999 gives 6', () =>
    assert.equal(
      R.rollDie(() => 0.9999999),
      6,
    ));
  test('rng exactly 1.0 is clamped to 6', () =>
    assert.equal(
      R.rollDie(() => 1),
      6,
    ));
  test('each sixth maps to its face', () => {
    for (let n = 1; n <= 6; n++)
      assert.equal(
        R.rollDie(() => (n - 0.5) / 6),
        n,
      );
  });
  test('boundaries between faces', () => {
    assert.equal(
      R.rollDie(() => 1 / 6),
      2,
    );
    assert.equal(
      R.rollDie(() => 1 / 6 - 1e-9),
      1,
    );
    assert.equal(
      R.rollDie(() => 5 / 6),
      6,
    );
  });
  test('default rng always gives a die value', () => {
    for (let i = 0; i < 500; i++) assert.ok(R.isDieValue(R.rollDie()));
  });
  test('rng is called exactly once', () => {
    let calls = 0;
    R.rollDie(() => {
      calls++;
      return 0.5;
    });
    assert.equal(calls, 1);
  });
});

describe('players and new games', () => {
  test('newPlayer', () => {
    const p = R.newPlayer('Zoe');
    assert.deepEqual(p, { name: 'Zoe', pig: false, coins: Array(12).fill(null), total: null });
    assert.equal(R.newPlayer('Piggy', true).pig, true);
  });
  test('newPlayer boards are independent arrays', () => {
    const a = R.newPlayer('a'),
      b = R.newPlayer('b');
    a.coins[0] = 'p';
    assert.equal(b.coins[0], null);
  });
  test('playersFor each mode', () => {
    assert.deepEqual(
      R.playersFor('solo').map((p) => [p.name, p.pig]),
      [['You', false]],
    );
    assert.deepEqual(
      R.playersFor('two').map((p) => [p.name, p.pig]),
      [
        ['Player 1', false],
        ['Player 2', false],
      ],
    );
    assert.deepEqual(
      R.playersFor('pig').map((p) => [p.name, p.pig]),
      [
        ['You', false],
        ['Piggy', true],
      ],
    );
  });
  test('newGame defaults', () => {
    const g = R.newGame('pig', false);
    assert.equal(g.mode, 'pig');
    assert.equal(g.quarters, false);
    assert.equal(g.started, true);
    assert.equal(g.phase, 'roll');
    assert.equal(g.turn, 0);
    assert.equal(g.roll, null);
    assert.equal(g.picked, null);
    assert.deepEqual([g.wrong, g.hint, g.countP, g.countWrong, g.spins], [0, 0, 0, 0, 0]);
    assert.deepEqual(g.tally, []);
    assert.equal(g.entry, '');
    assert.equal(g.msg, '');
    assert.equal(g.players.length, 2);
  });
});

describe('board helpers', () => {
  test('filled / isFull / allFull / emptySpots', () => {
    const empty = player('');
    const some = player('p.n.d');
    const full = player('pppppppppppp');
    assert.equal(R.filled(empty), 0);
    assert.equal(R.filled(some), 3);
    assert.equal(R.filled(full), 12);
    assert.equal(R.isFull(full), true);
    assert.equal(R.isFull(some), false);
    assert.equal(R.allFull([full, full]), true);
    assert.equal(R.allFull([full, some]), false);
    assert.equal(R.allFull([]), true);
    assert.deepEqual(R.emptySpots(some), [1, 3, 5, 6, 7, 8, 9, 10, 11]);
    assert.deepEqual(R.emptySpots(full), []);
    assert.deepEqual(R.emptySpots(empty), [...Array(12).keys()]);
  });
  test('total and valueOf', () => {
    assert.equal(R.total(player('')), 0);
    assert.equal(R.total(player('pndq')), 41);
    assert.equal(R.total(player('qqqqqqqqqqqq')), 300);
    assert.equal(R.total(player('pppppppppppp')), 12);
    assert.equal(R.valueOf([]), 0);
    assert.equal(R.valueOf(['q', 'd', 'n', 'p', 'p']), 42);
  });
  test('sortedCoins: biggest first, empties dropped, board untouched', () => {
    const p = player('p.nq.d.p');
    assert.deepEqual(R.sortedCoins(p), ['q', 'd', 'n', 'p', 'p']);
    assert.deepEqual(p.coins.slice(0, 8), ['p', null, 'n', 'q', null, 'd', null, 'p']);
  });
  test('activePlayer uses turn while playing and countP while counting', () => {
    const g = R.newGame('two', true);
    g.turn = 1;
    g.countP = 0;
    for (const ph of ['roll', 'rolling', 'pick', 'place', 'pig']) {
      g.phase = ph;
      assert.equal(R.activePlayer(g), g.players[1], ph);
    }
    for (const ph of ['count', 'done']) {
      g.phase = ph;
      assert.equal(R.activePlayer(g), g.players[0], ph);
    }
  });
  test('nextTurn wraps', () => {
    const two = R.newGame('two', true);
    assert.equal(R.nextTurn(two), 1);
    two.turn = 1;
    assert.equal(R.nextTurn(two), 0);
    assert.equal(R.nextTurn(R.newGame('solo', true)), 0);
  });
  test('nextCounter', () => {
    const a = player('', { total: null }),
      b = player('', { total: null });
    assert.equal(R.nextCounter([a, b], -1), 0);
    assert.equal(R.nextCounter([a, b], 0), 1);
    assert.equal(R.nextCounter([a, b], 1), -1);
    a.total = 5;
    assert.equal(R.nextCounter([a, b], -1), 1);
    b.total = 0; // a total of zero still counts as counted
    assert.equal(R.nextCounter([a, b], -1), -1);
  });
});

describe('counting helpers', () => {
  const L = ['q', 'd', 'n', 'p', 'p'];
  test('runningTotals follows tap order', () => {
    assert.deepEqual(R.runningTotals(L, []), []);
    assert.deepEqual(R.runningTotals(L, [0, 1, 2, 3, 4]), [25, 35, 40, 41, 42]);
    assert.deepEqual(R.runningTotals(L, [4, 0, 2]), [1, 26, 31]);
  });
  test('tallySum', () => {
    assert.equal(R.tallySum(L, []), 0);
    assert.equal(R.tallySum(L, [0, 4]), 26);
    assert.equal(R.tallySum(L, [0, 1, 2, 3, 4]), 42);
  });
  test('countGroups: q, d, n, p order with indexes and subtotals', () => {
    assert.deepEqual(R.countGroups(['q', 'q', 'd', 'n', 'n', 'n', 'p']), [
      { type: 'q', indexes: [0, 1], subtotal: 50 },
      { type: 'd', indexes: [2], subtotal: 10 },
      { type: 'n', indexes: [3, 4, 5], subtotal: 15 },
      { type: 'p', indexes: [6], subtotal: 1 },
    ]);
  });
  test('countGroups leaves out empty groups and keeps order for unsorted input', () => {
    assert.deepEqual(R.countGroups([]), []);
    assert.deepEqual(
      R.countGroups(['p', 'd', 'p']).map((g) => [g.type, g.indexes]),
      [
        ['d', [1]],
        ['p', [0, 2]],
      ],
    );
  });
  test('skipCountLabel', () => {
    assert.deepEqual(['p', 'n', 'd', 'q'].map(R.skipCountLabel), ['ones', 'fives', 'tens', '25s']);
  });
});

describe('typeKey', () => {
  test('appends digits', () => {
    assert.equal(R.typeKey('', '4'), '4');
    assert.equal(R.typeKey('4', '2'), '42');
    assert.equal(R.typeKey('42', '0'), '420');
  });
  test('max 3 digits', () => {
    assert.equal(R.typeKey('123', '4'), '123');
    assert.equal(R.typeKey('999', '9'), '999');
  });
  test('leading zeros are dropped but a lone zero stays', () => {
    assert.equal(R.typeKey('', '0'), '0');
    assert.equal(R.typeKey('0', '0'), '0');
    assert.equal(R.typeKey('0', '7'), '7');
  });
  test('del removes the last digit, and is safe when empty', () => {
    assert.equal(R.typeKey('123', 'del'), '12');
    assert.equal(R.typeKey('1', 'del'), '');
    assert.equal(R.typeKey('', 'del'), '');
  });
  test('non-digit keys are ignored', () => {
    for (const k of ['a', '', ' ', '12', '-', '.', 'ok', 'Enter', '٣', '1a'])
      assert.equal(R.typeKey('5', k), '5', JSON.stringify(k));
  });
  test('del works at the digit limit', () => assert.equal(R.typeKey('300', 'del'), '30'));
});

describe('judgeAnswer', () => {
  const base = { entry: '42', total: 42, tallied: 0, tallyCount: 0, coinCount: 5, wrongBefore: 0 };
  test('empty entry', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '' }), 'empty');
    assert.equal(R.judgeAnswer({ ...base, entry: '', wrongBefore: 5 }), 'empty');
  });
  test('correct, whatever the history', () => {
    assert.equal(R.judgeAnswer(base), 'correct');
    assert.equal(R.judgeAnswer({ ...base, wrongBefore: 7, tallyCount: 2, tallied: 35 }), 'correct');
  });
  test('correct with a zero total', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '0', total: 0 }), 'correct');
  });
  test('partial: typed the running total with some coins untapped', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '35', tallied: 35, tallyCount: 2 }), 'partial');
    assert.equal(R.judgeAnswer({ ...base, entry: '35', tallied: 35, tallyCount: 2, wrongBefore: 2 }), 'partial');
  });
  test('not partial when nothing was tapped', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '0', tallied: 0, tallyCount: 0 }), 'tip');
  });
  test('not partial when every coin was tapped', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '41', total: 42, tallied: 41, tallyCount: 5 }), 'tip');
  });
  test('not partial when the number differs from the running total', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '36', tallied: 35, tallyCount: 2 }), 'tip');
  });
  test('escalation: tip, subtotals, together, together', () => {
    const wrong = { ...base, entry: '40' };
    assert.equal(R.judgeAnswer({ ...wrong, wrongBefore: 0 }), 'tip');
    assert.equal(R.judgeAnswer({ ...wrong, wrongBefore: 1 }), 'subtotals');
    assert.equal(R.judgeAnswer({ ...wrong, wrongBefore: 2 }), 'together');
    assert.equal(R.judgeAnswer({ ...wrong, wrongBefore: 9 }), 'together');
  });
  test('leading zeros compare as numbers', () => {
    assert.equal(R.judgeAnswer({ ...base, entry: '042' }), 'correct');
  });
});

describe('outcome', () => {
  test('single player', () => {
    const p = player('qd', { total: 35 });
    assert.deepEqual(R.outcome([p]), { max: 35, winners: [p], tie: false });
  });
  test('clear winner', () => {
    const a = player('', { total: 50 }),
      b = player('', { total: 80 });
    const o = R.outcome([a, b]);
    assert.equal(o.max, 80);
    assert.deepEqual(o.winners, [b]);
    assert.equal(o.tie, false);
  });
  test('tie', () => {
    const a = player('', { total: 60 }),
      b = player('', { total: 60 });
    const o = R.outcome([a, b]);
    assert.equal(o.tie, true);
    assert.equal(o.winners.length, 2);
    assert.equal(o.max, 60);
  });
  test('uncounted players fall back to the board total', () => {
    const a = player('qq'),
      b = player('', { total: 40 });
    const o = R.outcome([a, b]);
    assert.equal(o.max, 50);
    assert.deepEqual(o.winners, [a]);
  });
  test('a typed total of 0 is used, not the board total', () => {
    const a = player('qq', { total: 0 }),
      b = player('p', { total: 1 });
    assert.deepEqual(R.outcome([a, b]).winners, [b]);
  });
});

describe('text helpers', () => {
  test('article', () => {
    assert.deepEqual(['p', 'n', 'd', 'q'].map(R.article), ['a penny', 'a nickel', 'a dime', 'a quarter']);
  });
  test('possessive', () => {
    assert.equal(R.possessive('You'), 'Your');
    assert.equal(R.possessive('Piggy'), "Piggy's");
    assert.equal(R.possessive('Player 2'), "Player 2's");
  });
  test('describeCoins: biggest first, singular and plural', () => {
    assert.equal(R.describeCoins(player('qqdppp')), '2 quarters, 1 dime, 3 pennies');
    assert.equal(R.describeCoins(player('npnn')), '3 nickels, 1 penny');
    assert.equal(R.describeCoins(player('q')), '1 quarter');
    assert.equal(R.describeCoins(player('')), '');
  });
  test('tutorialCoins', () => {
    assert.deepEqual(R.tutorialCoins(true), ['q', 'd', 'n', 'p', 'p']);
    assert.deepEqual(R.tutorialCoins(false), ['d', 'd', 'n', 'p', 'p']);
    assert.equal(R.valueOf(R.tutorialCoins(true)), 42);
    assert.equal(R.valueOf(R.tutorialCoins(false)), 27);
    // already in counting order (biggest first)
    for (const q of [true, false]) {
      const L = R.tutorialCoins(q);
      assert.deepEqual(
        [...L].sort((a, b) => R.COINS[b].value - R.COINS[a].value),
        L,
      );
    }
  });
});
