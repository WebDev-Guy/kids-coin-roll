/** Entry point: draws the static art, wires events and restores saved progress. */
import { PIG, SAY_AGAIN, coinSvg, cubeFaces } from './art.js';
import { byId } from './dom.js';
import {
  boot,
  dismissModal,
  hint,
  key,
  pick,
  place,
  replayGame,
  replayMessage,
  roll,
  setCoinSet,
  showSetup,
  showTutorial,
  startGame,
  state,
  tally,
  toggleSound,
} from './game.js';
import { modalOpen, trapFocus } from './modal.js';
import { isCoinType, restoreState, type GameState, type Mode } from './rules.js';
import { tutorialAction } from './tutorial.js';

/** claude.ai's artifact host keeps state across a republish; absent anywhere else. */
interface HotHost {
  snapshot?: (fn: () => unknown) => void;
  ready?: (fn: (data: unknown) => void) => void;
  data?: unknown;
}
declare global {
  interface Window {
    claude?: { hot?: HotHost };
  }
}

byId('cube').innerHTML = cubeFaces();
byId('pig-box').innerHTML = PIG;
byId('logo-coin').innerHTML = coinSvg('q', 56);
byId('say-again').innerHTML = SAY_AGAIN;

const isMode = (m: unknown): m is Mode => m === 'solo' || m === 'pig' || m === 'two';

// Every control is a [data-act] element, so one listener also covers markup that is re-rendered.
document.addEventListener('click', (e) => {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-act]') : null;
  if (!el || (el instanceof HTMLButtonElement && el.disabled)) return;
  const act = el.dataset.act ?? '';
  if (tutorialAction(act, el)) return;
  switch (act) {
    case 'roll':
      roll();
      break;
    case 'pick':
      if (isCoinType(el.dataset.t)) pick(el.dataset.t);
      break;
    case 'place':
      place(Number(el.dataset.i));
      break;
    case 'tally':
      tally(Number(el.dataset.k));
      break;
    case 'key':
      key(el.dataset.k ?? '');
      break;
    case 'hint':
      hint();
      break;
    case 'again':
      replayMessage();
      break;
    case 'sound':
      toggleSound();
      break;
    case 'how':
      showTutorial(!!el.closest('#dialog'));
      break;
    case 'new':
    case 'setup':
      showSetup();
      break;
    case 'mode':
      if (isMode(el.dataset.m)) startGame(el.dataset.m);
      break;
    case 'coinset':
      setCoinSet(el.dataset.v === '1');
      break;
    case 'replay':
      replayGame();
      break;
    case 'close':
      dismissModal();
      break;
  }
});

document.addEventListener('keydown', (e) => {
  trapFocus(e);
  if (e.key === 'Escape' && modalOpen()) {
    dismissModal();
    return;
  }
  if (modalOpen()) return;
  const s = state();
  if (s.phase === 'count') {
    if (/^\d$/.test(e.key)) key(e.key);
    else if (e.key === 'Backspace') key('del');
    // Enter checks the answer only when no button has focus; on a button it presses that button.
    else if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
      e.preventDefault();
      key('ok');
    }
  }
});

const hot = window.claude?.hot;
const start = (data: unknown) => {
  const saved: GameState | null = restoreState((data as { S?: unknown } | null | undefined)?.S);
  boot(saved);
};
hot?.snapshot?.(() => ({ S: state() }));
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
