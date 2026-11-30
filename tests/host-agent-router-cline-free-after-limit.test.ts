import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

type Tier = 'simple' | 'medium' | 'high';
type Entry = { model: string; free?: unknown };
type Config = { hosts: Record<string, { tiers: Record<string, { models?: (Entry | string)[] }> }> };
type Candidate = { host: string; side: string; model: string };
type Output = { rc: number; stdout: string; stderr: string; seconds: number };
type Router = {
  buildPlan: (cfg: Config, tier: Tier, statuses: object, here: string, hosts: string[], access: string, effort: undefined) => { candidates: Candidate[] };
  runAttempts: (args: { cands: Candidate[]; access: string; cwd: string; tryOne: (c: Candidate) => Promise<Output> }) => Promise<{
    attempts: (Candidate & { failure: string | null; reason?: string })[];
    last: [Candidate, Output] | null;
    stopped: object | null;
  }>;
  judgeRun: (host: string, out: Output, access: string) => { ok: boolean };
  validateConfig: (cfg: Config) => string[];
};

const DIR = path.resolve('registry/skills/host-agent-router');
const SCRIPT = path.join(DIR, 'scripts', 'router.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'assets', 'config.default.json'), 'utf8')) as Config;
const lib = async (): Promise<Router> => (await import(pathToFileURL(SCRIPT).href)) as Router;

const LIGHTNING = 'nvidia/nemotron-3.5-lightning-free';
const SUPER_VL = 'nvidia/nemotron-3.5-super-vl:free';
const SIMPLE_PASS = 'cline-pass/deepseek-v4.1-flash-1017';
const LIMIT = { rc: 1, stdout: '', stderr: 'You have reached your monthly ClinePass limit', seconds: 0.1 };
const SUCCESS = { rc: 0, stdout: '{"type":"run_result","text":"ok","finishReason":"completed"}', stderr: '', seconds: 3 };

async function runWithFakeCline(tier: Tier, hitLimit: (c: Candidate) => boolean) {
  const { buildPlan, runAttempts, judgeRun } = await lib();
  const ready = { installed: true, logged_in: true, usage: null };
  const plan = buildPlan(CFG, tier, { cline: { windows: ready, wsl: ready } }, 'windows', ['cline'], 'read-only', undefined);
  const result = await runAttempts({
    cands: plan.candidates, access: 'read-only', cwd: process.cwd(),
    tryOne: async (c) => hitLimit(c) ? LIMIT : SUCCESS,
  });
  return {
    ...result,
    ok: result.last !== null && judgeRun(result.last[0].host, result.last[1], 'read-only').ok,
    sequence: result.attempts.map(({ host, side, model, failure }) => [host, side, model, failure]),
  };
}

describe('Cline free model fallback after the monthly Pass limit', () => {
  it.each([
    ['simple', SIMPLE_PASS, LIGHTNING],
    ['medium', 'cline-pass/glm-5.3', SUPER_VL],
  ] as const)('%s skips the remaining Pass models and runs the free model on the same side', async (tier, pass, free) => {
    const result = await runWithFakeCline(tier, c => c.side === 'windows' && c.model === pass);
    expect(result.sequence).toEqual([
      ['cline', 'windows', pass, 'limit'],
      ['cline', 'windows', free, null],
    ]);
    expect(result.attempts[0].reason).toBe(`limit on ${pass}; the tier's free model ${free} runs next on the same host and side`);
    expect(result.ok).toBe(true);
  });

  it('high moves to the other side after a limit when the tier has no free entry', async () => {
    const result = await runWithFakeCline('high', c => c.side === 'windows');
    expect(result.sequence).toEqual([
      ['cline', 'windows', 'cline-pass/kimi-k3.1-pro', 'limit'],
      ['cline', 'wsl', 'cline-pass/kimi-k3.1-pro', null],
    ]);
    expect(result.ok).toBe(true);
  });

  it.each([
    ['simple', SIMPLE_PASS, LIGHTNING],
    ['medium', 'cline-pass/glm-5.3', SUPER_VL],
  ] as const)('%s on the WSL side: a limit there also jumps to the free model on that side', async (tier, pass, free) => {
    // Windows is out entirely (the free model too), so the WSL candidate runs; its Pass model hits the limit and its free model answers.
    const result = await runWithFakeCline(tier, c => c.side === 'windows' || c.model === pass);
    expect(result.sequence).toEqual([
      ['cline', 'windows', pass, 'limit'],
      ['cline', 'windows', free, 'limit'],
      ['cline', 'wsl', pass, 'limit'],
      ['cline', 'wsl', free, null],
    ]);
    expect(result.attempts[2].reason).toBe(`limit on ${pass}; the tier's free model ${free} runs next on the same host and side`);
    expect(result.ok).toBe(true);
  });

  it('moves to the other side if the free model also hits a limit', async () => {
    const result = await runWithFakeCline('simple', c => c.side === 'windows');
    expect(result.sequence).toEqual([
      ['cline', 'windows', SIMPLE_PASS, 'limit'],
      ['cline', 'windows', LIGHTNING, 'limit'],
      ['cline', 'wsl', SIMPLE_PASS, null],
    ]);
    expect(result.ok).toBe(true);
  });

  it('rejects a non-boolean free marker', async () => {
    const { validateConfig } = await lib();
    const invalid = structuredClone(CFG);
    const entries = invalid.hosts.cline.tiers.simple.models!;
    entries[0] = { ...entries[0] as Entry, free: 'yes' };
    expect(validateConfig(invalid)).toContain('cline/simple: entry 1: free must be true or false');
  });

  it('marks exactly the simple and medium Cline Nemotron entries free in the shipped config', () => {
    const marked = Object.entries(CFG.hosts).flatMap(([host, { tiers }]) =>
      Object.entries(tiers).flatMap(([tier, { models = [] }]) => models
        .filter((entry): entry is Entry => typeof entry !== 'string' && entry.free === true)
        .map(entry => [host, tier, entry.model])),
    );
    expect(marked).toEqual([['cline', 'simple', LIGHTNING], ['cline', 'medium', SUPER_VL]]);
  });
});
