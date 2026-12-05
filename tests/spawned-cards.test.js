import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Card3DManager } from '../src/utils/Card3DManager.js';
import { HANAFUDA_DECK } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';

// A dealt Koi-Koi round, as the 3D system sees it
function dealt() {
  const manager = new Card3DManager(1280, 800, 2);
  const deck = HANAFUDA_DECK.slice(16);
  const state = {
    deck: { cards: deck },
    field: HANAFUDA_DECK.slice(0, 8),
    playerHand: HANAFUDA_DECK.slice(8, 12),
    opponentHand: HANAFUDA_DECK.slice(12, 16),
    playerCaptured: [],
    opponentCaptured: []
  };
  manager.initializeFromGameState(state, true);
  return { manager, state };
}

const bomb = () => KoiKoi.prototype.createBombCard.call({ bombCardCounter: 0 });

test('a bomb card added to the hand mid-round gets a Card3D in that hand', () => {
  const { manager, state } = dealt();
  const card = bomb();
  state.playerHand.push(card);
  manager.synchronize(state);

  const card3D = manager.cards.get(card.id);
  assert.ok(card3D, 'bomb card has a Card3D');
  assert.equal(card3D.homeZone, 'player0Hand');
  assert.ok(manager.getCardsInZone('player0Hand').includes(card3D));
});

test('a spawned card is removed once it leaves the game; dealt cards are not', () => {
  const { manager, state } = dealt();
  const card = bomb();
  state.playerHand.push(card);
  manager.synchronize(state);

  state.playerHand.pop(); // bomb played: the rules drop it
  const dealtCard = state.opponentHand.pop(); // briefly absent from state, as some modes do
  manager.synchronize(state);

  assert.equal(manager.cards.has(card.id), false);
  assert.equal(manager.getCardsInZone('player0Hand').some(c => c.id === card.id), false);
  assert.ok(manager.cards.has(dealtCard.id), 'dealt cards are never despawned');
});

test('nothing is spawned before the first deal', () => {
  const manager = new Card3DManager(1280, 800, 2);
  manager.synchronize({ deck: { cards: [] }, field: [], playerHand: [bomb()], opponentHand: [], playerCaptured: [], opponentCaptured: [] });
  assert.equal(manager.cards.size, 0);
});
