import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Card3D } from '../src/utils/Card3D.js';
import { Card3DManager } from '../src/utils/Card3DManager.js';
import { LayoutManager } from '../src/utils/LayoutManager.js';
import { RENDER_LAYERS, LIFT, isRenderLayer } from '../src/utils/renderLayers.js';

const card = (id, month = 1) => new Card3D({ id, month, name: `card ${id}` });

/** Run a tween to completion in one step. */
function finishTween(card3D) {
  card3D.update(10);
}

function zoneLayers(playerCount) {
  const zones = ['drawnCard', 'opponentPlayedCard', 'field'];
  for (let p = 0; p < playerCount; p++) zones.push(`player${p}Hand`, `player${p}Trick`, `player${p}Teyaku`);
  return zones.map((zone) => [zone, LayoutManager.getZoneConfig(zone, 1280, 800, playerCount, true).renderLayer]);
}

test('every zone config uses a RENDER_LAYERS value, with the table below the hands', () => {
  for (const playerCount of [2, 3, 4]) {
    for (const [zone, layer] of zoneLayers(playerCount)) {
      assert.ok(isRenderLayer(layer), `${playerCount}p ${zone} layer ${layer}`);
      assert.ok(layer < RENDER_LAYERS.HOVER, `${zone} must draw below hovered and held cards`);
    }
  }
  assert.ok(RENDER_LAYERS.DECK < RENDER_LAYERS.HAND);
  assert.ok(RENDER_LAYERS.TRICK < RENDER_LAYERS.HAND);
  assert.ok(RENDER_LAYERS.FIELD < RENDER_LAYERS.HAND);
  assert.ok(RENDER_LAYERS.HAND < RENDER_LAYERS.HOVER);
  assert.ok(RENDER_LAYERS.HOVER < RENDER_LAYERS.HELD);
  assert.ok(RENDER_LAYERS.HELD < RENDER_LAYERS.ANIMATION);
});

test('setLayer rejects values that are not RENDER_LAYERS constants', () => {
  assert.throws(() => card(0).setLayer(4), /Unknown render layer/);
  assert.throws(() => card(0).setLayer(undefined), /Unknown render layer/);
});

test('a hand card keeps the hand layer after a tween lands (#174)', () => {
  const c = card(0);
  c.homeZone = 'player0Hand';
  c.setLayer(RENDER_LAYERS.HAND);
  c.tweenTo({ x: 10, y: 10, z: 0 }, 100);
  finishTween(c);
  assert.equal(c.renderLayer, RENDER_LAYERS.HAND);
});

test('a card in flight keeps the animation layer and takes its new zone layer on landing', () => {
  const c = card(0);
  c.homeZone = 'field';
  c.setLayer(RENDER_LAYERS.FIELD);
  c.tweenTo({ x: 10, y: 10 }, 100, 'linear', null, 0.5, null, true);
  assert.equal(c.renderLayer, RENDER_LAYERS.ANIMATION);

  c.homeZone = 'player0Trick';
  c.setLayer(RENDER_LAYERS.TRICK); // zone change mid-flight
  assert.equal(c.renderLayer, RENDER_LAYERS.ANIMATION);
  finishTween(c);
  assert.equal(c.renderLayer, RENDER_LAYERS.TRICK);
  assert.equal(c.isDisplayAnimating, false);
});

test('display zones stay on the animation layer between tweens', () => {
  const c = card(0);
  c.homeZone = 'drawnCard';
  c.setLayer(RENDER_LAYERS.DRAWN_CARD);
  c.liftToAnimationLayer();
  c.snapToHome();
  assert.equal(c.renderLayer, RENDER_LAYERS.ANIMATION);
});

test('snapping home (no-animation mode) settles a lifted card onto its zone layer', () => {
  const c = card(0);
  c.homeZone = 'player1Trick';
  c.setLayer(RENDER_LAYERS.TRICK);
  c.liftToAnimationLayer();
  c.snapToHome();
  assert.equal(c.renderLayer, RENDER_LAYERS.TRICK);
});

test('held and hovered cards draw above every zone, and drop back on release', () => {
  const c = card(0);
  c.homeZone = 'player0Hand';
  c.setLayer(RENDER_LAYERS.HAND);

  c.setHovered(true);
  assert.equal(c.getDrawLayer(), RENDER_LAYERS.HOVER);
  c.setHovered(false);

  c.isDragging = true;
  assert.equal(c.getDrawLayer(), RENDER_LAYERS.HELD);
  // A tween finishing while held (e.g. a cancelled drag's return) can't drop it
  c.tweenTo({ x: 0, y: 0, z: 0 }, 100);
  finishTween(c);
  assert.equal(c.getDrawLayer(), RENDER_LAYERS.HELD);

  c.isDragging = false;
  assert.equal(c.getDrawLayer(), RENDER_LAYERS.HAND);
});

test('only off-table cards cast a shadow: held, presented or travelling', () => {
  const c = card(0);
  c.homeZone = 'player0Hand';
  c.setLayer(RENDER_LAYERS.HAND);
  c.z = 4; // fan z offsets are draw order, not lift
  assert.equal(c.getLift(), 0, 'resting');
  c.setHovered(true);
  assert.equal(c.getLift(), 0, 'hovered cards stay on the table');
  c.isDragging = true;
  assert.equal(c.getLift(), LIFT.HELD);
  c.isDragging = false;
  c.setHovered(false);

  // Travelling to another zone: lifted until it lands, whatever its z
  c.homeZone = 'field';
  c.setLayer(RENDER_LAYERS.FIELD);
  c.beginTransit();
  c.tweenTo({ x: 10, y: 10, z: 0 }, 100);
  assert.equal(c.getLift(), LIFT.TRANSIT);
  finishTween(c);
  assert.equal(c.getLift(), 0, 'landed');

  // Presented drawn card: lifted while on display, even at rest with z 0
  c.homeZone = 'drawnCard';
  c.setLayer(RENDER_LAYERS.DRAWN_CARD);
  c.z = 0;
  assert.equal(c.getLift(), LIFT.PRESENTED);
  assert.ok(LIFT.HELD > LIFT.PRESENTED && LIFT.PRESENTED > LIFT.TRANSIT && LIFT.TRANSIT > 0);
});

test('a card moving between zones is in transit; a relayout within its zone is not', () => {
  const manager = managerWith();
  const a = card(0, 1);
  const b = card(1, 2);
  manager.cards.set(a.id, a);
  manager.cards.set(b.id, b);
  manager.assignToZone(a, 'player0Hand', false);
  manager.assignToZone(b, 'player0Hand', false);

  manager.moveCardToZone(a, 'field');
  manager.updateDirtyZones();
  assert.equal(a.inTransit, true, 'hand to field');
  assert.equal(b.inTransit, false, 'the hand card sliding over stays on the table');
  for (let i = 0; i < 200; i++) { a.update(0.016); b.update(0.016); }
  assert.equal(a.inTransit, false, 'landed');
});

test('field cards dealt by the opening toss are in transit until they land', () => {
  const manager = managerWith();
  const cards = [card(0, 1), card(1, 2)];
  for (const c of cards) {
    manager.cards.set(c.id, c);
    manager.assignToZone(c, 'field', false);
  }
  manager.applyTossAcrossAnimation();
  assert.ok(cards.every((c) => c.inTransit && c.getLift() >= LIFT.TRANSIT));
  for (let i = 0; i < 400; i++) cards.forEach((c) => c.update(0.016));
  assert.ok(cards.every((c) => !c.inTransit && c.getLift() === 0), 'landed');
});

test('a card that changes zone while already moving is in transit until it lands (#212)', () => {
  const manager = managerWith();
  const a = card(0, 1);
  manager.cards.set(a.id, a);
  manager.assignToZone(a, 'player0Hand', false);
  a.tweenTo({ x: a.x + 20, y: a.y }, 300); // still sliding in the hand

  manager.moveCardToZone(a, 'field');
  manager.updateDirtyZones();
  assert.equal(a.inTransit, true);
  assert.ok(a.getLift() >= LIFT.TRANSIT, 'casts the transit shadow');
  for (let i = 0; i < 200; i++) a.update(0.016);
  assert.equal(a.inTransit, false, 'landed');
});

test('flyTo (showcase and turn animations) is in transit until the card lands (#212)', () => {
  const c = card(0, 1);
  c.homeZone = 'player0Hand';
  c.setLayer(RENDER_LAYERS.HAND);
  c.flyTo({ x: 300, y: 200, z: 40, rotation: 1 }, 500, 'easeOutCubic');
  assert.equal(c.inTransit, true);
  assert.ok(c.getLift() >= LIFT.TRANSIT);
  finishTween(c);
  assert.equal(c.inTransit, false);
  assert.equal(c.getLift(), 0);
});

function managerWith(playerCount = 2) {
  const manager = new Card3DManager(1280, 800, playerCount);
  return manager;
}

test('a dragged hand card draws and hit-tests above field cards, after earlier drags (#174)', () => {
  const manager = managerWith();
  const hand = card(0, 1);
  const field = card(1, 1);
  for (const [c, zone] of [[hand, 'player0Hand'], [field, 'field']]) {
    manager.cards.set(c.id, c);
    manager.assignToZone(c, zone, false);
  }
  manager.renderQueueDirty = true;

  // An earlier drag and release: the return tween lands
  hand.tweenTo({ x: 0, y: 0, z: 0 }, 100);
  finishTween(hand);

  // Drag the hand card over the field card
  hand.isDragging = true;
  hand.x = field.x = 300;
  hand.y = field.y = 300;
  const box = { minX: 250, minY: 230, maxX: 350, maxY: 370 };
  hand.screenAABB = { ...box };
  field.screenAABB = { ...box };
  field.z = 99; // z can't beat the layer

  const order = manager.getVisibleCards();
  assert.equal(order[order.length - 1], hand);
  assert.equal(manager.getCardAtPosition(300, 300), hand);

  hand.isDragging = false;
  assert.equal(hand.getDrawLayer(), RENDER_LAYERS.HAND);
});
