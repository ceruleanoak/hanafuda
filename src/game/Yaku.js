/**
 * Yaku - Scoring combinations in Koi-Koi
 */

import { HANAFUDA_DECK, CARD_TYPES, MONTHS } from '../data/cards.js';

/**
 * Koi-Koi yaku point values - single source of truth for scoring,
 * the Trick List and AI valuation.
 * Ladder yaku (Ribbons/Animals/Chaff) score BASE at the minimum count, +1 per extra card.
 */
export const YAKU_POINTS = {
  FIVE_BRIGHTS: 10,
  FOUR_BRIGHTS: 8,
  RAINY_FOUR_BRIGHTS: 7,
  THREE_BRIGHTS: 6,
  POETRY_RIBBONS: 5,
  BLUE_RIBBONS: 5,
  BOAR_DEER_BUTTERFLY: 5,
  RIBBONS_BASE: 1,
  ANIMALS_BASE: 1,
  CHAFF_BASE: 1,
  VIEWING_SAKE: 3,
  MOON_VIEWING_SAKE: 3
};

export const YAKU_MIN_CARDS = { RIBBONS: 5, ANIMALS: 5, CHAFF: 10 };

/**
 * Card predicates shared by scoring, progress tracking and the Trick List.
 */
export const YAKU_CARD_RULES = {
  isBright: c => c.type === CARD_TYPES.BRIGHT,
  isRainMan: c => c.type === CARD_TYPES.BRIGHT && c.month === MONTHS.NOVEMBER,
  isNonRainBright: c => c.type === CARD_TYPES.BRIGHT && c.month !== MONTHS.NOVEMBER,
  isPoetryRibbon: c => c.type === CARD_TYPES.RIBBON && c.ribbonColor === 'red' &&
    [MONTHS.JANUARY, MONTHS.FEBRUARY, MONTHS.MARCH].includes(c.month),
  isBlueRibbon: c => c.type === CARD_TYPES.RIBBON && c.ribbonColor === 'blue',
  isRibbon: c => c.type === CARD_TYPES.RIBBON,
  isAnimal: c => c.type === CARD_TYPES.ANIMAL,
  isChaff: c => c.type === CARD_TYPES.CHAFF,
  isBoar: c => c.type === CARD_TYPES.ANIMAL && c.month === MONTHS.JULY,
  isDeer: c => c.type === CARD_TYPES.ANIMAL && c.month === MONTHS.OCTOBER,
  isButterflies: c => c.type === CARD_TYPES.ANIMAL && c.month === MONTHS.JUNE,
  isCurtain: c => c.type === CARD_TYPES.BRIGHT && c.month === MONTHS.MARCH,
  isMoon: c => c.type === CARD_TYPES.BRIGHT && c.month === MONTHS.AUGUST,
  isSakeCup: c => c.type === CARD_TYPES.ANIMAL && c.month === MONTHS.SEPTEMBER
};

const R = YAKU_CARD_RULES;
const P = YAKU_POINTS;

/**
 * Display table for the Trick List. `eligible` selects the cards shown from HANAFUDA_DECK.
 */
export const KOIKOI_YAKU_TABLE = [
  { name: 'Five Brights', points: P.FIVE_BRIGHTS, type: 'brights',
    description: 'All 5 brights: Crane + Curtain + Moon + Rain Man + Phoenix', eligible: R.isBright },
  { name: 'Four Brights', points: P.FOUR_BRIGHTS, type: 'brights',
    description: 'Crane + Curtain + Moon + Phoenix (no Rain Man)', eligible: R.isNonRainBright },
  { name: 'Rainy Four Brights', points: P.RAINY_FOUR_BRIGHTS, type: 'brights',
    description: 'Rain Man + any 3 of: Crane, Curtain, Moon, Phoenix', eligible: R.isBright },
  { name: 'Three Brights', points: P.THREE_BRIGHTS, type: 'brights',
    description: 'Any 3 of: Crane, Curtain, Moon, Phoenix (Rain Man does not count)', eligible: R.isNonRainBright },
  { name: 'Poetry Ribbons', points: P.POETRY_RIBBONS, type: 'ribbons',
    description: `Red poetry ribbons: Jan + Feb + Mar. With Blue Ribbons too: ${P.POETRY_RIBBONS + P.BLUE_RIBBONS}`,
    eligible: R.isPoetryRibbon },
  { name: 'Blue Ribbons', points: P.BLUE_RIBBONS, type: 'ribbons',
    description: `Blue ribbons: Jun + Sep + Oct. With Poetry Ribbons too: ${P.POETRY_RIBBONS + P.BLUE_RIBBONS}`,
    eligible: R.isBlueRibbon },
  { name: 'Boar-Deer-Butterfly', points: P.BOAR_DEER_BUTTERFLY, type: 'animals',
    description: 'Boar + Deer + Butterflies',
    eligible: c => R.isBoar(c) || R.isDeer(c) || R.isButterflies(c) },
  { name: `Ribbons (${YAKU_MIN_CARDS.RIBBONS}+)`, points: `${P.RIBBONS_BASE}+`, type: 'ribbons',
    description: `Any ${YAKU_MIN_CARDS.RIBBONS} ribbons: ${P.RIBBONS_BASE} pt, +1 per extra ribbon`, eligible: R.isRibbon },
  { name: `Animals (${YAKU_MIN_CARDS.ANIMALS}+)`, points: `${P.ANIMALS_BASE}+`, type: 'animals',
    description: `Any ${YAKU_MIN_CARDS.ANIMALS} animals: ${P.ANIMALS_BASE} pt, +1 per extra animal`, eligible: R.isAnimal },
  { name: 'Viewing Sake', points: P.VIEWING_SAKE, type: 'special',
    description: 'Sake Cup + Curtain', eligible: c => R.isSakeCup(c) || R.isCurtain(c) },
  { name: 'Moon Viewing Sake', points: P.MOON_VIEWING_SAKE, type: 'special',
    description: 'Sake Cup + Moon', eligible: c => R.isSakeCup(c) || R.isMoon(c) },
  { name: `Chaff (${YAKU_MIN_CARDS.CHAFF}+)`, points: `${P.CHAFF_BASE}+`, type: 'chaff',
    description: `Any ${YAKU_MIN_CARDS.CHAFF} chaff: ${P.CHAFF_BASE} pt, +1 per extra chaff`, eligible: R.isChaff }
];

export class Yaku {
  /**
   * Check all possible yaku in a collection of cards
   * @param {Array} cards - Array of captured cards
   * @param {GameOptions} gameOptions - Game options (optional)
   * @returns {Array} Array of yaku objects { name, points, cards }
   */
  static checkYaku(cards, gameOptions = null) {
    const yaku = [];
    // Point values: see YAKU_POINTS

    // Five Brights (五光) - all 5 bright cards
    const fiveBrights = this.checkFiveBrights(cards);
    if (fiveBrights) yaku.push(fiveBrights);

    // Four Brights (四光) - 4 bright cards, excluding Rain Man
    const fourBrights = this.checkFourBrights(cards);
    if (fourBrights && !fiveBrights) yaku.push(fourBrights);

    // Rainy Four Brights (雨四光) - 4 brights including Rain Man
    const rainyFourBrights = this.checkRainyFourBrights(cards);
    if (rainyFourBrights && !fiveBrights && !fourBrights) yaku.push(rainyFourBrights);

    // Three Brights (三光) - 3 bright cards, excluding Rain Man
    const threeBrights = this.checkThreeBrights(cards);
    if (threeBrights && !fiveBrights && !fourBrights && !rainyFourBrights) {
      yaku.push(threeBrights);
    }

    // Poetry Ribbons (赤短) - 3 red poetry ribbons
    const poetryRibbons = this.checkPoetryRibbons(cards);
    if (poetryRibbons) yaku.push(poetryRibbons);

    // Blue Ribbons (青短) - 3 blue ribbons (stacks with Poetry Ribbons)
    const blueRibbons = this.checkBlueRibbons(cards);
    if (blueRibbons) yaku.push(blueRibbons);

    // Ribbons (短冊) - 5+ ribbon cards
    const ribbons = this.checkRibbons(cards);
    if (ribbons) yaku.push(ribbons);

    // Boar-Deer-Butterfly (猪鹿蝶) - stacks with Animals
    const inoshikacho = this.checkInoShikaCho(cards);
    if (inoshikacho) yaku.push(inoshikacho);

    // Animals (種) - 5+ animal cards
    const animals = this.checkAnimals(cards);
    if (animals) yaku.push(animals);

    // Chaff (カス) - 10+ chaff cards
    const chaff = this.checkChaff(cards);
    if (chaff) yaku.push(chaff);

    // Viewing Sake (花見酒)
    const hanami = this.checkHanami(cards);
    if (hanami && this.shouldIncludeViewingYaku(hanami, yaku, gameOptions, 'viewingSakeMode')) {
      yaku.push(hanami);
    }

    // Moon Viewing Sake (月見酒)
    const tsukimi = this.checkTsukimi(cards);
    if (tsukimi && this.shouldIncludeViewingYaku(tsukimi, yaku, gameOptions, 'moonViewingSakeMode')) {
      yaku.push(tsukimi);
    }

    return yaku;
  }

  /**
   * Check if viewing yaku should be included based on options
   */
  static shouldIncludeViewingYaku(viewingYaku, existingYaku, gameOptions, optionKey) {
    if (!gameOptions) {
      // No options provided, default to always include
      return true;
    }

    const mode = gameOptions.get(optionKey);

    if (mode === 'always') {
      return true;
    } else if (mode === 'never') {
      return false;
    } else if (mode === 'requireOther') {
      // Only include if there's at least one other (non-viewing) yaku
      // Filter out the other viewing yaku from the count
      const nonViewingYaku = existingYaku.filter(y =>
        y.name !== 'Viewing Sake' && y.name !== 'Moon Viewing Sake'
      );
      return nonViewingYaku.length > 0;
    }

    return true; // Default to include
  }

  static checkFiveBrights(cards) {
    const brights = cards.filter(R.isBright);
    if (brights.length === 5) {
      return { name: 'Five Brights', points: P.FIVE_BRIGHTS, cards: brights };
    }
    return null;
  }

  static checkFourBrights(cards) {
    const withoutRainMan = cards.filter(R.isNonRainBright);
    if (withoutRainMan.length >= 4) {
      return { name: 'Four Brights', points: P.FOUR_BRIGHTS, cards: withoutRainMan };
    }
    return null;
  }

  static checkRainyFourBrights(cards) {
    const brights = cards.filter(R.isBright);
    if (brights.length === 4 && brights.some(R.isRainMan)) {
      return { name: 'Rainy Four Brights', points: P.RAINY_FOUR_BRIGHTS, cards: brights };
    }
    return null;
  }

  static checkThreeBrights(cards) {
    const withoutRainMan = cards.filter(R.isNonRainBright);
    if (withoutRainMan.length >= 3) {
      return { name: 'Three Brights', points: P.THREE_BRIGHTS, cards: withoutRainMan.slice(0, 3) };
    }
    return null;
  }

  static checkPoetryRibbons(cards) {
    const poetryRibbons = cards.filter(R.isPoetryRibbon);
    if (poetryRibbons.length >= 3) {
      return { name: 'Poetry Ribbons', points: P.POETRY_RIBBONS, cards: poetryRibbons.slice(0, 3) };
    }
    return null;
  }

  static checkBlueRibbons(cards) {
    const blueRibbons = cards.filter(R.isBlueRibbon);
    if (blueRibbons.length >= 3) {
      return { name: 'Blue Ribbons', points: P.BLUE_RIBBONS, cards: blueRibbons.slice(0, 3) };
    }
    return null;
  }

  static checkRibbons(cards) {
    const ribbons = cards.filter(R.isRibbon);
    if (ribbons.length >= YAKU_MIN_CARDS.RIBBONS) {
      const points = P.RIBBONS_BASE + (ribbons.length - YAKU_MIN_CARDS.RIBBONS);
      return { name: `Ribbons (${ribbons.length})`, points, cards: ribbons };
    }
    return null;
  }

  static checkInoShikaCho(cards) {
    const boar = cards.find(R.isBoar);
    const deer = cards.find(R.isDeer);
    const butterflies = cards.find(R.isButterflies);

    if (boar && deer && butterflies) {
      return { name: 'Boar-Deer-Butterfly', points: P.BOAR_DEER_BUTTERFLY, cards: [boar, deer, butterflies] };
    }
    return null;
  }

  static checkAnimals(cards) {
    const animals = cards.filter(R.isAnimal);
    if (animals.length >= YAKU_MIN_CARDS.ANIMALS) {
      const points = P.ANIMALS_BASE + (animals.length - YAKU_MIN_CARDS.ANIMALS);
      return { name: `Animals (${animals.length})`, points, cards: animals };
    }
    return null;
  }

  static checkChaff(cards) {
    const chaff = cards.filter(R.isChaff);
    if (chaff.length >= YAKU_MIN_CARDS.CHAFF) {
      const points = P.CHAFF_BASE + (chaff.length - YAKU_MIN_CARDS.CHAFF);
      return { name: `Chaff (${chaff.length})`, points, cards: chaff };
    }
    return null;
  }

  static checkHanami(cards) {
    const curtain = cards.find(R.isCurtain);
    const sakeCup = cards.find(R.isSakeCup);

    if (curtain && sakeCup) {
      return { name: 'Viewing Sake', points: P.VIEWING_SAKE, cards: [curtain, sakeCup] };
    }
    return null;
  }

  static checkTsukimi(cards) {
    const moon = cards.find(R.isMoon);
    const sakeCup = cards.find(R.isSakeCup);

    if (moon && sakeCup) {
      return { name: 'Moon Viewing Sake', points: P.MOON_VIEWING_SAKE, cards: [moon, sakeCup] };
    }
    return null;
  }

  /**
   * Calculate total score from yaku
   */
  static calculateScore(yaku) {
    return yaku.reduce((sum, y) => sum + y.points, 0);
  }

  /**
   * Check progress towards incomplete yaku
   * @param {Array} cards - Array of captured cards
   * @param {Array} opponentCards - Array of opponent's captured cards (optional)
   * @returns {Array} Array of progress objects { name, current, needed, isPossible }
   * // REFACTOR: duplicates filter logic already present in checkYaku — consider extracting shared card-group helpers
   */
  static checkYakuProgress(cards, opponentCards = []) {
    const progress = [];

    // Brights progress (need 3+ for scoring)
    const brights = cards.filter(c => c.type === CARD_TYPES.BRIGHT);
    if (brights.length > 0 && brights.length < 3) {
      const opponentBrights = opponentCards.filter(c => c.type === CARD_TYPES.BRIGHT).length;
      const totalBrights = 5; // There are 5 brights total in the deck
      const remainingBrights = totalBrights - brights.length - opponentBrights;
      const isPossible = brights.length + remainingBrights >= 3;
      progress.push({ name: 'Brights', current: brights.length, needed: 3, isPossible });
    }

    // Poetry Ribbons progress (need 3)
    // Poetry ribbons are the red ribbons from January, February, March
    const poetryRibbons = cards.filter(c =>
      c.type === CARD_TYPES.RIBBON &&
      c.ribbonColor === 'red' &&
      ['January', 'February', 'March'].includes(c.month)
    );
    if (poetryRibbons.length > 0 && poetryRibbons.length < 3) {
      const opponentPoetryRibbons = opponentCards.filter(c =>
        c.type === CARD_TYPES.RIBBON &&
        c.ribbonColor === 'red' &&
        ['January', 'February', 'March'].includes(c.month)
      ).length;
      const totalPoetryRibbons = 3;
      const remainingPoetryRibbons = totalPoetryRibbons - poetryRibbons.length - opponentPoetryRibbons;
      const isPossible = poetryRibbons.length + remainingPoetryRibbons >= 3;
      progress.push({ name: 'Poetry Ribbons', current: poetryRibbons.length, needed: 3, isPossible });
    }

    // Blue Ribbons progress (need 3)
    const blueRibbons = cards.filter(c =>
      c.type === CARD_TYPES.RIBBON &&
      c.ribbonColor === 'blue'
    );
    if (blueRibbons.length > 0 && blueRibbons.length < 3) {
      const opponentBlueRibbons = opponentCards.filter(c =>
        c.type === CARD_TYPES.RIBBON &&
        c.ribbonColor === 'blue'
      ).length;
      const totalBlueRibbons = 3;
      const remainingBlueRibbons = totalBlueRibbons - blueRibbons.length - opponentBlueRibbons;
      const isPossible = blueRibbons.length + remainingBlueRibbons >= 3;
      progress.push({ name: 'Blue Ribbons', current: blueRibbons.length, needed: 3, isPossible });
    }

    // Ribbons progress (need 5)
    const ribbons = cards.filter(c => c.type === CARD_TYPES.RIBBON);
    if (ribbons.length > 0 && ribbons.length < 5) {
      const opponentRibbons = opponentCards.filter(c => c.type === CARD_TYPES.RIBBON).length;
      const totalRibbons = 10; // There are 10 ribbons total
      const remainingRibbons = totalRibbons - ribbons.length - opponentRibbons;
      const isPossible = ribbons.length + remainingRibbons >= 5;
      progress.push({ name: 'Ribbons', current: ribbons.length, needed: 5, isPossible });
    }

    // Animals progress (need 5)
    const animals = cards.filter(c => c.type === CARD_TYPES.ANIMAL);
    if (animals.length > 0 && animals.length < 5) {
      const opponentAnimals = opponentCards.filter(c => c.type === CARD_TYPES.ANIMAL).length;
      const totalAnimals = 9; // There are 9 animals total
      const remainingAnimals = totalAnimals - animals.length - opponentAnimals;
      const isPossible = animals.length + remainingAnimals >= 5;
      progress.push({ name: 'Animals', current: animals.length, needed: 5, isPossible });
    }

    // Chaff progress (need 10)
    const chaff = cards.filter(c => c.type === CARD_TYPES.CHAFF);
    if (chaff.length > 0 && chaff.length < 10) {
      const opponentChaff = opponentCards.filter(c => c.type === CARD_TYPES.CHAFF).length;
      const totalChaff = 24; // There are 24 chaff cards total
      const remainingChaff = totalChaff - chaff.length - opponentChaff;
      const isPossible = chaff.length + remainingChaff >= 10;
      progress.push({ name: 'Chaff', current: chaff.length, needed: 10, isPossible });
    }

    // Boar-Deer-Butterfly progress
    // Boar = July animal, Deer = October animal, Butterflies = June animal
    const boar = cards.find(c => c.month === 'July' && c.type === CARD_TYPES.ANIMAL);
    const deer = cards.find(c => c.month === 'October' && c.type === CARD_TYPES.ANIMAL);
    const butterflies = cards.find(c => c.month === 'June' && c.type === CARD_TYPES.ANIMAL);
    const inoShikaCho = [boar, deer, butterflies].filter(Boolean).length;
    if (inoShikaCho > 0 && inoShikaCho < 3) {
      const opponentBoar = opponentCards.find(c => c.month === 'July' && c.type === CARD_TYPES.ANIMAL);
      const opponentDeer = opponentCards.find(c => c.month === 'October' && c.type === CARD_TYPES.ANIMAL);
      const opponentButterflies = opponentCards.find(c => c.month === 'June' && c.type === CARD_TYPES.ANIMAL);
      const opponentInoShikaCho = [opponentBoar, opponentDeer, opponentButterflies].filter(Boolean).length;
      // Can only complete if opponent doesn't have any of the missing cards
      const isPossible = inoShikaCho + (3 - inoShikaCho - opponentInoShikaCho) >= 3;
      progress.push({ name: 'Boar-Deer-Butterfly', current: inoShikaCho, needed: 3, isPossible });
    }

    return progress;
  }
}
