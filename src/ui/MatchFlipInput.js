import { debugLogger } from '../utils/DebugLogger.js';

const FLIP_MS = 300;
const MISMATCH_DELAY_MS = 1500;
const FLOATING_TEXT_MS = 3000;
const FADE_MS = 1000;

/**
 * Input for the `flip` style (Match): a press flips the card, a pair of the
 * same month celebrates with floating text, a mismatch flips back.
 * Moved out of main.js in roadmap phase 6b.
 */
export class MatchFlipInput {
  /**
   * @param {object} deps
   * @param {() => object} deps.getGame
   * @param {object} deps.card3DManager
   * @param {object} deps.renderer - displayWidth, ctx
   * @param {() => void} deps.onChange - refresh the UI after a move
   * @param {(text: string) => void} deps.showStatus - game-over status line
   */
  constructor({ getGame, card3DManager, renderer, onChange, showStatus }) {
    this.getGame = getGame;
    this.card3DManager = card3DManager;
    this.renderer = renderer;
    this.onChange = onChange;
    this.showStatus = showStatus;
    this.floatingTexts = []; // {text, x, y, opacity, age, maxAge}
  }

  press(x, y) {
    const card3D = this.card3DManager.getCardAtPosition(x, y);
    if (!card3D) return;
    const game = this.getGame();
    const cardData = card3D.cardData;
    debugLogger.log('gameState', `Match game card clicked: ${cardData.id}`, { x, y });

    if (!game.handleCardClick(cardData.id)) return;

    card3D.tweenTo({ faceUp: 1 }, FLIP_MS, 'easeOutQuad', null, 0.5);
    cardData.state = 'faceup';

    const { flippedCards } = game.getState();
    if (flippedCards.length === 2) {
      const [card1, card2] = flippedCards;
      if (card1.month === card2.month) {
        this.handleMatchedCards(card1, card2);
      } else {
        setTimeout(() => this.flipCardsBack(card1, card2), MISMATCH_DELAY_MS);
      }
    }
    this.onChange();
  }

  handleMatchedCards(card1, card2) {
    const card3D1 = this.card3DManager.cards.get(card1.id);
    const card3D2 = this.card3DManager.cards.get(card2.id);
    if (!card3D1 || !card3D2) {
      debugLogger.logError('Card3D not found for matched pair', { id1: card1.id, id2: card2.id });
      return;
    }
    debugLogger.log('gameState', `Match found!`, { card1: card3D1.cardData.name, card2: card3D2.cardData.name });

    this.addFloatingMatchText(card1.month);
    this.onChange();

    const gameState = this.getGame().getState();
    if (gameState.gameOver) {
      this.showStatus(gameState.message);
    }
  }

  flipCardsBack(card1, card2) {
    const card3D1 = this.card3DManager.cards.get(card1.id);
    const card3D2 = this.card3DManager.cards.get(card2.id);
    if (!card3D1 || !card3D2) return;

    card3D1.tweenTo({ faceUp: 0 }, FLIP_MS, 'easeOutQuad', null, 0.5);
    card3D2.tweenTo({ faceUp: 0 }, FLIP_MS, 'easeOutQuad', null, 0.5);
    card1.state = 'facedown';
    card2.state = 'facedown';
  }

  addFloatingMatchText(month) {
    this.floatingTexts.push({
      text: `${month} Match!`,
      x: this.renderer.displayWidth / 2,
      y: 100,
      opacity: 1.0,
      age: 0,
      maxAge: FLOATING_TEXT_MS
    });
  }

  /** Age and fade the floating texts. */
  update(deltaTime) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i];
      t.age += deltaTime * 1000;
      if (t.age > t.maxAge - FADE_MS) {
        t.opacity = 1.0 - (t.age - (t.maxAge - FADE_MS)) / FADE_MS;
      }
      if (t.age >= t.maxAge) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  /** Draw the floating texts on top of the board. */
  render() {
    if (this.floatingTexts.length === 0) return;
    const ctx = this.renderer.ctx;
    ctx.save();
    for (const t of this.floatingTexts) {
      ctx.globalAlpha = t.opacity;
      ctx.fillStyle = '#FFD700';
      ctx.strokeStyle = '#FF6347';
      ctx.font = 'bold 48px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }
}
