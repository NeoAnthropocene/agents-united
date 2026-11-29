import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { nativeWorkflowSource } from '../src/core/native-package.js';
import { extractMetaLiteral } from './helpers/workflow-lint.js';

/**
 * Plan 053 PIN-2 — behaviour of the shipped `workflow-follow-pins` script, run against a mock of the Claude workflow
 * runtime (agent, parallel, phase, log, args) and the upstream responses recorded on 2026-11-29 (no network). The decisions,
 * the prepared edits, the verdict and the report are computed in code, so they are checked exactly.
 */

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<any>;
const REGISTRY = path.resolve('registry');
const FIXTURES = path.resolve('tests/fixtures/workflow-follow-pins');
const source = fs.readFileSync(nativeWorkflowSource(REGISTRY, 'claude', 'workflow-follow-pins') ?? path.join(REGISTRY, 'hosts/claude/workflows/workflow-follow-pins.js'), 'utf8').replace(/\r\n/g, '\n');
const metaPart = extractMetaLiteral(source)!;
const body = source.slice(metaPart.end);
const script = new AsyncFunction('agent', 'pipeline', 'parallel', 'phase', 'log', 'args', 'budget', 'workflow', body);

const readJson = (file: string): any => JSON.parse(fs.readFileSync(file, 'utf8'));
const pins = readJson(path.join(FIXTURES, 'tested-pins.json'));
const entry = (id: string): any => pins.entries.find((item: any) => item.id === id);
const recorded = (name: string): any => readJson(path.join(FIXTURES, 'recorded', `${name}.npm.json`));

interface Call {
  prompt: string;
  opts: Record<string, any>;
}
type Handler = (call: Call, index: number) => unknown;

async function run(args: unknown, handler: Handler): Promise<{ result: any; calls: Call[]; phases: string[] }> {
  const calls: Call[] = [];
  const phases: string[] = [];
  const agent = async (prompt: string, opts: Record<string, any> = {}): Promise<unknown> => {
    calls.push({ prompt, opts });
    return handler({ prompt, opts }, calls.length - 1) ?? null;
  };
  const parallel = async (thunks: Array<() => Promise<unknown>>): Promise<unknown[]> => Promise.all(thunks.map(thunk => Promise.resolve().then(thunk).catch(() => null)));
  const pipeline = async (): Promise<unknown[]> => {
    throw new Error('workflow-follow-pins does not use pipeline');
  };
  const result = await script(agent, pipeline, parallel, (title: string) => phases.push(title), () => undefined, args, { total: null }, async () => null);
  return { result, calls, phases };
}

const KIND_LIST = /Only entries of kind ([a-z -]+)./;
const label = (call: Call): string => String(call.opts.label);
const stage = (call: Call): string => label(call).split(' ')[0];

/** The Detect record a careful agent would build from the entry and its recorded npm document. */
function npmRecord(id: string, over: Record<string, unknown> = {}): any {
  const item = entry(id);
  const doc = recorded(id);
  const latest: string = doc['dist-tags'].latest;
  return {
    id: item.id,
    kind: item.kind,
    name: item.name,
    pinned: item.pin.version,
    pinField: 'version',
    latest,
    latestPublishedAt: doc.time[latest],
    newer: latest !== item.pin.version,
    securityFix: false,
    source: item.source,
    policy: item.policy,
    usedBy: item.usedBy,
    ...over,
  };
}
const detectOf = (...records: unknown[]) => ({ today: '', problem: '', records });
const clean = (id: string, over: Record<string, unknown> = {}) => ({ id, regression: [], removedFlags: [], changedPaths: [], evidence: [`CI green at the release commit of ${id}`], ...over });
const secure = (id: string, over: Record<string, unknown> = {}) => ({ id, findings: [], checks: [`licence MIT unchanged for ${id}`], ...over });

interface Answers {
  detect?: unknown;
  evidence?: unknown;
  security?: unknown;
  prepare?: unknown;
}
const answering =
  (answers: Answers): Handler =>
  call => {
    const kind = stage(call) as keyof Answers;
    return typeof answers[kind] === 'function' ? (answers[kind] as any)(call) : answers[kind];
  };
const happy = (extra: Answers = {}): Answers => ({
  detect: detectOf(npmRecord('mcp-image'), npmRecord('ai-figma-mcp')),
  evidence: { results: [clean('mcp-image')] },
  security: { results: [secure('mcp-image')] },
  prepare: { filesChanged: ['registry/tested-pins.json', 'registry/tested-pins.md'], testsUpdated: [], pageRegenerated: true, problem: '' },
  ...extra,
});
const byId = (result: any, id: string): any => result.decisions.find((item: any) => item.id === id);

describe('workflow-follow-pins (mock runtime, recorded upstream responses)', () => {
  it('dry run on the two seeded entries: mcp-image is bumped to 0.19.0 with four prepared edits, ai-figma-mcp is kept', async () => {
    const { result, calls, phases } = await run({ today: '2026-11-29', dryRun: true }, answering(happy()));
    expect(phases).toEqual(['Detect', 'Evidence', 'Security', 'Decide']);
    expect(calls.map(stage)).toEqual(['detect', 'evidence', 'security']);
    expect(calls.some(call => stage(call) === 'prepare')).toBe(false);
    expect(result).toMatchObject({ verdict: 'Bumps decided (dry run)', today: '2026-11-29', checked: 2, filesChanged: [], agents: 3 });

    expect(byId(result, 'mcp-image')).toMatchObject({ decision: 'bump', from: '0.18.0', to: '0.19.0', nextReview: '2026-12-06' });
    expect(byId(result, 'ai-figma-mcp')).toMatchObject({ decision: 'keep', reason: 'no newer release' });

    expect(result.prepared).toHaveLength(1);
    const prepared = result.prepared[0];
    expect(prepared).toMatchObject({ id: 'mcp-image', pin: { version: '0.19.0', publishedAt: '2026-11-05' }, nextReview: '2026-12-06', status: 'current' });
    expect(prepared.checked).toMatchObject({ on: '2026-11-29', by: 'workflow-follow-pins (prepared, review pending)', method: 'upstream-evidence' });
    expect(prepared.checked.evidence).toEqual(['CI green at the release commit of mcp-image', 'licence MIT unchanged for mcp-image']);
    expect(prepared.edits).toEqual(entry('mcp-image').usedBy.map((row: any) => ({ path: row.path, from: 'mcp-image@0.18.0', to: 'mcp-image@0.19.0' })));
    expect(prepared.edits).toHaveLength(4);

    expect(result.report).toContain('# Follow-pins report 2026-11-29');
    expect(result.report).toMatch(/\| mcp-image \| bump \| 0\.18\.0 \| 0\.19\.0 \|/);
    expect(result.report).toMatch(/\| ai-figma-mcp \| keep \| 1\.0\.8 \|/);
    expect(result.report).toContain('What the maintainer does next: review the diff, run `npx vitest run tests/tested-pins.test.ts`');
    // Evidence and Security are asked for the newer entry only.
    expect(calls[1].prompt).toContain('mcp-image');
    expect(calls[1].prompt).not.toContain('ai-figma-mcp');
  });

  it('the same entries seven days after the release: mcp-image waits until 2026-11-19 and nothing is bumped', async () => {
    const { result, calls } = await run({ today: '2026-11-12', dryRun: true }, answering(happy()));
    expect(byId(result, 'mcp-image')).toMatchObject({ decision: 'keep', reason: 'wait until 2026-11-19 (minimum age 14 days)', waitUntil: '2026-11-19' });
    expect(result.verdict).toBe('Nothing to bump');
    expect(result.prepared).toEqual([]);
    expect(calls.map(stage)).not.toContain('prepare');
  });

  it('a security fix skips the minimum-age wait', async () => {
    const { result } = await run({ today: '2026-11-12', dryRun: true }, answering(happy({ detect: detectOf(npmRecord('mcp-image', { securityFix: true })) })));
    expect(byId(result, 'mcp-image').decision).toBe('bump');
  });

  it('a security finding holds the entry with the finding as the reason', async () => {
    const { result } = await run({ today: '2026-11-29' }, answering(happy({ security: { results: [secure('mcp-image', { findings: ['new postinstall script curl | sh'] })] } })));
    expect(byId(result, 'mcp-image')).toMatchObject({ decision: 'hold' });
    expect(byId(result, 'mcp-image').reason).toContain('new postinstall script curl | sh');
    expect(result.verdict).toBe('Held');
    expect(result.prepared).toEqual([]);
  });

  it('missing Evidence, missing Security or a failed agent is evidence incomplete, never a pass', async () => {
    const noEvidence = await run({ today: '2026-11-29' }, answering(happy({ evidence: { results: [] } })));
    expect(byId(noEvidence.result, 'mcp-image')).toMatchObject({ decision: 'hold' });
    expect(byId(noEvidence.result, 'mcp-image').reason).toMatch(/evidence incomplete/i);
    expect(noEvidence.result.verdict).toBe('Held');
    expect(noEvidence.calls.map(stage)).not.toContain('prepare');

    const noSecurity = await run({ today: '2026-11-29' }, answering(happy({ security: null })));
    expect(byId(noSecurity.result, 'mcp-image').reason).toMatch(/evidence incomplete/i);
    expect(noSecurity.result.unverified.join(' ')).toMatch(/Security agent/);

    const noDetect = await run({ today: '2026-11-29' }, answering(happy({ detect: null })));
    expect(noDetect.result.verdict).toBe('Held');
    expect(noDetect.result.unverified.join(' ')).toMatch(/Detect agent/);
    expect(noDetect.calls.map(stage)).toEqual(['detect']);
  });

  it('policy.humanReview and changed paths are held for review, listing the paths; never a bump', async () => {
    const commitRecord = (id: string, over: Record<string, unknown> = {}) => ({
      id,
      kind: 'git-commit',
      name: 'example/skill-repo',
      pinned: 'a'.repeat(40),
      pinField: 'commit',
      latest: 'b'.repeat(40),
      latestPublishedAt: '2026-10-01T10:00:00Z',
      newer: true,
      securityFix: false,
      source: 'https://github.com/example/skill-repo',
      policy: { cadence: 'monthly', minAgeDays: 0, humanReview: true },
      usedBy: [{ path: 'registry/skills/x/SKILL.md', match: `commit ${'a'.repeat(40)}` }],
      ...over,
    });
    const { result } = await run(
      { today: '2026-11-29', dryRun: true },
      answering({
        detect: detectOf(commitRecord('skill-repo'), commitRecord('skill-repo-2', { policy: { cadence: 'monthly', minAgeDays: 0 } })),
        evidence: { results: [clean('skill-repo'), clean('skill-repo-2', { changedPaths: ['scripts/install.sh', 'package-lock.json'] })] },
        security: { results: [secure('skill-repo'), secure('skill-repo-2')] },
      }),
    );
    expect(byId(result, 'skill-repo')).toMatchObject({ decision: 'hold for review' });
    expect(byId(result, 'skill-repo').reason).toMatch(/humanReview/);
    expect(byId(result, 'skill-repo-2')).toMatchObject({ decision: 'hold for review' });
    expect(byId(result, 'skill-repo-2').reason).toContain('scripts/install.sh, package-lock.json');
    expect(result.prepared).toEqual([]);
    expect(result.verdict).toBe('Held');
  });

  it('removed flags and regressions are held for review', async () => {
    const flags = await run({ today: '2026-11-29', dryRun: true }, answering(happy({ evidence: { results: [clean('mcp-image', { removedFlags: ['--legacy-output'] })] } })));
    expect(byId(flags.result, 'mcp-image')).toMatchObject({ decision: 'hold for review' });
    expect(byId(flags.result, 'mcp-image').reason).toContain('--legacy-output');
    const regression = await run({ today: '2026-11-29', dryRun: true }, answering(happy({ evidence: { results: [clean('mcp-image', { regression: ['issue 41: crashes on start'] })] } })));
    expect(byId(regression.result, 'mcp-image').decision).toBe('hold for review');
  });

  it('not a dry run: one prepare agent, told every edit and forbidden to commit, push or open a pull request', async () => {
    const { result, calls, phases } = await run({ today: '2026-11-29' }, answering(happy()));
    const prepares = calls.filter(call => stage(call) === 'prepare');
    expect(prepares).toHaveLength(1);
    expect(phases).toEqual(['Detect', 'Evidence', 'Security', 'Decide']);
    const prompt = prepares[0].prompt;
    for (const row of entry('mcp-image').usedBy) expect(prompt).toContain(row.path);
    expect(prompt).toContain('"mcp-image@0.18.0"');
    expect(prompt).toContain('"mcp-image@0.19.0"');
    expect(prompt).toContain('nextReview 2026-12-06');
    expect(prompt).toMatch(/Never run git commit, git push, gh pr create/);
    expect(prompt).toMatch(/never open or comment on a pull request/);
    expect(prompt).toContain('node scripts/tested-pins.mjs');
    expect(prompt).not.toContain('ai-figma-mcp');
    expect(result).toMatchObject({ verdict: 'Bumps prepared', filesChanged: ['registry/tested-pins.json', 'registry/tested-pins.md'], agents: 4 });
    expect(calls.length).toBeLessThanOrEqual(4);
  });

  it('a prepare agent that does not complete is reported, never a silent success', async () => {
    const { result } = await run({ today: '2026-11-29' }, answering(happy({ prepare: null })));
    expect(result.verdict).toBe('Bumps decided (prepare incomplete)');
    expect(result.filesChanged).toEqual([]);
    expect(result.unverified.join(' ')).toMatch(/prepare agent did not complete/);
  });

  it('every agent prompt states the boundary', async () => {
    const { calls } = await run({ today: '2026-11-29' }, answering(happy()));
    expect(calls).toHaveLength(4);
    for (const call of calls) {
      expect(call.prompt, label(call)).toMatch(/read upstream evidence only/);
      expect(call.prompt, label(call)).toMatch(/Install nothing and run no downloaded or upstream code/);
      expect(call.prompt, label(call)).toMatch(/Never run git commit, git push, gh pr create/);
      expect(call.opts.schema, label(call)).toBeTruthy();
    }
  });

  it('refuses every forbidden flag before any agent call', async () => {
    for (const flag of ['merge', 'push', 'openPr', 'commit', 'install', 'run', 'publish']) {
      const { result, calls, phases } = await run({ today: '2026-11-29', [flag]: true }, answering(happy()));
      expect(calls, flag).toHaveLength(0);
      expect(phases, flag).toEqual([]);
      expect(result.verdict, flag).toBe('Refused');
      expect(result.reason, flag).toContain(`args.${flag}`);
      expect(result.reason, flag).toMatch(/never installs, runs, commits, merges or opens a pull request/);
    }
    const falsy = await run({ today: '2026-11-29', merge: false, push: 0 }, answering(happy()));
    expect(falsy.result.verdict).not.toBe('Refused');
  });

  it('a malformed today is refused before any agent call; an absent today is read by the Detect agent', async () => {
    const bad = await run({ today: '29-11-2026' }, answering(happy()));
    expect(bad.result.verdict).toBe('Refused');
    expect(bad.calls).toHaveLength(0);

    const absent = await run({ dryRun: true }, answering(happy({ detect: { ...detectOf(npmRecord('mcp-image')), today: '2026-11-29' } })));
    expect(absent.calls[0].prompt).toMatch(/read it from the system clock/);
    expect(absent.result.today).toBe('2026-11-29');
    expect(byId(absent.result, 'mcp-image').decision).toBe('bump');
  });

  it('size caps: small is at most 4 agents, medium at most 16, and medium asks one agent per kind group', async () => {
    const small = await run({ today: '2026-11-29', size: 'small' }, answering(happy()));
    expect(small.calls.length).toBeLessThanOrEqual(4);

    const records = [npmRecord('mcp-image'), { ...npmRecord('mcp-image'), id: 'py', kind: 'pypi' }, { ...npmRecord('mcp-image'), id: 'gh', kind: 'github-release' }, { ...npmRecord('mcp-image'), id: 'hf', kind: 'hf-file' }, { id: 'svc', kind: 'remote-service', name: 'svc', newer: false, securityFix: false, source: 'https://example.com', policy: { cadence: 'monthly' }, usedBy: [] }];
    const medium = await run(
      { today: '2026-11-29', size: 'medium' },
      answering({
        detect: (call: Call) => detectOf(...records.filter(item => (KIND_LIST.exec(call.prompt)?.[1] ?? '').split(' or ').includes(item.kind))),
        evidence: (call: Call) => ({ results: records.filter(item => call.prompt.includes(`"id":"${item.id}"`)).map(item => clean(item.id)) }),
        security: (call: Call) => ({ results: records.filter(item => call.prompt.includes(`"id":"${item.id}"`)).map(item => secure(item.id)) }),
        prepare: { filesChanged: ['registry/tested-pins.json'], testsUpdated: [], pageRegenerated: true, problem: '' },
      }),
    );
    expect(medium.calls.filter(call => stage(call) === 'detect')).toHaveLength(5);
    expect(medium.calls.length).toBeLessThanOrEqual(16);
    expect(medium.result.agents).toBe(medium.calls.length);
    expect(medium.calls.filter(call => stage(call) === 'evidence').length).toBeLessThanOrEqual(5);
    expect(medium.result.checked).toBe(5);
  });

  it('is deterministic for the same answers', async () => {
    const first = await run({ today: '2026-11-29', dryRun: true }, answering(happy()));
    const second = await run({ today: '2026-11-29', dryRun: true }, answering(happy()));
    expect(first.result).toEqual(second.result);
  });
});

describe('workflow-follow-pins (static)', () => {
  it('names itself, and its phase titles are exactly Detect, Evidence, Security, Decide', () => {
    const meta = new Function(`return (${metaPart.literal.replace(/^[^{]*/, '')})`)();
    expect(meta.name).toBe('workflow-follow-pins');
    expect(meta.phases.map((item: { title: string }) => item.title)).toEqual(['Detect', 'Evidence', 'Security', 'Decide']);
  });

  it('forbidden commands appear only inside the shared boundary text, as a prohibition', () => {
    const start = source.indexOf('const BOUNDARY =');
    expect(start).toBeGreaterThan(-1);
    const end = source.indexOf('\n\n', start);
    const boundary = source.slice(start, end);
    for (const pattern of [/gh pr create/g, /git push/g, /git commit/g, /npm install/g, /pip install/g]) {
      const hits = [...source.matchAll(pattern)];
      expect(hits.length, String(pattern)).toBeGreaterThan(0);
      for (const hit of hits) {
        expect(hit.index!, String(pattern)).toBeGreaterThanOrEqual(start);
        expect(hit.index!, String(pattern)).toBeLessThan(end);
      }
    }
    expect(boundary).toMatch(/never run npm install/);
    expect(boundary).toMatch(/Never run git commit, git push, gh pr create/);
    expect(boundary).toMatch(/never open or comment on a pull request/);
  });

  it('loads no module and never reads the clock', () => {
    expect(source).not.toMatch(/\bimport\s*[({\w*]|\brequire\s*\(/);
    expect(body).not.toMatch(/Date\.now|Math\.random|new Date\(\s*\)/);
  });
});
