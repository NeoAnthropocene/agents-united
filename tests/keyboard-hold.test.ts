import { describe, expect, it, vi } from 'vitest';
import { PassThrough } from 'node:stream';
import { dropKeys, keyboardHold, type KeyInput } from '../src/core/keyboard-hold.js';

/** Raw mode for as long as a menu or a command asks, and keys that no question is meant to get (ADR 0152). */

/** A terminal that records each mode that reaches it. */
function terminal(isTTY = true): { isTTY: boolean; modes: boolean[]; setRawMode: (mode: boolean) => unknown } {
  const modes: boolean[] = [];
  return { isTTY, modes, setRawMode: mode => modes.push(mode) };
}

describe('the hold', () => {
  it('switches raw mode on, off first so that it takes effect again after another program', () => {
    const input = terminal();
    const keyboard = keyboardHold(input);
    keyboard.hold();
    expect(input.modes).toEqual([false, true]);
    expect(keyboard.held).toBe(true);
    keyboard.hold();
    expect(input.modes).toEqual([false, true, false, true]);
  });

  it('keeps it on when a question switches it off, as clack does after each one', () => {
    const input = terminal();
    keyboardHold(input).hold();
    input.setRawMode(false);
    input.setRawMode(true);
    expect(input.modes).toEqual([false, true, true]);
  });

  it('release restores the method and switches it off, on first', () => {
    const input = terminal();
    const before = input.setRawMode;
    const keyboard = keyboardHold(input);
    keyboard.hold();
    keyboard.hold();
    input.modes.length = 0;
    keyboard.release();
    expect(input.modes).toEqual([true, false]);
    expect(input.setRawMode).toBe(before);
    expect(keyboard.held).toBe(false);
  });

  it('release without a hold switches it off too: a program of the menu starts in raw mode', () => {
    const input = terminal();
    keyboardHold(input).release();
    expect(input.modes).toEqual([true, false]);
  });

  it('does nothing without a terminal', () => {
    const input = terminal(false);
    const keyboard = keyboardHold(input);
    keyboard.hold();
    keyboard.release();
    expect(input.modes).toEqual([]);
    expect(keyboard.held).toBe(false);
  });

  it('does nothing where the stream has no raw mode', () => {
    const keyboard = keyboardHold({ isTTY: true });
    expect(() => { keyboard.hold(); keyboard.release(); }).not.toThrow();
    expect(keyboard.held).toBe(false);
  });
});

describe('keys that are dropped', () => {
  const stream = (): PassThrough & KeyInput => new PassThrough() as PassThrough & KeyInput;
  const names = (input: PassThrough): string[] => {
    const seen: string[] = [];
    input.on('keypress', (_text: string, key?: { name?: string }) => seen.push(key?.name ?? '?'));
    return seen;
  };
  const tick = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

  it('reach no question that is asked afterwards', async () => {
    const input = stream();
    const interrupt = vi.fn();
    const stop = dropKeys(input, interrupt);
    input.write('\r');
    input.write('y');
    await stop();
    const later = names(input);
    input.resume();
    await tick();
    expect(later).toEqual([]);
    expect(interrupt).not.toHaveBeenCalled();
    expect(input.listenerCount('keypress')).toBe(1);
  });

  it('a lone Esc is waited for: it is only known to be one a moment later', async () => {
    const input = stream();
    const stop = dropKeys(input, vi.fn());
    const seen = names(input);
    input.write('\x1b');
    await stop();
    expect(seen).toEqual(['escape']);
  });

  it('Ctrl+C is answered at once', async () => {
    const input = stream();
    const interrupt = vi.fn();
    const stop = dropKeys(input, interrupt);
    input.write('\x03');
    await tick();
    expect(interrupt).toHaveBeenCalledTimes(1);
    await stop();
  });

  it('the stream is paused again, so that it keeps no program open', async () => {
    const input = stream();
    await dropKeys(input, vi.fn())();
    expect(input.isPaused()).toBe(true);
  });
});
