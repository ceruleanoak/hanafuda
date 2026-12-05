/**
 * Mode registry (ADR 0003).
 *
 * One descriptor per game mode holds everything that differs between modes
 * outside the rules: how to build and start the game, which header items
 * show, the setup step, and the instructions line. main.js looks modes up
 * here instead of branching on the mode id. Changing the descriptor shape is
 * a contract change.
 */
import { KoiKoi } from '../game/KoiKoi.js';
import { Sakura } from '../game/Sakura.js';
import { HachiHachi } from '../game/HachiHachi.js';
import { MatchGame } from '../game/MatchGame.js';
import { KoiKoiShop } from '../game/KoiKoiShop.js';
import { enterMatchMode } from './matchMode.js';

/** Header items a mode can show, mapped to their element ids. */
export const HEADER_ITEMS = Object.freeze({
  score: 'score',
  trickList: 'trick-list-btn'
});

/**
 * Mode-specific ☰ menu items (src/ui/headerMenuItems.js). Global items
 * (Help, Card Back, Options, New Game) are always in the menu.
 */
export const MENU_ITEMS = Object.freeze({
  bombRule: 'bombRule',
  variations: 'variations'
});

/**
 * Setup step shown before a game starts.
 * - rounds: round selection
 * - playersThenRounds: player count, then round selection
 * - shop: shop modal
 * - matchOptions: match options modal
 */
export const SETUP_STEPS = Object.freeze({
  ROUNDS: 'rounds',
  PLAYERS_THEN_ROUNDS: 'playersThenRounds',
  SHOP: 'shop',
  MATCH_OPTIONS: 'matchOptions'
});

/**
 * How the board takes input (src/ui/CardInput.js, roadmap phase 6b).
 * - play: press, drag and click hand and field cards to capture
 * - flip: a press flips the card (Match)
 */
export const INPUT_STYLES = Object.freeze({
  PLAY: 'play',
  FLIP: 'flip'
});

/**
 * What double-clicking a hand card does.
 * - autoMatch: capture its field match (the game must offer autoMatchCard)
 * - placeUnmatched: place it on the field when it has no match
 * - none: nothing
 */
export const DOUBLE_CLICK = Object.freeze({
  AUTO_MATCH: 'autoMatch',
  PLACE_UNMATCHED: 'placeUnmatched',
  NONE: 'none'
});

/**
 * @typedef {object} ModeDescriptor
 * @property {string} id - stored in localStorage and the mode <select>
 * @property {string} label - mode <select> text
 * @property {(options: object) => object} createGame - builds the game instance
 * @property {(game: object, ctx: StartContext) => void} start - starts a new game
 * @property {Array<keyof HEADER_ITEMS>} headerItems - header items to show
 * @property {Array<keyof MENU_ITEMS>} menuItems - mode-specific ☰ menu items
 * @property {string} setup - one of SETUP_STEPS
 * @property {string} instructions - instructions line under the board
 * @property {{ style: string, doubleClick: string }} input - INPUT_STYLES and DOUBLE_CLICK values
 * @property {boolean} [showsWinCondition] - keep the bonus-chance display when entering
 * @property {(app: object) => void} [enter] - replaces the setup step when switching to this mode
 *
 * @typedef {object} StartContext
 * @property {number} [rounds]
 * @property {number} [playerCount]
 * @property {{ width: number, height: number }} viewport
 * @property {{ setPlayerCount(n: number): void }} card3DManager
 */

/** @type {ModeDescriptor[]} in mode-menu order */
const MODES = [
  {
    id: 'koikoi',
    label: 'Koi Koi',
    createGame: (options) => new KoiKoi(options),
    start: (game, { rounds }) => game.startNewGame(rounds),
    headerItems: ['score', 'trickList'],
    menuItems: ['bombRule'],
    setup: SETUP_STEPS.ROUNDS,
    instructions: 'Click cards to select them',
    input: Object.freeze({ style: INPUT_STYLES.PLAY, doubleClick: DOUBLE_CLICK.AUTO_MATCH })
  },
  {
    id: 'sakura',
    label: 'Sakura (Hawaiian)',
    createGame: (options) => new Sakura(options),
    start: (game, { rounds, playerCount }) => game.startNewGame(rounds || 6, playerCount || 2),
    headerItems: ['score', 'trickList'],
    menuItems: ['variations'],
    setup: SETUP_STEPS.PLAYERS_THEN_ROUNDS,
    instructions: 'Sakura (Hawaiian Hanafuda) - Click cards to select them',
    input: Object.freeze({ style: INPUT_STYLES.PLAY, doubleClick: DOUBLE_CLICK.NONE })
  },
  {
    id: 'hachihachi',
    label: 'Hachi-Hachi (88)',
    createGame: (options) => new HachiHachi(options),
    start: (game, { rounds, card3DManager }) => {
      card3DManager.setPlayerCount(3); // always 3 players
      game.startGame(rounds || 6);
    },
    headerItems: ['score', 'trickList'],
    menuItems: [],
    setup: SETUP_STEPS.ROUNDS,
    instructions: 'Hachi-Hachi (88) - 3-player game with Sage/Shoubu decisions',
    input: Object.freeze({ style: INPUT_STYLES.PLAY, doubleClick: DOUBLE_CLICK.PLACE_UNMATCHED })
  },
  {
    id: 'match',
    label: 'Match Game',
    createGame: (options) => new MatchGame(options),
    start: (game, { viewport }) => game.startNewGame(false, viewport.width, viewport.height),
    headerItems: [],
    menuItems: [],
    setup: SETUP_STEPS.MATCH_OPTIONS,
    instructions: 'Click cards to flip and find matching pairs!',
    input: Object.freeze({ style: INPUT_STYLES.FLIP, doubleClick: DOUBLE_CLICK.NONE }),
    enter: enterMatchMode
  },
  {
    id: 'shop',
    label: 'Koi Koi Shop',
    createGame: (options) => new KoiKoiShop(options),
    start: (game, { rounds }) => game.startNewGame(rounds),
    headerItems: ['trickList'],
    menuItems: [],
    setup: SETUP_STEPS.SHOP,
    instructions: 'Achieve your bonus chance!',
    input: Object.freeze({ style: INPUT_STYLES.PLAY, doubleClick: DOUBLE_CLICK.AUTO_MATCH }),
    showsWinCondition: true
  }
].map(Object.freeze);

const BY_ID = new Map(MODES.map((mode) => [mode.id, mode]));

export const DEFAULT_MODE_ID = 'koikoi';

/** All descriptors, in mode-menu order. */
export function listModes() {
  return MODES;
}

/** Descriptor for an id; unknown ids (e.g. stale localStorage) fall back to the default mode. */
export function getMode(id) {
  return BY_ID.get(id) ?? BY_ID.get(DEFAULT_MODE_ID);
}
