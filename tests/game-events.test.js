import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME_EVENTS, EventChannel } from '../src/game/events.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { KoiKoiShop } from '../src/game/KoiKoiShop.js';
import { Sakura } from '../src/game/Sakura.js';
import { HachiHachi } from '../src/game/HachiHachi.js';
import { MatchGame } from '../src/game/MatchGame.js';

const options = { get: () => undefined };

// ---------------------------------------------------------------------------
// EventChannel
// ---------------------------------------------------------------------------

test('emit delivers one payload object to every handler and returns the count', () => {
  const channel = new EventChannel();
  const seen = [];
  channel.on(GAME_EVENTS.ROUND_SUMMARY, (p) => seen.push(['a', p]));
  channel.on(GAME_EVENTS.ROUND_SUMMARY, (p) => seen.push(['b', p]));
  const payload = { roundNumber: 3 };
  assert.equal(channel.emit(GAME_EVENTS.ROUND_SUMMARY, payload), 2);
  assert.deepEqual(seen, [['a', payload], ['b', payload]]);
});

test('emit with no listeners is a no-op returning 0; default payload is {}', () => {
  const channel = new EventChannel();
  assert.equal(channel.emit(GAME_EVENTS.OPPONENT_KOIKOI), 0);
  let got;
  channel.on(GAME_EVENTS.OPPONENT_KOIKOI, (p) => { got = p; });
  channel.emit(GAME_EVENTS.OPPONENT_KOIKOI);
  assert.deepEqual(got, {});
});

test('on returns an unsubscribe function; has reflects listeners', () => {
  const channel = new EventChannel();
  assert.equal(channel.has(GAME_EVENTS.TEYAKU_PAYMENT), false);
  const off = channel.on(GAME_EVENTS.TEYAKU_PAYMENT, () => {});
  assert.equal(channel.has(GAME_EVENTS.TEYAKU_PAYMENT), true);
  off();
  assert.equal(channel.has(GAME_EVENTS.TEYAKU_PAYMENT), false);
  assert.equal(channel.emit(GAME_EVENTS.TEYAKU_PAYMENT), 0);
});

test('unknown event types throw on on, emit and has (typos fail loudly)', () => {
  const channel = new EventChannel();
  assert.throws(() => channel.on('roundsummary', () => {}), /Unknown game event/);
  assert.throws(() => channel.emit('roundsummary'), /Unknown game event/);
  assert.throws(() => channel.has('roundsummary'), /Unknown game event/);
});

test('GAME_EVENTS is frozen and its values are unique', () => {
  assert.ok(Object.isFrozen(GAME_EVENTS));
  const values = Object.values(GAME_EVENTS);
  assert.equal(new Set(values).size, values.length);
});

// ---------------------------------------------------------------------------
// Contract: every mode exposes on() and no legacy set*Callback setters
// ---------------------------------------------------------------------------

const MODES = { KoiKoi, KoiKoiShop, Sakura, HachiHachi, MatchGame };

for (const [name, Mode] of Object.entries(MODES)) {
  test(`${name} implements on() over its own channel`, (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    const game = new Mode(options);
    assert.equal(typeof game.on, 'function');
    const off = game.on(GAME_EVENTS.ROUND_SUMMARY, () => {});
    assert.equal(typeof off, 'function');
    assert.throws(() => game.on('not-an-event', () => {}), /Unknown game event/);
    const legacy = Object.getOwnPropertyNames(Object.getPrototypeOf(game))
      .filter((key) => /^set\w*Callback$/.test(key));
    assert.deepEqual(legacy, [], `${name} still has legacy callback setters`);
  });
}

test('modes do not share a channel', () => {
  const a = new KoiKoi(options);
  const b = new KoiKoiShop(options);
  a.on(GAME_EVENTS.ROUND_SUMMARY, () => {});
  assert.equal(b.events.has(GAME_EVENTS.ROUND_SUMMARY), false);
});

// ---------------------------------------------------------------------------
// Hachi-Hachi teyaku step: UI continues the game; headless falls back
// ---------------------------------------------------------------------------

function hachihachiAtTeyaku(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const game = new HachiHachi(options);
  game.players = [0, 1, 2].map(() => ({ teyaku: [], captured: [], hand: [], dekiyaku: [] }));
  game.applyTeyakuSettlements = () => {};
  let started = 0;
  game.startMainPlay = () => { started++; };
  return { game, started: () => started };
}

test('teyaku payment with a listener: payload carries onContinue, play waits for it', (t) => {
  const { game, started } = hachihachiAtTeyaku(t);
  let payload = null;
  game.on(GAME_EVENTS.TEYAKU_PAYMENT, (p) => { payload = p; });
  game.showTeyakuPaymentGrid();
  assert.equal(started(), 0);
  assert.equal(typeof payload.onContinue, 'function');
  payload.onContinue();
  assert.equal(started(), 1);
});

test('teyaku payment with no listener: play starts immediately', (t) => {
  const { game, started } = hachihachiAtTeyaku(t);
  game.showTeyakuPaymentGrid();
  assert.equal(started(), 1);
});
