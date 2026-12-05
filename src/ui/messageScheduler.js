/**
 * Timing for the help bar's two lines (#169). No DOM, so it can be tested.
 *
 * - Prompt line (prompts and statuses): the newest message wins. A status
 *   stays up at least `promptMinMs` so "Drawing from the deck…" can't flash
 *   for 150ms; while it's held, only the newest waiting message is kept.
 *   A prompt that's showing gives way at once, so answers to clicks aren't delayed.
 * - Event line: what just happened, first in, first out, each shown at least
 *   `eventMinMs`. If more than `maxQueue` are waiting, the oldest is dropped.
 *   The last event stays up until the next one.
 */
import { MESSAGE_KINDS } from '../data/copy.js';

export const PROMPT_MIN_MS = 1000;
export const EVENT_MIN_MS = 1200;
export const MAX_EVENT_QUEUE = 3;

export class MessageScheduler {
  constructor({
    onPrompt,
    onEvent,
    now = () => Date.now(),
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
    promptMinMs = PROMPT_MIN_MS,
    eventMinMs = EVENT_MIN_MS,
    maxQueue = MAX_EVENT_QUEUE
  }) {
    Object.assign(this, { onPrompt, onEvent, now, setTimer, clearTimer, promptMinMs, eventMinMs, maxQueue });
    this.reset();
  }

  /** Route a message ({ kind, text }) to its line. */
  show(message) {
    if (message.kind === MESSAGE_KINDS.EVENT) this.#queueEvent(message);
    else this.#setPrompt(message);
  }

  /** Clear both lines and drop anything waiting (new game, mode switch). */
  reset() {
    if (this.promptTimer) this.clearTimer(this.promptTimer);
    if (this.eventTimer) this.clearTimer(this.eventTimer);
    this.prompt = null;
    this.pendingPrompt = null;
    this.promptTimer = null;
    this.eventShownAt = -Infinity;
    this.events = [];
    this.eventTimer = null;
    this.onPrompt('');
    this.onEvent('');
  }

  #setPrompt(message) {
    const latest = this.pendingPrompt ?? this.prompt;
    if (latest && latest.text === message.text) return;

    const held = this.prompt?.kind === MESSAGE_KINDS.STATUS &&
      this.now() - this.prompt.shownAt < this.promptMinMs;
    if (!held) {
      this.#showPrompt(message);
      return;
    }
    this.pendingPrompt = message;
    if (!this.promptTimer) {
      const wait = this.prompt.shownAt + this.promptMinMs - this.now();
      this.promptTimer = this.setTimer(() => {
        this.promptTimer = null;
        const next = this.pendingPrompt;
        this.pendingPrompt = null;
        if (next) this.#setPrompt(next);
      }, wait);
    }
  }

  #showPrompt(message) {
    if (this.promptTimer) this.clearTimer(this.promptTimer);
    this.promptTimer = null;
    this.pendingPrompt = null;
    this.prompt = { ...message, shownAt: this.now() };
    this.onPrompt(message.text);
  }

  #queueEvent(message) {
    this.events.push(message);
    if (this.events.length > this.maxQueue) this.events.shift();
    this.#pumpEvents();
  }

  #pumpEvents() {
    if (this.eventTimer || this.events.length === 0) return;
    const wait = this.eventShownAt + this.eventMinMs - this.now();
    if (wait > 0) {
      this.eventTimer = this.setTimer(() => {
        this.eventTimer = null;
        this.#pumpEvents();
      }, wait);
      return;
    }
    const next = this.events.shift();
    this.eventShownAt = this.now();
    this.onEvent(next.text);
    this.#pumpEvents();
  }
}
