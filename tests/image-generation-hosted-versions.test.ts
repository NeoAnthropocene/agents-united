/**
 * Plan 053 PRM-3: the hosted model ids, prices and read dates named in `image-generation` were refreshed on 2026-11-29 against
 * the makers' own pages and the pinned server's published source (mcp-image@0.18.0). The next refresh has to touch this file.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = path.resolve(__dirname, '..', 'registry', 'skills', 'image-generation');
const read = (rel: string): string => readFileSync(path.join(DIR, rel), 'utf8');

describe('image-generation hosted versions (read 2026-11-29)', () => {
  const p = read('references/providers.md');

  it('carries the new read date, the pinned server and a what-changed list', () => {
    expect(p).toMatch(/Read on 2026-11-29/);
    expect(p).toMatch(/Prices read on 2026-11-29 \(Gemini and OpenAI\)/);
    expect(p).toMatch(/What changed since 2026-10-09/);
    expect(p).toContain('mcp-image@0.18.0');
    expect(read('references/parameters.md')).toContain('mcp-image@0.18.0');
  });

  it('names each model id the pinned server calls', () => {
    for (const id of ['gemini-nano-banana-2.1', 'gemini-3-pro-image', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'dola-seedream-5-0-pro-260628']) expect(p, id).toContain(id);
  });

  it('keeps each re-read price row', () => {
    expect(p).toMatch(/Gemini `gemini-nano-banana-2\.1`[^\n]*\$0\.0336[^\n]*\$0\.0504[^\n]*\$0\.113/);
    expect(p).toMatch(/Gemini `gemini-3-pro-image`[^\n]*\$0\.134[^\n]*\$0\.134[^\n]*\$0\.24/);
    expect(p).toMatch(/\$0\.0011/);
    expect(p).toMatch(/5,000 search requests a month[^\n]*\$14 per 1,000/);
    expect(p).toMatch(/\$30 per million image output tokens, \$8 per million image input tokens[^\n]*\$5 per million text input tokens/);
    expect(p).toMatch(/no figure per image is published/);
  });

  it('keeps the Seedream rows on their old date, as not re-read', () => {
    expect(p).toMatch(/Seedream[^\n]*2026-10-09[^\n]*not re-read on 2026-11-29/i);
    for (const price of ['$0.045', '$0.09', '$0.003']) expect(p, price).toContain(price);
  });

  it('states what is deprecated or newer upstream that the pinned server does not follow', () => {
    expect(p).toContain('gemini-3.1-flash-image');
    expect(p).toContain('gemini-2.5-flash-image');
    expect(p).toMatch(/2027-03-15/);
  });
});
