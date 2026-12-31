/**
 * The keyboard of a menu or of a command that asks (ADR 0152). While raw mode is on, Ctrl+C is a key of the program that reads it. While
 * it is off, it is a signal to every program of the terminal, also to the ones that started us.
 */
import { emitKeypressEvents, type Key } from 'node:readline';

export interface RawInput {
  isTTY?: boolean;
  setRawMode?: (mode: boolean) => unknown;
}

export interface KeyboardHold {
  readonly held: boolean;
  /** Raw mode on, and on it stays: a later `setRawMode(false)` does nothing. Calling it again puts it back after another program. */
  hold(): void;
  /** The terminal as another program expects it. */
  release(): void;
}

export function keyboardHold(input: RawInput): KeyboardHold {
  let original: RawInput['setRawMode'];
  const terminal = (): boolean => input.isTTY === true && typeof input.setRawMode === 'function';
  return {
    get held() {
      return original !== undefined;
    },
    hold() {
      if (!terminal()) return;
      const method = original ??= input.setRawMode!;
      input.setRawMode = mode => (mode ? method.call(input, true) : input);
      // Node does nothing when it thinks that the mode is on already, also after another program changed it.
      method.call(input, false);
      method.call(input, true);
    },
    release() {
      if (!terminal()) return;
      if (original) input.setRawMode = original;
      original = undefined;
      // On first, for the same reason: a program that the menu started is in raw mode without having asked for it.
      input.setRawMode!(true);
      input.setRawMode!(false);
    },
  };
}

export type KeyInput = NodeJS.ReadableStream & { isPaused(): boolean };

/** A lone Esc is known to be one only after the pause that Node waits for the rest of a key. */
const ESCAPE_WAIT_MS = 600;

/**
 * Reads the keyboard while nothing is asked, so that no key reaches the next question. Ctrl+C calls `interrupt`. The answer stops the
 * reading; await it before the next question.
 */
export function dropKeys(input: KeyInput, interrupt: () => void): () => Promise<void> {
  let loneEscape = false;
  let known: (() => void) | undefined;
  const key = (_text: string | undefined, pressed?: Key): void => {
    loneEscape = false;
    known?.();
    if (pressed?.ctrl && pressed.name === 'c') interrupt();
  };
  const data = (chunk: Buffer | string): void => {
    loneEscape = String(chunk) === '\x1b';
  };
  emitKeypressEvents(input);
  input.on('keypress', key);
  input.on('data', data);
  input.resume();
  return async () => {
    // What is in the buffer already is read first.
    await new Promise(resolve => setImmediate(resolve));
    if (loneEscape) {
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, ESCAPE_WAIT_MS);
        known = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    input.off('keypress', key);
    input.off('data', data);
    input.pause();
  };
}
