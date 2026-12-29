/**
 * Plan 053 PRM-3: the hosted model ids, prices and read dates named in `image-generation`. Refreshed on 2026-12-29 with the move to
 * mcp-image@0.20.1: the Gemini and OpenAI facts were read that day, the Seedream facts were not. The next refresh has to touch this file.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = path.resolve(__dirname, '..', 'registry', 'skills', 'image-generation');
const read = (rel: string): string => readFileSync(path.join(DIR, rel), 'utf8');

describe('image-generation hosted versions (read 2026-12-29)', () => {
  const p = read('references/providers.md');

  it('carries the new read date, the pinned server and a what-changed list', () => {
    expect(p).toMatch(/Read on 2026-12-29/);
    expect(p).toMatch(/Prices read on 2026-12-29 \(Gemini and OpenAI\)/);
    expect(p).toMatch(/What changed since 2026-11-29/);
    expect(p).toContain('mcp-image@0.20.1');
    expect(read('references/parameters.md')).toContain('mcp-image@0.20.1');
  });

  it('names each model id the pinned server calls, and no other in its table', () => {
    for (const id of ['gemini-nano-banana-3', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst', 'dola-seedream-5-0-pro-260628']) expect(p, id).toContain(id);
    const glance = p.slice(p.indexOf('## At a glance'), p.indexOf('## What changed since'));
    expect(glance).not.toMatch(/nano-banana-2\.1|gemini-3-pro-image|gpt-image-2\.5|Pro model/);
  });

  it('gives the sizes of OpenAI without the experimental note, which the guide gives for GPT-Image-2.5 only', () => {
    expect(p.split(/\r?\n/).find(line => line.startsWith('| Sizes |'))).toBe('| Sizes | 1K, 2K, 4K | 1K, 2K, 4K | 1K, 2K; no 4K |');
  });

  it('promises PNG for a transparent background only where the server sets the format', () => {
    const row = read('references/parameters.md').split(/\r?\n/).find(line => line.startsWith('| `transparentBackground` |')) ?? '';
    expect(row).not.toContain('as PNG');
    expect(row).toMatch(/the server sets that format for OpenAI and none for Gemini/);
  });

  it('keeps each re-read price row, and says that no quality has its own Gemini price', () => {
    expect(p).toMatch(/Gemini `gemini-nano-banana-3`[^\n]*\$0\.0336[^\n]*\$0\.0504[^\n]*\$0\.113/);
    expect(p).toMatch(/\$1\.50 per 1M input tokens[^\n]*\$7\.50 per 1M/);
    expect(p).toMatch(/5,000 search requests a month[^\n]*\$14 per 1,000/);
    expect(p).toMatch(/\$30 per million image output tokens, \$8 per million image input tokens[^\n]*\$5 per million text input tokens/);
    expect(p).toMatch(/no usable price per image/);
  });

  it('keeps the Seedream rows on their old date, as not re-read', () => {
    expect(p).toMatch(/Seedream[^\n]*2026-10-09[^\n]*not re-read on 2026-12-29/i);
    for (const price of ['$0.045', '$0.09', '$0.003']) expect(p, price).toContain(price);
  });

  it('says what is not known of the new Gemini model, and keeps the older dated statements about other models', () => {
    expect(p).toMatch(/size table[^\n]*`gemini-nano-banana-3`[^\n]*not read/);
    expect(p).toContain('gemini-3.1-flash-image');
    expect(p).toContain('gemini-2.5-flash-image');
    expect(p).toMatch(/2027-03-15/);
  });
});
