/**
 * How a game says something to the player (rule A8, ADR 0004).
 *
 * The words live in src/data/copy.js. `say` keeps `game.message` (the last
 * thing said, read by getState) in step and emits GAME_EVENTS.MESSAGE, so the
 * help bar can route prompts, statuses and events without polling.
 */
import { formatMessage } from '../data/copy.js';
import { GAME_EVENTS } from './events.js';

export function say(game, key, params) {
  const message = formatMessage(key, params);
  game.message = message.text;
  game.messageKey = key;
  game.events.emit(GAME_EVENTS.MESSAGE, message);
  return message;
}

export function clearMessage(game) {
  game.message = '';
  game.messageKey = null;
}

/** A new round: clear the message and tell the UI that earlier messages are stale. */
export function startRound(game) {
  clearMessage(game);
  game.events.emit(GAME_EVENTS.ROUND_START, { round: game.currentRound ?? 1 });
}
