# ADR 0003: Mode registry and descriptors

**Status:** accepted (2026-12-04)

## Context
`main.js` decided everything mode-specific with `if (currentGameMode === '…')` chains:
- which game instance to use, and how to start it (round count, player count, viewport, Hachi-Hachi's three seats);
- which header items to show, through inline `style.display` per mode;
- the instructions line;
- the setup step (round modal, Sakura player selection, shop modal, match options);
- the startup path after loading.

The mode list was also written out again in `index.html`. A new mode meant editing every one of these chains, and the A2 counter stood at 47.

## Decision
- `src/modes/registry.js` holds one frozen **descriptor** per mode, in menu order. `getMode(id)` looks a mode up; an unknown id, such as a stale `localStorage` value, falls back to `koikoi`. `listModes()` returns them all.
- Descriptor shape:

  | Field | Meaning |
  |---|---|
  | `id`, `label` | menu value and text |
  | `createGame(options)` | builds the game instance |
  | `start(game, { rounds, playerCount, viewport, card3DManager })` | starts a new game |
  | `headerItems` | keys of `HEADER_ITEMS` (`score`, `variations`, `trickList`) to show; Options is always shown |
  | `setup` | one of `SETUP_STEPS` (`rounds`, `playersThenRounds`, `shop`, `matchOptions`) |
  | `instructions` | instructions line |
  | `showsWinCondition` (optional) | keep the bonus-chance display when entering (Shop) |
  | `enter(app)` (optional) | replaces the setup step on entry (Match starts a game directly) |

- `main.js` builds the games with `createGame` and builds the mode menu from `listModes()`. `switchGameMode`, `startNewGame` and `showRoundModal` dispatch through the descriptor. Startup calls `switchGameMode` for the restored mode.
- The Match card placement, which was written out twice in `main.js`, moves to `src/modes/matchMode.js` (`placeMatchCards`, `enterMatchMode`).
- `tests/mode-registry.test.js` is the contract test. Every registered mode must have a valid descriptor, and must build a game that exposes `on()` and `getState()` and starts headless through `start`.

## Consequences
- **Adding a mode** means adding a descriptor and its game class. It needs no edits to `main.js` dispatch or `index.html`, and the contract test covers it automatically. The one exception for now: a mode that emits its own round summary or decision events still needs its `.on(...)` wiring in the `main.js` constructor, until Phase 4 moves the modals into `src/ui/`.
- **Changing the descriptor shape** is a contract change, so it needs an ADR.
- `main.js` still has 27 mode conditionals (A2), in input handling, rendering, options and round summaries. Phase 4 (UI shell) moves those behind descriptor fields as the header menu, help bar and modals move into `src/ui/`. Fields are added only when a phase needs them.
- Behaviour change: on first load, every mode now goes through `switchGameMode`. Koi-Koi already did the equivalent, and Sakura and Hachi-Hachi showed their setup step twice. The first game after a page load may now play the deal animation in every mode, as Koi-Koi already did.
- Shop lists `trickList` among its header items. Its old `switchGameMode` branch hid the button, but `updateTrickListButtonPosition` then showed it again for every mode except Match. The descriptor now states what players actually saw, and that function reads `headerItems` instead of checking for `'match'`.

## Addendum (Phase 4a, #167): `menuItems`

The header buttons moved into a ☰ menu (`src/ui/HeaderMenu.js`, items in `src/ui/headerMenuItems.js`). Descriptors gain a required `menuItems` array of `MENU_ITEMS` keys, listing that mode's own menu items: `bombRule` (Koi-Koi) and `variations` (Sakura). Global items (Help, Card Back, Options, New Game, and Animator with `?debug`) are always in the menu. `HEADER_ITEMS` now lists only the elements still in the header (`score`, `trickList`); `variations` moved to `MENU_ITEMS`. The contract test checks `menuItems` against `MENU_ITEMS`.

## Addendum (Phase 6b, #162): `input`

Canvas input moved out of `main.js` into `src/ui/CardInput.js`, and Match's flip-a-card input into `src/ui/MatchFlipInput.js`. `main.js` creates `CardInput`, attaches it, and calls `update`, `render` and `syncSelection` from its loop and `updateUI`. The input code branched on the mode in four places (Match flips, Hachi-Hachi press, drop and double-click). Descriptors gain a required, frozen `input` object instead:

| Field | Values | Meaning |
|---|---|---|
| `style` | `INPUT_STYLES.PLAY`, `INPUT_STYLES.FLIP` | press, drag and click to capture; or a press flips the card (Match) |
| `doubleClick` | `DOUBLE_CLICK.AUTO_MATCH`, `PLACE_UNMATCHED`, `NONE` | double-clicking a hand card captures its match (Koi-Koi, Shop), places it when it has no match (Hachi-Hachi), or does nothing (Sakura, Match) |

The contract test checks both values, and checks that the game offers the methods its input calls: `selectCard` and `placeCardOnField` for `play`, `handleCardClick` for `flip`, and `autoMatchCard` for `autoMatch`. That replaces the old `typeof game.autoMatchCard` capability check.

Hachi-Hachi used its own press path; it now uses the `play` rules that the other modes use. Players see these differences:
- A field card press resolves on mousedown, as in Koi-Koi, instead of on mouseup.
- Cards outside the player's hand and the field (opponent hands, piles, deck) can no longer be picked up and dragged around; they went back on release anyway.
- A field card pressed in `select_hand` is ignored up front instead of being refused by `selectCard`.

A2 goes from 26 to 19: the four input branches, plus the Sakura gaji pulse and the Match floating-text update and render. The gaji pulse now follows the `gaji_selection` phase, which only Sakura has. It also stops when the player leaves Sakura mid-selection, for any mode; before, it kept pulsing. (As merged in 6b it stopped only on a switch to another `play` mode; the #162 follow-up stops it for `flip` too.)
