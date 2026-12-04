import { debugLogger } from '../utils/DebugLogger.js';

/**
 * Match game lays every card at a fixed grid position chosen by MatchGame,
 * scaled down so all 48 fit. Cards start face down.
 *
 * @param {object} card3DManager
 * @param {object} gameState - MatchGame.getState()
 * @param {{ toss: boolean }} opts - toss: play the Toss Across animation (end face down)
 */
export function placeMatchCards(card3DManager, gameState, { toss }) {
  const matchCardScale = gameState.cardScale || 1;
  gameState.allCards.forEach(cardData => {
    const card3D = card3DManager.cards.get(cardData.id);
    if (card3D && cardData.position) {
      card3D.homePosition = { x: cardData.position.x, y: cardData.position.y, z: 0 };
      card3D.baseScale = matchCardScale;
      card3D.scale = matchCardScale;
      card3D.targetScale = matchCardScale;
      card3D.faceUp = 0;
      card3D.setFaceUp(false);
    }
  });

  if (toss) {
    card3DManager.applyTossAcrossAnimation(false); // false = end face down
    return;
  }
  // No animation: put cards straight at their positions
  gameState.allCards.forEach(cardData => {
    const card3D = card3DManager.cards.get(cardData.id);
    if (card3D && cardData.position) {
      card3D.x = cardData.position.x;
      card3D.y = cardData.position.y;
      card3D.z = 0;
      card3D.faceUp = 0;
    }
  });
}

/** Entering Match starts a game straight away (no setup modal). */
export function enterMatchMode(app) {
  app.game.startNewGame(false, app.renderer.displayWidth, app.renderer.displayHeight);
  app.updateUI();

  app.card3DManager.setAnimationMode(app.gameOptions.get('animationMode'));
  app.card3DManager.initializeFromGameState(app.game.getState(), false);
  placeMatchCards(app.card3DManager, app.game.getState(), {
    toss: app.gameOptions.get('animationMode') === '3d' && !app.justSwitchedMode
  });

  app.justSwitchedMode = false;
  debugLogger.log('3dCards', '✨ Card3D system initialized for match game', null);
}
