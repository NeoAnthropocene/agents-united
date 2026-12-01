import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Skill 1.4.0 (2026-11-30): Cline `simple` ends with Nemotron 3.5 Lightning Free (`nvidia/nemotron-3.5-lightning-free`), a free model that the
 * maintainer says is separate from the Cline Pass quota. Offline: pure plan functions and a stub for the runs; no model is started.
 */

const DIR = path.resolve('registry/skills/host-agent-router');
const SCRIPT = path.join(DIR, 'scripts', 'router.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'assets', 'config.default.json'), 'utf8')) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const lib = async (): Promise<Record<string, Any>> => (await import(pathToFileURL(SCRIPT).href)) as Record<string, Any>;
const doc = (f: string): string => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');

const NEMOTRON = 'nvidia/nemotron-3.5-lightning-free';
const SUPERVL = 'nvidia/nemotron-3.5-super-vl:free'; // with a colon, unlike Lightning's `-free`
const EFFORTS = { low: 'low', medium: 'medium', high: 'high', extra: 'xhigh', xhigh: 'xhigh' };
const models = (tier: string): string[] => CFG.hosts.cline.tiers[tier].models.map((m: Any) => m.model);

describe('Cline simple: Nemotron 3.5 Lightning Free is the last entry', () => {
  it('pins the new entry, the length of simple, and leaves medium and high as they were', () => {
    const simple = CFG.hosts.cline.tiers.simple.models;
    expect(simple).toHaveLength(4);
    expect(simple.at(-1)).toEqual({ label: 'Nemotron 3.5 Lightning Free', model: NEMOTRON, free: true, effort: 'medium', efforts: EFFORTS });
    expect(models('simple')).toEqual(['cline-pass/deepseek-v4.1-flash-1017', 'cline-pass/minimax-m3.1-flash', 'cline-pass/glm-5.3-flash', NEMOTRON]);
    // the same efforts map as every other Cline entry
    for (const t of ['simple', 'medium', 'high']) for (const m of CFG.hosts.cline.tiers[t].models) expect(m.efforts, `${t} ${m.model}`).toEqual(EFFORTS);
    expect(models('medium')).toEqual(['cline-pass/glm-5.3', 'cline-pass/qwen3.8-max', 'cline-pass/deepseek-v4-pro', 'cline-pass/minimax-m3.1-flash', SUPERVL]);
    expect(CFG.hosts.cline.tiers.medium.models).toHaveLength(5);
    expect(CFG.hosts.cline.tiers.medium.models.at(-1)).toEqual({ label: 'Nemotron 3.5 Super VL (free)', model: SUPERVL, free: true, effort: 'medium', efforts: EFFORTS });
    expect(models('high')).toEqual(['cline-pass/kimi-k3.1-pro', 'cline-pass/deepseek-v4-pro', 'cline-pass/qwen3.8-max', 'cline-pass/glm-5.3']); // high unchanged
    expect(CFG.hosts.cline.tiers.high.models).toHaveLength(4);
    expect(models('simple').slice(0, 3)).toEqual(['cline-pass/deepseek-v4.1-flash-1017', 'cline-pass/minimax-m3.1-flash', 'cline-pass/glm-5.3-flash']);
    expect(models('simple')).not.toContain(SUPERVL); // simple has Lightning, not Super VL
    expect(models('simple').at(-1)).toBe(NEMOTRON);
    expect(models('high').join(' ')).not.toMatch(/nvidia/);
    expect(JSON.stringify(CFG.hosts.cline.tiers.simple.models.slice(0, 3).map((m: Any) => m.model))).not.toContain('nvidia');
  });

  it('is a valid configuration and `models` lists the new id once', async () => {
    const { validateConfig, configuredModels } = await lib();
    expect(validateConfig(CFG)).toEqual([]);
    const all = configuredModels(CFG, 'cline') as string[];
    expect(all.filter(m => m === NEMOTRON)).toHaveLength(1);
    expect(all.indexOf(NEMOTRON)).toBe(3); // after the three simple entries that precede it
    expect(all.filter(m => m === SUPERVL)).toHaveLength(1);
    expect(all).not.toContain('nvidia/nemotron-3.5-super-vl-free'); // the id with a hyphen was refused as not found
  });

  it('the first three entries passed over (a configured pool without them): the Nemotron entry is the one that runs, with the reasons', async () => {
    const { buildPlan, mergeConfig } = await lib();
    const cfg = mergeConfig(CFG, { hosts: { cline: { pool: [NEMOTRON] } } });
    const plan = buildPlan(cfg, 'simple', { cline: { windows: { installed: true, logged_in: true, usage: null } } }, 'windows', ['cline'], 'read-only', undefined);
    const c = plan.candidates[0];
    expect(c.model).toBe(NEMOTRON);
    expect(c.label).toBe('Nemotron 3.5 Lightning Free');
    expect(c.effort).toBe('medium');
    expect(c.skipped_models.map((s: Any) => s.model)).toEqual(['cline-pass/deepseek-v4.1-flash-1017', 'cline-pass/minimax-m3.1-flash', 'cline-pass/glm-5.3-flash']);
    for (const s of c.skipped_models) expect(s.reason).toBe('not in the configured pool');
    // --effort high reaches it too, as a flag value
    const high = buildPlan(cfg, 'simple', { cline: { windows: { installed: true, logged_in: true, usage: null } } }, 'windows', ['cline'], 'read-only', 'extra');
    expect([high.candidates[0].model, high.candidates[0].effort]).toEqual([NEMOTRON, 'xhigh']);
  });

  it('the first three entries refused (failure: model): the run moves down the tier and the Nemotron entry runs', async () => {
    const { buildPlan, runAttempts } = await lib();
    const plan = buildPlan(CFG, 'simple', { cline: { windows: { installed: true, logged_in: true, usage: null } } }, 'windows', ['cline'], 'read-only', undefined);
    expect(plan.candidates[0].model).toBe('cline-pass/deepseek-v4.1-flash-1017'); // Cline has no pool and no headroom readout: the first entry leads
    expect(plan.candidates[0].alternates.map((a: Any) => a.model)).toEqual(['cline-pass/minimax-m3.1-flash', 'cline-pass/glm-5.3-flash', NEMOTRON]);
    const seen: string[] = [];
    const res = await runAttempts({
      cands: plan.candidates, access: 'read-only', cwd: process.cwd(),
      tryOne: async (c: Any) => { seen.push(c.model); return c.model === NEMOTRON ? { rc: 0, stdout: '{"type":"run_result","text":"ok","finishReason":"completed"}', stderr: '', seconds: 3 } : { rc: 1, stdout: '', stderr: `unknown model ${c.model}`, seconds: 0.1 }; },
    });
    expect(seen).toEqual(['cline-pass/deepseek-v4.1-flash-1017', 'cline-pass/minimax-m3.1-flash', 'cline-pass/glm-5.3-flash', NEMOTRON]);
    expect(res.attempts.map((a: Any) => [a.model, a.failure])).toEqual([
      ['cline-pass/deepseek-v4.1-flash-1017', 'model'], ['cline-pass/minimax-m3.1-flash', 'model'], ['cline-pass/glm-5.3-flash', 'model'], [NEMOTRON, null],
    ]);
    expect(res.stopped).toBeNull();
  });

  it('medium: the four Pass models refused (failure: model), the Super VL entry runs; the real refusal text of a wrong id is classified model', async () => {
    const { buildPlan, runAttempts, classifyFailure } = await lib();
    const plan = buildPlan(CFG, 'medium', { cline: { windows: { installed: true, logged_in: true, usage: null } } }, 'windows', ['cline'], 'read-only', undefined);
    expect(plan.candidates[0].model).toBe('cline-pass/glm-5.3');
    expect(plan.candidates[0].alternates.map((a: Any) => a.model)).toEqual(['cline-pass/qwen3.8-max', 'cline-pass/deepseek-v4-pro', 'cline-pass/minimax-m3.1-flash', SUPERVL]);
    // What Cline printed for the wrong id `nvidia/nemotron-3.5-super-vl-free` (2026-11-30): rc 1, a run_result with finishReason error, cost 0. The request id is a fake.
    const wrongId = { rc: 1, stdout: '{"type":"run_result","text":"model not found (Request ID: FAKE-REQUEST-ID)","finishReason":"error","usage":{"inputTokens":0,"outputTokens":0,"totalCost":0},"model":{"id":"nvidia/nemotron-3.5-super-vl-free"}}\n', stderr: '', seconds: 0.4 };
    expect(classifyFailure(wrongId.rc, wrongId.stdout, wrongId.stderr, 'cline')).toBe('model');
    expect(classifyFailure(1, 'model not found (Request ID: FAKE-REQUEST-ID)', '', 'cline')).toBe('model');
    const seen: string[] = [];
    const res = await runAttempts({
      cands: plan.candidates, access: 'read-only', cwd: process.cwd(),
      tryOne: async (c: Any) => { seen.push(c.model); return c.model === SUPERVL ? { rc: 0, stdout: '{"type":"run_result","text":"ok","finishReason":"completed"}', stderr: '', seconds: 3 } : wrongId; },
    });
    expect(seen).toEqual(['cline-pass/glm-5.3', 'cline-pass/qwen3.8-max', 'cline-pass/deepseek-v4-pro', 'cline-pass/minimax-m3.1-flash', SUPERVL]);
    expect(res.attempts.map((a: Any) => a.failure)).toEqual(['model', 'model', 'model', 'model', null]);
    expect(res.stopped).toBeNull();
  });

  it('the command line carries the id as it is (the cline-pass provider flag, medium thinking); checkClineModel does not check an id outside cline-pass/', async () => {
    const { buildSpec, checkClineModel } = await lib();
    const s = buildSpec(CFG, 'cline', { model: NEMOTRON, effort: 'medium' }, 'brief', 'read-only', 'C:/work', 'simple', {});
    expect(s.args.slice(0, 6)).toEqual(['-P', 'cline-pass', '-m', NEMOTRON, '--thinking', 'medium']);
    expect(s.args).toContain('--plan');
    // the installed catalog lists it only under other providers, so a cline-pass id check is not made for it
    const ids = ['cline-pass/glm-5.3', 'cline-pass/glm-5.3-flash'];
    expect(checkClineModel(NEMOTRON, ids)).toBeNull();
    expect(checkClineModel('cline-pass/does-not-exist-xyz', ids)).toMatch(/^unknown model/);
  });

  it('`models` does not call the id NOT LISTED: the catalog check covers cline-pass ids only', async () => {
    const { isClineCatalogId } = await lib();
    expect(isClineCatalogId('cline-pass/glm-5.3')).toBe(true);
    expect(isClineCatalogId(NEMOTRON)).toBe(false);
  });

  it('hosts.md says what is known and what is not', () => {
    const t = doc('references/hosts.md');
    for (const s of [
      'nvidia/nemotron-3.5-lightning-free',
      'Nemotron 3.5 Lightning Free',
      '"catalog":"live"',
      'totalCost',
      '41,851 input tokens',
      'rc 124',
      'cause unknown',
      'aihubmix',
      'opencode',
      'does not check',
      'fast execution and high-volume helper',
      'nvidia/nemotron-3.5-super-vl:free',
      'Nemotron 3.5 Super VL (free)',
      'nvidia/nemotron-3.5-super-vl-free',
      'model not found',
      '41,776 input tokens',
      '/api/v1/ai/cline/models',
      '120B total / 12B active',
      'not uniform',
    ]) expect(t, s).toContain(s);
    expect(t).toMatch(/## Coming from 1\.3\.0[\s\S]*Nemotron/);
  });
});
