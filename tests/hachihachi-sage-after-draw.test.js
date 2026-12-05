import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HachiHachi } from '../src/game/HachiHachi.js';
import { HANAFUDA_DECK } from '../src/data/cards.js';

const find = (month, type) => HANAFUDA_DECK.find((c) => c.month === month && c.type === type);
const ribbon = (month) => find(month, 'ribbon');

/**
 * Seat `seat` is mid-turn: it already played its hand card, owns the January and
 * February poetry ribbons, and is about to draw the March poetry ribbon, which
 * auto-matches the March chaff on the field and completes Poetry Ribbons.
 */
function rigDrawnDekiyaku(seat) {
  const g = new HachiHachi({});
  g.startGame(1);
  const marchChaff = find('March', 'chaff');
  const reserved = new Set([ribbon('January').id, ribbon('February').id, ribbon('March').id, marchChaff.id]);
  const rest = HANAFUDA_DECK.filter((c) => !reserved.has(c.id) && c.month !== 'March');
  g.players.forEach((p, i) => { p.hand = rest.slice(i * 5, i * 5 + 5); p.captured = []; p.dekiyaku = []; });
  g.players[seat].captured = [ribbon('January'), ribbon('February')];
  g.field = [marchChaff];
  g.deck.cards = [...rest.slice(15, 25), ribbon('March')]; // March ribbon on top
  g.sagePlayers = new Set();
  g.currentPlayerIndex = seat;
  return g;
}

test('an AI seat that sages on a drawn-card dekiyaku draws once and passes the turn (#208)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const g = rigDrawnDekiyaku(1);
  const deckBefore = g.deck.count;
  g.proceedToDrawPhase();
  t.mock.timers.tick(450); // auto-match capture, then the AI's sage decision

  assert.ok(g.sagePlayers.has(1), 'the AI called sage');
  assert.equal(g.deck.count, deckBefore - 1, 'exactly one card drawn this turn');
  assert.equal(g.currentPlayerIndex, 2, 'turn passed to the next seat');
});

test('the human sages on a drawn-card dekiyaku: no second draw, turn passes (#208)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const g = rigDrawnDekiyaku(0);
  const decisions = [];
  g.on('hachihachiDecision', ({ decision }) => decisions.push(decision));
  const deckBefore = g.deck.count;
  g.proceedToDrawPhase();
  t.mock.timers.tick(450);
  assert.deepEqual(decisions, ['sage'], 'the human is asked once, for their own dekiyaku');

  g.callSage(0);
  assert.equal(g.deck.count, deckBefore - 1, 'exactly one card drawn this turn');
  assert.equal(g.currentPlayerIndex, 1);
  assert.equal(g.phase, 'opponent_turn');
});

test('a sage after a hand-card dekiyaku still draws for the rest of the turn', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const g = rigDrawnDekiyaku(0);
  // Move the March ribbon from the deck to the human's hand: the dekiyaku now comes from the hand match
  g.deck.cards.pop();
  g.players[0].hand.push(ribbon('March'));
  g.phase = 'select_hand';
  const deckBefore = g.deck.count;
  g.selectCard(ribbon('March'), 'player');
  g.selectCard(find('March', 'chaff'), 'field');
  assert.equal(g.phase, 'shoubu_decision');

  g.callSage(0);
  assert.equal(g.deck.count, deckBefore - 1, 'the seat still draws after a hand-card sage');
});
