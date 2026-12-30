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
  mergeConfig: (base: Config, over: object) => Config;
  validateConfig: (cfg: Config) => string[];
};

const DIR = path.resolve('registry/skills/host-agent-router');
const SCRIPT = path.join(DIR, 'scripts', 'router.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'assets', 'config.default.json'), 'utf8')) as Config;
const lib = async (): Promise<Router> => (await import(pathToFileURL(SCRIPT).href)) as Router;

// No shipped tier marks an entry free; a user's own list does. Two paid models and a free one on Codex.
const tiersOf = (paid: string, free: string) => ({ models: [{ model: paid }, { model: `${paid}-b` }, { model: free, free: true }] });
const SIMPLE_PAID = 'paid-small';
const SIMPLE_FREE = 'free-small';
const MEDIUM_PAID = 'paid-large';
const MEDIUM_FREE = 'free-large';
const USER = { hosts: { codex: { tiers: { simple: tiersOf(SIMPLE_PAID, SIMPLE_FREE), medium: tiersOf(MEDIUM_PAID, MEDIUM_FREE) } } } };
const HIGH_FIRST = 'gpt-6.3-astra';
const LIMIT = { rc: 1, stdout: '', stderr: 'Error: usage limit reached', seconds: 0.1 };
const SUCCESS = { rc: 0, stdout: 'ok', stderr: '', seconds: 3 };

async function runWithFakeHost(tier: Tier, hitLimit: (c: Candidate) => boolean) {
  const { buildPlan, runAttempts, judgeRun, mergeConfig } = await lib();
  const ready = { installed: true, logged_in: true, usage: null };
  const plan = buildPlan(mergeConfig(CFG, USER), tier, { codex: { windows: ready, wsl: ready } }, 'windows', ['codex'], 'read-only', undefined);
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

describe('free model fallback after a limit on a paid model', () => {
  it.each([
    ['simple', SIMPLE_PAID, SIMPLE_FREE],
    ['medium', MEDIUM_PAID, MEDIUM_FREE],
  ] as const)('%s skips the remaining paid models and runs the free model on the same side', async (tier, pass, free) => {
    const result = await runWithFakeHost(tier, c => c.side === 'windows' && c.model === pass);
    expect(result.sequence).toEqual([
      ['codex', 'windows', pass, 'limit'],
      ['codex', 'windows', free, null],
    ]);
    expect(result.attempts[0].reason).toBe(`limit on ${pass}; the tier's free model ${free} runs next on the same host and side`);
    expect(result.ok).toBe(true);
  });

  it('high moves to the other side after a limit when the tier has no free entry', async () => {
    const result = await runWithFakeHost('high', c => c.side === 'windows');
    expect(result.sequence).toEqual([
      ['codex', 'windows', HIGH_FIRST, 'limit'],
      ['codex', 'wsl', HIGH_FIRST, null],
    ]);
    expect(result.ok).toBe(true);
  });

  it.each([
    ['simple', SIMPLE_PAID, SIMPLE_FREE],
    ['medium', MEDIUM_PAID, MEDIUM_FREE],
  ] as const)('%s on the WSL side: a limit there also jumps to the free model on that side', async (tier, pass, free) => {
    // Windows is out entirely (the free model too), so the WSL candidate runs; its paid model hits the limit and its free model answers.
    const result = await runWithFakeHost(tier, c => c.side === 'windows' || c.model === pass);
    expect(result.sequence).toEqual([
      ['codex', 'windows', pass, 'limit'],
      ['codex', 'windows', free, 'limit'],
      ['codex', 'wsl', pass, 'limit'],
      ['codex', 'wsl', free, null],
    ]);
    expect(result.attempts[2].reason).toBe(`limit on ${pass}; the tier's free model ${free} runs next on the same host and side`);
    expect(result.ok).toBe(true);
  });

  it('moves to the other side if the free model also hits a limit', async () => {
    const result = await runWithFakeHost('simple', c => c.side === 'windows');
    expect(result.sequence).toEqual([
      ['codex', 'windows', SIMPLE_PAID, 'limit'],
      ['codex', 'windows', SIMPLE_FREE, 'limit'],
      ['codex', 'wsl', SIMPLE_PAID, null],
    ]);
    expect(result.ok).toBe(true);
  });

  it('rejects a non-boolean free marker', async () => {
    const { validateConfig } = await lib();
    const { mergeConfig } = await lib();
    const invalid = mergeConfig(CFG, USER);
    const entries = invalid.hosts.codex.tiers.simple.models!;
    entries[0] = { ...entries[0] as Entry, free: 'yes' };
    expect(validateConfig(invalid)).toContain('codex/simple: entry 1: free must be true or false');
  });

  it('marks no entry free in the shipped config', () => {
    const marked = Object.values(CFG.hosts).flatMap(({ tiers }) => Object.values(tiers).flatMap(({ models = [] }) => models))
      .filter(entry => typeof entry !== 'string' && entry.free === true);
    expect(marked).toEqual([]);
  });
});
