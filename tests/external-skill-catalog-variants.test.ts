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
    expect(result.out).toContain('PASS');
  });

  it.each([
    ['single-quoted url(#id)', 'fill="url(\'#rk-a\')"'],
    ['double-quoted url(#id)', 'fill=\'url("#rk-a")\''],
    ['spaced url( #id )', 'fill="url( #rk-a )"'],
  ])('passes with local %s pointing at an existing prefixed id', (_label, fillAttr) => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">'
      + '<defs><linearGradient id="rk-a"><stop offset="0" stop-color="#011B5C"/><stop offset="1" stop-color="#9E91E1"/></linearGradient></defs>'
      + `<rect id="rk-bg" width="480" height="360" ${fillAttr}/>`
      + '</svg>';
    const result = check(svg, ['--prefix', 'rk-']);
    expect(result.status, result.out).toBe(0);
    expect(result.out).toContain('PASS');
  });
});

describe('check-variant.mjs: what fails the file contract', () => {
  const cases: [string, string, string][] = [
    ['a viewBox outside the allowed set', variant(481, 360), 'viewBox 481x360 is not an allowed size'],
    ['a viewBox that does not start at the origin', variant(480, 360, '', '10 0 480 360'), 'root <svg> must have viewBox="0 0 W H" (found "10 0 480 360")'],
    ['a missing viewBox', variant(480, 360).replace(' viewBox="0 0 480 360"', ''), 'root <svg> must have viewBox="0 0 W H" (found none)'],
    ['a missing xmlns', variant(480, 360).replace(' xmlns="http://www.w3.org/2000/svg"', ''), 'root <svg> needs xmlns'],
    ['a decoy <svg> root inside a comment before a bad root', `<!-- <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 480"> -->${variant(481, 360)}`, 'viewBox 481x360 is not an allowed size'],
    ['a decoy <svg> root inside CDATA before a bad root', `<![CDATA[ <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 480"> ]]>${variant(481, 360)}`, 'viewBox 481x360 is not an allowed size'],
    ['a <style> element', variant(480, 360, '<style>.a{fill:red}</style>'), 'not allowed: <style> element'],
    ['a self-closing <style/> element', variant(480, 360, '<style/>'), 'not allowed: <style> element'],
    ['an uppercase <STYLE> element', variant(480, 360, '<STYLE>.a{fill:red}</STYLE>'), 'not allowed: <style> element'],
    ['a class attribute', variant(480, 360, '<rect id="xx-r" class="hand" width="4" height="4"/>'), 'not allowed: class attribute'],
    ['a class attribute with whitespace around =', variant(480, 360, '<rect id="xx-r" class = "a" width="4" height="4"/>'), 'not allowed: class attribute'],
    ['an uppercase CLASS attribute', variant(480, 360, '<rect id="xx-r" CLASS="a" width="4" height="4"/>'), 'not allowed: class attribute'],
    ['a <script> element', variant(480, 360, '<script>alert(1)</script>'), 'not allowed: <script>'],
    ['a self-closing <script/> element', variant(480, 360, '<script/>'), 'not allowed: <script>'],
    ['a mixed-case <Script> element', variant(480, 360, '<Script>alert(1)</Script>'), 'not allowed: <script>'],
    ['an <image> element', variant(480, 360, '<image id="xx-img" width="4" height="4"/>'), 'not allowed: <image>'],
    ['a self-closing <image/> element', variant(480, 360, '<image/>'), 'not allowed: <image>'],
    ['an uppercase self-closing <IMAGE/> element', variant(480, 360, '<IMAGE/>'), 'not allowed: <image>'],
    ['a <foreignObject> element', variant(480, 360, '<foreignObject id="xx-fo" width="4" height="4"/>'), 'not allowed: <foreignObject>'],
    ['a mixed-case <foreignOBJECT> element', variant(480, 360, '<foreignOBJECT id="xx-fo" width="4" height="4"></foreignOBJECT>'), 'not allowed: <foreignObject>'],
    ['an external href', variant(480, 360, '<a href="https://example.test/x"><rect id="xx-a" width="4" height="4"/></a>'), 'not allowed: external href'],
    ['a single-quoted external href', variant(480, 360, "<a href='https://x'><rect id=\"xx-a\" width=\"4\" height=\"4\"/></a>"), 'not allowed: external href'],
    ['an external href with whitespace around =', variant(480, 360, '<a href = "https://x"><rect id="xx-a" width="4" height="4"/></a>'), 'not allowed: external href'],
    ['an uppercase external HREF', variant(480, 360, '<a HREF="https://x"><rect id="xx-a" width="4" height="4"/></a>'), 'not allowed: external href'],
    ['an external xlink:href', variant(480, 360, '<use xlink:href="other.svg#a"/>'), 'not allowed: external href'],
    ['a single-quoted external xlink:href', variant(480, 360, "<use xlink:href='https://x'/>"), 'not allowed: external href'],
    ['an external url()', variant(480, 360, '<rect id="xx-u" width="4" height="4" fill="url(https://example.test/p.svg#p)"/>'), 'not allowed: external url()'],
    ['an uppercase external URL()', variant(480, 360, '<rect id="xx-u" width="4" height="4" fill="URL(https://x)"/>'), 'not allowed: external url()'],
    ['an id without the prefix', variant(480, 360, '<rect id="grain" width="4" height="4"/>'), 'id "grain" does not start with "xx-"'],
    ['a single-quoted id without the prefix', variant(480, 360, "<rect id='nopfx' width=\"4\" height=\"4\"/>"), 'id "nopfx" does not start with "xx-"'],
    ['an id without the prefix with whitespace around =', variant(480, 360, '<rect id = "nopfx" width="4" height="4"/>'), 'id "nopfx" does not start with "xx-"'],
    ['an uppercase ID without the prefix', variant(480, 360, '<rect ID="nopfx" width="4" height="4"/>'), 'id "nopfx" does not start with "xx-"'],
    ['a duplicate id', variant(480, 360, '<rect id="xx-bg" width="4" height="4"/>'), 'duplicate ids: xx-bg'],
    ['a url(#id) reference to a missing id', variant(480, 360, '<rect id="xx-m" width="4" height="4" fill="url(#xx-nothing)"/>'), 'reference to missing id "#xx-nothing"'],
    ['a single-quoted url(\'#id\') reference to a missing id', variant(480, 360, '<rect id="xx-m" width="4" height="4" fill="url(\'#missing\')"/>'), 'reference to missing id "#missing"'],
    ['an href="#id" reference to a missing id', variant(480, 360, '<use href="#xx-nothing"/>'), 'reference to missing id "#xx-nothing"'],
    ['a single-quoted href=\'#id\' reference to a missing id', variant(480, 360, "<use href='#missing'/>"), 'reference to missing id "#missing"'],
    ['an xlink:href="#id" reference to a missing id', variant(480, 360, '<use xlink:href="#missing"/>'), 'reference to missing id "#missing"'],
  ];

  it.each(cases)('fails (exit 1) on %s', (_label, svg, rule) => {
    const result = check(svg);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('FAIL');
    expect(result.out).toContain('ERROR');
    expect(result.out).toContain(rule);
  });

  it('fails when --size names a different size than the viewBox', () => {
    const result = check(variant(960, 540), ['--prefix', 'xx-', '--size', '1440x480']);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('FAIL');
    expect(result.out).toContain('viewBox is 960x540, expected 1440x480');
  });

  it('fails on a --size outside the allowed set', () => {
    const result = check(variant(480, 360), ['--prefix', 'xx-', '--size', '481x360']);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('--size 481x360 is not an allowed size');
    expect(result.out).toContain('usage:');
  });

  it('fails without --prefix, and without a file', () => {
    const noPrefix = check(variant(480, 360), []);
    expect(noPrefix.status, noPrefix.out).toBe(1);
    expect(noPrefix.out).toContain('missing --prefix');
    expect(noPrefix.out).toContain('usage:');

    const noFile = run(['--prefix', 'xx-']);
    expect(noFile.status, noFile.out).toBe(1);
    expect(noFile.out).toContain('missing the SVG file');
    expect(noFile.out).toContain('usage:');
  });

  it('fails on a file that does not exist', () => {
    const result = run([path.join(tmp, 'missing.svg'), '--prefix', 'xx-']);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('cannot read');
    expect(result.out).toContain('usage:');
  });

  it('fails on an unknown flag', () => {
    const result = check(variant(480, 360), ['--prefix', 'xx-', '--unknown']);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('unknown option: --unknown');
    expect(result.out).toContain('usage:');
  });

  it.each([
    ['--prefix=xx-', ['--prefix=xx-']],
    ['--size=480x360', ['--prefix', 'xx-', '--size=480x360']],
  ])('fails on %s form with usage', (flag, args) => {
    const result = check(variant(480, 360), args);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain(flag);
    expect(result.out).toContain('usage:');
  });

  it('fails on a trailing --size with no value', () => {
    const result = check(variant(480, 360), ['--prefix', 'xx-', '--size']);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain('option --size requires a value');
    expect(result.out).toContain('usage:');
  });

  it.each([
    ['--size', ['--size', '--prefix', 'xx-']],
    ['--prefix', ['--prefix', '--size', '480x360']],
  ])('fails when %s is followed directly by another flag instead of its value', (flag, args) => {
    const result = check(variant(480, 360), args);
    expect(result.status, result.out).toBe(1);
    expect(result.out).toContain(`option ${flag} requires a value`);
    expect(result.out).toContain('usage:');
  });

  it('fails when --palette points to an unreadable, invalid JSON, or malformed palette file', () => {
    const missingPalette = check(variant(480, 360), ['--prefix', 'xx-', '--palette', path.join(tmp, 'missing-palette.json')]);
    expect(missingPalette.status, missingPalette.out).toBe(1);
    expect(missingPalette.out).toContain('cannot read the palette');
    expect(missingPalette.out).toContain('usage:');

    const invalidPaletteFile = path.join(tmp, 'invalid-palette.json');
    fs.writeFileSync(invalidPaletteFile, '{not json');
    const invalidPalette = check(variant(480, 360), ['--prefix', 'xx-', '--palette', invalidPaletteFile]);
    expect(invalidPalette.status, invalidPalette.out).toBe(1);
    expect(invalidPalette.out).toContain('cannot read the palette');
    expect(invalidPalette.out).toContain('usage:');

    const malformedPaletteFile = path.join(tmp, 'malformed-palette.json');
    fs.writeFileSync(malformedPaletteFile, JSON.stringify({ palette: 'not-an-array' }));
    const malformedPalette = check(variant(480, 360), ['--prefix', 'xx-', '--palette', malformedPaletteFile]);
    expect(malformedPalette.status, malformedPalette.out).toBe(1);
    expect(malformedPalette.out).toContain('cannot read the palette');
    expect(malformedPalette.out).toContain('usage:');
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
    expect(result.status, result.out).toBe(0);
    expect(result.out).toContain('PASS');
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
    expect(file.entries).toHaveLength(18);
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

  it('uses only its known sources and no entry for the video Skills of black-forest-labs/skills', () => {
    // The two code-path libraries (shader-skills, glsl-studies) are checked in external-skill-catalog-code-path.test.ts.
    for (const entry of file.entries) expect(['mengto-skills', 'bfl-skills', 'shader-skills', 'glsl-studies']).toContain(entry.source);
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
