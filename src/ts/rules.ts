/**
 * Pure game rules: no DOM, no timers, no randomness unless injected.
 * Everything here is unit-tested in tests/unit.
 */

export type CoinType = 'p' | 'n' | 'd' | 'q';
export type Mode = 'solo' | 'pig' | 'two';
export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;
/**
 * roll    – waiting for the current player to roll
 * rolling – die animation in progress
 * pick    – human must choose the coin that matches the roll
 * place   – human must tap an empty circle
 * pig     – the computer player is taking its turn
 * count   – counting phase (one player at a time, see countP)
 * done    – results are showing
 */
export type Phase = 'roll' | 'rolling' | 'pick' | 'place' | 'pig' | 'count' | 'done';

export interface CoinInfo {
  name: string;
  plural: string;
  value: number;
  /** Real diameter in millimetres, used to draw coins in proportion. */
  mm: number;
}

export interface Player {
  name: string;
  pig: boolean;
  coins: (CoinType | null)[];
  total: number | null;
}

export interface GameState {
  mode: Mode;
  quarters: boolean;
  started: boolean;
  players: Player[];
  turn: number;
  phase: Phase;
  roll: DieValue | null;
  picked: CoinType | null;
  /** The current player's coin is on the board; the turn passes on next. */
  turnDone: boolean;
  /** Wrong coin picks this turn. */
  wrong: number;
  /** Hint level for the current step. */
  hint: number;
  /** Index of the player who is counting. */
  countP: number;
  /** Indexes (into the sorted coin list) the counter has tapped, in tap order. */
  tally: number[];
  /** Digits typed on the answer keypad. */
  entry: string;
  /** Wrong answers while counting. */
  countWrong: number;
  /** Full die spins so far, so each roll animates forward. */
  spins: number;
  msg: string;
}

export const BOARD_SIZE = 12;
export const MAX_ENTRY_DIGITS = 3;

export const COINS: Readonly<Record<CoinType, CoinInfo>> = {
  p: { name: 'Penny', plural: 'Pennies', value: 1, mm: 19.05 },
  n: { name: 'Nickel', plural: 'Nickels', value: 5, mm: 21.21 },
  d: { name: 'Dime', plural: 'Dimes', value: 10, mm: 17.91 },
  q: { name: 'Quarter', plural: 'Quarters', value: 25, mm: 24.26 },
};

/** The largest coin, used as the 100% reference size when drawing. */
export const MAX_MM = COINS.q.mm;

/** Classic worksheet chart: three coins, each on two faces. */
export const CLASSIC_MAP: Readonly<Record<DieValue, CoinType>> = { 1: 'p', 2: 'n', 3: 'd', 4: 'p', 5: 'n', 6: 'd' };
/** With quarters: the quarter is the rare, valuable face. */
export const QUARTER_MAP: Readonly<Record<DieValue, CoinType>> = { 1: 'p', 2: 'n', 3: 'd', 4: 'q', 5: 'p', 6: 'n' };

export const DIE_VALUES: readonly DieValue[] = [1, 2, 3, 4, 5, 6];

export const dieMap = (quarters: boolean) => (quarters ? QUARTER_MAP : CLASSIC_MAP);
export const coinFor = (roll: DieValue, quarters: boolean): CoinType => dieMap(quarters)[roll];

/** Coin types in play, smallest value first. */
export const coinTypes = (quarters: boolean): CoinType[] => (quarters ? ['p', 'n', 'd', 'q'] : ['p', 'n', 'd']);
/** Coin types in play, biggest value first (the counting order). */
export const countOrder = (quarters: boolean): CoinType[] => coinTypes(quarters).reverse();

export const isDieValue = (n: unknown): n is DieValue =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 6;
export const isCoinType = (t: unknown): t is CoinType => t === 'p' || t === 'n' || t === 'd' || t === 'q';

export function rollDie(rng: () => number = Math.random): DieValue {
  const n = 1 + Math.floor(rng() * 6);
  return (n > 6 ? 6 : n) as DieValue;
}

export function newPlayer(name: string, pig = false): Player {
  return { name, pig, coins: Array<CoinType | null>(BOARD_SIZE).fill(null), total: null };
}

export function playersFor(mode: Mode): Player[] {
  if (mode === 'solo') return [newPlayer('You')];
  if (mode === 'two') return [newPlayer('Player 1'), newPlayer('Player 2')];
  return [newPlayer('You'), newPlayer('Piggy', true)];
}

export function newGame(mode: Mode, quarters: boolean): GameState {
  return {
    mode,
    quarters,
    started: true,
    players: playersFor(mode),
    turn: 0,
    phase: 'roll',
    roll: null,
    picked: null,
    turnDone: false,
    wrong: 0,
    hint: 0,
    countP: 0,
    tally: [],
    entry: '',
    countWrong: 0,
    spins: 0,
    msg: '',
  };
}

export const filled = (p: Player) => p.coins.filter(Boolean).length;
export const isFull = (p: Player) => filled(p) === BOARD_SIZE;
export const allFull = (players: Player[]) => players.every(isFull);
export const emptySpots = (p: Player) => p.coins.flatMap((c, i) => (c ? [] : [i]));
export const total = (p: Player) => p.coins.reduce((s, c) => s + (c ? COINS[c].value : 0), 0);
export const valueOf = (coins: readonly CoinType[]) => coins.reduce((s, c) => s + COINS[c].value, 0);

/** A player's coins sorted biggest value first: the order they are counted in. */
export const sortedCoins = (p: Player): CoinType[] =>
  p.coins.filter((c): c is CoinType => c !== null).sort((a, b) => COINS[b].value - COINS[a].value);

/** The player whose board or count is on screen. */
export const activePlayer = (s: GameState): Player =>
  s.players[s.phase === 'count' || s.phase === 'done' ? s.countP : s.turn]!;

export const nextTurn = (s: GameState) => (s.turn + 1) % s.players.length;

/** Next player (after `after`) who still has to count, or -1. */
export const nextCounter = (players: Player[], after: number) =>
  players.findIndex((p, k) => k > after && p.total === null);

/** Running totals for each tap, in tap order. */
export function runningTotals(sorted: readonly CoinType[], tally: readonly number[]): number[] {
  let acc = 0;
  return tally.map((k) => (acc += COINS[sorted[k]!].value));
}

export const tallySum = (sorted: readonly CoinType[], tally: readonly number[]) =>
  tally.reduce((s, k) => s + COINS[sorted[k]!].value, 0);

export interface CoinGroup {
  type: CoinType;
  indexes: number[];
  subtotal: number;
}

/** Rows for the counting screen, biggest coin first, empty groups left out. */
export function countGroups(sorted: readonly CoinType[]): CoinGroup[] {
  const order: CoinType[] = ['q', 'd', 'n', 'p'];
  return order
    .map((type) => {
      const indexes = sorted.flatMap((c, k) => (c === type ? [k] : []));
      return { type, indexes, subtotal: indexes.length * COINS[type].value };
    })
    .filter((g) => g.indexes.length > 0);
}

/** Coaching line for counting, naming only the coins that are on the board. */
export function countTip(sorted: readonly CoinType[]): string {
  const groups = countGroups(sorted);
  if (!groups.length) return 'Tap each coin to count.';
  const [first, ...rest] = groups;
  const v = COINS[first!.type].value;
  const seq = Array.from({ length: Math.max(2, Math.min(3, first!.indexes.length)) }, (_, i) => v * (i + 1)).join(', ');
  const start = `Start with the ${COINS[first!.type].plural.toLowerCase()}: ${seq}.`;
  if (!rest.length) return start;
  const parts = rest.map((g) => `${COINS[g.type].plural.toLowerCase()} by ${skipCountLabel(g.type)}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  return `${start} Then count on: ${list}.`;
}

/** Where the count reaches at the end of each row ("count on" helper numbers). */
export function rowEndTotals(sorted: readonly CoinType[]): number[] {
  let acc = 0;
  return countGroups(sorted).map((g) => (acc += g.subtotal));
}

export const cents = (n: number) => `${n} ${n === 1 ? 'cent' : 'cents'}`;

export const skipCountLabel = (t: CoinType) => ({ p: 'ones', n: 'fives', d: 'tens', q: '25s' })[t];

/** Applies one keypad press to the typed answer. */
export function typeKey(entry: string, key: string): string {
  if (key === 'del') return entry.slice(0, -1);
  if (!/^\d$/.test(key) || entry.length >= MAX_ENTRY_DIGITS) return entry;
  return (entry + key).replace(/^0+(?=\d)/, '');
}

export type Verdict = 'empty' | 'correct' | 'partial' | 'tip' | 'subtotals' | 'together';

/**
 * Decides what feedback a typed total gets.
 * `wrongBefore` is how many wrong answers were given before this one.
 */
export function judgeAnswer(a: {
  entry: string;
  total: number;
  tallied: number;
  tallyCount: number;
  coinCount: number;
  wrongBefore: number;
}): Verdict {
  if (!a.entry) return 'empty';
  const v = Number(a.entry);
  if (v === a.total) return 'correct';
  if (a.tallyCount > 0 && a.tallyCount < a.coinCount && v === a.tallied) return 'partial';
  const n = a.wrongBefore + 1;
  return n === 1 ? 'tip' : n === 2 ? 'subtotals' : 'together';
}

export interface Outcome {
  max: number;
  winners: Player[];
  tie: boolean;
}
export function outcome(players: Player[]): Outcome {
  const totals = players.map((p) => p.total ?? total(p));
  const max = Math.max(...totals);
  const winners = players.filter((_, i) => totals[i] === max);
  return { max, winners, tie: winners.length > 1 };
}

export const article = (t: CoinType) => ({ p: 'a penny', n: 'a nickel', d: 'a dime', q: 'a quarter' })[t];
export const possessive = (name: string) => (name === 'You' ? 'Your' : `${name}'s`);

/** "2 quarters, 1 dime, 3 pennies" */
export function describeCoins(p: Player): string {
  const order: CoinType[] = ['q', 'd', 'n', 'p'];
  return order
    .map((t) => {
      const k = p.coins.filter((c) => c === t).length;
      return k ? `${k} ${(k === 1 ? COINS[t].name : COINS[t].plural).toLowerCase()}` : '';
    })
    .filter(Boolean)
    .join(', ');
}

/** Coins used in the tutorial's counting practice. */
export const tutorialCoins = (quarters: boolean): CoinType[] =>
  quarters ? ['q', 'd', 'n', 'p', 'p'] : ['d', 'd', 'n', 'p', 'p'];

/**
 * Checks a saved snapshot before it is trusted. Returns a usable state or null.
 * Older saves (before quarters) used `q` and `cw`; those are converted.
 */
export function restoreState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.started !== true || !Array.isArray(r.players) || r.players.length < 1 || r.players.length > 2) return null;
  const players: Player[] = [];
  for (const p of r.players as unknown[]) {
    if (!p || typeof p !== 'object') return null;
    const q = p as Record<string, unknown>;
    if (typeof q.name !== 'string' || !Array.isArray(q.coins) || q.coins.length !== BOARD_SIZE) return null;
    if (!q.coins.every((c) => c === null || isCoinType(c))) return null;
    players.push({
      name: q.name,
      pig: q.pig === true,
      coins: q.coins as (CoinType | null)[],
      total: typeof q.total === 'number' && Number.isInteger(q.total) && q.total >= 0 ? q.total : null,
    });
  }
  const phases: Phase[] = ['roll', 'rolling', 'pick', 'place', 'pig', 'count', 'done'];
  const mode = r.mode === 'solo' || r.mode === 'two' || r.mode === 'pig' ? r.mode : 'solo';
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  /** A whole number within [min, max]; anything else becomes `d`. */
  const int = (v: unknown, min: number, max: number, d = min) => {
    const n = Math.trunc(num(v, d));
    return n < min ? min : n > max ? max : n;
  };
  const counter = (v: unknown, d = 0) => int(v, 0, 1000, d);
  const s: GameState = {
    mode,
    quarters: r.quarters === true || r.q === true,
    started: true,
    players,
    turn: int(r.turn, 0, players.length - 1),
    phase: phases.includes(r.phase as Phase) ? (r.phase as Phase) : 'roll',
    roll: isDieValue(r.roll) ? r.roll : null,
    picked: isCoinType(r.picked) ? r.picked : null,
    turnDone: r.turnDone === true,
    wrong: counter(r.wrong),
    hint: counter(r.hint),
    countP: int(r.countP, 0, players.length - 1),
    tally: Array.isArray(r.tally) ? (r.tally as unknown[]).filter((k): k is number => Number.isInteger(k)) : [],
    entry: typeof r.entry === 'string' ? (r.entry.match(/\d/g) ?? []).reduce(typeKey, '') : '',
    countWrong: counter(r.countWrong, counter(r.cw)),
    spins: counter(r.spins),
    msg: typeof r.msg === 'string' ? r.msg : '',
  };
  // A phase that needs a roll but has none falls back to rolling.
  if ((s.phase === 'pick' || s.phase === 'place' || s.phase === 'pig') && !s.roll) s.phase = 'roll';
  // Older saves have no turnDone: "place" with no coin in hand means the coin was already placed.
  if (s.phase === 'place' && !s.picked && r.turnDone === undefined) s.turnDone = true;
  if (s.phase === 'place' && !s.picked && !s.turnDone) s.phase = 'pick';
  // Coins tapped must exist on the counting board.
  const count = sortedCoins(players[s.countP]!).length;
  s.tally = [...new Set(s.tally)].filter((k) => k >= 0 && k < count);
  return s;
}
