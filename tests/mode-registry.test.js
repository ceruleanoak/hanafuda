import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listModes, getMode, DEFAULT_MODE_ID, HEADER_ITEMS, MENU_ITEMS, SETUP_STEPS, INPUT_STYLES, DOUBLE_CLICK } from '../src/modes/registry.js';
import { GAME_EVENTS } from '../src/game/events.js';

const options = { get: () => undefined };
const KNOWN_SETUPS = new Set(Object.values(SETUP_STEPS));

test('mode ids are unique and the default mode is registered', () => {
  const ids = listModes().map((mode) => mode.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(DEFAULT_MODE_ID));
});

test('unknown or missing ids (stale localStorage) fall back to the default mode', () => {
  assert.equal(getMode('no-such-mode').id, DEFAULT_MODE_ID);
  assert.equal(getMode(null).id, DEFAULT_MODE_ID);
  assert.equal(getMode('sakura').id, 'sakura');
});

test('descriptors are frozen', () => {
  for (const mode of listModes()) assert.ok(Object.isFrozen(mode), mode.id);
});

test('index.html has no hard-coded mode list (the menu is built from the registry)', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const select = html.match(/<select id="game-mode-select">([\s\S]*?)<\/select>/);
  assert.ok(select, 'game-mode-select exists');
  assert.doesNotMatch(select[1], /<option/);
});

// Contract: every registered mode satisfies the same descriptor shape and starts headless.
for (const mode of listModes()) {
  test(`${mode.id}: descriptor shape is valid`, () => {
    assert.equal(typeof mode.label, 'string');
    assert.ok(mode.label.length > 0);
    assert.equal(typeof mode.createGame, 'function');
    assert.equal(typeof mode.start, 'function');
    assert.ok(KNOWN_SETUPS.has(mode.setup), `unknown setup ${mode.setup}`);
    assert.equal(typeof mode.instructions, 'string');
    for (const item of mode.headerItems) {
      assert.ok(Object.hasOwn(HEADER_ITEMS, item), `unknown header item ${item}`);
    }
    assert.ok(Array.isArray(mode.menuItems), 'menuItems is an array');
    for (const item of mode.menuItems) {
      assert.ok(Object.hasOwn(MENU_ITEMS, item), `unknown menu item ${item}`);
    }
    if (mode.enter !== undefined) assert.equal(typeof mode.enter, 'function');
    assert.ok(Object.isFrozen(mode.input), 'input is frozen');
    assert.ok(Object.values(INPUT_STYLES).includes(mode.input.style), `unknown input style ${mode.input.style}`);
    assert.ok(Object.values(DOUBLE_CLICK).includes(mode.input.doubleClick), `unknown double-click ${mode.input.doubleClick}`);
  });

  test(`${mode.id}: the game offers what its input style calls`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    const game = mode.createGame(options);
    const needs = {
      [INPUT_STYLES.PLAY]: ['selectCard', 'placeCardOnField'],
      [INPUT_STYLES.FLIP]: ['handleCardClick']
    }[mode.input.style];
    if (mode.input.doubleClick === DOUBLE_CLICK.AUTO_MATCH) needs.push('autoMatchCard');
    for (const name of needs) {
      assert.equal(typeof game[name], 'function', `${mode.id} input calls ${name}`);
    }
  });

  test(`${mode.id}: createGame builds a game that speaks the event contract and starts`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    const game = mode.createGame(options);
    assert.equal(typeof game.on, 'function');
    assert.equal(typeof game.getState, 'function');
    assert.equal(typeof game.on(GAME_EVENTS.ROUND_SUMMARY, () => {}), 'function');

    // Count calls to the game's own start methods, still running the real ones,
    // so a descriptor whose start() does nothing fails.
    let startCalls = 0;
    for (const name of ['startNewGame', 'startGame']) {
      if (typeof game[name] !== 'function') continue;
      const real = game[name].bind(game);
      game[name] = (...args) => { startCalls++; return real(...args); };
    }

    mode.start(game, {
      rounds: 1,
      playerCount: 2,
      viewport: { width: 1280, height: 800 },
      card3DManager: { setPlayerCount: () => {} }
    });

    assert.ok(startCalls > 0, `${mode.id}.start did not start the game`);
    const state = game.getState();
    assert.ok(state.field.length > 0, `${mode.id} has no cards on the field after start`);
  });
}

test('hachihachi start sets three seats on the card manager', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const mode = getMode('hachihachi');
  const counts = [];
  mode.start(mode.createGame(options), {
    rounds: 1,
    viewport: { width: 1280, height: 800 },
    card3DManager: { setPlayerCount: (n) => counts.push(n) }
  });
  assert.deepEqual(counts, [3]);
});
