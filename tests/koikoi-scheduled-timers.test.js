import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { KoiKoiShop } from '../src/game/KoiKoiShop.js';
import { schedule } from '../src/game/roundTimers.js';

const options = { get: () => undefined };

test('a scheduled callback runs within its round', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new KoiKoi(options);
  let ran = 0;
  schedule(game, () => ran++, 600);
  t.mock.timers.tick(600);
  assert.equal(ran, 1);
});

test('a new round cancels callbacks the last round left pending (#207)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new KoiKoi(options);
  let ran = 0;
  schedule(game, () => ran++, 600);
  game.beginRound();
  t.mock.timers.tick(600);
  assert.equal(ran, 0);
});

test("#207: the opponent's bomb play doesn't reach into a new game", (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new KoiKoi(options);
  game.startNewGame(1);

  // The opponent plays a bomb card; its 600 ms follow-up is pending
  const bomb = game.createBombCard();
  game.currentPlayer = 'opponent';
  game.opponentHand = [bomb, ...HANAFUDA_DECK.slice(0, 3)];
  let oldDraws = 0;
  game.opponentDrawPhase = () => oldDraws++;
  game.opponentTurn();
  assert.equal(game.phase, 'opponent_playing');

  // A new game starts inside the 600 ms
  game.startNewGame(1);
  game.opponentTurn = () => {}; // keep the new round still
  const handBefore = game.opponentHand.map(c => c.id);
  t.mock.timers.tick(3000);

  assert.equal(oldDraws, 0, 'the old bomb follow-up never ran');
  assert.deepEqual(game.opponentHand.map(c => c.id), handBefore, 'new hand untouched');
});

test('a Shop round start cancels pending callbacks too', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new KoiKoiShop(options);
  let turns = 0;
  game.opponentTurn = () => turns++;
  schedule(game, () => game.opponentTurn(), 400);
  game.beginRound();
  t.mock.timers.tick(400);
  assert.equal(turns, 0);
});
