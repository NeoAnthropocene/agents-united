import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- a plain ES module of the contributor tooling, without type declarations.
import { findPinStrings, renderPage, scanSkillText, staleEntries, uncoveredHits, validateList } from '../scripts/tested-pins.mjs';

const ROOT = path.resolve('.');
const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const list = (): { entries: { id: string }[] } => JSON.parse(read('registry/tested-pins.json'));

describe('the shared tested pins', () => {
  it('validates the schema and every reference back into Skill text', () => {
    expect(validateList(list(), { root: ROOT, today: new Date() })).toEqual([]);
  });

  it('covers every pin found in canonical and host Skill text', () => {
    const hits: { path: string; text: string }[] = uncoveredHits(list(), scanSkillText(ROOT));
    expect(hits, hits.map(hit => `${hit.path}: ${hit.text}`).join('\n')).toEqual([]);
  });

  it('reviews pins within 30 days of the next review date', () => {
    const stale: string[] = staleEntries(list(), new Date());
    expect(stale, `Review these tested pins: ${stale.join(', ')}`).toEqual([]);
  });

  it('keeps the checked-in page in sync with the list', () => {
    expect(read('registry/tested-pins.md'), 'run node scripts/tested-pins.mjs').toBe(renderPage(list()));
  });

  it('records the MCP setup, Remotion and Playwright pins', () => {
    expect(list().entries.map(entry => entry.id)).toEqual(expect.arrayContaining([
      'mcp-image', 'context7-mcp', 'playwright-mcp', 'chrome-devtools-mcp', 'firecrawl-mcp',
      'ai-figma-mcp', 'executeautomation-playwright-mcp-server', 'playwright-1-57', 'markitdown-mcp',
      'remotion-4-0-541', 'remotion-4-0-540', 'remotion-4-0-539', 'react-19-0-0', 'playwright-1-62',
      'three-0-180-0', 'gltf-validator',
    ]));
  });
});

const SKILL = 'registry/skills/ui/SKILL.md';
const today = new Date('2026-12-04');

function fixture(version = '0.1.0-beta.20') {
  return {
    schema: 'tested-pins/1',
    entries: [{
      id: 'ui-sdk-react', kind: 'npm', name: '@ui-sdk/react', source: 'https://www.npmjs.com/package/@ui-sdk/react',
      pin: { version, publishedAt: '2026-11-20' }, licence: { spdx: 'MIT' },
      usedBy: [{ path: SKILL, match: `@ui-sdk/react@${version}` }],
      checked: { on: '2026-11-29', by: 'reviewer', method: 'upstream-evidence', evidence: ['registry read'] },
      policy: { cadence: 'weekly', minAgeDays: 14 }, nextReview: '2026-12-06', status: 'candidate',
    }],
    exemptions: [],
  };
}

function withSkill(version: string, check: (root: string, text: string) => void): void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'au-tested-pins-'));
  const text = `Install with\nnpx -y @ui-sdk/react@${version}\n`;
  try {
    const file = path.join(root, SKILL);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text.replace(/\n/g, '\r\n'));
    check(root, text);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe('tested pins enforcement', () => {
  it.each([
    ['0.1.0-beta.21', '0.1.0-beta.20'],
    ['0.1.0-beta.20', '0.1.0-beta.21'],
    ['0.1.0-beta.20', '0.1.0-beta.2'],
    ['0.1.0-beta.20', '0.1.0'],
  ])('detects drift in both checks when the Skill says %s and the list says %s', (skillVersion, listVersion) => {
    withSkill(skillVersion, root => {
      const pins = fixture(listVersion);
      expect(uncoveredHits(pins, scanSkillText(root))).toEqual([
        { path: SKILL, name: '@ui-sdk/react', version: skillVersion, text: `@ui-sdk/react@${skillVersion}` },
      ]);
      expect(validateList(pins, { root, today })).toEqual([
        expect.stringContaining(`missing match ${JSON.stringify(`@ui-sdk/react@${listVersion}`)}`),
      ]);
    });
  });

  it('accepts the exact prerelease in both checks with a CRLF Skill file', () => {
    withSkill('0.1.0-beta.20', (root, text) => {
      const pins = fixture();
      pins.entries[0].usedBy[0].match = text.trimEnd();
      expect(uncoveredHits(pins, scanSkillText(root))).toEqual([]);
      expect(validateList(pins, { root, today })).toEqual([]);
    });
  });

  it('allows a candidate with no Skill references and requires them for a current pin', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    entry.usedBy = [];
    entry.checked.on = '2026-12-04';
    expect(validateList(pins, { root: ROOT, today })).toEqual([]);
    entry.status = 'current';
    expect(validateList(pins, { root: ROOT, today })).toEqual([
      expect.stringContaining('current entries must have at least one usedBy'),
    ]);
  });

  it.each([
    ['npx -y @ui-sdk/react@0.1.0-beta.20', 'SKILL.md', '0.1.0-beta.20'],
    ['uvx markitdown-mcp@0.0.1a7', 'SKILL.md', '0.0.1a7'],
    ['django==v3.2.0', 'SKILL.md', '3.2.0'],
    ['django==1.0rc1', 'SKILL.md', '1.0rc1'],
    ["const PIN = '2.0.0-dev.3.10'", 'install.mjs', '2.0.0-dev.3.10'],
    ['"gltfValidator": "2.0.0-dev.3.10"', 'example.json', '2.0.0-dev.3.10'],
  ])('scans the full version in %s', (text, file, version) => {
    expect(findPinStrings(text, file)).toEqual([expect.objectContaining({ version })]);
  });

  it('ignores colour opacity and package metadata', () => {
    expect(findPinStrings('color #12324A@0.15', 'SKILL.md')).toEqual([]);
    expect(findPinStrings('"version": "1.0.0"', 'package.json')).toEqual([]);
  });

  it('flags a pin on day 31, allows day 30 and ignores retired pins', () => {
    const pins = fixture();
    pins.entries[0].nextReview = '2026-01-01';
    expect(staleEntries(pins, new Date('2026-02-01'))).toEqual(['ui-sdk-react']);
    expect(staleEntries(pins, new Date('2026-01-31'))).toEqual([]);
    pins.entries[0].status = 'retired';
    expect(staleEntries(pins, new Date('2026-02-01'))).toEqual([]);
  });

  it('ignores a held pin past the review cutoff', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    entry.nextReview = '2026-01-01';
    entry.status = 'held';
    expect(staleEntries(pins, new Date('2026-02-01'))).toEqual([]);
  });

  it('reports an unknown kind, an unknown status, duplicate ids and a held entry in use', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    pins.entries = [
      { ...entry, kind: 'unrecognised', status: 'unrecognised' },
      { ...entry, status: 'held' },
    ];
    expect(validateList(pins, { root: ROOT, today })).toEqual(expect.arrayContaining([
      expect.stringContaining('kind'), expect.stringContaining('status'),
      expect.stringContaining('duplicate id'), expect.stringContaining('held entries must have empty usedBy'),
    ]));
  });

  it('requires a current pin to have reached its minimum age when checked', () => {
    withSkill('0.1.0-beta.20', root => {
      const pins = fixture();
      pins.entries[0].status = 'current';
      expect(validateList(pins, { root, today })).toEqual([expect.stringContaining('minAgeDays')]);
      pins.entries[0].checked.on = '2026-12-04';
      expect(validateList(pins, { root, today })).toEqual([]);
    });
  });

  it.each(['npm', 'pypi'])('requires at least 14 days of minimum age for every %s pin', kind => {
    const pins = fixture();
    const [entry] = pins.entries;
    const policy = { cadence: 'weekly' };
    const base = { ...entry, kind, status: 'held', usedBy: [], notes: 'Release refused.' };
    expect(validateList({ ...pins, entries: [{ ...base, policy: { ...policy, minAgeDays: 7 } }] },
      { root: ROOT, today })).toEqual([expect.stringContaining('policy.minAgeDays')]);
    expect(validateList({ ...pins, entries: [{ ...base, policy }] }, { root: ROOT, today })).toEqual([
      expect.stringContaining('policy.minAgeDays'),
    ]);
  });

  it('requires a publication date for a candidate with a minimum age', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{ ...entry, kind: 'git-commit', pin: { commit: 'a'.repeat(40) }, usedBy: [] }];
    expect(validateList({ ...pins, entries }, { root: ROOT, today })).toEqual([
      expect.stringContaining('pin.publishedAt'),
    ]);
  });

  it('requires a seven-day minimum age for stable-diffusion.cpp releases', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const release = {
      ...entry, kind: 'github-release', name: 'leejet/stable-diffusion.cpp', usedBy: [],
      pin: { tag: 'v1.0.0', commit: 'a'.repeat(40), publishedAt: '2026-11-20' },
    };
    const policy = { cadence: 'monthly' };
    expect(validateList({ ...pins, entries: [{ ...release, policy }] }, { root: ROOT, today })).toEqual([
      expect.stringContaining('policy.minAgeDays'),
    ]);
    expect(validateList({ ...pins, entries: [{ ...release, policy: { ...policy, minAgeDays: 6 } }] },
      { root: ROOT, today })).toEqual([expect.stringContaining('policy.minAgeDays')]);
    expect(validateList({ ...pins, entries: [{ ...release, policy: { ...policy, minAgeDays: 7 } }] },
      { root: ROOT, today })).toEqual([]);
  });

  it('requires the full commit SHA for a GitHub release', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const pin = { tag: 'v1.0.0', commit: 'abcdef0', publishedAt: '2026-11-20' };
    const release = {
      ...entry, kind: 'github-release', usedBy: [], pin, policy: { cadence: 'monthly' },
    };
    const entries = [release];
    expect(validateList({ ...pins, entries }, { root: ROOT, today })).toEqual([
      expect.stringContaining('pin.commit'),
    ]);
    pin.commit = 'a'.repeat(40);
    expect(validateList({ ...pins, entries }, { root: ROOT, today })).toEqual([]);
  });

  it('requires calendar dates in YYYY-MM-DD format', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{
      ...entry,
      kind: 'remote-service',
      usedBy: [],
      pin: { publishedAt: '2026-02-30', readOn: '2026-11-29T00:00:00Z' },
      checked: { ...entry.checked, on: '2026-11-9' },
      nextReview: '2026-12',
    }];
    expect(validateList({ ...pins, entries }, { root: ROOT, today })).toEqual(expect.arrayContaining([
      expect.stringContaining('pin.publishedAt'),
      expect.stringContaining('pin.readOn'),
      expect.stringContaining('checked.on'),
      expect.stringContaining('nextReview'),
    ]));
  });

  it('requires recorded evidence for a current pin', () => {
    withSkill('0.1.0-beta.20', root => {
      const pins = fixture();
      pins.entries[0].status = 'current';
      pins.entries[0].checked.on = '2026-12-04';
      pins.entries[0].checked.evidence = [];
      expect(validateList(pins, { root, today })).toEqual([expect.stringContaining('checked.evidence')]);
    });
  });

  it.each(['candidate', 'held', 'retired'])('allows empty evidence for a %s pin', status => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{ ...entry, status, usedBy: [], notes: 'Release refused.' }];
    entry.checked.evidence = [];
    expect(validateList({ ...pins, entries }, { root: ROOT, today })).toEqual([]);
  });

  it('requires a refusal reason in notes for a held pin', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{ ...entry, status: 'held', usedBy: [] }];
    expect(validateList({ ...pins, entries }, { root: ROOT, today })).toEqual([
      expect.stringContaining('notes'),
    ]);
    expect(validateList({ ...pins, entries: [{ ...entries[0], notes: '  ' }] }, { root: ROOT, today })).toEqual([
      expect.stringContaining('notes'),
    ]);
    expect(validateList({ ...pins, entries: [{ ...entries[0], notes: 'Release refused.' }] },
      { root: ROOT, today })).toEqual([]);
  });
});
