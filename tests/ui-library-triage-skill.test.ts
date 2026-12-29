import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Plan 055: the Skill `ui-library-triage`. Offline: repository files and temporary project folders only. The data file is the one
 * source of facts; the pages under references/pages/ are generated from it (`node scripts/ui-library-pages.mjs`), and the script
 * reads a project and prints options. It installs nothing.
 */

const ROOT = process.cwd();
const NAME = 'ui-library-triage';
const SKILL_DIR = path.join(ROOT, 'registry', 'skills', NAME);
const REL = `registry/skills/${NAME}`;
const SCRIPT = path.join(SKILL_DIR, 'scripts', 'ui-libraries.mjs');
const DATA = path.join(SKILL_DIR, 'references', 'libraries.json');
const DAY = 86_400_000;

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

interface Option { library: string; when: string; asked?: string[] }
interface Job {
  id: string; name: string; page: string; layer: string; words: string[]; noLibraryWhen: string; noLibraryDo: string;
  default: Option | { own: string; when: string }; alternatives: Option[]; installed: Record<string, string>; blocked?: string;
}
interface Library {
  id: string; name: string; delivery: string; source: string; useWhen: string; notWhen: string; rival: { name: string; decides: string };
  scenarios: string[];
  needs: { react?: string; tailwind: string; other: string; server: string; conflicts: string };
  fit: { tailwind: boolean; react?: number; brings?: string };
  packages: string[]; shadcnItems?: string[]; copied?: string;
  licence: { spdx: string; clientWork: string }; cost: string; size: string; accessibility: string; reducedMotion: string;
  maintenance: { released: string; state: string }; builtAt: { version: string; on: string } | null;
  checked: { on: string; by: string; not: string[] };
}
interface Pack { spec: string; released: string; licence: string; repository: string; provenance: boolean; security: string; ageLifted?: string; checkedOn?: string }
interface Refused { name: string; packages: string[]; words: string[]; kind: string; reason: string; instead: string }
interface Copied {
  id: string; repository: string; commit: string; licence: string; licenceFile: string;
  items: { name: string; needs: string[]; reducedMotion: boolean; files: { path: string; sha256: string }[] }[];
}
interface Data {
  schema: string; checkedOn: string; jobs: Job[]; libraries: Library[]; packages: Pack[]; refused: Refused[]; copied: Copied[];
  otherFrameworks: { job: string; vue: string; svelte: string; html: string }[];
}
interface Project {
  root: string; framework: string; react: string | null; tailwind: string | null; packageManager: string;
  bases: string[]; shadcn: { base: string } | null; installed: Record<string, string>; notes: string[];
}
interface Card {
  job: string; library: string; recommended: boolean; status: string; warnings: string[]; commands: string[]; afterInstall: string[]; needs: Library['needs']; versions: string[];
}
interface Options { job: string; noLibrary: { when: string; do: string }; recommended: string; cards: Card[]; refused: Refused[]; notes: string[] }
interface Script {
  loadData: () => Data;
  detectProject: (dir: string) => Project;
  optionsFor: (data: Data, job: string, project: Project, named?: string) => Options;
  verifyCopies: (data: Data, files: string[], recorded?: Record<string, string>) => { file: string; status: string; sha256: string; match?: string }[];
}

let data: Data;
let script: Script;
let renderPages: (data: Data) => Record<string, string>;
beforeAll(async () => {
  data = JSON.parse(read(DATA)) as Data;
  script = await import(/* @vite-ignore */ `file://${SCRIPT.replace(/\\/g, '/')}`) as Script;
  ({ renderPages } = await import(/* @vite-ignore */ `file://${path.join(ROOT, 'scripts', 'ui-library-pages.mjs').replace(/\\/g, '/')}`) as {
    renderPages: (data: Data) => Record<string, string>;
  });
});

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});
function project(files: Record<string, unknown>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-lib-'));
  temps.push(dir);
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
  return dir;
}
const REACT = { react: '^19.2.0', 'react-dom': '^19.2.0' };
const pkg = (dependencies: Record<string, string>, extra: Record<string, unknown> = {}) => ({ name: 'app', private: true, dependencies, ...extra });
const tree = (dir: string): string[] => fs.readdirSync(dir, { recursive: true }).map(String).sort();

function skillFiles(): string[] {
  return (fs.readdirSync(SKILL_DIR, { recursive: true }) as string[]).map(file => path.join(SKILL_DIR, file)).filter(file => fs.statSync(file).isFile());
}

describe('the files', () => {
  it('has the Skill, its pages, its script, its evals and the empty layout marker', () => {
    for (const file of ['SKILL.md', 'references/libraries.json', 'references/not-offered.md', 'references/asking.md', 'references/installing.md',
      'references/pages/index.md', 'scripts/ui-libraries.mjs', 'evals/evals.json']) {
      expect(fs.existsSync(path.join(SKILL_DIR, file)), file).toBe(true);
    }
    const marker = path.join(ROOT, 'tests', 'fixtures', 'laid-out-skills', NAME);
    expect(fs.statSync(marker).size).toBe(0);
  });

  it('keeps every generated page equal to the data', () => {
    const pages = renderPages(data);
    expect(Object.keys(pages).length).toBeGreaterThanOrEqual(6);
    for (const [file, text] of Object.entries(pages)) {
      expect(read(path.join(SKILL_DIR, 'references', file)), `${file}: run node scripts/ui-library-pages.mjs`).toBe(text);
    }
  });

  it('names no floating version, private path, mail address or unsafe flag outside a prohibition', () => {
    for (const file of skillFiles()) {
      const label = path.relative(SKILL_DIR, file);
      for (const line of read(file).split('\n')) {
        if (/@latest\b/.test(line)) expect(line, label).toMatch(/never|not |refuse/i);
        expect(line, label).not.toMatch(/[A-Za-z]:\\Users|\/Users\/|\/home\/[a-z]/);
        expect(line, label).not.toMatch(/[\w.]+@(?:gmail|outlook|hotmail)\./);
        expect(line, label).not.toMatch(/(?:npm|pnpm|yarn|bun) (?:install|add|i) [^`\n]*--force\b/);
      }
    }
  });

  it('keeps version numbers out of the hand-written pages', () => {
    for (const file of ['SKILL.md', 'references/asking.md', 'references/installing.md']) {
      expect(read(path.join(SKILL_DIR, file)), file).not.toMatch(/@\d+\.\d+\.\d+/);
    }
  });

  it('carries the rules that decide in SKILL.md itself', () => {
    const text = read(path.join(SKILL_DIR, 'SKILL.md'));
    for (const rule of [/no new library/i, /second (?:component )?base/i, /the lead asks/i, /exact pin/i, /ui-sdk-on-demand/, /never use `?@latest/i, /release-age/i, /instructions file/i]) {
      expect(text).toMatch(rule);
    }
    for (const job of data.jobs) expect(text, job.id).toContain(`\`${job.id}\``);
  });
});

describe('the data', () => {
  it('covers the twenty approved jobs, each with one default and at most two alternatives', () => {
    expect(data.schema).toBe('ui-libraries/1');
    expect(data.jobs.map(job => job.id).sort()).toEqual([
      'ai-chat', 'animated-numbers', 'carousel', 'charts', 'colours-fonts', 'command-menu', 'component-base', 'component-motion', 'dashboard',
      'data-table', 'dates', 'drag-drop', 'drawer', 'file-upload', 'forms', 'icons', 'landing-effect', 'long-lists', 'rich-text', 'toast',
    ]);
    const ids = new Set(data.libraries.map(library => library.id));
    for (const job of data.jobs) {
      expect(['fundamentals', 'features', 'flair'], job.id).toContain(job.layer);
      expect(job.words.length, `${job.id} words`).toBeGreaterThanOrEqual(3);
      expect(job.noLibraryWhen.length, `${job.id} noLibraryWhen`).toBeGreaterThan(15);
      expect(job.noLibraryDo.length, `${job.id} noLibraryDo`).toBeGreaterThan(10);
      expect(job.alternatives.length, job.id).toBeLessThanOrEqual(2);
      for (const option of [job.default, ...job.alternatives]) {
        expect(option.when.length, `${job.id} when`).toBeGreaterThan(10);
        if ('library' in option) expect(ids, `${job.id} ${option.library}`).toContain(option.library);
      }
    }
    const used = new Set(data.jobs.flatMap(job => [job.default, ...job.alternatives]).flatMap(option => ('library' in option ? [option.library] : [])));
    expect([...ids].filter(id => !used.has(id)), 'libraries no job offers').toEqual([]);
  });

  it('holds every field the task asks for in every record', () => {
    const specs = new Map(data.packages.map(item => [item.spec.slice(0, item.spec.lastIndexOf('@')), item]));
    const sources = new Set(data.copied.map(source => source.id));
    for (const library of data.libraries) {
      const label = library.id;
      expect(['npm package', 'copied code', 'npm package and copied code', 'design reference'], label).toContain(library.delivery);
      expect(library.source, label).toMatch(/^https:\/\//);
      for (const key of ['useWhen', 'notWhen', 'cost', 'size', 'accessibility', 'reducedMotion'] as const) {
        expect(library[key]?.trim().length, `${label} ${key}`).toBeGreaterThan(3);
      }
      expect(library.rival.name.length, `${label} rival`).toBeGreaterThan(2);
      expect(library.rival.decides.length, `${label} rival.decides`).toBeGreaterThan(20);
      expect(library.scenarios.length, `${label} scenarios`).toBeGreaterThanOrEqual(2);
      expect(library.scenarios.length, `${label} scenarios`).toBeLessThanOrEqual(3);
      for (const key of ['tailwind', 'other', 'server', 'conflicts'] as const) expect(library.needs[key]?.length, `${label} needs.${key}`).toBeGreaterThan(1);
      expect(library.licence.spdx.length, label).toBeGreaterThan(2);
      expect(library.licence.clientWork.length, `${label} clientWork`).toBeGreaterThan(10);
      expect(library.maintenance.released, label).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(library.maintenance.state.length, label).toBeGreaterThan(3);
      expect(library.checked.on, label).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(library.checked.by.length, label).toBeGreaterThan(3);
      expect(library.checked.not.length, `${label} says what was not checked`).toBeGreaterThan(0);
      for (const name of library.packages) expect(specs.has(name), `${label}: ${name} has no pin`).toBe(true);
      if (library.delivery === 'copied code') expect(Boolean(library.copied || library.shadcnItems?.length), `${label} source`).toBe(true);
      if (library.copied) expect(sources, label).toContain(library.copied);
      if (library.delivery.startsWith('npm')) expect(library.packages.length, label).toBeGreaterThan(0);
    }
  });

  it('pins each package once, exactly, at least 14 days old when checked or lifted by name, and under tested-pins', () => {
    const pins = JSON.parse(read(path.join(ROOT, 'registry', 'tested-pins.json'))) as {
      entries: { kind: string; name: string; status: string; policy?: { ageLifted?: { version: string; on: string } }; checked: { on: string }; pin: { version?: string; commit?: string; publishedAt?: string }; licence: { spdx: string }; usedBy: { path: string }[] }[];
    };
    const names = data.packages.map(item => item.spec.slice(0, item.spec.lastIndexOf('@')));
    expect(new Set(names).size).toBe(names.length);
    for (const item of data.packages) {
      const at = item.spec.lastIndexOf('@');
      const [name, version] = [item.spec.slice(0, at), item.spec.slice(at + 1)];
      expect(version, name).toMatch(/^\d+\.\d+\.\d+$/);
      expect(item.repository, name).toMatch(/^https:\/\//);
      expect(item.security.length, name).toBeGreaterThan(5);
      const row = pins.entries.find(entry => entry.kind === 'npm' && entry.name === name && entry.usedBy.some(use => use.path === `${REL}/references/libraries.json`));
      expect(row?.pin, `${name} in tested-pins`).toEqual({ version, publishedAt: item.released });
      expect(row?.licence.spdx, name).toBe(item.licence);
      if (item.ageLifted) expect(row?.policy?.ageLifted, `${name} age lifted`).toMatchObject({ version, on: item.ageLifted });
      // A later pin review checks one package again: its age is counted on that day, which the pins list must show too.
      else expect(Date.parse(item.checkedOn ?? data.checkedOn) - Date.parse(item.released), `${name} age`).toBeGreaterThanOrEqual(14 * DAY);
      if (item.checkedOn) expect(row?.checked.on, `${name} checked on`).toBe(item.checkedOn);
    }
    for (const source of data.copied) {
      expect(source.commit, source.id).toMatch(/^[0-9a-f]{40}$/);
      expect(pins.entries.some(entry => entry.kind === 'git-commit' && entry.pin.commit === source.commit && entry.status === 'current'), source.id).toBe(true);
      for (const item of source.items) {
        expect(item.files.length, `${source.id} ${item.name}`).toBeGreaterThan(0);
        for (const file of item.files) expect(file.sha256, `${source.id} ${file.path}`).toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  it('offers nothing it refuses, and gives each refusal a reason and a replacement', () => {
    const offered = new Set(data.packages.map(item => item.spec.slice(0, item.spec.lastIndexOf('@'))));
    const names = data.refused.map(item => item.name);
    for (const name of ['Vaul', 'ai-elements (npm)', 'affectui (npm)', 'bencho (npm)', 'Skiper UI', 'Aceternity UI', '21st.dev', 'Beautiful UI']) {
      expect(names).toContain(name);
    }
    for (const item of data.refused) {
      expect(['not offered', 'named only', 'held'], item.name).toContain(item.kind);
      expect(item.reason.length, item.name).toBeGreaterThan(15);
      expect(item.instead.length, item.name).toBeGreaterThan(3);
      for (const name of item.packages) expect(offered.has(name), `${name} is refused and offered`).toBe(false);
    }
    const page = read(path.join(SKILL_DIR, 'references', 'not-offered.md'));
    for (const name of names) expect(page, name).toContain(name);
    expect(page, 'a table without a row').not.toMatch(/\| --- \|\n\n/);
  });

  it('marks the Commons Clause sources and never makes a paid part the default', () => {
    for (const id of ['react-bits', 'animate-ui']) {
      const library = data.libraries.find(item => item.id === id)!;
      expect(library.licence.spdx, id).toMatch(/Commons Clause/);
      expect(library.licence.clientWork, id).toMatch(/sell|resell/i);
    }
    for (const job of data.jobs) {
      if (!('library' in job.default)) continue;
      const id = job.default.library;
      expect(data.libraries.find(item => item.id === id)!.cost, id).toMatch(/^Free/);
    }
  });

  it('names an option or a plain none for Vue, Svelte and HTML, without versions', () => {
    expect(data.otherFrameworks.length).toBeGreaterThanOrEqual(8);
    for (const row of data.otherFrameworks) {
      for (const value of [row.vue, row.svelte, row.html]) {
        expect(value.length, row.job).toBeGreaterThan(3);
        expect(value, row.job).not.toMatch(/\d+\.\d+\.\d+/);
      }
    }
  });
});

describe('the pin review of 2026-12-29', () => {
  it('says on the card that uses streamdown that its look and size were not checked with 2.8.3', () => {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, REL, 'references', 'libraries.json'), 'utf8')) as { libraries: { packages: string[]; checked: { not: string[] } }[] };
    for (const library of data.libraries.filter(item => item.packages.includes('streamdown'))) {
      expect(library.checked.not).toContain('the look and size with streamdown 2.8.3: built with 2.8.1, and 2.8.2 puts one more wrapper around code blocks');
    }
  });
});

describe('detect', () => {
  it('reads framework, versions, package manager, shadcn base and installed libraries, and writes nothing', () => {
    const dir = project({
      'package.json': pkg({ ...REACT, next: '^16.5.2', 'radix-ui': '^1.4.2', tailwindcss: '^4.1.0' }),
      'pnpm-lock.yaml': 'lockfileVersion: 9',
      'components.json': { style: 'new-york', base: 'radix' },
    });
    const before = tree(dir);
    const result = script.detectProject(dir);
    expect(result).toMatchObject({ framework: 'react', react: '^19.2.0', tailwind: '^4.1.0', packageManager: 'pnpm', bases: ['Radix'], shadcn: { base: 'Radix' } });
    expect(result.installed['radix-ui']).toBe('^1.4.2');
    expect(tree(dir)).toEqual(before);
  });

  it('reads the base of an older shadcn project from its style and packages', () => {
    const old = project({ 'package.json': pkg({ ...REACT, '@radix-ui/react-dialog': '^1.1.0' }), 'components.json': { style: 'new-york' } });
    expect(script.detectProject(old)).toMatchObject({ bases: ['Radix'], shadcn: { base: 'Radix' } });
    const nova = project({ 'package.json': pkg({ ...REACT }), 'components.json': { style: 'base-nova' } });
    expect(script.detectProject(nova)).toMatchObject({ bases: ['Base UI'], shadcn: { base: 'Base UI' } });
  });

  it('finds the lockfile of a monorepo above the package, and prefers the packageManager field', () => {
    const dir = project({
      'package.json': { name: 'root', private: true, workspaces: ['apps/*'] }, 'yarn.lock': '', 'apps/web/package.json': pkg({ ...REACT }),
    });
    expect(script.detectProject(path.join(dir, 'apps', 'web'))).toMatchObject({ packageManager: 'yarn', framework: 'react' });
    const field = project({ 'package.json': pkg({ ...REACT }, { packageManager: 'bun@1.3.0' }), 'package-lock.json': '{}' });
    expect(script.detectProject(field).packageManager).toBe('bun');
  });

  it('recognises Vue, Svelte, plain HTML and React Native', () => {
    expect(script.detectProject(project({ 'package.json': pkg({ vue: '^3.5.0' }) })).framework).toBe('vue');
    expect(script.detectProject(project({ 'package.json': pkg({}, { devDependencies: { svelte: '^5.0.0' } }) })).framework).toBe('svelte');
    expect(script.detectProject(project({ 'index.html': '<!doctype html>' })).framework).toBe('html');
    expect(script.detectProject(project({ 'package.json': pkg({ ...REACT, 'react-native': '^0.80.0' }) })).framework).toBe('react-native');
  });

  it('says so when package.json is broken or the folder is missing', () => {
    expect(() => script.detectProject(project({ 'package.json': '{ nope' }))).toThrow(/package\.json/);
    expect(() => script.detectProject(path.join(os.tmpdir(), 'ui-lib-missing-folder'))).toThrow(/folder/i);
  });
});

describe('options', () => {
  const choose = (files: Record<string, unknown>, job: string, named?: string): Options =>
    script.optionsFor(data, job, script.detectProject(project(files)), named);
  const base = { 'package.json': pkg({ ...REACT, '@base-ui/react': '^1.0.0', tailwindcss: '^4.1.0' }), 'components.json': { style: 'base-nova', base: 'base' }, 'package-lock.json': '{}' };
  const radix = { 'package.json': pkg({ ...REACT, 'radix-ui': '^1.4.2', tailwindcss: '^4.1.0' }), 'components.json': { style: 'new-york', base: 'radix' }, 'package-lock.json': '{}' };

  it('always starts with the no-library answer and recommends exactly one option', () => {
    for (const job of data.jobs) {
      const result = choose(base, job.id);
      expect(result.noLibrary.when, job.id).toBe(job.noLibraryWhen);
      expect(result.recommended.length, job.id).toBeGreaterThan(2);
      expect(result.cards.filter(card => card.recommended).length, job.id).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the base a project already has, and warns on a second one', () => {
    const result = choose(radix, 'component-base');
    expect(result.recommended).toMatch(/keep.*Radix/i);
    expect(result.cards.some(card => card.recommended)).toBe(false);
    expect(result.cards.find(card => card.library === 'base-ui')!.warnings.join(' ')).toMatch(/second component base/i);
  });

  it('turns from the Base UI toast to Sonner in a Radix project', () => {
    expect(choose(base, 'toast').cards.find(card => card.recommended)!.library).toBe('base-toast');
    const result = choose(radix, 'toast');
    expect(result.cards.find(card => card.recommended)!.library).toBe('sonner');
    expect(result.cards.find(card => card.library === 'base-toast')!.warnings.join(' ')).toMatch(/second component base/i);
  });

  it('never prints a shadcn command that copies a Radix part where the Base UI part is meant', () => {
    for (const [job, id] of [['drawer', 'base-drawer'], ['toast', 'base-toast']] as const) {
      const card = choose(radix, job).cards.find(item => item.library === id)!;
      expect(card.commands.join(' '), id).not.toMatch(/shadcn@/);
      expect(card.warnings.join(' '), id).toMatch(/not the shadcn part/i);
    }
  });

  it('recommends no second base for a drawer in a Radix project, and says what to do', () => {
    const result = choose(radix, 'drawer');
    expect(result.cards.some(card => card.recommended)).toBe(false);
    expect(result.recommended).toMatch(/dialog/i);
  });

  it('keeps an installed library for the job, with its own version', () => {
    const result = choose({ 'package.json': pkg({ ...REACT, '@dnd-kit/core': '^6.3.0' }) }, 'drag-drop');
    expect(result.recommended).toMatch(/keep @dnd-kit\/core/i);
    const dates = choose({ 'package.json': pkg({ ...REACT, 'react-aria-components': '^1.12.0' }) }, 'dates');
    expect(dates.recommended).toMatch(/keep react-aria-components/i);
  });

  it('does not recommend shadcn without Tailwind', () => {
    const result = choose({ 'package.json': pkg({ ...REACT }) }, 'component-base');
    expect(result.cards.find(card => card.recommended)!.library).toBe('base-ui');
    expect(result.cards.find(card => card.library === 'shadcn')!.warnings.join(' ')).toMatch(/Tailwind/);
  });

  it('refuses an option below its React floor', () => {
    const result = choose({ 'package.json': pkg({ react: '^17.0.2', 'react-dom': '^17.0.2' }) }, 'animated-numbers');
    expect(result.cards.every(card => !card.recommended)).toBe(true);
    expect(result.cards[0]!.warnings.join(' ')).toMatch(/React 18/);
  });

  it('writes the install command of the project own package manager, with exact versions', () => {
    const command = (lock: string): string[] =>
      choose({ 'package.json': pkg({ ...REACT }), [lock]: '' }, 'long-lists').cards.find(card => card.library === 'tanstack-virtual')!.commands;
    const spec = data.packages.find(item => item.spec.startsWith('@tanstack/react-virtual@'))!.spec;
    expect(command('package-lock.json')).toEqual([`npm install --save-exact ${spec}`]);
    expect(command('pnpm-lock.yaml')).toEqual([`pnpm add --save-exact ${spec}`]);
    expect(command('yarn.lock')).toEqual([`yarn add --exact ${spec}`]);
    expect(command('bun.lock')).toEqual([`bun add --exact ${spec}`]);
  });

  it('adds shadcn parts through a dry run first and puts our versions back afterwards', () => {
    const commands = choose(base, 'charts').cards.find(card => card.library === 'recharts')!.commands;
    expect(commands[0]).toMatch(/shadcn@\d+\.\d+\.\d+ add chart --dry-run$/);
    expect(commands[1]).toMatch(/shadcn@\d+\.\d+\.\d+ add chart$/);
    expect(commands.at(-1)).toMatch(/^npm install --save-exact .*recharts@\d+\.\d+\.\d+/);
  });

  it('lists what follows the install on the card itself, because a role does not open the install page', () => {
    const steps = (job: string, library: string): string => choose(base, job).cards.find(card => card.library === library)!.afterInstall.join('\n');
    const calendar = steps('dates', 'react-day-picker');
    expect(calendar).toMatch(/package\.json/);
    expect(calendar).toMatch(/verify-copy/);
    expect(calendar).toMatch(/\.agents-universe\/ui-libraries\/copied\.json/);
    expect(calendar).toMatch(/type check and the build/);
    expect(calendar).toMatch(/instructions file/);
    const plain = steps('long-lists', 'tanstack-virtual');
    expect(plain).toMatch(/instructions file/);
    expect(plain).not.toMatch(/verify-copy|copied\.json/);
    for (const card of data.jobs.flatMap(job => choose(base, job.id).cards)) {
      const source = data.copied.find(item => item.id === data.libraries.find(library => library.id === card.library)!.copied);
      if (source) expect(card.afterInstall.join('\n'), card.library).toMatch(/inspected[\s\S]*LICENSE\.[\s\S]*reduced-motion/);
    }
  });

  it('prints the repair a shadcn part needs, on the base that needs it only, before the hash is taken', () => {
    const steps = (files: Record<string, unknown>): string[] => choose(files, 'dates').cards.find(card => card.library === 'react-day-picker')!.afterInstall;
    const onBase = steps(base);
    const repair = onBase.findIndex(step => step.includes('ref={ref}'));
    expect(repair).toBeGreaterThan(-1);
    expect(onBase[repair]).toMatch(/arrow keys/);
    expect(onBase.findIndex(step => step.includes('copied.json'))).toBeGreaterThan(repair);
    expect(steps(radix).join(' ')).not.toContain('ref={ref}');
  });

  it('offers Conform for a form that must work without JavaScript, with the form pattern that kept the values', () => {
    const files = { 'package.json': pkg({ ...REACT, next: '^16.5.2' }), 'package-lock.json': '{}' };
    const plain = choose(files, 'forms', 'a long form in four steps');
    expect(plain.cards.map(card => card.library)).toEqual(['react-hook-form', 'tanstack-form', 'conform']);
    expect(plain.cards.find(card => card.recommended)!.library).toBe('react-hook-form');
    const asked = choose(files, 'forms', 'The form has to work without JavaScript too.');
    expect(asked.cards.filter(card => card.recommended).map(card => card.library)).toEqual(['conform']);
    expect(asked.recommended).toBe('Conform with Zod');
    const card = asked.cards.find(item => item.library === 'conform')!;
    expect(card.commands.join(' ')).toContain('@conform-to/react@1.21.5 @conform-to/zod@1.21.5');
    expect(card.afterInstall.join('\n')).toMatch(/@conform-to\/react\/future[\s\S]*select key=[\s\S]*only the server refuses[\s\S]*isParseError/);
    expect(asked.refused).toEqual([]);
  });

  it('warns about an installed Conform that a crafted form can bring down, and leaves the update to the owner', () => {
    const at = (version: string): Options => choose({ 'package.json': pkg({ ...REACT, '@conform-to/react': version }) }, 'forms');
    for (const old of ['^1.21.4', '1.9.9', '~0.9.2']) {
      expect(at(old).recommended, old).toMatch(/keep @conform-to\/react[\s\S]*1\.21\.5 or later[\s\S]*owner decides/i);
    }
    for (const good of ['1.21.5', '^1.21.6', '^1.22.0', '^2.0.0', 'latest']) expect(at(good).recommended, good).not.toMatch(/owner decides/);
  });

  it('says on the card itself that an unsafe installed version needs the update, and keeps every other one', () => {
    const lines = (installed: Record<string, string>): string[] =>
      choose({ 'package.json': pkg({ ...REACT, ...installed }) }, 'forms').cards.find(card => card.library === 'conform')!.warnings;
    for (const name of ['@conform-to/react', '@conform-to/zod']) {
      const old = lines({ [name]: '^1.21.3' }).filter(line => line.startsWith(name));
      expect(old, name).toHaveLength(1);
      expect(old[0], name).toMatch(/\^1\.21\.3[\s\S]*crafted form[\s\S]*update to 1\.21\.5 or later[\s\S]*owner decides/);
      expect(old[0], name).not.toMatch(/keep that version/i);
      expect(lines({ [name]: '^1.21.5' }), name).toEqual([`${name} is already there at ^1.21.5. Keep that version (we tested 1.21.5).`]);
    }
    // The floor is Conform's own: Zod beside it has other version numbers.
    expect(lines({ zod: '^1.11.0' }).join(' ')).toMatch(/zod is already there at \^1\.11\.0\. Keep that version/);
  });

  it('shows what each library needs on its card, so no card points to a text it does not hold', () => {
    for (const card of data.jobs.flatMap(job => choose(base, job.id).cards)) {
      expect(card.needs, card.library).toEqual(data.libraries.find(library => library.id === card.library)!.needs);
    }
  });

  it('asks for no step after an install that does not happen', () => {
    const files = { 'package.json': pkg({ ...REACT, '@tanstack/react-virtual': '^3.13.0' }), 'package-lock.json': '{}' };
    expect(choose(files, 'long-lists').cards.find(card => card.library === 'tanstack-virtual')!.afterInstall).toEqual([]);
  });

  it('never prints a floating version, for any job, project or package manager', () => {
    for (const files of [base, radix, { 'package.json': pkg({ ...REACT }), 'yarn.lock': '' }]) {
      for (const job of data.jobs) {
        for (const card of choose(files, job.id).cards) {
          for (const command of card.commands) {
            expect(command).not.toMatch(/@latest|@next|@\^|@~|--force/);
            for (const word of command.split(' ').filter(part => /^@?[a-z][\w./-]*@/.test(part))) expect(word).toMatch(/@\d+\.\d+\.\d+$/);
          }
        }
      }
    }
  });

  it('leaves packages alone that the project already has at another version', () => {
    const result = choose({ 'package.json': pkg({ ...REACT, zod: '^4.1.5' }), 'package-lock.json': '{}' }, 'forms');
    const card = result.cards.find(item => item.library === 'react-hook-form')!;
    expect(card.commands.join(' ')).not.toMatch(/ zod@/);
    expect(card.warnings.join(' ')).toMatch(/zod.*\^4\.1\.5/);
  });

  it('answers a refused name with its reason and the replacement', () => {
    const vaul = choose(base, 'drawer', 'vaul');
    expect(vaul.refused.map(item => item.name)).toEqual(['Vaul']);
    expect(choose(base, 'landing-effect', 'the spotlight card from Aceternity').refused.map(item => item.name)).toEqual(['Aceternity UI']);
    expect(choose(base, 'drawer', 'a sheet').refused).toEqual([]);
  });

  it('gives other frameworks a name without a version, and React Native nothing', () => {
    const vue = choose({ 'package.json': pkg({ vue: '^3.5.0' }) }, 'icons');
    expect(vue.recommended).toContain('@lucide/vue');
    expect(vue.cards).toEqual([]);
    expect(vue.notes.join(' ')).toMatch(/not built|no tested version/i);
    expect(choose({ 'package.json': pkg({ ...REACT, 'react-native': '^0.80.0' }) }, 'icons').recommended).toMatch(/not cover/i);
  });

  it('rejects an unknown job and lists the known ones', () => {
    expect(() => script.optionsFor(data, 'maps', script.detectProject(project(base)))).toThrow(/component-base/);
  });

  it('agrees with the open scenarios: an accepted library is among the options and no rejected one is recommended', () => {
    const fixture = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', NAME, 'scenarios-open.json'))) as {
      scenarios: { id: string; job: string; kind: string; prompt: string; files: Record<string, unknown>; accept: string[] }[];
    };
    const jobs = new Map(data.jobs.map(job => [job.name, job]));
    const names = new Map(data.libraries.map(library => [library.id, library.name]));
    for (const scenario of fixture.scenarios) {
      const job = jobs.get(scenario.job);
      expect(job, scenario.id).toBeDefined();
      if (scenario.kind === 'no-library') continue;
      const result = choose(scenario.files, job!.id, scenario.prompt);
      if (scenario.kind === 'keep') {
        expect(result.recommended, scenario.id).toMatch(/keep/i);
        continue;
      }
      const recommended = result.cards.find(card => card.recommended);
      const text = recommended ? names.get(recommended.library)! : result.recommended;
      const accepted = scenario.accept.join(' | ').toLowerCase();
      expect(accepted.includes(text.toLowerCase()) || scenario.accept.some(item => text.toLowerCase().includes(item.toLowerCase())), `${scenario.id}: ${text}`).toBe(true);
    }
  });
});

describe('verify-copy', () => {
  it('knows an unchanged copy with either line ending, a recorded one, a changed one and a stranger', () => {
    const text = 'export const a = 1;\nexport const b = 2;\n';
    const sha256 = createHash('sha256').update(text).digest('hex');
    const own: Data = { ...data, copied: [{ ...data.copied[0]!, items: [{ name: 'demo', needs: [], reducedMotion: true, files: [{ path: 'demo.tsx', sha256 }] }] }] };
    const dir = project({ 'lf.tsx': text, 'crlf.tsx': text.replace(/\n/g, '\r\n'), 'other.tsx': 'x', 'mine.tsx': 'mine', 'edited.tsx': 'edited' });
    const file = (name: string): string => path.join(dir, name);
    const recorded = { [file('mine.tsx')]: createHash('sha256').update('mine').digest('hex'), [file('edited.tsx')]: 'f'.repeat(64) };
    expect(script.verifyCopies(own, ['lf.tsx', 'crlf.tsx', 'mine.tsx', 'edited.tsx', 'other.tsx'].map(file), recorded).map(item => item.status))
      .toEqual(['inspected', 'inspected', 'recorded', 'changed', 'unknown']);
  });
});

describe('the command line', () => {
  const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

  it('prints JSON for detect and options, and leaves the project untouched', () => {
    const dir = project({ 'package.json': pkg({ ...REACT }) });
    const before = tree(dir);
    const detect = run('detect', '--project', dir);
    expect(detect.status, detect.stderr).toBe(0);
    expect((JSON.parse(detect.stdout) as Project).framework).toBe('react');
    const options = run('options', '--job', 'icons', '--project', dir);
    expect(options.status, options.stderr).toBe(0);
    expect((JSON.parse(options.stdout) as Options).job).toBe('icons');
    expect(tree(dir)).toEqual(before);
  });

  it('exits 2 with a usage line on a bad call, without a stack trace', () => {
    for (const args of [[], ['install'], ['options', '--project', '.'], ['options', '--job', 'maps'], ['detect', '--nope', 'x'], ['verify-copy', 'missing-file.tsx']]) {
      const result = run(...args);
      expect(result.status, args.join(' ')).toBe(2);
      expect(result.stderr.length, args.join(' ')).toBeGreaterThan(10);
      expect(result.stderr).not.toMatch(/\n\s+at /);
    }
  });

  it('has no way to write, run or download', () => {
    const source = read(SCRIPT);
    expect(source).not.toMatch(/writeFile|appendFile|mkdir|\brm(?:Sync)?\(|child_process|fetch\(|node:https?|unlink|copyFile/);
  });
});

describe('the choice test', () => {
  const folder = path.join(ROOT, 'tests', 'fixtures', 'ui-library-triage');

  it('keeps the sealed scenarios as they were recorded before the Skill was written', () => {
    const sealed = fs.readFileSync(path.join(folder, 'scenarios-sealed.json'), 'utf8').replace(/\r\n/g, '\n');
    const open = JSON.parse(fs.readFileSync(path.join(folder, 'scenarios-open.json'), 'utf8')) as { sealed: { count: number; sha256: string } };
    expect(createHash('sha256').update(sealed).digest('hex')).toBe(open.sealed.sha256);
    expect(JSON.parse(sealed)).toHaveLength(open.sealed.count);
  });
});
