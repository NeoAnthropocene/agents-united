import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const CATALOG = path.join(ROOT, 'registry/skills/external-skill-catalog');
const PAGE = path.join(CATALOG, 'references/film-libraries.md');
const CARD = path.join(CATALOG, 'references/hyperframes.md');
const PROTOCOL = path.join(ROOT, 'registry/skills/native-motion-production/references/protocol.md');
const PINS = path.join(ROOT, 'registry/tested-pins.json');

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

interface PinRow {
  id: string;
  kind: string;
  name: string;
  pin: { version: string; publishedAt: string };
  licence: { spdx: string; note?: string };
  usedBy: Array<{ path: string; match: string }>;
  checked: { on: string; by: string; method: string; evidence: string[] };
  policy: { cadence: string; minAgeDays: number };
  nextReview: string;
  status: string;
}

const pinRows = (): PinRow[] => (JSON.parse(read(PINS)) as { entries: PinRow[] }).entries;

/** Markdown links `[text](target)` whose target is a relative file path. */
function relativeLinks(text: string): string[] {
  return [...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map(m => m[1]!).filter(t => !/^[a-z]+:/i.test(t));
}

describe('film-libraries page (tier 1: what it holds)', () => {
  it('exists and has at most 40 lines', () => {
    expect(fs.existsSync(PAGE)).toBe(true);
    expect(read(PAGE).replace(/\n$/, '').split('\n').length).toBeLessThanOrEqual(40);
  });

  it('starts its table with shots, not library names', () => {
    const text = read(PAGE);
    const header = text.split('\n').find(line => /^\|\s*The shot\s*\|/.test(line));
    expect(header, 'a table header that starts with "The shot"').toBeDefined();
    expect(header).toMatch(/\|\s*The shot\s*\|\s*Use\s*\|\s*Rule\s*\|/);
    const firstBody = text.split('\n').filter(line => line.startsWith('|'))[2] ?? '';
    expect(firstBody.toLowerCase()).toMatch(/^\|\s*things fall/);
  });

  it('names each pinned version exactly and fills the morph row', () => {
    const text = read(PAGE);
    expect(text).toContain('matter-js 0.20.0');
    expect(text).toContain('roughjs 4.6.6');
    expect(text).toContain('matter-js@0.20.0');
    expect(text).toContain('roughjs@4.6.6');
    expect(text).toContain('gsap@3.15.0');
    expect(text).toMatch(/one shape becomes another[^\n]*GSAP 3\.15\.0 with MorphSVGPlugin/);
    expect(text).not.toContain('TO BE DECIDED');
    expect(text).toMatch(/immediateRender: true[^\n]*render the timeline to its end and back to 0 at setup/);
    expect(text).not.toContain('SHAPEINDEX-PENDING');
    expect(text).toContain('Leave `shapeIndex` at its default. Look at the middle frames');
    expect(text).toContain('one morph tween per target');
    expect(text).toContain('gsap.registerPlugin(MorphSVGPlugin)');
    expect(text).toContain('keep the header comment');
    expect(text).not.toMatch(/HyperFrames (?:brings|loads) GSAP/);
    expect(text).toContain('isStatic: true');
    expect(text).toMatch(/Get a library\n(?:- |\n)/);
    expect(text).toMatch(/closed, filled shapes/i);
  });

  it('names the GSAP licence with one exact line and the Webflow limit, and not MIT for all three', () => {
    const text = read(PAGE);
    expect(text).not.toContain('Both are MIT');
    expect(text).toContain("Standard 'No Charge' GSAP License");
    expect(text).toContain('https://gsap.com/standard-license');
    expect(text).toContain('read 2026-12-17');
    expect(text).toContain('"Yes, really! Commercial usage is covered under the standard license."');
    expect(text).toMatch(/Webflow/);
    expect(text.split('Yes, really!').length).toBe(2);
    expect(text).toMatch(/not for a no-code animation builder that competes with Webflow/i);
  });

  it('names no rejected morph library in any file an agent reads', () => {
    for (const file of [PAGE, CARD, PROTOCOL, path.join(CATALOG, 'SKILL.md')]) expect(read(file), file).not.toMatch(/flubber/i);
  });

  it('keeps SKILL.md within 6000 characters and names the page as "Film shots:"', () => {
    const skill = read(path.join(CATALOG, 'SKILL.md'));
    expect(skill.length).toBeLessThanOrEqual(6000);
    expect(skill).toContain('Film shots: [film libraries](references/film-libraries.md)');
    expect(skill).not.toContain('Hard shots:');
  });

  it('keeps the example to 16 lines', () => {
    const block = read(PAGE).match(/```js\n([\s\S]*?)```/);
    expect(block).not.toBeNull();
    expect(block![1]!.trimEnd().split('\n').length).toBeLessThanOrEqual(16);
    expect(block![1]).not.toContain('offsetHeight');
  });

  it('starts the example with one comment line on the page set-up', () => {
    const first = read(PAGE).match(/```js\n([^\n]*)\n/)![1]!;
    expect(first).toMatch(/^\/\/ /);
    expect(first).toMatch(/<svg>/);
    expect(first).toMatch(/matter, rough, film-drivers/);
    expect(first).toMatch(/after window\.motion\.seek is set, or set it here/);
    expect(first).toMatch(/paused timeline/);
  });

  it('names the driver and its three functions', () => {
    const text = read(PAGE);
    expect(text).toContain('assets/film-drivers.js');
    expect(text).toMatch(/`build` adds the bodies itself and returns them, always in the same order/);
    for (const name of ['FilmDrivers.bakeBodies', 'FilmDrivers.seededRough', 'FilmDrivers.wobbleSeed']) expect(text).toContain(name);
    expect(text).toContain('renderAt');
    expect(text).toContain("window.addEventListener('hf-seek', e => renderAt(e.detail.time))");
    expect(text).toMatch(/stage\.appendChild\(document\.createElementNS\(stage\.namespaceURI, 'g'\)\)/);
    expect(text).toContain('layer.replaceChildren(rc.circle(');
    expect(text).toMatch(/const seek = window\.motion\?\.seek\?\.bind\(window\.motion\);[\s\S]*window\.motion\.seek = async t => \{\s*await seek\?\.\(t\);\s*renderAt\(t\);/);
    expect(text).toMatch(/const display = stage\.style\.display;\s*stage\.style\.display = 'none'; void stage\.getBoundingClientRect\(\); stage\.style\.display = display;/);
    expect(text.split('## Checks')[1]).toContain('getBoundingClientRect()');
    expect(text).toContain('const stage = document.querySelector(');
  });

  it('holds no CDN link, no @latest, no global install and no rejected library', () => {
    const text = read(PAGE);
    expect(text).not.toMatch(/https?:\/\/(?:[\w.-]*cdn[\w.-]*|unpkg\.com|esm\.sh|cdnjs\.[\w.]+|cdn\.jsdelivr\.net)/i);
    expect(text).not.toMatch(/<script[^>]+src=["']https?:/i);
    expect(text).not.toContain('@latest');
    expect(text).not.toMatch(/npm (?:install|i)\s+(?:-g|--global)\b/);
    expect(text).not.toMatch(/npm (?:install|i)[^\n]*\s(?:-g|--global)\b/);
    for (const rejected of ['Splitting', 'anime.js', 'vivus', 'zdog', 'mojs', 'pts', 'css-doodle']) {
      expect(text, rejected).not.toMatch(new RegExp('(?<![\\w.-])' + rejected.replace(/\./g, '\\.') + '(?![\\w-])', 'i'));
    }
  });

  it('keeps every npm install line exact and without install scripts', () => {
    const lines = read(PAGE).split('\n').filter(line => /npm install/.test(line));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line, line).toContain('--save-exact');
      expect(line, line).toContain('--ignore-scripts');
      for (const spec of line.match(/\b(?:matter-js|roughjs|gsap)@\S+/g) ?? []) expect(spec.replace(/[`.,;)]+$/, ''), line).toMatch(/@\d+\.\d+\.\d+$/);
    }
  });

  it('says where the copies go, never a CDN, and names the licence and the file names', () => {
    const text = read(PAGE);
    for (const part of ['node_modules/matter-js/build/matter.min.js', 'node_modules/roughjs/bundled/rough.js', 'node_modules/gsap/dist/gsap.min.js', 'MorphSVGPlugin.min.js', 'assets/lib/', 'media/assets/', 'MIT', 'rough.min.js', '0 different pixels', 'HyperFrames 0.9.106', 'repaints only a part']) {
      expect(text, part).toContain(part);
    }
    expect(text).toMatch(/hyperframes snapshot --at 4,0,4 --no-end/);
    expect(text).toContain('Math.random');
    expect(text).not.toContain('not yet run');
    expect(text).toMatch(/passes the identical file named `?rough\.min\.js/);
  });
});

describe('film-libraries pointers and usage data (tier 3: links and cross-reference)', () => {
  it('the HyperFrames card points to the page and the link resolves', () => {
    const text = read(CARD);
    const links = relativeLinks(text).filter(t => t.endsWith('film-libraries.md'));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(fs.existsSync(path.resolve(path.dirname(CARD), link)), link).toBe(true);
  });

  it('both pointers name all three shots', () => {
    for (const file of [CARD, PROTOCOL]) {
      const line = read(file).split('\n').find(l => l.includes('film-libraries.md')) ?? '';
      expect(line, file).toMatch(/fall/);
      expect(line, file).toMatch(/hand-drawn/);
      expect(line, file).toMatch(/one shape into another/);
    }
  });

  it('the native protocol points to the page and the link resolves', () => {
    const text = read(PROTOCOL);
    const links = relativeLinks(text).filter(t => t.endsWith('film-libraries.md'));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(fs.existsSync(path.resolve(path.dirname(PROTOCOL), link)), link).toBe(true);
  });

  it('the HyperFrames card names the usage data, the switch and the source', () => {
    const text = read(CARD);
    expect(text).toMatch(/usage data/i);
    expect(text).toContain('HYPERFRAMES_NO_TELEMETRY=1');
    expect(text).toContain('DO_NOT_TRACK=1');
    expect(text).toContain('docs/packages/cli.mdx');
    expect(text).toContain('packages/cli/src/telemetry/policy.ts');
    expect(text).toContain('207bc8dae54dc9e51a3846787afb14b8b9fb8eac');
    expect(text).toMatch(/\bevents\b/);
  });

  it('the card says CI=1 before check and loads fonts by @font-face', () => {
    const text = read(CARD);
    expect(text).toContain('CI=1');
    expect(text).toContain('@font-face');
  });

  it('the card still holds no unpinned npx hyperframes', () => {
    expect(read(CARD)).not.toMatch(/npx hyperframes(?!@0\.9\.106\b)/);
  });
});

describe('film-libraries pin rows (tier 3: pins match the page)', () => {
  const expected: Array<{ id: string; name: string; version: string; publishedAt: string; match: string; licence: { spdx: string } }> = [
    { id: 'matter-js-0-20-0', name: 'matter-js', version: '0.20.0', publishedAt: '2024-06-23', match: 'matter-js 0.20.0', licence: { spdx: 'MIT' } },
    { id: 'roughjs-4-6-6', name: 'roughjs', version: '4.6.6', publishedAt: '2023-11-20', match: 'roughjs 4.6.6', licence: { spdx: 'MIT' } },
    { id: 'gsap-3-15-0', name: 'gsap', version: '3.15.0', publishedAt: '2026-04-13', match: 'GSAP 3.15.0', licence: { spdx: 'LicenseRef-GSAP-Standard-No-Charge' } },
  ];

  for (const want of expected) {
    it(`${want.id} has the right shape`, () => {
      const row = pinRows().find(r => r.id === want.id);
      expect(row, want.id).toBeDefined();
      expect(row!.kind).toBe('npm');
      expect(row!.name).toBe(want.name);
      expect(row!.pin).toEqual({ version: want.version, publishedAt: want.publishedAt });
      expect(row!.licence.spdx).toBe(want.licence.spdx);
      expect(row!.status).toBe('current');
      expect(row!.policy).toEqual({ cadence: 'weekly', minAgeDays: 14 });
      expect(row!.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row!.checked.on).toBe('2026-12-17');
      expect(row!.checked.by).toBe('Team FRAMES (Claude Opus 5.5)');
      expect(row!.checked.method).toBe('upstream-evidence');
      expect(row!.checked.evidence.length).toBeGreaterThan(0);
      expect(row!.usedBy).toEqual([
        { path: 'registry/skills/external-skill-catalog/references/film-libraries.md', match: want.match },
        { path: 'registry/skills/remotion-production/references/shots.md', match: `${want.name}@${want.version}` },
      ]);
      expect(read(PAGE)).toContain(want.match);
      expect(row!.checked.evidence.join('\n')).toContain('equal pixels in 24 frames, forward against shuffled order');
    });
  }

  it('hyperframes-npm is current, checked today and carries the render evidence', () => {
    const row = pinRows().find(r => r.id === 'hyperframes-npm');
    expect(row?.status).toBe('current');
    expect(row?.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(row?.checked.on).toBe('2026-12-25');
    expect(row?.checked.by).toContain('Team Agents-Factory');
    const evidence = row!.checked.evidence.join('\n');
    expect(evidence).toContain('0 of 300 decoded frames differ');
    expect(evidence).toContain('equal pixels in 24 frames, forward against shuffled order');
  });
});
