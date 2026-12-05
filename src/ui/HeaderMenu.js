/**
 * Header ☰ menu (#167).
 *
 * Renders a list of item specs into a menu panel and owns its behaviour:
 * open/close, aria-expanded, Esc to close, arrow-key and Tab focus kept
 * inside the open menu, and closing on an outside click.
 *
 * Item spec:
 * {
 *   id: string,
 *   label: string,
 *   hint?: string,             // smaller second line under the label
 *   shortcut?: string,         // shown as <kbd>; the key handler lives with the caller
 *   checked?: () => boolean,   // makes the item a toggle (menuitemcheckbox)
 *   visible?: () => boolean,   // hidden when false; refresh() re-evaluates
 *   opensDialog?: boolean,     // focus stays with the dialog instead of returning to ☰
 *   onSelect: () => void
 * }
 */
export class HeaderMenu {
  constructor({ button, panel, items }) {
    this.button = button;
    this.panel = panel;
    this.items = items;
    this.elements = new Map();

    this.render();
    this.close({ restoreFocus: false });

    this.button.addEventListener('click', () => (this.isOpen() ? this.close() : this.open()));
    this.panel.addEventListener('keydown', (e) => this.onKeyDown(e));
    this.button.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && !this.isOpen()) {
        e.preventDefault();
        this.open();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (this.isOpen() && !this.panel.contains(e.target) && !this.button.contains(e.target)) {
        this.close({ restoreFocus: false });
      }
    });
  }

  render() {
    const doc = this.panel.ownerDocument;
    this.panel.replaceChildren();
    for (const item of this.items) {
      const el = doc.createElement('button');
      el.type = 'button';
      el.className = 'header-menu-item';
      el.dataset.item = item.id;
      el.setAttribute('role', item.checked ? 'menuitemcheckbox' : 'menuitem');
      el.tabIndex = -1;

      const label = doc.createElement('span');
      label.className = 'header-menu-label';
      label.textContent = item.label;
      el.append(label);

      if (item.shortcut) {
        const kbd = doc.createElement('kbd');
        kbd.textContent = item.shortcut;
        kbd.setAttribute('aria-hidden', 'true');
        el.setAttribute('aria-keyshortcuts', item.shortcut);
        el.append(kbd);
      }
      if (item.hint) {
        const hint = doc.createElement('span');
        hint.className = 'header-menu-hint';
        hint.textContent = item.hint;
        el.append(hint);
      }

      if (item.opensDialog) el.setAttribute('aria-haspopup', 'dialog');
      el.addEventListener('click', () => {
        this.close({ restoreFocus: !item.opensDialog });
        item.onSelect();
        this.refresh();
      });
      this.panel.append(el);
      this.elements.set(item.id, el);
    }
    this.refresh();
  }

  /** Re-evaluate visibility and toggle state (call after a mode switch or option change). */
  refresh() {
    for (const item of this.items) {
      const el = this.elements.get(item.id);
      el.hidden = item.visible ? !item.visible() : false;
      if (item.checked) el.setAttribute('aria-checked', String(Boolean(item.checked())));
    }
  }

  isOpen() {
    return !this.panel.hidden;
  }

  visibleElements() {
    return [...this.elements.values()].filter((el) => !el.hidden);
  }

  open() {
    this.refresh();
    this.panel.hidden = false;
    this.button.setAttribute('aria-expanded', 'true');
    this.visibleElements()[0]?.focus();
  }

  close({ restoreFocus = true } = {}) {
    const wasOpen = this.isOpen();
    this.panel.hidden = true;
    this.button.setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen) this.button.focus();
  }

  onKeyDown(e) {
    const els = this.visibleElements();
    const index = els.indexOf(this.panel.ownerDocument.activeElement);
    const focusAt = (i) => els[(i + els.length) % els.length]?.focus();

    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        this.close();
        break;
      case 'ArrowDown':
        e.preventDefault();
        focusAt(index + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusAt(index - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusAt(0);
        break;
      case 'End':
        e.preventDefault();
        focusAt(els.length - 1);
        break;
      case 'Tab':
        // Keep focus inside the open menu
        e.preventDefault();
        focusAt(index + (e.shiftKey ? -1 : 1));
        break;
      default:
        // Other keys bubble to the document shortcuts (N, H)
    }
  }
}
