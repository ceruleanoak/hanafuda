/**
 * LayoutManager - Calculates card positions for different zones
 * Uses fixed anchor points for predictable animations
 */

import { RENDER_LAYERS } from './renderLayers.js';

// Offset for header height (50px to account for the game header covering the game area)
const HEADER_OFFSET = 50;

// Reference viewport the fixed layout constants are designed for. When the actual
// viewport is smaller (e.g. the browser is zoomed in, or the window is small), the
// whole board is uniformly scaled down so cards never overlap or overflow. At or
// above this size the layout is unchanged (scale clamped to 1).
const REFERENCE_WIDTH = 1024;
const REFERENCE_HEIGHT = 560;
const MIN_UI_SCALE = 0.35;

// Capture piles (#176): the pile slot plus two peeking cards. The z step only
// orders the pile; it stays far below the 1px "at home" threshold in Card3D.
export const PILE_MAX_VISIBLE = 3;
const PILE_Z_STEP = 0.01;

export class LayoutManager {
  constructor(cardWidth = 100, cardHeight = 140) {
    this.cardWidth = cardWidth;
    this.cardHeight = cardHeight;
  }

  /**
   * Calculate positions for all cards in a zone
   * @param {Array} cards - Cards to layout
   * @param {Object} zoneConfig - Configuration for the zone
   * @param {boolean} useAnimations - Whether animations are enabled (affects centering)
   * @returns {Array} Array of {x, y, z, index} positions
   */
  layout(cards, zoneConfig, useAnimations = true) {
    if (cards.length === 0) return [];

    switch (zoneConfig.type) {
      case 'stack':
        return this.layoutStack(cards, zoneConfig);
      case 'row':
        return this.layoutRow(cards, zoneConfig, useAnimations);
      case 'grid':
        return this.layoutGrid(cards, zoneConfig, useAnimations);
      case 'fan':
        return this.layoutFan(cards, zoneConfig);
      case 'pile':
        return this.layoutPile(cards, zoneConfig);
      case 'arc':
        return this.layoutArc(cards, zoneConfig, useAnimations);
      default:
        return this.layoutRow(cards, zoneConfig, useAnimations);
    }
  }

  /**
   * Stack layout - cards stacked on top of each other with slight offset
   */
  layoutStack(cards, config) {
    const { position, offset = { x: 0.5, y: 0.5, z: 0.2 } } = config;

    return cards.map((card, i) => ({
      x: position.x + (i * offset.x),
      y: position.y + (i * offset.y),
      z: i * offset.z,
      index: i
    }));
  }

  /**
   * Row layout - cards in a horizontal row
   */
  layoutRow(cards, config, useAnimations) {
    const { anchorPoint, spacing = 115, centerX } = config;

    // Always center the layout for consistent positioning
    const totalWidth = cards.length * spacing;
    const startX = (centerX || anchorPoint.x) - totalWidth / 2;
    const y = anchorPoint.y;

    return cards.map((card, i) => ({
      x: startX + (i * spacing),
      y: y,
      z: 0,
      index: i
    }));
  }

  /**
   * Grid layout - cards in rows and columns
   */
  layoutGrid(cards, config, useAnimations) {
    const { anchorPoint, spacing = 115, maxPerRow = 8, rowSpacing = 160, useFixedPositions = false } = config;

    let startX;
    if (useFixedPositions) {
      // Always use fixed grid positions (8 slots) - consistent regardless of animation state
      const totalWidth = maxPerRow * spacing;
      startX = (config.centerX || anchorPoint.x) - totalWidth / 2;
    } else {
      // Center based on actual card count in first row
      const firstRowCount = Math.min(cards.length, maxPerRow);
      const totalWidth = firstRowCount * spacing;
      startX = (config.centerX || anchorPoint.x) - totalWidth / 2;
    }

    const startY = anchorPoint.y;

    return cards.map((card, i) => {
      // If using fixed positions, use the card's gridSlot if available
      const slotIndex = (useFixedPositions && card.gridSlot !== undefined) ? card.gridSlot : i;
      const row = Math.floor(slotIndex / maxPerRow);
      const col = slotIndex % maxPerRow;

      return {
        x: startX + (col * spacing),
        y: startY + (row * rowSpacing),
        z: row * 0.5, // Each row gets slightly higher z to prevent overlap
        index: slotIndex
      };
    });
  }

  /**
   * Fan layout - cards fanned out with offset
   */
  layoutFan(cards, config) {
    const { position, fanOffset = { x: 8, y: 8, z: 2 }, maxVisible = 5 } = config;

    // Only show last N cards
    const startIndex = Math.max(0, cards.length - maxVisible);
    const visibleCards = cards.slice(startIndex);

    return cards.map((card, i) => {
      if (i < startIndex) {
        // Hidden cards at bottom of stack
        return {
          x: position.x,
          y: position.y,
          z: i * 0.1,
          index: i
        };
      } else {
        // Visible cards fanned out
        const visibleIndex = i - startIndex;
        return {
          x: position.x + (visibleIndex * fanOffset.x),
          y: position.y + (visibleIndex * fanOffset.y),
          z: visibleIndex * fanOffset.z,
          index: i
        };
      }
    });
  }

  /**
   * Pile layout - a capture pile (#176). The last `maxVisible` cards (3) show:
   * the oldest of them sits on the pile slot and the newer ones peek out by
   * `peekOffset`, newest on top. Every older card is hidden on the pile slot.
   * z rises with capture order, so a hidden card never draws above a visible one
   * and a card that stays on the pile slot never moves, it only gets covered.
   */
  layoutPile(cards, config) {
    const { position, peekOffset = { x: 8, y: 8 }, maxVisible = PILE_MAX_VISIBLE } = config;
    const firstVisible = Math.max(0, cards.length - maxVisible);

    return cards.map((card, i) => {
      const slot = Math.max(0, i - firstVisible); // 0 = pile slot, then the peeks
      return {
        x: position.x + slot * peekOffset.x,
        y: position.y + slot * peekOffset.y,
        z: i * PILE_Z_STEP,
        index: i
      };
    });
  }

  /**
   * Arc layout - cards arranged in a gentle arc
   */
  layoutArc(cards, config, useAnimations) {
    const {
      anchorPoint,
      arcRadius = 800,
      arcSpan = 800,
      spacing = 100,
      centerX
    } = config;

    if (cards.length === 0) return [];

    // Calculate arc parameters
    const totalArcLength = (cards.length - 1) * spacing;
    const angleSpan = totalArcLength / arcRadius; // radians

    // Always center the arc for consistent positioning
    const startX = (centerX || anchorPoint.x) - arcSpan / 2;
    const startY = anchorPoint.y;

    return cards.map((card, i) => {
      // Calculate angle for this card
      const t = cards.length === 1 ? 0.5 : i / (cards.length - 1);
      const angle = -angleSpan / 2 + (angleSpan * t);

      // Calculate position on arc
      const arcX = startX + (i * spacing);
      const arcY = startY - (arcRadius - arcRadius * Math.cos(angle));

      return {
        x: arcX,
        y: arcY,
        z: 0,
        index: i
      };
    });
  }

  /**
   * Get zone configuration for a given zone name and viewport dimensions
   * Supports N-player layouts (2, 3, or 4 players)
   *
   * @param {string} zoneName - Zone name (e.g., 'player0Hand', 'field', 'playerTrick')
   * @param {number} viewportWidth - Viewport width
   * @param {number} viewportHeight - Viewport height
   * @param {number} playerCount - Number of players (2, 3, or 4)
   * @param {boolean} useAnimations - Whether animations are enabled (default: true)
   * @returns {Object} Zone configuration object
   */
  static getZoneConfig(zoneName, viewportWidth, viewportHeight, playerCount = 2, useAnimations = true) {
    // Validate inputs
    if (typeof zoneName !== 'string') {
      console.error(`Invalid zoneName: ${zoneName} (expected string)`);
      return {};
    }
    if (![2, 3, 4].includes(playerCount)) {
      console.warn(`Invalid playerCount: ${playerCount}, defaulting to 2`);
      playerCount = 2;
    }

    // Convert legacy zone names to indexed names
    const legacyMap = {
      'playerHand': 'player0Hand',
      'opponentHand': 'player1Hand',
      'playerTrick': 'player0Trick',
      'opponentTrick': 'player1Trick'
    };
    zoneName = legacyMap[zoneName] || zoneName;

    // Compute the global UI scale, then author the layout at a "design" viewport
    // (actual / scale, which is >= the reference size) and multiply every position
    // and spacing by the scale. This guarantees the rows never collapse together:
    // when the real viewport is smaller than the reference, the whole board is
    // computed at the roomy reference size and uniformly scaled down to fit.
    const uiScale = LayoutManager.getUiScale(viewportWidth, viewportHeight);
    viewportWidth = viewportWidth / uiScale;
    viewportHeight = viewportHeight / uiScale;

    const centerX = viewportWidth / 2;
    const centerY = viewportHeight / 2;
    const margin = 30;

    // Base configs shared across all modes
    const baseConfigs = {
      drawnCard: {
        type: 'stack',
        position: { x: centerX, y: 90 + HEADER_OFFSET }, // Center-top of screen
        offset: { x: 0, y: 0, z: 0 },
        faceUp: 1,
        renderLayer: RENDER_LAYERS.DRAWN_CARD // Above every zone to show prominently
      },

      opponentPlayedCard: {
        type: 'stack',
        position: { x: centerX, y: 120 + HEADER_OFFSET }, // Center-top of screen, below drawnCard
        offset: { x: 0, y: 0, z: 0 },
        faceUp: 1,
        renderLayer: RENDER_LAYERS.PLAYED_CARD // Below drawnCard but above most other elements
      },

      field: {
        type: 'grid',
        // Center field vertically between player hand (viewportHeight - 170) and opponent hand (40)
        anchorPoint: { x: 100, y: (viewportHeight - 130) / 2 + HEADER_OFFSET },
        centerX: centerX,
        spacing: 115,
        maxPerRow: 9,
        rowSpacing: 180, // Increased from default 160 to prevent overlap (card height is 140)
        useFixedPositions: true,
        faceUp: 1,
        renderLayer: RENDER_LAYERS.FIELD
      }
    };

    // Generate configs based on player count
    // Uses unified indexed naming for all player counts
    const getPlayerHandConfigs = () => {
      if (playerCount === 2) {
        // 2-Player Layout: P0 bottom, P1 top (uses indexed names for consistency)
        return {
          player0Hand: {
            type: 'row',
            anchorPoint: { x: 50, y: viewportHeight - 170 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 115,
            maxCards: 8,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.HAND,
            hoverLift: 20
          },
          player1Hand: {
            type: 'row',
            anchorPoint: { x: 50, y: 40 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 115,
            maxCards: 8,
            faceUp: 0,
            renderLayer: RENDER_LAYERS.HAND
          },
          player0Trick: {
            type: 'pile',
            position: { x: viewportWidth - 162, y: viewportHeight - 170 + HEADER_OFFSET },
            peekOffset: { x: 8, y: 8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player1Trick: {
            type: 'pile',
            position: { x: viewportWidth - 162, y: 40 + HEADER_OFFSET },
            peekOffset: { x: 8, y: 8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player0Teyaku: {
            type: 'row',
            anchorPoint: { x: 50, y: viewportHeight - 240 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          },
          player1Teyaku: {
            type: 'row',
            anchorPoint: { x: 50, y: 110 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          }
        };
      } else if (playerCount === 3) {
        // 3-Player Layout: P0 bottom, P1 top-left, P2 top-right
        return {
          ...baseConfigs,
          player0Hand: {
            type: 'row',
            anchorPoint: { x: 50, y: viewportHeight - 170 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 115,
            maxCards: 7,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.HAND,
            hoverLift: 20
          },
          player1Hand: {
            type: 'fan',
            position: { x: 150, y: 100 + HEADER_OFFSET },
            fanOffset: { x: 8, y: -8, z: 2 },
            maxVisible: 5,
            faceUp: 0,
            renderLayer: RENDER_LAYERS.HAND
          },
          player2Hand: {
            type: 'fan',
            position: { x: viewportWidth - 150, y: 100 + HEADER_OFFSET },
            fanOffset: { x: -8, y: -8, z: 2 },
            maxVisible: 5,
            faceUp: 0,
            renderLayer: RENDER_LAYERS.HAND
          },
          player0Trick: {
            type: 'pile',
            position: { x: viewportWidth - 162, y: viewportHeight - 170 + HEADER_OFFSET },
            peekOffset: { x: 8, y: 8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player1Trick: {
            type: 'pile',
            position: { x: margin + 50, y: 150 + HEADER_OFFSET },
            peekOffset: { x: 8, y: -8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player2Trick: {
            type: 'pile',
            position: { x: viewportWidth - margin - 50, y: 150 + HEADER_OFFSET },
            peekOffset: { x: -8, y: -8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player0Teyaku: {
            type: 'row',
            anchorPoint: { x: 50, y: viewportHeight - 240 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          },
          player1Teyaku: {
            type: 'row',
            anchorPoint: { x: 150, y: 220 + HEADER_OFFSET },
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          },
          player2Teyaku: {
            type: 'row',
            anchorPoint: { x: viewportWidth - 150, y: 220 + HEADER_OFFSET },
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          }
        };
      } else if (playerCount === 4) {
        // 4-Player Layout: You (bottom-center), Opponent1 (left-center), Opponent2 (top-center), Opponent3 (right-center)
        // Trick piles in four corners: You (bottom-right), Opponent1 (bottom-left), Opponent2 (top-left), Opponent3 (top-right)
        // Deck integrated into field grid at position 0
        return {
          ...baseConfigs,
          player0Hand: {
            type: 'row',
            anchorPoint: { x: 50, y: viewportHeight - 170 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 115,
            maxCards: 5,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.HAND,
            hoverLift: 20
          },
          player1Hand: {
            type: 'fan',
            position: { x: 80, y: centerY + HEADER_OFFSET },
            fanOffset: { x: 8, y: 8, z: 2 },
            maxVisible: 5,
            faceUp: 0,
            renderLayer: RENDER_LAYERS.HAND
          },
          player2Hand: {
            type: 'row',
            anchorPoint: { x: 50, y: 100 + HEADER_OFFSET },
            centerX: centerX,
            spacing: 115,
            maxCards: 5,
            faceUp: 0,
            renderLayer: RENDER_LAYERS.HAND
          },
          player3Hand: {
            type: 'fan',
            position: { x: viewportWidth - 80, y: centerY + HEADER_OFFSET },
            fanOffset: { x: -8, y: 8, z: 2 },
            maxVisible: 5,
            faceUp: 0,
            renderLayer: RENDER_LAYERS.HAND
          },
          player0Trick: {
            type: 'pile',
            position: { x: viewportWidth - 162, y: viewportHeight - 170 + HEADER_OFFSET },
            peekOffset: { x: -8, y: -8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player1Trick: {
            type: 'pile',
            position: { x: margin + 50, y: viewportHeight - 170 + HEADER_OFFSET },
            peekOffset: { x: 8, y: -8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player2Trick: {
            type: 'pile',
            position: { x: margin + 50, y: 80 + HEADER_OFFSET },
            peekOffset: { x: -8, y: 8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player3Trick: {
            type: 'pile',
            position: { x: viewportWidth - margin - 50, y: 80 + HEADER_OFFSET },
            peekOffset: { x: -8, y: 8 },
            maxVisible: PILE_MAX_VISIBLE,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.TRICK
          },
          player0Teyaku: {
            type: 'row',
            anchorPoint: { x: 50, y: viewportHeight - 240 + HEADER_OFFSET },
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          },
          player1Teyaku: {
            type: 'row',
            anchorPoint: { x: 80, y: centerY + 100 + HEADER_OFFSET },
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          },
          player2Teyaku: {
            type: 'row',
            anchorPoint: { x: 50, y: 170 + HEADER_OFFSET },
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          },
          player3Teyaku: {
            type: 'row',
            anchorPoint: { x: viewportWidth - 80, y: centerY + 100 + HEADER_OFFSET },
            spacing: 60,
            maxCards: 4,
            faceUp: 1,
            renderLayer: RENDER_LAYERS.FIELD
          }
        };
      }
    };

    const handConfigs = getPlayerHandConfigs();
    const allConfigs = { ...baseConfigs, ...handConfigs };

    // Return specific zone config (mapped from design space back to actual pixels)
    if (!allConfigs[zoneName]) {
      console.error(`Zone config not found: ${zoneName}. Available: ${Object.keys(allConfigs).join(', ')}`);
      // Return a default row config as fallback
      return LayoutManager._scaleConfig({
        type: 'row',
        anchorPoint: { x: 50, y: centerY },
        centerX: centerX,
        spacing: 115,
        faceUp: 1,
        renderLayer: RENDER_LAYERS.HAND
      }, uiScale);
    }
    return LayoutManager._scaleConfig(allConfigs[zoneName], uiScale);
  }

  /**
   * Compute the global UI scale for a viewport. Returns 1 at or above the
   * reference design size and shrinks (down to MIN_UI_SCALE) for smaller
   * viewports so the entire board scales uniformly to fit.
   */
  static getUiScale(viewportWidth, viewportHeight) {
    if (!viewportWidth || !viewportHeight) return 1;
    const fit = Math.min(viewportWidth / REFERENCE_WIDTH, viewportHeight / REFERENCE_HEIGHT);
    return Math.max(MIN_UI_SCALE, Math.min(1, fit));
  }

  /**
   * Return a copy of a zone config mapped from design space back to actual pixels
   * by multiplying every position, spacing and offset by `s`. A no-op when s === 1.
   * (Positions are authored at design = actual / s, so position * s = actual.)
   */
  static _scaleConfig(config, s) {
    if (!config || s === 1) return config;
    const scalePoint = (p) => p ? {
      x: p.x * s,
      y: p.y * s,
      ...(p.z !== undefined ? { z: p.z } : {})
    } : p;
    const scaled = { ...config };
    if (config.position) scaled.position = scalePoint(config.position);
    if (config.anchorPoint) scaled.anchorPoint = scalePoint(config.anchorPoint);
    if (config.centerX !== undefined) scaled.centerX = config.centerX * s;
    if (config.spacing !== undefined) scaled.spacing = config.spacing * s;
    if (config.rowSpacing !== undefined) scaled.rowSpacing = config.rowSpacing * s;
    if (config.arcRadius !== undefined) scaled.arcRadius = config.arcRadius * s;
    if (config.arcSpan !== undefined) scaled.arcSpan = config.arcSpan * s;
    if (config.hoverLift !== undefined) scaled.hoverLift = config.hoverLift * s;
    if (config.fanOffset) scaled.fanOffset = { x: config.fanOffset.x * s, y: config.fanOffset.y * s, z: config.fanOffset.z };
    if (config.peekOffset) scaled.peekOffset = { x: config.peekOffset.x * s, y: config.peekOffset.y * s };
    if (config.offset) scaled.offset = { x: config.offset.x * s, y: config.offset.y * s, z: config.offset.z };
    return scaled;
  }

  /**
   * Helper: Get all zone names for a given player count
   * Uses unified indexed naming for all player counts
   */
  static getZoneNamesForPlayerCount(playerCount) {
    const baseZones = ['deck', 'drawnCard', 'opponentPlayedCard', 'field'];
    const playerZones = [];

    // Add indexed zone names for all players
    for (let i = 0; i < playerCount; i++) {
      playerZones.push(`player${i}Hand`);
      playerZones.push(`player${i}Trick`);
      playerZones.push(`player${i}Teyaku`);
    }

    return [...baseZones, ...playerZones];
  }

  /**
   * Helper: Convert 2-player zone names to N-player names
   * playerHand → player0Hand, opponentHand → player1Hand, etc.
   */
  static getZoneName(zoneOrIndex, playerIndex = null) {
    if (typeof zoneOrIndex === 'number') {
      // Called with playerIndex only - return hand and trick zones
      return [`player${zoneOrIndex}Hand`, `player${zoneOrIndex}Trick`];
    }

    // Legacy zone name conversion
    const legacyMap = {
      'playerHand': 'player0Hand',
      'opponentHand': 'player1Hand',
      'playerTrick': 'player0Trick',
      'opponentTrick': 'player1Trick'
    };

    return legacyMap[zoneOrIndex] || zoneOrIndex;
  }
}
