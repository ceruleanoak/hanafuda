import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Card3DManager } from '../src/utils/Card3DManager.js';
import { LayoutManager, PILE_MAX_VISIBLE } from '../src/utils/LayoutManager.js';
import { HANAFUDA_DECK } from '../src/data/cards.js';

// Capture piles (#176): at most 3 visible cards, the last 3 captured, newest on top.

const trickZones = (playerCount) => Array.from({ length: playerCount }, (_, p) => `player${p}Trick`);
const key = (pos) => `${pos.x},${pos.y}`;

test('every trick zone uses the pile layout with 3 visible cards', () => {
  for (const playerCount of [2, 3, 4]) {
    for (const zone of trickZones(playerCount)) {
      const config = LayoutManager.getZoneConfig(zone, 1280, 800, playerCount, true);
      assert.equal(config.type, 'pile', `${playerCount}p ${zone}`);
      assert.equal(config.maxVisible, PILE_MAX_VISIBLE);
      assert.equal(PILE_MAX_VISIBLE, 3);
    }
  }
});

test('a pile shows only the last 3 captured, newest on top, at any size', () => {
  const layout = new LayoutManager();
  for (const playerCount of [2, 3, 4]) {
    for (const zone of trickZones(playerCount)) {
      // A small viewport too, so the scaled peek offset is covered
      for (const [w, h] of [[1280, 800], [600, 400]]) {
        const config = LayoutManager.getZoneConfig(zone, w, h, playerCount, true);
        for (const size of [0, 1, 2, 3, 4, 8, 20, 48]) {
          const cards = HANAFUDA_DECK.slice(0, size);
          const positions = layout.layout(cards, config);
          assert.equal(positions.length, size);
          if (size === 0) continue;

          const label = `${playerCount}p ${zone} ${w}x${h} size ${size}`;
          const visibleCount = Math.min(size, 3);
          const visible = positions.slice(size - visibleCount);
          const hidden = positions.slice(0, size - visibleCount);

          // Distinct spots: one per visible card, never a 4th
          const spots = new Set(positions.map(key));
          assert.equal(spots.size, visibleCount, label);

          // Hidden cards sit on the pile slot, under the oldest visible card
          for (const pos of hidden) {
            assert.equal(key(pos), key(visible[0]), label);
            assert.ok(pos.z < visible[0].z, `${label}: hidden card draws below the pile`);
          }

          // z rises with capture order, so the newest card is on top
          for (let i = 1; i < positions.length; i++) {
            assert.ok(positions[i].z > positions[i - 1].z, label);
          }
        }
      }
    }
  }
});

// Koi-Koi table as the 3D system sees it, with captures added in pairs
function table() {
  const manager = new Card3DManager(1280, 800, 2);
  const state = {
    deck: { cards: HANAFUDA_DECK.slice(20) },
    field: HANAFUDA_DECK.slice(0, 20),
    playerHand: [],
    opponentHand: [],
    playerCaptured: [],
    opponentCaptured: []
  };
  manager.initializeFromGameState(state, false); // no deal animation
  return { manager, state };
}

/** Capture `cards` from the field and report which pile cards started a tween. */
function capture(manager, state, cards) {
  const before = new Map([...manager.cards.values()].map(c => [c.id, c.animationMode]));
  for (const card of cards) {
    state.field.splice(state.field.indexOf(card), 1);
    state.playerCaptured.push(card);
  }
  manager.synchronize(state);
  const moved = [...manager.cards.values()]
    .filter(c => c.homeZone === 'player0Trick')
    .filter(c => c.animationMode === 'tween' && before.get(c.id) !== 'tween')
    .map(c => c.id);
  // Let every tween land before the next capture
  for (const c of manager.cards.values()) c.update(10);
  return new Set(moved);
}

function pileSpots(manager) {
  const config = LayoutManager.getZoneConfig('player0Trick', 1280, 800, 2, true);
  const { x, y } = config.position;
  const { x: dx, y: dy } = config.peekOffset;
  return [0, 1, 2].map(slot => key({ x: x + slot * dx, y: y + slot * dy }));
}

test('captures follow the pile table, one tween per card per capture', () => {
  const { manager, state } = table();
  const [A, B, C, D, E, F, G, H] = HANAFUDA_DECK.slice(0, 8);
  const [pile, middle, top] = pileSpots(manager);
  const at = (card) => key(manager.cards.get(card.id));

  // 1st pair: A / B / –
  let moved = capture(manager, state, [A, B]);
  assert.deepEqual([at(A), at(B)], [pile, middle]);
  assert.deepEqual(moved, new Set([A.id, B.id]));

  // 2nd pair: B / C / D, B slides 2→3, A is only covered
  moved = capture(manager, state, [C, D]);
  assert.deepEqual([at(A), at(B), at(C), at(D)], [pile, pile, middle, top]);
  assert.deepEqual(moved, new Set([B.id, C.id, D.id]));

  // 3rd pair: D / E / F, C 2→3 and D 1→3, B (already on the pile) never moves
  moved = capture(manager, state, [E, F]);
  assert.deepEqual([at(C), at(D), at(E), at(F)], [pile, pile, middle, top]);
  assert.deepEqual(moved, new Set([C.id, D.id, E.id, F.id]));

  // nth pair: same rule
  moved = capture(manager, state, [G, H]);
  assert.deepEqual([at(F), at(G), at(H)], [pile, middle, top]);
  assert.deepEqual(moved, new Set([E.id, F.id, G.id, H.id]));
});

test('after captures land, no hidden pile card draws above a peeking card', () => {
  const { manager, state } = table();
  const cards = HANAFUDA_DECK.slice(0, 12);
  for (let i = 0; i < cards.length; i += 2) capture(manager, state, cards.slice(i, i + 2));

  const order = manager.getVisibleCards()
    .filter(c => c.homeZone === 'player0Trick')
    .map(c => c.id);
  assert.deepEqual(order, cards.map(c => c.id), 'pile draws in capture order, newest last');
});

test('a 4-card capture lands the last 2 in the peeks and the rest on the pile', () => {
  const { manager, state } = table();
  const [A, B, C, D] = HANAFUDA_DECK.slice(0, 4);
  const [pile, middle, top] = pileSpots(manager);
  const at = (card) => key(manager.cards.get(card.id));

  capture(manager, state, [A, B, C, D]);
  assert.deepEqual([at(A), at(B), at(C), at(D)], [pile, pile, middle, top]);
});

test('a field card captured while still moving takes the capture flight, then one slide', () => {
  const { manager, state } = table();
  const [A, B, C, D, E, F] = HANAFUDA_DECK.slice(0, 6);
  const [pile, middle, top] = pileSpots(manager);
  const card = (c) => manager.cards.get(c.id);
  const at = (c) => key(card(c));

  capture(manager, state, [A, B]);
  // C and D are mid-tween on the field when they are captured
  card(C).tweenTo({ x: card(C).x + 5, y: card(C).y }, 300);
  card(D).tweenTo({ x: card(D).x + 5, y: card(D).y }, 300);
  for (const c of [C, D]) state.field.splice(state.field.indexOf(c), 1);
  state.playerCaptured.push(C, D);
  manager.synchronize(state);
  for (const c of [C, D]) {
    assert.ok(card(c).inTransit, 'capture flight, off the table');
    assert.equal(card(c).previousZone, null);
  }
  for (const c of manager.cards.values()) c.update(10);
  assert.deepEqual([at(B), at(C), at(D)], [pile, middle, top]);

  // The next capture only slides C and D within the pile, on the table
  capture(manager, state, [E, F]);
  for (const c of [C, D]) assert.equal(card(c).inTransit, false);
  assert.deepEqual([at(C), at(D), at(E), at(F)], [pile, pile, middle, top]);
});

test('a pile card still moving when the pile shifts again ends on its new spot', () => {
  const { manager, state } = table();
  const [A, B, C, D, E, F] = HANAFUDA_DECK.slice(0, 6);
  const [pile, middle, top] = pileSpots(manager);
  const at = (c) => key(manager.cards.get(c.id));

  capture(manager, state, [A, B]);
  // C,D captured, then E,F before anything lands
  for (const c of [C, D]) state.field.splice(state.field.indexOf(c), 1);
  state.playerCaptured.push(C, D);
  manager.synchronize(state);
  for (const c of manager.cards.values()) c.update(0.05);
  capture(manager, state, [E, F]);
  for (const c of manager.cards.values()) c.update(10);

  assert.deepEqual([at(A), at(B), at(C), at(D), at(E), at(F)], [pile, pile, pile, pile, middle, top]);
});
