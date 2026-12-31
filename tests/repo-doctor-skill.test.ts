import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Plan 052 step 1 (ADR 0080 decisions 1 and 2): the `repo-doctor` factory Skill. Its script runs the fast, mechanical reads
 * of the repository's consistency (README counts, relative links, plans index, ADR numbers) and writes nothing but the report
 * it is asked for. Each finding carries its evidence and a proposed fix. The maintainer chose (2026-11-26) fast checks run by
 * the Skill, slow results only read, and an untracked `.repo-doctor-report.md` in the worktree.
 */

const ROOT = path.resolve(__dirname, '..');
const SKILL = path.join(ROOT, 'registry', 'skills', 'repo-doctor');
const SCRIPT = path.join(SKILL, 'scripts', 'doctor.mjs');

interface Finding { check: string; evidence: string; proposedFix: string }
interface Result { ok: boolean; findings: Finding[]; checks: string[]; skipped: string[] }

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function write(root: string, rel: string, text: string): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** A small checkout whose README counts, links, plans index and ADR numbers all agree. */
function cleanFixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-doctor-'));
  temps.push(root);
  write(root, 'package.json', JSON.stringify({ name: 'agents-universe' }));
  write(root, 'registry/bundles.json', JSON.stringify({ bundles: {
    one: { name: 'one' }, two: { name: 'two' }, wip: { name: 'wip', status: 'under-construction' },
  } }));
  write(root, 'registry/agents/orchestrator-one.md', '# one\n');
  write(root, 'registry/agents/subagent-a.md', '# a\n');
  write(root, 'registry/agents/subagent-b.md', '# b\n');
  write(root, 'registry/skills/alpha/SKILL.md', '# alpha\n');
  write(root, 'registry/skills/workflow-beta/SKILL.md', '# beta\n');
  write(root, 'docs/catalogue.md', [
    '# Fixture',
    '',
    '**In numbers:** 2 end-user bundles · 3 canonical agents (1 orchestrators + 2 sub-agents) · 2 skills (1 domain skills + 1 workflow playbooks).',
    '',
    'The 2 skills are open-standard. 1 are **domain skills** and 1 are **workflow playbooks**.',
    '',
    'See [the plans](../plans/README.md) and `[an example](missing.md)`.',
    '',
  ].join('\n'));
  write(root, 'plans/README.md', '# Plans\n\n- [001](001-first.md)\n');
  write(root, 'plans/001-first.md', '# Plan 001\n\nDecided in [ADR 0001](../docs/adr/0001-first.md).\n');
  write(root, 'docs/adr/0001-first.md', '# ADR 0001\n');
  write(root, 'docs/adr/0002-second.md', '# ADR 0002\n');
  return root;
}

/** The clean checkout as a git repository with one commit; the report is ignored unless `ignoreReport` is false. */
function gitFixture(ignoreReport = true): string {
  const root = cleanFixture();
  if (ignoreReport) write(root, '.gitignore', '.repo-doctor-report.md\n');
  git(root, 'init', '-q');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  return root;
}

function git(root: string, ...args: string[]): void {
  const child = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: root, encoding: 'utf8' });
  expect(child.status, child.stderr).toBe(0);
}

function run(root: string, ...args: string[]): { status: number | null; result: Result; stdout: string; stderr: string } {
  const child = spawnSync(process.execPath, [SCRIPT, '--root', root, '--offline', ...args], { encoding: 'utf8' });
  let result = { ok: false, findings: [], checks: [], skipped: [] } as Result;
  try { result = JSON.parse(child.stdout.trim().split(/\r?\n/).pop() ?? '') as Result; } catch { /* asserted below */ }
  return { status: child.status, result, stdout: child.stdout, stderr: child.stderr };
}

function listTree(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(`${path.relative(root, full)}:${createHash('sha256').update(fs.readFileSync(full)).digest('hex')}`);
    }
  };
  walk(root);
  return out.sort();
}

describe('the repo-doctor script on a clean checkout', () => {
  it('runs every fast check, finds nothing and exits 0', () => {
    const { status, result, stderr } = run(cleanFixture());
    expect(stderr).toBe('');
    expect(result.findings).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checks).toEqual(['catalogue-counts', 'relative-links', 'plans-index', 'adr-numbers']);
    expect(result.skipped).toEqual(['open-pr-adr-numbers: --offline']);
    expect(status).toBe(0);
  });

  it('writes nothing without --out, and only the named report with it', () => {
    const root = gitFixture();
    const before = listTree(root);
    const plain = run(root);
    expect(plain.status).toBe(0);
    expect(plain.result.ok).toBe(true);
    expect(listTree(root)).toEqual(before);

    const report = path.join(root, '.repo-doctor-report.md');
    const { status } = run(root, '--out', report);
    expect(status).toBe(0);
    expect(listTree(root).filter(entry => !entry.startsWith('.repo-doctor-report.md:'))).toEqual(before);
    expect(fs.readFileSync(report, 'utf8')).toMatch(/^# Repo doctor report/m);
  });
});

describe('the repo-doctor script finds drift, with evidence and a proposed fix', () => {
  it('a catalogue count that differs from the registry', () => {
    const root = cleanFixture();
    write(root, 'registry/skills/gamma/SKILL.md', '# gamma\n');
    const { status, result } = run(root);
    expect(status).toBe(1);
    const counts = result.findings.filter(finding => finding.check === 'catalogue-counts');
    expect(counts.map(finding => finding.evidence)).toEqual([
      'docs/catalogue.md says 2 skills; registry/skills has 3.',
      'docs/catalogue.md says 1 domain skills; registry/skills has 2.',
      'docs/catalogue.md:5 says 2 skills; registry/skills has 3.',
      'docs/catalogue.md:5 says 1 domain skills; registry/skills has 2.',
    ]);
    for (const finding of counts) expect(finding.proposedFix).toMatch(/docs\/catalogue\.md/);
  });

  it('a missing "In numbers" line does not hide a stale catalogue sentence', () => {
    const root = cleanFixture();
    const readme = path.join(root, 'docs', 'catalogue.md');
    fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/^\*\*In numbers:\*\*.*$/m, '').replace('The 2 skills', 'The 9 skills'));
    expect(run(root).result.findings.filter(finding => finding.check === 'catalogue-counts').map(finding => finding.evidence)).toEqual([
      'docs/catalogue.md has no "**In numbers:**" line.',
      'docs/catalogue.md:5 says 9 skills; registry/skills has 2.',
    ]);
  });

  it('a Bundle, orchestrator or workflow count that differs from the registry', () => {
    const root = cleanFixture();
    write(root, 'registry/bundles.json', JSON.stringify({ bundles: { one: { name: 'one' } } }));
    write(root, 'registry/agents/orchestrator-two.md', '# two\n');
    fs.rmSync(path.join(root, 'registry', 'agents', 'subagent-b.md'));
    fs.renameSync(path.join(root, 'registry', 'skills', 'alpha'), path.join(root, 'registry', 'skills', 'workflow-alpha'));
    const evidence = run(root).result.findings.filter(finding => finding.check === 'catalogue-counts').map(finding => finding.evidence);
    expect(evidence).toEqual([
      'docs/catalogue.md says 2 end-user bundles; registry/bundles.json has 1.',
      'docs/catalogue.md says 1 orchestrators; registry/agents has 2.',
      'docs/catalogue.md says 2 sub-agents; registry/agents has 1.',
      'docs/catalogue.md says 1 domain skills; registry/skills has 0.',
      'docs/catalogue.md says 1 workflow playbooks; registry/skills has 2.',
      'docs/catalogue.md:5 says 1 domain skills; registry/skills has 0.',
      'docs/catalogue.md:5 says 1 workflow playbooks; registry/skills has 2.',
    ]);
  });

  it('a broken relative link, a link into scratch/ and a link with the wrong case, but not a code-span example', () => {
    const root = cleanFixture();
    write(root, 'docs/notes.md', '[gone](gone.md) [log](../scratch/run.log) [case](ADR/0001-first.md) `[example](nowhere.md)`\n');
    const { result } = run(root);
    expect(result.findings.filter(finding => finding.check === 'relative-links').map(finding => finding.evidence)).toEqual([
      'docs/notes.md:1 links gone.md, which does not exist.',
      'docs/notes.md:1 links ../scratch/run.log, inside the ignored scratch/ folder.',
      'docs/notes.md:1 links ADR/0001-first.md, which does not exist.',
    ]);
  });

  it('a missing count in the catalogue line and a stale catalogue sentence', () => {
    const root = cleanFixture();
    const readme = path.join(root, 'docs', 'catalogue.md');
    fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8')
      .replace(' · 3 canonical agents (1 orchestrators + 2 sub-agents)', '')
      .replace('The 2 skills are open-standard. 1 are **domain skills** and', 'The 5 skills are open-standard, and'));
    const evidence = run(root).result.findings.filter(finding => finding.check === 'catalogue-counts').map(finding => finding.evidence);
    expect(evidence).toEqual([
      'docs/catalogue.md:3 "**In numbers:**" line states no count of canonical agents.',
      'docs/catalogue.md:3 "**In numbers:**" line states no count of orchestrators.',
      'docs/catalogue.md:3 "**In numbers:**" line states no count of sub-agents.',
      'docs/catalogue.md:5 says 5 skills; registry/skills has 2.',
      'docs/catalogue.md:5 catalogue sentence states no count of domain skills.',
    ]);

    fs.writeFileSync(readme, fs.readFileSync(readme, 'utf8').replace(/^The 5 skills are.*$/m, ''));
    expect(run(root).result.findings.map(finding => finding.evidence)).toContain('docs/catalogue.md has no catalogue sentence ("The N skills are …").');
  });

  it('a plan that plans/README.md does not reach', () => {
    const root = cleanFixture();
    write(root, 'plans/002-orphan.md', '# Plan 002\n');
    const { result } = run(root);
    const plans = result.findings.filter(finding => finding.check === 'plans-index');
    expect(plans.map(finding => finding.evidence)).toEqual(['plans/002-orphan.md is not reached from plans/README.md.']);
    expect(plans[0].proposedFix).toMatch(/plans\/README\.md/);
  });

  it('a plan reached only through a linked plan is reached; a wrong-case link reaches nothing; a missing index is a finding', () => {
    const root = cleanFixture();
    write(root, 'plans/001-first.md', '# Plan 001\n\nSee [the follow-up](002-follow-up.md) and [ADR 0001](../docs/adr/0001-first.md).\n');
    write(root, 'plans/002-follow-up.md', '# Plan 002\n');
    write(root, 'plans/README.md', '# Plans\n\n- [001](001-first.md)\n- [003](003-Third.md)\n');
    write(root, 'plans/003-third.md', '# Plan 003\n');
    const evidence = run(root).result.findings.filter(finding => finding.check === 'plans-index').map(finding => finding.evidence);
    expect(evidence).toEqual(['plans/003-third.md is not reached from plans/README.md.']);

    fs.rmSync(path.join(root, 'plans', 'README.md'));
    expect(run(root).result.findings.filter(finding => finding.check === 'plans-index').map(finding => finding.evidence))
      .toEqual(['plans/README.md is missing; 3 numbered plans have no index.']);
  });

  it('two ADRs with one number', () => {
    const root = cleanFixture();
    write(root, 'docs/adr/0002-clash.md', '# ADR 0002 again\n');
    const { result } = run(root);
    expect(result.findings.filter(finding => finding.check === 'adr-numbers').map(finding => finding.evidence))
      .toEqual(['ADR 0002 is used by docs/adr/0002-clash.md and docs/adr/0002-second.md.']);
  });
});

describe('the repo-doctor script on open pull requests (gh output given with --pr-json)', () => {
  function prFile(root: string, prs: unknown): string {
    const file = path.join(root, '..', `${path.basename(root)}-prs.json`);
    temps.push(file);
    fs.writeFileSync(file, JSON.stringify(prs));
    return file;
  }

  it('reports a number taken on the base and a number two pull requests share, and ignores an edit of a base ADR', () => {
    const root = gitFixture();
    const prs = prFile(root, [
      { number: 10, files: [{ path: 'docs/adr/0002-other.md' }, { path: 'docs/adr/0001-first.md' }] },
      { number: 11, files: [{ path: 'docs/adr/0003-a.md' }] },
      { number: 12, files: [{ path: 'docs/adr/0003-b.md' }, { path: 'README.md' }] },
      { number: 13, files: [{ path: 'docs/adr/0004-x.md' }, { path: 'docs/adr/0004-y.md' }] },
    ]);
    const { status, result } = run(root, '--pr-json', prs, '--base', 'HEAD');
    expect(status).toBe(1);
    expect(result.checks).toContain('open-pr-adr-numbers');
    expect(result.findings.filter(finding => finding.check === 'open-pr-adr-numbers').map(finding => finding.evidence)).toEqual([
      'ADR 0002 is added by #10 (docs/adr/0002-other.md) and HEAD already has docs/adr/0002-second.md.',
      'ADR 0003 is added by #11 (docs/adr/0003-a.md) and #12 (docs/adr/0003-b.md).',
      'ADR 0004 is added by #13 (docs/adr/0004-x.md) and #13 (docs/adr/0004-y.md).',
    ]);
  });

  it('compares with the base ref, not the worktree', () => {
    const root = gitFixture();
    fs.rmSync(path.join(root, 'docs', 'adr', '0002-second.md'));
    write(root, 'docs/adr/0005-local-only.md', '# ADR 0005, uncommitted\n');
    const prs = prFile(root, [{ number: 20, files: [{ path: 'docs/adr/0002-other.md' }, { path: 'docs/adr/0005-local-only.md' }] }]);
    const evidence = run(root, '--pr-json', prs, '--base', 'HEAD').result.findings
      .filter(finding => finding.check === 'open-pr-adr-numbers').map(finding => finding.evidence);
    expect(evidence).toEqual(['ADR 0002 is added by #20 (docs/adr/0002-other.md) and HEAD already has docs/adr/0002-second.md.']);
  });

  it('skips, never passes, when the base ref cannot be read', () => {
    const root = gitFixture();
    const prs = path.join(root, '..', `${path.basename(root)}-prs.json`);
    temps.push(prs);
    fs.writeFileSync(prs, '[]');
    const { result } = run(root, '--pr-json', prs, '--base', 'no-such-ref');
    expect(result.checks).not.toContain('open-pr-adr-numbers');
    expect(result.skipped).toEqual(['open-pr-adr-numbers: no-such-ref not readable (git ls-tree); fetch it or pass --base']);
  });
});

describe('the repo-doctor script writes its report only at the checkout root, as a plain untracked file', () => {
  it('refuses another --out path and writes nothing', () => {
    const root = cleanFixture();
    const before = listTree(root);
    const { status, stdout } = run(root, '--out', path.join(root, 'README.md'));
    expect(status).toBe(2);
    expect(stdout).toMatch(/--out must be/);
    expect(listTree(root)).toEqual(before);
  });

  it('refuses a report path that is a directory', () => {
    const root = gitFixture();
    fs.mkdirSync(path.join(root, '.repo-doctor-report.md'));
    const { status, stdout } = run(root, '--out', path.join(root, '.repo-doctor-report.md'));
    expect(status).toBe(2);
    expect(stdout).toMatch(/is not a plain file/);
  });

  it('names the branch, the commit and uncommitted changes in the report itself', () => {
    const root = gitFixture();
    const report = path.join(root, '.repo-doctor-report.md');
    const head = spawnSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
    const line = (): string => { run(root, '--out', report); return fs.readFileSync(report, 'utf8').split('\n').find(item => item.startsWith('Checkout: '))!; };
    expect(line()).toMatch(new RegExp(`at \`${head}\` \\(uncommitted changes: no\\)$`));
    write(root, 'new.md', '# new\n');
    expect(line()).toMatch(new RegExp(`at \`${head}\` \\(uncommitted changes: yes\\)$`));
  });

  it('refuses a report with another hard link, and leaves the other file as it was', () => {
    const root = gitFixture();
    const other = path.join(root, 'docs', 'keep.md');
    fs.writeFileSync(other, 'keep me\n');
    fs.linkSync(other, path.join(root, '.repo-doctor-report.md'));
    const { status, stdout } = run(root, '--out', path.join(root, '.repo-doctor-report.md'));
    expect(status).toBe(2);
    expect(stdout).toMatch(/has other hard links/);
    expect(fs.readFileSync(other, 'utf8')).toBe('keep me\n');
  });

  it('refuses a report path that git tracks, even when it is deleted from the worktree', () => {
    const root = gitFixture();
    write(root, '.repo-doctor-report.md', 'committed by mistake\n');
    git(root, 'add', '-f', '.repo-doctor-report.md');
    git(root, 'commit', '-q', '-m', 'tracked report');
    fs.rmSync(path.join(root, '.repo-doctor-report.md'));
    const { status, stdout } = run(root, '--out', path.join(root, '.repo-doctor-report.md'));
    expect(status).toBe(2);
    expect(stdout).toMatch(/is tracked by git/);
    expect(fs.existsSync(path.join(root, '.repo-doctor-report.md'))).toBe(false);
  });

  it('refuses when git does not ignore the report, or is not a repository', () => {
    const notIgnored = gitFixture(false);
    expect(run(notIgnored, '--out', path.join(notIgnored, '.repo-doctor-report.md')).stdout).toMatch(/is not ignored by git/);
    const noRepo = cleanFixture();
    const { status } = run(noRepo, '--out', path.join(noRepo, '.repo-doctor-report.md'));
    expect(status).toBe(2);
    expect(fs.existsSync(path.join(noRepo, '.repo-doctor-report.md'))).toBe(false);
  });
});

describe('the repo-doctor script refuses what is not an agents-universe checkout', () => {
  it('exits 2 with a reason and writes nothing', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-doctor-not-'));
    temps.push(root);
    const child = spawnSync(process.execPath, [SCRIPT, '--root', root, '--offline', '--out', path.join(root, '.repo-doctor-report.md')], { encoding: 'utf8' });
    expect(child.status).toBe(2);
    expect(child.stdout).toMatch(/not an agents-universe checkout/);
    expect(fs.readdirSync(root)).toEqual([]);
  });
});

describe('the repo-doctor Skill in the repository', () => {
  it('belongs to the agent-factory Bundle', () => {
    const bundles = JSON.parse(fs.readFileSync(path.join(ROOT, 'registry', 'bundles.json'), 'utf8')) as { bundles: Record<string, { skills: string[] }> };
    expect(bundles.bundles['agent-factory'].skills).toContain('repo-doctor');
  });

  it('is linked from CONTRIBUTING.md, which no longer calls it future work', () => {
    const guide = fs.readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8');
    expect(guide).toContain('](./registry/skills/repo-doctor/SKILL.md)');
    expect(guide).not.toMatch(/once the Skill is on `dev`/);
    expect(guide).not.toMatch(/The factory runs it before it prepares a pull request/);
  });

  it('states the present pull request gate in the Skill and in CONTRIBUTING.md', () => {
    const skill = fs.readFileSync(path.join(SKILL, 'SKILL.md'), 'utf8');
    const guide = fs.readFileSync(path.join(ROOT, 'CONTRIBUTING.md'), 'utf8');
    expect(skill).not.toContain("until the factory's automatic gate");
    expect(guide).not.toContain('is Plan 052 step 4');
    for (const text of [skill, guide]) expect(text).toContain('refuses without a report about that commit');
    for (const text of [skill, guide]) expect(text).toContain('it does not run the doctor');
    expect(guide).toContain('not what the doctor found');
    expect(guide).toContain('Later pushes');
  });

  it('keeps its report out of git', () => {
    const ignored = spawnSync('git', ['check-ignore', '-q', '.repo-doctor-report.md'], { cwd: ROOT });
    expect(ignored.status).toBe(0);
  });

  it('finds nothing on this repository with --offline', () => {
    const { status, result } = run(ROOT);
    expect(result.findings).toEqual([]);
    expect(result.ok).toBe(true);
    expect(status).toBe(0);
  });
});
