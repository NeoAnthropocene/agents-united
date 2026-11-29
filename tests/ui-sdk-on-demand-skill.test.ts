import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053, UI-1: the in-house Skill `ui-sdk-on-demand`, its Claude layer for the Artifact route, its twelve evals,
 * its catalog entry and its tested-pins rows. Offline: this suite reads repository files only. The Skill is built now
 * and released in UI-2, not before 2026-12-13 (decision D35), so no Bundle lists it yet.
 */

const ROOT = process.cwd();
const NAME = 'ui-sdk-on-demand';
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', NAME);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const LAYER_FILE = path.join(ROOT, 'registry', 'hosts', 'claude', 'skills', NAME, 'SKILL.md');
const MARKER = path.join(ROOT, 'tests', 'fixtures', 'laid-out-skills', NAME);
const PIN = '0.1.0-beta.20';
const TAG_COMMIT = '308522b1be92bde6d0137a5058ccd264a88e5f57';
const REQUIRED_HEADINGS = [
  '## Overview & Purpose',
  '## Execution Triggers',
  '## Input/Output Requirements',
  '## Step-by-Step Runbook',
  '## Code & Config Exemplars',
  '## Edge Cases & Error Recovery',
  '## Verification Checklist',
];
const STYLESHEET_LINK = /<link\b[^>]*\brel\s*=\s*["']?stylesheet\b/i;

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const readJson = <T>(file: string): T => JSON.parse(read(file)) as T;

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
}

/** The shared Skill text a user can be sent to read: SKILL.md and every markdown file under references/. */
function sharedText(): { file: string; text: string }[] {
  const files = [path.join(SKILL_DIR, 'SKILL.md'), ...walk(path.join(SKILL_DIR, 'references')).filter(file => file.endsWith('.md'))];
  return files.filter(file => fs.existsSync(file)).map(file => ({ file: path.relative(ROOT, file).replace(/\\/g, '/'), text: read(file) }));
}

interface EvalFile { skill_name: string; evals: { id: number; prompt: string; expected_output: string }[] }
interface PinEntry {
  id: string; kind: string; name: string; source: string; status: string;
  pin: { version?: string; commit?: string; publishedAt?: string };
  licence: { spdx: string; note?: string };
  usedBy: { path: string; match: string }[];
  checked: { on: string; by: string; method: string; evidence: string[] };
  policy: { cadence: string; minAgeDays?: number; humanReview?: boolean };
  nextReview: string; packages?: string[]; notes?: string;
}

describe('the files exist', () => {
  it('has the shared Skill, its references, the Claude layer and the layout marker', () => {
    expect(fs.existsSync(SKILL_FILE), 'registry/skills/ui-sdk-on-demand/SKILL.md').toBe(true);
    for (const reference of ['fit-and-conflicts', 'overrides', 'no-build', 'source', 'test-set']) {
      expect(fs.existsSync(path.join(SKILL_DIR, 'references', `${reference}.md`)), `references/${reference}.md`).toBe(true);
    }
    expect(fs.existsSync(LAYER_FILE), 'the Claude layer').toBe(true);
    expect(fs.existsSync(MARKER), 'tests/fixtures/laid-out-skills/ui-sdk-on-demand').toBe(true);
    expect(fs.existsSync(MARKER) ? fs.statSync(MARKER).size : -1, 'the marker file is empty').toBe(0);
  });

  it('keeps SKILL.md and the Claude layer within 90 lines and 6,000 characters', () => {
    for (const file of [path.join(SKILL_DIR, 'SKILL.md'), LAYER_FILE]) {
      const text = read(file);
      expect(text.split('\n').length, `${path.relative(ROOT, file)} lines`).toBeLessThanOrEqual(90);
      expect(text.length, `${path.relative(ROOT, file)} characters`).toBeLessThanOrEqual(6000);
    }
  });

  it('gives the layer the same name, description and metadata as the shared Skill', () => {
    const frontmatter = (text: string): string => text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    const shared = frontmatter(read(path.join(SKILL_DIR, 'SKILL.md')));
    expect(shared).toContain(`name: ${NAME}`);
    expect(shared).toMatch(/description: "?Use when /);
    expect(shared).toMatch(/author: agents-united/);
    expect(shared).toMatch(/version: "?1\.0\.0"?/);
    expect(shared).toMatch(/license: MIT/);
    expect(frontmatter(read(LAYER_FILE))).toBe(shared);
  });
});

describe('the twelve evals', () => {
  it('splits them five and seven, with distinct ids, one skill_name and no repeated prompt', () => {
    const main = readJson<EvalFile>(path.join(SKILL_DIR, 'evals', 'evals.json'));
    const extended = readJson<EvalFile>(path.join(SKILL_DIR, 'evals', 'extended.json'));
    expect(main.skill_name).toBe(NAME);
    expect(extended.skill_name).toBe(NAME);
    expect(main.evals).toHaveLength(5);
    expect(extended.evals).toHaveLength(7);
    const all = [...main.evals, ...extended.evals];
    expect(new Set(all.map(item => item.id)).size, 'distinct ids').toBe(12);
    expect(all.map(item => item.id).sort((left, right) => left - right)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(new Set(all.map(item => item.prompt)).size, 'distinct prompts').toBe(12);
    for (const item of all) {
      expect(item.prompt.length, `eval ${item.id} prompt`).toBeGreaterThanOrEqual(40);
      expect(item.expected_output.length, `eval ${item.id} expected_output`).toBeGreaterThanOrEqual(40);
    }
    expect((extended as EvalFile & { status?: string }).status).toBe('prepared-not-run');
  });

  it('requires eval 5 to install only the exact candidate pin after user acceptance', () => {
    const main = readJson<EvalFile>(path.join(SKILL_DIR, 'evals', 'evals.json'));
    const eval5 = main.evals.find(item => item.id === 5);
    expect(eval5).toBeDefined();
    expect(eval5!.expected_output).toContain(PIN);
    expect(eval5!.expected_output).toMatch(/--save-exact/);
    expect(eval5!.expected_output).toMatch(/-E\b/);
    expect(eval5!.expected_output).toMatch(/never a floating tag/i);
    expect(eval5!.expected_output).toMatch(/candidate/i);
    expect(eval5!.expected_output).toContain('2026-12-13');
    expect(eval5!.expected_output).toMatch(/accepts that candidate pin in this conversation/i);
    expect(eval5!.expected_output).toMatch(/offers (?:option )?B or C/i);
  });
});

describe('the release gate of D35', () => {
  it('lists the Skill in no Bundle until UI-2', () => {
    const bundles = readJson<{ bundles: Record<string, { skills?: string[] }> }>(path.join(ROOT, 'registry', 'bundles.json')).bundles;
    for (const [bundle, definition] of Object.entries(bundles)) {
      expect(definition.skills ?? [], `${bundle} lists ${NAME}: release is UI-2, not before 2026-12-13`).not.toContain(NAME);
    }
  });

  it('lists no @ui-sdk/ package under prerequisites.requiredPackages in any Bundle', () => {
    const bundles = readJson<{ bundles: Record<string, { prerequisites?: { requiredPackages?: string[] } }> }>(path.join(ROOT, 'registry', 'bundles.json')).bundles;
    for (const [bundle, definition] of Object.entries(bundles)) {
      const uiSdkPkgs = (definition.prerequisites?.requiredPackages ?? []).filter(pkg => pkg.startsWith('@ui-sdk/'));
      expect(uiSdkPkgs, `${bundle} lists @ui-sdk/ under prerequisites.requiredPackages`).toEqual([]);
    }
  });

  it('says the pin is a candidate that is not yet released in both SKILL.md and the Claude layer', () => {
    for (const file of [SKILL_FILE, LAYER_FILE]) {
      const text = read(file);
      expect(text, file).toMatch(/candidate/);
      expect(text, file).toMatch(/not yet released/i);
      expect(text, file).toMatch(/UI-2/);
    }
  });
});

describe('what the shared text may and may not say', () => {
  it('never carries the vendor site, an unpinned tag, the skills CLI, a stylesheet link, jsdelivr or Artifact in shared text', () => {
    for (const { file, text } of sharedText()) {
      expect(text, `${file}: ui-sdk.dev`).not.toContain('ui-sdk.dev');
      expect(text, `${file}: @latest`).not.toContain('@latest');
      expect(text, `${file}: npx skills`).not.toContain('npx skills');
      expect(text, `${file}: a stylesheet link`).not.toMatch(STYLESHEET_LINK);
      expect(text, `${file}: cdn.jsdelivr.net`).not.toContain('cdn.jsdelivr.net');
      expect(text, `${file}: Artifact`).not.toMatch(/\bartifacts?\b/i);
    }
  });

  it('keeps the same four bans in the Claude layer', () => {
    const text = read(LAYER_FILE);
    expect(text).not.toContain('ui-sdk.dev');
    expect(text).not.toContain('@latest');
    expect(text).not.toContain('npx skills');
    expect(text).not.toMatch(STYLESHEET_LINK);
  });

  it('keeps all seven required headings in both SKILL.md and the Claude layer', () => {
    for (const file of [SKILL_FILE, LAYER_FILE]) {
      const text = read(file);
      for (const heading of REQUIRED_HEADINGS) {
        expect(text, `${file} missing ${heading}`).toMatch(new RegExp(`^${heading.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`, 'm'));
      }
    }
  });

  it('links every file under references/ from both SKILL.md and the Claude layer', () => {
    for (const target of [SKILL_FILE, LAYER_FILE]) {
      const skill = read(target);
      for (const file of walk(path.join(SKILL_DIR, 'references'))) {
        const relative = path.relative(SKILL_DIR, file).replace(/\\/g, '/');
        expect(skill, `${target} does not link ${relative}`).toContain(`](${relative})`);
      }
    }
  });

  it('installs with exact versions only, and states that nothing is installed before the answer in both SKILL.md and the Claude layer', () => {
    for (const file of [SKILL_FILE, LAYER_FILE]) {
      const skill = read(file);
      expect(skill, file).toMatch(/--save-exact|-E\b/);
      expect(skill, file).toContain(`@ui-sdk/core@${PIN}`);
      expect(skill, file).toMatch(/nothing is installed before the user('|’)s answer/i);
      expect(skill, file).toMatch(/never a required prerequisite/i);
      expect(skill, file).toMatch(/public\/vendor\/ui-sdk@/);
      expect(skill, file).toContain('node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md');
      expect(skill, file).toMatch(/A, install[^\n]*references\/fit-and-conflicts\.md/);
      expect(skill, file).toMatch(/public\/vendor\/ui-sdk@<version>\/[^\n]*differs from the pin[^\n]*use it for this job[^\n]*separate step[^\n]*integrity check/i);
    }
  });

  it('names no Host tool in the shared Skill', () => {
    for (const { file, text } of sharedText()) {
      expect(text, `${file}`).not.toMatch(/\b(ToolSearch|AskUserQuestion|WebFetch|chrome-devtools-mcp)\b/);
    }
  });
});

describe('the Claude layer for the Artifact route', () => {
  it('loads the pinned jsdelivr web.js as a module and inlines web.css from pinned bytes with the Apache-2.0 notice', () => {
    const text = read(LAYER_FILE);
    expect(text).toContain(`<script type="module" src="https://cdn.jsdelivr.net/npm/@ui-sdk/web@${PIN}/browser/web.js">`);
    expect(text).toContain('browser/web.css');
    expect(text).toContain(`https://cdn.jsdelivr.net/npm/@ui-sdk/web@${PIN}/browser/web.css`);
    expect(text).toMatch(/read[^\n]*as text/i);
    expect(text).toMatch(/never linked/i);
    expect(text).toMatch(/inlined/i);
    expect(text).toMatch(/<style>/);
    expect(text).toMatch(/Apache-2\.0/);
    expect(text).toMatch(/Google Fonts/);
  });

  it('keeps every non-Artifact line of SKILL.md in the Claude layer with no drift', () => {
    const body = (file: string): string[] => read(file).replace(/^---\n[\s\S]*?\n---\n/, '').split('\n');
    const layerLines = new Set(body(LAYER_FILE));
    for (const line of body(SKILL_FILE)) {
      if (/^\s*-\s+\*\*B, no-build page\*\*:/.test(line)) continue;
      expect(layerLines.has(line), `Claude layer is missing shared line: ${line}`).toBe(true);
    }
  });

  it('records the reason for the layer in references/source.md', () => {
    const source = read(path.join(SKILL_DIR, 'references', 'source.md'));
    expect(source).toMatch(/Claude layer/i);
    expect(source).toMatch(/ADR 0069/);
    expect(source).toContain('Copyright 2026 Vercel, Inc.');
    expect(source).toContain(TAG_COMMIT);
    expect(source).toMatch(/link, don(’|')t copy/i);
    expect(source).toContain('2026-12-13');
    expect(source).toMatch(/UI-2/);
  });
});

describe('the tested-pins rows', () => {
  const list = readJson<{ entries: PinEntry[] }>(path.join(ROOT, 'registry', 'tested-pins.json'));
  const byId = (id: string): PinEntry => {
    const entry = list.entries.find(item => item.id === id);
    expect(entry, `tested-pins entry ${id}`).toBeDefined();
    return entry!;
  };
  const SKILL_PREFIX = `registry/skills/${NAME}/`;

  it('holds the ui-sdk row as a candidate at the beta pin, used only inside the Skill', () => {
    const entry = byId('ui-sdk');
    expect(entry.kind).toBe('npm');
    expect(entry.name).toBe('@ui-sdk/core');
    expect(entry.packages).toEqual(['@ui-sdk/react', '@ui-sdk/vue', '@ui-sdk/svelte', '@ui-sdk/solid', '@ui-sdk/web']);
    expect(entry.source).toBe('https://www.npmjs.com/package/@ui-sdk/core');
    expect(entry.pin).toEqual({ version: PIN, publishedAt: '2026-11-29' });
    expect(entry.status).toBe('candidate');
    expect(entry.licence.spdx).toBe('Apache-2.0');
    expect(entry.licence.note ?? '').toMatch(/beta terms/i);
    expect(entry.policy).toEqual({ cadence: 'weekly', minAgeDays: 14 });
    expect(entry.nextReview).toBe('2026-12-06');
    expect(entry.notes ?? '').toContain('2026-12-13');
    expect(entry.checked.on).toBe('2026-11-29');
    expect(entry.checked.by).toBe('Plan 053 Team CAT lead (Claude Opus 5.5)');
    expect(entry.checked.method).toBe('upstream-evidence');
    expect(entry.checked.evidence.join('\n')).toMatch(/sha512-LuC5Ks\+/);
    expect(entry.usedBy.length).toBeGreaterThan(0);
    for (const use of entry.usedBy) {
      expect(use.path.startsWith(SKILL_PREFIX) || use.path === `registry/hosts/claude/skills/${NAME}/SKILL.md`, use.path).toBe(true);
    }
    expect(entry.usedBy.some(use => use.path === `registry/hosts/claude/skills/${NAME}/SKILL.md`)).toBe(true);
  });

  it('holds one candidate row per test-set package at its latest stable version', () => {
    const expected: Record<string, [string, string, string]> = {
      vitest: ['vitest', '5.1.2', '2026-11-25'],
      jsdom: ['jsdom', '31.0.1', '2026-11-13'],
      'testing-library-react': ['@testing-library/react', '16.3.3', '2026-08-27'],
      'testing-library-dom': ['@testing-library/dom', '10.4.2', '2026-09-13'],
      'testing-library-user-event': ['@testing-library/user-event', '14.6.13', '2026-11-18'],
    };
    for (const [id, [name, version, publishedAt]] of Object.entries(expected)) {
      const entry = byId(id);
      expect(entry.kind, id).toBe('npm');
      expect(entry.name, id).toBe(name);
      expect(entry.pin, id).toEqual({ version, publishedAt });
      expect(entry.status, id).toBe('candidate');
      expect(entry.licence.spdx, id).toBe('MIT');
      expect(entry.policy, id).toEqual({ cadence: 'weekly', minAgeDays: 14 });
      expect(entry.nextReview, id).toBe('2026-12-06');
      expect(entry.usedBy.length, id).toBeGreaterThan(0);
      for (const use of entry.usedBy) expect(use.path.startsWith(SKILL_PREFIX), `${id}: ${use.path}`).toBe(true);
    }
  });

  it('holds the vercel-ui source row as a candidate, reviewed monthly by a person', () => {
    const entry = byId('vercel-ui');
    expect(entry.kind).toBe('git-commit');
    expect(entry.name).toBe('vercel-labs/ui');
    expect(entry.source).toBe('https://github.com/vercel-labs/ui');
    expect(entry.pin).toEqual({ commit: TAG_COMMIT, publishedAt: '2026-11-29' });
    expect(entry.status).toBe('candidate');
    expect(entry.licence.spdx).toBe('Apache-2.0');
    expect(entry.policy).toEqual({ cadence: 'monthly', humanReview: true });
    expect(entry.nextReview).toBe('2026-12-29');
    expect(entry.usedBy).toEqual([{ path: 'registry/skills/external-skill-catalog/sources.json', match: TAG_COMMIT }]);
  });
});

describe('key rules in the references', () => {
  it('requires gh issue create only after the user saw the text and said yes in references/overrides.md', () => {
    const text = read(path.join(SKILL_DIR, 'references', 'overrides.md'));
    const line = text.split('\n').find(item => item.includes('gh issue create'));
    expect(line).toBeDefined();
    expect(line).toMatch(/only after the user[^\n]*seen[^\n]*text[^\n]*said yes/i);
  });

  it('requires asking before installing the test set and limits @testing-library/react to React in references/test-set.md', () => {
    const text = read(path.join(SKILL_DIR, 'references', 'test-set.md'));
    expect(text).toMatch(/ask the user before installing/i);
    expect(text).toMatch(/@testing-library\/react[^\n]*only for React/i);
    expect(text).toMatch(/Vue, Svelte, Solid and plain HTML use their own testing library or none/i);
  });

  it('records the option A package sizes in references/fit-and-conflicts.md', () => {
    const text = read(path.join(SKILL_DIR, 'references', 'fit-and-conflicts.md'));
    expect(text).toContain('@ui-sdk/core');
    expect(text).toContain('6 MB');
    expect(text).toContain('@ui-sdk/react');
    expect(text).toContain('3.2 MB');
    expect(text).toMatch(/per component/i);
    expect(text).toContain('browser/');
    expect(text).toContain('@ui-sdk/web');
    expect(text).toContain('1.4 MB');
  });
});

describe('the catalog entry', () => {
  const catalog = path.join(ROOT, 'registry', 'skills', 'external-skill-catalog');
  const entry = readJson<{ entries: Record<string, unknown>[] }>(path.join(catalog, 'entries', 'frontend.json'))
    .entries.find(item => item.id === 'vercel-ui/ui-sdk');

  it('is hidden until UI-2 and says so, with preferLocal and overrides set', () => {
    expect(entry, 'vercel-ui/ui-sdk').toBeDefined();
    expect(entry!.source).toBe('vercel-ui');
    expect(entry!.path).toBe('packages/core/skills/ui-sdk');
    expect(entry!.visible).toBe(false);
    expect(String(entry!.hiddenReason)).toContain('2026-12-13');
    expect(entry!.preferLocal).toBe('node_modules/@ui-sdk/core/skills/ui-sdk/');
    expect(entry!.overrides).toBe('registry/skills/ui-sdk-on-demand/references/overrides.md');
    expect(entry!.neighbours).toEqual([NAME, 'frontend-component-design']);
    expect(entry!.bundles).toEqual(['frontend-engineering']);
  });

  it('has its source row at the tag commit', () => {
    const sources = readJson<{ sources: Record<string, Record<string, string>> }>(path.join(catalog, 'sources.json')).sources;
    expect(sources['vercel-ui']).toMatchObject({
      repo: 'vercel-labs/ui', commit: TAG_COMMIT, readOn: '2026-11-29', licence: 'Apache-2.0',
      licenceFile: 'LICENSE', licenceClass: 'permissive', cadence: 'monthly',
    });
  });
});
