/** The interactive "How to play" lesson, eight steps led by Piggy. */
import { CROWN, PIG, SAY_AGAIN, chartHTML, coinSvg, dieFace } from './art.js';
import { sfx, speak } from './audio.js';
import { byId, maybeId } from './dom.js';
import { confetti, pop, reducedMotion, shake } from './fx.js';
import { openModal, updateModal } from './modal.js';
import {
  COINS,
  article,
  cents,
  coinFor,
  coinTypes,
  dieMap,
  isCoinType,
  rollDie,
  runningTotals,
  tutorialCoins,
  valueOf,
  type CoinType,
  type DieValue,
} from './rules.js';
import { heldHTML, rolledDieHTML, stepsHTML } from './view.js';

const FACTS: Record<CoinType, string> = {
  p: 'This is a penny. It is brown. A penny is worth 1 cent.',
  n: 'This is a nickel. It is big and silver. A nickel is worth 5 cents.',
  d: 'This is a dime. It is the smallest coin, but it is worth 10 cents. That is more than a penny or a nickel!',
  q: 'This is a quarter. It is the biggest coin, and it is worth the most: 25 cents!',
};

/** Coins in the order the quiz shows them, so the answer isn't first or last. */
const QUIZ_ORDER: readonly CoinType[] = ['n', 'd', 'p', 'q'];
const QUIZ_ANSWER: CoinType = 'd';
/** Circles on the practice board. */
const PRACTICE_SPOTS = 4;
/** Faces the practice die flicks through before it stops. */
const ROLL_FLICKS = 9;

interface TutState {
  step: number;
  quarters: boolean;
  seen: Partial<Record<CoinType, true>>;
  fact: string;
  quiz: CoinType | null;
  roll: DieValue | null;
  rolling: boolean;
  dieAnim: '' | 'is-spinning' | 'is-counting';
  pick: CoinType | null;
  placed: number | null;
  tally: number[];
  /** Feedback that replaces the step's own line until the step changes. */
  msg: string;
}

interface Step {
  /** Piggy's line for this step. */
  say(t: TutState): string;
  /** The step's interactive content. */
  body(t: TutState): string;
  /** True once the child may go on to the next step. */
  ok(t: TutState): boolean;
}

/** The lesson on screen, or null when it is closed. */
let lesson: TutState | null = null;
let rollTimer: number | undefined;
let onFinish: (() => void) | null = null;

export const tutorialOpen = () => lesson !== null;

/** "1, 2, 3" for n = 3. */
const countUpTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1).join(', ');

/** The coin that matches the lesson's roll, or null before the roll. */
const rolledCoin = (t: TutState) => (t.roll ? coinFor(t.roll, t.quarters) : null);

/** Class that marks a tapped answer as right or wrong; nothing for the coins that weren't tapped. */
const answerClass = (tapped: boolean, right: boolean) => (tapped ? (right ? 'is-right' : 'is-wrong') : '');

/* ---------------- step content ---------------- */

function welcomeBody(t: TutState): string {
  const coins = coinTypes(t.quarters).map((type) => coinSvg(type, 64));
  return `
    <div class="tut__hero">${PIG}</div>
    <div class="tut__coins">${coins.join('')}</div>`;
}

function meetCoinsBody(t: TutState): string {
  const coins = coinTypes(t.quarters).map((type) => {
    const { name, value } = COINS[type];
    return `
      <button class="tut__coin ${t.seen[type] ? 'is-right' : ''}" id="tm-${type}" data-act="tut-meet" data-t="${type}"
        aria-label="${name}, ${cents(value)}">
        ${coinSvg(type, 100)}<span>${name}</span><span>${value}¢</span>
      </button>`;
  });
  return `
    <div class="tut__coins">${coins.join('')}</div>
    <p class="tut__fact" aria-live="polite">${t.fact || 'Tap every coin!'}</p>`;
}

function quizBody(t: TutState): string {
  const inPlay = coinTypes(t.quarters);
  const coins = QUIZ_ORDER.filter((type) => inPlay.includes(type)).map(
    (type) => `
      <button class="tut__coin ${answerClass(t.quiz === type, type === QUIZ_ANSWER)}" id="tq-${type}" data-act="tut-quiz"
        data-t="${type}" aria-label="${COINS[type].name}">
        ${coinSvg(type, 100)}<span>${COINS[type].name}</span>
      </button>`,
  );
  return `<div class="tut__coins">${coins.join('')}</div>`;
}

function rollBody(t: TutState): string {
  const result =
    t.roll && !t.rolling ? `You rolled a ${t.roll}! Count the dots: ${countUpTo(t.roll)}.` : 'Tap the die to roll it.';
  return `
    ${stepsHTML('roll')}
    <button class="tut__die ${t.dieAnim}" id="tdie" data-act="tut-roll" aria-label="Roll the die">${dieFace(t.roll ?? 1)}</button>
    <p class="tut__big" aria-live="polite">${result}</p>`;
}

function chartBody(t: TutState): string {
  const coins = coinTypes(t.quarters).map(
    (type) => `
      <button class="tut__coin tut__coin--small ${answerClass(t.pick === type, type === rolledCoin(t))}" id="tp-${type}"
        data-act="tut-pick" data-t="${type}" aria-label="${COINS[type].name}">
        ${coinSvg(type, 60)}<span>${COINS[type].name}</span>
      </button>`,
  );
  return `
    ${stepsHTML('coin')}
    ${t.roll ? `<div class="rolled">${rolledDieHTML('You', t.roll)}</div>` : ''}
    <div class="chart tut__chart" role="list">${chartHTML(dieMap(t.quarters), t.roll)}</div>
    <div class="tut__coins">${coins.join('')}</div>`;
}

function placeBody(t: TutState): string {
  const coin = rolledCoin(t);
  const spots = Array.from({ length: PRACTICE_SPOTS }, (_, i) => {
    const placedCoin = t.placed === i ? coin : null;
    const locked = t.placed !== null && t.placed !== i;
    return `
      <button class="spot ${placedCoin ? 'is-full' : ''}" id="tsp${i}" data-act="tut-place" data-i="${i}"
        aria-label="${placedCoin ? COINS[placedCoin].name : 'Empty circle'}" ${locked ? 'disabled' : ''}>
        ${placedCoin ? coinSvg(placedCoin, 92, '%') : ''}
      </button>`;
  });
  return `
    ${stepsHTML('place')}
    ${t.placed === null ? heldHTML('theld', coin, 'Your') : '<p class="tut__big">Perfect! Every roll gives you one more coin.</p>'}
    <div class="board tut__board ${t.placed === null ? 'is-placing' : ''}">${spots.join('')}</div>`;
}

function countBody(t: TutState): string {
  const practice = tutorialCoins(t.quarters);
  const running = runningTotals(practice, t.tally);
  const coins = practice.map((type, k) => {
    const tappedAt = t.tally.indexOf(k);
    const total = tappedAt >= 0 ? running[tappedAt] : undefined;
    const counted = total !== undefined;
    return `
      <button class="count__coin ${counted ? 'is-done' : ''}" id="tt${k}" data-act="tut-tally" data-k="${k}"
        aria-label="${COINS[type].name}${counted ? `, counted, ${total} cents` : ''}">
        ${coinSvg(type, 60)}${counted ? `<span class="badge">${total}</span>` : ''}
      </button>`;
  });
  const label = t.tally.length === practice.length ? 'You have' : 'Counted so far';
  return `
    <div class="count__coins count__coins--center">${coins.join('')}</div>
    <div class="count__run" aria-live="polite">${label}<b>${running.at(-1) ?? 0}¢</b></div>`;
}

const finishBody = () => `
  <div class="tut__hero tut__hero--small">${PIG}</div>
  <div class="tut__coins tut__crown">${CROWN}</div>
  <p class="tut__big">Stuck? Tap the Hint button any time.</p>`;

const STEPS: readonly Step[] = [
  {
    say: () => "Hi! I'm Piggy! Let's learn the coin game. You roll a die, collect coins, and count your money.",
    body: welcomeBody,
    ok: () => true,
  },
  {
    say: () => 'Meet the coins! Tap each coin to learn about it.',
    body: meetCoinsBody,
    ok: (t) => coinTypes(t.quarters).every((type) => t.seen[type]),
  },
  {
    say: () => 'Quiz time! Which coin is worth 10 cents?',
    body: quizBody,
    ok: (t) => t.quiz === QUIZ_ANSWER,
  },
  {
    say: () => 'First, roll the die. Tap the die!',
    body: rollBody,
    ok: (t) => t.roll !== null && !t.rolling,
  },
  {
    say: (t) => `Now find ${t.roll} on the coin chart. Which coin goes with it? Tap that coin under the chart!`,
    body: chartBody,
    ok: (t) => t.pick !== null && t.pick === rolledCoin(t),
  },
  {
    say: () => 'Put your coin in any empty circle. Tap a circle!',
    body: placeBody,
    ok: (t) => t.placed !== null,
  },
  {
    say: (t) => {
      const start = t.quarters ? 'A quarter is 25. Then count on by tens for dimes,' : 'Dimes count by tens,';
      return `After 12 rolls, count your money! Biggest coins first. ${start} fives for nickels, and ones for pennies. Tap each coin.`;
    },
    body: countBody,
    ok: (t) => t.tally.length === tutorialCoins(t.quarters).length,
  },
  {
    say: (t) => {
      const tip = t.quarters ? 'a 4 gets you a quarter, the best coin!' : 'a 3 or a 6 gets you a dime!';
      return `Take turns rolling. After 12 rolls, everyone counts. The player with the most money wins! Tip: ${tip}`;
    },
    body: finishBody,
    ok: () => true,
  },
];

/* ---------------- drawing ---------------- */

/** The step on screen. `t.step` only ever moves within STEPS, so a miss is a bug. */
function currentStep(t: TutState): Step {
  const step = STEPS[t.step];
  if (!step) throw new Error(`No lesson step ${t.step}`);
  return step;
}

const isLastStep = (t: TutState) => t.step === STEPS.length - 1;

/** What Piggy is saying: feedback on the last tap, or the step's own line. */
const currentLine = (t: TutState) => t.msg || currentStep(t).say(t);

function lessonHTML(t: TutState, talking: boolean): string {
  const step = currentStep(t);
  // Once the child has done the step, Next is the thing to look at.
  const ready = step.ok(t);
  const dots = STEPS.map((_, i) => `<i class="${i <= t.step ? 'is-on' : ''}"></i>`);
  return `
    <button class="dialog__close" data-act="close" aria-label="Close">×</button>
    <div class="tut__dots" role="img" aria-label="Step ${t.step + 1} of ${STEPS.length}">${dots.join('')}</div>
    <div class="talk talk--small ${talking ? 'is-talking' : ''}">
      ${PIG}
      <div class="bubble">
        <span id="tut-line" aria-live="polite">${currentLine(t)}</span>
        <button class="bubble__again" data-act="tut-say" aria-label="Say it again">${SAY_AGAIN}</button>
      </div>
    </div>
    <div class="tut__body">${step.body(t)}</div>
    <div class="tut__nav">
      <button class="btn" data-act="tut-back" id="tut-back" ${t.step === 0 ? 'disabled' : ''}>Back</button>
      <button class="btn btn--go ${ready ? 'is-ready' : ''}" data-act="tut-next" id="tut-next" ${ready ? '' : 'disabled'}>${isLastStep(t) ? "Let's play!" : 'Next'}</button>
    </div>`;
}

/** Redraws the dialog. `focus` selects where focus goes if the focused control is gone. */
function draw(t: TutState, talking: boolean, focus = '#tut-next:not(:disabled), .tut__body button:not(:disabled)') {
  updateModal(lessonHTML(t, talking), focus);
  if (talking) speak(currentLine(t));
}

/** Shows feedback in Piggy's bubble and reads it aloud. */
function tell(t: TutState, message: string) {
  t.msg = message;
  draw(t, false);
  speak(message);
}

/** Opens the lesson at step 1. `finish` runs when the child completes the last step. */
export function openTutorial(quarters: boolean, finish: () => void) {
  onFinish = finish;
  lesson = {
    step: 0,
    quarters,
    seen: {},
    fact: '',
    quiz: null,
    roll: null,
    rolling: false,
    dieAnim: '',
    pick: null,
    placed: null,
    tally: [],
    msg: '',
  };
  openModal(lessonHTML(lesson, true), { label: 'How to play', focus: '#tut-next' });
  speak(currentLine(lesson));
}

/** Stops a lesson die that is still spinning, so its message can't land on another step. */
function stopRolling() {
  window.clearInterval(rollTimer);
  if (!lesson?.rolling) return;
  lesson.rolling = false;
  lesson.dieAnim = '';
  lesson.roll = null;
}

export function closeTutorial() {
  stopRolling();
  lesson = null;
}

/* ---------------- actions ---------------- */

function goNext(t: TutState) {
  if (!currentStep(t).ok(t)) return;
  if (isLastStep(t)) {
    closeTutorial();
    onFinish?.();
    return;
  }
  stopRolling();
  t.step++;
  t.msg = '';
  sfx.tap(t.step);
  draw(t, true, '.tut__body button:not(:disabled), #tut-next:not(:disabled)');
}

function goBack(t: TutState) {
  if (t.step === 0) return;
  stopRolling();
  t.step--;
  t.msg = '';
  draw(t, true);
}

function meetCoin(t: TutState, type: CoinType) {
  t.seen[type] = true;
  t.fact = FACTS[type];
  sfx.clink();
  draw(t, false);
  speak(t.fact);
  if (currentStep(t).ok(t)) pop(maybeId('tut-next'));
}

function answerQuiz(t: TutState, type: CoinType) {
  t.quiz = type;
  if (type === QUIZ_ANSWER) {
    sfx.good();
    confetti(30);
    tell(t, 'Yes! The dime is worth 10 cents. It is tiny, but it is worth more than a penny or a nickel!');
    return;
  }
  const { name, value } = COINS[type];
  sfx.bad();
  tell(t, `That's the ${name.toLowerCase()}. It is worth ${cents(value)}. Try again! Hint: it is the smallest coin.`);
  shake(maybeId(`tq-${type}`));
}

/** Rolls the practice die. A new roll clears the answers of the steps that depend on it. */
function rollPracticeDie(t: TutState) {
  if (t.rolling) return;
  t.rolling = true;
  t.dieAnim = 'is-spinning';
  t.pick = null;
  t.placed = null;
  t.tally = [];
  sfx.rattle();
  draw(t, false);
  let flicks = 0;
  rollTimer = window.setInterval(
    () => {
      const face = rollDie();
      t.roll = face;
      const die = maybeId('tdie');
      if (die) die.innerHTML = dieFace(face);
      if (++flicks < ROLL_FLICKS) return;
      window.clearInterval(rollTimer);
      t.rolling = false;
      t.dieAnim = 'is-counting';
      tell(t, `You rolled a ${face}! Count the dots with me: ${countUpTo(face)}.`);
      byId('tut-next').focus({ preventScroll: true });
    },
    reducedMotion() ? 10 : 95,
  );
}

function pickPracticeCoin(t: TutState, type: CoinType) {
  if (!t.roll) return;
  t.pick = type;
  if (type === rolledCoin(t)) {
    sfx.good();
    tell(t, `Yes! ${t.roll} means ${article(type)}. Great chart reading!`);
    return;
  }
  sfx.bad();
  tell(t, `Oops, that's ${article(type)}. Look at the glowing row on the chart. Which coin goes with ${t.roll}?`);
  shake(maybeId(`tp-${type}`));
}

function placePracticeCoin(t: TutState, spot: number) {
  if (t.placed !== null) return;
  t.placed = spot;
  sfx.clink();
  tell(t, 'Clink! Your coin is in the circle. Nice!');
  pop(maybeId(`tsp${spot}`));
}

function tallyPracticeCoin(t: TutState, k: number) {
  const practice = tutorialCoins(t.quarters);
  const tapped = practice[k];
  if (!tapped || t.tally.includes(k)) return;
  // The practice coins are sorted, so the first one not yet counted is the biggest one left.
  const biggestLeft = practice.find((_, j) => !t.tally.includes(j)) ?? tapped;
  if (COINS[tapped].value < COINS[biggestLeft].value) {
    sfx.bad();
    tell(t, 'Count the biggest coins first!');
    shake(maybeId(`tt${k}`));
    return;
  }
  t.tally.push(k);
  sfx.tap(t.tally.length);
  const running = runningTotals(practice, t.tally);
  if (t.tally.length === practice.length) {
    sfx.good();
    confetti(30);
    tell(t, `You have ${valueOf(practice)}¢! ${running.join(', ')}. Great counting!`);
  } else {
    t.msg = '';
    draw(t, false);
    speak(String(running.at(-1) ?? 0));
  }
  pop(maybeId(`tt${k}`));
}

/** Handles a lesson button. Returns false if the action isn't a lesson one. */
export function tutorialAction(act: string, el: HTMLElement): boolean {
  if (!lesson) return false;
  const type = isCoinType(el.dataset.t) ? el.dataset.t : null;
  switch (act) {
    case 'tut-say':
      speak(currentLine(lesson));
      return true;
    case 'tut-next':
      goNext(lesson);
      return true;
    case 'tut-back':
      goBack(lesson);
      return true;
    case 'tut-meet':
      if (type) meetCoin(lesson, type);
      return true;
    case 'tut-quiz':
      if (type) answerQuiz(lesson, type);
      return true;
    case 'tut-roll':
      rollPracticeDie(lesson);
      return true;
    case 'tut-pick':
      if (type) pickPracticeCoin(lesson, type);
      return true;
    case 'tut-place':
      placePracticeCoin(lesson, Number(el.dataset.i));
      return true;
    case 'tut-tally':
      tallyPracticeCoin(lesson, Number(el.dataset.k));
      return true;
    default:
      return false;
  }
}
