import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, MONTHS } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { CardInput } from '../src/ui/CardInput.js';
import { getMode } from '../src/modes/registry.js';

const options = { get: () => undefined };
const ofMonth = (month) => HANAFUDA_DECK.filter(c => c.month === month);

const HAND_Y = 700;   // inside the player hand zone (display height 800)
const FIELD_Y = 300;
const TABLE = { x: 1100, y: 420 }; // open table, away from field cards and the hand

/** Minimal Card3D: position, zone, scale, hover and tween calls. */
function fakeCard3D(cardData, homeZone, x, y) {
  return {
    cardData, homeZone, x, y, z: 0,
    homePosition: { x, y, z: 0 },
    baseScale: 1, targetScale: 1, hoverScale: 1.15,
    isDragging: false, hovered: false, tweens: [],
    getScale() { return this.targetScale; },
    setHovered(h) { this.hovered = h; },
    tweenTo(target) { this.tweens.push(target); Object.assign(this, target); }
  };
}

/** A Koi-Koi player turn: January pair + August in hand, one January on the field. */
function setup(t, { modeId = 'koikoi', game } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const [jan1, jan2, janField] = ofMonth(MONTHS.JANUARY);
  const [aug] = ofMonth(MONTHS.AUGUST);
  const dec = ofMonth(MONTHS.DECEMBER).slice(0, 2);

  if (!game) {
    game = new KoiKoi(options);
    game.gameOver = false;
    game.currentPlayer = 'player';
    game.phase = 'select_hand';
    game.selectedCards = [];
    game.playerHand = [jan1, jan2, aug];
    game.field = [janField, ...dec];
    game.drawPhase = () => { game.phase = 'drawing'; };
  }

  const cards = new Map();
  [jan1, jan2, aug].forEach((c, i) => cards.set(c.id, fakeCard3D(c, 'player0Hand', 200 + i * 120, HAND_Y)));
  [janField, ...dec].forEach((c, i) => cards.set(c.id, fakeCard3D(c, 'field', 200 + i * 150, FIELD_Y)));
  const card3DManager = {
    cards,
    getCardAtPosition: (x, y) => [...cards.values()].find(c => c.x === x && c.y === y) ?? null
  };

  let changes = 0;
  let input;
  input = new CardInput({
    canvas: { addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) },
    card3DManager,
    renderer: {
      displayWidth: 1280,
      displayHeight: 800,
      cardRenderer: { getCardDimensions: () => ({ width: 100, height: 140 }) }
    },
    getGame: () => game,
    getMode: () => getMode(modeId),
    // main.js's updateUI calls syncSelection
    onChange: () => { changes++; input.syncSelection(game.getState()); },
    showStatus: () => {}
  });

  const at = (card) => ({ clientX: cards.get(card.id).x, clientY: cards.get(card.id).y });
  const click = (card) => { input.handleMouseDown(at(card)); input.handleMouseUp(at(card)); };
  const drag = (card, to) => {
    const from = at(card);
    input.handleMouseDown(from);
    input.handleMouseMove({ clientX: from.clientX + 10, clientY: from.clientY - 10 });
    input.handleMouseMove(to);
    input.handleMouseUp(to);
  };

  return { game, input, cards, jan1, jan2, aug, janField, at, click, drag, changes: () => changes };
}

const inHand = (game, card) => game.playerHand.some(c => c.id === card.id);
const onField = (game, card) => game.field.some(c => c.id === card.id);

test('click a hand card, then its field match: capture', (t) => {
  const { game, input, cards, jan1, janField, click } = setup(t);
  click(jan1);
  assert.equal(game.phase, 'select_field');
  assert.equal(input.selectedCard3D, cards.get(jan1.id));
  assert.equal(cards.get(jan1.id).z, 30, 'selected card stays raised');

  click(janField);
  assert.equal(inHand(game, jan1), false);
  assert.equal(onField(game, janField), false);
  assert.equal(input.selectedCard3D, null);
});

test('a field card press before any hand card is chosen does nothing', (t) => {
  const { game, janField, click } = setup(t);
  click(janField);
  assert.equal(game.phase, 'select_hand');
  assert.equal(onField(game, janField), true);
});

test('drag a hand card onto its field match: capture', (t) => {
  const { game, input, jan1, janField, drag, at } = setup(t);
  drag(jan1, at(janField));
  assert.equal(inHand(game, jan1), false);
  assert.equal(onField(game, janField), false);
  assert.equal(input.draggedCard3D, null);
  assert.equal(input.isDragging, false);
});

test('the drop target grows while the dragged card overlaps it, and shrinks back', (t) => {
  const { input, cards, jan1, janField, at } = setup(t);
  input.handleMouseDown(at(jan1));
  input.handleMouseMove({ clientX: at(janField).clientX + 30, clientY: at(janField).clientY + 20 });
  assert.equal(input.dropTargetCard3D, cards.get(janField.id));
  assert.equal(cards.get(janField.id).targetScale, 1.2);

  input.handleMouseMove({ clientX: TABLE.x, clientY: TABLE.y });
  assert.equal(input.dropTargetCard3D, null);
  assert.equal(cards.get(janField.id).targetScale, 1);
});

test('drag a card with no match onto the open table: it is placed on the field', (t) => {
  const { game, aug, drag } = setup(t);
  drag(aug, { clientX: TABLE.x, clientY: TABLE.y });
  assert.equal(inHand(game, aug), false);
  assert.equal(onField(game, aug), true);
});

test('drag a card that has a match onto the open table: it goes back home', (t) => {
  const { game, cards, jan1, drag } = setup(t);
  drag(jan1, { clientX: TABLE.x, clientY: TABLE.y });
  assert.equal(inHand(game, jan1), true);
  assert.equal(game.phase, 'select_hand');
  const card = cards.get(jan1.id);
  assert.deepEqual(card.tweens.at(-1), { x: card.homePosition.x, y: card.homePosition.y, z: 0 });
  assert.equal(card.isDragging, false);
});

test('drag released back over the hand: it goes back home, nothing played', (t) => {
  const { game, cards, aug, drag } = setup(t);
  drag(aug, { clientX: 900, clientY: HAND_Y });
  assert.equal(inHand(game, aug), true);
  assert.equal(cards.get(aug.id).tweens.length, 1);
});

test('leaving the canvas mid-drag cancels the drag', (t) => {
  const { input, cards, aug, at } = setup(t);
  input.handleMouseDown(at(aug));
  input.handleMouseMove({ clientX: TABLE.x, clientY: TABLE.y });
  input.handleMouseLeave();
  assert.equal(input.draggedCard3D, null);
  assert.equal(cards.get(aug.id).x, cards.get(aug.id).homePosition.x);
  assert.equal(input.hoverX, -1);
});

test('hover lifts hand cards only, and not while another hand card is selected', (t) => {
  const { input, cards, jan1, jan2, janField, at, click } = setup(t);
  input.handleMouseMove(at(janField));
  input.update(0);
  assert.equal(input.hoveredCard3D, null, 'field cards are not hovered');

  input.handleMouseMove(at(jan2));
  input.update(0);
  assert.equal(input.hoveredCard3D, cards.get(jan2.id));

  click(jan1);
  input.handleMouseMove(at(jan2));
  input.update(0);
  assert.equal(input.hoveredCard3D, null);
  assert.equal(cards.get(jan2.id).hovered, false);
});

test('syncSelection drops the raised card once the phase leaves select_field', (t) => {
  const { game, input, cards, jan1, click } = setup(t);
  click(jan1);
  game.phase = 'opponent_turn';
  input.syncSelection(game.getState());
  assert.equal(input.selectedCard3D, null);
  assert.equal(cards.get(jan1.id).z, 0);
});

test('double-click auto-matches in Koi-Koi (autoMatch)', (t) => {
  const { game, input, jan1, janField, at, click } = setup(t);
  click(jan1);
  click(jan1);
  input.handleDoubleClick(at(jan1));
  assert.equal(inHand(game, jan1), false);
  assert.equal(onField(game, janField), false);
});

test('double-click does nothing in a mode whose descriptor says none (Sakura)', (t) => {
  const calls = [];
  const game = {
    getState: () => ({ phase: 'select_hand', field: [] }),
    autoMatchCard: () => calls.push('autoMatchCard'),
    selectCard: () => calls.push('selectCard'),
    placeCardOnField: () => calls.push('placeCardOnField')
  };
  const { input, aug, at } = setup(t, { modeId: 'sakura', game });
  input.handleDoubleClick(at(aug));
  assert.deepEqual(calls, []);
});

test('double-click places an unmatched hand card (Hachi-Hachi, placeUnmatched)', (t) => {
  const calls = [];
  let phase = 'select_hand';
  const game = {
    getState: () => ({ phase, field: [], drawnCardMatches: [] }),
    selectCard: (card, owner) => { calls.push(['selectCard', card.id, owner]); phase = 'select_field'; return true; },
    placeCardOnField: (card) => { calls.push(['placeCardOnField', card.id]); return true; }
  };
  const { input, aug, at, changes } = setup(t, { modeId: 'hachihachi', game });
  input.handleDoubleClick(at(aug));
  assert.deepEqual(calls, [['selectCard', aug.id, 'player'], ['placeCardOnField', aug.id]]);
  assert.equal(changes(), 1);
});

test('the flip style sends presses to the game as card clicks (Match)', (t) => {
  const clicked = [];
  const game = {
    getState: () => ({ flippedCards: [] }),
    handleCardClick: (id) => { clicked.push(id); return true; }
  };
  const { input, cards, aug, at } = setup(t, { modeId: 'match', game });
  input.handleMouseDown(at(aug));
  assert.deepEqual(clicked, [aug.id]);
  assert.deepEqual(cards.get(aug.id).tweens.at(-1), { faceUp: 1 });
  assert.equal(input.draggedCard3D, null, 'flip presses never start a drag');
});
