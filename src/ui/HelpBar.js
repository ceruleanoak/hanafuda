/**
 * The bottom help bar (#169): one line for the prompt or status, and a
 * second line for what just happened (plus mode stats such as Match's timer).
 *
 * Fixed height: each line is one line tall at every viewport. Long text
 * shrinks to fit, down to `MIN_SCALE` of its size (and not below
 * `MIN_FONT_PX`), then ends in an ellipsis.
 * The board never reflows. The DOM is written only when text changes, so the
 * `aria-live` regions announce real changes, not every frame.
 */
import { MessageScheduler } from './messageScheduler.js';
import { MESSAGE_KINDS } from '../data/copy.js';

export const MIN_SCALE = 0.7;
export const MIN_FONT_PX = 11; // below this, phones are hard to read: use the ellipsis instead

/** Font size (px) that fits `contentWidth` into `boxWidth`, never below base × MIN_SCALE or MIN_FONT_PX. */
export function fitFontSize(base, contentWidth, boxWidth) {
  if (contentWidth <= boxWidth || contentWidth === 0) return base;
  const floor = Math.min(base, Math.max(base * MIN_SCALE, MIN_FONT_PX));
  return Math.max(floor, Math.floor((base * boxWidth / contentWidth) * 10) / 10);
}

export class HelpBar {
  /** @param {HTMLElement} root - #help-bar, holding .help-bar-prompt, .help-bar-event, .help-bar-stats */
  constructor(root) {
    this.promptEl = root.querySelector('.help-bar-prompt');
    this.eventEl = root.querySelector('.help-bar-event');
    this.statsEl = root.querySelector('.help-bar-stats');
    this.lines = [this.promptEl, this.eventEl.parentElement];
    this.scheduler = new MessageScheduler({
      onPrompt: (text) => this.#write(this.promptEl, text),
      onEvent: (text) => this.#write(this.eventEl, text)
    });
    new ResizeObserver(() => this.lines.forEach(fitLine)).observe(root);
  }

  /** A message from a game (GAME_EVENTS.MESSAGE): { kind, text }. */
  show(message) {
    this.scheduler.show(message);
  }

  /** Plain prompt text that isn't a game message (a mode's instructions). */
  setPrompt(text) {
    this.scheduler.show({ kind: MESSAGE_KINDS.PROMPT, text });
  }

  /** Mode stats on the second line (not announced to screen readers). */
  setStats(text) {
    this.#write(this.statsEl, text);
  }

  /** Clear both message lines and anything waiting; stats stay (new round). */
  clearMessages() {
    this.scheduler.reset();
  }

  reset() {
    this.clearMessages();
    this.setStats('');
  }

  #write(el, text) {
    if (el.textContent === text) return;
    el.textContent = text;
    el.title = text;
    fitLine(el.closest('.help-bar-line'));
  }
}

function fitLine(line) {
  line.style.fontSize = '';
  const base = parseFloat(getComputedStyle(line).fontSize);
  const size = fitFontSize(base, line.scrollWidth, line.clientWidth);
  if (size !== base) line.style.fontSize = `${size}px`;
}
