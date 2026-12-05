/**
 * Round-scoped timers for game flow (AI turns, bomb plays, round end).
 * A game calls cancelScheduled from its per-round start, so a callback the
 * last round left pending can't edit the new round's hands or field (#207).
 */

/** setTimeout tied to `owner`'s current round. */
export function schedule(owner, fn, ms) {
  owner.scheduled ??= new Set();
  const id = setTimeout(() => {
    owner.scheduled.delete(id);
    fn();
  }, ms);
  owner.scheduled.add(id);
  return id;
}

/** Cancel every callback `owner` still has pending. */
export function cancelScheduled(owner) {
  if (!owner.scheduled) return;
  for (const id of owner.scheduled) clearTimeout(id);
  owner.scheduled.clear();
}
