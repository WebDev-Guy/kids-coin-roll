/** Game flow and rendering for the main board. */
import { SPEAKER_OFF, SPEAKER_ON, chartHTML } from './art.js';
import { setSound, sfx, soundOn, speak } from './audio.js';
import { buttonById, byId, maybeId } from './dom.js';
import { confetti, fly, pop, reducedMotion, replay, shake } from './fx.js';
import { closeModal, modalOpen, openModal } from './modal.js';
import {
  BOARD_SIZE,
  COINS,
  activePlayer,
  allFull,
  article,
  cents,
  coinFor,
  coinTypes,
  countTip,
  dieMap,
  emptySpots,
  filled,
  judgeAnswer,
  newGame,
  nextCounter,
  nextTurn,
  outcome,
  rollDie,
  sortedCoins,
  tallySum,
  total,
  typeKey,
  type CoinType,
  type DieValue,
  type GameState,
  type Mode,
  type Player,
} from './rules.js';
import { getPref, setPref } from './store.js';
import { closeTutorial, openTutorial, tutorialOpen } from './tutorial.js';
import {
  boardHTML,
  countHTML,
  playersHTML,
  resultsHTML,
  resultsHeadline,
  rolledHTML,
  setupHTML,
  stepsHTML,
  stripHTML,
  trayHTML,
  turnStep,
} from './view.js';

/** Accessible name of the setup dialog; also how `dismissModal` recognises it. */
const SETUP_LABEL = "Who's playing?";
const ROW_TOTALS_HINT = 'Look at the red numbers. Each row shows how far you have counted. The last one is your total!';
/** A second tap on the check button within this time (ms) keeps the last wrong answer's help on screen. */
const DOUBLE_TAP_MS = 2000;
/** How long the landed die stays up (ms) before the next screen, so the child sees what they rolled. */
const LANDED_MS = 1000;
const PRAISE = ['Nice!', 'Great job!', 'Super!', 'Way to go!', 'Awesome!', 'You got it!'];
const GREETINGS: Record<Mode, string> = {
  solo: "Let's collect coins! Tap the red Roll button.",
  pig: 'You go first! Tap the red Roll button.',
  two: 'Player 1 goes first! Tap the red Roll button.',
};
/** Cube rotation [x, y] in degrees that shows each face to the front. */
const ORIENT: Record<DieValue, [number, number]> = {
  1: [0, 0],
  6: [0, 180],
  2: [0, -90],
  5: [0, 90],
  3: [-90, 0],
  4: [90, 0],
};

/** The game being played. Set by `boot` before anything else runs. */
let game: GameState;
/** Quarters setting for the next game. */
let useQuarters = getPref('quarters');
/** True while an animation is running that input must not interrupt. */
let busy = false;
/**
 * Bumped on every new game and every new counting turn. A timer or animation
 * callback from an older value does nothing, so leftovers never leak forward.
 */
let generation = 0;
/** When the last wrong answer was given; a quick second ✓ shouldn't erase its help. */
let lastWrongAt = 0;
/** Extra line on the results dialog (best score), kept so the dialog can be reopened. */
let resultNote = '';
/** Where closing the lesson goes back to. */
let tutorialReturn: 'game' | 'setup' | 'results' = 'game';

export const state = () => game;

/**
 * Runs `fn` after `ms`, unless a newer game or counting turn started meanwhile.
 * While a dialog is open the game is paused: the call waits until it closes.
 */
function later(fn: () => void, ms: number) {
  const g = generation;
  const run = () => {
    if (g !== generation) return;
    if (modalOpen()) {
      window.setTimeout(run, 200);
      return;
    }
    fn();
  };
  window.setTimeout(run, ms);
}
/** Shorter waits when motion is reduced. */
const wait = (ms: number) => (reducedMotion() ? Math.min(ms, 300) : ms);

const human = () => !activePlayer(game).pig;
const typesInPlay = () => coinTypes(game.quarters);

/* ---------------- talking, focus, scrolling ---------------- */
/** Shows a line in Piggy's speech bubble and reads it aloud unless `quiet`. */
function say(m: string, quiet = false) {
  game.msg = m;
  byId('msg').textContent = m;
  replay(byId('talk'), 'is-talking');
  if (!quiet) speak(m);
}

/** Screen-reader-only announcement for things that are also spoken or shown elsewhere. */
function announce(m: string) {
  const a = byId('announce');
  a.textContent = '';
  window.setTimeout(() => {
    a.textContent = m;
  }, 30);
}

/** Scrolls an element into view if it isn't fully visible (phones stack everything in one long column). */
function bringIntoView(el: Element | null, block: ScrollLogicalPosition = 'center') {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const talk = byId('talk');
  const top = getComputedStyle(talk).position === 'sticky' ? talk.getBoundingClientRect().bottom : 0;
  if (r.top >= top && r.bottom <= window.innerHeight) return;
  el.scrollIntoView({ block, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/**
 * Phones: each step starts from the same scroll position, with Piggy at the top and the step right below.
 * Larger screens never scroll, so there this does nothing.
 */
function alignStep() {
  const talk = byId('talk');
  if (getComputedStyle(talk).position !== 'sticky') return;
  const top = byId('game').getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' });
}

/** Moves keyboard focus (never behind an open dialog) and brings the target on screen. */
function focusOn(el: HTMLElement | null | undefined, scroll = true) {
  if (!el) return;
  if (scroll) bringIntoView(el);
  if (!modalOpen()) el.focus({ preventScroll: true });
}

/** A selector that finds the same control again after a re-render. */
function focusKey(): string | null {
  const a = document.activeElement;
  if (!(a instanceof HTMLElement) || !a.dataset.act || a.closest('#dialog')) return null;
  return ['act', 'k', 't', 'i']
    .filter((n) => a.dataset[n] !== undefined)
    .map((n) => `[data-${n}="${CSS.escape(a.dataset[n]!)}"]`)
    .join('');
}

/* ---------------- render ---------------- */
/** Turns the 3D die to show `n` (1 before the first roll). */
function setCube(n: DieValue | null, animate: boolean) {
  const c = byId('cube');
  c.style.transition = animate && !reducedMotion() ? '' : 'none';
  const [x, y] = ORIENT[n ?? 1];
  c.style.transform = `rotateX(${x + 360 * game.spins}deg) rotateY(${y + 360 * game.spins}deg)`;
}

function renderBoard() {
  const types = typesInPlay();
  const placing = game.phase === 'place' && human() && !game.turnDone;
  const step = turnStep(game);
  document.body.dataset.step = step;
  byId('steps').innerHTML = stepsHTML(step);
  byId('players').innerHTML = playersHTML(game);
  byId('strip').innerHTML = stripHTML(game);
  byId('stage').innerHTML = boardHTML(game, placing);

  const tray = byId('tray');
  tray.style.setProperty('--n', String(types.length));
  tray.classList.toggle('tray--four', types.length === 4);
  tray.innerHTML = trayHTML(game);

  // The rolled row lights up once the player has needed help, or has already found the coin.
  const neededHelp = game.wrong > 0 || game.hint > 0;
  const showRow = (game.phase === 'pick' && neededHelp) || game.phase === 'place' || game.phase === 'pig';
  byId('chart').innerHTML = chartHTML(dieMap(game.quarters), showRow ? game.roll : null);
  byId('rolled').innerHTML = rolledHTML(game);

  const canRoll = game.phase === 'roll' && human() && !busy;
  const rollButton = buttonById('roll');
  rollButton.disabled = !canRoll;
  rollButton.classList.toggle('is-ready', canRoll);
  buttonById('scene').disabled = !canRoll;
}

/** Redraws everything that depends on the game state. */
export function render() {
  const keep = focusKey();
  const counting = game.phase === 'count' || game.phase === 'done';
  document.body.dataset.phase = counting ? 'count' : 'play';
  byId('sound').innerHTML = `${soundOn() ? SPEAKER_ON : SPEAKER_OFF}Sound ${soundOn() ? 'on' : 'off'}`;
  byId('sound').setAttribute('aria-pressed', String(soundOn()));
  if (counting) {
    byId('players').innerHTML = ''; // the counting screen has its own
    byId('stage').innerHTML = countHTML(game);
  } else renderBoard();
  // Re-rendering replaces buttons; put keyboard focus back on the same control if it still works.
  if (keep && !modalOpen()) {
    const again = document.querySelector<HTMLButtonElement>(keep);
    if (again && !again.disabled) again.focus({ preventScroll: true });
  }
}

/* ---------------- playing ---------------- */
/** Starts a fresh game, abandoning any game in progress. */
export function startGame(mode: Mode, quarters = useQuarters) {
  generation++;
  busy = false;
  closeTutorial();
  game = newGame(mode, quarters);
  closeModal();
  setCube(1, false);
  render();
  say(GREETINGS[mode]);
  focusOn(byId('roll'));
}

/** Rolls and animates the die, then calls `after` with the result once it has landed. */
function doRoll(after: (n: DieValue) => void) {
  busy = true;
  game.phase = 'rolling';
  const n = rollDie();
  game.roll = n;
  game.spins += 2;
  byId('landed').textContent = '';
  render();
  alignStep();
  setCube(n, true);
  sfx.rattle();
  replay(byId('scene'), 'is-hopping');
  later(
    () => {
      byId('landed').textContent = `${n}!`;
      pop(byId('landed'));
      later(() => {
        busy = false;
        byId('landed').textContent = '';
        after(n);
      }, wait(LANDED_MS));
    },
    reducedMotion() ? 150 : 1250,
  );
}

/** The human player rolls the die. */
export function roll() {
  if (game.phase !== 'roll' || busy || !human() || modalOpen()) return;
  doRoll((n) => {
    game.phase = 'pick';
    game.wrong = 0;
    game.hint = 0;
    render();
    say(`You rolled a ${n}! Find ${n} on the coin chart, then tap that coin in the coin bank.`);
    alignStep();
    focusOn(maybeId(`tc-${typesInPlay()[0]}`), false);
  });
}

/** The human player picks a coin from the coin bank. */
export function pick(t: CoinType) {
  if (game.phase !== 'pick' || busy || !human() || !game.roll || modalOpen()) return;
  const want = coinFor(game.roll, game.quarters);
  if (t === want) {
    game.phase = 'place';
    game.picked = t;
    sfx.good();
    render();
    pop(maybeId('held'));
    alignStep();
    say(`Yes! ${game.roll} means ${article(t)}. Now tap an empty circle to put it in.`);
    focusOn(byId('stage').querySelector<HTMLElement>('.spot:not(:disabled)'), false);
    return;
  }
  game.wrong++;
  sfx.bad();
  render();
  shake(maybeId(`tc-${t}`));
  focusOn(maybeId(`tc-${t}`), false);
  say(
    game.wrong >= 2
      ? `That's ${article(t)}. Look, the glowing coin is the ${COINS[want].name.toLowerCase()}! Tap it.`
      : `Oops! That's ${article(t)}. You rolled ${game.roll}. The chart shows which coin goes with ${game.roll}.`,
  );
}

/** Puts a coin on the current player's board; the turn passes once it lands. */
function landCoin(i: number, t: CoinType, pause: number) {
  const player = activePlayer(game);
  const g = generation;
  busy = true;
  const held = maybeId('held');
  fly(held?.querySelector('.coin') ?? null, maybeId(`sp${i}`), t, () => {
    if (g !== generation) return; // a new game started while the coin was in the air
    player.coins[i] = t;
    game.picked = null;
    game.turnDone = true;
    sfx.clink();
    render();
    pop(maybeId(`sp${i}`));
    later(nextPlayer, wait(pause));
  });
  held?.classList.add('is-empty'); // the coin has left the hand
}

/** The human player puts the picked coin in circle `i`. */
export function place(i: number) {
  const player = activePlayer(game);
  if (game.phase !== 'place' || !human() || busy || game.turnDone || player.coins[i] || !game.picked || modalOpen())
    return;
  landCoin(i, game.picked, 800);
}

/** What Piggy says when a human's turn to roll comes round. */
function turnMessage(player: Player): string {
  const left = BOARD_SIZE - filled(player);
  if (game.players.length > 1) {
    const whose = player.name === 'You' ? 'Your' : `${player.name}, your`;
    return `${whose} turn! Tap Roll. ${left === 1 ? 'Last roll!' : `${left} rolls left.`}`;
  }
  const praise = PRAISE[Math.floor(Math.random() * PRAISE.length)] ?? 'Nice!';
  return left === 1 ? `${praise} Last roll! Tap Roll.` : `${praise} Tap Roll again. ${left} rolls left.`;
}

/** Passes the turn on, or starts the counting once every board is full. */
function nextPlayer() {
  busy = false;
  game.picked = null;
  game.turnDone = false;
  game.wrong = 0;
  game.hint = 0;
  if (allFull(game.players)) {
    startCount();
    return;
  }
  game.turn = nextTurn(game);
  game.phase = 'roll';
  game.roll = null;
  render();
  const player = activePlayer(game);
  if (player.pig) {
    pigTurn();
    return;
  }
  say(turnMessage(player));
  focusOn(byId('roll'));
}

/** Piggy's whole turn: roll, announce the coin, then drop it in a random empty circle. */
function pigTurn() {
  game.phase = 'roll';
  render();
  say("Piggy's turn! Watch me roll.");
  later(
    () =>
      doRoll((n) => {
        const t = coinFor(n, game.quarters);
        game.phase = 'pig';
        render();
        say(`I rolled a ${n}. ${n} means ${article(t)}!`);
        later(() => {
          // Piggy's coin moves to the board screen first, and from there into a circle.
          game.picked = t;
          render();
          pop(maybeId('held'));
          later(() => {
            const empty = emptySpots(activePlayer(game));
            landCoin(empty[Math.floor(Math.random() * empty.length)]!, t, 900);
          }, wait(800));
        }, wait(1900));
      }),
    wait(1300),
  );
}

/* ---------------- counting ---------------- */
function startCount() {
  game.phase = 'count';
  game.countP = -1;
  nextCount();
}

/** Moves on to the next player who still has to count, or ends the game. */
function nextCount() {
  generation++; // drop anything still scheduled for the previous counter
  busy = false;
  const i = nextCounter(game.players, game.countP);
  if (i < 0) {
    finishGame();
    return;
  }
  game.countP = i;
  game.tally = [];
  game.entry = '';
  game.hint = 0;
  game.countWrong = 0;
  render();
  window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  const player = activePlayer(game);
  if (player.pig) {
    say('My turn to count! Watch me.');
    later(
      () =>
        autoCount(() => {
          player.total = total(player);
          sfx.good();
          render();
          say(`I have ${player.total}¢!`);
          later(nextCount, wait(2000));
        }),
      wait(1300),
    );
    return;
  }
  const opening = player.name === 'You' ? 'All' : `${player.name}, all`;
  say(`${opening} ${BOARD_SIZE} circles are full! Tap each coin to count. Start with the biggest coins.`);
  focusOn(maybeId('cc0'), false);
}

/** Counts coin `k` (an index into the sorted coins). `auto` is true when the game taps for the player. */
export function tally(k: number, auto = false) {
  const player = activePlayer(game);
  if (
    game.phase !== 'count' ||
    (busy && !auto) ||
    game.tally.includes(k) ||
    player.total !== null ||
    (player.pig && !auto)
  )
    return;
  const sorted = sortedCoins(player);
  if (!Number.isInteger(k) || k < 0 || k >= sorted.length) return;
  game.tally.push(k);
  sfx.tap(game.tally.length);
  render();
  pop(maybeId(`cc${k}`));
  const sum = tallySum(sorted, game.tally);
  speak(String(sum));
  announce(cents(sum));
  if (auto) return;
  const nextCoin = byId('stage').querySelector<HTMLElement>('.count__coin:not(.is-done):not(:disabled)');
  focusOn(nextCoin ?? byId('stage').querySelector<HTMLElement>('.keypad button'), false);
  if (game.tally.length === sorted.length) {
    const who = player;
    later(() => {
      // Only if they still have to type the answer.
      if (
        game.phase === 'count' &&
        activePlayer(game) === who &&
        who.total === null &&
        !busy &&
        game.tally.length === sorted.length
      ) {
        say('You counted all your coins! Type the total and tap the check.');
      }
    }, 900);
  }
}

/** Counts every coin out loud, one at a time, then calls `done`. */
function autoCount(done: () => void) {
  busy = true;
  game.tally = [];
  render();
  const count = sortedCoins(activePlayer(game)).length;
  let k = 0;
  const step = () => {
    if (k >= count) {
      busy = false;
      done();
      return;
    }
    tally(k++, true);
    later(step, wait(700));
  };
  later(step, wait(500));
}

/** Handles one keypad press: a digit, 'del' or 'ok'. */
export function key(k: string) {
  const player = activePlayer(game);
  if (game.phase !== 'count' || player.pig || player.total !== null || busy || modalOpen()) return;
  if (k === 'ok') {
    check();
    return;
  }
  game.entry = typeKey(game.entry, k);
  sfx.tap(3);
  const d = maybeId('disp');
  if (d) d.textContent = `${game.entry || '?'}¢`;
  announce(game.entry ? cents(Number(game.entry)) : 'Empty');
}

/** Counts along with the child; input waits until it's done. */
function countTogether() {
  busy = true;
  game.entry = '';
  later(
    () =>
      autoCount(() => {
        say('The last number is your total. Type it in!');
        focusOn(byId('stage').querySelector<HTMLElement>('.keypad button'), false);
      }),
    wait(1300),
  );
}

/** Checks the typed total and gives more help after each wrong answer. */
function check() {
  const player = activePlayer(game);
  const sorted = sortedCoins(player);
  const answer = total(player);
  const verdict = judgeAnswer({
    entry: game.entry,
    total: answer,
    tallied: tallySum(sorted, game.tally),
    tallyCount: game.tally.length,
    coinCount: sorted.length,
    wrongBefore: game.countWrong,
  });
  if (verdict === 'empty') {
    // A quick second tap on ✓ right after a wrong answer keeps that answer's help on screen.
    if (Date.now() - lastWrongAt < DOUBLE_TAP_MS) {
      shake(maybeId('disp'));
      return;
    }
    say('Use the number buttons to type how much money you have.');
    return;
  }
  if (verdict === 'correct') {
    player.total = answer;
    busy = true;
    sfx.good();
    confetti(45);
    render();
    say(`Yes! ${answer}¢ is right. Great counting!`);
    later(nextCount, wait(2400));
    return;
  }
  const typed = Number(game.entry);
  lastWrongAt = Date.now();
  sfx.bad();
  let m: string;
  if (verdict === 'partial') {
    m = `You counted ${typed}¢ so far, but some coins aren't counted yet. Tap the coins without a number!`;
  } else {
    game.countWrong++;
    if (verdict === 'tip') {
      game.hint = Math.max(game.hint, 1);
      m = `Hmm, ${typed}¢ isn't quite right. ${countTip(sorted)}`;
    } else if (verdict === 'subtotals') {
      game.hint = Math.max(game.hint, 2);
      m = `So close! ${ROW_TOTALS_HINT}`;
    } else {
      game.hint = 3;
      m = "Let's count together! Watch the coins.";
      countTogether();
    }
  }
  game.entry = '';
  render();
  shake(maybeId('disp'));
  say(m);
}

/* ---------------- results ---------------- */
/** End of the game: celebrate once, save the best score, show the results. */
function finishGame() {
  game.phase = 'done';
  busy = false;
  // Leave the last counter's coins showing as counted behind the dialog.
  game.tally = sortedCoins(activePlayer(game)).map((_, k) => k);
  render();
  sfx.win();
  confetti();
  resultNote = '';
  if (game.players.length === 1) {
    const max = outcome(game.players).max;
    const best = getPref('best');
    if (max > best) setPref('best', max);
    if (best && max > best) resultNote = `New best score! Your old best was ${best}¢.`;
    else if (best) resultNote = `Your best is ${best}¢. Can you beat it?`;
  }
  const head = resultsHeadline(game.players);
  openResults();
  say(
    game.players.length === 1
      ? head
      : `${head} ${game.players.map((player) => `${player.name} ${player.name === 'You' ? 'have' : 'has'} ${player.total}¢`).join('. ')}.`,
  );
}

/** Shows the results dialog (again) without replaying the celebration. */
function openResults() {
  openModal(resultsHTML(game.players, resultNote), { label: 'Results' });
}

/* ---------------- hint ---------------- */
/** The Hint button: help for the current step, a little stronger each time. */
export function hint() {
  if (!game.started) {
    say('First pick who is playing!');
    return;
  }
  const player = activePlayer(game);
  if (player.pig && game.phase !== 'done') {
    say("It's Piggy's turn right now. Watch what Piggy does!");
    return;
  }
  switch (game.phase) {
    case 'roll':
      say('Tap the big red Roll button, or tap the die itself!');
      bringIntoView(byId('roll'));
      shake(byId('roll'));
      return;
    case 'rolling':
      say('The die is rolling. Watch where it lands!');
      return;
    case 'pick': {
      if (!game.roll) return;
      game.hint++;
      render();
      const t = coinFor(game.roll, game.quarters);
      say(
        game.hint === 1
          ? `You rolled ${game.roll}. On the chart, find the die with ${game.roll} dots. It glows now. Which coin goes with it?`
          : `${game.roll} means ${article(t)}. Tap the glowing ${COINS[t].name.toLowerCase()} in the coin bank!`,
      );
      bringIntoView(byId('coin-panel'));
      return;
    }
    case 'place':
      say(game.turnDone ? 'Your coin is in! Wait a moment.' : 'Tap any empty circle on your board. Any one you like!');
      bringIntoView(byId('stage').querySelector('.board'));
      return;
    case 'count':
      if (player.total !== null) {
        say('Great counting! Wait a moment.');
        return;
      }
      if (busy) {
        say("Watch me count with you! Then you'll type the total.");
        return;
      }
      game.hint++;
      render();
      if (game.hint === 1) say(countTip(sortedCoins(player)));
      else if (game.hint === 2) say(ROW_TOTALS_HINT);
      else {
        say("Let's count together! Watch.");
        countTogether();
      }
      return;
    default:
      say('Keep going, you are doing great!');
  }
}

/* ---------------- menus ---------------- */
/** The setup dialog can only be closed when there is a game to go back to. */
const setupClosable = () => game.started && game.phase !== 'done';

/** Opens the "Who's playing?" dialog. `focus` selects the control that gets keyboard focus. */
export function showSetup(focus = '.mode') {
  const closable = setupClosable();
  openModal(setupHTML(useQuarters, closable), { label: SETUP_LABEL, closable, focus });
}

/** Chooses the coins for the next game and remembers the choice. */
export function setCoinSet(quarters: boolean) {
  useQuarters = quarters;
  setPref('quarters', quarters);
  if (!game.started) {
    game.quarters = quarters;
    render();
  }
  showSetup(`[data-act=coinset][data-v="${quarters ? 1 : 0}"]`);
}

/** Opens the lesson. `fromSetup` is true when it was opened from the "Who's playing?" dialog. */
export function showTutorial(fromSetup: boolean) {
  const inGame = game.started && game.phase !== 'done';
  tutorialReturn = fromSetup || !game.started ? 'setup' : game.phase === 'done' ? 'results' : 'game';
  // During a game the lesson matches its coins; otherwise it follows the coin set picked for the next game.
  openTutorial(inGame ? game.quarters : useQuarters, () => {
    setPref('learned', true);
    leaveTutorial();
  });
}

function leaveTutorial() {
  closeTutorial();
  closeModal();
  if (tutorialReturn === 'setup' || !game.started) showSetup();
  else if (tutorialReturn === 'results' && game.phase === 'done') openResults();
}

/** × button or Escape. */
export function dismissModal() {
  if (tutorialOpen()) {
    leaveTutorial();
    return;
  }
  if (!modalOpen() || !setupClosable() || byId('dialog').getAttribute('aria-label') !== SETUP_LABEL) return;
  closeModal();
}

export function toggleSound() {
  setSound(!soundOn());
  setPref('sound', soundOn());
  render();
}

/** Reads Piggy's current line again. */
export function replayMessage() {
  if (!soundOn()) {
    say('Sound is off. Tap the Sound button to hear me talk.', true);
    return;
  }
  speak(game.msg);
}

/** "Play again" keeps the coins of the game just played. */
export const replayGame = () => startGame(game.mode, game.quarters);

/* ---------------- boot ---------------- */
/** Starts the app, from a saved game if there is one. */
export function boot(saved: GameState | null) {
  setSound(getPref('sound'));
  if (saved) {
    game = saved;
    generation++;
    busy = false;
    // Animations in flight when the page reloaded restart from a safe point.
    if (game.phase === 'rolling' || (game.phase === 'pig' && !game.turnDone)) {
      game.phase = 'roll';
      game.picked = null;
    }
    setCube(game.roll, false);
    render();
    say(game.msg, true);
    const player = activePlayer(game);
    if (game.turnDone && (game.phase === 'place' || game.phase === 'pig'))
      nextPlayer(); // the coin had already landed
    else if (game.phase === 'roll' && player.pig) pigTurn();
    else if (game.phase === 'count' && player.total !== null)
      nextCount(); // reloaded during the pause after a right answer
    else if (game.phase === 'count' && (player.pig || game.hint >= 3)) {
      game.countP--;
      nextCount();
    } // restart this count
    else if (game.phase === 'done') {
      const best = getPref('best');
      resultNote = game.players.length === 1 && best ? `Your best is ${best}¢. Can you beat it?` : '';
      openResults();
    }
    return;
  }
  game = newGame('solo', useQuarters);
  game.started = false;
  setCube(1, false);
  render();
  say(
    getPref('learned') ? 'Hi! Pick who is playing to start.' : "Hi! I'm Piggy. New here? Tap Learn how to play!",
    true,
  );
  showSetup();
}
