/** One modal dialog at a time, with focus trapping and focus return. */
import { byId } from './dom.js';

let returnFocus: HTMLElement | null = null;

const overlay = () => byId('overlay');
const dialog = () => byId('dialog');
/** First match inside the dialog, or null. */
const find = (selector = '') => (selector ? dialog().querySelector<HTMLElement>(selector) : null);

export const modalOpen = () => !overlay().hidden;

export interface ModalOptions {
  /** Accessible name of the dialog. */
  label: string;
  /** Adds a × button. */
  closable?: boolean;
  /** Selector for the control that gets focus; defaults to the first button. */
  focus?: string;
}

/** Opens the dialog with `html`, which must be trusted markup (escape anything else first). */
export function openModal(html: string, opts: ModalOptions) {
  if (!modalOpen()) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const d = dialog();
  d.setAttribute('aria-label', opts.label);
  d.innerHTML =
    (opts.closable ? '<button class="dialog__close" data-act="close" aria-label="Close">×</button>' : '') + html;
  overlay().hidden = false;
  document.body.classList.add('has-modal');
  const target = find(opts.focus) ?? find('button:not(.dialog__close):not(:disabled)') ?? d;
  target.focus({ preventScroll: true });
}

/** Replaces the dialog body without moving focus more than needed. */
export function updateModal(html: string, focusSelector?: string) {
  const d = dialog();
  const activeId = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
  d.innerHTML = html;
  const keep = activeId ? find(`#${CSS.escape(activeId)}:not(:disabled)`) : null;
  (keep ?? find(focusSelector) ?? d).focus({ preventScroll: true });
}

/** Closes the dialog and gives focus back to whatever had it before. */
export function closeModal() {
  if (!modalOpen()) return;
  overlay().hidden = true;
  dialog().innerHTML = '';
  document.body.classList.remove('has-modal');
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}

/** Keeps Tab inside the open dialog. */
export function trapFocus(e: KeyboardEvent) {
  if (e.key !== 'Tab' || !modalOpen()) return;
  const items = [
    ...dialog().querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, [tabindex]:not([tabindex="-1"])'),
  ];
  if (!items.length) return;
  const first = items[0]!;
  const last = items[items.length - 1]!;
  if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog())) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
