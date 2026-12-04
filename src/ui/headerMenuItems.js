/**
 * Items for the header ☰ menu (#167). Mode-specific items are shown when the
 * current mode's descriptor lists them in `menuItems` (ADR 0003).
 */
import { getMode } from '../modes/registry.js';

/** Dev tools (Animator) show only with ?debug in the URL. */
export function isDebugEnabled(search = globalThis.location?.search ?? '') {
  return new URLSearchParams(search).has('debug');
}

/**
 * Turn the bomb rule on or off. It changes the deal, so it starts a new game;
 * nothing changes unless the player agrees.
 */
export function toggleBombRule(app, confirmFn = globalThis.confirm) {
  const next = !app.gameOptions.get('bombVariationEnabled');
  const verb = next ? 'Turning on' : 'Turning off';
  if (!confirmFn(`${verb} the bomb rule starts a new game. Continue?`)) return false;
  app.gameOptions.set('bombVariationEnabled', next);
  app.game.updateOptions(app.gameOptions);
  app.showRoundModal();
  return true;
}

/**
 * @param {object} app - the Game orchestrator (main.js)
 * @param {{ debug: boolean, confirmFn?: (msg: string) => boolean }} opts
 */
export function buildHeaderMenuItems(app, { debug, confirmFn } = {}) {
  const modeHas = (item) => getMode(app.currentGameMode).menuItems.includes(item);
  return [
    {
      id: 'help',
      label: 'Help',
      hint: 'Highlight cards you can match',
      shortcut: 'H',
      checked: () => Boolean(app.helpMode),
      onSelect: () => app.toggleHelpMode()
    },
    {
      id: 'bombRule',
      label: 'Bomb rule (experimental)',
      hint: 'Have 2 or 3 cards of a month in hand and the rest of that month on the field? Play one to take all four and get blank bomb cards back (playing a bomb card passes). Hands start at 10 cards.',
      checked: () => Boolean(app.gameOptions.get('bombVariationEnabled')),
      visible: () => modeHas('bombRule'),
      onSelect: () => toggleBombRule(app, confirmFn)
    },
    {
      id: 'variations',
      label: 'Game Variations…',
      visible: () => modeHas('variations'),
      onSelect: () => app.showVariationsModal()
    },
    { id: 'cardBack', label: 'Card Back…', onSelect: () => app.showCardBackModal() },
    { id: 'options', label: 'Options…', onSelect: () => app.showOptionsModal() },
    {
      id: 'animator',
      label: 'Animator (dev)',
      visible: () => debug,
      onSelect: () => app.showAnimationTester()
    },
    { id: 'newGame', label: 'New Game', shortcut: 'N', onSelect: () => app.showRoundModal() }
  ];
}
