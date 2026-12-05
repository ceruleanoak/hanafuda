import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, MONTHS } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { KoiKoiShop } from '../src/game/KoiKoiShop.js';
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
  const click = (card) => { input.handlePointerDown(at(card)); input.handlePointerUp(at(card)); };
  const drag = (card, to) => {
    const from = at(card);
    input.handlePointerDown(from);
    input.handlePointerMove({ clientX: from.clientX + 10, clientY: from.clientY - 10 });
    input.handlePointerMove(to);
    input.handlePointerUp(to);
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
  input.handlePointerDown(at(jan1));
  input.handlePointerMove({ clientX: at(janField).clientX + 30, clientY: at(janField).clientY + 20 });
  assert.equal(input.dropTargetCard3D, cards.get(janField.id));
  assert.equal(cards.get(janField.id).targetScale, 1.2);

  input.handlePointerMove({ clientX: TABLE.x, clientY: TABLE.y });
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
  input.handlePointerDown(at(aug));
  input.handlePointerMove({ clientX: TABLE.x, clientY: TABLE.y });
  input.handlePointerLeave();
  assert.equal(input.draggedCard3D, null);
  assert.equal(cards.get(aug.id).x, cards.get(aug.id).homePosition.x);
  assert.equal(input.hoverX, -1);
});

test('hover lifts hand cards only, and not while another hand card is selected', (t) => {
  const { input, cards, jan1, jan2, janField, at, click } = setup(t);
  input.handlePointerMove(at(janField));
  input.update(0);
  assert.equal(input.hoveredCard3D, null, 'field cards are not hovered');

  input.handlePointerMove(at(jan2));
  input.update(0);
  assert.equal(input.hoveredCard3D, cards.get(jan2.id));

  click(jan1);
  input.handlePointerMove(at(jan2));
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
  input.handlePointerDown(at(aug));
  assert.deepEqual(clicked, [aug.id]);
  assert.deepEqual(cards.get(aug.id).tweens.at(-1), { faceUp: 1 });
  assert.equal(input.draggedCard3D, null, 'flip presses never start a drag');
});

// ---------------------------------------------------------------- #162 fixes

test('#206: a plain click never puts the card on the held layer', (t) => {
  const { input, cards, aug, at } = setup(t);
  input.handlePointerDown(at(aug));
  assert.equal(cards.get(aug.id).isDragging, false, 'not held before the threshold');
  input.handlePointerMove({ clientX: at(aug).clientX + 10, clientY: at(aug).clientY - 10 });
  assert.equal(cards.get(aug.id).isDragging, true, 'held once it is a drag');
  input.handlePointerLeave();
  assert.equal(cards.get(aug.id).isDragging, false);
});

test('#206: a press that leaves the canvas before dragging is cancelled', (t) => {
  const { game, input, aug, at } = setup(t);
  input.handlePointerDown(at(aug));
  input.handlePointerLeave();
  assert.equal(input.draggedCard3D, null);
  input.handlePointerUp(at(aug)); // the next release is not a click on it
  assert.equal(game.phase, 'select_hand');
});

test('#206: a drag released outside the board goes back home', (t) => {
  const { game, input, cards, aug, at } = setup(t);
  input.handlePointerDown(at(aug));
  input.handlePointerMove({ clientX: TABLE.x, clientY: TABLE.y });
  input.handlePointerUp({ clientX: 1400, clientY: TABLE.y });
  assert.equal(inHand(game, aug), true);
  assert.equal(cards.get(aug.id).x, cards.get(aug.id).homePosition.x);
});

test('a press captures the pointer so its release still arrives', (t) => {
  const { input, aug, at } = setup(t);
  const captured = [];
  input.canvas.setPointerCapture = (id) => captured.push(id);
  input.handlePointerDown({ ...at(aug), pointerId: 7 });
  assert.deepEqual(captured, [7]);
});

test('BUG-07: click a hand card, then drag it onto its match: capture', (t) => {
  const { game, input, jan1, janField, click, drag, at } = setup(t);
  click(jan1);
  assert.equal(game.phase, 'select_field');
  drag(jan1, at(janField));
  assert.equal(inHand(game, jan1), false);
  assert.equal(onField(game, janField), false);
  assert.equal(input.selectedCard3D, null);
});

test('BUG-07: click an unmatched card, then drag it to the table: placed once', (t) => {
  const { game, aug, click, drag } = setup(t);
  click(aug);
  drag(aug, { clientX: TABLE.x, clientY: TABLE.y });
  assert.equal(inHand(game, aug), false);
  assert.equal(game.field.filter(c => c.id === aug.id).length, 1);
});

test('BUG-07: a drop the game refuses sends the card home instead of stranding it', (t) => {
  const { game, cards, jan1, janField, drag, at } = setup(t);
  game.selectCard = () => false;
  drag(jan1, at(janField));
  const card = cards.get(jan1.id);
  assert.equal(card.x, card.homePosition.x);
  assert.equal(card.y, card.homePosition.y);
  assert.equal(card.isDragging, false);
});

test('a touch release clears the hover point (a finger has no hover)', (t) => {
  const { input, aug, at } = setup(t);
  input.handlePointerMove(at(aug));
  input.handlePointerUp({ ...at(aug), pointerType: 'touch' });
  assert.equal(input.hoverX, -1);
});

test('the gaji card pulses during gaji_selection and stops when the phase ends', (t) => {
  let state = { phase: 'gaji_selection', selectedCards: [] };
  const game = { getState: () => state };
  const { input, cards, aug } = setup(t, { modeId: 'sakura', game });
  state = { phase: 'gaji_selection', selectedCards: [{ id: aug.id }] };
  input.syncSelection(state);
  const card = cards.get(aug.id);
  t.mock.timers.tick(500);
  assert.equal(card.targetScale, card.baseScale * card.hoverScale);
  t.mock.timers.tick(500);
  assert.equal(card.targetScale, card.baseScale);
  t.mock.timers.tick(500);
  state = { phase: 'opponent_turn', selectedCards: [] };
  input.syncSelection(state);
  assert.equal(input.gajiPulseCard3D, null);
  assert.equal(card.targetScale, card.baseScale);
});

test('switching from Sakura mid-gaji to Match stops the pulse', (t) => {
  let modeId = 'sakura';
  let state = { phase: 'gaji_selection', selectedCards: [] };
  const game = { getState: () => ({ ...state, flippedCards: [] }) };
  const { input, cards, aug } = setup(t, { modeId: 'sakura', game });
  input.getMode = () => getMode(modeId);
  state = { phase: 'gaji_selection', selectedCards: [{ id: aug.id }] };
  input.syncSelection(state);
  assert.equal(input.gajiPulseCard3D, cards.get(aug.id));
  modeId = 'match';
  input.update(0);
  assert.equal(input.gajiPulseCard3D, null);
  assert.equal(input.gajiPulseInterval, null);
});

test('a second finger can neither take over nor strand a card being dragged', (t) => {
  const { game, input, cards, aug, jan1, at } = setup(t);
  const finger1 = (p) => ({ ...p, pointerId: 1, pointerType: 'touch' });
  const finger2 = (p) => ({ ...p, pointerId: 2, pointerType: 'touch' });
  input.handlePointerDown(finger1(at(aug)));
  input.handlePointerMove(finger1({ clientX: TABLE.x, clientY: TABLE.y }));

  input.handlePointerDown(finger2(at(jan1)));
  assert.equal(input.draggedCard3D, cards.get(aug.id), 'the first press keeps its card');
  input.handlePointerMove(finger2({ clientX: 50, clientY: 50 }));
  assert.equal(cards.get(aug.id).x, TABLE.x, 'moves from another pointer are ignored');
  input.handlePointerUp(finger2(at(jan1)));
  assert.equal(game.phase, 'select_hand', 'the second tap selected nothing');

  input.handlePointerUp(finger1({ clientX: TABLE.x, clientY: TABLE.y }));
  assert.equal(onField(game, aug), true, 'the first drag completes');
  assert.equal(cards.get(aug.id).isDragging, false);
  assert.equal(input.draggedCard3D, null);
});

test('a bomb card dragged to the table is passed, not sent home', (t) => {
  const { game, input, cards, at, drag } = setup(t);
  const bomb = game.createBombCard();
  game.playerHand.push(bomb);
  cards.set(bomb.id, fakeCard3D(bomb, 'player0Hand', 560, HAND_Y));
  drag(bomb, { clientX: TABLE.x, clientY: TABLE.y });
  assert.equal(inHand(game, bomb), false);
  assert.equal(game.phase, 'drawing');
  assert.equal(cards.get(bomb.id).tweens.length, 0, 'no return tween for a played card');
  assert.equal(input.draggedCard3D, null);
});

test('Shop: a card dragged to the table is placed and counted, not sent home', (t) => {
  const [jan1, jan2, janField] = ofMonth(MONTHS.JANUARY);
  const [aug] = ofMonth(MONTHS.AUGUST);
  const game = new KoiKoiShop(options);
  game.gameOver = false;
  game.currentPlayer = 'player';
  game.phase = 'select_hand';
  game.selectedCards = [];
  game.playerHand = [jan1, jan2, aug];
  game.field = [janField, ...ofMonth(MONTHS.DECEMBER).slice(0, 2)];
  game.drawPhase = () => { game.phase = 'drawing'; };
  const { cards, drag } = setup(t, { modeId: 'shop', game });
  drag(aug, { clientX: TABLE.x, clientY: TABLE.y });
  assert.equal(onField(game, aug), true);
  assert.equal(game.playerFieldDiscards, 1);
  assert.equal(cards.get(aug.id).tweens.length, 0, 'no return tween after a successful place');
});
