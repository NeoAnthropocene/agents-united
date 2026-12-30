import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

// A host the router no longer offers: an old user config that still names it keeps working, and asking for it is refused in plain words.
// Nothing here starts a host: statuses are replayed and every run is a dry run or a plan.

const DIR = path.resolve('registry/skills/host-agent-router');
const SCRIPT = path.join(DIR, 'scripts', 'router.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'assets', 'config.default.json'), 'utf8')) as { priority: string[]; hosts: Record<string, unknown> };
const ORDER = ['antigravity', 'codex', 'copilot', 'claude'];
const SENTENCE = 'Cline is no longer supported by this project, so the "cline" entry in your host-agent-router config is ignored';
const ONLY = `Cline is no longer supported by this project, and the priority in your host-agent-router config lists no other host: add one or more of ${ORDER.join(', ')}`;

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'har-retired-'));
  dirs.push(d);
  return d;
}

function run(args: string[], user?: unknown, replay = 'statuses'): { status: number | null; stdout: string; stderr: string } {
  const home = tmp();
  const config = path.join(home, 'config.json');
  if (user !== undefined) fs.writeFileSync(config, JSON.stringify(user));
  const statuses = path.join(home, 'statuses.json');
  const ready = { installed: true, logged_in: true, usage: null };
  fs.writeFileSync(statuses, JSON.stringify(Object.fromEntries(['cline', ...ORDER].map(h => [h, { local: ready }]))));
  const r = spawnSync(process.execPath, [SCRIPT, ...args, '--here', 'local', ...(replay === 'statuses' ? ['--statuses-file', statuses] : [])], {
    encoding: 'utf8',
    cwd: home,
    env: { ...process.env, HOME: home, USERPROFILE: home, HOST_AGENT_ROUTER_CONFIG: config, HOST_AGENT_ROUTER_DEPTH: '' },
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
const hostsOf = (stdout: string): string[] => (JSON.parse(stdout) as { candidates: Array<{ host: string }> }).candidates.map(c => c.host);

describe('the default order', () => {
  it('is Antigravity, Codex, Copilot, Claude, with a config entry for each and no other', () => {
    expect(CFG.priority).toEqual(ORDER);
    expect(Object.keys(CFG.hosts).sort()).toEqual([...ORDER].sort());
    const r = run(['plan', '--tier', 'simple']);
    expect([r.status, r.stderr]).toEqual([0, '']);
    expect(hostsOf(r.stdout)).toEqual(ORDER);
  });
});

describe('a user config that still names cline', () => {
  const old = {
    priority: ['cline', 'codex', 'claude'],
    hosts: { cline: { provider: 'cline-pass', tiers: { medium: { model: 'cline-pass/glm-5.3' } } } },
  };

  it('is ignored there, said in one sentence on stderr, and the rest of the config still counts', () => {
    const r = run(['plan', '--tier', 'medium'], old);
    expect(r.status).toBe(0);
    expect(hostsOf(r.stdout)).toEqual(['codex', 'claude']);
    expect(r.stderr).toBe(`${SENTENCE}.\n`);
  });

  it.each([
    ['only in priority', { priority: ['claude', 'cline'] }, ['claude']],
    ['only under hosts', { hosts: { cline: { tiers: { simple: { model: 'x' } } } } }, ORDER],
  ])('is ignored when it is %s', (_where, user, hosts) => {
    const r = run(['plan', '--tier', 'simple'], user);
    expect([r.status, r.stderr]).toEqual([0, `${SENTENCE}.\n`]);
    expect(hostsOf(r.stdout)).toEqual(hosts);
  });

  it.each([
    ['plan', ['--tier', 'simple']],
    ['status', []],
    ['run', ['--tier', 'simple', '--prompt', 'x', '--dry-run']],
    ['run', ['--tier', 'simple', '--prompt', 'x']],
    ['models', []],
    ['machine', []],
  ])('%s %j stops with a usage error when cline was the only host in priority: no other account is picked', (command, extra) => {
    const r = run([command, ...extra], { priority: ['cline'] }, command === 'models' || command === 'machine' ? 'no-statuses' : 'statuses');
    expect([r.status, r.stdout]).toEqual([64, '']);
    expect(r.stderr).toBe(`${ONLY}\n`);
  });

  it('keeps refusing a host it does not know', () => {
    const r = run(['plan'], { priority: ['cline', 'nope'] });
    expect(r.status).toBe(64);
    expect(r.stderr).toContain('priority lists an unknown host: nope');
  });
});

describe('an explicit request for Cline', () => {
  it.each([
    ['plan', '--host'],
    ['status', '--host'],
    ['run', '--host'],
    ['run', '--pin-host'],
  ])('%s %s cline is refused with the hosts that exist, and nothing runs', (command, flag) => {
    const extra = command === 'run' ? ['--tier', 'simple', '--prompt', 'x', '--dry-run'] : [];
    const r = run([command, flag, 'cline', ...extra]);
    expect([r.status, r.stdout]).toEqual([64, '']);
    expect(r.stderr).toBe(`${flag} cline: Cline is no longer supported by this project; the hosts are ${ORDER.join(', ')}\n`);
  });
});
