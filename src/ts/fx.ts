/** Visual effects. Every effect is skipped when the viewer prefers reduced motion. */
import { coinSvg } from './art.js';
import type { CoinType } from './rules.js';

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Side-to-side wobble for a wrong answer. */
export function shake(el: Element | null) {
  if (!el || reducedMotion()) return;
  el.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-10px) rotate(-3deg)' },
      { transform: 'translateX(10px) rotate(3deg)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(6px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 450 },
  );
}

/** Quick grow-and-settle to draw the eye to something new. */
export function pop(el: Element | null) {
  if (!el || reducedMotion()) return;
  el.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], {
    duration: 380,
    easing: 'ease-out',
  });
}

/** Restarts a CSS animation class on an element. */
export function replay(el: HTMLElement | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  el.getBoundingClientRect(); // forces a reflow, so re-adding the class starts the animation again
  if (!reducedMotion()) el.classList.add(cls);
}

/** Flies a coin in an arc from one element to another, then calls `done`. */
export function fly(from: Element | null, to: Element | null, t: CoinType, done: () => void) {
  if (!from || !to || reducedMotion()) {
    done();
    return;
  }
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'flyer';
  el.innerHTML = coinSvg(t, 60);
  document.body.append(el);
  const x = a.left + a.width / 2 - 30,
    y = a.top + a.height / 2 - 30;
  const dx = b.left + b.width / 2 - 30 - x,
    dy = b.top + b.height / 2 - 30 - y;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  const anim = el.animate(
    [
      { transform: 'translate(0,0) scale(1) rotate(0)' },
      { transform: `translate(${dx / 2}px,${dy / 2 - 90}px) scale(1.5) rotate(200deg)`, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(1) rotate(360deg)` },
    ],
    { duration: 700, easing: 'ease-in-out' },
  );
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    el.remove();
    done();
  };
  anim.onfinish = finish;
  anim.oncancel = finish;
}

const CONFETTI = ['#ff5a4e', '#ffd23f', '#2bb3c0', '#ffffff', '#e98a4e', '#b9c3cb', '#ff93bb'];

/** Drops `count` pieces of confetti that remove themselves when they land. */
export function confetti(count = 80) {
  if (reducedMotion()) return;
  for (let i = 0; i < count; i++) {
    const e = document.createElement('i');
    e.className = 'confetti';
    e.style.background = CONFETTI[i % CONFETTI.length]!;
    e.style.left = `${Math.random() * 100}vw`;
    document.body.append(e);
    e.animate(
      [
        { transform: 'translate(0,-20px) rotate(0)' },
        { transform: `translate(${(Math.random() - 0.5) * 240}px,105vh) rotate(${Math.random() * 900}deg)` },
      ],
      {
        duration: 1700 + Math.random() * 1500,
        delay: Math.random() * 400,
        easing: 'cubic-bezier(.25,.6,.4,1)',
        fill: 'backwards',
      },
    ).onfinish = () => e.remove();
  }
}
