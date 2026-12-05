import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sakura } from '../src/game/Sakura.js';
import { GAME_EVENTS } from '../src/game/events.js';

/** Seat 0 has just played; seat 1 (AI) comes up with an empty hand and must draw. */
function aiSeatWithEmptyHand(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new Sakura(null);
  game.startNewGame(1, 2);
  game.currentPlayerIndex = 0;
  game.players[1].hand = [];
  assert.ok(game.players[0].hand.length > 0 && game.deck.cards.length > 0, 'the round goes on');
  const said = [];
  game.on(GAME_EVENTS.MESSAGE, (m) => said.push(m));
  return { game, said };
}

test('#195: an AI seat with an empty hand takes the AI turn, not the human draw path', (t) => {
  const { game, said } = aiSeatWithEmptyHand(t);
  game.endTurn();
  assert.equal(game.currentPlayerIndex, 1);
  assert.equal(game.phase, 'opponent_turn');
  assert.equal(said.some(m => m.key === 'sakura.drawing'), false, 'no "draw a card" prompt for the human');
});

test('#195: the AI seat draws for itself, credited to it and not to "You"', (t) => {
  const { game, said } = aiSeatWithEmptyHand(t);
  const humanCaptured = game.players[0].captured.length;
  const deckBefore = game.deck.cards.length;
  game.endTurn();
  t.mock.timers.tick(1000);

  assert.equal(game.deck.cards.length, deckBefore - 1, 'one card drawn');
  const drew = said.find(m => m.key === 'sakura.drew');
  assert.ok(drew, 'the draw is announced');
  assert.doesNotMatch(drew.text, /^You /);
  t.mock.timers.tick(10000);
  assert.equal(game.players[0].captured.length, humanCaptured, 'nothing lands in the human pile');
});

test('a human seat with an empty hand still goes straight to the draw', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new Sakura(null);
  game.startNewGame(1, 2);
  game.currentPlayerIndex = 1;
  game.players[0].hand = [];
  game.endTurn();
  assert.equal(game.currentPlayerIndex, 0);
  assert.equal(game.turnPhase, 2);
});
