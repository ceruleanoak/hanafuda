/**
 * Game → UI event contract (ADR 0002).
 *
 * Every mode owns one EventChannel (`this.events`) and exposes
 * `on(type, handler)`. Games emit; the UI subscribes. Each event carries a
 * single payload object. Adding or reshaping an event is a contract change.
 */

export const GAME_EVENTS = Object.freeze({
  /** Koi-Koi: player made yaku and must choose. Payload: { yaku, score } */
  KOIKOI_DECISION: 'koikoiDecision',
  /** Koi-Koi: opponent called koi-koi. Payload: {} */
  OPPONENT_KOIKOI: 'opponentKoikoi',
  /** Every scored mode: a round finished. Payload: the mode's round summary */
  ROUND_SUMMARY: 'roundSummary',
  /** Hachi-Hachi: player decision. Payload: { decision: 'sage' | 'sageContinuation', params } */
  HACHIHACHI_DECISION: 'hachihachiDecision',
  /** Hachi-Hachi: teyaku settlement shown. Payload includes onContinue(), which only the owning modal may call */
  TEYAKU_PAYMENT: 'teyakuPayment',
  /** Hachi-Hachi: an AI player decided sage/shoubu/cancel */
  OPPONENT_DECISION: 'opponentDecision',
  /** Sakura: a hiki (all four cards of a month) was captured. Payload: { month, cards } */
  HIKI_ANNOUNCEMENT: 'hikiAnnouncement',
  /** Every mode: a round or board was dealt; earlier messages are stale (ADR 0004). Payload: { round } (Match: always 1) */
  ROUND_START: 'roundStart',
  /** Player-facing message (ADR 0004). Payload: { key, kind, text, params } from formatMessage in src/data/copy.js */
  MESSAGE: 'message'
});

const KNOWN_EVENTS = new Set(Object.values(GAME_EVENTS));

function assertKnown(type) {
  if (!KNOWN_EVENTS.has(type)) {
    throw new Error(`Unknown game event: ${type}`);
  }
}

export class EventChannel {
  #handlers = new Map();

  /** Subscribe to an event. Returns an unsubscribe function. */
  on(type, handler) {
    assertKnown(type);
    if (!this.#handlers.has(type)) this.#handlers.set(type, new Set());
    this.#handlers.get(type).add(handler);
    return () => this.#handlers.get(type).delete(handler);
  }

  /** True if anything is listening (lets a game skip building a payload or fall back when headless). */
  has(type) {
    assertKnown(type);
    return (this.#handlers.get(type)?.size ?? 0) > 0;
  }

  /** Deliver payload to every handler. Returns how many handlers ran. */
  emit(type, payload = {}) {
    assertKnown(type);
    const handlers = [...(this.#handlers.get(type) ?? [])];
    for (const handler of handlers) handler(payload);
    return handlers.length;
  }
}
