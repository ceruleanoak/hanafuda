import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, MONTHS } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { KoiKoiShop } from '../src/game/KoiKoiShop.js';

const options = { get: () => undefined };
const ofMonth = (month) => HANAFUDA_DECK.filter(c => c.month === month);

// Player's turn with a January pair in hand and one January on the field
function atPlayerTurn(t, Mode = KoiKoi) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const game = new Mode(options);
  const [jan1, jan2, janField] = ofMonth(MONTHS.JANUARY);
  const [aug] = ofMonth(MONTHS.AUGUST);
  game.gameOver = false;
  game.currentPlayer = 'player';
  game.phase = 'select_hand';
  game.selectedCards = [];
  game.playerHand = [jan1, jan2, aug];
  game.field = [janField, ...ofMonth(MONTHS.DECEMBER).slice(0, 2)];
  game.drawPhase = () => { game.phase = 'drawing'; };
  return { game, jan1, jan2, janField };
}

// A browser double-click: click, click, dblclick
function doubleClick(game, card) {
  game.selectCard(card, 'player');
  game.selectCard(card, 'player');
  return game.autoMatchCard(card);
}

for (const Mode of [KoiKoi, KoiKoiShop]) {
  test(`${Mode.name}: double-clicking a hand card with a field match captures it (#199)`, (t) => {
    const { game, jan1, janField } = atPlayerTurn(t, Mode);
    assert.equal(doubleClick(game, jan1), true);
    assert.equal(game.playerHand.some(c => c.id === jan1.id), false);
    assert.equal(game.field.some(c => c.id === janField.id), false);
    assert.equal(game.phase, 'drawing');
    assert.deepEqual(game.selectedCards, []);
  });
}

test('auto-match still refuses when a different hand card is selected', (t) => {
  const { game, jan1, jan2 } = atPlayerTurn(t);
  game.selectCard(jan1, 'player');
  assert.equal(game.autoMatchCard(jan2), false);
  assert.equal(game.playerHand.length, 3);
});

test('auto-match is refused outside the player\'s hand-selection phases', (t) => {
  const { game, jan1 } = atPlayerTurn(t);
  game.phase = 'select_drawn_match';
  game.selectedCards = [{ id: jan1.id, owner: 'player' }];
  assert.equal(game.autoMatchCard(jan1), false);
});

test('the double-click handler only calls autoMatchCard on games that offer it', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const handler = src.slice(src.indexOf('handleDoubleClick(event)'), src.indexOf('handleMouseMove(event)'));
  assert.match(handler, /typeof this\.game\.autoMatchCard === 'function'/);
});
