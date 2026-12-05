import { debugLogger } from '../utils/DebugLogger.js';
import { INPUT_STYLES, DOUBLE_CLICK } from '../modes/registry.js';
import { MatchFlipInput } from './MatchFlipInput.js';

const DRAG_THRESHOLD = 5;        // px the pointer moves before a press becomes a drag
const DRAG_LIFT = 50;            // z of a card following the pointer
const SELECTED_LIFT = 30;        // z of a hand card selected for click-to-match
const DROP_TARGET_SCALE = 1.2;   // a matching field card under the dragged card grows
const RETURN_MS = 300;           // cancelled drag: tween back home
const GAJI_PULSE_MS = 500;
const PLAYER_HAND = 'player0Hand';
const FIELD = 'field';

/** Phases where the `play` style accepts presses. */
const SELECT_PHASES = new Set(['select_hand', 'select_field', 'select_drawn_match', 'gaji_selection']);

/**
 * Canvas input (roadmap phase 6b, #162): turns mouse gestures on the board
 * into game calls, and owns the input state (hover, press/drag, drop target,
 * selected card, gaji pulse). main.js creates it and wires it in; the mode
 * descriptor's `input` field picks the behaviour, so there are no mode
 * branches here (A2).
 */
export class CardInput {
  /**
   * @param {object} deps
   * @param {HTMLCanvasElement} deps.canvas
   * @param {object} deps.card3DManager
   * @param {object} deps.renderer - displayWidth/Height, ctx, cardRenderer
   * @param {() => object} deps.getGame - the active game
   * @param {() => object} deps.getMode - the active mode descriptor
   * @param {() => void} deps.onChange - refresh the UI after a move
   * @param {(text: string) => void} deps.showStatus - game-over status line (Match)
   */
  constructor({ canvas, card3DManager, renderer, getGame, getMode, onChange, showStatus }) {
    this.canvas = canvas;
    this.card3DManager = card3DManager;
    this.renderer = renderer;
    this.getGame = getGame;
    this.getMode = getMode;
    this.onChange = onChange;

    this.hoverX = -1;
    this.hoverY = -1;
    this.hoveredCard3D = null;

    this.draggedCard3D = null;     // card pressed, and maybe being dragged
    this.draggedCardData = null;
    this.dragStartX = -1;
    this.dragStartY = -1;
    this.isDragging = false;       // the press has moved past DRAG_THRESHOLD
    this.dropTargetCard3D = null;  // matching field card under the dragged card
    this.pointerId = undefined;    // the pointer holding the press

    this.selectedCard3D = null;    // hand card selected for click-to-match (stays raised)

    this.gajiPulseCard3D = null;
    this.gajiPulseInterval = null;

    this.flip = new MatchFlipInput({ getGame, card3DManager, renderer, onChange, showStatus });
  }

  get game() {
    return this.getGame();
  }

  get input() {
    return this.getMode().input;
  }

  /**
   * Pointer events cover mouse, pen and touch (BUG-11). A press captures the
   * pointer, so the release arrives even outside the canvas (#206).
   */
  attach() {
    this.canvas.addEventListener('pointerdown', (e) => this.handlePointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.handlePointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.handlePointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this.handlePointerLeave(e));
    this.canvas.addEventListener('pointerleave', (e) => this.handlePointerLeave(e));
    this.canvas.addEventListener('dblclick', (e) => this.handleDoubleClick(e));
  }

  toCanvas(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  // ---------------------------------------------------------------- gestures

  /**
   * One press at a time: while a card is pressed, other pointers (a second
   * finger) are ignored, so they can't take over or strand it.
   */
  isOtherPointer(event) {
    return this.draggedCard3D !== null && this.pointerId !== undefined &&
      event?.pointerId !== undefined && event.pointerId !== this.pointerId;
  }

  handlePointerDown(event) {
    if (this.draggedCard3D) return; // a press is already in progress
    const { x, y } = this.toCanvas(event);

    if (this.input.style === INPUT_STYLES.FLIP) {
      this.flip.press(x, y);
      return;
    }

    const gameState = this.game.getState();
    if (!SELECT_PHASES.has(gameState.phase)) return;

    const card3D = this.card3DManager.getCardAtPosition(x, y);
    if (!card3D) return;

    const isHandCard = card3D.homeZone === PLAYER_HAND;
    const isFieldCard = card3D.homeZone === FIELD;
    if (!this.canPress(gameState, card3D, isHandCard, isFieldCard)) {
      debugLogger.log('gameState', `🚫 Card press blocked in ${gameState.phase}`, {
        cardName: card3D.cardData.name,
        cardZone: card3D.homeZone
      });
      return;
    }

    // Field cards are never dragged: a press on one tries the match/capture
    if (isFieldCard) {
      if (this.game.selectCard(card3D.cardData, 'field')) {
        this.onChange();
      }
      return;
    }

    if (this.hoveredCard3D) {
      this.hoveredCard3D.setHovered(false);
      this.hoveredCard3D = null;
    }

    this.draggedCard3D = card3D;
    this.draggedCardData = card3D.cardData;
    this.dragStartX = x;
    this.dragStartY = y;
    this.isDragging = false; // becomes true once the pointer moves
    this.pointerId = event.pointerId;
    // card3D.isDragging (the held layer) waits for the drag threshold, so a
    // plain click doesn't lift the card (#206)
    if (event.pointerId !== undefined && this.canvas.setPointerCapture) {
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone: pointerleave cancels the press instead
      }
    }
  }

  /** Which cards a press may pick up in each select phase. */
  canPress(gameState, card3D, isHandCard, isFieldCard) {
    switch (gameState.phase) {
      case 'select_hand':
        return isHandCard;
      case 'select_field':
      case 'select_drawn_match':
        return isHandCard || isFieldCard;
      case 'gaji_selection':
        // Field cards to capture, or the selected gaji card itself to cancel
        if (isFieldCard) return true;
        return isHandCard && gameState.selectedCards?.length > 0 &&
          card3D.cardData.id === gameState.selectedCards[0].id;
      default:
        return false;
    }
  }

  handlePointerMove(event) {
    if (this.isOtherPointer(event)) return;
    const { x, y } = this.toCanvas(event);
    this.hoverX = x;
    this.hoverY = y;

    if (!this.draggedCard3D) return;

    if (!this.isDragging && Math.hypot(x - this.dragStartX, y - this.dragStartY) > DRAG_THRESHOLD) {
      this.isDragging = true;
      this.draggedCard3D.isDragging = true;
      debugLogger.log('gameState', `Started dragging: ${this.draggedCardData.name}`, null);
    }

    if (this.isDragging) {
      this.draggedCard3D.x = x;
      this.draggedCard3D.y = y;
      this.draggedCard3D.z = DRAG_LIFT;
      this.updateDropTarget();
    }
  }

  handlePointerUp(event) {
    if (this.isOtherPointer(event)) return;
    if (event.pointerType === 'touch') {
      // A finger has no hover: don't leave the last touched card lifted
      this.hoverX = -1;
      this.hoverY = -1;
    }
    if (!this.draggedCard3D) return;
    const { x, y } = this.toCanvas(event);

    if (this.isOutsideBoard(x, y)) {
      this.cancelDrag(); // released outside the canvas (pointer capture)
    } else if (!this.isDragging) {
      this.releaseClick();
    } else if (this.dropTargetCard3D) {
      this.dropOnMatch();
    } else if (this.draggedCard3D.homeZone === PLAYER_HAND) {
      this.dropOnTable(x, y);
    } else {
      this.cancelDrag();
    }
  }

  /**
   * Pointer left the canvas or the browser took it over. With pointer capture
   * a press doesn't get here until it ends; without it (or on pointercancel)
   * any press, dragged or not, is cancelled so it can't linger (#206).
   */
  handlePointerLeave(event) {
    if (this.isOtherPointer(event)) return;
    this.hoverX = -1;
    this.hoverY = -1;
    if (this.draggedCard3D) {
      this.cancelDrag();
    }
  }

  isOutsideBoard(x, y) {
    return x < 0 || y < 0 || x > this.renderer.displayWidth || y > this.renderer.displayHeight;
  }

  /** True when the game already has this hand card selected. */
  isSelected(card) {
    return this.game.getState().selectedCards?.[0]?.id === card.id;
  }

  /**
   * Select a hand card for a drop. A card already selected by an earlier
   * click stays selected: selecting it again means "place it", which the
   * game refuses while it has a match (BUG-07).
   */
  selectForDrop(card) {
    return this.isSelected(card) || this.game.selectCard(card, 'player');
  }

  /** A drag released over a matching field card: play the hand card onto it. */
  dropOnMatch() {
    const target = this.dropTargetCard3D;
    debugLogger.log('gameState', `Card dropped on match: ${this.draggedCardData.name} → ${target.cardData.name}`, null);
    target.targetScale = target.baseScale;

    // Select the hand card (unless an earlier click did), then the field card
    let played = false;
    if (this.selectForDrop(this.draggedCardData)) {
      const phase = this.game.getState().phase;
      if (phase === 'select_field' || phase === 'gaji_selection') {
        played = this.game.selectCard(target.cardData, 'field');
      } else {
        played = true; // the selection itself played the card (bomb, multi-play)
      }
      this.onChange();
    }

    if (played) {
      this.endPress();
      this.clearSelected();
    } else {
      this.cancelDrag(); // never leave the card where it was dropped (BUG-07)
    }
  }

  /** A drag released away from any match: place the card on the field if it has no match. */
  dropOnTable(x, y) {
    if (this.isPositionInPlayerHandZone(y)) {
      debugLogger.log('gameState', `Card dropped over hand area - returning to hand`, null);
      this.cancelDrag();
      return;
    }

    const { field } = this.game.getState();
    const matches = field.filter(fc => fc.month === this.draggedCardData.month);
    if (matches.length > 0) {
      debugLogger.log('gameState', `Card has ${matches.length} match(es) - cannot place on field, returning to hand`, null);
      this.cancelDrag();
      return;
    }

    debugLogger.log('gameState', `Card dragged to field: ${this.draggedCardData.name}`, null);
    let placed = false;
    if (this.selectForDrop(this.draggedCardData)) {
      const phase = this.game.getState().phase;
      if (phase === 'select_field') {
        placed = this.game.placeCardOnField(this.draggedCardData);
        debugLogger.log('gameState', placed ? `✅ Card placed on field` : `❌ Failed to place card`, null);
      } else {
        // Out of the select phases, the selection itself played the card
        // (bomb pass, gaji with no targets); still selecting (gaji targets)
        // means it wasn't, and it goes home
        placed = !SELECT_PHASES.has(phase);
      }
      this.onChange();
    }

    if (placed) {
      this.endPress();
      this.clearSelected();
    } else {
      this.cancelDrag();
    }
  }

  /** A press released without dragging: a click. */
  releaseClick() {
    const clickedCard3D = this.draggedCard3D;
    const clickedCardData = this.draggedCardData;
    const clickedZone = clickedCard3D.homeZone;
    this.endPress();

    if (clickedZone === PLAYER_HAND) {
      if (!this.game.selectCard(clickedCardData, 'player')) {
        debugLogger.log('gameState', `Hand card selection failed - ${this.game.getState().message}`, null);
        return;
      }
      if (this.game.getState().phase === 'select_field') {
        // Still waiting for a field card: keep this card raised
        if (this.selectedCard3D && this.selectedCard3D !== clickedCard3D) {
          this.selectedCard3D.z = 0;
        }
        this.selectedCard3D = clickedCard3D;
        this.selectedCard3D.z = SELECTED_LIFT;
      } else {
        this.clearSelected(); // the card was played
      }
      this.onChange();
    } else if (clickedZone === FIELD) {
      if (this.game.selectCard(clickedCardData, 'field')) {
        this.clearSelected();
        this.onChange();
      }
    }
  }

  handleDoubleClick(event) {
    const { x, y } = this.toCanvas(event);
    const card3D = this.card3DManager.getCardAtPosition(x, y);
    if (!card3D || card3D.homeZone !== PLAYER_HAND) return;

    const card = card3D.cardData;
    const gameState = this.game.getState();

    switch (this.input.doubleClick) {
      case DOUBLE_CLICK.PLACE_UNMATCHED:
        this.placeUnmatched(card, gameState);
        break;
      case DOUBLE_CLICK.AUTO_MATCH:
        // The first click has already selected the card (#199)
        if (gameState.phase === 'select_hand' || gameState.phase === 'select_field') {
          if (this.game.autoMatchCard(card)) {
            this.clearSelected();
            this.onChange();
          }
        }
        break;
      default:
        break;
    }
  }

  /** Double-click places a hand card with no field match. */
  placeUnmatched(card, gameState) {
    if (gameState.phase !== 'select_hand') return;
    if (gameState.field.some(fc => fc.month === card.month)) return;

    if (!this.game.selectCard(card, 'player')) return;
    const updated = this.game.getState();
    if (updated.phase === 'select_field' && updated.drawnCardMatches.length === 0) {
      if (this.game.placeCardOnField(card)) {
        this.onChange();
      }
    }
  }

  // ------------------------------------------------------------ drag helpers

  /** Clear the press/drag state (the card stays where it is). */
  endPress() {
    if (this.draggedCard3D) {
      this.draggedCard3D.isDragging = false;
    }
    this.draggedCard3D = null;
    this.draggedCardData = null;
    this.isDragging = false;
    this.dropTargetCard3D = null;
    this.pointerId = undefined;
  }

  /** Cancel a press or drag and send the card back home. */
  cancelDrag() {
    if (!this.draggedCard3D) return;

    if (this.dropTargetCard3D) {
      this.dropTargetCard3D.targetScale = this.dropTargetCard3D.baseScale;
    }
    const { homePosition } = this.draggedCard3D;
    this.draggedCard3D.tweenTo({ x: homePosition.x, y: homePosition.y, z: 0 }, RETURN_MS, 'easeOutCubic');
    this.endPress();
  }

  clearSelected() {
    if (this.selectedCard3D) {
      this.selectedCard3D.z = 0;
      this.selectedCard3D = null;
    }
  }

  /** The player hand sits at the bottom of the board (LayoutManager anchor: height - 170). */
  isPositionInPlayerHandZone(y) {
    const handY = this.renderer.displayHeight - 170;
    const cardHeight = 140;
    return y >= handY - cardHeight / 2 - 20 && y <= this.renderer.displayHeight;
  }

  /**
   * The drop target is the matching field card that the dragged card overlaps
   * most closely. Users align cards by overlap, so a centre-only catch radius
   * feels broken.
   */
  updateDropTarget() {
    if (!this.draggedCard3D || !this.isDragging) return;

    const { field } = this.game.getState();
    const { width: cardW, height: cardH } = this.renderer.cardRenderer.getCardDimensions();
    const dragScale = this.draggedCard3D.getScale ? this.draggedCard3D.getScale() : 1;
    let newDropTarget = null;
    let bestDistSq = Infinity;

    for (const fieldCard of field) {
      if (fieldCard.month !== this.draggedCardData.month) continue;
      const fieldCard3D = this.card3DManager.cards.get(fieldCard.id);
      if (!fieldCard3D) continue;

      const fieldScale = fieldCard3D.getScale ? fieldCard3D.getScale() : 1;
      const dx = Math.abs(this.hoverX - fieldCard3D.x);
      const dy = Math.abs(this.hoverY - fieldCard3D.y);
      const overlapX = (cardW * dragScale + cardW * fieldScale) / 2;
      const overlapY = (cardH * dragScale + cardH * fieldScale) / 2;

      if (dx < overlapX && dy < overlapY) {
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          newDropTarget = fieldCard3D;
        }
      }
    }

    if (newDropTarget !== this.dropTargetCard3D) {
      if (this.dropTargetCard3D) {
        this.dropTargetCard3D.targetScale = this.dropTargetCard3D.baseScale;
      }
      this.dropTargetCard3D = newDropTarget;
      if (this.dropTargetCard3D) {
        this.dropTargetCard3D.targetScale = this.dropTargetCard3D.baseScale * DROP_TARGET_SCALE;
      }
    }
  }

  // --------------------------------------------------------- per-frame sync

  /** Called every frame: hover state and the flip style's floating texts. */
  update(deltaTime) {
    this.updateCardHoverState();
    if (this.input.style === INPUT_STYLES.FLIP) {
      // updateUI doesn't sync a flip mode, so a gaji pulse left over from
      // Sakura is stopped here
      if (this.gajiPulseCard3D) this.stopGajiPulse();
      this.flip.update(deltaTime);
    }
  }

  /** Draw input overlays on top of the board. */
  render() {
    if (this.input.style === INPUT_STYLES.FLIP) {
      this.flip.render();
    }
  }

  /**
   * Called when the UI refreshes: drop the selection once the game leaves
   * select_field, and pulse the gaji card while one is being placed.
   */
  syncSelection(state) {
    if (this.input.style === INPUT_STYLES.FLIP) return;

    if (this.selectedCard3D && state.phase !== 'select_field') {
      this.clearSelected();
    }

    if (state.phase === 'gaji_selection' && state.selectedCards?.length > 0) {
      const gajiCard3D = this.card3DManager.cards.get(state.selectedCards[0].id);
      if (gajiCard3D && gajiCard3D !== this.gajiPulseCard3D) {
        this.startGajiPulse(gajiCard3D);
      }
    } else if (this.gajiPulseCard3D) {
      this.stopGajiPulse();
    }
  }

  /**
   * Only hand cards get the hover lift. While a hand card is selected, other
   * hand cards don't; during gaji_selection only the gaji card does.
   */
  updateCardHoverState() {
    if (this.isDragging || this.hoverX < 0 || this.hoverY < 0) {
      this.clearHover();
      return;
    }

    const card3D = this.card3DManager.getCardAtPosition(this.hoverX, this.hoverY);
    const gameState = this.game.getState();
    const isHoverable = card3D &&
      card3D.homeZone === PLAYER_HAND &&
      card3D !== this.dropTargetCard3D &&
      !(this.selectedCard3D && card3D !== this.selectedCard3D) &&
      !(gameState.phase === 'gaji_selection' && gameState.selectedCards?.length > 0 &&
        card3D.cardData.id !== gameState.selectedCards[0].id);

    if (isHoverable && card3D !== this.hoveredCard3D) {
      if (this.hoveredCard3D) this.hoveredCard3D.setHovered(false);
      card3D.setHovered(true);
      this.hoveredCard3D = card3D;
    } else if (!isHoverable) {
      this.clearHover();
    }
  }

  clearHover() {
    if (this.hoveredCard3D) {
      this.hoveredCard3D.setHovered(false);
      this.hoveredCard3D = null;
    }
  }

  startGajiPulse(card3D) {
    this.stopGajiPulse();
    this.gajiPulseCard3D = card3D;
    let isScaledUp = false;
    this.gajiPulseInterval = setInterval(() => {
      if (!this.gajiPulseCard3D) {
        this.stopGajiPulse();
        return;
      }
      const card = this.gajiPulseCard3D;
      card.targetScale = isScaledUp ? card.baseScale : card.baseScale * card.hoverScale;
      isScaledUp = !isScaledUp;
    }, GAJI_PULSE_MS);
  }

  stopGajiPulse() {
    if (this.gajiPulseInterval) {
      clearInterval(this.gajiPulseInterval);
      this.gajiPulseInterval = null;
    }
    if (this.gajiPulseCard3D) {
      this.gajiPulseCard3D.targetScale = this.gajiPulseCard3D.baseScale;
      this.gajiPulseCard3D = null;
    }
  }
}
