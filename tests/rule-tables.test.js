import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, CARD_TYPES } from '../src/data/cards.js';
import { CARD_VALUE_TABLES, cardValue } from '../src/data/cardValues.js';
import { SakuraYaku, SAKURA_YAKU_TABLE } from '../src/game/SakuraYaku.js';
import { Dekiyaku, DEKIYAKU_TABLE } from '../src/game/Dekiyaku.js';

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
  }
});

test('every dekiyaku in the table scores its listed value from its listed cards', () => {
  for (const entry of DEKIYAKU_TABLE) {
    const found = Dekiyaku.detectDekiyaku(cardsById(entry.cards));
    const match = found.find(d => d.name.startsWith(entry.name));
    assert.ok(match, `${entry.name} not detected from ${entry.cards}`);
    if (typeof entry.points === 'number') {
      assert.equal(match.value, entry.points, entry.name);
    }
  }
});
