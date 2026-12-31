/** What the home menu (or the catalogue) and the command that it starts tell each other (ADR 0152). */

/** Set for a command that the menu starts, and taken away by it at once: no other program is to see it. */
export const MENU_ENV = 'AGENTS_UNIVERSE_MENU';

/** The exit code of such a command for "back": Esc, a "No" or a Cancel row, with nothing changed. */
export const BACK_CODE = 75;
