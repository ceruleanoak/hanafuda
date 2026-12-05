/**
 * Player-facing text (rule A8, ADR 0004).
 *
 * Games say a key plus params (`say(game, 'koikoi.capture', { seat, cards })`);
 * the words live here. Each entry has a kind, which tells the help bar where
 * the message goes:
 *   prompt - what the player should do now (bottom bar, first line)
 *   status - what the game is doing now (first line; stays up at least ~1s)
 *   event  - something that just happened (second line; queued, each ~1.2s)
 *
 * Koi-Koi seats are 'player' | 'opponent'; wording is indexed by seat, never
 * chosen with a seat ternary (A5). Sakura and Hachi-Hachi number their seats:
 * `{ player, players }` is the seat index (0 = you) and the player count.
 */

export const MESSAGE_KINDS = Object.freeze({ PROMPT: 'prompt', STATUS: 'status', EVENT: 'event' });
const { PROMPT, STATUS, EVENT } = MESSAGE_KINDS;

/** Card name for players ("Wisteria Ribbon"), not the debug name ("April - ribbon"). */
export const cardName = (card) => card.displayName ?? card.name;

const SUBJECT = { player: 'You', opponent: 'Opponent' };
const by = (forms) => (seat) => forms[seat];
const holds = by({ player: 'You hold', opponent: 'Opponent holds' });
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const yourTurn = () => 'Your turn: pick a card from your hand';

/**
 * Name of a numbered seat, as the table labels it (Renderer trick piles, round
 * summary): You, Opponent, Opponent 1… Four players are always two teams,
 * You + Ally (seat 2) against Opponent 1 (seat 1) and Opponent 2 (seat 3).
 */
const TEAM_SEATS = ['You', 'Opponent 1', 'Ally', 'Opponent 2'];
export function seatName(player, players) {
  if (player === 0) return 'You';
  if (players === 4) return TEAM_SEATS[player];
  return players === 2 ? 'Opponent' : `Opponent ${player}`;
}
const who = ({ player, players }) => seatName(player, players);

function cardList(cards) {
  const months = new Set(cards.map(c => c.month));
  if (cards.length === 4 && months.size === 1) return `all four ${cards[0].month} cards`;
  // Chaff of one month share a name: "2 Plum Chaff", not "Plum Chaff + Plum Chaff"
  const counts = new Map();
  for (const name of cards.map(cardName)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, n]) => (n === 1 ? name : `${n} ${name}`)).join(' + ');
}

/** Prompt for a selected hand card by how many field cards it matches (#163). */
function handPrompt({ month, matchCount }) {
  switch (matchCount) {
    case 0: return `No ${month} cards on the field - click again (or drop on the field) to place it`;
    case 1: return `Select the ${month} card on the field to take it`;
    case 2: return `Two ${month} cards on the field - choose which one to take`;
    default: return `Three ${month} cards on the field - click any of them to capture all four`;
  }
}

const winnerText = by({ player: 'You win', opponent: 'Opponent wins', none: "It's a tie" });

export const COPY = Object.freeze({
  // Koi-Koi (and Shop, which plays the same turns)
  'koikoi.selectHand': { kind: PROMPT, text: yourTurn },
  'koikoi.celebrateAvailable': {
    kind: PROMPT,
    text: ({ month }) => `Your turn: you hold the fourth ${month} card - play it to take all four`
  },
  'koikoi.handPrompt': { kind: PROMPT, text: handPrompt },
  'koikoi.cantPlace': {
    kind: PROMPT,
    text: (p) => `Can't place it while a match is on the field. ${handPrompt(p)}`
  },
  'koikoi.selectHandFirst': { kind: PROMPT, text: () => 'Select a card from your hand first' },
  'koikoi.handCardMissing': { kind: PROMPT, text: () => "That card isn't in your hand any more - pick another" },
  'koikoi.sameMonth': { kind: PROMPT, text: () => 'Cards must be from the same month' },
  'koikoi.drewChoose': {
    kind: PROMPT,
    text: ({ card }) => `You drew ${cardName(card)}: choose which ${card.month} card to take`
  },
  'koikoi.pickDrawnMatch': { kind: PROMPT, text: () => 'Pick one of the matching cards' },

  'koikoi.opponentFirst': { kind: STATUS, text: () => 'Opponent goes first…' },
  'koikoi.opponentThinking': { kind: STATUS, text: () => 'Opponent is thinking…' },
  'koikoi.opponentPlays': { kind: STATUS, text: ({ card }) => `Opponent plays ${cardName(card)}…` },
  'koikoi.drawing': {
    kind: STATUS,
    text: ({ seat }) => by({ player: 'Drawing from the deck…', opponent: 'Opponent draws from the deck…' })(seat)
  },
  'koikoi.drew': { kind: STATUS, text: ({ seat, card }) => `${SUBJECT[seat]} drew ${cardName(card)}…` },
  'koikoi.celebrate': { kind: STATUS, text: ({ month }) => `🎉 All four ${month} cards!` },
  'koikoi.opponentBombs': {
    kind: STATUS,
    text: ({ month, count }) => `💣 Opponent bombs with ${count} ${month} cards…`
  },
  'koikoi.roundComplete': {
    kind: STATUS,
    text: ({ round, playerPoints, opponentPoints }) =>
      `Round ${round} complete: You ${playerPoints} pts, Opponent ${opponentPoints} pts. Next round starting…`
  },
  'koikoi.gameOver': {
    kind: STATUS,
    text: ({ winner, playerScore, opponentScore }) =>
      `Game over! ${winnerText(winner)}. Final: You ${playerScore}, Opponent ${opponentScore}`
  },

  'koikoi.capture': { kind: EVENT, text: ({ seat, cards }) => `${SUBJECT[seat]} took ${cardList(cards)}` },
  'koikoi.placed': {
    kind: EVENT,
    text: ({ seat, card }) => `${SUBJECT[seat]} placed ${cardName(card)} on the field`
  },
  'koikoi.drawPlaced': {
    kind: EVENT,
    text: ({ seat, card }) => `${SUBJECT[seat]} drew ${cardName(card)}: no match, it goes to the field`
  },
  'koikoi.bombPass': { kind: EVENT, text: ({ seat }) => `💣 ${SUBJECT[seat]} played a bomb card (pass)` },
  'koikoi.bombReturn': {
    kind: EVENT,
    text: ({ bombs }) => `💣 Bomb! You get ${plural(bombs, 'bomb card')} back`
  },
  'koikoi.luckyHand': {
    kind: EVENT,
    text: ({ seat, month }) => `Lucky hand! ${holds(seat)} all four ${month} cards: 6 points`
  },
  'koikoi.luckyHandBoth': {
    kind: EVENT,
    text: ({ playerMonth, opponentMonth }) =>
      `Lucky hand for both! You hold all four ${playerMonth}, Opponent all four ${opponentMonth}: 6 points each`
  },
  'koikoi.yaku': {
    kind: EVENT,
    text: ({ seat, names, points, roundEnds }) =>
      `${by({ player: 'Yaku!', opponent: 'Opponent scored' })(seat)} ${names.join(', ')} (${points} points)` +
      (roundEnds ? '. Round ends!' : '')
  },
  'koikoi.shobu': { kind: EVENT, text: ({ seat }) => `${SUBJECT[seat]} called Shobu: the round ends` },
  'koikoi.koikoi': { kind: EVENT, text: ({ seat }) => `${SUBJECT[seat]} called Koi-Koi: play continues` },

  // Sakura
  'sakura.selectHand': { kind: PROMPT, text: yourTurn },
  'sakura.waiting': { kind: STATUS, text: (p) => `${who(p)}'s turn…` },
  'sakura.handNoMatch': {
    kind: PROMPT,
    text: () => 'No match on the field - click the card again to place it, or pick another'
  },
  'sakura.handOneMatch': {
    kind: PROMPT,
    text: ({ month }) => `Click the ${month} card to take it (or click your card again to place it)`
  },
  'sakura.handChoose': { kind: PROMPT, text: () => 'Choose which matching card to take' },
  'sakura.handHiki': { kind: PROMPT, text: () => 'Hiki! Click any matching card to take all four' },
  'sakura.mustMatch': { kind: PROMPT, text: () => 'A card on the field matches - you must take it' },
  'sakura.selectHandFirst': { kind: PROMPT, text: () => 'Select a card from your hand first' },
  'sakura.wrongMonth': {
    kind: PROMPT,
    text: ({ card, fieldCard }) => `Cards must match by month: ${card.month} ≠ ${fieldCard.month}`
  },
  'sakura.gajiChoose': {
    kind: PROMPT,
    text: () => 'Choose a field card to take with the Gaji, or click the Gaji again to put it back'
  },
  'sakura.gajiCancelled': { kind: PROMPT, text: () => 'Gaji put back: pick a card from your hand' },
  'sakura.gajiPick': {
    kind: PROMPT,
    text: ({ drawn }) => `${drawn ? 'You drew the Gaji' : 'Gaji'}: choose any card on the field to take`
  },
  'sakura.drawing': { kind: STATUS, text: () => 'Drawing from the deck…' },
  'sakura.drew': { kind: STATUS, text: (p) => `${who(p)} drew ${cardName(p.card)}…` },
  'sakura.roundComplete': {
    kind: STATUS,
    text: ({ round }) => `Round ${round} complete. Round ${round + 1} starting…`
  },
  'sakura.matchOver': {
    kind: STATUS,
    text: ({ winner, players, tally, totals }) => {
      const result = winner < 0 ? 'Match tied!'
        : `${seatName(winner, players)} ${winner === 0 ? 'win' : 'wins'} the match!`;
      return `${result} Final ${tally}: ${totals.join(' - ')}`;
    }
  },
  'sakura.capture': { kind: EVENT, text: (p) => `${who(p)} took ${cardList(p.cards)}` },
  'sakura.placed': { kind: EVENT, text: (p) => `${who(p)} placed ${cardName(p.card)} on the field` },
  'sakura.drawPlaced': {
    kind: EVENT,
    text: (p) => `${who(p)} drew ${cardName(p.card)}: no match, it goes to the field`
  },
  'sakura.hiki': { kind: EVENT, text: (p) => `Hiki! ${who(p)} took all four ${p.month} cards` },
  'sakura.initialHiki': {
    kind: EVENT,
    text: (p) => `Hiki at the deal! ${who(p)} took all four ${p.month} cards`
  },
  'sakura.chitsiobiki': {
    kind: EVENT,
    text: (p) => `Chitsiobiki! ${who(p)} traded ${p.player === 0 ? `a ${p.month} card` : 'a card'} for a new one`
  },
  'sakura.gajiNoTargets': {
    kind: EVENT,
    text: (p) => `${who(p)} ${p.drawn ? 'drew' : 'played'} the Gaji: nothing to take, it goes to the field`
  },
  'sakura.gajiCapture': {
    kind: EVENT,
    text: (p) => `${who(p)} ${p.drawn ? 'drew the Gaji and took' : 'used the Gaji to take'} ${cardName(p.card)}`
  },

  // Hachi-Hachi
  'hachihachi.selectHand': { kind: PROMPT, text: yourTurn },
  'hachihachi.handNoMatch': {
    kind: PROMPT,
    text: () => 'No match on the field - click the card again to place it, or pick another'
  },
  'hachihachi.handMatch': {
    kind: PROMPT,
    text: ({ month }) => `Click a matching ${month} card to take it, or click your card again to place it`
  },
  'hachihachi.mustMatch': {
    kind: PROMPT,
    text: ({ count }) => `You must match a card on the field (${plural(count, 'match', 'matches')} available)`
  },
  'hachihachi.wrongMonth': {
    kind: PROMPT,
    text: ({ card, fieldCard }) =>
      `Cards must match by month: ${cardName(card)} (${card.month}) can't take ${cardName(fieldCard)} (${fieldCard.month})`
  },
  'hachihachi.drewChoose': {
    kind: PROMPT,
    text: ({ card }) => `Drew ${cardName(card)}: choose which card to match`
  },
  'hachihachi.dekiyakuDecision': {
    kind: PROMPT,
    text: () => 'Dekiyaku! Choose SHOUBU (end the round) or SAGE (keep playing)'
  },
  'hachihachi.opponentPlays': { kind: STATUS, text: (p) => `${who(p)} plays ${cardName(p.card)}…` },
  'hachihachi.gameOver': { kind: STATUS, text: () => 'Game over!' },
  'hachihachi.placed': { kind: EVENT, text: (p) => `${who(p)} placed ${cardName(p.card)} on the field` },
  'hachihachi.hiki': { kind: EVENT, text: (p) => `Hiki! ${who(p)} took all four ${p.month} cards` },

  // Match
  'match.selectCard': { kind: PROMPT, text: () => 'Select a card to flip' },
  'match.selectAnother': { kind: PROMPT, text: () => 'Select another card' },
  'match.found': {
    kind: EVENT,
    text: ({ month, points, combo, bonus }) =>
      `Match! ${month}` + (bonus ? ` (+${points} pts, ${combo}x combo)` : '')
  },
  'match.noMatch': { kind: STATUS, text: () => 'No match: the cards flip back' },
  'match.complete': { kind: STATUS, text: ({ time }) => `All cards matched in ${time}!` },

  // Shop
  'shop.bonus': {
    kind: EVENT,
    text: ({ points, name }) => `Bonus achieved! +${points} points for: ${name}`
  },
  'shop.bonusMissed': { kind: EVENT, text: ({ name }) => `Bonus chance not achieved: ${name}` }
});

/**
 * Resolve a key to its message. Throws on an unknown key so a typo fails a
 * test instead of showing nothing.
 * @returns {{ key: string, kind: string, text: string, params: object }}
 */
export function formatMessage(key, params = {}) {
  const entry = COPY[key];
  if (!entry) throw new Error(`Unknown copy key: ${key}`);
  return { key, kind: entry.kind, text: entry.text(params), params };
}

/** Text for the header ☰ menu (#167). */
export const MENU_COPY = Object.freeze({
  help: { label: 'Help', hint: 'Highlight cards you can match' },
  bombRule: {
    label: 'Bomb rule (experimental)',
    hint: 'Have 2 or 3 cards of a month in hand and the rest of that month on the field? ' +
      'Play one to take all four and get one fewer blank bomb card back than you played ' +
      '(playing a bomb card passes). Hands start at 10 cards.',
    confirm: { true: 'Turning on the bomb rule starts a new game. Continue?', false: 'Turning off the bomb rule starts a new game. Continue?' }
  },
  variations: { label: 'Game Variations…' },
  cardBack: { label: 'Card Back…' },
  options: { label: 'Options…' },
  animator: { label: 'Animator (dev)' },
  newGame: { label: 'New Game' }
});
