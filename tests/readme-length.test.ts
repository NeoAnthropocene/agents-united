import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listMarkdownLinks } from '../src/core/markdown-links.js';

/**
 * The README is for a first-time reader. Details belong to the pages it links, credits to CREDITS.md and decisions to docs/adr/.
 * This test keeps it short, so that it does not grow back.
 */

const MAX_WORDS = 1800;
const readme = (): string => fs.readFileSync(path.resolve('README.md'), 'utf8').replace(/\r\n/g, '\n');

describe('README.md stays short', () => {
  it(`has at most ${MAX_WORDS} words; move details to a page under docs/`, () => {
    expect(readme().split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(MAX_WORDS);
  });

  it('names no decision record by number and links to none', () => {
    expect(readme()).not.toMatch(/\bADR[\s-]*\d/i);
    expect(listMarkdownLinks(readme()).map(link => link.target).filter(target => /docs\/adr\/\d/.test(target))).toEqual([]);
  });
});
