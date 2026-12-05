import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, MONTHS } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';

const options = { get: () => undefined };
const ofMonth = (month) => HANAFUDA_DECK.filter(c => c.month === month);

/** Player to move: a January card, an August card and a bomb card in hand. */
function setup() {
  const game = new KoiKoi(options);
  const [jan, janField] = ofMonth(MONTHS.JANUARY);
  const [aug] = ofMonth(MONTHS.AUGUST);
  const bomb = game.createBombCard();
  game.gameOver = false;
  game.currentPlayer = 'player';
  game.phase = 'select_hand';
  game.selectedCards = [];
  game.playerHand = [jan, aug, bomb];
  game.field = [janField];
  let draws = 0;
  game.drawPhase = () => { draws++; game.phase = 'drawing'; };
  return { game, jan, aug, bomb, draws: () => draws };
}

const inHand = (game, card) => game.playerHand.some(c => c.id === card.id);
const onField = (game, card) => game.field.some(c => c.id === card.id);

test('a bomb card chosen from the hand is discarded as a pass', () => {
  const { game, bomb, draws } = setup();
  assert.equal(game.selectCard(bomb, 'player'), true);
  assert.equal(inHand(game, bomb), false);
  assert.equal(onField(game, bomb), false);
  assert.equal(draws(), 1);
});

test('#204: switching the selection to a bomb card passes instead of selecting it', () => {
  const { game, jan, bomb, draws } = setup();
  game.selectCard(jan, 'player');
  assert.equal(game.phase, 'select_field');

  assert.equal(game.selectCard(bomb, 'player'), true);
  assert.equal(inHand(game, bomb), false);
  assert.equal(onField(game, bomb), false);
  assert.deepEqual(game.selectedCards, []);
  assert.equal(inHand(game, jan), true, 'the earlier selection stays in hand');
  assert.equal(draws(), 1);
});

test('#204: a bomb card can never be placed on the field by clicking it twice', () => {
  const { game, aug, bomb } = setup();
  game.selectCard(aug, 'player');
  game.selectCard(bomb, 'player');
  game.selectCard(bomb, 'player'); // a second click finds no bomb in hand
  assert.equal(onField(game, bomb), false);
});
