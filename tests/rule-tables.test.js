import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, CARD_TYPES } from '../src/data/cards.js';
import { CARD_VALUE_TABLES, cardValue } from '../src/data/cardValues.js';
import { SakuraYaku, SAKURA_YAKU_TABLE, SAKURA_YAKU_PENALTY } from '../src/game/SakuraYaku.js';
import { Dekiyaku, DEKIYAKU_TABLE, DEKIYAKU_POINTS } from '../src/game/Dekiyaku.js';

const cardsById = (ids) => ids.map(id => HANAFUDA_DECK.find(c => c.id === id));
const deckTotal = (ruleSet) => HANAFUDA_DECK.reduce((sum, c) => sum + cardValue(c, ruleSet), 0);

test('standard values match the per-card points in cards.js', () => {
  for (const card of HANAFUDA_DECK) {
    assert.equal(cardValue(card), card.points, card.name);
  }
});

test('Hachi-Hachi deck totals 264 points: three shares of the 88 par', () => {
  assert.equal(deckTotal('hachihachi'), 264);
});

test('Sakura values: ribbons 10, animals 5, chaff 0', () => {
  const t = CARD_VALUE_TABLES.sakura;
  assert.deepEqual([t[CARD_TYPES.BRIGHT], t[CARD_TYPES.RIBBON], t[CARD_TYPES.ANIMAL], t[CARD_TYPES.CHAFF]], [20, 10, 5, 0]);
  assert.equal(cardValue({ type: 'unknown' }, 'sakura'), 0);
});

test('every Sakura yaku in the table is detected from its listed cards', () => {
  const checker = new SakuraYaku();
  for (const yaku of SAKURA_YAKU_TABLE) {
    const found = checker.detectYaku(cardsById(yaku.cards));
    const match = found.find(y => y.name === yaku.name);
    assert.ok(match, `${yaku.name} not detected from ${yaku.cards}`);
    assert.equal(match.penalty, yaku.penalty);
    assert.equal(match.displayName, yaku.displayName);
    assert.deepEqual(match.cards.map(c => c.id).sort((a, b) => a - b), [...yaku.cards].sort((a, b) => a - b), yaku.name);
  }
});

test('every dekiyaku in the table scores its listed value from its listed cards', () => {
  for (const entry of DEKIYAKU_TABLE) {
    const found = Dekiyaku.detectDekiyaku(cardsById(entry.cards));
    const match = found.find(d => d.name.startsWith(entry.name));
    assert.ok(match, `${entry.name} not detected from ${entry.cards}`);
    const expected = typeof entry.points === 'number'
      ? entry.points
      : (entry.cards.length / 2) * DEKIYAKU_POINTS.ANIMAL_PAIR; // Animal Pairs: value per pair
    assert.equal(match.value, expected, entry.name);
  }
});

// Pin the rule numbers themselves: the tests above compare tables to the
// engine, which read the same constants, so a wrong edit would pass them.
test('rule values are the agreed ones (change only with a rules issue)', () => {
  assert.deepEqual({ ...DEKIYAKU_POINTS }, {
    FIVE_BRIGHTS: 12, FOUR_BRIGHTS: 10, THREE_BRIGHTS: 8, SEVEN_RIBBONS: 10,
    POETRY_RIBBONS: 5, BLUE_RIBBONS: 7, BOAR_DEER_BUTTERFLY: 7, ANIMAL_PAIR: 1
  });
  assert.equal(SAKURA_YAKU_PENALTY, 50);
});

test('Sakura yaku value sums each yaku penalty (used as the bonus when both players score)', () => {
  const checker = new SakuraYaku();
  const yaku = checker.detectYaku(cardsById([9, 29, 33, 2, 6, 10]));
  assert.equal(yaku.length, 2);
  assert.equal(checker.calculatePenalty(yaku), 2 * SAKURA_YAKU_PENALTY);
});

test('#181: Hachi-Hachi brights dekiyaku rise with each bright (Five > Four > Three)', () => {
  assert.equal(DEKIYAKU_POINTS.FOUR_BRIGHTS, 10);
  assert.ok(DEKIYAKU_POINTS.FIVE_BRIGHTS > DEKIYAKU_POINTS.FOUR_BRIGHTS);
  assert.ok(DEKIYAKU_POINTS.FOUR_BRIGHTS > DEKIYAKU_POINTS.THREE_BRIGHTS);
});
