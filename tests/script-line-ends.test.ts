import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// A Windows checkout holds scripts with CRLF. Vitest could not load one that starts with #! ("Invalid or unexpected token").
const FIXTURE = path.resolve('tests/fixtures/line-ends/crlf-hashbang.mjs');
interface Script { answer: number; line(): string }

describe('a script with a #! line and Windows line ends', () => {
  it('is the case under test', () => {
    expect(fs.readFileSync(FIXTURE, 'utf8').startsWith('#!/usr/bin/env node\r\n')).toBe(true);
  });

  it.each([['a path', FIXTURE], ['a file address', pathToFileURL(FIXTURE).href]])('loads from %s and keeps its line numbers', async (_, target) => {
    const script = await import(target) as Script;
    expect(script.answer).toBe(42);
    expect(script.line()).toMatch(/crlf-hashbang\.mjs:3:/);
  });
});
