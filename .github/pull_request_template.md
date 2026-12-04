## What and why
<!-- One change class per PR (see docs/architecture.md "Change classes"). -->

Closes #

## Architecture checklist
- [ ] `npm run build` passes (ratchet + tests + build)
- [ ] No pattern budget raised; file budget raised only via a `budget(<file>): +N - reason` commit (never `main.js`)
- [ ] New behaviour placed per "Where does code go?" (Path A / B / C: ___)
- [ ] Rules change → tests added in `tests/` (A10)
- [ ] Rule numbers in data tables, player text as copy keys, mode differences in the descriptor
- [ ] Contract change (events, descriptor shape, seat state) → ADR in `docs/adr/`
- [ ] `--update` run only if this PR deliberately extracted or migrated code

## Verification
<!-- Tests run, and what was checked in the browser. -->

## Independent review
<!-- Merge gate (docs/architecture.md): fresh reviewer verdict on the final commit. -->
- Verdict: APPROVE / CHANGES REQUESTED
- Reviewed commit: <sha>
- Blocking findings and how they were resolved:
