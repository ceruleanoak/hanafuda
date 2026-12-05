/**
 * Koi-Koi rules core: the single owner of "what happens when someone scores"
 * and "how a round is scored". Pure functions over plain data, so every rule
 * is unit-tested (tests/koikoi-scoring.test.js) and no game path can skip one.
 *
 * Seats are 'player' and 'opponent'. Per-seat koi-koi state lives in
 * state.seats[seat] = { called, count, scoreAtKoikoi }.
 */

export const SEATS = ['player', 'opponent'];

const OTHER_SEAT = { player: 'opponent', opponent: 'player' };

export const otherSeat = (seat) => OTHER_SEAT[seat];

const MAX_CUMULATIVE_MULTIPLIER = 4;
const AUTO_DOUBLE_THRESHOLD = 7;

/** Fresh per-round koi-koi state. Used by every Koi-Koi-based mode. */
export function createKoikoiState() {
  const seats = {};
  for (const seat of SEATS) {
    seats[seat] = { called: false, count: 0, scoreAtKoikoi: 0 };
  }
  return {
    seats,
    roundActive: true,
    waitingForDecision: false,
    decisionPlayer: null,
    resumeAction: null,
    roundWinner: null,
    shobuCaller: null,
    winnerMultiplier: 1
  };
}

/** Score as shown to the player when a yaku is made (auto-double applied). */
export function displayScore(score, autoDouble) {
  return autoDouble && score >= AUTO_DOUBLE_THRESHOLD ? score * 2 : score;
}

/**
 * Multiplier earned by scoring after the other seat called koi-koi.
 * '2x': always 2. 'cumulative': 2, 3, 4 with each koi-koi the other seat called.
 */
export function koikoiMultiplier(multiplierMode, otherSeatCount) {
  if (multiplierMode === 'cumulative') {
    return Math.min(otherSeatCount + 1, MAX_CUMULATIVE_MULTIPLIER);
  }
  return 2;
}

/**
 * Decide what happens at the end of a seat's play step.
 *
 * @param {Object} ctx
 * @param {string} ctx.seat           - seat that just finished capturing
 * @param {boolean} ctx.improved      - seat's yaku score rose during this turn
 * @param {boolean} ctx.koikoiEnabled
 * @param {string} ctx.multiplierMode - '2x' | 'cumulative'
 * @param {Object} ctx.seats          - state.seats
 * @param {boolean} ctx.handEmpty     - seat has no cards left to play
 * @returns {{action: 'continue'} | {action: 'decide'} |
 *           {action: 'endRound', winner: string, multiplier: number, reason: string}}
 */
export function resolveScoring({ seat, improved, koikoiEnabled, multiplierMode, seats, handEmpty }) {
  if (!improved || !koikoiEnabled) {
    return { action: 'continue' };
  }

  const other = otherSeat(seat);

  // Scoring after the other seat's koi-koi always ends the round and earns the
  // multiplier, even on the last card (#175: this check used to come too late).
  if (seats[other].called) {
    return {
      action: 'endRound',
      winner: seat,
      multiplier: koikoiMultiplier(multiplierMode, seats[other].count),
      reason: 'afterOpponentKoikoi'
    };
  }

  // The koi-koi caller improved. In 2x mode that wins the round outright (no
  // multiplier); in cumulative mode they may raise the stakes again.
  if (seats[seat].called && multiplierMode !== 'cumulative') {
    return { action: 'endRound', winner: seat, multiplier: 1, reason: 'afterOwnKoikoi' };
  }

  // No cards left to continue with: the round ends as an automatic shobu.
  if (handEmpty) {
    return { action: 'endRound', winner: seat, multiplier: 1, reason: 'noCardsLeft' };
  }

  return { action: 'decide' };
}

/**
 * Score a finished round. Order: koi-koi penalty → auto-double → koi-koi
 * multiplier (round winner only) → winner-take-all.
 *
 * @param {Object} ctx
 * @param {{player: number, opponent: number}} ctx.baseScores - yaku points per seat
 * @param {Object} ctx.state  - koi-koi state (seats, roundWinner, shobuCaller, winnerMultiplier)
 * @param {Object} ctx.options - { koikoiEnabled, autoDouble, bothPlayersScore }
 * @returns {{scores: Object, breakdowns: Object, winner: string|null, lastRoundWinner: string|null}}
 */
export function scoreRound({ baseScores, state, options }) {
  const declaredWinner = state.roundWinner || state.shobuCaller || null;
  const scores = {};
  const breakdowns = {};

  for (const seat of SEATS) {
    const base = baseScores[seat];
    const breakdown = { baseScore: base, koikoiPenalty: false, autoDouble: false, koikoiMultiplier: 0, finalScore: base };
    let score = base;

    const seatState = state.seats[seat];
    if (options.koikoiEnabled && seatState.called && score <= seatState.scoreAtKoikoi) {
      score = 0;
      breakdown.koikoiPenalty = true;
    }

    if (score > 0 && options.autoDouble && score >= AUTO_DOUBLE_THRESHOLD) {
      score *= 2;
      breakdown.autoDouble = true;
    }

    if (options.koikoiEnabled && seat === declaredWinner && state.winnerMultiplier > 1) {
      score *= state.winnerMultiplier;
      breakdown.koikoiMultiplier = state.winnerMultiplier;
    }

    breakdown.finalScore = score;
    scores[seat] = score;
    breakdowns[seat] = breakdown;
  }

  let winner = declaredWinner;
  if (!options.bothPlayersScore) {
    // Never compare scores: the winner is whoever ended the round. On deck
    // exhaustion with no declared winner, everyone holding yaku keeps their points.
    if (!winner) {
      const scorers = SEATS.filter(seat => scores[seat] > 0);
      winner = scorers.length === 1 ? scorers[0] : null;
    }
    if (winner) {
      const loser = otherSeat(winner);
      scores[loser] = 0;
      breakdowns[loser].finalScore = 0;
    }
  }

  // The loser leads next round; a draw (both or neither scored) keeps the order.
  const scorers = SEATS.filter(seat => scores[seat] > 0);
  const lastRoundWinner = scorers.length === 1 ? scorers[0] : null;

  return { scores, breakdowns, winner, lastRoundWinner };
}

/**
 * Who leads a round. Round 1: the seat drawn for the game. Later rounds: the
 * loser of the last round leads; after a draw the previous leader leads again.
 */
export function firstPlayer({ currentRound, firstPlayerThisGame, lastRoundWinner, currentPlayer }) {
  if (currentRound === 1) return firstPlayerThisGame;
  if (lastRoundWinner === 'player') return 'opponent';
  if (lastRoundWinner === 'opponent') return 'player';
  return currentPlayer || firstPlayerThisGame;
}
