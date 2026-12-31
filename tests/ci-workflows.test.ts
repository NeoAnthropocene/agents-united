import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/** ADR 0139: a pull request runs the whole suite in parts, and one required check named `test` sums them up. */

const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const workflow = (name: string): any => parse(read(`.github/workflows/${name}`));
const ci = workflow('ci.yml');
const parts = workflow('tests.yml');
const release = workflow('release.yml');
const runs = (job: any): string[] => job.steps.map((step: any) => step.run ?? '');
const SYNC = "github.event_name != 'pull_request' || github.head_ref != 'main' || github.base_ref != 'dev'";

describe('outside actions', () => {
  const dir = path.resolve('.github/workflows');
  const uses = fs.readdirSync(dir).flatMap(file => [...read(`.github/workflows/${file}`).matchAll(/^\s*(?:- )?uses: +(\S+)(.*)$/gm)].map(match => ({ file, action: match[1]!, comment: match[2]! })))
    .filter(({ action }) => !action.startsWith('./'));

  it('are fixed to one full commit, with the version beside it, and to the same commit everywhere', () => {
    expect(uses.length).toBeGreaterThan(0);
    for (const { file, action, comment } of uses) {
      expect(action, file).toMatch(/^[\w-]+\/[\w-]+@[0-9a-f]{40}$/);
      expect(comment, `${file}: ${action}`).toMatch(/^ # v\d+\.\d+\.\d+$/);
    }
    const names = new Set(uses.map(({ action }) => action.split('@')[0]));
    expect(new Set(uses.map(({ action, comment }) => action + comment)).size).toBe(names.size);
  });
});

describe('tests.yml, the suite', () => {
  it('is only called by other workflows and can only read', () => {
    expect(Object.keys(parts.on)).toEqual(['workflow_call']);
    expect(parts.permissions).toEqual({ contents: 'read' });
    expect(Object.keys(parts.jobs).sort()).toEqual(['static', 'suite']);
    for (const job of Object.values<any>(parts.jobs)) {
      expect(job.permissions).toBeUndefined();
      expect(job['runs-on']).toBe('ubuntu-latest');
      // A part that is skipped or allowed to fail would drop tests without a red check.
      expect(job.if).toBeUndefined();
      expect(job['continue-on-error']).toBeUndefined();
      expect(runs(job)).toContain('npm ci');
      expect(job.steps.find((step: any) => step.uses?.startsWith('actions/setup-node@')).with).toEqual({ 'node-version': 24, cache: 'npm' });
    }
  });

  it('runs every part of the suite: 1 to N with no gap, N the number after the slash', () => {
    const { suite } = parts.jobs;
    const list: number[] = suite.strategy.matrix.part;
    expect(list).toEqual(Array.from({ length: list.length }, (_, i) => i + 1));
    expect(Object.keys(suite.strategy.matrix)).toEqual(['part']);
    expect(runs(suite).filter(run => run.startsWith('npm test'))).toEqual([`npm test -- --shard=\${{ matrix.part }}/${list.length}`]);
  });

  it('lets every part finish when one fails, and ends a part that hangs', () => {
    expect(parts.jobs.suite.strategy['fail-fast']).toBe(false);
    expect(parts.jobs.suite['timeout-minutes']).toBe(30);
    expect(parts.jobs.static['timeout-minutes']).toBe(10);
  });

  it('type checks and runs the conformance files', () => {
    expect(runs(parts.jobs.static)).toContain('npm run typecheck');
    expect(runs(parts.jobs.static)).toContain('npx vitest run tests/semantic-core.test.ts tests/native-conformance.test.ts tests/native-invariant-coverage.test.ts');
  });
});

describe('ci.yml, the required check', () => {
  it('runs on pull requests to main and dev and on pushes to dev, not on pushes to main', () => {
    expect(Object.keys(ci.on).sort()).toEqual(['pull_request', 'push']);
    expect(ci.on.push).toEqual({ branches: ['dev'] });
    expect(ci.on.pull_request).toEqual({ branches: ['main', 'dev'] });
    expect(ci.permissions).toEqual({ contents: 'read' });
  });

  it('cancels the older run of a pull request and never a run on dev', () => {
    expect(ci.concurrency.group).toContain('github.event.pull_request.number || github.run_id');
    expect(ci.concurrency['cancel-in-progress']).toBe("${{ github.event_name == 'pull_request' }}");
  });

  it('has a job named `test` that waits for all parts, also after a failure', () => {
    expect(ci.jobs.all.uses).toBe('./.github/workflows/tests.yml');
    const { test } = ci.jobs;
    expect(test.name).toBeUndefined();
    expect(test.needs).toBe('all');
    // GitHub counts a skipped job as passed, so the job must run when a part is red or cancelled.
    expect(test.if).toBe(`always() && (${SYNC})`);
    expect(test['runs-on']).toBe('ubuntu-latest');
    expect(test['timeout-minutes']).toBe(5);
    expect(test['continue-on-error']).toBeUndefined();
    expect(test.steps).toHaveLength(1);
  });

  it('skips the sync pull request from main to dev with the same text in both jobs', () => {
    expect(ci.jobs.all.if).toBe(SYNC);
    expect(ci.jobs.test.if).toContain(`(${ci.jobs.all.if})`);
  });

  const step = ci.jobs.test.steps[0];
  const bash = (result: string) => spawnSync('bash', ['-e', '-c', step.run], { env: { ...process.env, SUITE_RESULT: result } });
  // On Windows `bash` can be the WSL launcher, which does not pass variables on: probe for that too.
  const hasBash = spawnSync('bash', ['-c', '[ "$PROBE" = ok ]'], { env: { ...process.env, PROBE: 'ok' } }).status === 0;

  it('passes the result to the script through env', () => {
    expect(step.env).toEqual({ SUITE_RESULT: '${{ needs.all.result }}' });
    expect(step.run).not.toContain('${{');
    expect(step.if).toBeUndefined();
  });

  it.skipIf(!hasBash).each([['success', 0], ['failure', 1], ['cancelled', 1], ['skipped', 1], ['', 1]])(
    'ends the step for the result "%s" with %i', (result, status) => {
      expect(bash(result as string).status).toBe(status);
    });
});

describe('release.yml', () => {
  it('releases only after all parts passed, and runs the suite once', () => {
    expect(release.jobs.tests.uses).toBe('./.github/workflows/tests.yml');
    expect(release.jobs.tests.if).toBeUndefined();
    expect(release.jobs.release.needs).toBe('tests');
    expect(release.jobs.release.if).toBeUndefined();
    expect(runs(release.jobs.release).filter(run => run.startsWith('npm test'))).toEqual([]);
    for (const command of ['npm ci', 'npm run typecheck', 'npm run build']) expect(runs(release.jobs.release)).toContain(command);
  });
});

describe('tests/slow-test-files.json', () => {
  const list: string[] = JSON.parse(read('tests/slow-test-files.json'));

  it('names existing test files, sorted and once each', () => {
    expect(list.length).toBeGreaterThan(0);
    expect(list).toEqual([...new Set(list)].sort());
    expect(list.filter(file => !/^tests\/.+\.test\.ts$/.test(file) || !fs.existsSync(path.resolve(file)))).toEqual([]);
  });
});
