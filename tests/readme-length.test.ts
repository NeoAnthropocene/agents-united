import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listMarkdownLinks } from '../src/core/markdown-links.js';

/**
 * The README is for a first-time reader. Details belong to the pages it links, credits to CREDITS.md and decisions to docs/adr/.
 * This test keeps it short, so that it does not grow back.
 */

const MAX_WORDS = 1800;
/** A word holds a letter or a digit: the frame of a screen example and the marks of a table are not words. */
const words = (text: string): number => text.split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token)).length;
const readme = (): string => fs.readFileSync(path.resolve('README.md'), 'utf8').replace(/\r\n/g, '\n');

describe('README.md stays short', () => {
  it(`has at most ${MAX_WORDS} words; move details to a page under docs/`, () => {
    expect(words(readme())).toBeLessThanOrEqual(MAX_WORDS);
  });

  it('names no decision record by number and links to none', () => {
    expect(readme()).not.toMatch(/\bADR[\s-]*\d/i);
    expect(listMarkdownLinks(readme()).map(link => link.target).filter(target => /docs\/adr\/\d/.test(target))).toEqual([]);
  });
});

describe('the film in README.md', () => {
  it('is a picture with text in the same paragraph, or GitHub puts its own player there and its app shows a bare link', () => {
    const paragraphs = readme().split(/\n{2,}/).filter(text => text.includes('github.com/user-attachments/assets/'));
    expect(paragraphs).toHaveLength(1);
    const linkedPicture = /\[!\[[^\]]+\]\((?<picture>[^)]+)\)\]\(https:\/\/github\.com\/user-attachments\/assets\/[\w-]+\)/;
    const picture = linkedPicture.exec(paragraphs[0])?.groups?.picture ?? '';
    expect(fs.existsSync(path.resolve(picture))).toBe(true);
    expect(picture).not.toBe('');
    expect(words(paragraphs[0].replace(linkedPicture, '').replace(/<[^>]+>/g, ''))).toBeGreaterThan(0);
  });
});
