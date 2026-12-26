import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * ADR 0128: the `skill-host-eval` factory Skill. Its two scripts read a `claude plugin eval` result file: one decides the
 * verdict, one packs the answers for a blind reader. The result files here are made up; no Host session runs.
 */
const SKILL = path.resolve('registry/skills/skill-host-eval');

describe('the skill-host-eval scripts', () => {
  let dir: string;
  beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'au-skill-host-eval-')); });
  afterEach(async () => { await fs.remove(dir); });

  const useCheck = { name: 'used', type: 'tool_used', config: { tool: 'Skill', input_match: '"skill"\\s*:\\s*"(?:[\\w-]+:)?demo"' } };
  type Run = Record<string, unknown>;
  const runs = (passes: boolean[], arm: string, name: string): Run[] => passes.map((passed, index) => {
    const tracePath = path.join(dir, `${name}-${arm}-${index}.jsonl`);
    fs.writeFileSync(tracePath, `${JSON.stringify({ type: 'system' })}\n${JSON.stringify({ type: 'result', result: `answer ${name} ${index} of one side` })}\n`);
    return { passed, score: passed ? 1 : 0, costUsd: 987.654, error: null, tracePath, graders: arm === 'with' ? [{ name: 'used', passed: true }] : [] };
  });
  const testCase = (name: string, withArm: boolean[], withoutArm: boolean[], graders: unknown[] = [useCheck]) => ({
    name, promptMarkdown: `Request ${name}`, graders, arms: { with: runs(withArm, 'with', name), without: runs(withoutArm, 'without', name) },
  });
  const resultFile = (cases: unknown[]): string => {
    const file = path.join(dir, 'result.json');
    fs.writeFileSync(file, JSON.stringify({ partial: false, cases }));
    return file;
  };
  const script = (name: string, ...args: string[]) => spawnSync(process.execPath, [path.join(SKILL, 'scripts', name), ...args], { encoding: 'utf8' });
  const verdict = (cases: unknown[]): string => {
    const run = script('verdict.mjs', resultFile(cases));
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).not.toContain('987.654');
    return run.stdout.split('\n')[0]!;
  };
  const yes = [true, true, true];
  const no = [false, false, false];

  it('claims a difference only when the gap is too large to be luck', () => {
    expect(verdict([testCase('a', yes, no)])).toBe('VERDICT: BETTER WITH THE SKILL');
    expect(verdict([testCase('a', no, yes)])).toBe('VERDICT: BETTER WITHOUT THE SKILL');
    expect(verdict([testCase('a', yes, [false, false, true])])).toBe('VERDICT: NO DIFFERENCE SHOWN');
    expect(verdict([testCase('a', yes, yes)])).toBe('VERDICT: NO DIFFERENCE SHOWN');
  });

  it('refuses a claim on under three runs, an unused Skill, an unnamed use check or a failed run', () => {
    expect(verdict([testCase('a', [true, true], [false, false])])).toBe('VERDICT: TOO FEW RUNS');
    expect(verdict([testCase('a', yes, no, [{ ...useCheck, config: { tool: 'Skill' } }])])).toBe('VERDICT: CANNOT TELL');
    const unused = testCase('a', yes, no);
    for (const run of unused.arms.with) run.graders = [{ name: 'used', passed: false }];
    expect(verdict([unused])).toBe('VERDICT: CANNOT TELL');
    const failed = testCase('a', yes, no);
    failed.arms.without[0]!.error = 'timed out';
    expect(verdict([failed])).toBe('VERDICT: CANNOT TELL');
  });

  it('exits 1 on input it cannot read', () => {
    const run = script('verdict.mjs', path.join(dir, 'absent.json'));
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
  });

  it('packs every answer for a blind reader without a grade, a cost or an arm', async () => {
    const out = path.join(dir, 'packet');
    const run = script('blind-pack.mjs', resultFile([testCase('a', yes, no), testCase('b', yes, yes)]), out);
    expect(run.status, run.stderr).toBe(0);
    const input = await fs.readFile(path.join(out, 'reader-input.md'), 'utf8');
    for (const needle of ['Request a', 'Request b', 'a-A', 'a-F', 'b-F']) expect(input, needle).toContain(needle);
    expect(input.match(/answer [ab] [012] of one side/g)).toHaveLength(12);
    for (const leak of ['987.654', 'passed', 'score', 'without', 'used']) expect(input, leak).not.toContain(leak);
    const key = await fs.readJson(path.join(out, 'label-key.json'));
    expect(Object.values(key).filter((entry: any) => entry.arm === 'with')).toHaveLength(6);
    expect(script('blind-pack.mjs', path.join(dir, 'result.json'), out).status).toBe(1);
  });

  it('writes no packet when a run has no answer', async () => {
    const broken = testCase('a', yes, no);
    fs.writeFileSync(broken.arms.with[0]!.tracePath as string, `${JSON.stringify({ type: 'system' })}\n`);
    const out = path.join(dir, 'packet');
    expect(script('blind-pack.mjs', resultFile([broken]), out).status).toBe(1);
    expect(await fs.pathExists(out)).toBe(false);
  });
});
