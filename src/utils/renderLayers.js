/**
 * Render layers: the single draw-order contract for every card (rule A7, ADR 0005).
 *
 * Cards draw in ascending layer order, then by z, then by home index and id
 * (Card3DManager.getVisibleCards). Hit testing walks the same order backwards,
 * so the card drawn on top is the card that receives the click.
 *
 * Zone layers come from LayoutManager zone configs. Only Card3D writes
 * renderLayer/homeRenderLayer, through setLayer(), liftToAnimationLayer() and
 * settleLayer().
 * HOVER and HELD are never stored: Card3D.getDrawLayer() derives them from
 * isHovered/isDragging, so finishing a tween can't drop a held card.
 */
export const RENDER_LAYERS = Object.freeze({
  DECK: 1,
  TRICK: 2,
  FIELD: 3,        // field grid and teyaku rows: the table
  HAND: 5,
  PLAYED_CARD: 5,  // opponent's played-card display shares the hand layer
  DRAWN_CARD: 6,
  HOVER: 7,        // hovered hand card, above its neighbours
  HELD: 8,         // grabbed or dragged card, above every zone
  ANIMATION: 10    // display animations and capture arcs, above everything
});

const KNOWN_LAYERS = new Set(Object.values(RENDER_LAYERS));

export function isRenderLayer(layer) {
  return KNOWN_LAYERS.has(layer);
}

/**
 * How high a card is lifted off the table, in the same units as Card3D.z.
 * Shadows grow with lift, so a held card reads as higher than a hovered one.
 */
export const LIFT = Object.freeze({
  HOVER: 20,
  HELD: 50
});

/** Zones whose cards stay on the animation layer between tweens. */
export const DISPLAY_ZONES = Object.freeze(['drawnCard', 'opponentPlayedCard']);
