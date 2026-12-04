# ADR 0002: One game → UI event channel

**Status:** accepted (2026-12-04)

## Context
Games told the UI about things through per-mode callback setters, with no shared shape:
- `KoiKoi` had `setUICallback(yaku, score)`, `setRoundSummaryCallback` and `setOpponentKoikoiCallback`.
- `HachiHachi` had `setUICallback(decision, params)`, which used the same name as Koi-Koi's but a different signature, plus round-summary, teyaku-payment and opponent-decision setters.
- `Sakura` had round-summary, hiki and gaji setters. The gaji callback was never invoked, and nothing subscribed to the hiki callback.

Each setter held a single handler, and the meaning of each argument depended on the mode. Phase 3's mode registry needs every mode to expose the same surface.

## Decision
- `src/game/events.js` defines a frozen `GAME_EVENTS` enum and an `EventChannel` class with `on`, `emit` and `has`.
- Each mode creates `this.events = new EventChannel()` and exposes `on(type, handler)`, which returns an unsubscribe function. `KoiKoiShop` inherits these from `KoiKoi`. `MatchGame` has the channel too, though it emits nothing yet.
- **One payload object per event.** Positional arguments become named fields:
  - `KOIKOI_DECISION` is `{ yaku, score }`;
  - `HACHIHACHI_DECISION` is `{ decision, params }`.
- An unknown event type throws, in `on`, `emit` and `has` alike, so a typo fails loudly instead of the UI silently never updating.
- `emit` returns how many handlers ran. Where a mode used to fall back when no callback was set, it keeps doing so: the Hachi-Hachi teyaku step starts play immediately, and the Koi-Koi round end advances by message. These paths keep the games playable in tests.
- The legacy setters are **deleted**, not kept as shims: `main.js` and one test were the only callers, and both are migrated in the same PR. A contract test checks that every mode exposes `on()` and has no `set*Callback` methods.
- The unused Sakura gaji callback is removed. The hiki announcement is kept as an event with no listener for now.

## Consequences
- Adding or reshaping an event changes the contract, so it needs an ADR (`docs/architecture.md`, *Change classes*).
- The UI may attach several listeners, for example the help bar in Phase 4 alongside the modals. With the old setters, each new handler replaced the previous one.
- Control payloads (`TEYAKU_PAYMENT`'s `onContinue`) belong to one owner. Passive listeners must not call them, or play would start twice. Any `ROUND_SUMMARY` listener on Koi-Koi turns off its headless fallback.
- Phase 3b (mode registry) can wire a mode's events from its descriptor without branching on the mode.
