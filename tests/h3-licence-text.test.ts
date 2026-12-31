// What we tell a user about the MiniMax H3 licence: the request form exists, a request is not a licence, and no text calls it
// free. The model card also keeps the clothes rule that our own runs gave.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => fs.readFileSync(path.resolve('registry/skills', file), 'utf8').replace(/\r\n/g, '\n');
const FORM = 'https://platform.minimax.io/h3-license';
const CARD = 'generative-media-prompting/references/models/minimax-h3.md';
const PAGES = [
  CARD,
  'generative-media-prompting/references/local-scenarios.md',
  'creative-tech-triage/references/workflows/index.md',
  'story-animation/references/film.md',
  'product-label-wrap/references/route.md',
];

describe('MiniMax H3 licence text', () => {
  it.each(PAGES)('%s names the request form, says a request is not a licence, and never calls it free', file => {
    const text = read(file);
    expect(text).toContain(FORM);
    expect(text).toMatch(/a request is not a granted licence/i);
    expect(text).toContain('never an agent');
    for (let at = text.indexOf('h3-license'); at >= 0; at = text.indexOf('h3-license', at + 1)) {
      expect(text.slice(Math.max(0, at - 300), at + 300)).not.toMatch(/\bfree\b/i);
    }
  });

  it('keeps the clothes rule on the card', () => {
    expect(read(CARD)).toMatch(/every piece of clothing with (its )?colour and material/i);
  });
});
