/** Small typed wrapper around localStorage that never throws. */
const PREFIX = 'coinroll-';

export interface Prefs {
  sound: boolean;
  /** Play with quarters (true) or the classic three coins. */
  quarters: boolean;
  /** Best solo score, in cents. */
  best: number;
  /** The player has finished the "How to play" lesson. */
  learned: boolean;
}
const DEFAULTS: Prefs = { sound: true, quarters: true, best: 0, learned: false };

/** Reads a preference; missing, broken or wrongly typed values give the default. */
export function getPref<K extends keyof Prefs>(key: K): Prefs[K] {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return DEFAULTS[key];
    const v: unknown = JSON.parse(raw);
    return typeof v === typeof DEFAULTS[key] ? (v as Prefs[K]) : DEFAULTS[key];
  } catch {
    return DEFAULTS[key];
  }
}

/** Saves a preference, silently doing nothing if storage is blocked or full. */
export function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}
