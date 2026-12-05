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
 * Seats are 'player' | 'opponent'. Wording is indexed by seat, never chosen
 * with a seat ternary (A5).
 */

export const MESSAGE_KINDS = Object.freeze({ PROMPT: 'prompt', STATUS: 'status', EVENT: 'event' });
const { PROMPT, STATUS, EVENT } = MESSAGE_KINDS;

/** Card name for players ("Wisteria Ribbon"), not the debug name ("April - ribbon"). */
export const cardName = (card) => card.displayName ?? card.name;

const SUBJECT = { player: 'You', opponent: 'Opponent' };
const by = (forms) => (seat) => forms[seat];
const holds = by({ player: 'You hold', opponent: 'Opponent holds' });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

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
  'koikoi.selectHand': { kind: PROMPT, text: () => 'Your turn: pick a card from your hand' },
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
