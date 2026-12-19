/**
 * Markup for the main game: each function turns game state into an HTML string and changes nothing.
 * Player names can come from a restored snapshot, so they are always escaped.
 */
import { CROWN, PIG, coinSvg } from './art.js';
import { escapeHtml } from './dom.js';
import {
  BOARD_SIZE,
  COINS,
  activePlayer,
  coinFor,
  coinTypes,
  countGroups,
  describeCoins,
  filled,
  outcome,
  possessive,
  rowEndTotals,
  runningTotals,
  skipCountLabel,
  sortedCoins,
  tallySum,
  type CoinGroup,
  type CoinType,
  type GameState,
  type Player,
} from './rules.js';

/** Keypad buttons in reading order. */
const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'] as const;

/** Joins the class names that apply, skipping the ones that don't. */
const classes = (...names: (string | false)[]) => names.filter(Boolean).join(' ');

const disabledIf = (condition: boolean) => (condition ? 'disabled' : '');

/* ---------------- board ---------------- */

/** One chip per player with their progress. Empty for a solo game. */
function playersHTML(game: GameState): string {
  if (game.players.length < 2) return '';
  const current = activePlayer(game);
  const chips = game.players.map((player, i) => {
    const isCurrent = player === current;
    const progress = player.total !== null ? `${player.total}¢` : `${filled(player)}/${BOARD_SIZE} coins`;
    return `
      <div class="${classes('chip', `chip--p${i}`, isCurrent && 'is-on')}" ${isCurrent ? 'aria-current="true"' : ''}>
        <b>${escapeHtml(player.name)}</b><span>${progress}</span>
      </div>`;
  });
  return `<div class="players">${chips.join('')}</div>`;
}

const stageHeadHTML = (title: string, status: string) =>
  `<div class="stage__head"><h2>${title}</h2><span class="stage__left">${status}</span></div>`;

/** A player's 12 circles. `placing` makes the empty ones tappable. */
export function boardHTML(game: GameState, placing: boolean): string {
  const player = activePlayer(game);
  const left = BOARD_SIZE - filled(player);
  const spots = player.coins.map(
    (coin, i) => `
      <button class="${classes('spot', coin !== null && 'is-full')}" id="sp${i}" data-act="place" data-i="${i}"
        aria-label="${coin ? COINS[coin].name : 'Empty circle'}" ${disabledIf(!placing || coin !== null)}>
        ${coin ? coinSvg(coin, 92, '%') : ''}
      </button>`,
  );
  return `
    ${playersHTML(game)}
    ${stageHeadHTML(`${escapeHtml(possessive(player.name))} board`, `<b>${left}</b> ${left === 1 ? 'roll' : 'rolls'} left`)}
    <div class="${classes('board', placing && 'is-placing')}">${spots.join('')}</div>`;
}

/** The coin bank. The right coin glows once the player has needed enough help. */
export function trayHTML(game: GameState): string {
  const wanted = game.roll ? coinFor(game.roll, game.quarters) : null;
  const showAnswer = game.phase === 'pick' && (game.wrong >= 2 || game.hint >= 2);
  const canPick = game.phase === 'pick' && !activePlayer(game).pig;
  return coinTypes(game.quarters)
    .map((type) => {
      const className = classes(
        'tray__coin',
        game.phase === 'place' && game.picked === type && 'is-picked',
        showAnswer && wanted === type && 'is-glowing',
      );
      return `
        <button class="${className}" id="tc-${type}" data-act="pick" data-t="${type}" ${disabledIf(!canPick)}>
          <span class="tray__img">${coinSvg(type, 100, '%')}</span>
          <span>${COINS[type].name}</span>
          <small>${COINS[type].value}¢</small>
        </button>`;
    })
    .join('');
}

/** "You rolled 4", shown under the die once it has landed. */
export function rolledHTML(game: GameState): string {
  if (!game.roll || game.phase === 'rolling' || game.phase === 'roll') return '';
  return `${activePlayer(game).pig ? 'Piggy' : 'You'} rolled <b>${game.roll}</b>`;
}

/* ---------------- counting ---------------- */

/** One row of matching coins on the counting screen. `countTo` is the running total at the row's end. */
function countRowHTML(
  group: CoinGroup,
  isFirst: boolean,
  countTo: number,
  game: GameState,
  running: readonly number[],
  locked: boolean,
): string {
  const { name, plural } = COINS[group.type];
  const amount = group.indexes.length;
  const label = `${amount} ${amount === 1 ? name : plural} · count by ${skipCountLabel(group.type)}`;
  const helper =
    game.hint >= 2 ? `<span class="count__sub">${isFirst ? 'Count to' : 'Count on to'} ${countTo}¢</span>` : '';
  const coins = group.indexes.map((k) => {
    const tappedAt = game.tally.indexOf(k);
    const counted = tappedAt >= 0;
    const badge = counted ? `<span class="badge">${running[tappedAt]}</span>` : '';
    return `
      <button class="${classes('count__coin', counted && 'is-done')}" id="cc${k}" data-act="tally" data-k="${k}" ${disabledIf(locked)}>
        ${coinSvg(group.type, 100, '%')}<span class="sr-only">${name}${counted ? ', counted:' : ''}</span>${badge}
      </button>`;
  });
  return `
    <div class="count__row">
      <div class="count__label"><span>${label}</span>${helper}</div>
      <div class="count__coins">${coins.join('')}</div>
    </div>`;
}

function keypadHTML(): string {
  const keys = KEYPAD.map((k) => {
    if (k === 'del') return '<button data-act="key" data-k="del" aria-label="Erase">⌫</button>';
    if (k === 'ok') {
      return '<button class="keypad__ok" data-act="key" data-k="ok" aria-label="Check my answer">✓</button>';
    }
    return `<button data-act="key" data-k="${k}">${k}</button>`;
  });
  return `<div class="keypad">${keys.join('')}</div>`;
}

/** The finished total, or the keypad to type it. Piggy needs no keypad. */
function answerHTML(player: Player, entry: string): string {
  if (player.total !== null) {
    return `
      <div class="answer">
        <p>${escapeHtml(possessive(player.name))} total</p>
        <div class="answer__display">${player.total}¢</div>
      </div>`;
  }
  if (player.pig) return '';
  return `
    <div class="answer">
      <p id="answer-label">How much money in all?</p>
      <div class="answer__display" id="disp" role="group" aria-labelledby="answer-label">${entry || '?'}¢</div>
      ${keypadHTML()}
    </div>`;
}

function countStatus(game: GameState, player: Player): string {
  if (game.phase === 'done') return 'All counted!';
  if (player.total !== null) return 'Counted!';
  return player.pig ? 'Piggy is counting' : 'Tap each coin to count';
}

/** The counting screen: coins grouped by type on one side, the running total and answer on the other. */
export function countHTML(game: GameState): string {
  const player = activePlayer(game);
  const sorted = sortedCoins(player);
  const running = runningTotals(sorted, game.tally);
  const rowEnds = rowEndTotals(sorted);
  const locked = player.pig || player.total !== null || game.phase === 'done';
  const rows = countGroups(sorted).map((group, i) =>
    countRowHTML(group, i === 0, rowEnds[i] ?? 0, game, running, locked),
  );
  const owner = player.name === 'You' ? 'your' : escapeHtml(possessive(player.name));
  return `
    ${playersHTML(game)}
    ${stageHeadHTML(`Count ${owner} money`, countStatus(game, player))}
    <div class="count">
      <div class="count__groups">${rows.join('')}</div>
      <div class="count__side">
        <div class="count__run">Counted so far<b id="run">${tallySum(sorted, game.tally)}¢</b></div>
        ${answerHTML(player, game.entry)}
      </div>
    </div>`;
}

/* ---------------- dialogs ---------------- */

/** Plain-text headline for the end of the game. It is also spoken, so escape it before using it as markup. */
export function resultsHeadline(players: Player[]): string {
  const { max, winners, tie } = outcome(players);
  const winner = winners[0];
  if (players.length === 1 || !winner) return `You collected ${max}¢!`;
  if (tie) return "It's a tie!";
  if (winner.pig) return 'Piggy wins this time!';
  return winner.name === 'You' ? 'You win!' : `${winner.name} wins!`;
}

/** The results dialog. `note` is an optional line about the best score. */
export function resultsHTML(players: Player[], note: string): string {
  const { max } = outcome(players);
  const rows = players.map((player) => {
    const won = players.length > 1 && player.total === max;
    return `
      <div class="${classes('results__row', won && 'is-winner')}">
        ${won ? CROWN : ''}
        <div><span class="results__name">${escapeHtml(player.name)}</span><small>${describeCoins(player)}</small></div>
        <span class="results__total">${player.total}¢</span>
      </div>`;
  });
  return `
    <h2>${escapeHtml(resultsHeadline(players))}</h2>
    ${note ? `<p class="tut__big">${note}</p>` : ''}
    <div class="results">${rows.join('')}</div>
    <div class="results__buttons">
      <button class="btn btn--go" data-act="replay">Play again</button>
      <button class="btn" data-act="setup">Change players</button>
    </div>`;
}

const coinSetHTML = (value: '0' | '1', isOn: boolean, types: CoinType[], label: string) => `
  <button class="${classes('coinset', isOn && 'is-on')}" data-act="coinset" data-v="${value}" aria-pressed="${isOn}">
    ${types.map((type) => coinSvg(type, 34)).join('')}
    <span>${label}</span>
  </button>`;

const modeHTML = (mode: GameState['mode'], icon: string, title: string, description: string) => `
  <button class="mode" data-act="mode" data-m="${mode}">
    <span class="mode__icon">${icon}</span>
    <span><b>${title}</b><span>${description}</span></span>
  </button>`;

/** The "Who's playing?" dialog. `gameInProgress` adds a warning that the current game will end. */
export function setupHTML(quarters: boolean, gameInProgress: boolean): string {
  return `
    <h2>Who's playing?</h2>
    <div class="coinsets" role="group" aria-label="Coins to play with">
      ${coinSetHTML('0', !quarters, coinTypes(false), '3 coins')}
      ${coinSetHTML('1', quarters, coinTypes(true), 'With quarters')}
    </div>
    <div class="modes">
      ${modeHTML('solo', coinSvg('n', 64), 'Just me', 'Collect as much money as you can in 12 rolls')}
      ${modeHTML('pig', PIG, 'Me vs Piggy', 'Take turns with Piggy. Most money wins!')}
      ${modeHTML('two', coinSvg('d', 64), 'Two players', 'Share one screen and take turns')}
    </div>
    <button class="btn btn--go btn--wide" data-act="how">New here? Learn how to play</button>
    ${gameInProgress ? '<p class="note">Picking a new game ends the one you are playing.</p>' : ''}`;
}
