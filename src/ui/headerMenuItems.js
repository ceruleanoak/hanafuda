/**
 * Items for the header ☰ menu (#167). Mode-specific items are shown when the
 * current mode's descriptor lists them in `menuItems` (ADR 0003).
 */
import { getMode } from '../modes/registry.js';
import { MENU_COPY } from '../data/copy.js';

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
  if (!confirmFn(MENU_COPY.bombRule.confirm[next])) return false;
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
      ...MENU_COPY.help,
      shortcut: 'H',
      checked: () => Boolean(app.helpMode),
      onSelect: () => app.toggleHelpMode()
    },
    {
      id: 'bombRule',
      label: MENU_COPY.bombRule.label,
      hint: MENU_COPY.bombRule.hint,
      checked: () => Boolean(app.gameOptions.get('bombVariationEnabled')),
      visible: () => modeHas('bombRule'),
      onSelect: () => toggleBombRule(app, confirmFn)
    },
    {
      id: 'variations',
      ...MENU_COPY.variations,
      opensDialog: true,
      visible: () => modeHas('variations'),
      onSelect: () => app.showVariationsModal()
    },
    { id: 'cardBack', ...MENU_COPY.cardBack, opensDialog: true, onSelect: () => app.showCardBackModal() },
    { id: 'options', ...MENU_COPY.options, opensDialog: true, onSelect: () => app.showOptionsModal() },
    {
      id: 'animator',
      ...MENU_COPY.animator,
      opensDialog: true,
      visible: () => debug,
      onSelect: () => app.showAnimationTester()
    },
    { id: 'newGame', ...MENU_COPY.newGame, shortcut: 'N', opensDialog: true, onSelect: () => app.showRoundModal() }
  ];
}
