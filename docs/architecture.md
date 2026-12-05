# Hanafuda Architecture & Governance

This is the authoritative guide to where code goes and why. `CLAUDE.md` summarises it; `tools/check-architecture.js` enforces it.

**Why it exists:** bugs kept coming from the same rule living in several places, with the copies drifting apart:
- the koi-koi 2× was skipped on some capture paths (#175);
- yaku points were hardcoded in three files (#156, #158);
- each card had two render-layer fields that disagreed (#174).

Every rule below is there to keep one source of truth per decision.

---

## Layers (who may depend on whom)

```
data/       cards.js, yaku tables, card values, copy (player-facing text)   pure data
game/       rules cores + one class per mode                                imports data/ only
modes/      registry + one descriptor per mode                               wires game ↔ UI/layout/help
ui/         header menu, help bar, modals, input                             reads descriptors + game events
rendering/  Renderer, CardRenderer                                           draws game state
utils/      Card3D, Card3DManager, LayoutManager, AnimationPipeline          card placement and motion
main.js     orchestrator: boot, game loop, dispatch                          no rules, no mode branches
```

- Game classes never touch the DOM, window, canvas or storage. They talk to the UI through events.
- Rules and numbers (yaku points, card values, multipliers) live in `src/data/` tables or in exported tables in the scoring module (`Yaku.js` `YAKU_POINTS`).
- Mode differences live in the mode's descriptor. No `if (mode === 'sakura')` anywhere else.

**Game → UI events** (ADR 0002): each mode owns an `EventChannel` and exposes `on(type, handler)`, which returns an unsubscribe function. Event types are the frozen `GAME_EVENTS` enum in `src/game/events.js`, and each event carries one payload object. An unknown type throws. Don't add `set*Callback` setters; add an event (a contract change, so it needs an ADR).

Control payloads such as `TEYAKU_PAYMENT`'s `onContinue` belong to one owner, the modal that advances the game. Passive listeners, such as a help bar, must not call them. Also note that attaching any `ROUND_SUMMARY` listener to Koi-Koi turns off its headless fallback, which otherwise advances the round itself.

**Mode registry** (ADR 0003): `src/modes/registry.js` has one descriptor per mode: `createGame`, `start`, `headerItems`, `menuItems` (mode-specific ☰ menu items), `setup`, `instructions`, `input` (input style and double-click behaviour, read by `src/ui/CardInput.js`), and optionally `enter` and `showsWinCondition`. `main.js` looks modes up with `getMode(id)` instead of branching. A new mode is a new descriptor, and `tests/mode-registry.test.js` checks it automatically.

**Render layers** (ADR 0005): draw order is the frozen `RENDER_LAYERS` table in `src/utils/renderLayers.js`. Zone configs name their layer from it. Only `Card3D` writes layers, through `setLayer`, `liftToAnimationLayer` and `settleLayer`. Hovered and held cards are raised by `getDrawLayer()`, which drawing and hit testing both use. Only off-table cards cast a shadow, and it grows with `getLift()`: held, presented (drawn or played card) or travelling between zones.

**Messages and copy** (ADR 0004): player-facing text is a key in `src/data/copy.js` (`COPY`, `MENU_COPY`). Games call `say(game, key, params)` from `src/game/messages.js`. It emits `GAME_EVENTS.MESSAGE` with `{ key, kind, text, params }`, and the help bar (`src/ui/HelpBar.js`) routes messages by kind: `prompt`/`status` on line 1, `event` on line 2. Name cards with `cardName(card)`. Modes that still set `this.message` directly are polled until they migrate.

---

## Rules

`npm run build` and CI run `node tools/check-architecture.js`. There are two kinds of budget, both in `tools/arch-budgets.json`, and both only move **down**:

- **File budgets:** character ceilings for orchestrators and game classes. `HEADROOM` (1000 chars) allows for wiring a new module in; a feature will exceed it.
- **Pattern budgets:** counts of known violations for each rule. A count may shrink, never grow. At **0** a rule is fully enforced. A rule missing from the JSON counts as 0.

| Rule | Statement | Check |
|---|---|---|
| A1 | `main.js` is an orchestrator. New behaviour goes into a module and `main.js` only wires it in | file budget (never raised for `main.js`) |
| A2 | No mode branches outside `src/modes/` (`mode === 'sakura'`, `isSakuraMode`, `instanceof Sakura`) | `A2-mode-conditionals` |
| A3 | Game code never touches DOM, window, canvas or storage | `A3-dom-in-game` |
| A4 | Card-type point values live only in `src/data/` | `A4-card-value-literals` |
| A5 | Per-player state is indexed by seat, not picked with `player === 'player' ? … : …` | `A5-seat-ternaries` |
| A6 | Only the mode's rules core ends rounds and assigns koi-koi multipliers | `A6-endround-calls`, `A6-multiplier-flags` |
| A7 | Render layers are named constants, and only `Card3D` writes `renderLayer`/`homeRenderLayer` | `A7-render-layer-writes` |
| A8 | Player-facing text lives in `src/data/copy.js`; games emit keys + params | `A8-message-literals` |
| A9 | Use `debugLogger`, not `console.log` | `A9-console-log` |
| A10 | Any change to rules ships with a test in `tests/` | CI `npm test` + PR checklist |

**Commands**
```bash
npm run check:arch                         # check
node tools/check-architecture.js --report  # list every violation per rule (migration worklist)
node tools/check-architecture.js --update  # ratchet budgets down after a deliberate extraction
```

**Escape hatch:** put `arch-ok(A6): <reason>` on the line. Use it only for a legitimate owner the rule can't express, such as the rules core itself once it exists. The reason is reviewed like code.

---

## Where does code go? (decide before writing code)

When a change would add behaviour to a budgeted file, or would add to a violation count:

- **Path A: extract first.** Move existing code out, run `--update`, then add the feature. The file's net size doesn't grow.
- **Path B: new module (the default when unsure).** The behaviour is separable: create a module in the right layer, such as `src/ui/HelpBar.js` or `src/game/koikoi/rulesCore.js`. There is no minimum size.
- **Path C: raise a file budget (rare).** Only when the change grows the file's *own* domain, e.g. a new rendering pass in `Renderer.js`. Edit the JSON by hand and use the commit subject `budget(<file>): +<N> - <one-sentence domain reason>`. **Never for `main.js`.**

Pattern budgets have no Path C. Never raise one: fix the code, or use a reviewed `arch-ok` marker.

`--update` hygiene: run it after a deliberate extraction or migration, in the same PR. Don't run it to soak up incidental shrinkage from unrelated fixes; that wastes headroom and hides real milestones.

---

## Change classes

| Class | Examples | Required |
|---|---|---|
| Rules change | yaku points, koi-koi resolution, new variant option | issue + priority label, tests in `tests/`, data in tables |
| UI / UX change | menu item, help text, modal | lives in `src/ui/` + descriptor/copy; no game-logic edits |
| Render / animation change | layers, layouts, motion | `RENDER_LAYERS` / layout types; manual check in browser |
| New mode | a sixth game | playbook below + contract smoke test |
| Contract change | event types, descriptor shape, seat state | short ADR in `docs/adr/NNNN-title.md` |
| Refactor | extraction, dedup, moving code to its layer; no behaviour change | build + ratchet `--update`; any behaviour change found is listed in the PR |
| Governance | rules, budgets policy, CI, PR process, agent personas | owner decision quoted or linked; docs, template and persona kept consistent |

Each PR does one class of change and links its issue. **Merge gate** (owner decision, 2026-12-04): Claude merges a PR only after CI is green on the final commit **and** a fresh independent reviewer (`.claude/agents/independent-reviewer.md`; a new subagent, not a fork) returns `VERDICT: APPROVE` on that same commit. Fixes pushed after CHANGES REQUESTED require a new review. The author records the verdict and reviewed SHA in the PR's *Independent review* section.

---

## Extension playbooks

**New feature in an existing mode**
1. Rule numbers go in the data table; rule logic goes in the mode's rules core.
2. Add tests in `tests/` covering the new rule and its interaction with koi-koi/round end.
3. Player-facing text is a copy key (`src/data/copy.js`).
4. UI hooks (menu items, help prompts, options) go in the mode descriptor.
5. `main.js` doesn't change, apart from wiring at most.

**New game mode**
1. Game class implementing the mode contract: `startNewGame`, `getState`, `selectCard`, `reset`, `on(event)`.
2. Descriptor in `src/modes/` (id, label, game factory, header items, help prompts, options, layout, trick table, `input`).
3. Layout config in `LayoutManager`, using `RENDER_LAYERS` constants.
4. Yaku and value tables in `src/data/`; copy keys for every message.
5. Passes the contract smoke test that runs every registered mode.
6. The A2 counter doesn't move.

**New menu item or help text**
- Add it to the descriptor's header items or to `copy.js`. No DOM wiring in `main.js`.

---

## Roadmap

Each phase builds a seam, fixes its open bugs through that seam, and then turns on its guard: the counter goes to 0, or the scope becomes deny-by-default.

| Phase | Seam | Closes | Guard turned on |
|---|---|---|---|
| 0 | This ratchet, CI, docs | – | all counters at baseline |
| 1 | Koi-Koi rules core: per-seat state, `resolveScoring`, `afterCapture` pipeline | #175 | A5 (KoiKoi), A6 |
| 2 | Shared rule data: card values, all yaku tables | #158 (other modes) | A4 |
| 3 | Mode registry + event channel | – | A2 ratchet (47 → 27), A3 |
| 4 | UI shell: ☰ menu, help bar + copy, modals out of `main.js` | #167, #165, #169 | A2 → 0, A8, A1 ratchet |
| 5 | Render contracts: 5a `RENDER_LAYERS`, `Card3D.setLayer`, hold layer + shadows (ADR 0005); 5b `pile` layout | #174, #176 | A7 → 0 (5a) |
| 6 | Input and animation sequences out of `main.js`: 6a dead sequence code (#218); 6b `CardInput` + descriptor `input` (ADR 0003 addendum) | #162 | A1 ratchet |

Phase 0 comes first. Phases 1, 2 and 5 touch separate files and can run in parallel. Phase 3 follows 1, phase 4 follows 3, and phase 6 comes last.
