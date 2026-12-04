import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK } from '../src/data/cards.js';
import { Yaku, YAKU_CARD_RULES as R, KOIKOI_YAKU_TABLE } from '../src/game/Yaku.js';

const pick = (predicate, count = Infinity) => HANAFUDA_DECK.filter(predicate).slice(0, count);
const score = cards => Yaku.checkYaku(cards);
const pointsFor = (cards, namePrefix) => {
  const found = score(cards).find(y => y.name.startsWith(namePrefix));
  return found ? found.points : null;
};
const total = cards => Yaku.calculateScore(score(cards));

// Plain ribbons/animals that are not part of a special yaku
const plainRibbon = c => R.isRibbon(c) && !R.isPoetryRibbon(c) && !R.isBlueRibbon(c);
const plainAnimal = c => R.isAnimal(c) && !R.isBoar(c) && !R.isDeer(c) && !R.isButterflies(c) && !R.isSakeCup(c);

test('Brights ladder: Five 10, Four 8, Rainy Four 7, Three 6', () => {
  const nonRain = pick(R.isNonRainBright);
  const rainMan = pick(R.isRainMan);

  assert.equal(total(pick(R.isBright)), 10);
  assert.equal(pointsFor(nonRain, 'Four Brights'), 8);
  assert.equal(total(nonRain), 8);
  assert.equal(total([...rainMan, ...nonRain.slice(0, 3)]), 7);
  assert.equal(total(nonRain.slice(0, 3)), 6);
  assert.equal(total([...rainMan, ...nonRain.slice(0, 2)]), 0, 'Rain Man does not count toward Three Brights');
});

test('Ribbons: 1 for 5, +1 per extra', () => {
  const ribbons = pick(plainRibbon);
  // 4 plain + 2 poetry + 1 blue: 7 ribbons without forming Poetry/Blue Ribbons
  const withPoetry = [...ribbons, ...pick(R.isPoetryRibbon, 2), ...pick(R.isBlueRibbon, 1)];
  assert.equal(pointsFor(withPoetry.slice(0, 5), 'Ribbons'), 1);
  assert.equal(pointsFor(withPoetry.slice(0, 6), 'Ribbons'), 2);
  assert.equal(pointsFor(withPoetry.slice(0, 7), 'Ribbons'), 3);
  assert.equal(total(withPoetry), 3, 'no other yaku formed');
});

test('Animals: 1 for 5, +1 per extra', () => {
  const animals = [...pick(plainAnimal), ...pick(R.isBoar), ...pick(R.isDeer)];
  assert.equal(pointsFor(animals.slice(0, 5), 'Animals'), 1);
  assert.equal(pointsFor(animals.slice(0, 6), 'Animals'), 2);
  assert.equal(pointsFor(animals.slice(0, 7), 'Animals'), 3);
});

test('Poetry and Blue Ribbons are 5 each and stack to 10; with 6 ribbons the total is 12', () => {
  const poetry = pick(R.isPoetryRibbon);
  const blue = pick(R.isBlueRibbon);
  assert.equal(pointsFor(poetry, 'Poetry Ribbons'), 5);
  assert.equal(pointsFor(blue, 'Blue Ribbons'), 5);
  assert.equal(total([...poetry, ...blue]), 5 + 5 + 2);
});

test('Boar-Deer-Butterfly is 5 and stacks with Animals', () => {
  const bdb = [...pick(R.isBoar), ...pick(R.isDeer), ...pick(R.isButterflies)];
  assert.equal(total(bdb), 5);
  assert.equal(total([...bdb, ...pick(plainAnimal, 2)]), 5 + 1);
});

test('Chaff: 1 for 10, +1 per extra', () => {
  assert.equal(total(pick(R.isChaff, 10)), 1);
  assert.equal(total(pick(R.isChaff, 11)), 2);
});

test('Viewing yaku are 3 each', () => {
  const sake = pick(R.isSakeCup);
  assert.equal(pointsFor([...sake, ...pick(R.isCurtain)], 'Viewing Sake'), 3);
  assert.equal(pointsFor([...sake, ...pick(R.isMoon)], 'Moon Viewing Sake'), 3);
});

test('Trick List table matches scoring engine for fixed-value yaku', () => {
  const engine = {
    'Five Brights': pick(R.isBright),
    'Four Brights': pick(R.isNonRainBright),
    'Rainy Four Brights': [...pick(R.isRainMan), ...pick(R.isNonRainBright, 3)],
    'Three Brights': pick(R.isNonRainBright, 3),
    'Poetry Ribbons': pick(R.isPoetryRibbon),
    'Blue Ribbons': pick(R.isBlueRibbon),
    'Boar-Deer-Butterfly': [...pick(R.isBoar), ...pick(R.isDeer), ...pick(R.isButterflies)],
    'Viewing Sake': [...pick(R.isSakeCup), ...pick(R.isCurtain)],
    'Moon Viewing Sake': [...pick(R.isSakeCup), ...pick(R.isMoon)]
  };
  for (const entry of KOIKOI_YAKU_TABLE.filter(e => typeof e.points === 'number')) {
    assert.ok(engine[entry.name], `missing engine case for ${entry.name}`);
    const found = score(engine[entry.name]).find(y => y.name === entry.name);
    assert.equal(found?.points, entry.points, entry.name);
  }
});
