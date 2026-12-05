import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, MONTHS } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { formatMessage } from '../src/data/copy.js';

// Call the prompt builder against a minimal game state, without starting a game loop
const promptFor = (handCard, field) => {
  const ctx = {
    field,
    cardsMatch: KoiKoi.prototype.cardsMatch,
    isBombCard: KoiKoi.prototype.isBombCard
  };
  return formatMessage(...KoiKoi.prototype.handSelectionMessage.call(ctx, handCard)).text;
};

const april = HANAFUDA_DECK.filter(c => c.month === MONTHS.APRIL);
const otherField = HANAFUDA_DECK.filter(c => c.month === MONTHS.DECEMBER).slice(0, 2);

test('no match: only offers placing the card', () => {
  const prompt = promptFor(april[0], otherField);
  assert.match(prompt, /No April cards/);
  assert.match(prompt, /click again/);
});

test('one or more matches: never offers placing the card', () => {
  for (const count of [1, 2, 3]) {
    const prompt = promptFor(april[0], [...otherField, ...april.slice(1, 1 + count)]);
    assert.doesNotMatch(prompt, /click again/, `count ${count}`);
    assert.match(prompt, /April/);
  }
});

test('prompt text differs for 1, 2 and 3 matches', () => {
  const prompts = [1, 2, 3].map(n => promptFor(april[0], april.slice(1, 1 + n)));
  assert.equal(new Set(prompts).size, 3);
  assert.match(prompts[1], /choose which/i);
  assert.match(prompts[2], /all four/i);
});
