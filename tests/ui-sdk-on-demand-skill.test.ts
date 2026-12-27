import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Plan 053, UI-1 and UI-2: the in-house Skill `ui-sdk-on-demand`, its Claude layer for the Artifact route, its twelve evals,
 * its catalog entry and its tested-pins rows. Offline: this suite reads repository files only. The Skill was built in UI-1
 * and released on 2026-12-17 (UI-2, decision D35) after a real-install eval: the six pin rows are `current`,
 * `frontend-engineering` and `full` list it, the two Consultation Maps point to it, and the known limits of the release
 * are written down in references/fit-and-conflicts.md.
 */

const ROOT = process.cwd();
const NAME = 'ui-sdk-on-demand';
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', NAME);
const SKILL_FILE = path.join(SKILL_DIR, 'SKILL.md');
const LAYER_FILE = path.join(ROOT, 'registry', 'hosts', 'claude', 'skills', NAME, 'SKILL.md');
const MARKER = path.join(ROOT, 'tests', 'fixtures', 'laid-out-skills', NAME);
const PIN = '0.1.0-beta.26';
/** The pin of the first release, kept in the record of the 2026-12-17 eval. */
const FIRST_PIN = '0.1.0-beta.20';
const TAG_COMMIT = 'c6507be6c850ecf69147101ec01d8b8aeff181c6';
const RELEASE_DAY = '2026-12-17';
/** The pin moved to beta.26 at six days old: the maintainer lifted the minimum age for it (ADR 0122). */
const MOVE_DAY = '2026-12-24';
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

// The Cline .yml profile also uses a delimited YAML header followed by Markdown.
function frontmatter(file: string): string {
  const header = /^---\n([\s\S]*?)(?<=\n)---[ \t]*(?=\n|$)/.exec(read(file))?.[1]?.trim();
  if (!header) throw new Error(`Missing or empty frontmatter in ${path.relative(ROOT, file)}`);
  return header;
}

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
    const shared = frontmatter(SKILL_FILE);
    expect(shared).toContain(`name: ${NAME}`);
    expect(shared).toMatch(/description: "?Use when /);
    expect(shared).toMatch(/author: agents-universe/);
    expect(shared).toMatch(/version: "?1\.1\.0"?/);
    expect(shared).toMatch(/license: MIT/);
    expect(frontmatter(LAYER_FILE)).toBe(shared);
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

  it('requires eval 5 to install the exact tested pin, name any newer beta and say why it is not used', () => {
    const main = readJson<EvalFile>(path.join(SKILL_DIR, 'evals', 'evals.json'));
    const eval5 = main.evals.find(item => item.id === 5);
    expect(eval5).toBeDefined();
    expect(eval5!.prompt).toMatch(/I choose A[\s\S]*newest version/i);
    const output = eval5!.expected_output;
    expect(output).toMatch(/^Before installing, checks with npm view and names any newer beta[\s\S]*tested version[\s\S]*14-day[\s\S]*own test\. Waits for the user to agree to the pin, then installs/i);
    expect(output).toContain(PIN);
    expect(output).toMatch(/--save-exact \(or -E\)/);
    expect(output).toMatch(/never a floating tag or range/i);
    expect(output).toMatch(/reports each command with its exit code/i);
    expect(output).toMatch(/keeps any newer version already installed/i);
    expect(eval5!.expected_output, 'the pin is released: no candidate or release-date wording').not.toMatch(/candidate|2026-12-13|accepts that/i);
  });

  it('keeps the prepared-not-run status of the twelve prompts: nothing in the file says they ran', () => {
    const extended = readJson<EvalFile & { status?: string; plan?: string }>(path.join(SKILL_DIR, 'evals', 'extended.json'));
    const main = readJson<EvalFile & { status?: string }>(path.join(SKILL_DIR, 'evals', 'evals.json'));
    expect(main.status).toBe('prepared-not-run');
    expect(extended.status).toBe('prepared-not-run');
    expect(extended.plan ?? '', 'the plan note no longer says the eval is still to come').not.toMatch(/not before 2026-12-13/);
    expect(extended.plan ?? '').toMatch(/not run as prompts/i);
  });
});

describe('the release of D35 (UI-2, 2026-12-17)', () => {
  it('lists the Skill in frontend-engineering and full, and in no other Bundle', () => {
    const bundles = readJson<{ bundles: Record<string, { skills?: string[] }> }>(path.join(ROOT, 'registry', 'bundles.json')).bundles;
    const listing = Object.entries(bundles).filter(([, definition]) => (definition.skills ?? []).includes(NAME)).map(([bundle]) => bundle).sort();
    expect(listing).toEqual(['frontend-engineering', 'full']);
  });

  it('lists no @ui-sdk/ package under prerequisites.requiredPackages in any Bundle', () => {
    const bundles = readJson<{ bundles: Record<string, { prerequisites?: { requiredPackages?: string[] } }> }>(path.join(ROOT, 'registry', 'bundles.json')).bundles;
    for (const [bundle, definition] of Object.entries(bundles)) {
      const uiSdkPkgs = (definition.prerequisites?.requiredPackages ?? []).filter(pkg => pkg.startsWith('@ui-sdk/'));
      expect(uiSdkPkgs, `${bundle} lists @ui-sdk/ under prerequisites.requiredPackages`).toEqual([]);
    }
  });

  it('keeps no pre-release wording in SKILL.md, the Claude layer or the references, and keeps the rule for a pin that is a candidate again', () => {
    for (const file of [SKILL_FILE, LAYER_FILE]) {
      const text = read(file);
      expect(text, file).not.toMatch(/not yet released/i);
      expect(text, file).not.toMatch(/UI-2/);
      expect(text, file).not.toContain('2026-12-13');
      expect(text, file).toMatch(/is a `candidate` again, say so and use it only if the user accepts it/);
    }
    for (const { file, text } of sharedText()) {
      expect(text, `${file}: build-only wording`).not.toMatch(/not yet released|build only|until UI-2|UI-2 (real-install )?eval|release no earlier/i);
      expect(text, `${file}: a candidate row`).not.toMatch(/\bcandidate rows?\b|pins are `candidate`|Each pin is a `candidate`/i);
    }
  });

  it('points to the known limits from step 4 and tells the agent what to do when the newest version is asked for', () => {
    for (const file of [SKILL_FILE, LAYER_FILE]) {
      const text = read(file);
      expect(text, file).toContain('](references/fit-and-conflicts.md#known-limits)');
      expect(text, file).toMatch(/Say the known limits first/);
      expect(text, file).toMatch(/newest version[^\n]*before any install[^\n]*newer beta[^\n]*npm view[^\n]*tested[^\n]*14-day[^\n]*own test[^\n]*install the pin only after the user agrees/i);
      expect(text, file).toMatch(/keep any newer version already installed/i);
    }
  });
});

describe('the known limits of the release (references/fit-and-conflicts.md)', () => {
  const section = (): string => {
    const text = read(path.join(SKILL_DIR, 'references', 'fit-and-conflicts.md'));
    const match = /\n## Known limits[^\n]*\n([\s\S]*?)(?=\n## |$)/.exec(text);
    expect(match, 'a "## Known limits" section').not.toBeNull();
    return match![1]!;
  };

  it('is dated, and says what was tested and in what', () => {
    const text = section();
    expect(text).toContain(MOVE_DAY);
    expect(text).toMatch(/Combobox, Menu and AlertDialog/);
    expect(text).toMatch(/React 19/);
    expect(text).toMatch(/Vite/);
    expect(text).toMatch(/Chromium/);
  });

  it('says what an empty Combobox list leaves behind, and that the agent tells the user and files nothing unasked', () => {
    const text = section();
    expect(text).toMatch(/empty `listbox`/);
    expect(text).toContain('aria-required-children');
    expect(text).toMatch(/needs review/i);
    expect(text).toMatch(/no way to hide it/i);
    expect(text).toMatch(/do not hack around it/i);
    expect(text).toMatch(/only after the user[^\n]*seen[^\n]*text[^\n]*said yes/i);
  });

  it('lists what was not tested', () => {
    const text = section();
    for (const item of ['screen reader', 'touch', 'Firefox', 'WebKit', 'Vue', 'Svelte', 'Solid', 'hosted preview page']) {
      expect(text, item).toContain(item);
    }
    expect(text).toMatch(/not tested/i);
    expect(text).toMatch(/other components/i);
  });

  it('says UI SDK warns about an AlertDialog inside a form', () => {
    expect(section()).toMatch(/AlertDialog[^\n]*inside a `<form>`/);
    expect(section()).toMatch(/outside the form/i);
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

  it('records the reason for the layer and the release in references/source.md', () => {
    const source = read(path.join(SKILL_DIR, 'references', 'source.md'));
    expect(source).toMatch(/Claude layer/i);
    expect(source).toMatch(/ADR 0069/);
    expect(source).toContain('Copyright 2026 Vercel, Inc.');
    expect(source).toContain(TAG_COMMIT);
    expect(source).toMatch(/link, don(’|')t copy/i);
    expect(source).toContain(RELEASE_DAY);
    expect(source).toMatch(/UI-2/);
    expect(source).toContain('ended with "pass with conditions"');
    expect(source).toContain("maintainer's exception");
    expect(source).toContain(MOVE_DAY);
    expect(source).toContain('0122-minimum-age-lifted-for-named-versions.md');
    expect(source, 'upstream removed the link to the Vercel beta terms').toMatch(/removed that link/);
    expect(source).toContain('](fit-and-conflicts.md#known-limits)');
    expect(source).not.toMatch(/not before 2026-12-13|Until then no Bundle|are `candidate` rows/);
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

  it('holds the ui-sdk row as current at the beta pin, with the evidence of both evals, used only inside the Skill', () => {
    const entry = byId('ui-sdk');
    expect(entry.kind).toBe('npm');
    expect(entry.name).toBe('@ui-sdk/core');
    expect(entry.packages).toEqual(['@ui-sdk/react', '@ui-sdk/vue', '@ui-sdk/svelte', '@ui-sdk/solid', '@ui-sdk/web']);
    expect(entry.source).toBe('https://www.npmjs.com/package/@ui-sdk/core');
    expect(entry.pin).toEqual({ version: PIN, publishedAt: '2026-12-18' });
    expect(entry.status).toBe('current');
    expect(entry.licence.spdx).toBe('Apache-2.0');
    expect(entry.licence.note ?? '').toMatch(/beta terms/i);
    expect(entry.policy).toEqual({
      cadence: 'weekly', minAgeDays: 14,
      ageLifted: { version: PIN, by: 'maintainer', on: MOVE_DAY, adr: 'docs/adr/0122-minimum-age-lifted-for-named-versions.md' },
    });
    expect(entry.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(entry.notes ?? '').toContain(RELEASE_DAY);
    expect(entry.notes ?? '').toContain('ended with "pass with conditions"');
    expect(entry.notes ?? '').toContain("maintainer's exception");
    expect(entry.notes ?? '').toMatch(/vue, svelte and solid were not/i);
    expect(entry.checked.on).toBe(MOVE_DAY);
    expect(entry.checked.by).toMatch(/^Team LEADER OPTIMIZER/);
    expect(entry.checked.method).toBe('upstream-evidence');
    const evidence = entry.checked.evidence.join('\n');
    expect(evidence, 'the earlier integrity line is kept').toMatch(/sha512-LuC5Ks\+/);
    expect(evidence).toContain('Real-install eval');
    expect(evidence).toMatch(/React 19\.3\.1/);
    expect(evidence).toMatch(/Vite 8\.4\.1/);
    expect(evidence).toMatch(/TypeScript 7\.0\.2/);
    expect(evidence).toMatch(/12 of 12/);
    expect(evidence).toMatch(/Antigravity and Codex/);
    expect(evidence).toMatch(/pass with conditions/);
    expect(evidence).toContain(FIRST_PIN);
    expect(evidence, 'the integrity of the pin').toMatch(/sha512-VP0AQxU2/);
    const notRun = entry.checked.evidence.flatMap(line => line.split(/(?<=[.!?])\s+/))
      .filter(sentence => sentence.includes('NOT run'));
    expect(notRun).toHaveLength(1);
    for (const adapter of ['vue', 'svelte', 'solid', 'web']) {
      expect(notRun[0], adapter).toMatch(new RegExp(`\\b${adapter}\\b`));
    }
    expect(evidence).toMatch(/maintainer/i);
    expect(entry.usedBy.length).toBeGreaterThan(0);
    for (const use of entry.usedBy) {
      expect(use.path.startsWith(SKILL_PREFIX) || use.path === `registry/hosts/claude/skills/${NAME}/SKILL.md`, use.path).toBe(true);
    }
    expect(entry.usedBy.some(use => use.path === `registry/hosts/claude/skills/${NAME}/SKILL.md`)).toBe(true);
  });

  it('holds one current row per test-set package at the version the 2026-12-17 eval installed', () => {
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
      expect(entry.status, id).toBe('current');
      expect(entry.licence.spdx, id).toBe('MIT');
      expect(entry.policy, id).toEqual({ cadence: 'weekly', minAgeDays: 14 });
      expect(entry.nextReview, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.checked.on, id).toBe(RELEASE_DAY);
      expect(entry.checked.by, id).toMatch(/^Plan 053 Team ENCORE/);
      expect(entry.checked.method, id).toBe('upstream-evidence');
      expect(entry.checked.evidence.join('\n'), `${id}: the eval`).toMatch(/Real-install eval 2026-12-17[^\n]*12 of 12/);
      expect(entry.checked.evidence.join('\n'), `${id}: React only`).toMatch(/Only React was run/);
      expect(entry.notes ?? '', `${id}: no pre-release wording`).not.toMatch(/candidate|below the 14-day|until UI-2/);
      expect(entry.usedBy.length, id).toBeGreaterThan(0);
      for (const use of entry.usedBy) expect(use.path.startsWith(SKILL_PREFIX), `${id}: ${use.path}`).toBe(true);
    }
  });

  it('holds the vercel-ui source row as a candidate, reviewed monthly by a person', () => {
    const entry = byId('vercel-ui');
    expect(entry.kind).toBe('git-commit');
    expect(entry.name).toBe('vercel-labs/ui');
    expect(entry.source).toBe('https://github.com/vercel-labs/ui');
    expect(entry.pin).toEqual({ commit: TAG_COMMIT, publishedAt: '2026-12-18' });
    expect(entry.status).toBe('candidate');
    expect(entry.licence.spdx).toBe('Apache-2.0');
    expect(entry.policy).toEqual({ cadence: 'monthly', humanReview: true });
    expect(entry.nextReview).toMatch(/^\d{4}-\d{2}-\d{2}$/);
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
    expect(text).toContain('7.1 MB');
    expect(text).toContain('@ui-sdk/react');
    expect(text).toContain('3.8 MB');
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

  it('stays hidden because it is opened only through the in-house Skill, with preferLocal and overrides set', () => {
    expect(entry, 'vercel-ui/ui-sdk').toBeDefined();
    expect(entry!.source).toBe('vercel-ui');
    expect(entry!.path).toBe('packages/core/skills/ui-sdk');
    expect(entry!.visible).toBe(false);
    expect(String(entry!.hiddenReason)).toContain('Opened only through ui-sdk-on-demand');
    expect(String(entry!.hiddenReason), 'the release date gate is over').not.toMatch(/not before 2026-12-13|released in UI-2/);
    expect(entry!.preferLocal).toBe('node_modules/@ui-sdk/core/skills/ui-sdk/');
    expect(entry!.overrides).toBe('registry/skills/ui-sdk-on-demand/references/overrides.md');
    expect(entry!.neighbours).toEqual([NAME, 'frontend-component-design']);
    expect(entry!.bundles).toEqual(['frontend-engineering']);
  });

  it('names no date gate in the catalog source notes', () => {
    const sources = read(path.join(catalog, 'references', 'sources.md'));
    const row = sources.split('\n').find(line => line.startsWith('| `vercel-ui`'));
    expect(row, 'the vercel-ui row of references/sources.md').toBeDefined();
    expect(row).not.toMatch(/hidden until UI-2/);
    expect(row).toMatch(/opened only through `ui-sdk-on-demand`/);
  });

  it('has its source row at the tag commit', () => {
    const sources = readJson<{ sources: Record<string, Record<string, string>> }>(path.join(catalog, 'sources.json')).sources;
    expect(sources['vercel-ui']).toMatchObject({
      repo: 'vercel-labs/ui', commit: TAG_COMMIT, readOn: MOVE_DAY, licence: 'Apache-2.0',
      licenceFile: 'LICENSE', licenceClass: 'permissive', cadence: 'monthly',
    });
  });
});

describe('the wiring of UI-2: two Consultation Map rows, their host files and three library-neutral edits', () => {
  const AGENTS = path.join(ROOT, 'registry', 'agents');
  const rowsOf = (file: string): string[] => read(file).split('\n').filter(line => line.startsWith('|') && line.includes(`\`${NAME}\``));

  it('gives the frontend architect one map row: the situation, the offer rule, the Bundle, and what to do where the Skill is not installed', () => {
    const rows = rowsOf(path.join(AGENTS, 'subagent-frontend-architect.md'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Interactive component (menu, combobox, dialog, tree, date picker, drag and drop) or a custom widget');
    expect(rows[0]).toMatch(/offer per its step 3/i);
    expect(rows[0]).toContain('`frontend-engineering`');
    expect(rows[0]).toContain('not installed here; report to orchestrator');
  });

  it('gives the accessibility lead one map row for the APG check with @ui-sdk/core/testing, with the same not-installed rule', () => {
    const rows = rowsOf(path.join(AGENTS, 'subagent-accessibility-lead.md'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('APG');
    expect(rows[0]).toContain('@ui-sdk/core/testing');
    expect(rows[0]).toContain('`frontend-engineering`');
    expect(rows[0]).toContain('not installed here; report to orchestrator');
  });

  it('adds no frontmatter skills: entry to either role (the Skill stays on demand)', () => {
    for (const stem of ['subagent-frontend-architect', 'subagent-accessibility-lead']) {
      expect(frontmatter(path.join(AGENTS, `${stem}.md`)), stem).not.toContain(NAME);
    }
  });

  const HOST_FILES = [
    'registry/hosts/claude/agents/frontend-architect.md',
    'registry/hosts/claude/agents/agency-frontend-architect.md',
    'registry/hosts/claude/agents/accessibility-lead.md',
    'registry/hosts/antigravity/agents/frontend-architect.md',
    'registry/hosts/cline/agents/frontend-architect.yml',
  ];
  it.each(HOST_FILES)('%s holds one three-column skill-table row for the Skill and no frontmatter entry', rel => {
    const file = path.join(ROOT, rel);
    const rows = rowsOf(file);
    expect(rows, rel).toHaveLength(1);
    expect(rows[0], rel).toMatch(/^\| [^|]+ \| `ui-sdk-on-demand` \| [^|]+ \|$/);
    expect(frontmatter(file), rel).not.toContain(NAME);
  });

  it('keeps the host row of the accessibility lead on the APG check and the architects on the interactive component', () => {
    expect(rowsOf(path.join(ROOT, HOST_FILES[2]!))[0]).toContain('@ui-sdk/core/testing');
    for (const rel of [HOST_FILES[0]!, HOST_FILES[1]!, HOST_FILES[3]!, HOST_FILES[4]!]) {
      expect(rowsOf(path.join(ROOT, rel))[0], rel).toContain('Interactive component (menu, combobox, dialog, tree, date picker, drag and drop) or a custom widget');
    }
  });

  it('makes frontend-component-design, accessibility-audit and interactive-prototype-builder library-neutral', () => {
    const skill = (name: string): string => read(path.join(ROOT, 'registry', 'skills', name, 'SKILL.md'));
    expect(skill('frontend-component-design')).toContain(
      'Use each part the installed headless layer provides and its way of changing elements (for example `render`). Skip Phases 1.3, 2.2 and 2.4 only for those parts, and run all phases for every other widget. Always keep visible focus styling (2.3), since a headless layer brings none.',
    );
    expect(skill('accessibility-audit')).toContain(
      "If the project's headless layer ships an APG test helper, run it too. It does not replace axe or the manual pass.",
    );
    const builder = skill('interactive-prototype-builder');
    expect(builder).toContain("the project's headless layer, if any");
    expect(builder).not.toMatch(/Radix/);
  });

  it('keeps accessibility-audit inside the layout limits after the edit', () => {
    const text = read(path.join(ROOT, 'registry', 'skills', 'accessibility-audit', 'SKILL.md'));
    expect(text.split('\n').length).toBeLessThanOrEqual(90);
    expect(text.length).toBeLessThanOrEqual(6000);
  });
});

describe('the counts and the texts that state them', () => {
  const bundles = readJson<{ bundles: Record<string, { skills?: string[] }> }>(path.join(ROOT, 'registry', 'bundles.json')).bundles;
  const full = bundles.full!.skills ?? [];
  const workflows = full.filter(skill => skill.startsWith('workflow-')).length;
  const domain = full.length - workflows;
  const registryTotal = fs.readdirSync(path.join(ROOT, 'registry', 'skills'), { withFileTypes: true }).filter(entry => entry.isDirectory()).length;

  it('has the Skill in full and frontend-engineering', () => {
    expect(full).toContain(NAME);
    expect(bundles['frontend-engineering']!.skills).toContain(NAME);
  });

  it('states the full count, read from the registry, in CONTEXT.md and PROJECT.md, and no longer calls the Skill build-only', () => {
    const context = read(path.join(ROOT, 'CONTEXT.md'));
    const project = read(path.join(ROOT, 'PROJECT.md'));
    expect(context).toContain(`${full.length} end-user Skills (${domain} domain + ${workflows} workflow playbooks)`);
    expect(project).toContain(`${full.length} end-user Skills: ${domain} domain + ${workflows} workflows`);
    expect(project).toContain(`the registry now holds ${registryTotal} Skills and \`full\` ${full.length}`);
    expect(project).toContain(`The registry holds 62 canonical agents and ${registryTotal} Skills; \`full\` lists 59 agents and ${full.length} end-user Skills`);
    for (const [file, text] of [['CONTEXT.md', context], ['PROJECT.md', project]] as const) {
      expect(text, `${file}: build-only`).not.toMatch(/build-only `ui-sdk-on-demand`/);
    }
  });
});

describe('Plan 053 records the release', () => {
  const plan = read(path.join(ROOT, 'plans', '053-creative-triage-catalog-pins-and-gap-skills.md'));
  const index = read(path.join(ROOT, 'plans', 'README.md'));

  it('has a Log entry of 2026-12-17 by Team ENCORE that says it fairly', () => {
    const lines = plan.split('\n');
    const start = lines.findIndex(line => /^- \*\*2026-12-17\b/.test(line) && line.includes('ui-sdk-on-demand'));
    expect(start, 'the Log entry').toBeGreaterThanOrEqual(0);
    const end = lines.findIndex((line, index) => index > start && line.startsWith('- **'));
    const entry = lines.slice(start, end < 0 ? undefined : end).join('\n');
    expect(entry).toContain('Team ENCORE');
    expect(entry).toMatch(/two rounds/i);
    expect(entry).toMatch(/pass with conditions/);
    for (const fixed of ['phone', 'print message', 'focus ring', 'unique', 'status', 'test id']) expect(entry, `round 2 fixed: ${fixed}`).toContain(fixed);
    expect(entry).toMatch(/below the fold/);
    expect(entry).toMatch(/empty listbox/);
    expect(entry).toMatch(/gaps in the builder's log/i);
    expect(entry).toMatch(/left out the word "candidate"/);
    expect(entry).toContain("maintainer's exception");
    expect(entry).toContain('The pin met the age rule (18 days).');
    expect(entry).toContain('The eval ended with "pass with conditions".');
    expect(entry).toContain('0.1.0-beta.25');
  });

  it('no longer lists UI-2 as open, and records the release in the Status, in the UI stream and in the index', () => {
    const status = plan.split('\n').find(line => line.startsWith('Status:')) ?? '';
    expect(status).not.toMatch(/Still not built or open: UI-2|UI-2 \(release gate not before 2026-12-13\)/);
    expect(status).toMatch(/UI-2/);
    expect(status).toContain(RELEASE_DAY);
    expect(status).toContain("maintainer's exception");
    const stream = /### Stream UI[^\n]*\n([\s\S]*?)\n## Release gates/.exec(plan)?.[1] ?? '';
    expect(stream).toContain('UI-2. Release.');
    const gate = plan.split('\n').find(line => line.startsWith('| UI SDK date |'));
    for (const text of [stream, gate, index.split('\n').find(line => line.includes('2026-12-17 Plan 053, UI-2 released'))]) {
      expect(text).toContain('18 days');
      expect(text).toContain('ended with "pass with conditions"');
      expect(text).toContain("maintainer's exception");
    }
    expect(gate).toContain('Full eval pass');
    expect(stream).not.toMatch(/Not before 2026-12-13/);
    expect(index).toMatch(/^\*\*2026-12-17 Plan 053, UI-2 released:\*\*/m);
  });
});
