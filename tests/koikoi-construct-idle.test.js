import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { KoiKoiShop } from '../src/game/KoiKoiShop.js';
import { GAME_EVENTS } from '../src/game/events.js';
import { firstPlayer } from '../src/game/koikoi/rulesCore.js';

const options = { get: () => undefined };

for (const [name, Game] of [['KoiKoi', KoiKoi], ['KoiKoiShop', KoiKoiShop]]) {
  test(`${name}: constructing deals nothing and schedules nothing (#193)`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const realRandom = Math.random;
    Math.random = () => 0.9; // would make the opponent lead if a round were dealt
    try {
      const game = new Game(options);
      const s = game.getState();
      assert.equal(s.phase, 'setup');
      assert.equal(s.field.length, 0);
      assert.equal(s.playerHand.length, 0);
      assert.equal(s.opponentHand.length, 0);
      assert.equal(s.deckCount, 48);
      assert.equal(game.scheduled?.size ?? 0, 0, 'no opponent turn queued');
      const seen = [];
      for (const type of Object.values(GAME_EVENTS)) game.on(type, () => seen.push(type));
      t.mock.timers.tick(10000);
      assert.deepEqual(seen, [], 'no events from an undealt game');
    } finally {
      Math.random = realRandom;
    }
  });
}

test('KoiKoi: startNewGame deals the first round', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new KoiKoi(options);
  game.startNewGame(1);
  assert.equal(game.playerHand.length, 8);
  assert.equal(game.opponentHand.length, 8);
  assert.equal(game.currentRound, 1);
  assert.ok(['select_hand', 'opponent_turn'].includes(game.phase) || game.gameOver);
});

test('firstPlayer: round 1 is the drawn seat; then the loser leads; a draw keeps the leader', () => {
  const base = { firstPlayerThisGame: 'opponent', currentPlayer: 'player' };
  assert.equal(firstPlayer({ ...base, currentRound: 1, lastRoundWinner: 'opponent' }), 'opponent');
  assert.equal(firstPlayer({ ...base, currentRound: 2, lastRoundWinner: 'player' }), 'opponent');
  assert.equal(firstPlayer({ ...base, currentRound: 2, lastRoundWinner: 'opponent' }), 'player');
  assert.equal(firstPlayer({ ...base, currentRound: 2, lastRoundWinner: null }), 'player');
  assert.equal(firstPlayer({ ...base, currentPlayer: null, currentRound: 2, lastRoundWinner: null }), 'opponent');
});
