# ADR 0004: Messages are copy keys sent as an event

**Status:** accepted (2026-12-04)

## Context
Games set `this.message = '...'` inline: 141 such literals (rule A8). `main.js` copied `state.message` into `#instructions` on every frame. That caused four problems (#169):
- the footer reflowed when the text wrapped;
- a status such as "Drawing…" could flash for 150ms;
- a screen reader could not tell real changes from repeats;
- captures were never announced at all.
The wording was also spread across five game files, and cards were named by their debug names ("April - ribbon").

## Decision
- **`src/data/copy.js`** holds the player-facing text. `COPY` maps a key (`koikoi.capture`) to `{ kind, text(params) }`. `formatMessage(key, params)` returns `{ key, kind, text, params }` and throws on an unknown key. `MENU_COPY` holds the ☰ menu text. Wording that depends on the seat is indexed by seat, never chosen with a ternary (A5).
- **Kinds** tell the UI where a message goes:
  - `prompt`: what the player should do now;
  - `status`: what the game is doing now, shown for at least ~1s;
  - `event`: something that just happened, queued and shown for ~1.2s each.
- **`GAME_EVENTS.MESSAGE`** is a new event with the payload `{ key, kind, text, params }`. Games call `say(game, key, params)` (`src/game/messages.js`). It sets `game.message` and `game.messageKey` and then emits the event. `getState()` carries `messageKey`, so the UI can tell modes that have migrated from those still being polled.
- **Cards** gain a `displayName` ("Wisteria Ribbon"), and `cardName(card)` is used in all text.
- **The help bar** (`src/ui/HelpBar.js` + `messageScheduler.js`) shows prompts and statuses on line 1 and events on line 2. Both lines have a fixed height. It writes to the DOM only when the text changes, through `aria-live` regions.
- **Migration:** Koi-Koi and Shop move to the new path in this PR. Sakura, Hachi-Hachi and Match keep setting `this.message`, and `main.js` polls them while `messageKey` is undefined. A follow-up PR moves them over, which takes A8 to 0.

## Consequences
- New player-facing text is a key in `copy.js`, plus a `say()` call. A test fails if a game says a key that isn't in the table.
- Adding a kind, or changing the `MESSAGE` payload, changes the contract and needs an ADR.
- `game.message` is now derived from the last `say()`. Tests that read it keep working, but its text is not the place to make decisions: use `messageKey`.
- The help bar is a passive listener: it never drives the game.

## Addendum (2026-12-04): all modes migrated, round start

- Sakura, Hachi-Hachi and Match now say their messages too, so A8 is 0. `main.js` no longer polls `state.message`, and every mode's `getState()` carries `messageKey`.
- Sakura and Hachi-Hachi number their seats. Their copy takes `{ player, players }` (seat index, player count), and `seatName()` in `copy.js` gives the table's label: You / Opponent (2 players), Opponent 1 / Opponent 2 (3 players), You / Opponent 1 / Ally / Opponent 2 (4 players, always teams)
- **`GAME_EVENTS.ROUND_START`** is a new event with the payload `{ round }`. Koi-Koi, Shop, Sakura and Hachi-Hachi emit it through `startRound(game)` (`src/game/messages.js`): from `reset()`, and in Koi-Koi and Shop from `beginRound()`, which every deal path calls. Match emits it (round 1) when it lays out a new board. The help bar clears both message lines when it arrives, so an event from the last round doesn't stay up into the next deal. Stats stay.
