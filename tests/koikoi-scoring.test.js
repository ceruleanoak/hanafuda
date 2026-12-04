import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HANAFUDA_DECK, CARD_TYPES, MONTHS } from '../src/data/cards.js';
import { KoiKoi } from '../src/game/KoiKoi.js';
import { GAME_EVENTS } from '../src/game/events.js';
import { createKoikoiState, resolveScoring, scoreRound, koikoiMultiplier, displayScore } from '../src/game/koikoi/rulesCore.js';

// ---------------------------------------------------------------------------
// resolveScoring: what happens when a seat finishes a step
// ---------------------------------------------------------------------------

const seatsWith = (overrides = {}) => {
  const { seats } = createKoikoiState();
  for (const [seat, s] of Object.entries(overrides)) Object.assign(seats[seat], s);
  return seats;
};

const ctx = (over = {}) => ({
  seat: 'opponent', improved: true, koikoiEnabled: true, multiplierMode: '2x',
  seats: seatsWith(), handEmpty: false, ...over
});

test('no improvement or koi-koi disabled: play continues', () => {
  assert.equal(resolveScoring(ctx({ improved: false })).action, 'continue');
  assert.equal(resolveScoring(ctx({ koikoiEnabled: false })).action, 'continue');
});

test('first yaku with cards left: the seat decides koi-koi or shobu', () => {
  assert.equal(resolveScoring(ctx()).action, 'decide');
});

test('#175: scoring after the other seat\'s koi-koi ends the round with 2x, mid-hand', () => {
  const out = resolveScoring(ctx({ seats: seatsWith({ player: { called: true, count: 1 } }) }));
  assert.deepEqual(out, { action: 'endRound', winner: 'opponent', multiplier: 2, reason: 'afterOpponentKoikoi' });
});

test('#175: scoring after the other seat\'s koi-koi on the last card still ends with 2x', () => {
  const out = resolveScoring(ctx({ handEmpty: true, seats: seatsWith({ player: { called: true, count: 1 } }) }));
  assert.equal(out.action, 'endRound');
  assert.equal(out.winner, 'opponent');
  assert.equal(out.multiplier, 2);
});

test('the same rule holds for the player after the opponent\'s koi-koi', () => {
  const out = resolveScoring(ctx({ seat: 'player', seats: seatsWith({ opponent: { called: true, count: 1 } }) }));
  assert.equal(out.winner, 'player');
  assert.equal(out.multiplier, 2);
});

test('koi-koi caller improves: wins in 2x mode with no multiplier; may raise again in cumulative', () => {
  const seats = seatsWith({ opponent: { called: true, count: 1 } });
  assert.deepEqual(resolveScoring(ctx({ seats })), { action: 'endRound', winner: 'opponent', multiplier: 1, reason: 'afterOwnKoikoi' });
  assert.equal(resolveScoring(ctx({ seats, multiplierMode: 'cumulative' })).action, 'decide');
});

test('cumulative multiplier grows with the other seat\'s koi-koi count, capped at 4x', () => {
  assert.equal(koikoiMultiplier('cumulative', 1), 2);
  assert.equal(koikoiMultiplier('cumulative', 2), 3);
  assert.equal(koikoiMultiplier('cumulative', 5), 4);
  assert.equal(koikoiMultiplier('2x', 5), 2);
  const out = resolveScoring(ctx({ multiplierMode: 'cumulative', seats: seatsWith({ player: { called: true, count: 2 } }) }));
  assert.equal(out.multiplier, 3);
});

test('yaku with no cards left and no koi-koi called: automatic shobu', () => {
  assert.deepEqual(resolveScoring(ctx({ handEmpty: true })), { action: 'endRound', winner: 'opponent', multiplier: 1, reason: 'noCardsLeft' });
});

// ---------------------------------------------------------------------------
// scoreRound: penalty, auto-double, multiplier, winner-take-all
// ---------------------------------------------------------------------------

const OPTS = { koikoiEnabled: true, autoDouble: true, bothPlayersScore: false };

const stateWith = (over = {}, seats = {}) => ({ ...createKoikoiState(), ...over, seats: seatsWith(seats) });

test('winner after the other seat\'s koi-koi gets the multiplier; the caller gets nothing', () => {
  const state = stateWith({ roundWinner: 'opponent', winnerMultiplier: 2 }, { player: { called: true, count: 1, scoreAtKoikoi: 3 } });
  const res = scoreRound({ baseScores: { player: 3, opponent: 2 }, state, options: OPTS });
  assert.deepEqual(res.scores, { player: 0, opponent: 4 });
  assert.equal(res.breakdowns.opponent.koikoiMultiplier, 2);
  assert.equal(res.breakdowns.player.koikoiPenalty, true);
  assert.equal(res.lastRoundWinner, 'opponent');
});

test('auto-double applies before the koi-koi multiplier', () => {
  const state = stateWith({ roundWinner: 'player', winnerMultiplier: 2 }, { opponent: { called: true, count: 1 } });
  const res = scoreRound({ baseScores: { player: 7, opponent: 0 }, state, options: OPTS });
  assert.equal(res.scores.player, 28);
  assert.equal(res.breakdowns.player.autoDouble, true);
  assert.equal(res.breakdowns.player.koikoiMultiplier, 2);
  assert.equal(displayScore(7, true), 14);
  assert.equal(displayScore(6, true), 6);
});

test('koi-koi caller who improved wins with no multiplier', () => {
  const state = stateWith({ roundWinner: 'player', winnerMultiplier: 1 }, { player: { called: true, count: 1, scoreAtKoikoi: 3 } });
  const res = scoreRound({ baseScores: { player: 5, opponent: 0 }, state, options: OPTS });
  assert.equal(res.scores.player, 5);
  assert.equal(res.breakdowns.player.koikoiMultiplier, 0);
});

test('shobu caller wins; scores are never compared', () => {
  const state = stateWith({ shobuCaller: 'player' });
  const res = scoreRound({ baseScores: { player: 1, opponent: 6 }, state, options: OPTS });
  assert.deepEqual(res.scores, { player: 1, opponent: 0 });
});

test('deck exhaustion: koi-koi caller who did not improve scores 0; seat with yaku wins', () => {
  const state = stateWith({}, { player: { called: true, count: 1, scoreAtKoikoi: 5 } });
  const res = scoreRound({ baseScores: { player: 5, opponent: 0 }, state, options: OPTS });
  assert.deepEqual(res.scores, { player: 0, opponent: 0 });
  assert.equal(res.lastRoundWinner, null);
});

test('deck exhaustion with both holding yaku: both score; bothPlayersScore keeps both', () => {
  const both = scoreRound({ baseScores: { player: 2, opponent: 3 }, state: stateWith(), options: OPTS });
  assert.deepEqual(both.scores, { player: 2, opponent: 3 });
  const opt = scoreRound({ baseScores: { player: 2, opponent: 3 }, state: stateWith({ roundWinner: 'player' }), options: { ...OPTS, bothPlayersScore: true } });
  assert.deepEqual(opt.scores, { player: 2, opponent: 3 });
});

// ---------------------------------------------------------------------------
// Integration: the reported #175 round, driven through KoiKoi itself
// ---------------------------------------------------------------------------

const options = (over = {}) => {
  const values = { koikoiEnabled: true, multiplierMode: '2x', autoDouble7Plus: false, bothPlayersScore: false, ...over };
  return { get: (key) => values[key] };
};

const byType = (type) => HANAFUDA_DECK.filter(c => c.type === type);
const NO_SET_MONTHS = [MONTHS.JANUARY, MONTHS.APRIL, MONTHS.MAY, MONTHS.JULY, MONTHS.NOVEMBER];
const fiveRibbons = byType(CARD_TYPES.RIBBON).filter(c => NO_SET_MONTHS.includes(c.month));
const chaff = byType(CARD_TYPES.CHAFF);

function gameAfterPlayerKoikoi(t, opts) {
  t.mock.timers.enable({ apis: ['setTimeout'] }); // keep deal/AI timers from running
  const game = new KoiKoi(options(opts));
  let summary = null;
  game.on(GAME_EVENTS.ROUND_SUMMARY, (data) => { summary = data; });

  game.playerCaptured = chaff.slice(10, 20);                  // Chaff: 1 point
  game.koikoiState.seats.player = { called: true, count: 1, scoreAtKoikoi: 1 };
  game.opponentCaptured = [...fiveRibbons, ...chaff.slice(0, 10)]; // Ribbons + Chaff: 2 points
  game.turnStartYaku = { player: [], opponent: [] };
  game.currentPlayer = 'opponent';
  return { game, summary: () => summary };
}

test('#175 end to end: opponent scores on the last card after the player\'s koi-koi', (t) => {
  const { game, summary } = gameAfterPlayerKoikoi(t);
  game.playerHand = [];
  game.opponentHand = [];

  game.afterCapture('opponent');

  const s = summary();
  assert.ok(s, 'round ended');
  assert.equal(s.opponentScoreBreakdown.baseScore, 2);
  assert.equal(s.opponentRoundScore, 4);
  assert.equal(s.opponentScoreBreakdown.koikoiMultiplier, 2);
  assert.equal(s.playerRoundScore, 0);
  assert.equal(game.koikoiState.roundActive, false);
});

test('#175 end to end: opponent scores mid-hand after the player\'s koi-koi', (t) => {
  const { game, summary } = gameAfterPlayerKoikoi(t);
  game.playerHand = [chaff[20]];
  game.opponentHand = [chaff[21]];

  game.afterCapture('opponent');

  assert.equal(summary().opponentRoundScore, 4);
});

test('deck-exhausted draw still runs the scoring check first', (t) => {
  const { game, summary } = gameAfterPlayerKoikoi(t);
  game.playerHand = [chaff[20]];
  game.opponentHand = [chaff[21]];
  game.deck.cards = [];

  game.opponentDrawPhase();

  assert.equal(summary().opponentRoundScore, 4);
});
