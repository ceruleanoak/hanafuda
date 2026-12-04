import { debugLogger } from '../utils/DebugLogger.js';
import { HANAFUDA_DECK, CARD_TYPES } from '../data/cards.js';

/** Dekiyaku values in kan. The single source for scoring and the trick list. */
export const DEKIYAKU_POINTS = Object.freeze({
  FIVE_BRIGHTS: 12,
  FOUR_BRIGHTS: 16,
  THREE_BRIGHTS: 8,
  SEVEN_RIBBONS: 10,
  POETRY_RIBBONS: 5,
  BLUE_RIBBONS: 7,
  BOAR_DEER_BUTTERFLY: 7,
  ANIMAL_PAIR: 1
});

/** Display table for the trick list: what each dekiyaku needs and is worth. */
export const DEKIYAKU_TABLE = Object.freeze([
  { name: 'Five Brights', points: DEKIYAKU_POINTS.FIVE_BRIGHTS, type: 'brights', description: 'All five brights', cards: [1, 9, 29, 41, 45] },
  { name: 'Four Brights', points: DEKIYAKU_POINTS.FOUR_BRIGHTS, type: 'brights', description: 'Any four brights', cards: [1, 9, 29, 45] },
  { name: 'Three Brights', points: DEKIYAKU_POINTS.THREE_BRIGHTS, type: 'brights', description: 'Any three brights', cards: [1, 9, 29] },
  { name: 'Seven Ribbons', points: DEKIYAKU_POINTS.SEVEN_RIBBONS, type: 'ribbons', description: 'Any seven ribbons except Willow', cards: [2, 6, 10, 14, 18, 22, 26] },
  { name: 'Poetry Ribbons', points: DEKIYAKU_POINTS.POETRY_RIBBONS, type: 'ribbons', description: 'Jan + Feb + Mar poetry ribbons', cards: [2, 6, 10] },
  { name: 'Blue Ribbons', points: DEKIYAKU_POINTS.BLUE_RIBBONS, type: 'ribbons', description: 'Jun + Sep + Oct blue ribbons', cards: [22, 34, 38] },
  { name: 'Boar, Deer, Butterflies', points: DEKIYAKU_POINTS.BOAR_DEER_BUTTERFLY, type: 'animals', description: 'Boar + Deer + Butterflies', cards: [25, 37, 21] },
  { name: 'Animal Pairs', points: `${DEKIYAKU_POINTS.ANIMAL_PAIR} per pair (max 3)`, type: 'animals', description: 'Each pair of animals, up to three pairs', cards: [5, 13, 17, 21, 25, 30] }
]);

/**
 * Dekiyaku (Built Combinations) for Hachi-Hachi
 *
 * Dekiyaku are scoring combinations that players build during a round by capturing cards.
 * Unlike teyaku which are evaluated at the start of the round, dekiyaku are checked after
 * each capture and trigger the sage/shoubu decision.
 *
 * Hachi-Hachi has relatively few dekiyaku compared to other games, but all points are cumulative
 * (except Five Brights and Four Brights which are mutually exclusive).
 */
export class Dekiyaku {
  /**
   * Detect all dekiyaku in a captured card pile
   * @param {Array} captured - Array of captured card objects
   * @returns {Array} Array of dekiyaku objects found
   */
  static detectDekiyaku(captured) {
    const dekiyaku = [];

    // Check each type
    const fiveB = this.checkFiveBrights(captured);
    const fourB = this.checkFourBrights(captured);
    const threeB = this.checkThreeBrights(captured);
    const sevenR = this.checkSevenRibbons(captured);
    const poetryR = this.checkPoetryRibbons(captured);
    const blueR = this.checkBlueRibbons(captured);
    const bdb = this.checkBoarDeerButterfly(captured);
    const animalPairs = this.checkAnimalPairs(captured);

    // Five, Four, and Three Brights are mutually exclusive (highest applies)
    if (fiveB) {
      dekiyaku.push(fiveB);
      debugLogger.log('hachihachi', `✅ Found Five Brights (${fiveB.value} kan)`);
    } else if (fourB) {
      dekiyaku.push(fourB);
      debugLogger.log('hachihachi', `✅ Found Four Brights (${fourB.value} kan)`);
    } else if (threeB) {
      dekiyaku.push(threeB);
      debugLogger.log('hachihachi', `✅ Found Three Brights (${threeB.value} kan)`);
    }

    // All others are cumulative
    if (sevenR) {
      dekiyaku.push(sevenR);
      debugLogger.log('hachihachi', `✅ Found Seven Ribbons (${sevenR.value} kan)`);
    }
    if (poetryR) {
      dekiyaku.push(poetryR);
      debugLogger.log('hachihachi', `✅ Found Poetry Ribbons (${poetryR.value} kan)`);
    }
    if (blueR) {
      dekiyaku.push(blueR);
      debugLogger.log('hachihachi', `✅ Found Blue Ribbons (${blueR.value} kan)`);
    }
    if (bdb) {
      dekiyaku.push(bdb);
      debugLogger.log('hachihachi', `✅ Found Boar, Deer, Butterfly (${bdb.value} kan)`);
    }
    if (animalPairs) {
      dekiyaku.push(animalPairs);
      debugLogger.log('hachihachi', `✅ Found Animal Pairs (${animalPairs.value} kan)`);
    }

    return dekiyaku;
  }

  /**
   * Calculate total value of all dekiyaku
   * @param {Array} dekiyakuList - Array of dekiyaku objects
   * @returns {number} Total value in kan
   */
  static calculateValue(dekiyakuList) {
    return dekiyakuList.reduce((sum, d) => sum + d.value, 0);
  }

  /**
   * DEKIYAKU CHECKERS
   */

  /**
   * Five Brights (DEKIYAKU_POINTS.FIVE_BRIGHTS)
   * Must have all 5 bright cards:
   * - Pine with Crane (Jan)
   * - Cherry Blossom with Curtain (Mar)
   * - Susuki Grass with Moon (Aug)
   * - Willow with Rain Man (Nov)
   * - Paulownia with Phoenix (Dec)
   */
  static checkFiveBrights(captured) {
    const brightMonths = ['January', 'March', 'August', 'November', 'December'];
    const hasBrights = brightMonths.map(m =>
      this.hasCardOfMonthAndType(captured, m, 'bright')
    );

    if (hasBrights.every(has => has)) {
      const cards = brightMonths.map(m =>
        this.getCardOfMonthAndType(captured, m, 'bright')
      );

      return {
        name: 'Five Brights',
        japName: 'Gokou',
        value: DEKIYAKU_POINTS.FIVE_BRIGHTS,
        type: 'dekiyaku',
        cardsInvolved: cards
      };
    }
    return null;
  }

  /**
   * Four Brights (DEKIYAKU_POINTS.FOUR_BRIGHTS)
   * Must have 4 of the 5 bright cards (excluding Willow Rain Man typically,
   * but we check for any 4)
   */
  static checkFourBrights(captured) {
    const brightMonths = ['January', 'March', 'August', 'November', 'December'];
    const monthNames = {'January': 'Pine/Jan', 'March': 'Cherry/Mar', 'August': 'Moon/Aug', 'November': 'Willow/Nov', 'December': 'Phoenix/Dec'};
    const foundBrights = [];

    for (const month of brightMonths) {
      if (this.hasCardOfMonthAndType(captured, month, 'bright')) {
        foundBrights.push(month);
      }
    }

    if (foundBrights.length === 4) {
      const cards = foundBrights.map(m =>
        this.getCardOfMonthAndType(captured, m, 'bright')
      );

      return {
        name: 'Four Brights',
        japName: 'Shikou',
        value: DEKIYAKU_POINTS.FOUR_BRIGHTS,
        type: 'dekiyaku',
        cardsInvolved: cards
      };
    }
    return null;
  }

  /**
   * Seven Ribbons (DEKIYAKU_POINTS.SEVEN_RIBBONS)
   * Must have 7 ribbon cards (excluding Willow ribbon)
   * Some variants score +1 kan for each additional ribbon beyond 7
   */
  static checkSevenRibbons(captured) {
    // Get all ribbon cards except Willow ribbon (November)
    const ribbons = captured.filter(c =>
      c.type === 'ribbon' && c.month !== 'November'
    );

    if (ribbons.length >= 7) {
      // Base 10 kan, plus 1 per additional ribbon if desired
      const value = DEKIYAKU_POINTS.SEVEN_RIBBONS; // no bonus for extras

      return {
        name: 'Seven Ribbons',
        japName: 'Nanatan',
        value: value,
        type: 'dekiyaku',
        cardsInvolved: ribbons.slice(0, 7)
      };
    }
    return null;
  }

  /**
   * Poetry Ribbons (DEKIYAKU_POINTS.POETRY_RIBBONS)
   * Must have all three red/poetry ribbons:
   * - Pine with Poetry Ribbon (Jan)
   * - Plum Blossom with Poetry Ribbon (Feb)
   * - Cherry Blossom with Poetry Ribbon (Mar)
   */
  static checkPoetryRibbons(captured) {
    const poetryMonths = ['January', 'February', 'March'];
    const hasPoetry = poetryMonths.map(m =>
      this.hasPoetryRibbon(captured, m)
    );

    if (hasPoetry.every(has => has)) {
      const cards = poetryMonths.map(m =>
        this.getPoetryRibbon(captured, m)
      );

      return {
        name: 'Poetry Ribbons',
        japName: 'Akatan',
        value: DEKIYAKU_POINTS.POETRY_RIBBONS,
        type: 'dekiyaku',
        cardsInvolved: cards
      };
    }
    return null;
  }

  /**
   * Blue Ribbons (DEKIYAKU_POINTS.BLUE_RIBBONS)
   * Must have all three blue ribbons:
   * - Peony with Blue Ribbon (Jun)
   * - Chrysanthemum with Blue Ribbon (Sep)
   * - Maple with Blue Ribbon (Oct)
   */
  static checkBlueRibbons(captured) {
    const blueMonths = ['June', 'September', 'October'];
    const hasBlue = blueMonths.map(m =>
      this.hasBlueRibbon(captured, m)
    );

    if (hasBlue.every(has => has)) {
      const cards = blueMonths.map(m =>
        this.getBlueRibbon(captured, m)
      );

      return {
        name: 'Blue Ribbons',
        japName: 'Aotan',
        value: DEKIYAKU_POINTS.BLUE_RIBBONS,
        type: 'dekiyaku',
        cardsInvolved: cards
      };
    }
    return null;
  }

  /**
   * Three Brights (DEKIYAKU_POINTS.THREE_BRIGHTS)
   * Must have exactly 3 of the 5 bright cards
   */
  static checkThreeBrights(captured) {
    const brights = captured.filter(c => c.type === CARD_TYPES.BRIGHT);

    if (brights.length === 3) {
      return {
        name: 'Three Brights',
        japName: 'Sankou',
        value: DEKIYAKU_POINTS.THREE_BRIGHTS,
        type: 'dekiyaku',
        cardsInvolved: brights
      };
    }
    return null;
  }

  /**
   * Animal Pairs (1 kan per pair, max 3 kan)
   * Each pair of Animal cards captured = 1 kan, maximum 3 pairs
   */
  static checkAnimalPairs(captured) {
    const animals = captured.filter(c => c.type === CARD_TYPES.ANIMAL);
    const pairs = Math.min(Math.floor(animals.length / 2), 3);

    if (pairs > 0) {
      return {
        name: `Animal Pairs (${pairs})`,
        japName: 'Tanezoro',
        value: pairs * DEKIYAKU_POINTS.ANIMAL_PAIR,
        type: 'dekiyaku',
        cardsInvolved: animals.slice(0, pairs * 2)
      };
    }
    return null;
  }

  /**
   * Boar, Deer, Butterflies (DEKIYAKU_POINTS.BOAR_DEER_BUTTERFLY)
   * Must have:
   * - Bush Clover with Boar (Jul)
   * - Maple with Deer (Oct)
   * - Peony with Butterflies (Jun)
   * Note: This yaku may not be in all versions
   */
  static checkBoarDeerButterfly(captured) {
    const hasBoar = this.hasCardWithName(captured, 'boar', 'July');
    const hasDeer = this.hasCardWithName(captured, 'deer', 'October');
    const hasButterfly = this.hasCardWithName(captured, 'butterflies', 'June');

    if (hasBoar && hasDeer && hasButterfly) {
      return {
        name: 'Boar, Deer, Butterflies',
        japName: 'Inoshikachou',
        value: DEKIYAKU_POINTS.BOAR_DEER_BUTTERFLY,
        type: 'dekiyaku',
        cardsInvolved: [
          this.getCardWithName(captured, 'boar', 'July'),
          this.getCardWithName(captured, 'deer', 'October'),
          this.getCardWithName(captured, 'butterflies', 'June')
        ]
      };
    }
    return null;
  }

  /**
   * HELPER FUNCTIONS
   */

  static hasCardOfMonthAndType(captured, month, type) {
    return captured.some(c => c.month === month && c.type === type);
  }

  static getCardOfMonthAndType(captured, month, type) {
    return captured.find(c => c.month === month && c.type === type);
  }

  static hasPoetryRibbon(captured, month) {
    // Poetry ribbons are the red ribbons in January, February, March
    const poetryRibbonIds = HANAFUDA_DECK
      .filter(c => c.type === CARD_TYPES.RIBBON && c.ribbonColor === 'red' &&
        ['January', 'February', 'March'].includes(c.month))
      .map(c => c.id);
    return captured.some(c => poetryRibbonIds.includes(c.id) && c.month === month);
  }

  static getPoetryRibbon(captured, month) {
    // Poetry ribbons are the red ribbons in January, February, March
    const poetryRibbonIds = HANAFUDA_DECK
      .filter(c => c.type === CARD_TYPES.RIBBON && c.ribbonColor === 'red' &&
        ['January', 'February', 'March'].includes(c.month))
      .map(c => c.id);
    return captured.find(c => poetryRibbonIds.includes(c.id) && c.month === month);
  }

  static hasBlueRibbon(captured, month) {
    // Blue ribbons in June, September, October
    const blueRibbonIds = HANAFUDA_DECK
      .filter(c => c.type === CARD_TYPES.RIBBON && c.ribbonColor === 'blue')
      .map(c => c.id);
    return captured.some(c => blueRibbonIds.includes(c.id) && c.month === month);
  }

  static getBlueRibbon(captured, month) {
    // Blue ribbons in June, September, October
    const blueRibbonIds = HANAFUDA_DECK
      .filter(c => c.type === CARD_TYPES.RIBBON && c.ribbonColor === 'blue')
      .map(c => c.id);
    return captured.find(c => blueRibbonIds.includes(c.id) && c.month === month);
  }

  static hasCardWithName(captured, name, month) {
    return captured.some(c =>
      c.month === month &&
      c.name &&
      c.name.toLowerCase().includes(name.toLowerCase())
    );
  }

  static getCardWithName(captured, name, month) {
    return captured.find(c =>
      c.month === month &&
      c.name &&
      c.name.toLowerCase().includes(name.toLowerCase())
    );
  }
}
