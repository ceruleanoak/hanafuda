# ADR 0005: Render layers are named, and only Card3D writes them

**Status:** accepted (2026-12-04)

## Context
Draw order comes from each card's `renderLayer`, then `z`. Three files wrote that field: `Card3DManager` (6 writes), `Card3D` and the zone configs in `LayoutManager`, which used bare numbers (1, 2, 3, 5, 6, 10). The writes disagreed with each other (#174):
- Assigning a card to a zone set `renderLayer` but left `homeRenderLayer` at its default of 3. When a tween ended, `Card3D` restored `renderLayer = homeRenderLayer`, so every hand card fell to layer 3, the field's layer, after its first tween.
- A dragged card only raised `z`, never its layer. Field cards drew on top of the card in your hand.
- Lifting a card for an animation saved the *current* layer as its home. If the card was already lifted, layer 10 became its home, and only the zone write that happened before the lift hid this.

## Decision
- **`RENDER_LAYERS`** (`src/utils/renderLayers.js`) is the frozen table of layers: `DECK 1`, `TRICK 2`, `FIELD 3` (field and teyaku), `HAND 5` and `PLAYED_CARD 5`, `DRAWN_CARD 6`, `HOVER 7`, `HELD 8` and `ANIMATION 10`. Zone configs use these names.
- **Only `Card3D` writes layers** (A7, now at 0):
  - `setLayer(layer)` sets the home zone's layer. It throws on a value that isn't in `RENDER_LAYERS`. A card in flight keeps `ANIMATION` and takes the new layer when it lands.
  - `liftToAnimationLayer()` puts the card on `ANIMATION` until it lands.
  - `settleLayer()` returns the card to its home layer. It runs when a tween ends, when a spring arrives and on `snapToHome()`. Display zones (`DISPLAY_ZONES`: drawn card, opponent's played card) stay lifted.
- **Hover and hold are derived, not stored.** `getDrawLayer()` returns `HELD` while `isDragging`, `HOVER` while `isHovered`, and `renderLayer` otherwise. `Card3DManager.getVisibleCards()` sorts by it, and hit testing walks that same order, so the card drawn on top is always the card that receives the click. A tween that finishes while the card is held can't drop it.
- **Shadows follow lift.** `getLift()` is `LIFT.HELD` (50) while held, `LIFT.HOVER` (20) while hovered, `z` on the animation layer, and 0 at rest. `CardRenderer.drawLiftShadow` draws a soft, offset shadow that grows with lift. Cards at rest keep the flat drop shadow.

## Consequences
- A new zone picks its layer from `RENDER_LAYERS`. A new layer is a contract change: add it to the table, keep the order test in `tests/render-layers.test.js` green, and amend this ADR.
- `homeRenderLayer` now always means "the home zone's layer", so code that lands a card never has to work out what to restore.
- Behaviour changes:
  - A card that changes zone while in flight now stays on top until it lands. Before, the zone write dropped it straight to the new zone's layer.
  - Deck cards keep layer 1 after a tween. Before, they could fall to 3.
  - With animations off, a capture no longer leaves the card stuck on the animation layer.
