# ADR 0001: Enforce architecture with a down-only ratchet

**Status:** accepted (2026-12-03)

## Context
Logic for one decision kept ending up in several places, and the copies diverged:
- koi-koi round resolution exists in 4 functions, and the post-capture flow is copied 8 times (#175);
- yaku points were hardcoded in 3 files (#156, #158);
- card point values are defined in 5;
- render layers are stored twice (#174).

`main.js` is about 4,900 lines with dozens of mode branches. Review alone didn't stop this, and more modes and UI features are planned.

## Decision
- Port the build ratchet from the ascii-roguelike project: per-file character budgets that only move down.
- Extend it with **pattern budgets**: per-rule counts of known violations that may only shrink, and are fully enforced at 0.
- Rules and their rationale live in `docs/architecture.md`.
- The check runs in `npm run build` (and therefore deploy) and in CI on every PR.
- Existing violations are baselined, not fixed in one go. Each roadmap phase fixes one area and then takes its counter to 0.

## Consequences
- Adding behaviour to `main.js` or the game classes, or adding a new violation, fails the build. The fix is to put the code in the right module, not to raise the budget.
- Regex rules can produce false positives. Those are handled with a reviewed `arch-ok(<rule>): <reason>` marker, or by tightening the rule with a test in `tests/check-architecture.test.js`.
- Baselines are taken from `main` together with the then-open PRs #171–#173, so those PRs merge without tripping the budgets. Afterwards, run `--update` once to pick up the reductions they bring (A8 drops by 2).
