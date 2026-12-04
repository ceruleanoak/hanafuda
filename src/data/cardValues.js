/**
 * Card point values by card type, per rule set. The single source for every
 * mode that counts card points (A4 in docs/architecture.md).
 */
import { CARD_TYPES } from './cards.js';

// Koi-Koi and Hachi-Hachi: the traditional 20 / 10 / 5 / 1
const STANDARD = Object.freeze({
  [CARD_TYPES.BRIGHT]: 20,
  [CARD_TYPES.ANIMAL]: 10,
  [CARD_TYPES.RIBBON]: 5,
  [CARD_TYPES.CHAFF]: 1
});

export const CARD_VALUE_TABLES = Object.freeze({
  standard: STANDARD,
  hachihachi: STANDARD,
  // Sakura (Hawaiian): ribbons and animals swap ranks, chaff is worthless
  sakura: Object.freeze({
    [CARD_TYPES.BRIGHT]: 20,
    [CARD_TYPES.RIBBON]: 10,
    [CARD_TYPES.ANIMAL]: 5,
    [CARD_TYPES.CHAFF]: 0
  })
});

/** Point value of a card under a rule set ('standard' | 'sakura' | 'hachihachi'). */
export function cardValue(card, ruleSet = 'standard') {
  return CARD_VALUE_TABLES[ruleSet]?.[card.type] ?? 0;
}
