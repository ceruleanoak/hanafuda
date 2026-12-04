import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHeaderMenuItems, toggleBombRule, isDebugEnabled } from '../src/ui/headerMenuItems.js';
import { listModes } from '../src/modes/registry.js';

function fakeApp(mode = 'koikoi', bomb = false) {
  const calls = [];
  const store = { bombVariationEnabled: bomb };
  return {
    calls,
    currentGameMode: mode,
    helpMode: false,
    gameOptions: { get: (k) => store[k], set: (k, v) => { store[k] = v; } },
    game: { updateOptions: () => calls.push('updateOptions') },
    showRoundModal: () => calls.push('showRoundModal'),
    showVariationsModal: () => calls.push('showVariationsModal'),
    toggleHelpMode() { this.helpMode = !this.helpMode; }
  };
}

const visibleIds = (app, opts) =>
  buildHeaderMenuItems(app, opts).filter((i) => !i.visible || i.visible()).map((i) => i.id);

test('global items are in the menu in every mode; dev tools only with debug', () => {
  for (const mode of listModes()) {
    const ids = visibleIds(fakeApp(mode.id), { debug: false });
    for (const id of ['help', 'cardBack', 'options', 'newGame']) assert.ok(ids.includes(id), `${mode.id}: ${id}`);
    assert.ok(!ids.includes('animator'), `${mode.id}: animator hidden without debug`);
    assert.ok(visibleIds(fakeApp(mode.id), { debug: true }).includes('animator'));
  }
});

test('mode-specific items follow the descriptor: bomb rule in Koi-Koi, variations in Sakura', () => {
  const shown = Object.fromEntries(listModes().map((m) => [m.id, visibleIds(fakeApp(m.id), { debug: false })]));
  assert.ok(shown.koikoi.includes('bombRule'));
  assert.ok(!shown.koikoi.includes('variations'));
  assert.ok(shown.sakura.includes('variations'), 'Sakura variants are reachable (#168)');
  for (const id of ['hachihachi', 'match', 'shop']) {
    assert.ok(!shown[id].includes('bombRule') && !shown[id].includes('variations'), id);
  }
});

test('every item has a text label; shortcuts N and H are listed', () => {
  const items = buildHeaderMenuItems(fakeApp(), { debug: true });
  for (const item of items) assert.ok(item.label.trim().length > 0, item.id);
  assert.equal(items.find((i) => i.id === 'help').shortcut, 'H');
  assert.equal(items.find((i) => i.id === 'newGame').shortcut, 'N');
});

test('help item reflects and flips help mode', () => {
  const app = fakeApp();
  const help = buildHeaderMenuItems(app, { debug: false }).find((i) => i.id === 'help');
  assert.equal(help.checked(), false);
  help.onSelect();
  assert.equal(help.checked(), true);
});

test('bomb rule: declining the restart changes nothing', () => {
  const app = fakeApp('koikoi', false);
  assert.equal(toggleBombRule(app, () => false), false);
  assert.equal(app.gameOptions.get('bombVariationEnabled'), false);
  assert.deepEqual(app.calls, []);
});

test('bomb rule: accepting flips the option, updates the game and starts a new one', () => {
  const app = fakeApp('koikoi', false);
  let prompt = '';
  assert.equal(toggleBombRule(app, (msg) => { prompt = msg; return true; }), true);
  assert.equal(app.gameOptions.get('bombVariationEnabled'), true);
  assert.deepEqual(app.calls, ['updateOptions', 'showRoundModal']);
  assert.match(prompt, /starts a new game/);
  toggleBombRule(app, () => true);
  assert.equal(app.gameOptions.get('bombVariationEnabled'), false);
});

test('isDebugEnabled reads ?debug', () => {
  assert.equal(isDebugEnabled(''), false);
  assert.equal(isDebugEnabled('?debug'), true);
  assert.equal(isDebugEnabled('?x=1&debug=1'), true);
});

test('header holds only logo, version, mode select, scores and the ☰ button', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const header = html.match(/<header>([\s\S]*?)<\/header>/)[1];
  const buttons = [...header.matchAll(/<button\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(buttons, ['menu-btn']);
  assert.match(header, /aria-haspopup="menu"/);
  assert.doesNotMatch(html, /bomb-variation-enabled/);
});
