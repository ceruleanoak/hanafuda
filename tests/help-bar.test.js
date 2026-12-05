import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HANAFUDA_DECK, MONTHS } from '../src/data/cards.js';
import { COPY, MESSAGE_KINDS, formatMessage, cardName } from '../src/data/copy.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { GAME_EVENTS } from '../src/game/events.js';
import { MessageScheduler } from '../src/ui/messageScheduler.js';
import { fitFontSize, MIN_SCALE, MIN_FONT_PX } from '../src/ui/HelpBar.js';

// ---------------------------------------------------------------------------
// Copy table (A8)
// ---------------------------------------------------------------------------

const card = HANAFUDA_DECK[0];
const SAMPLE_PARAMS = {
  seat: 'opponent', card, cards: [card, HANAFUDA_DECK[1]], month: MONTHS.MARCH, matchCount: 2,
  count: 2, bombs: 1, names: ['Three Brights'], points: 6, roundEnds: true,
  playerMonth: MONTHS.MAY, opponentMonth: MONTHS.JUNE, round: 1, playerPoints: 3, opponentPoints: 0,
  winner: 'none', playerScore: 3, opponentScore: 3, name: 'Five Animals'
};

test('every copy entry has a known kind and formats to real text', () => {
  const kinds = new Set(Object.values(MESSAGE_KINDS));
  for (const [key, entry] of Object.entries(COPY)) {
    assert.ok(kinds.has(entry.kind), `${key}: kind ${entry.kind}`);
    const { text } = formatMessage(key, SAMPLE_PARAMS);
    assert.ok(text.trim().length > 0, key);
    assert.doesNotMatch(text, /undefined|NaN|\[object/, key);
  }
});

test('every key a game says exists in the copy table', () => {
  const dir = new URL('../src/game/', import.meta.url);
  const files = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js'));
  const keyUse = /(?:say|formatMessage)\(\s*'([^']+)'|\['([a-z]+\.[A-Za-z]+)',/g;
  let found = 0;
  for (const file of files) {
    for (const m of readFileSync(new URL(file, dir), 'utf8').matchAll(keyUse)) {
      const key = m[1] ?? m[2];
      found++;
      assert.ok(COPY[key], `${file}: unknown copy key ${key}`);
    }
  }
  assert.ok(found > 20, 'scan found the say() calls');
});

test('unknown keys throw instead of showing nothing', () => {
  assert.throws(() => formatMessage('koikoi.noSuchKey'), /Unknown copy key/);
});

test('cards have player-facing names, not debug names', () => {
  for (const c of HANAFUDA_DECK) {
    assert.ok(c.displayName, `card ${c.id}`);
    assert.doesNotMatch(c.displayName, / - /, `card ${c.id}`);
  }
  assert.equal(cardName(HANAFUDA_DECK.find(c => c.name === 'April - ribbon')), 'Wisteria Ribbon');
  assert.equal(cardName(HANAFUDA_DECK.find(c => c.name === 'November - chaff - lightning')), 'Willow Lightning');
});

test('captures name the cards; a four-card capture names the month', () => {
  const april = HANAFUDA_DECK.filter(c => c.month === MONTHS.APRIL);
  assert.equal(formatMessage('koikoi.capture', { seat: 'player', cards: april.slice(0, 2) }).text,
    'You took Wisteria Cuckoo + Wisteria Ribbon');
  assert.equal(formatMessage('koikoi.capture', { seat: 'opponent', cards: april }).text,
    'Opponent took all four April cards');
  const plumChaff = HANAFUDA_DECK.filter(c => c.month === MONTHS.FEBRUARY && c.displayName === 'Plum Chaff');
  assert.equal(formatMessage('koikoi.capture', { seat: 'player', cards: plumChaff }).text, 'You took 2 Plum Chaff');
});

// ---------------------------------------------------------------------------
// Koi-Koi says its messages through the event channel
// ---------------------------------------------------------------------------

test('Koi-Koi announces every capture as an event, after the cards move', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = new KoiKoi(null);
  const said = [];
  game.on(GAME_EVENTS.MESSAGE, (m) => said.push(m));

  const april = HANAFUDA_DECK.filter(c => c.month === MONTHS.APRIL);
  const december = HANAFUDA_DECK.filter(c => c.month === MONTHS.DECEMBER);
  game.currentPlayer = 'player';
  game.phase = 'select_hand';
  game.playerHand = [april[0]];
  game.field = [april[1], december[0]];
  game.playerCaptured = [];

  game.captureCards(april[0], april[1]);

  const capture = said.find(m => m.key === 'koikoi.capture');
  assert.ok(capture, 'capture announced');
  assert.equal(capture.kind, MESSAGE_KINDS.EVENT);
  assert.deepEqual(capture.params.cards.map(c => c.id), [april[0].id, april[1].id]);
  assert.deepEqual(game.playerCaptured.map(c => c.id), [april[0].id, april[1].id]);
  assert.equal(said.at(-1).key, 'koikoi.drawing', 'then the draw status');
  assert.equal(game.getState().messageKey, 'koikoi.drawing');
  assert.equal(game.getState().message, said.at(-1).text);
});

// ---------------------------------------------------------------------------
// Help bar timing (#169)
// ---------------------------------------------------------------------------

function fakeClock() {
  let time = 0;
  let timers = [];
  return {
    now: () => time,
    setTimer: (fn, ms) => { const t = { fn, at: time + ms }; timers.push(t); return t; },
    clearTimer: (t) => { timers = timers.filter(x => x !== t); },
    advance(ms) {
      const end = time + ms;
      for (;;) {
        const due = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter(t => t !== due);
        time = due.at;
        due.fn();
      }
      time = end;
    }
  };
}

function scheduler() {
  const clock = fakeClock();
  const lines = { prompt: [], event: [] };
  const s = new MessageScheduler({
    ...clock,
    onPrompt: (text) => text && lines.prompt.push([clock.now(), text]),
    onEvent: (text) => text && lines.event.push([clock.now(), text])
  });
  return { s, clock, lines };
}

const status = (text) => ({ kind: MESSAGE_KINDS.STATUS, text });
const prompt = (text) => ({ kind: MESSAGE_KINDS.PROMPT, text });
const event = (text) => ({ kind: MESSAGE_KINDS.EVENT, text });

test('a status stays up at least 1s; only the newest waiting message is shown after it', () => {
  const { s, clock, lines } = scheduler();
  s.show(status('Drawing…'));
  clock.advance(150);
  s.show(status('Opponent is thinking…'));
  clock.advance(300);
  s.show(prompt('Your turn'));
  clock.advance(2000);
  assert.deepEqual(lines.prompt, [[0, 'Drawing…'], [1000, 'Your turn']]);
});

test('a prompt gives way at once, so answers to clicks are not delayed', () => {
  const { s, clock, lines } = scheduler();
  s.show(prompt('Pick a card'));
  clock.advance(50);
  s.show(prompt('Cards must be from the same month'));
  assert.deepEqual(lines.prompt, [[0, 'Pick a card'], [50, 'Cards must be from the same month']]);
});

test('repeating the current text writes nothing', () => {
  const { s, clock, lines } = scheduler();
  s.show(prompt('Pick a card'));
  clock.advance(10);
  s.show(prompt('Pick a card'));
  assert.equal(lines.prompt.length, 1);
});

test('events are shown in order, each for at least 1.2s', () => {
  const { s, clock, lines } = scheduler();
  s.show(event('Opponent took A + B'));
  clock.advance(100);
  s.show(event('Opponent drew C: no match'));
  s.show(event('You took D + E'));
  clock.advance(5000);
  assert.deepEqual(lines.event, [[0, 'Opponent took A + B'], [1200, 'Opponent drew C: no match'], [2400, 'You took D + E']]);
});

test('events never wait on the prompt line, and vice versa', () => {
  const { s, lines } = scheduler();
  s.show(status('Drawing…'));
  s.show(event('You took A + B'));
  s.show(prompt('Your turn'));
  assert.deepEqual(lines.event, [[0, 'You took A + B']]);
  assert.deepEqual(lines.prompt, [[0, 'Drawing…']]);
});

test('a backlog of events drops the oldest waiting one', () => {
  const { s, clock, lines } = scheduler();
  for (const n of [1, 2, 3, 4, 5]) s.show(event(`e${n}`));
  clock.advance(10000);
  assert.deepEqual(lines.event.map(([, t]) => t), ['e1', 'e3', 'e4', 'e5']);
});

test('reset clears both lines and anything waiting', () => {
  const { s, clock, lines } = scheduler();
  s.show(status('Drawing…'));
  s.show(prompt('Waiting'));
  s.show(event('a'));
  s.show(event('b'));
  s.reset();
  clock.advance(5000);
  assert.deepEqual(lines.prompt, [[0, 'Drawing…']]);
  assert.deepEqual(lines.event, [[0, 'a']]);
});

test('long text shrinks to fit, never below the minimum scale', () => {
  assert.equal(fitFontSize(20, 300, 400), 20);
  assert.equal(fitFontSize(20, 500, 400), 16);
  assert.equal(fitFontSize(20, 2000, 400), 20 * MIN_SCALE);
  assert.equal(fitFontSize(13.6, 2000, 300), MIN_FONT_PX, 'phone text stays readable');
  assert.equal(fitFontSize(10, 2000, 300), 10, 'never grows past its own size');
});
