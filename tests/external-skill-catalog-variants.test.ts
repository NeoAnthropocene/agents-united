import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * Plan 053, IMG-4: the image entries of `external-skill-catalog` and the check script for the responsive
 * illustration variants (references/svg-illustration-variants.md). The script is run as a child process on small SVG
 * fixtures written to a temporary folder. Nothing here uses the network or the upstream repositories.
 */

const ROOT = process.cwd();
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', 'external-skill-catalog');
const SCRIPT = path.join(SKILL_DIR, 'scripts', 'check-variant.mjs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-variant-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

let counter = 0;

interface Run {
  status: number | null;
  out: string;
}

/** Writes `svg` to the temporary folder and runs the script on it with the given extra arguments. */
function check(svg: string, args: string[] = ['--prefix', 'xx-']): Run {
  const file = path.join(tmp, `fixture-${counter++}.svg`);
  fs.writeFileSync(file, svg);
  return run([file, ...args]);
}

function run(args: string[]): Run {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 30_000 });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
}

const SIZES: [number, number][] = [[1440, 480], [960, 540], [480, 360], [480, 480], [480, 600]];

/** A clean variant of the given size: prefixed ids, a gradient used through url(#id), a `<use>` of a local id. */
function variant(width: number, height: number, extra = '', viewBox = `0 0 ${width} ${height}`): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">`
    + '<defs><linearGradient id="xx-sky"><stop offset="0" stop-color="#011B5C"/><stop offset="1" stop-color="#9E91E1"/></linearGradient></defs>'
    + `<rect id="xx-bg" width="${width}" height="${height}" fill="url(#xx-sky)"/>`
    + '<g id="xx-hero" transform="translate(120 60)"><circle cx="40" cy="40" r="40" fill="#FEC600"/></g>'
    + '<use href="#xx-hero" transform="translate(200 0)"/>'
    + `${extra}</svg>`;
}

describe('check-variant.mjs: a clean variant passes at every allowed size', () => {
  it.each(SIZES)('passes %i x %i', (width, height) => {
    const result = check(variant(width, height));
    expect(result.out).toContain('PASS');
    expect(result.status).toBe(0);
  });

  it.each(SIZES)('passes %i x %i with --size naming that size', (width, height) => {
    const result = check(variant(width, height), ['--prefix', 'xx-', '--size', `${width}x${height}`]);
    expect(result.status, result.out).toBe(0);
  });
});

describe('check-variant.mjs: what fails the file contract', () => {
  const cases: [string, string][] = [
    ['a viewBox outside the allowed set', variant(481, 360)],
    ['a viewBox that does not start at the origin', variant(480, 360, '', '10 0 480 360')],
    ['a missing xmlns', variant(480, 360).replace(' xmlns="http://www.w3.org/2000/svg"', '')],
    ['a <style> element', variant(480, 360, '<style>.a{fill:red}</style>')],
    ['a class attribute', variant(480, 360, '<rect id="xx-r" class="hand" width="4" height="4"/>')],
    ['a <script> element', variant(480, 360, '<script>alert(1)</script>')],
    ['an <image> element', variant(480, 360, '<image id="xx-img" width="4" height="4"/>')],
    ['a <foreignObject> element', variant(480, 360, '<foreignObject id="xx-fo" width="4" height="4"/>')],
    ['an external href', variant(480, 360, '<a href="https://example.test/x"><rect id="xx-a" width="4" height="4"/></a>')],
    ['an external xlink:href', variant(480, 360, '<use xlink:href="other.svg#a"/>')],
    ['an external url()', variant(480, 360, '<rect id="xx-u" width="4" height="4" fill="url(https://example.test/p.svg#p)"/>')],
    ['an id without the prefix', variant(480, 360, '<rect id="grain" width="4" height="4"/>')],
    ['a duplicate id', variant(480, 360, '<rect id="xx-bg" width="4" height="4"/>')],
    ['a url(#id) reference to a missing id', variant(480, 360, '<rect id="xx-m" width="4" height="4" fill="url(#xx-nothing)"/>')],
    ['an href="#id" reference to a missing id', variant(480, 360, '<use href="#xx-nothing"/>')],
  ];

  it.each(cases)('fails (exit 1) on %s', (_label, svg) => {
    const result = check(svg);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('FAIL');
    expect(result.out).toContain('ERROR');
  });

  it('fails when --size names a different size than the viewBox', () => {
    const result = check(variant(960, 540), ['--prefix', 'xx-', '--size', '1440x480']);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('FAIL');
  });

  it('fails on a --size outside the allowed set', () => {
    const result = check(variant(480, 360), ['--prefix', 'xx-', '--size', '481x360']);
    expect(result.status, result.out).toBe(1);
  });

  it('fails without --prefix, and without a file', () => {
    expect(check(variant(480, 360), []).status).toBe(1);
    expect(run(['--prefix', 'xx-']).status).toBe(1);
  });

  it('fails on a file that does not exist', () => {
    expect(run([path.join(tmp, 'missing.svg'), '--prefix', 'xx-']).status).toBe(1);
  });
});

describe('check-variant.mjs: palette colours are a warning, not a failure', () => {
  const style = path.join(tmp, 'style.json');
  fs.writeFileSync(style, JSON.stringify({
    palette: [{ name: 'Navy', hex: '#011B5C' }, { name: 'Lavender', hex: '#9E91E1' }, { name: 'Sun', hex: '#FEC600' }],
  }));

  it('passes without a warning when every colour is in the palette', () => {
    const result = check(variant(960, 540), ['--prefix', 'xx-', '--palette', style]);
    expect(result.status, result.out).toBe(0);
    expect(result.out).not.toContain('WARN');
  });

  it('warns about an off-palette colour and still exits 0', () => {
    const result = check(variant(960, 540, '<rect id="xx-off" width="4" height="4" fill="#333"/>'), ['--prefix', 'xx-', '--palette', style]);
    expect(result.status, result.out).toBe(0);
    expect(result.out).toContain('WARN');
    expect(result.out).toContain('#333333');
    expect(result.out).toContain('PASS');
  });

  it('does not warn about white and black', () => {
    const result = check(variant(960, 540, '<rect id="xx-w" width="4" height="4" fill="#fff" stroke="#000000"/>'), ['--prefix', 'xx-', '--palette', style]);
    expect(result.out).not.toContain('WARN');
  });
});

describe('entries/image.json: the image entries of the catalog', () => {
  interface ImageEntry {
    id: string;
    source: string;
    path: string;
    modality: string;
    option?: string;
    visible: boolean;
    hiddenReason?: string;
    bundles: string[];
    fetch: string[];
    skip?: string[];
    scripts: { readBeforeRun: string[] };
    neighbours?: string[];
  }

  const file = JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'entries', 'image.json'), 'utf8')) as { schema: string; domain: string; entries: ImageEntry[] };
  const byId = new Map(file.entries.map(entry => [entry.id, entry]));

  /** The fourteen MengTo styles and the kit files each folder holds beside render.mjs and lint.mjs. */
  const STYLES: Record<string, string[]> = {
    flat: ['flat-kit.mjs'],
    'outlined-cartoon': ['outline-kit.mjs'],
    'bold-pop': ['pop.mjs'],
    'line-interior': ['interior.mjs'],
    'flat-with-black': ['parts.mjs'],
    'framed-panel': ['panel-kit.mjs'],
    'grainy-gouache': ['gouache.mjs'],
    'ink-sketch': ['ink-kit.mjs'],
    'vintage-emblem': ['emblem-kit.mjs', 'wordmark.mjs'],
    'halftone-line': ['halftone.mjs'],
    'one-line': ['oneline.mjs'],
    'isometric-mono': ['iso.mjs', 'dev-stack.gen.mjs', 'ramp-check.mjs'],
    'teal-spot': ['teal3d.mjs', 'starter.mjs'],
    'two-colour-brush': ['brush.mjs'],
  };

  it('carries the schema id and the image domain', () => {
    expect(file.schema).toBe('external-skill-entries/1');
    expect(file.domain).toBe('image');
    expect(file.entries).toHaveLength(16);
  });

  it('holds the fourteen MengTo illustration styles as visible option C entries of source mengto-skills', () => {
    expect(Object.keys(STYLES)).toHaveLength(14);
    for (const style of Object.keys(STYLES)) {
      const entry = byId.get(`mengto/illustration-${style}`);
      expect(entry, `mengto/illustration-${style} is missing`).toBeDefined();
      expect(entry?.source).toBe('mengto-skills');
      expect(entry?.path).toBe(`agent-skills/illustration/illustration-${style}`);
      expect(entry?.modality).toBe('image');
      expect(entry?.option).toBe('C');
      expect(entry?.visible).toBe(true);
      expect(entry?.bundles).toEqual(['digital-agency']);
      expect(entry?.fetch).toEqual(['SKILL.md', 'style.json', 'references/', 'scripts/', 'examples/']);
      expect(entry?.skip).toEqual(['demo/', 'agents/']);
    }
  });

  it('lists render.mjs, lint.mjs and the style kit files of every MengTo entry in scripts.readBeforeRun', () => {
    for (const [style, kits] of Object.entries(STYLES)) {
      const read = byId.get(`mengto/illustration-${style}`)?.scripts.readBeforeRun ?? [];
      for (const script of ['render.mjs', 'lint.mjs', ...kits]) {
        expect(read, `${style}: readBeforeRun lacks scripts/${script}`).toContain(`scripts/${script}`);
      }
      expect(read, `${style}: readBeforeRun names a file outside the style's scripts`).toHaveLength(2 + kits.length);
    }
  });

  it('holds the two Black Forest Labs entries as hidden option B entries with a reason', () => {
    const api = byId.get('bfl/bfl-api');
    const rules = byId.get('bfl/flux-image-best-practices');
    for (const entry of [api, rules]) {
      expect(entry, 'a Black Forest Labs entry is missing').toBeDefined();
      expect(entry?.source).toBe('bfl-skills');
      expect(entry?.modality).toBe('image');
      expect(entry?.option).toBe('B');
      expect(entry?.visible).toBe(false);
      expect(entry?.hiddenReason).toBe("Paid hosted service (BFL API); local FLUX runs use the repository's own cards (D46).");
      expect(entry?.bundles).toEqual(['digital-agency']);
    }
    expect(api?.path).toBe('skills/bfl-api');
    expect(api?.fetch).toEqual(['SKILL.md', 'references/']);
    expect(api?.scripts.readBeforeRun).toEqual([
      'references/code-examples/curl-examples.sh',
      'references/code-examples/python-client.py',
      'references/code-examples/typescript-client.ts',
    ]);
    expect(rules?.path).toBe('skills/flux-image-best-practices');
    expect(rules?.fetch).toEqual(['SKILL.md', 'rules/']);
    expect(rules?.skip).toEqual(['AGENTS.md']);
    expect(rules?.scripts.readBeforeRun).toEqual([]);
  });

  it('uses only the two new sources and no entry for the video Skills of black-forest-labs/skills', () => {
    for (const entry of file.entries) expect(['mengto-skills', 'bfl-skills']).toContain(entry.source);
    expect(file.entries.some(entry => entry.id.includes('flux-3'))).toBe(false);
    expect(byId.has('mengto/generate-reference-inspired-brand-worlds')).toBe(false);
  });

  it('names the two sources in sources.json at the commits the lead read on 2026-11-29', () => {
    const sources = (JSON.parse(fs.readFileSync(path.join(SKILL_DIR, 'sources.json'), 'utf8')) as { sources: Record<string, { repo: string; commit: string; readOn: string; licence: string; licenceFile: string; licenceClass: string; cadence: string }> }).sources;
    expect(sources['mengto-skills']).toEqual({
      repo: 'MengTo/Skills',
      commit: '93b6c196a1c0511128a82be7d23ed25f0e7a1d6b',
      readOn: '2026-11-29',
      licence: 'MIT',
      licenceFile: 'LICENSE',
      licenceClass: 'permissive',
      cadence: 'monthly',
    });
    expect(sources['bfl-skills']).toEqual({
      repo: 'black-forest-labs/skills',
      commit: '8907d515b0ac270a988ec7a239add81ee13d6cba',
      readOn: '2026-11-29',
      licence: 'MIT',
      licenceFile: 'LICENSE',
      licenceClass: 'permissive',
      cadence: 'monthly',
    });
  });

  it('ships the variants reference and the script, and SKILL.md links both within its size cap', () => {
    expect(fs.existsSync(path.join(SKILL_DIR, 'references', 'svg-illustration-variants.md'))).toBe(true);
    const skill = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(skill).toContain('references/svg-illustration-variants.md');
    expect(skill).toContain('${CLAUDE_SKILL_DIR}/scripts/check-variant.mjs');
    expect(skill.split('\n').length).toBeLessThanOrEqual(90);
    expect(skill.length).toBeLessThanOrEqual(6000);
  });
});
