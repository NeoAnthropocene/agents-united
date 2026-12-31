import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Skill 1.3.0 (2026-11-30): Antigravity `simple` and `medium` end with a Claude Sonnet 5.5 entry, so that when the "Gemini Models"
 * quota group is below the floor and "Claude and GPT models" is above it, those tiers still run on Antigravity. `high` is unchanged.
 * Offline: pure plan functions over a fixture pool and replayed usage; no model is started and there is no network. The slugs
 * are the ones `agy models` printed on 2026-11-30 (claude-sonnet-5-5-low/-medium/-high; there is no Sonnet xhigh).
 */

const DIR = path.resolve('registry/skills/host-agent-router');
const SCRIPT = path.join(DIR, 'scripts', 'router.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'assets', 'config.default.json'), 'utf8')) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const lib = async (): Promise<Record<string, Any>> => (await import(pathToFileURL(SCRIPT).href)) as Record<string, Any>;

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});
const tmp = (): string => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'har-sonnet-'));
  dirs.push(d);
  return d;
};

type Row = [string, string];
const AGY: Row[] = [
  ['gemini-4-neon-high', 'Gemini 4 Neon (High)'], ['gemini-4-neon-xhigh', 'Gemini 4 Neon (XHigh)'], ['gemini-4-neon-medium', 'Gemini 4 Neon (Medium)'], ['gemini-4-neon-low', 'Gemini 4 Neon (Low)'],
  ['gemini-4-carbon-medium', 'Gemini 4 Carbon (Medium)'], ['gemini-4-carbon-high', 'Gemini 4 Carbon (High)'], ['gemini-4-carbon-low', 'Gemini 4 Carbon (Low)'],
  ['gemini-helium-high', 'Gemini Helium (High)'], ['gemini-helium-xhigh', 'Gemini Helium (XHigh)'], ['gemini-helium-medium', 'Gemini Helium (Medium)'], ['gemini-helium-low', 'Gemini Helium (Low)'],
  ['gemini-4-hydrogen-high', 'Gemini 4 Hydrogen (High)'], ['gemini-4-hydrogen-xhigh', 'Gemini 4 Hydrogen (XHigh)'], ['gemini-4-hydrogen-medium', 'Gemini 4 Hydrogen (Medium)'], ['gemini-4-hydrogen-low', 'Gemini 4 Hydrogen (Low)'],
  ['gemini-pro-orchestrator-neon', 'Orchestrator (Neon)'], ['gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
  ['claude-opus-5-5-low', 'Claude Opus 5.5 (Low)'], ['claude-opus-5-5-medium', 'Claude Opus 5.5 (Medium)'], ['claude-opus-5-5-high', 'Claude Opus 5.5 (High)'],
  ['claude-sonnet-5-5-low', 'Claude Sonnet 5.5 (Low)'], ['claude-sonnet-5-5-medium', 'Claude Sonnet 5.5 (Medium)'], ['claude-sonnet-5-5-high', 'Claude Sonnet 5.5 (High)'],
  ['gpt-oss-120b-medium', 'GPT-OSS 120B (Medium)'],
];
const NO_SONNET = AGY.filter(([s]) => !s.startsWith('claude-sonnet'));
const agyText = (rows: Row[]): string => `${rows.map(([s, n]) => `${s}\t${n}`).join('\n')}\n`;

const usageJson = (o: { gem?: number; thirdParty?: number } = {}): string => JSON.stringify({
  status: 'SUCCESS', response: '',
  command: { name: 'usage', data: { description: 'Within each group, models share a weekly limit and a 5-hour limit.', groups: [
    { name: 'Gemini Models', description: 'Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen, Orchestrator (Neon), Orchestrator (Carbon)', buckets: [
      { id: 'gemini-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 1, reset_time: '2026-12-05T10:00:00Z' },
      { id: 'gemini-5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: o.gem ?? 1, reset_time: '2026-11-30T15:00:00Z' },
    ] },
    { name: 'Claude and GPT models', description: 'Models within this group: Claude Opus, Claude Sonnet, GPT-OSS', buckets: [
      { id: '3p-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 1, reset_time: '2026-12-05T10:00:00Z' },
      { id: '3p-5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: o.thirdParty ?? 1, reset_time: '2026-11-30T15:00:00Z' },
    ] },
  ] } },
});

const groups = CFG.hosts.antigravity.quotaGroups;
const SKIP_GEMINI = (pct: number): string => `headroom ${pct}% below minimum 10%`;

/** The plan for one Antigravity tier from a replayed usage readout: usage per model is read for the entries resolved at the asked effort. */
async function planFor(tier: string, effort: string | undefined, o: { gem?: number; thirdParty?: number } = {}, rows: Row[] = AGY): Promise<Any> {
  const { agyPool, agyUsageByModel, buildPlan, resolveTier } = await lib();
  const pool = agyPool(agyText(rows));
  const resolved = resolveTier(CFG.hosts.antigravity.tiers[tier], 'antigravity', tier, effort, CFG.hosts.antigravity).map((p: Any) => p.r);
  const usage_by_model = agyUsageByModel(usageJson(o), resolved, pool, groups);
  return buildPlan(CFG, tier, { antigravity: { windows: { installed: true, logged_in: true, usage: null, pool, usage_by_model } } }, 'windows', ['antigravity'], 'read-only', effort);
}

const EFFORTS = [undefined, 'low', 'medium', 'high', 'extra'] as const;

describe('Antigravity simple and medium: Gemini Models above the floor keeps today\'s pick', () => {
  const simpleHelium: Record<string, string> = { none: 'gemini-helium-low', low: 'gemini-helium-low', medium: 'gemini-helium-medium', high: 'gemini-helium-high', extra: 'gemini-helium-xhigh' };
  const simpleHydrogen: Record<string, string> = { none: 'gemini-4-hydrogen-low', low: 'gemini-4-hydrogen-low', medium: 'gemini-4-hydrogen-medium', high: 'gemini-4-hydrogen-high', extra: 'gemini-4-hydrogen-xhigh' };
  const simpleSonnet: Record<string, string> = { none: 'claude-sonnet-5-5-low', low: 'claude-sonnet-5-5-low', medium: 'claude-sonnet-5-5-medium', high: 'claude-sonnet-5-5-high', extra: 'claude-sonnet-5-5-high' };
  const mediumPlanner: Record<string, [string, string]> = {
    none: ['gemini-4-neon-high', 'gemini-helium-medium'], low: ['gemini-4-neon-high', 'gemini-helium-low'], medium: ['gemini-4-neon-high', 'gemini-helium-medium'],
    high: ['gemini-4-neon-high', 'gemini-helium-high'], extra: ['gemini-4-neon-xhigh', 'gemini-helium-high'],
  };
  const mediumSonnet: Record<string, string> = { none: 'claude-sonnet-5-5-medium', low: 'claude-sonnet-5-5-low', medium: 'claude-sonnet-5-5-medium', high: 'claude-sonnet-5-5-high', extra: 'claude-sonnet-5-5-high' };

  it('simple: the Helium entry is chosen at every effort, Hydrogen follows, and Sonnet is the last alternate', async () => {
    for (const e of EFFORTS) {
      const p = await planFor('simple', e);
      const k = e ?? 'none';
      expect(p.selected.model, `simple/${k}`).toBe(simpleHelium[k]);
      expect(p.selected.alternates.map((a: Any) => a.model), `simple/${k}`).toEqual([simpleHydrogen[k], simpleSonnet[k]]);
      expect(p.selected.skipped_models).toBeUndefined();
    }
  });

  it('medium: the Neon Orchestrator is chosen at every effort and Sonnet is the last alternate', async () => {
    for (const e of EFFORTS) {
      const p = await planFor('medium', e);
      const k = e ?? 'none';
      expect(p.selected.model, `medium/${k}`).toBe('gemini-pro-orchestrator-neon');
      expect(p.selected.orchestrator, `medium/${k}`).toEqual({ planner: mediumPlanner[k][0], executor: mediumPlanner[k][1] });
      const alts = p.selected.alternates.map((a: Any) => a.model);
      expect(alts.slice(0, -1), `medium/${k}`).toHaveLength(3);
      expect(alts[alts.length - 1], `medium/${k}`).toBe(mediumSonnet[k]);
      expect(p.selected.skipped_models).toBeUndefined();
    }
  });

  it('high is unchanged (no sonnet fallback)', async () => {
    const p = await planFor('high', undefined);
    expect(p.selected.model).toBe('gemini-pro-orchestrator');
    expect(p.selected.alternates.map((a: Any) => a.model)).toEqual(['gemini-pro-orchestrator-neon', 'claude-opus-5-5-high', 'gemini-4-carbon-medium', 'gemini-4-neon-high', 'gemini-helium-xhigh', 'gemini-4-hydrogen-xhigh']);
    expect(JSON.stringify(CFG.hosts.antigravity.tiers.high)).not.toContain('sonnet');
  });
});

describe('Antigravity simple and medium: Gemini Models below the floor, Claude and GPT models above it', () => {
  it('simple runs on Sonnet Low by default and names the Gemini entries with the quota reason', async () => {
    const p = await planFor('simple', undefined, { gem: 0.04 });
    expect([p.selected.host, p.selected.model, p.selected.effort]).toEqual(['antigravity', 'claude-sonnet-5-5-low', 'low']);
    expect(p.selected.skipped_models).toEqual([
      { model: 'gemini-helium-low', reason: SKIP_GEMINI(4) },
      { model: 'gemini-4-hydrogen-low', reason: SKIP_GEMINI(4) },
    ]);
  });

  it('medium runs on Sonnet Medium by default and names each Gemini entry with the quota reason', async () => {
    const p = await planFor('medium', undefined, { gem: 0.04 });
    expect([p.selected.host, p.selected.model, p.selected.effort]).toEqual(['antigravity', 'claude-sonnet-5-5-medium', 'medium']);
    expect(p.selected.skipped_models).toEqual([
      { model: 'gemini-pro-orchestrator-neon', reason: SKIP_GEMINI(4) },
      { model: 'gemini-4-neon-medium', reason: SKIP_GEMINI(4) },
      { model: 'gemini-helium-medium', reason: SKIP_GEMINI(4) },
      { model: 'gemini-4-hydrogen-medium', reason: SKIP_GEMINI(4) },
    ]);
  });

  it('--effort high runs both tiers on Sonnet High, and extra shows Sonnet High in the plan (no Sonnet xhigh)', async () => {
    for (const tier of ['simple', 'medium']) {
      for (const e of ['high', 'extra']) {
        const p = await planFor(tier, e, { gem: 0.04 });
        expect(p.selected.model, `${tier}/${e}`).toBe('claude-sonnet-5-5-high');
        const { ranOf } = await lib();
        expect(ranOf(p.selected).model, `${tier}/${e}`).toBe('claude-sonnet-5-5-high');
      }
    }
  });

  it('--effort low and medium pick the matching Sonnet rung', async () => {
    expect((await planFor('simple', 'medium', { gem: 0.04 })).selected.model).toBe('claude-sonnet-5-5-medium');
    expect((await planFor('medium', 'low', { gem: 0.04 })).selected.model).toBe('claude-sonnet-5-5-low');
  });

  it('Sonnet draws on the Claude and GPT models group', async () => {
    const { agyGroupsFor } = await lib();
    expect(agyGroupsFor('claude-sonnet-5-5-low', groups, undefined)).toEqual(['Claude and GPT models']);
  });
});

describe('Antigravity simple and medium: both groups below the floor', () => {
  it('skips Antigravity for the tier, naming the headroom', async () => {
    for (const tier of ['simple', 'medium']) {
      const p = await planFor(tier, undefined, { gem: 0.04, thirdParty: 0.03 });
      expect(p.selected, tier).toBeNull();
      expect(p.skipped[0].reason, tier).toMatch(/headroom \d+% below minimum 10%/);
    }
  });
});

describe('Antigravity simple and medium: a pool without any Sonnet model', () => {
  it('passes the Sonnet entry over with the pool reason when Gemini runs', async () => {
    const simple = await planFor('simple', undefined, {}, NO_SONNET);
    expect(simple.selected.model).toBe('gemini-helium-low');
    expect(simple.selected.skipped_models).toContainEqual({ model: 'claude-sonnet-5-5-low', reason: "not in the account's model list" });
    const medium = await planFor('medium', undefined, {}, NO_SONNET);
    expect(medium.selected.model).toBe('gemini-pro-orchestrator-neon');
    expect(medium.selected.skipped_models).toContainEqual({ model: 'claude-sonnet-5-5-medium', reason: "not in the account's model list" });
  });

  it('leaves no model when Gemini Models is below the floor too', async () => {
    for (const tier of ['simple', 'medium']) expect((await planFor(tier, undefined, { gem: 0.04 }, NO_SONNET)).selected, tier).toBeNull();
  });
});

describe('Antigravity simple and medium: a refused Gemini model retries Sonnet on the same host first', () => {
  const refused = { rc: 1, stdout: '', stderr: 'Error: unknown model gemini-4-hydrogen-low', seconds: 1 };
  const ok = { rc: 0, stdout: 'done', stderr: '', seconds: 1 };

  for (const [tier, gemini, sonnet] of [['simple', 'gemini-helium-low', 'claude-sonnet-5-5-low'], ['medium', 'gemini-pro-orchestrator-neon', 'claude-sonnet-5-5-medium']] as const) {
    it(`${tier}: Sonnet runs before another host`, async () => {
      const { runAttempts } = await lib();
      const sel = (await planFor(tier, undefined)).selected;
      // the Gemini alternates between the first entry and Sonnet are refused too, so that Sonnet is the next to run
      const cands = [sel, { host: 'claude', side: 'windows', model: 'claude-sonnet-5-5', effort: 'medium', label: 'c' }];
      const tried: string[] = [];
      const out = await runAttempts({
        cands, access: 'read-only', cwd: tmp(),
        tryOne: async (c: Any) => { tried.push(`${c.host}:${c.model}`); return c.model.startsWith('claude-sonnet-5-5-') ? ok : refused; },
      });
      expect(tried[0]).toBe(`antigravity:${gemini}`);
      expect(tried[tried.length - 1]).toBe(`antigravity:${sonnet}`);
      expect(tried.every(t => t.startsWith('antigravity:'))).toBe(true);
      expect(out.attempts.at(-1).failure).toBeNull();
    });
  }
});
