/** SVG artwork, returned as markup strings. All content is static, never user input. */
import { COINS, MAX_MM, DIE_VALUES, type CoinType, type DieValue } from './rules.js';

/** Pip positions on a 3×3 grid (0 = top-left, 8 = bottom-right). */
const PIPS: Record<DieValue, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Gradient ids defined in index.html. The quarter shares the dime's silver. */
const METAL: Readonly<Record<CoinType, string>> = { p: 'gp', n: 'gn', d: 'gd', q: 'gd' };
/** Size of the value printed on each coin. */
const VALUE_SIZE: Readonly<Record<CoinType, number>> = { p: 35, n: 35, d: 31, q: 33 };
const FONT = "'Fredoka Variable',Fredoka,sans-serif";

/**
 * A coin drawn to real-life proportion: `size` is the width the quarter
 * (the biggest coin) would get; smaller coins scale down from it.
 */
export function coinSvg(t: CoinType, size: number, unit: 'px' | '%' = 'px'): string {
  const { mm, value } = COINS[t];
  const width = ((size * mm) / MAX_MM).toFixed(1);
  const copper = t === 'p';
  const color = copper
    ? { edge: '#6e3212', ring: '#e9ab7a', text: '#4d1f05' }
    : { edge: '#5d6871', ring: '#ffffff', text: '#323b42' };
  const ridged = t === 'd' || t === 'q';
  const ridges = ridged
    ? '<circle cx="50" cy="50" r="44.5" fill="none" stroke="#7d8892" stroke-width="3.5" stroke-dasharray="1.4 2.2"/>'
    : '';
  // Layers, back to front: shadow, metal, ridged edge, inner ring, shine, value.
  return `<svg class="coin coin--${t}" viewBox="0 0 100 100" style="width:${width}${unit}" aria-hidden="true">
<circle cx="50" cy="53" r="47" fill="#000" opacity=".18"/>
<circle cx="50" cy="50" r="47" fill="url(#${METAL[t]})" stroke="${color.edge}" stroke-width="3"/>
${ridges}
<circle cx="50" cy="50" r="36" fill="none" stroke="${color.ring}" stroke-width="2.5" opacity=".85"/>
<path d="M24 34a30 30 0 0 1 22-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/>
<text x="50" y="53" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-weight="700"
  font-size="${VALUE_SIZE[t]}" fill="${color.text}">${value}¢</text></svg>`;
}

/** Piggy, the guide and computer player. */
export const PIG = `<svg class="pig" viewBox="0 0 130 104" aria-hidden="true">
<ellipse cx="62" cy="97" rx="44" ry="6" fill="#000" opacity=".16"/>
<path d="M14 52c-9-2-11 8-4 9s5-8-1-6" fill="none" stroke="#1d2a33" stroke-width="3" stroke-linecap="round"/>
<rect x="30" y="72" width="14" height="23" rx="6" fill="#f28db2" stroke="#1d2a33" stroke-width="3"/>
<rect x="76" y="72" width="14" height="23" rx="6" fill="#f28db2" stroke="#1d2a33" stroke-width="3"/>
<path d="M42 24 38 6 56 18z" fill="#f28db2" stroke="#1d2a33" stroke-width="3" stroke-linejoin="round"/>
<path d="M84 22 96 6 98 26z" fill="#f28db2" stroke="#1d2a33" stroke-width="3" stroke-linejoin="round"/>
<ellipse cx="62" cy="54" rx="50" ry="36" fill="#ffadc9" stroke="#1d2a33" stroke-width="3"/>
<path d="M18 66c14 16 62 20 88 2-8 16-34 22-50 20-18-2-32-10-38-22z" fill="#f590b6"/>
<path d="M34 30c8-6 20-9 30-8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/>
<rect x="50" y="21" width="24" height="6" rx="3" fill="#1d2a33"/>
<ellipse cx="111" cy="58" rx="13" ry="11" fill="#ff93bb" stroke="#1d2a33" stroke-width="3"/>
<ellipse cx="107" cy="58" rx="2.4" ry="3.6" fill="#1d2a33"/><ellipse cx="115" cy="58" rx="2.4" ry="3.6" fill="#1d2a33"/>
<circle cx="90" cy="44" r="5" fill="#1d2a33"/><circle cx="91.6" cy="42.4" r="1.7" fill="#fff"/>
<ellipse cx="88" cy="62" rx="7" ry="4" fill="#ff6f9f" opacity=".6"/>
<path d="M82 70q8 6 16 0" fill="none" stroke="#1d2a33" stroke-width="3" stroke-linecap="round"/></svg>`;

/** Shown next to the winner. */
export const CROWN = `<svg class="crown" viewBox="0 0 40 32" aria-hidden="true"><path d="M3 27 6 8l9 9 5-13 5 13 9-9 3 19z" fill="#ffd23f" stroke="#1d2a33" stroke-width="2.5" stroke-linejoin="round"/><circle cx="20" cy="20" r="3" fill="#ff5a4e"/></svg>`;

/** A loudspeaker; `marks` is the path drawn beside it (sound waves or a cross). */
const speakerIcon = (marks: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="${marks}"/></svg>`;

export const SPEAKER_ON = speakerIcon('M16.5 8.5a5 5 0 0 1 0 7');
export const SPEAKER_OFF = speakerIcon('m17 9 5 6m0-6-5 6');
export const SAY_AGAIN = speakerIcon('M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12');

/** The nine cells of a die face; pips get staggered delays so they can pop in one by one. */
export const pips = (n: DieValue) =>
  Array.from({ length: 9 }, (_, k) => {
    const at = PIPS[n].indexOf(k);
    return at >= 0 ? `<i style="animation-delay:${(at * 0.28).toFixed(2)}s"></i>` : '<span></span>';
  }).join('');

/** A small flat die face, used in the chart and the lesson. */
export const dieFace = (n: DieValue) => `<span class="dface" aria-hidden="true">${pips(n)}</span>`;

/** The six faces of the big 3D die. */
export const cubeFaces = () => DIE_VALUES.map((n) => `<div class="face face--${n}">${pips(n)}</div>`).join('');

/** The die-to-coin chart. `lit` highlights one row. */
export const chartHTML = (map: Readonly<Record<DieValue, CoinType>>, lit: DieValue | null) =>
  DIE_VALUES.map((n) => {
    const t = map[n];
    const { name } = COINS[t];
    return `
      <div class="chart__row ${lit === n ? 'is-lit' : ''}" role="listitem" aria-label="${n}: ${name}">
        ${dieFace(n)}<span>${name}</span><span class="chart__coin">${coinSvg(t, 100, '%')}</span>
      </div>`;
  }).join('');
