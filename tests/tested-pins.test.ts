import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- a plain ES module of the contributor tooling, without type declarations.
import { findPinStrings, renderPage, scanSkillText, staleEntries, uncoveredHits, validateList } from '../scripts/tested-pins.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
interface ListedPin {
  id: string;
  kind: string;
  policy: { track?: string; minAgeDays?: number };
  usedBy: { path: string; match: string }[];
}
const list = (): { entries: ListedPin[] } => JSON.parse(read('registry/tested-pins.json'));

describe('the shared tested pins', () => {
  it('validates the schema and every reference back into Skill text', () => {
    expect(validateList(list(), { root: ROOT })).toEqual([]);
  });

  it('keeps the 14-day floor on every npm and PyPI entry except comfy-mcp, hyperframes-npm and the newest Remotion (ADRs 0090, 0099, 0101)', () => {
    const packages = list().entries.filter(entry => ['npm', 'pypi'].includes(entry.kind));
    expect(packages.filter(entry => entry.policy.track === 'latest').map(entry => entry.id).sort()).toEqual(['comfy-mcp', 'hyperframes-npm', 'remotion-npm']);
    for (const entry of packages.filter(entry => !['comfy-mcp', 'hyperframes-npm', 'remotion-npm'].includes(entry.id))) {
      expect(entry.policy.minAgeDays, entry.id).toBeGreaterThanOrEqual(14);
    }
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

  const SERVERS = 'registry/hosts/antigravity/mcp/servers.json';
  const pinned = (id: string): ListedPin & { pin: { version: string } } => list().entries.find(e => e.id === id) as ListedPin & { pin: { version: string } };

  it.each([['playwright-mcp', '@playwright/mcp@'], ['chrome-devtools-mcp', 'chrome-devtools-mcp@'], ['markitdown-mcp', 'markitdown-mcp@']])(
    'records the %s launch of the Antigravity entries, so the pin cannot move without it', (id, prefix) => {
      expect(pinned(id).usedBy).toContainEqual({ path: SERVERS, match: `${prefix}${pinned(id).pin.version}` });
    });

  it('records the Firecrawl version the Antigravity setup page names', () => {
    expect(pinned('firecrawl-mcp').usedBy).toContainEqual({ path: 'registry/skills/mcp-setup/references/antigravity.md', match: `firecrawl-mcp@${pinned('firecrawl-mcp').pin.version}` });
  });

  // The pin review refuses a usedBy path outside registry/ and then holds the whole row for a person (workflow-follow-pins, record-review.mjs).
  it.each(['context7-mcp', 'playwright-mcp', 'chrome-devtools-mcp', 'firecrawl-mcp', 'ai-figma-mcp', 'apify-actors-mcp-server', 'markitdown-mcp'])(
    'names no file outside registry/ for %s', id => {
      expect(pinned(id).usedBy.map(use => use.path).filter(file => !file.startsWith('registry/'))).toEqual([]);
    });

  it('records ComfyUI core as an unpinned exception with date, reason and accepted risk', () => {
    const entries = list().entries as unknown as {
      id: string; kind: string; name: string; status: string;
      pin: { date?: string; reason?: string; risk?: string };
    }[];
    const comfy = entries.find(entry => entry.id === 'comfyui-core');
    expect(comfy).toBeDefined();
    expect(comfy?.kind).toBe('unpinned-exception');
    expect(comfy?.name).toBe('Comfy-Org/ComfyUI');
    expect(comfy?.status).toBe('current');
    expect(comfy?.pin.date).toBe('2026-12-02');
    expect(comfy?.pin.reason?.trim().length).toBeGreaterThan(0);
    expect(comfy?.pin.risk?.trim().length).toBeGreaterThan(0);
    expect(entries.some(entry => entry.id === 'comfyui-seedvr2-0-46-0')).toBe(false);
    expect(entries.some(entry => entry.id === 'comfyui-user-managed')).toBe(false);
    expect(entries.filter(entry => entry.name === 'Comfy-Org/ComfyUI')).toHaveLength(1);
    const usedPaths = (list().entries.find(entry => entry.id === 'comfyui-core')?.usedBy ?? []).map(u => u.path);
    expect(usedPaths).toContain('registry/skills/creative-tech-triage/references/stacks/video.json');
    expect(usedPaths).toContain('registry/skills/creative-tech-triage/references/video.md');
  });

  it.each([
    ['react-19-0-0', 'references/runtime.md', '| `react`, `react-dom` | `19.0.0` each |'],
    ['react-19-0-0', 'scripts/project.mjs', "react: '19.0.0', 'react-dom': '19.0.0'"],
    ['remotion-npm', 'references/preflight.md', '`4.0.551` for new setups'],
    ['remotion-4-0-550', 'references/preflight.md', '`4.0.550` for existing projects'],
    ['remotion-4-0-541', 'references/preflight.md', '`4.0.541`'],
    ['remotion-4-0-540', 'references/runtime.md', '`4.0.540`'],
    ['remotion-4-0-540', 'references/preflight.md', '`4.0.540`'],
    ['remotion-4-0-539', 'references/runtime.md', 'Existing `4.0.539`'],
  ])('records the %s reference in %s', (id, file, match) => {
    const path = 'registry/skills/remotion-production/' + file;
    expect(list().entries.find(entry => entry.id === id)?.usedBy).toContainEqual({ path, match });
  });
});

const SKILL = 'registry/skills/ui/SKILL.md';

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
  const text = `Install with\nnpx -y @ui-sdk/react@${version}\n`;
  withSkillFile(SKILL, text, root => check(root, text));
}

function withSkillFile(relative: string, text: string, check: (root: string) => void): void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'au-tested-pins-'));
  try {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text.replace(/\n/g, '\r\n'));
    check(root);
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
      expect(validateList(pins, { root })).toEqual([
        expect.stringContaining(`missing match ${JSON.stringify(`@ui-sdk/react@${listVersion}`)}`),
      ]);
    });
  });

  it('accepts the exact prerelease in both checks with a CRLF Skill file', () => {
    withSkill('0.1.0-beta.20', (root, text) => {
      const pins = fixture();
      pins.entries[0].usedBy[0].match = text.trimEnd();
      expect(uncoveredHits(pins, scanSkillText(root))).toEqual([]);
      expect(validateList(pins, { root })).toEqual([]);
    });
  });

  it('requires an exact version and a matching name, package alias or literal reference in the same file', () => {
    const file = 'registry/skills/ui/install.mjs';
    const figma = fixture('1.0.8').entries[0];
    const react = fixture('19.0.0').entries[0];
    const validator = fixture('2.0.0-dev.3.10').entries[0];
    const entries = [
      { ...figma, name: 'ai-figma-mcp', usedBy: [{ path: file, match: 'ai-figma-mcp@1.0.8' }] },
      { ...react, name: 'react', packages: ['react-dom'], usedBy: [{ path: file, match: "react: '19.0.0'" }] },
      { ...validator, name: 'gltf-validator', usedBy: [{ path: file, match: "const PIN = '2.0.0-dev.3.10'" }] },
    ];
    const text = [
      'npx -y ai-figma-mcp@1.0.8',
      'npx -y unlisted-pkg@1.0.8',
      "const deps = { react: '19.0.0', 'react-dom': '19.0.0' };",
      "const PIN = '2.0.0-dev.3.10';",
    ].join('\n');
    const hits = findPinStrings(text, file).map((hit: { name: string; version: string; text: string }) => ({ ...hit, path: file }));
    expect(uncoveredHits({ entries, exemptions: [] }, hits)).toEqual([
      expect.objectContaining({ name: 'unlisted-pkg', version: '1.0.8', text: 'unlisted-pkg@1.0.8' }),
    ]);
  });

  it('requires the pin value to be a whole token inside the recorded match', () => {
    const match = 'Playwright **1.62.10**';
    const pins = fixture('1.62.1');
    pins.entries[0].usedBy[0].match = match;
    withSkillFile(SKILL, match, root => {
      expect(validateList(pins, { root })).toEqual([
        expect.stringContaining('usedBy.match must contain the pin 1.62.1'),
      ]);
    });
  });

  it.each(['10.1.0', 'x0.1.0', '_0.1.0', '1.0.1.0', '0.1.0_suffix', '0.1.0+build'])(
    'rejects 0.1.0 as a file match inside %s',
    text => {
      const pins = fixture('0.1.0');
      pins.entries[0].usedBy[0].match = '0.1.0';
      withSkillFile(SKILL, text, root => {
        expect(validateList(pins, { root })).toEqual([expect.stringContaining('missing match "0.1.0"')]);
      });
    },
  );

  it('requires exemptions and literal references to contain the whole hit', () => {
    const hit = { path: SKILL, name: 'django', version: '3.2', text: 'django==v3.2' };
    const exemptions = [{ path: SKILL, text: 'django==v3.2.0', reason: 'Illustrative example.' }];
    const [entry] = fixture('3.2').entries;
    const entries = [{ ...entry, usedBy: [{ path: SKILL, match: 'django==v3.2.0' }] }];
    expect(uncoveredHits({ entries: [], exemptions }, [hit])).toEqual([hit]);
    expect(uncoveredHits({ entries, exemptions: [] }, [hit])).toEqual([hit]);
  });

  it('allows a candidate with no Skill references and requires them for a current pin', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    entry.usedBy = [];
    entry.checked.on = '2026-12-04';
    expect(validateList(pins, { root: ROOT })).toEqual([]);
    entry.status = 'current';
    expect(validateList(pins, { root: ROOT })).toEqual([
      expect.stringContaining('current entries must have at least one usedBy'),
    ]);
  });

  it.each([
    ['npx -y @ui-sdk/react@0.1.0-beta.20', 'SKILL.md', '0.1.0-beta.20'],
    ['uvx markitdown-mcp@0.0.1a7', 'SKILL.md', '0.0.1a7'],
    ['django==v3.2.0', 'SKILL.md', '3.2.0'],
    ['django==1.0rc1', 'SKILL.md', '1.0rc1'],
    ['Install mcp-image@0.20.1.', 'SKILL.md', '0.20.1'],
    ['Install pkg@0.1.0-beta.20.', 'SKILL.md', '0.1.0-beta.20'],
    ['Install django==v3.2.0.', 'SKILL.md', '3.2.0'],
    ['torch==2.4.0+cu121', 'SKILL.md', '2.4.0+cu121'],
    ["const PIN = '2.0.0-dev.3.10'", 'install.mjs', '2.0.0-dev.3.10'],
    ['"gltfValidator": "2.0.0-dev.3.10"', 'example.json', '2.0.0-dev.3.10'],
  ])('scans the full version in %s', (text, file, version) => {
    expect(findPinStrings(text, file)).toEqual([expect.objectContaining({ version })]);
  });

  it.each([
    ['https://unpkg.com/three@0.180.0', 'three', '0.180.0'],
    ['@scope/pkg@1.0.0', '@scope/pkg', '1.0.0'],
    ['uvx MarkItDown@0.0.1a7', 'MarkItDown', '0.0.1a7'],
  ])('scans the package name and version once in %s', (text, name, version) => {
    expect(findPinStrings(text, 'SKILL.md')).toEqual([expect.objectContaining({ name, version })]);
  });

  it.each([
    ["Object.freeze(['4.0.539', '4.0.540', REMOTION_VERSION])", 'project.mjs', "'4.0.540'"],
    [`['4.0.539', "4.0.540", REMOTION_VERSION]`, 'project.py', '"4.0.540"'],
  ])('scans literal versions from %s in %s', (array, file, lastLiteral) => {
    const name = 'SUPPORTED_REMOTION_VERSIONS';
    const firstLiteral = "'4.0.539'";
    const text = `${name} = ${array}`;
    expect(findPinStrings(text, file)).toEqual([
      { name, version: '4.0.539', text: firstLiteral, index: text.indexOf(firstLiteral) },
      { name, version: '4.0.540', text: lastLiteral, index: text.indexOf(lastLiteral) },
    ]);
  });

  it.each(['.sh', '.ps1', '.bat', '.cmd', '.jsx', '.tsx'])('scans version pins in %s Skill files', extension => {
    const file = 'registry/skills/ui/install' + extension;
    withSkillFile(file, 'npx -y mcp-image@0.20.1', root => {
      expect(scanSkillText(root)).toEqual([
        { path: file, name: 'mcp-image', version: '0.20.1', text: 'mcp-image@0.20.1' },
      ]);
    });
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
    expect(validateList(pins, { root: ROOT })).toEqual(expect.arrayContaining([
      expect.stringContaining('kind'), expect.stringContaining('status'),
      expect.stringContaining('duplicate id'), expect.stringContaining('held entries must have empty usedBy'),
    ]));
  });

  it('requires a current pin to have reached its minimum age when checked', () => {
    withSkill('0.1.0-beta.20', root => {
      const pins = fixture();
      pins.entries[0].status = 'current';
      expect(validateList(pins, { root })).toEqual([expect.stringContaining('minAgeDays')]);
      pins.entries[0].checked.on = '2026-12-04';
      expect(validateList(pins, { root })).toEqual([]);
    });
  });

  describe('an advisory recorded as a false match', () => {
    const known = { id: 'GHSA-562r-8445-54r2', on: '2026-12-25', why: 'It is about another package.' };
    const problems = (falseMatches: unknown) => {
      let found: string[] = [];
      withSkill('0.1.0-beta.20', root => {
        const pins = fixture();
        Object.assign(pins.entries[0], { falseMatches });
        found = validateList(pins, { root });
      });
      return found;
    };
    it('needs the advisory, the day and the reason', () => {
      expect(problems([known])).toEqual([]);
      for (const bad of [[], 'x', [null], [{ ...known, id: 'zod' }], [{ ...known, on: 'today' }], [{ ...known, why: ' ' }], [{ ...known, until: 'x' }]]) {
        expect(problems(bad).join(), JSON.stringify(bad)).toContain('falseMatches');
      }
    });
    it('stands on the real comfy-cli row', () => {
      const row = JSON.parse(fs.readFileSync(path.resolve('registry/tested-pins.json'), 'utf8')).entries.find((item: any) => item.id === 'comfy-cli');
      expect(row.falseMatches).toEqual([expect.objectContaining({ id: 'GHSA-562r-8445-54r2', why: expect.stringContaining('ComfyUI-Manager') })]);
    });
  });

  describe('a put-off update', () => {
    const putOff = { since: '2026-11-22', times: 2, reason: 'The fixed release is 4 days old.' };

    it('accepts a dated reason on a row in use, also when the pin itself was checked earlier', () => {
      withSkill('0.1.0-beta.20', root => {
        const pins = fixture();
        Object.assign(pins.entries[0], { putOff });
        expect(validateList(pins, { root })).toEqual([]);
        Object.assign(pins.entries[0], { putOff: { ...putOff, since: '2026-12-01' } });
        expect(validateList(pins, { root })).toEqual([]);
      });
    });

    it.each([
      ['since', { ...putOff, since: '2026-11' }],
      ['since', { ...putOff, since: '2026-12-06' }],
      ['times', { ...putOff, times: 0 }],
      ['times', { ...putOff, times: 1.5 }],
      ['reason', { ...putOff, reason: ' ' }],
      ['unknown', { ...putOff, until: '2026-12-29' }],
      ['securityFix', { ...putOff, securityFix: { version: '' } }],
      ['securityFix', { ...putOff, securityFix: { version: '1.0.1', from: 'soon' } }],
      ['putOff', 'later'],
      ['putOff', null],
    ])('refuses a wrong %s', (word, value) => {
      withSkill('0.1.0-beta.20', root => {
        const pins = fixture();
        Object.assign(pins.entries[0], { putOff: value });
        expect(validateList(pins, { root })).toEqual([expect.stringMatching(new RegExp('putOff.*' + word + '|' + word + '.*putOff|^ui-sdk-react: putOff'))]);
      });
    });

    it('refuses it on a held or retired row', () => {
      withSkill('0.1.0-beta.20', root => {
        const pins = fixture();
        Object.assign(pins.entries[0], { putOff, status: 'retired', usedBy: [] });
        expect(validateList(pins, { root })).toEqual([expect.stringContaining('putOff is only allowed on entries in use')]);
      });
    });

    it('shows put-off rows first on the page, the longest list of delays on top', () => {
      const pins = fixture();
      const [entry] = pins.entries;
      pins.entries = [
        { ...entry, id: 'a-once', putOff: { ...putOff, times: 1 } } as typeof entry,
        { ...entry, id: 'b-never' },
        { ...entry, id: 'c-twice', putOff } as typeof entry,
      ];
      const page: string = renderPage(pins);
      const section = page.slice(page.indexOf('## Put off'), page.indexOf('## npm'));
      expect(section).toContain('| c-twice | 2026-11-22 | 2 | The fixed release is 4 days old. |');
      expect(section.indexOf('c-twice')).toBeLessThan(section.indexOf('a-once'));
      expect(section).not.toContain('b-never');
      expect(renderPage(fixture())).not.toContain('## Put off');
    });
  });

  describe('recorded latest-release policy', () => {
    const decided = { by: 'maintainer', on: '2026-12-12', adr: 'docs/adr/0090-comfy-mcp-follows-latest.md' };
    const policy = { cadence: 'weekly', track: 'latest', decided };

    it.each(['npm', 'pypi'])('allows a same-day current %s pin with a recorded decision', kind => {
      withSkill('1.0.0', root => {
        fs.mkdirSync(path.join(root, 'docs/adr'), { recursive: true });
        fs.writeFileSync(path.join(root, decided.adr), '# Decision');
        const pins = fixture('1.0.0');
        const [entry] = pins.entries;
        const current = {
          ...entry, kind, policy, status: 'current',
          pin: { ...entry.pin, publishedAt: decided.on },
          checked: { ...entry.checked, on: decided.on }, nextReview: '2026-12-19',
        };
        expect(validateList({ ...pins, entries: [current] }, { root })).toEqual([]);
        expect(validateList({ ...pins, entries: [{ ...current, policy: entry.policy }] }, { root }))
          .toEqual([expect.stringContaining('did not meet policy.minAgeDays')]);
      });
    });

    it.each([
      { change: { decided: undefined }, error: 'policy.decided' },
      { change: { decided: { ...decided, by: ' ' } }, error: 'policy.decided.by' },
      { change: { decided: { ...decided, on: '2026-02-30' } }, error: 'policy.decided.on' },
      { change: { decided: { ...decided, adr: 'docs/adr/missing.md' } }, error: 'policy.decided.adr' },
      { change: { decided: { ...decided, adr: 'docs/adr' } }, error: 'policy.decided.adr' },
      { change: { decided: { ...decided, adr: '../outside.md' } }, error: 'policy.decided.adr' },
      { change: { minAgeDays: 14 }, error: 'policy.minAgeDays' },
      { change: { track: 'newest', minAgeDays: 14 }, error: 'policy.track' },
    ])('refuses invalid $error (case %#)', ({ change, error }) => {
      const pins = fixture();
      const entry = { ...pins.entries[0], usedBy: [], policy: { ...policy, ...change } };
      expect(validateList({ ...pins, entries: [entry] }, { root: ROOT })).toContainEqual(expect.stringContaining(error));
    });

    it('does not extend the package exception to other kinds', () => {
      const pins = fixture();
      const entry = {
        ...pins.entries[0], kind: 'remote-service', pin: { readOn: decided.on }, usedBy: [],
        policy: { ...policy, cadence: 'monthly' },
      };
      expect(validateList({ ...pins, entries: [entry] }, { root: ROOT })).toEqual([expect.stringContaining('policy.track')]);
    });
  });

  describe('minimum age lifted for one version', () => {
    const lifted = { version: '1.0.0', by: 'maintainer', on: '2026-12-24', adr: 'docs/adr/0085-one-tested-pins-list-and-the-follow-pins-routine.md' };
    const young = (change: Record<string, unknown> = {}, kind = 'npm') => {
      const pins = fixture('1.0.0');
      const [entry] = pins.entries;
      return { ...pins, entries: [{
        ...entry, kind, status: 'current',
        pin: { ...entry.pin, publishedAt: '2026-12-18' },
        checked: { ...entry.checked, on: '2026-12-24' }, nextReview: '2026-12-31',
        policy: { cadence: 'weekly', minAgeDays: 14, ageLifted: { ...lifted, ...change } },
      }] };
    };
    const errors = (pins: ReturnType<typeof young>) => {
      let found: string[] = [];
      withSkill('1.0.0', root => {
        fs.mkdirSync(path.join(root, 'docs/adr'), { recursive: true });
        fs.writeFileSync(path.join(root, lifted.adr), '# Decision');
        found = validateList(pins, { root });
      });
      return found;
    };

    it.each(['npm', 'pypi'])('allows a young current %s pin at exactly that version', kind => {
      expect(errors(young({}, kind))).toEqual([]);
    });

    it.each([
      { change: { version: '1.0.1' }, error: 'policy.ageLifted.version' },
      { change: { version: undefined }, error: 'policy.ageLifted.version' },
      { change: { by: '' }, error: 'policy.ageLifted.by' },
      { change: { on: '2026-02-30' }, error: 'policy.ageLifted.on' },
      { change: { adr: 'docs/adr/missing.md' }, error: 'policy.ageLifted.adr' },
      { change: { on: '2026-12-25' }, error: 'before policy.ageLifted.on' },
    ])('refuses invalid $error (case %#)', ({ change, error }) => {
      expect(errors(young(change))).toContainEqual(expect.stringContaining(error));
    });

    it('keeps the 14-day minimum in the policy, and is not for other kinds or for track latest', () => {
      const pins = young();
      const [entry] = pins.entries;
      const { ageLifted } = entry.policy;
      expect(errors({ ...pins, entries: [{ ...entry, policy: { cadence: 'weekly', minAgeDays: 0, ageLifted } }] }))
        .toContainEqual(expect.stringContaining('policy.minAgeDays'));
      expect(errors({ ...pins, entries: [{ ...entry, policy: { cadence: 'weekly', track: 'latest', decided: lifted, ageLifted } }] } as never))
        .toContainEqual(expect.stringContaining('policy.ageLifted'));
      expect(errors({ ...pins, entries: [{ ...entry, kind: 'github-release', policy: { ...entry.policy, cadence: 'monthly' } }] }))
        .toContainEqual(expect.stringContaining('policy.ageLifted'));
    });
  });

  it.each(['npm', 'pypi'])('requires at least 14 days of minimum age for a standard %s pin', kind => {
    const pins = fixture();
    const [entry] = pins.entries;
    const policy = { cadence: 'weekly' };
    const base = { ...entry, kind, status: 'held', usedBy: [], notes: 'Release refused.' };
    expect(validateList({ ...pins, entries: [{ ...base, policy: { ...policy, minAgeDays: 7 } }] },
      { root: ROOT })).toEqual([expect.stringContaining('policy.minAgeDays')]);
    expect(validateList({ ...pins, entries: [{ ...base, policy }] }, { root: ROOT })).toEqual([
      expect.stringContaining('policy.minAgeDays'),
    ]);
  });

  it.each([
    ['npm', 'weekly', 'monthly'],
    ['pypi', 'weekly', 'monthly'],
    ['github-release', 'monthly', 'weekly'],
    ['hf-file', 'monthly', 'weekly'],
    ['git-commit', 'monthly', 'weekly'],
    ['remote-service', 'monthly', 'weekly'],
  ])('requires %s pins to use a %s cadence', (kind, expected, cadence) => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{
      ...entry, kind, usedBy: [],
      pin: { ...entry.pin, tag: 'v1.0.0', commit: 'a'.repeat(40), readOn: '2026-11-29',
        revision: 'a'.repeat(40), path: 'weights.bin', bytes: 4, sha256: 'a'.repeat(64) },
      policy: { ...entry.policy, cadence },
    }];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([
      expect.stringContaining(`policy.cadence must be ${expected}`),
    ]);
  });

  it('requires a publication date for a candidate with a minimum age', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{
      ...entry, kind: 'git-commit', pin: { commit: 'a'.repeat(40) }, usedBy: [],
      policy: { ...entry.policy, cadence: 'monthly' },
    }];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([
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
    expect(validateList({ ...pins, entries: [{ ...release, policy }] }, { root: ROOT })).toEqual([
      expect.stringContaining('policy.minAgeDays'),
    ]);
    expect(validateList({ ...pins, entries: [{ ...release, policy: { ...policy, minAgeDays: 6 } }] },
      { root: ROOT })).toEqual([expect.stringContaining('policy.minAgeDays')]);
    expect(validateList({ ...pins, entries: [{ ...release, policy: { ...policy, minAgeDays: 7 } }] },
      { root: ROOT })).toEqual([]);
  });

  it('requires the full commit SHA for a GitHub release', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const pin = { tag: 'v1.0.0', commit: 'abcdef0', publishedAt: '2026-11-20' };
    const release = {
      ...entry, kind: 'github-release', usedBy: [], pin, policy: { cadence: 'monthly' },
    };
    const entries = [release];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([
      expect.stringContaining('pin.commit'),
    ]);
    pin.commit = 'a'.repeat(40);
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([]);
  });

  it('requires all file pin fields for an hf-file pin', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const base = { ...entry, kind: 'hf-file', usedBy: [], policy: { cadence: 'monthly' } };
    expect(validateList({ ...pins, entries: [{ ...base, pin: {} }] }, { root: ROOT })).toEqual(
      expect.arrayContaining([
        expect.stringContaining('pin.revision'),
        expect.stringContaining('pin.path'),
        expect.stringContaining('pin.bytes'),
        expect.stringContaining('pin.sha256'),
      ]),
    );
    const pin = { revision: 'a'.repeat(40), path: 'weights.bin', bytes: 4, sha256: 'a'.repeat(64) };
    expect(validateList({ ...pins, entries: [{ ...base, pin }] }, { root: ROOT })).toEqual([]);
    for (const badRevision of ['fixture-revision', 'A'.repeat(40), 'main', `${'a'.repeat(39)}g`]) {
      expect(validateList({ ...pins, entries: [{ ...base, pin: { ...pin, revision: badRevision } }] }, { root: ROOT })).toEqual([
        expect.stringContaining('pin.revision'),
      ]);
    }
  });

  describe('hf-file stackRef', () => {
    const FILE = { repo: 'org/models', revision: 'b'.repeat(40), path: 'weights/model-q8_0.gguf', bytes: 1234, sha256: 'c'.repeat(64) };
    const STACK_PATH = 'registry/skills/example/references/stacks/sound.json';

    function stack(entries: unknown[]): string {
      return JSON.stringify({ schema: 'creative-tech-triage-stack/1', modality: 'sound', entries }, null, 2);
    }
    function pinsFor(ref: unknown, over: Record<string, unknown> = {}) {
      const pins = fixture();
      const [entry] = pins.entries;
      const pin = { revision: FILE.revision, path: FILE.path, bytes: FILE.bytes, sha256: FILE.sha256, stackRef: ref, ...over };
      return { ...pins, entries: [{ ...entry, kind: 'hf-file', name: FILE.repo, usedBy: [], policy: { cadence: 'monthly' }, pin }] };
    }
    function withStack(text: string, check: (root: string) => void): void {
      withSkillFile(STACK_PATH, text, check);
    }
    const good = (id = 'sound.a.one') => ({ id, option: 'A', packages: [{ id: 'p', precision: 'q8_0', files: [{ ...FILE }] }] });
    const ref = (entry = 'sound.a.one', file = STACK_PATH) => ({ path: file, entry });

    it('accepts a reference to the entry that holds the matching file row, with CRLF in the stack file', () => {
      withStack(stack([good()]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([]);
      });
    });

    it('no longer reserves the field', () => {
      withStack(stack([good()]), root => {
        expect(validateList(pinsFor(ref()), { root }).join('\n')).not.toContain('reserved');
      });
    });

    it('requires an object with a path and an entry', () => {
      withStack(stack([good()]), root => {
        for (const bad of ['sound/model', null, [], {}, { path: STACK_PATH }, { entry: 'sound.a.one' }, { ...ref(), extra: 1 }]) {
          expect(validateList(pinsFor(bad), { root }), JSON.stringify(bad)).toEqual([expect.stringContaining('pin.stackRef')]);
        }
      });
    });

    it.each([
      ['an absolute path', () => path.join(os.tmpdir(), 'stack.json')],
      ['a path with a backslash', () => 'registry\\stack.json'],
      ['a path with ..', () => '../outside/stack.json'],
      ['a missing file', () => 'registry/skills/example/references/stacks/missing.json'],
      ['a directory', () => 'registry/skills/example/references/stacks'],
    ])('refuses %s', (_name, file) => {
      withStack(stack([good()]), root => {
        expect(validateList(pinsFor(ref('sound.a.one', file())), { root })).toEqual([expect.stringContaining('pin.stackRef')]);
      });
    });

    it('refuses a stack file that is not JSON or has no entries array', () => {
      withStack('not json', root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('pin.stackRef')]);
      });
      withStack(JSON.stringify({ entries: 'no' }), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('pin.stackRef')]);
      });
    });

    it('refuses a link that leaves the repository', () => {
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'au-stackref-out-'));
      try {
        fs.writeFileSync(path.join(outside, 'stack.json'), stack([good()]));
        withStack(stack([good()]), root => {
          const link = path.join(root, 'registry', 'skills', 'example', 'references', 'stacks', 'linked');
          try { fs.symlinkSync(outside, link, 'junction'); } catch { return; }
          expect(validateList(pinsFor(ref('sound.a.one', 'registry/skills/example/references/stacks/linked/stack.json')), { root }))
            .toEqual([expect.stringContaining('pin.stackRef')]);
        });
      } finally {
        fs.rmSync(outside, { recursive: true, force: true });
      }
    });

    it('needs exactly one entry with the id', () => {
      withStack(stack([good('sound.a.other')]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('sound.a.one')]);
      });
      withStack(stack([good(), good()]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('sound.a.one')]);
      });
    });

    it.each([
      ['repo', { repo: 'org/other' }],
      ['revision', { revision: 'd'.repeat(40) }],
      ['path', { path: 'weights/other.gguf' }],
      ['bytes', { bytes: 1235 }],
      ['sha256', { sha256: 'e'.repeat(64) }],
    ])('refuses a file row whose %s differs from the pin', (_field, change) => {
      const entry = good();
      entry.packages[0].files[0] = { ...FILE, ...change };
      withStack(stack([entry]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('file row')]);
      });
    });

    it('finds the row only in packages[].files[] or files[] of the referenced entry', () => {
      const direct = { id: 'sound.a.one', option: 'A', files: [{ ...FILE }] };
      withStack(stack([direct]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([]);
      });
      const nested = { id: 'sound.a.one', option: 'A', deep: { list: [{ unrelated: true }, { files: [{ ...FILE }] }] } };
      withStack(stack([nested]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('file row')]);
      });
      const omitted = { id: 'sound.a.one', option: 'A', packages: [{ id: 'p', precision: 'f32', files: [], omittedFiles: [{ ...FILE }] }] };
      withStack(stack([omitted]), root => {
        expect(validateList(pinsFor(ref()), { root })).toEqual([expect.stringContaining('file row')]);
      });
      const other = { id: 'sound.a.other', option: 'A', files: [{ ...FILE }] };
      withStack(stack([{ id: 'sound.a.one-empty', option: 'A' }, other]), root => {
        expect(validateList(pinsFor(ref('sound.a.one-empty')), { root })).toEqual([expect.stringContaining('file row')]);
      });
    });

    it('refuses stackRef on non-hf-file pins or on held/retired pins', () => {
      withStack(stack([good()]), root => {
        const npmPins = fixture();
        (npmPins.entries[0].pin as Record<string, unknown>).stackRef = ref();
        expect(validateList(npmPins, { root })).toEqual(expect.arrayContaining([expect.stringContaining('stackRef')]));

        for (const status of ['held', 'retired'] as const) {
          const inactive = pinsFor(ref());
          inactive.entries[0].status = status;
          if (status === 'held') (inactive.entries[0] as Record<string, unknown>).notes = 'Refused.';
          expect(validateList(inactive, { root })).toEqual(expect.arrayContaining([expect.stringContaining('stackRef')]));
        }
      });
    });

    it('works with an unchanged pin that has no stackRef', () => {
      const pins = pinsFor(undefined);
      delete (pins.entries[0].pin as Record<string, unknown>).stackRef;
      expect(validateList(pins, { root: ROOT })).toEqual([]);
    });

    it('has an in-use pin pointing at every file row of every shipped stack and rejects incomplete rows', () => {
      const dirs = fs.readdirSync(path.join(ROOT, 'registry/skills'), { withFileTypes: true }).filter(d => d.isDirectory())
        .map(d => `registry/skills/${d.name}/references/stacks`).filter(d => fs.existsSync(path.join(ROOT, d)));
      type PinEntry = {
        id?: string; kind: string; status: string; name: string;
        pin: {
          tag?: string; version?: string; commit?: string; stackRef?: { path: string; entry: string }; path?: string;
          assets?: { file: string; bytes: number; sha256: string }[];
        };
      };
      type RuntimeBuild = {
        kind?: string; asset: string; bytes: number; sha256: string;
        companion?: { asset: string; bytes: number; sha256: string };
      };
      type ShippedStack = {
        file: string;
        json: {
          runtimes?: { id: string; name?: string; pin?: string; commit?: string; tag?: string; delivery?: string; kind?: string; builds?: RuntimeBuild[] }[];
          entries: { id: string; runtime?: string; files?: unknown[]; packages?: { files?: unknown[] }[] }[];
        };
      };
      const pins = list().entries as unknown as PinEntry[];
      const inUse = pins.filter(p => p.status === 'current' || p.status === 'candidate');
      const fileRowsOf = (entry: { files?: unknown[]; packages?: { files?: unknown[] }[] }) => [
        ...(Array.isArray(entry.files) ? entry.files : []),
        ...(Array.isArray(entry.packages) ? entry.packages.flatMap(pkg => Array.isArray(pkg.files) ? pkg.files : []) : []),
      ] as { repo?: unknown; revision?: unknown; path?: unknown; bytes?: unknown; sha256?: unknown }[];

      const checkStacks = (stacks: { file: string; json: { entries: { id: string; files?: unknown[]; packages?: { files?: unknown[] }[] }[] } }[], pinList: PinEntry[]) => {
        const active = pinList.filter(p => p.status === 'current' || p.status === 'candidate');
        const missing: string[] = [];
        for (const { file, json } of stacks) {
          for (const entry of json.entries) {
            for (const row of fileRowsOf(entry)) {
              if (typeof row.repo !== 'string' || typeof row.revision !== 'string' || typeof row.path !== 'string'
                || !Number.isInteger(row.bytes) || (row.bytes as number) < 0
                || typeof row.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(row.sha256)) {
                missing.push(`${file} ${entry.id}: file row missing repo/revision/path/bytes/sha256`);
                continue;
              }
              const hit = active.some(p => p.kind === 'hf-file' && p.name === row.repo && p.pin.path === row.path
                && p.pin.stackRef?.path === file && p.pin.stackRef?.entry === entry.id);
              if (!hit) missing.push(`${file} ${entry.id} ${row.repo} ${row.path}`);
            }
          }
        }
        return missing;
      };

      const shippedStacks: ShippedStack[] = [];
      for (const dir of dirs) {
        for (const name of fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.json'))) {
          const file = `${dir}/${name}`;
          shippedStacks.push({ file, json: JSON.parse(read(file)) });
        }
      }
      const missing = checkStacks(shippedStacks, inUse);
      expect(missing, `hf-file pins with a stackRef are missing for:\n${missing.join('\n')}`).toEqual([]);

      // Verify the reverse check catches missing sha256/bytes and retired/held pins
      const incompleteRow = checkStacks([{ file: STACK_PATH, json: { entries: [{ id: 'e1', packages: [{ files: [{ repo: 'o/r', revision: 'a'.repeat(40), path: 'f.bin' }] }] }] } }], inUse);
      expect(incompleteRow).toEqual([expect.stringContaining('missing repo/revision/path/bytes/sha256')]);
      const heldOnly = checkStacks(
        [{ file: STACK_PATH, json: { entries: [good()] } }],
        [{ kind: 'hf-file', status: 'held', name: FILE.repo, pin: { path: FILE.path, stackRef: ref() } }],
      );
      expect(heldOnly).toEqual([`${STACK_PATH} sound.a.one ${FILE.repo} ${FILE.path}`]);

      // Every runtime build asset and companion in every shipped stack matches the pin named by runtime.pin.
      const checkRuntimeBuilds = (stacks: ShippedStack[]): string[] => {
        const missingBuilds: string[] = [];
        for (const { file, json } of stacks) {
          for (const rt of json.runtimes ?? []) {
            if (rt.id === 'comfyui' && rt.delivery === 'user-managed') {
              const reference = inUse.find(p => p.kind === 'unpinned-exception' && p.id === rt.pin && p.name === rt.name);
              if (!reference || rt.commit !== undefined || rt.tag !== undefined || rt.builds?.length !== 0) {
                missingBuilds.push(`${file} runtime ${rt.id}: missing or mismatched unpinned user-managed reference ${rt.pin}`);
              }
              continue;
            }
            if (rt.kind === 'python') {
              // The Python tier ships no runtime binary: uv is the user's own tool. Its pins live in each
              // entry: the maker code commit and a git build source must have in-use git-commit pins.
              if (rt.pin !== undefined || rt.builds?.length !== 0) {
                missingBuilds.push(`${file} runtime ${rt.id}: a python runtime carries no pin or builds of its own`);
              }
              for (const entry of (json.entries ?? []).filter(e => e.runtime === rt.id)) {
                const python = (entry as { python?: { code?: { repo: string; commit: string }; build?: { source?: { kind: string; repo?: string; commit?: string } } } }).python;
                const sources = [python?.code, python?.build?.source?.kind === 'git' ? python.build.source : undefined].filter(Boolean) as { repo?: string; commit?: string }[];
                if (!python?.code) missingBuilds.push(`${file} ${entry.id}: python entry without maker code`);
                for (const s of sources) {
                  if (!inUse.some(p => p.kind === 'git-commit' && p.name === s.repo && p.pin.commit === s.commit)) {
                    missingBuilds.push(`${file} ${entry.id}: missing in-use git-commit pin ${s.repo}@${s.commit}`);
                  }
                }
              }
              continue;
            }
            const pypiPin = inUse.find(p => p.kind === 'pypi' && p.id === rt.pin);
            if (pypiPin) {
              const builds = rt.builds ?? [];
              const version = pypiPin.pin.version;
              if (!version || builds.length === 0 || !builds.every(b =>
                b.kind === 'pypi-wheel' && b.asset.includes(version) && /^[0-9a-f]{64}$/i.test(b.sha256)
                && Number.isInteger(b.bytes) && b.bytes > 0)) {
                missingBuilds.push(`${file} runtime ${rt.id}: missing or mismatched in-use pypi pin ${rt.pin}`);
              }
              continue;
            }
            const pin = inUse.find(p => p.kind === 'github-release' && p.id === rt.pin);
            if (!pin) { missingBuilds.push(`${file} runtime ${rt.id}: missing in-use github-release pin ${rt.pin}`); continue; }
            const assets = pin.pin.assets ?? [];
            for (const b of rt.builds ?? []) {
              for (const item of [b, ...(b.companion ? [b.companion] : [])]) {
                const found = assets.find(a => a.file === item.asset && a.bytes === item.bytes && a.sha256.toLowerCase() === item.sha256.toLowerCase());
                if (!found) missingBuilds.push(`${file} runtime ${rt.id}: asset ${item.asset} missing or mismatched in pin ${rt.pin}`);
              }
            }
          }
        }
        return missingBuilds;
      };
      const missingBuilds = checkRuntimeBuilds(shippedStacks);
      expect(missingBuilds, `runtime build/companion pin mismatches:\n${missingBuilds.join('\n')}`).toEqual([]);

      const pypiStack = structuredClone(shippedStacks.find(s => s.json.runtimes?.some(rt =>
        inUse.some(p => p.kind === 'pypi' && p.id === rt.pin)))!);
      const pypiRuntime = pypiStack.json.runtimes!.find(rt =>
        inUse.some(p => p.kind === 'pypi' && p.id === rt.pin))!;
      const badBuilds: ((build: RuntimeBuild) => void)[] = [
        build => { build.kind = 'archive'; },
        build => { build.asset = 'mflux.whl'; },
        build => { build.sha256 = 'not-a-digest'; },
        build => { build.bytes = 0; },
        build => { build.bytes = 1.5; },
      ];
      for (const makeBad of badBuilds) {
        const invalid = structuredClone(pypiStack);
        makeBad(invalid.json.runtimes!.find(rt => rt.id === pypiRuntime.id)!.builds![0]);
        expect(checkRuntimeBuilds([invalid])).toEqual([expect.stringContaining('missing or mismatched in-use pypi pin')]);
      }
      const noBuilds = structuredClone(pypiStack);
      noBuilds.json.runtimes!.find(rt => rt.id === pypiRuntime.id)!.builds = [];
      expect(checkRuntimeBuilds([noBuilds])).toEqual([expect.stringContaining('missing or mismatched in-use pypi pin')]);

      // A python runtime pins nothing itself; an entry whose maker commit has no in-use git-commit pin is caught.
      const pyStack = structuredClone(shippedStacks.find(s => s.json.runtimes?.some(rt => rt.kind === 'python'))!);
      const pyRuntime = pyStack.json.runtimes!.find(rt => rt.kind === 'python')!;
      const pyEntry = pyStack.json.entries.find(e => e.runtime === pyRuntime.id) as unknown as { python: { code: { commit: string } } };
      pyEntry.python.code.commit = 'f'.repeat(40);
      expect(checkRuntimeBuilds([pyStack])).toEqual([expect.stringContaining('missing in-use git-commit pin')]);
      const pyPinned = structuredClone(shippedStacks.find(s => s.json.runtimes?.some(rt => rt.kind === 'python'))!);
      pyPinned.json.runtimes!.find(rt => rt.kind === 'python')!.pin = 'some-pin';
      expect(checkRuntimeBuilds([pyPinned])).toEqual([expect.stringContaining('carries no pin or builds')]);
    });
  });

  it('requires calendar dates in YYYY-MM-DD format', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{
      ...entry,
      kind: 'remote-service',
      usedBy: [],
      pin: { publishedAt: '2026-02-30', readOn: '2026-11-29T00:00:00Z' },
      policy: { ...entry.policy, cadence: 'monthly' },
      checked: { ...entry.checked, on: '2026-11-9' },
      nextReview: '2026-12',
    }];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual(expect.arrayContaining([
      expect.stringContaining('pin.publishedAt'),
      expect.stringContaining('pin.readOn'),
      expect.stringContaining('checked.on'),
      expect.stringContaining('nextReview'),
    ]));
  });

  it('requires optional notes and licence notes to be non-empty when present', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{ ...entry, usedBy: [], notes: '', licence: { ...entry.licence, note: '  ' } }];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([
      expect.stringContaining('licence.note must be a non-empty string'),
      expect.stringContaining('notes must be a non-empty string'),
    ]);
  });

  it('renders a remote service read date in the Published column', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{
      ...entry, kind: 'remote-service', usedBy: [], pin: { readOn: '2026-11-28' }, policy: { cadence: 'monthly' },
    }];
    expect(renderPage({ ...pins, entries })).toContain('| Licence | Published | Checked on |');
    expect(renderPage({ ...pins, entries })).toContain('| MIT | 2026-11-28 | 2026-11-29 |');
  });

  it('requires recorded evidence for a current pin', () => {
    withSkill('0.1.0-beta.20', root => {
      const pins = fixture();
      pins.entries[0].status = 'current';
      pins.entries[0].checked.on = '2026-12-04';
      pins.entries[0].checked.evidence = [];
      expect(validateList(pins, { root })).toEqual([expect.stringContaining('checked.evidence')]);
    });
  });

  it.each(['candidate', 'held', 'retired'])('allows empty evidence for a %s pin', status => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{ ...entry, status, usedBy: [], notes: 'Release refused.' }];
    entry.checked.evidence = [];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([]);
  });

  it('requires a refusal reason in notes for a held pin', () => {
    const pins = fixture();
    const [entry] = pins.entries;
    const entries = [{ ...entry, status: 'held', usedBy: [] }];
    expect(validateList({ ...pins, entries }, { root: ROOT })).toEqual([
      expect.stringContaining('notes'),
    ]);
    expect(validateList({ ...pins, entries: [{ ...entries[0], notes: '  ' }] }, { root: ROOT })).toEqual([
      expect.stringContaining('notes'),
    ]);
    expect(validateList({ ...pins, entries: [{ ...entries[0], notes: 'Release refused.' }] },
      { root: ROOT })).toEqual([]);
  });

  describe('unpinned-exception entries', () => {
    const INSTALL_TEXT = 'Install the current ComfyUI release from Comfy-Org/ComfyUI (GPL-3.0).';
    function exceptionFixture(pinOver: Record<string, unknown> = {}, entryOver: Record<string, unknown> = {}) {
      const base = fixture().entries[0];
      return {
        schema: 'tested-pins/1',
        entries: [{
          ...base,
          id: 'comfyui-core',
          kind: 'unpinned-exception',
          name: 'Comfy-Org/ComfyUI',
          source: 'https://github.com/Comfy-Org/ComfyUI/releases',
          pin: {
            date: '2026-12-02',
            reason: 'Highly active project tested on each commit; one version pin cannot satisfy every custom node.',
            risk: 'A core update may break a custom node.',
            ...pinOver,
          },
          licence: { spdx: 'GPL-3.0' },
          usedBy: [{ path: SKILL, match: INSTALL_TEXT }],
          policy: { cadence: 'monthly' },
          nextReview: '2027-01-02',
          status: 'current',
          ...entryOver,
        }],
        exemptions: [],
      };
    }

    it('accepts a valid unpinned-exception row and renders its date, reason and risk', () => {
      withSkillFile(SKILL, INSTALL_TEXT, root => {
        const pins = exceptionFixture();
        expect(validateList(pins, { root })).toEqual([]);
        const page = renderPage(pins);
        expect(page).toContain('## unpinned-exception');
        expect(page).toContain('| comfyui-core | Comfy-Org/ComfyUI | 2026-12-02 | current | GPL-3.0 | Highly active project');
        expect(page).toContain('A core update may break a custom node.');
      });
    });

    it('refuses a malformed unpinned-exception row (missing or invalid date, reason, risk, extra pin key, wrong cadence, or empty usedBy)', () => {
      withSkillFile(SKILL, INSTALL_TEXT, root => {
        const missingDate = exceptionFixture();
        delete (missingDate.entries[0].pin as Record<string, unknown>).date;
        expect(validateList(missingDate, { root })).toEqual([expect.stringContaining('pin.date')]);

        expect(validateList(exceptionFixture({ date: '2026-02-30' }), { root })).toEqual([expect.stringContaining('pin.date')]);
        expect(validateList(exceptionFixture({ reason: '  ' }), { root })).toEqual([expect.stringContaining('pin.reason')]);
        expect(validateList(exceptionFixture({ risk: '' }), { root })).toEqual([expect.stringContaining('pin.risk')]);
        expect(validateList(exceptionFixture({ version: '0.46.0' }), { root })).toEqual([expect.stringContaining('unknown pin key version')]);
        expect(validateList(exceptionFixture({ commit: 'a'.repeat(40) }), { root })).toEqual([expect.stringContaining('unknown pin key commit')]);
        expect(validateList(exceptionFixture({}, { id: 'some-node', name: 'someone/some-node' }), { root })).toEqual([
          expect.stringContaining('unpinned-exception is allowed only for comfyui-core'),
        ]);
        expect(validateList(exceptionFixture({}, { policy: { cadence: 'weekly' } }), { root })).toEqual([
          expect.stringContaining('policy.cadence must be monthly'),
        ]);
        expect(validateList(exceptionFixture({}, { usedBy: [] }), { root })).toEqual([
          expect.stringContaining('current entries must have at least one usedBy'),
        ]);
      });
    });

    it('keeps the two-way match honest: an unpinned-exception does not cover a version pin string and still checks usedBy in Skill text', () => {
      withSkillFile(SKILL, 'Install ComfyUI@0.46.0 or ComfyUI==0.46.0.', root => {
        const pins = exceptionFixture();
        expect(uncoveredHits(pins, scanSkillText(root))).toEqual([
          { path: SKILL, name: 'ComfyUI', version: '0.46.0', text: 'ComfyUI@0.46.0' },
          { path: SKILL, name: 'ComfyUI', version: '0.46.0', text: 'ComfyUI==0.46.0' },
        ]);
        expect(validateList(pins, { root })).toEqual([
          expect.stringContaining(`missing match ${JSON.stringify(INSTALL_TEXT)}`),
        ]);
      });
    });
  });
});

describe('tested pins CLI detection', () => {
  it.each([
    ['Linux alias', 'linux', '/fixtures/tested-pins.mjs', '/fixtures/tested-pins.mjs', true],
    ['Windows alias', 'win32', 'C:\\Fixtures\\tested-pins.mjs', 'c:\\fixtures\\tested-pins.mjs', true],
    ['module import', 'linux', undefined, '/fixtures/tested-pins.mjs', false],
  ])('detects CLI invocation for a %s', async (_scenario, platform, argvRealPath, moduleRealPath, isCli) => {
    const write = vi.fn();
    const argvPath = 'alias.mjs';
    const realpathSync = vi.fn((file: string) => file === argvPath ? argvRealPath : moduleRealPath);
    const argv = argvRealPath ? ['node', argvPath, '--unexpected'] : ['node'];
    vi.resetModules();
    vi.doMock('node:fs', () => ({ default: { realpathSync } }));
    vi.doMock('node:process', () => ({
      default: { argv, platform, stderr: { write } },
    }));
    try {
      // @ts-expect-error -- the contributor script is a plain ES module without declarations.
      await import('../scripts/tested-pins.mjs');
      if (isCli) {
        expect(realpathSync).toHaveBeenCalledWith(argvPath);
        expect(realpathSync).toHaveBeenCalledWith(path.join(ROOT, 'scripts/tested-pins.mjs'));
        expect(write).toHaveBeenCalledWith('Usage: node scripts/tested-pins.mjs [--check]\n');
      } else {
        expect(realpathSync).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
      }
    } finally {
      vi.doUnmock('node:process');
      vi.doUnmock('node:fs');
      vi.resetModules();
    }
  });
});
