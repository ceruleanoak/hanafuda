/**
 * TrickListUI - Displays available yaku (trick/scoring combinations) for current game mode
 * Renders yaku with their required cards at half size with proper color highlighting
 */

import { HANAFUDA_DECK } from '../data/cards.js';
import { KOIKOI_YAKU_TABLE } from '../game/Yaku.js';
import { SAKURA_YAKU_TABLE } from '../game/SakuraYaku.js';
import { DEKIYAKU_TABLE } from '../game/Dekiyaku.js';

export class TrickListUI {
  constructor(cardRenderer) {
    this.cardRenderer = cardRenderer;
    this.isVisible = false;
    this.gameMode = 'koikoi'; // Will be set by main.js
  }

  /**
   * Show trick list modal for current game mode
   */
  show(gameMode) {
    this.gameMode = gameMode;
    this.isVisible = true;

    const modal = document.getElementById('trick-list-modal');
    if (modal) {
      modal.classList.add('visible');
      this.updateContent(gameMode);

      // Render the cards after a brief delay to ensure DOM is ready
      setTimeout(() => this.renderTrickCards(), 50);
    }
  }

  /**
   * Hide trick list modal
   */
  hide() {
    this.isVisible = false;
    const modal = document.getElementById('trick-list-modal');
    if (modal) {
      modal.classList.remove('visible');
    }
  }

  /**
   * Update modal content based on game mode
   */
  updateContent(gameMode) {
    const content = document.getElementById('trick-list-content');
    if (!content) return;

    let yakuList = [];
    let layoutMode = 'standard';

    switch(gameMode) {
      case 'koikoi':
        yakuList = this.getKoikoiYaku();
        layoutMode = 'detailed';
        break;
      case 'sakura':
        yakuList = this.getSakuraYaku();
        layoutMode = 'compact';
        break;
      case 'hachihachi':
        yakuList = this.getHachihachiYaku();
        layoutMode = 'detailed';
        break;
      case 'match':
        yakuList = this.getMatchYaku();
        layoutMode = 'compact';
        break;
      case 'shop':
        yakuList = this.getKoikoiYaku();
        layoutMode = 'detailed';
        break;
    }

    content.innerHTML = this.renderYakuLayout(yakuList, layoutMode, gameMode);
  }

  /**
   * Get Koi-Koi yaku definitions from the scoring table in Yaku.js,
   * with card lists derived from HANAFUDA_DECK
   */
  getKoikoiYaku() {
    return KOIKOI_YAKU_TABLE.map(({ eligible, ...yaku }) => ({
      ...yaku,
      cards: HANAFUDA_DECK.filter(eligible).map(c => c.id)
    }));
  }

  /**
   * Sakura yaku from the scoring table in SakuraYaku.js
   */
  getSakuraYaku() {
    return SAKURA_YAKU_TABLE.map(({ displayName, description, type, cards, penalty }) => ({
      name: displayName, description, type, cards, points: `-${penalty}`
    }));
  }

  /**
   * Hachi-Hachi dekiyaku from the scoring table in Dekiyaku.js
   */
  getHachihachiYaku() {
    return DEKIYAKU_TABLE;
  }

  /**
   * Get Match Game trick definitions
   */
  getMatchYaku() {
    return [
      { name: 'Any Match', points: '1-20 ea', type: 'match', cards: [1, 2, 5, 6, 9, 10] }
    ];
  }

  /**
   * Render yaku layout - single simple list for all modes
   */
  renderYakuLayout(yakuList, layoutMode, gameMode) {
    let html = '<div class="trick-list-items">';

    yakuList.forEach(yaku => {
      // Add data-description attribute for tooltip hover on modes with descriptions
      const hasDescription = yaku.description && ['sakura', 'koikoi', 'hachihachi'].includes(gameMode);
      const tooltipAttr = hasDescription ? ` data-description="${yaku.description}"` : '';

      html += `<div class="trick-entry${hasDescription ? ' has-tooltip' : ''}"${tooltipAttr}>`;
      html += `<div class="trick-header">`;
      html += `<div class="trick-name">${yaku.name}</div>`;
      html += `<span class="trick-pts">${yaku.points}</span>`;
      html += `</div>`;
      html += `<div class="trick-cards-row">`;

      // Show required cards - very small
      yaku.cards.slice(0, 8).forEach(cardId => {
        html += `<canvas class="trick-card-tiny" data-card-id="${cardId}" data-type="${yaku.type}"></canvas>`;
      });

      if (yaku.cards.length > 8) {
        html += `<span class="card-more">+${yaku.cards.length - 8}</span>`;
      }

      html += `</div>`;
      html += `</div>`;
    });

    html += '</div>';
    return html;
  }

  /**
   * Render cards in trick list after modal is displayed
   */
  renderTrickCards() {
    // Render tiny cards - scale down from full size
    this.renderCardSet('.trick-card-tiny', 28, 40);
  }

  /**
   * Render a set of cards with given dimensions
   */
  renderCardSet(selector, displayWidth, displayHeight) {
    const cards = document.querySelectorAll(selector);

    cards.forEach(canvas => {
      const cardId = parseInt(canvas.dataset.cardId);

      // Set canvas dimensions to render full-size then scale down
      const dpr = window.devicePixelRatio || 1;
      const fullCardWidth = 100;  // Default card width
      const fullCardHeight = 140; // Default card height

      canvas.width = fullCardWidth * dpr;
      canvas.height = fullCardHeight * dpr;

      // Get card data
      const card = HANAFUDA_DECK.find(c => c.id === cardId);

      if (card && this.cardRenderer) {
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        // Draw full-size card
        this.cardRenderer.drawCard(ctx, card, 0, 0, false, false, 1.0);
      }

      // Scale the canvas display size down
      canvas.style.width = displayWidth + 'px';
      canvas.style.height = displayHeight + 'px';
    });
  }
}
