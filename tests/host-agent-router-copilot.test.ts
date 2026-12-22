import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

/**
 * Skill 1.4.0 (2026-11-30): the host `copilot` (GitHub Copilot CLI 1.0.117). Offline: pure functions, replayed statuses and a FAKE `copilot`
 * (a tiny npm-shaped package on PATH) stand in for the CLI; no model is started and no real CLI is run.
 *
 * What was seen on the real CLI: `copilot --version` ("GitHub Copilot CLI 1.0.117.") and the signed-out error ("Error: No authentication
 * information found.", exit 1). Everything else about the answer stream is SYNTHETIC here: the final-answer event of `--output-format json`
 * has not been captured, so the fixtures below are invented in the shapes the parser tolerates and must be corrected after a live run.
 */

const DIR = path.resolve('registry/skills/host-agent-router');
const SCRIPT = path.join(DIR, 'scripts', 'router.mjs');
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'assets', 'config.default.json'), 'utf8')) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const FIX = path.resolve('tests/fixtures/host-agent-router');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const lib = async (): Promise<Record<string, Any>> => (await import(pathToFileURL(SCRIPT).href)) as Record<string, Any>;

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});
const tmp = (): string => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'har-copilot-'));
  dirs.push(d);
  return d;
};

const doc = (f: string): string => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');
const COPILOT = CFG.hosts.copilot as Any;

// ------------------------------------------------------------------------------------------------ the config

describe('config: the copilot host and the priority', () => {
  it('puts copilot after codex and before claude, as one config value', () => {
    expect(CFG.priority).toEqual(['cline', 'antigravity', 'codex', 'copilot', 'claude']);
  });

  it('names the tiers as Copilot Fusion tiers, no specific model: simple Standard; medium High then Standard; high Max then High, never Standard', () => {
    const models = (t: string): string[] => COPILOT.tiers[t].models.map((m: Any) => m.model);
    expect(models('simple')).toEqual(['fusion-standard']);
    expect(models('medium')).toEqual(['fusion-high', 'fusion-standard']);
    expect(models('high')).toEqual(['fusion-max', 'fusion-high']);
    expect(models('high')).not.toContain('fusion-standard');
    expect(COPILOT.tiers.simple.models.map((m: Any) => m.label)).toEqual(['Copilot Fusion Standard']);
    expect(COPILOT.tiers.medium.models.map((m: Any) => m.label)).toEqual(['Copilot Fusion High', 'Copilot Fusion Standard']);
    expect(COPILOT.tiers.high.models.map((m: Any) => m.label)).toEqual(['Copilot Fusion Max', 'Copilot Fusion High']);
    // the ids are the router's own (an entry called `fusion` twice would be one model to the pool); the CLI gets --model fusion --fusion-tier <tier>
    expect(JSON.stringify(COPILOT)).not.toMatch(/claude-|gemini-|gpt-|"auto"/);
  });

  it('takes its effort as a flag: a plain-value map with extra -> xhigh, like Codex', () => {
    const want = { low: 'low', medium: 'medium', high: 'high', extra: 'xhigh', xhigh: 'xhigh', max: 'max' };
    for (const t of ['simple', 'medium', 'high']) for (const m of COPILOT.tiers[t].models) expect(m.efforts, `${t} ${m.model}`).toEqual(want);
    expect(COPILOT.effortInModel).toBeUndefined();
    expect(COPILOT.pool).toBeUndefined();
  });

  it('strict sandbox for edit runs by default; the shipped config validates', async () => {
    const { validateConfig } = await lib();
    expect(COPILOT.requireSandboxForEdit).toBe(true);
    expect(validateConfig(CFG)).toEqual([]);
  });

  it('shipped default allow list and deny list are untouched', () => {
    expect(CFG.workerCommands.allow).toEqual(['npm test', 'node --test', 'git status', 'git diff', 'git log']);
    expect(CFG.workerCommands.deny).toEqual(['git push', 'git commit', 'git reset --hard', 'git clean', 'git rebase', 'git merge', 'git cherry-pick', 'sudo', 'npm publish']);
  });

  it('HOSTS lists copilot and the config check refuses per-host keys that only copilot reads', async () => {
    const { HOSTS, validateConfig, mergeConfig } = await lib();
    expect(HOSTS).toEqual(['cline', 'antigravity', 'codex', 'copilot', 'claude']);
    const bad = (over: Any): string[] => validateConfig(mergeConfig(CFG, over));
    expect(bad({ hosts: { copilot: { workerCommands: { allow: ['git status'], deny: ['sudo'] }, requireSandboxForEdit: false } } })).toEqual([]);
    expect(bad({ hosts: { cline: { workerCommands: { allow: ['git status'] } } } }).join('\n')).toMatch(/cline: workerCommands per host is read for copilot only/);
    expect(bad({ hosts: { codex: { requireSandboxForEdit: false } } }).join('\n')).toMatch(/codex: requireSandboxForEdit is read for copilot only/);
    expect(bad({ hosts: { copilot: { requireSandboxForEdit: 'no' } } }).join('\n')).toMatch(/requireSandboxForEdit must be true or false/);
    expect(bad({ hosts: { copilot: { workerCommands: { allow: ['git status; rm -rf x'] } } } }).join('\n')).toMatch(/hosts\.copilot\.workerCommands\.allow/);
    expect(bad({ hosts: { copilot: { workerCommands: { permit: [] } } } }).join('\n')).toMatch(/workerCommands\.permit is not read/);
  });
});

// ------------------------------------------------------------------------------------------------ buildSpec

const COPILOT_PINS = {
  COPILOT_ALLOW_ALL: 'false', COPILOT_ASSISTED_APPROVAL: 'false', COPILOT_PLAN_THEN_AUTOPILOT: 'false',
  GITHUB_COPILOT_PROMPT_MODE_REPO_HOOKS: 'false', GITHUB_COPILOT_PROMPT_MODE_EXTENSIONS: 'false', GITHUB_COPILOT_PROMPT_MODE_WORKSPACE_MCP: 'false',
};
const FORBIDDEN = /^--(?:allow-all(?:-tools|-paths|-urls)?|yolo|autopilot|trust-folder|share(?:-gist)?|assisted-approval|add-dir|no-sandbox)(?:=|$)/;
const entry = (model = 'claude-sonnet-5.5', effort = 'medium'): Any => ({ model, effort });
const BRIEF = 'FIND THE BUG IN src/a.mjs';

async function spec(access: string, extra: Any = {}, cfg: Any = CFG, cwd: string | undefined = 'C:/work', t: Any = entry()): Promise<Any> {
  const { buildSpec } = await lib();
  return buildSpec(cfg, 'copilot', t, BRIEF, access, cwd, 'medium', extra);
}

const COMMON = ['--model=claude-sonnet-5.5', '--effort=medium', '--output-format', 'json', '--no-ask-user', '--no-auto-update', '--disable-builtin-mcps', '--disable-mcp-server=computer-use', '--disable-client-telemetry', '--sync-session=off', '--no-color', '--usage-output-file', '<usage-file>'];

describe('buildSpec: the command line of a copilot run', () => {
  it('read-only: exact arguments, the three read tools only, a second lock, no sandbox flag', async () => {
    const s = await spec('read-only');
    expect(s.args).toEqual(['-C', 'C:/work', ...COMMON, '--available-tools=view,glob,grep', '--deny-tool=write', '--deny-tool=shell', '--deny-tool=memory', '--disallow-temp-dir']);
    expect(s.args).not.toContain('--sandbox');
    expect(s.notes).toBeUndefined();
  });

  it('edit with the default lists: exact arguments, the allow line copilot cannot grant is left out and noted', async () => {
    const s = await spec('edit');
    expect(s.args).toEqual([
      '-C', 'C:/work', ...COMMON,
      '--excluded-tools=task,web_fetch,skill,ask_user', '--allow-tool=write', '--deny-tool=write(.git/**)', '--deny-tool=write(.git)', '--deny-tool=memory',
      '--allow-tool=shell(npm test)', '--allow-tool=shell(git status)', '--allow-tool=shell(git diff)', '--allow-tool=shell(git log)',
      '--deny-tool=shell(git push)', '--deny-tool=shell(git commit)', '--deny-tool=shell(git reset)', '--deny-tool=shell(git clean)', '--deny-tool=shell(git rebase)', '--deny-tool=shell(git merge)', '--deny-tool=shell(git cherry-pick)', '--deny-tool=shell(sudo)', '--deny-tool=shell(npm publish)',
      '--sandbox',
    ]);
    expect(s.notes).toEqual(['default allow line not available on copilot: node --test']);
    expect(s.args.join(' ')).not.toContain('shell(node');
  });

  it('the prompt travels on stdin: the brief and the contract are in stdin, not in the arguments, and there is no -p', async () => {
    for (const access of ['read-only', 'edit']) {
      const s = await spec(access);
      expect(s.stdin).toContain(BRIEF);
      expect(s.stdin.startsWith(`[Routed worker | host-agent-router | tier: medium | access: ${access}]`)).toBe(true);
      expect(s.chars).toBe(s.stdin.length);
      expect(s.args).not.toContain('-p');
      expect(s.args.some((a: string) => a.includes(BRIEF))).toBe(false);
      expect(s.env).toEqual({ HOST_AGENT_ROUTER_DEPTH: '1', ...COPILOT_PINS });
      const { argvTooLong } = await lib();
      expect(argvTooLong({ ...s, stdin: 'x'.repeat(200_000) }, 'windows')).toBeNull(); // stdin: the Windows command line limit does not apply
    }
  });

  it('a Fusion entry runs as --model fusion --fusion-tier <tier>, with no --effort; any other entry keeps --model and --effort', async () => {
    const { copilotFusionTier } = await lib();
    for (const tier of ['standard', 'high', 'max']) {
      const s = await spec('read-only', {}, CFG, 'C:/work', entry(`fusion-${tier}`, 'medium'));
      const i = s.args.indexOf('--model=fusion');
      expect(s.args.slice(i, i + 2), tier).toEqual(['--model=fusion', `--fusion-tier=${tier}`]);
      expect(s.args.some((a: string) => a.startsWith('--effort'))).toBe(false);
      expect(s.args.join(' ')).not.toMatch(/--experimental|--auto-tier/); // never local models, and not the other flag
      expect(s.notes[0]).toMatch(new RegExp(`^Copilot Fusion ${tier}: Copilot picks the model and its effort`));
    }
    expect((await spec('read-only')).args).toContain('--effort=medium');
    expect((await spec('read-only')).args.some((a: string) => a.startsWith('--fusion-tier'))).toBe(false);
    expect(['fusion-standard', 'fusion-high', 'fusion-max'].map(copilotFusionTier)).toEqual(['standard', 'high', 'max']);
    for (const bad of ['fusion', 'fusion-ultra', 'auto', 'claude-haiku-5.5', undefined]) expect(copilotFusionTier(bad), String(bad)).toBeNull();
  });

  it('an edit run on Fusion High or Max says that the edits of a discarded draft are not undone; Standard does not, nor does a read-only run', async () => {
    for (const tier of ['high', 'max']) {
      const s = await spec('edit', {}, CFG, 'C:/work', entry(`fusion-${tier}`, 'medium'));
      expect(s.notes.join('\n'), tier).toMatch(/may use several models per task: the file edits of a draft it discards are not undone, so read `changed`/);
      expect((await spec('read-only', {}, CFG, 'C:/work', entry(`fusion-${tier}`, 'medium'))).notes.join('\n')).not.toMatch(/discards/);
    }
    expect((await spec('edit', {}, CFG, 'C:/work', entry('fusion-standard', 'medium'))).notes.join('\n')).not.toMatch(/discards/);
  });

  it('no -C without a working directory; the effort is the entry\'s own', async () => {
    const s = await spec('read-only', {}, CFG, '', entry('gpt-6.2-astra', 'xhigh'));
    expect(s.args.slice(0, 2)).toEqual(['--model=gpt-6.2-astra', '--effort=xhigh']);
    expect(s.args).not.toContain('-C');
  });

  it('never emits an allow-all, yolo, autopilot, trust, share, assisted-approval or add-dir flag, in any access mode', async () => {
    const callers = [[], ['git status'], ['npm test'], ['git show'], ['node --test'], ['npm test -- x']];
    for (const access of ['read-only', 'edit']) {
      for (const allowCmd of callers) {
        for (const allowPrefixOk of [false, true]) {
          const s = await spec(access, { allowCmd, allowPrefixOk });
          for (const a of s.args) expect(a, `${access} ${a}`).not.toMatch(FORBIDDEN);
          // every allow rule is the write tool or one shell rule: nothing wider
          for (const a of s.args.filter((x: string) => x.startsWith('--allow-tool'))) expect(a).toMatch(/^--allow-tool=(?:write|shell\([\w@./-]+(?: [\w@./-]+)?\))$/);
        }
      }
    }
  });

  it('--sandbox is passed in an edit run and never in a read-only run; the config key can turn it off, nothing else can', async () => {
    const { mergeConfig } = await lib();
    expect((await spec('edit')).args).toContain('--sandbox');
    expect((await spec('read-only')).args).not.toContain('--sandbox');
    const off = mergeConfig(CFG, { hosts: { copilot: { requireSandboxForEdit: false } } });
    expect((await spec('edit', {}, off)).args).not.toContain('--sandbox');
    expect((await spec('read-only', {}, off)).args).not.toContain('--sandbox');
    // the command line has no way to turn it off: no option of `run` names it
    const r = spawnSync(process.execPath, [SCRIPT, 'run', '--tier', 'simple', '--prompt', 'x', '--no-sandbox', '--dry-run'], { encoding: 'utf8' });
    expect(r.status).toBe(64);
  });

  it('attaches a skill and carries the --usage-output-file placeholder in every run', async () => {
    const s = await spec('read-only', { skills: [{ name: 'demo', chars: 4, text: 'SKILL BODY' }] });
    expect(s.stdin).toContain('=== Attached skill: demo ===');
    expect(s.args.slice(s.args.indexOf('--usage-output-file'), s.args.indexOf('--usage-output-file') + 2)).toEqual(['--usage-output-file', '<usage-file>']);
  });
});

// ------------------------------------------------------------------------------------------------ allow and deny lines

describe('shell rules: what Copilot can grant', () => {
  it('classifies a line: one word or listed tool + subcommand is narrow, more words are broad, any other program is not grantable', async () => {
    const { copilotAllowClass } = await lib();
    const table: Array<[string, string, string | null]> = [
      ['ls', 'narrow', 'ls'], ['npm test', 'narrow', 'npm test'], ['git status', 'narrow', 'git status'], ['gh pr', 'narrow', 'gh pr'], ['cargo build', 'narrow', 'cargo build'],
      ['dotnet test', 'narrow', 'dotnet test'], ['go vet', 'narrow', 'go vet'], ['pip install', 'narrow', 'pip install'],
      ['npm test -- x', 'broad', 'npm test'], ['git log --oneline', 'broad', 'git log'], ['pnpm run build --silent', 'broad', 'pnpm run'],
      ['node --test', 'none', null], ['npx vitest run x', 'none', null], ['python -m pytest', 'none', null], ['make test', 'none', null], ['', 'none', null],
      // an option where the subcommand should be: no rule names what runs
      ['git -C x push', 'none', null], ['git --no-pager log', 'none', null], ['npm --prefix x test', 'none', null], ['gh -R a/b pr', 'none', null], ['git -C', 'none', null],
    ];
    for (const [line, kind, rule] of table) expect(copilotAllowClass(line), line).toEqual({ kind, rule });
  });

  it('maps a deny line to its program, or program and first subcommand for the listed tools (a broader deny is fine)', async () => {
    const { copilotDenyRule } = await lib();
    const table: Array<[string, string | null]> = [
      ['sudo', 'sudo'], ['git push', 'git push'], ['git reset --hard', 'git reset'], ['npm publish', 'npm publish'], ['git clean', 'git clean'],
      ['rm -rf x', 'rm'], ['node --test', 'node'], ['docker run x', 'docker'], ['git', 'git'], ['', null],
      ['git -C x push', 'git'], ['npm --prefix x publish', 'npm'], // an option after the tool: the whole program is denied
    ];
    for (const [line, rule] of table) expect(copilotDenyRule(line), line).toBe(rule);
  });

  it('case 1, a default line it cannot grant: left out with a note, and the host still runs', async () => {
    const { copilotAllowPlan } = await lib();
    const r = copilotAllowPlan({ defaults: CFG.workerCommands.allow, caller: [], prefixOk: false });
    expect(r.grant).toEqual(['npm test', 'git status', 'git diff', 'git log']);
    expect(r.notes).toEqual(['default allow line not available on copilot: node --test']);
    expect(r.problem).toBeNull();
    // a broad default is left out too: never granted wider than written without --allow-prefix-ok, and a default is not a requirement
    const broad = copilotAllowPlan({ defaults: ['npm test -- --run'], caller: [], prefixOk: true });
    expect(broad.grant).toEqual([]);
    expect(broad.notes).toEqual(['default allow line not available on copilot: npm test -- --run']);
    expect(broad.problem).toBeNull();
  });

  it('case 2, a line the caller gave: narrow is granted, not grantable is a requirement that fails', async () => {
    const { copilotAllowPlan } = await lib();
    const ok = copilotAllowPlan({ defaults: [], caller: ['git show', 'ls'], prefixOk: false });
    expect(ok.grant).toEqual(['git show', 'ls']);
    expect(ok.notes).toEqual([]);
    expect(ok.problem).toBeNull();
    const none = copilotAllowPlan({ defaults: [], caller: ['node --test'], prefixOk: true });
    expect(none.grant).toEqual([]);
    expect(none.problem).toBe('allow line not grantable on copilot: node --test'); // --allow-prefix-ok does not make it grantable
    const npx = copilotAllowPlan({ defaults: [], caller: ['npx vitest run x'], prefixOk: false });
    expect(npx.problem).toBe('allow line not grantable on copilot: npx vitest run x');
  });

  it('case 2, a line it can only grant more broadly: needs --allow-prefix-ok, and then says so', async () => {
    const { copilotAllowPlan } = await lib();
    const without = copilotAllowPlan({ defaults: [], caller: ['npm test -- x'], prefixOk: false });
    expect(without.grant).toEqual([]);
    expect(without.problem).toMatch(/^allow line not grantable on copilot: npm test -- x \(copilot can only grant shell\(npm test\)/);
    expect(without.problem).toContain('--allow-prefix-ok');
    const withFlag = copilotAllowPlan({ defaults: [], caller: ['npm test -- x'], prefixOk: true });
    expect(withFlag.grant).toEqual(['npm test']);
    expect(withFlag.problem).toBeNull();
    expect(withFlag.notes).toEqual(['allow line granted more broadly than written on copilot: npm test -- x is granted as shell(npm test), which also allows other arguments (--allow-prefix-ok was given)']);
  });

  it('a caller line that is also a default is judged as the caller\'s requirement', async () => {
    const { copilotAllowPlan } = await lib();
    const r = copilotAllowPlan({ defaults: ['node --test', 'npm test'], caller: ['node --test'], prefixOk: false });
    expect(r.problem).toBe('allow line not grantable on copilot: node --test');
    expect(r.notes).toEqual([]);
    expect(r.grant).toEqual(['npm test']);
  });

  it('case 3, a per-host list in the user config: allow replaces the shared allow list for copilot; deny only ADDS to the shared deny list', async () => {
    const { mergeConfig, buildSpec, validateConfig, copilotCommandLists } = await lib();
    const cfg = mergeConfig(CFG, { hosts: { copilot: { workerCommands: { allow: ['git status', 'cargo test'], deny: ['git push', 'docker'] } } } });
    expect(validateConfig(cfg)).toEqual([]);
    // a host-specific deny never replaces the shared one: a user cannot lift `git commit` or `sudo` for copilot by listing one more line
    expect(copilotCommandLists(cfg)).toEqual({ allow: ['git status', 'cargo test'], deny: [...CFG.workerCommands.deny, 'docker'] });
    const s = buildSpec(cfg, 'copilot', entry(), BRIEF, 'edit', 'C:/work', 'medium', {});
    expect(s.args.filter((a: string) => a.startsWith('--allow-tool=shell'))).toEqual(['--allow-tool=shell(git status)', '--allow-tool=shell(cargo test)']);
    expect(s.args.filter((a: string) => a.startsWith('--deny-tool=shell'))).toEqual([
      '--deny-tool=shell(git push)', '--deny-tool=shell(git commit)', '--deny-tool=shell(git reset)', '--deny-tool=shell(git clean)', '--deny-tool=shell(git rebase)', '--deny-tool=shell(git merge)', '--deny-tool=shell(git cherry-pick)', '--deny-tool=shell(sudo)', '--deny-tool=shell(npm publish)', '--deny-tool=shell(docker)',
    ]);
    expect(s.notes).toBeUndefined(); // no node --test in this list: nothing to leave out
    // an allow-only override keeps the shared deny list; the other hosts never read it; a deny-only override leaves allow alone
    const denyOnly = mergeConfig(CFG, { hosts: { copilot: { workerCommands: { deny: ['git push', 'git commit'] } } } });
    expect(copilotCommandLists(denyOnly)).toEqual({ allow: CFG.workerCommands.allow, deny: CFG.workerCommands.deny });
    const half = mergeConfig(CFG, { hosts: { copilot: { workerCommands: { allow: ['git status'] } } } });
    expect(copilotCommandLists(half).deny).toEqual(CFG.workerCommands.deny);
    const claude = buildSpec(cfg, 'claude', { model: 'claude-sonnet-5-5', effort: 'medium' }, BRIEF, 'edit', 'C:/work', 'medium', {});
    expect(claude.args).toContain('Bash(node --test:*)');
    expect(claude.args).toContain('Bash(git push:*)');
  });
});

// ------------------------------------------------------------------------------------------------ plans and the CLI (replayed statuses)

const ST = { installed: true, logged_in: null, usage: null, error: null, notes: [] };
const withCopilot = (): Any => ({ ...JSON.parse(fs.readFileSync(path.join(FIX, 'statuses-1.3.0.json'), 'utf8')), copilot: { windows: { ...ST, host: 'copilot', side: 'windows', version: 'GitHub Copilot CLI 1.0.117.' }, wsl: { installed: false, error: 'binary not found', notes: [] } } });
const replay = (st: Any): string => {
  const f = path.join(tmp(), 'statuses.json');
  fs.writeFileSync(f, JSON.stringify(st));
  return f;
};
const CLEAN_ENV = { ...process.env, HOST_AGENT_ROUTER_DEPTH: '', HOST_AGENT_ROUTER_CONFIG: path.join(os.tmpdir(), 'har-copilot-no-such-config.json') };
interface Out { status: number | null; out: string; json: Any }
const cli = (args: string[], env: Record<string, string> = {}): Out => {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...CLEAN_ENV, ...env } });
  let json: Any = null;
  try { json = JSON.parse(r.stdout); } catch { /* text */ }
  return { status: r.status, out: `${r.stdout}${r.stderr}`, json };
};

describe('plan, status and run --dry-run for copilot', () => {
  it('plan: copilot has no pool and no headroom, so the first model of the tier runs; the others are the alternates', () => {
    const f = replay(withCopilot());
    const want: Record<string, string[]> = {
      simple: ['fusion-standard'], medium: ['fusion-high', 'fusion-standard'], high: ['fusion-max', 'fusion-high'],
    };
    for (const [tier, models] of Object.entries(want)) {
      const r = cli(['plan', '--tier', tier, '--here', 'windows', '--statuses-file', f, '--host', 'copilot']);
      expect(r.status, r.out).toBe(0);
      const c = r.json.candidates[0];
      expect([c.host, c.side, c.model]).toEqual(['copilot', 'windows', models[0]]);
      expect((c.alternates ?? []).map((a: Any) => a.model)).toEqual(models.slice(1));
      expect(c.binding_pct).toBeNull();
      expect(r.json.skipped).toEqual([{ host: 'copilot', side: 'wsl', reason: 'not installed or not runnable (binary not found)' }]);
      expect(r.json.pools).toBeUndefined();
    }
  });

  it('plan: --effort does nothing for a fusion entry, and the plan says so (also for the alternates)', () => {
    const f = replay(withCopilot());
    const r = cli(['plan', '--tier', 'medium', '--effort', 'high', '--here', 'windows', '--statuses-file', f, '--host', 'copilot']);
    expect(r.status, r.out).toBe(0);
    const note = 'copilot: Fusion picks the model and its effort; --effort has no effect on a fusion entry (the effort shown is not used)';
    expect(r.json.candidates[0].effort_note).toBe(note);
    expect(r.json.candidates[0].alternates[0].effort_note).toBe(note);
    const none = cli(['plan', '--tier', 'medium', '--here', 'windows', '--statuses-file', f, '--host', 'copilot']);
    expect(none.json.candidates[0].effort_note).toBe(note);
  });

  it('plan with --effort: the efforts map is a flag (extra -> xhigh), every name the map has is accepted', () => {
    const f = replay(withCopilot());
    const eff = (tier: string, e: string): string => cli(['plan', '--tier', tier, '--effort', e, '--here', 'windows', '--statuses-file', f, '--host', 'copilot']).json.candidates[0].effort;
    expect(eff('simple', 'extra')).toBe('xhigh');
    expect(eff('simple', 'low')).toBe('low');
    expect(eff('medium', 'max')).toBe('max');
    expect(eff('high', 'medium')).toBe('medium');
  });

  it('status: a row for copilot, ready although the login is unknown, with its first model', () => {
    const r = cli(['status', '--tier', 'medium', '--here', 'windows', '--statuses-file', replay(withCopilot()), '--host', 'copilot']);
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/copilot\s+windows\s+ready\s+\?\s+\?\s+fusion-high/);
    expect(r.out).toContain('selected: copilot on windows -> fusion-high (medium)');
  });

  it('--host copilot and --pin-host copilot are accepted; an unknown host lists copilot', () => {
    const f = replay(withCopilot());
    for (const flag of [['--host', 'copilot'], ['--pin-host', 'copilot']]) {
      const r = cli(['run', '--tier', 'simple', '--prompt', 'x', '--dry-run', '--here', 'windows', '--statuses-file', f, '--cwd', tmp(), ...flag]);
      expect(r.status, r.out).toBe(0);
      expect(r.json.would_try.map((t: Any) => t.host)).toEqual(['copilot']);
    }
    expect(cli(['plan', '--host', 'nope', '--here', 'windows', '--statuses-file', f]).out).toContain('--host must be one of cline, antigravity, codex, copilot, claude');
  });

  it('run --dry-run read-only: stdin, no skip for length, no allow rules, no notes', () => {
    const r = cli(['run', '--tier', 'medium', '--prompt', 'x', '--dry-run', '--here', 'windows', '--statuses-file', replay(withCopilot()), '--host', 'copilot', '--cwd', tmp(), '--allow-cmd', 'node --test']);
    expect(r.status, r.out).toBe(0);
    const t = r.json.would_try[0];
    expect(t.prompt_via).toBe('stdin');
    expect(t.skip).toBeUndefined();
    expect(t.args).toContain('--available-tools=view,glob,grep');
    expect(r.json.plan.skipped.filter((s: Any) => s.host === 'copilot' && s.side === 'windows')).toEqual([]); // read-only grants no shell: an allow line is moot
  });

  it('run --dry-run edit, case 1: the default node --test is left out; plan, dry run and notes all say so, and copilot still runs', () => {
    const r = cli(['run', '--tier', 'medium', '--prompt', 'x', '--access', 'edit', '--dry-run', '--here', 'windows', '--statuses-file', replay(withCopilot()), '--host', 'copilot', '--cwd', tmp()]);
    expect(r.status, r.out).toBe(0);
    const note = 'default allow line not available on copilot: node --test';
    expect(r.json.plan.candidates[0].allow_notes).toEqual([note]);
    expect(r.json.would_try[0].notes).toContain(note);
    expect(r.json.would_try[0].notes.filter((n: string) => n !== note).every((n: string) => /Fusion/.test(n))).toBe(true); // the other notes are the Fusion ones
    expect(r.json.would_try[0].args).toContain('--sandbox');
    expect(r.json.would_try[0].args).toContain('--allow-tool=shell(npm test)');
    expect(r.json.plan.skipped.filter((s: Any) => s.host === 'copilot' && s.side === 'windows')).toEqual([]);
  });

  it('run --dry-run edit, case 2: --allow-cmd it cannot grant skips copilot (plan and dry run), the next host is the one that runs', () => {
    const f = replay(withCopilot());
    const r = cli(['run', '--tier', 'medium', '--prompt', 'x', '--access', 'edit', '--dry-run', '--here', 'windows', '--statuses-file', f, '--cwd', tmp(), '--allow-cmd', 'node --test']);
    expect(r.status, r.out).toBe(0);
    expect(r.json.plan.skipped).toContainEqual({ host: 'copilot', side: 'windows', reason: 'allow line not grantable on copilot: node --test' });
    expect(r.json.would_try.map((t: Any) => t.host)).not.toContain('copilot');
    expect(r.json.would_try.map((t: Any) => t.host)).toContain('claude');
    // a line only grantable more broadly: skipped without --allow-prefix-ok, granted with it, and the note names what was granted
    const broad = ['run', '--tier', 'medium', '--prompt', 'x', '--access', 'edit', '--dry-run', '--here', 'windows', '--statuses-file', f, '--host', 'copilot', '--cwd', tmp(), '--allow-cmd', 'npm test -- --run'];
    const no = cli(broad);
    expect(no.status).toBe(2);
    expect(no.json.would_try).toEqual([]);
    expect(no.json.plan.skipped[0].reason).toMatch(/^allow line not grantable on copilot: npm test -- --run \(copilot can only grant shell\(npm test\)/);
    const yes = cli([...broad, '--allow-prefix-ok']);
    expect(yes.status, yes.out).toBe(0);
    expect(yes.json.would_try[0].args).toContain('--allow-tool=shell(npm test)');
    expect(yes.json.would_try[0].notes).toContain('allow line granted more broadly than written on copilot: npm test -- --run is granted as shell(npm test), which also allows other arguments (--allow-prefix-ok was given)');
    // an exact narrow line is simply granted
    const narrow = cli(['run', '--tier', 'medium', '--prompt', 'x', '--access', 'edit', '--dry-run', '--here', 'windows', '--statuses-file', f, '--host', 'copilot', '--cwd', tmp(), '--allow-cmd', 'git show']);
    expect(narrow.status, narrow.out).toBe(0);
    expect(narrow.json.would_try[0].args).toContain('--allow-tool=shell(git show)');
  });

  it('buildPlan: the allow check is for copilot edit runs that are given the caller\'s lines, and for nothing else', async () => {
    const { buildPlan } = await lib();
    const st = { copilot: { windows: { ...ST } } };
    const plan = (access: string | undefined, allow?: Any): Any => buildPlan(CFG, 'medium', st, 'windows', undefined, access, undefined, allow);
    expect(plan('edit', { caller: [], prefixOk: false }).candidates).toHaveLength(1);
    expect(plan('edit', { caller: ['node --test'], prefixOk: false }).candidates).toHaveLength(0);
    expect(plan('read-only', { caller: ['node --test'], prefixOk: false }).candidates).toHaveLength(1);
    expect(plan('edit').candidates[0].allow_notes).toBeUndefined(); // no caller info: status/plan do not claim anything about lines
    expect(plan(undefined, { caller: ['node --test'] }).candidates).toHaveLength(1);
  });

  it('copilot is dropped by --require-budget, and a cap says copilot has no budget flag', () => {
    const f = replay(withCopilot());
    const base = ['run', '--tier', 'simple', '--prompt', 'x', '--dry-run', '--here', 'windows', '--statuses-file', f, '--cwd', tmp(), '--max-budget-usd', '5'];
    const cap = cli([...base, '--host', 'copilot']);
    expect(cap.json.would_try[0].budget).toEqual({ usd: 5, applied: false, reason: 'copilot has no budget flag; the run is bounded by --timeout only' });
    const req = cli([...base, '--require-budget']);
    expect(req.json.plan.skipped).toContainEqual({ host: 'copilot', side: 'windows', reason: 'no budget flag (--require-budget)' });
    expect(req.json.would_try.map((t: Any) => t.host)).toEqual(['claude']);
  });
});

// ------------------------------------------------------------------------------------------------ comparison with 1.3.0

describe('the other hosts: plans and classifications compared with 1.3.0', () => {
  it('every tier and effort plan matches the 1.3.0 baseline with the documented Cline and Codex additions', async () => {
    const { buildPlan } = await lib();
    const statuses = JSON.parse(fs.readFileSync(path.join(FIX, 'statuses-1.3.0.json'), 'utf8'));
    const before = JSON.parse(fs.readFileSync(path.join(FIX, 'plans-1.3.0.json'), 'utf8')) as Record<string, Any>;
    expect(Object.keys(before)).toHaveLength(12);
    for (const [key, was] of Object.entries(before)) {
      const [tier, effort] = key.split('+');
      const now = buildPlan(CFG, tier, { ...statuses, copilot: { windows: { ...ST } } }, 'windows', undefined, undefined, effort);
      const strip = (p: Any): Any => JSON.parse(JSON.stringify({ ...p, candidates: p.candidates.filter((c: Any) => c.host !== 'copilot'), skipped: p.skipped.filter((s: Any) => s.host !== 'copilot') }));
      // the exact serialization, key order included: `selected` is whatever buildPlan said (a null there would show), not rebuilt here
      // The ONLY differences from the 1.3.0 plans: Cline `simple` has a fourth entry (Nemotron 3.5 Lightning Free, `nvidia/nemotron-3.5-lightning-free`)
      // and Cline `medium` a fifth (Nemotron 3.5 Super VL (free), `nvidia/nemotron-3.5-super-vl:free`), so the Cline candidate of a `simple` or a `medium`
      // plan (and `selected`, which is that candidate) has one more alternate, last in the tier and with the same effort mapping as the one before it.
      // That entry is marked `free: true` (1.5.0). Codex `high` leads with GPT-6.3 Astra in 1.6.0 and keeps the previous first model as an alternate.
      // 1.7.1: the DeepSeek Flash entry carries its newer name.
      const expected = JSON.parse(JSON.stringify(was).replace(/deepseek-v4\.1-flash-1017/g, 'deepseek-v4.1-flash-1214').replace(/DeepSeek V4\.1 Flash 1017/g, 'DeepSeek V4.1 Flash 1214')) as Any;
      const added: Record<string, [string, string]> = {
        simple: ['nvidia/nemotron-3.5-lightning-free', 'Nemotron 3.5 Lightning Free'],
        medium: ['nvidia/nemotron-3.5-super-vl:free', 'Nemotron 3.5 Super VL (free)'],
      };
      if (added[tier]) {
        let patched = 0;
        for (const c of [expected.selected, ...expected.candidates]) {
          if (c?.host === 'cline' && c.alternates) { const { model: _m, effort, label: _l, ...rest } = c.alternates.at(-1); c.alternates.push({ model: added[tier][0], effort, label: added[tier][1], free: true, ...rest }); patched++; }
        }
        expect(patched, key).toBe(2); // the candidate and `selected`
      }
      if (tier === 'high') {
        for (const candidate of expected.candidates) {
          if (candidate.host !== 'codex') continue;
          const { host: _host, side: _side, alternates, ...firstAlternate } = candidate;
          candidate.model = 'gpt-6.3-astra';
          candidate.label = 'GPT-6.3 Astra';
          candidate.alternates = [firstAlternate, ...alternates];
        }
      }
      // 1.7.0: statuses-1.3.0.json has an unknown Antigravity pool, so Gemini Helium enters directly ahead of Hydrogen (and as Orchestrator (Neon)'s executor);
      // Claude upgrades medium/high to Sonnet 5.6 / Opus 5.6 with the full --effort map (removing effort_note on medium/high).
      const heliumLabel: Record<string, string> = { low: 'Gemini Helium (Low)', medium: 'Gemini Helium (Medium)', high: 'Gemini Helium (High)', extra: 'Gemini Helium (XHigh)' };
      const heliumKey = tier === 'simple'
        ? (effort === 'extra' ? 'xhigh' : effort ?? 'low')
        : tier === 'medium'
          ? (effort === 'extra' ? 'xhigh' : effort ?? 'medium')
          : (effort && effort !== 'extra' ? effort : 'xhigh');
      const heliumEntry = {
        model: `gemini-helium-${heliumKey}`,
        effort: tier === 'high' && !effort ? 'extra' : (effort ?? (tier === 'simple' ? 'low' : 'medium')),
        label: heliumLabel[heliumKey === 'xhigh' ? 'extra' : heliumKey],
      };
      const neonMedExec: Record<string, string> = { low: 'gemini-helium-low', high: 'gemini-helium-high', extra: 'gemini-helium-high' };
      const neonHighExec: Record<string, string> = { low: 'gemini-helium-low', medium: 'gemini-helium-medium', extra: 'gemini-helium-xhigh' };
      const claudeEffortMap: Record<string, string> = { low: 'low', medium: 'medium', high: 'high', extra: 'xhigh', xhigh: 'xhigh', max: 'max' };
      for (const c of expected.candidates) {
        if (c.host === 'antigravity') {
          const pcts = { binding_pct: c.binding_pct, five_hour_pct: c.five_hour_pct, weekly_pct: c.weekly_pct };
          if (tier === 'simple') {
            const { host: _h, side: _s, alternates, ...prevFirst } = c;
            Object.assign(c, heliumEntry);
            c.alternates = [prevFirst, ...alternates];
          } else if (tier === 'medium') {
            c.orchestrator = { ...c.orchestrator, executor: neonMedExec[effort ?? ''] ?? 'gemini-helium-medium' };
            const hydIdx = c.alternates.findIndex((a: Any) => a.model.startsWith('gemini-4-hydrogen-'));
            c.alternates.splice(hydIdx, 0, { ...heliumEntry, ...pcts });
          } else if (tier === 'high') {
            for (const a of c.alternates ?? []) {
              if (a.model === 'gemini-pro-orchestrator-neon') a.orchestrator = { ...a.orchestrator, executor: neonHighExec[effort ?? ''] ?? 'gemini-helium-high' };
            }
            const hydIdx = c.alternates.findIndex((a: Any) => a.model.startsWith('gemini-4-hydrogen-'));
            c.alternates.splice(hydIdx, 0, { ...heliumEntry, ...pcts });
          }
        } else if (c.host === 'claude' && (tier === 'medium' || tier === 'high')) {
          c.model = tier === 'medium' ? 'claude-sonnet-5-6' : 'claude-opus-5-6';
          c.label = tier === 'medium' ? 'Sonnet 5.6' : 'Opus 5.6';
          if (effort) {
            c.effort = claudeEffortMap[effort] ?? effort;
            delete c.effort_note;
          }
        }
      }
      expect(JSON.stringify(strip(now)), key).toBe(JSON.stringify(expected));
      expect(strip(now).selected, key).not.toBeNull();
    }
  });

  it('copilot\'s own wording is classified for copilot only; no other host classifies differently', async () => {
    const { classifyFailure } = await lib();
    const texts: Record<string, string> = {
      denied: 'Error: Permission denied while running the command',
      policy: 'Bypass permissions mode has been disabled by your organization',
      plan: 'Plan: 100% used',
      quota: 'Your monthly quota is gone',
      login: 'Please run /login',
      model: 'Error: the requested model is not available for your account',
    };
    for (const host of ['cline', 'antigravity', 'codex', 'claude', undefined]) {
      for (const [name, text] of Object.entries(texts)) {
        const hostRes = classifyFailure(1, '', text, host);
        const oldRes = classifyFailure(1, '', text); // the three-argument call every other host made in 1.3.0
        expect(hostRes, `${host} ${name}`).toBe(oldRes);
      }
      expect(classifyFailure(1, '', texts.denied, host)).toBeNull();
      expect(classifyFailure(1, '', texts.plan, host)).toBeNull();
      expect(classifyFailure(1, '', texts.quota, host)).toBeNull();
      expect(classifyFailure(1, '', texts.login, host, ) === classifyFailure(1, '', texts.login), host).toBe(true);
    }
    // the shared patterns still classify as they did
    expect(classifyFailure(1, '', "You've hit your session rate limit.", 'cline')).toBe('limit');
    expect(classifyFailure(1, '', 'Please sign in', 'codex')).toBe('auth');
    expect(classifyFailure(124, '', '', 'copilot')).toBe('timeout');
    expect(classifyFailure(127, '', '', 'copilot')).toBe('missing');
    expect(classifyFailure(0, '', 'rate limit', 'copilot')).toBeNull();
  });

  it('judgeRun: only a copilot edit run reads stderr for the sandbox; the other hosts read what they read', async () => {
    const { judgeRun } = await lib();
    const warn = 'Warning: the sandbox is not supported on this host';
    for (const host of ['cline', 'antigravity', 'codex', 'claude']) expect(judgeRun(host, { rc: 0, stdout: 'answer', stderr: warn }, 'edit'), host).toEqual({ ok: true, problem: null });
    expect(judgeRun('copilot', { rc: 0, stdout: 'answer', stderr: warn }, 'read-only')).toEqual({ ok: true, problem: null });
    expect(judgeRun('copilot', { rc: 0, stdout: 'answer', stderr: warn }, 'edit')).toEqual({ ok: false, problem: 'denied', sandbox: true });
  });
});

// ------------------------------------------------------------------------------------------------ failure classes

const fixture = (f: string): string => fs.readFileSync(path.join(FIX, f), 'utf8').replace(/\r\n/g, '\n');

describe('the copilot fixtures hold no real identifier, token, address or home path', () => {
  const files = fs.readdirSync(FIX).filter(f => f.startsWith('copilot-'));

  it('there are fixtures to check', () => {
    expect(files.length).toBeGreaterThanOrEqual(12);
  });

  for (const f of files) {
    it(`${f}: only fake ids, no request id, no token, no home path, no address`, () => {
      const t = fixture(f);
      for (const m of t.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []) expect(m, `${f}: UUID`).toMatch(/^00000000-0000-4000-8000-\d{12}$/);
      expect(t, `${f}: GitHub request id`).not.toMatch(/[0-9A-F]{4}:[0-9A-F]+:[0-9A-F]+:[0-9A-F]+:[0-9A-F]+/);
      expect(t, `${f}: token`).not.toMatch(/gho_|ghu_|ghp_|github_pat_/);
      expect(t, `${f}: home path`).not.toMatch(/[A-Za-z]:\\+Users\\+(?!work)[^\\"\s]+|\/home\/[^/\s"]+|\/Users\/[^/\s"]+/);
      expect(t, `${f}: address`).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      for (const m of t.matchAll(/"(?:apiCallId|model_call_id)":"([^"]*)"/g)) expect(m[1], `${f}: long call id`).toBe('x');
    });
  }

  it('every real capture says in its first line that identifiers were replaced', () => {
    for (const f of files.filter(x => /^copilot-run-.*\.jsonl$/.test(x))) expect(fixture(f).split('\n')[0], f).toMatch(/"type":"fixture.note","note":"captured 2026-11-30 from Copilot CLI 1\.0\.117; every identifier .* replaced with a fake constant/);
  });
});

describe('the argument length is checked also when the prompt travels on stdin', () => {
  it('a stdin spec whose own arguments are too long is skipped with a reason that is about the arguments, not the brief', async () => {
    const { argvTooLong, buildSpec } = await lib();
    const huge = buildSpec(CFG, 'copilot', { model: 'm'.repeat(40_000), effort: 'medium' }, 'short brief', 'read-only', 'C:/work', 'simple', {});
    const win = argvTooLong(huge, 'windows');
    expect(win).toMatch(/^the arguments \(without the prompt, which travels on stdin\) would be \d+ characters, too long for this host on windows \(limit about 30000\)/);
    expect(win).not.toMatch(/skills|brief/);
    expect(argvTooLong(huge, 'wsl')).toBeNull(); // 40,000 characters in one argument is under the Linux limit of one argument
    const linux = buildSpec(CFG, 'copilot', { model: 'm'.repeat(130_000), effort: 'medium' }, 'short brief', 'read-only', '/work', 'simple', {});
    expect(argvTooLong(linux, 'wsl')).toMatch(/limit about 120000/);
    // a long allow list does the same on Windows
    const manyLines = Array.from({ length: 2000 }, (_, i) => `git sub${i}x`);
    const long = buildSpec(CFG, 'copilot', entry(), 'short brief', 'edit', 'C:/work', 'medium', { allowCmd: manyLines });
    expect(argvTooLong(long, 'windows')).toMatch(/^the arguments/);
  });

  it('the other hosts are not affected for any realistic input; a prompt on argv is still judged as before', async () => {
    const { argvTooLong, buildSpec } = await lib();
    const allow = ['npm test', 'node --test', 'git status', 'git diff', 'git log', 'node node_modules/vitest/vitest.mjs run tests/x.test.ts --configLoader runner'];
    for (const [host, t] of [['claude', { model: 'claude-sonnet-5-5', effort: 'medium' }], ['codex', { model: 'gpt-6.2-sol', effort: 'medium' }], ['copilot', entry()]] as Array<[string, Any]>) {
      for (const access of ['read-only', 'edit']) {
        const s = buildSpec(CFG, host, t, 'x'.repeat(200_000), access, 'C:/work/some/where', 'medium', { allowCmd: allow });
        for (const side of ['windows', 'wsl', 'local']) expect(argvTooLong(s, side), `${host} ${access} ${side}`).toBeNull();
      }
    }
    const cline = buildSpec(CFG, 'cline', { model: 'cline-pass/glm-5.3', effort: 'medium' }, 'x'.repeat(31_000), 'read-only', 'C:/work', 'medium', {});
    expect(argvTooLong(cline, 'windows')).toMatch(/^the command line would be \d+ characters, too long for this host on windows \(limit about 30000\): attach fewer or smaller skills, or shorten the brief$/);
    expect(argvTooLong(cline, 'wsl')).toBeNull();
  });
});

describe('copilot failure classes', () => {
  const classify = async (rc: number, text: string, err = ''): Promise<string | null> => (await lib()).classifyFailure(rc, text, err, 'copilot');

  it('model: the REAL refusal (captured 2026-11-30, stdout JSONL, exit 1, empty stderr) is classified model from stdout', async () => {
    const refused = fixture('copilot-run-model-refused.jsonl');
    expect(refused).toContain('Execution failed: Model \\"claude-haiku-5.5\\" is not available.');
    expect(await classify(1, refused, '')).toBe('model');
    expect(await classify(1, refused, 'x')).toBe('model');
    expect(await classify(1, 'Execution failed: Model "gpt-9" is not available.', '')).toBe('model');
  });

  it('auth: the text captured live from the signed-out CLI (exit 1) and the login wording', async () => {
    const captured = fs.readFileSync(path.join(FIX, 'copilot-signed-out.err.txt'), 'utf8');
    expect(captured).toContain('Error: No authentication information found.');
    expect(await classify(1, '', captured)).toBe('auth');
    expect(await classify(1, '', 'Error: No authentication information found.')).toBe('auth');
    expect(await classify(1, '', 'You are not logged in. Run /login')).toBe('auth');
  });

  it('model: a Fusion tier the plan lacks, captured on STDERR (exit 1, empty stdout), is classified model so the next entry runs', async () => {
    for (const f of ['copilot-fusion-refused-high.err.txt', 'copilot-fusion-refused-max.err.txt', 'copilot-auto-tier-max-refused.err.txt']) {
      const text = fixture(f);
      expect(text, f).toMatch(/^Failed to initialize session: Error: session construction failed: model resolution leaf failed: Auto preference/);
      expect(await classify(1, '', text), f).toBe('model');
    }
    expect(fixture('copilot-fusion-refused-high.err.txt')).toContain('Auto preference "hydrafusion" is disabled: This tier is not available for the user\'s Copilot plan.');
    expect(fixture('copilot-fusion-refused-max.err.txt')).toContain('Auto preference "hydrafusion-max" is disabled');
    const { classifyFailure } = await lib();
    // another host with this text is not told it was a model refusal by copilot's own pattern
    expect(classifyFailure(1, '', fixture('copilot-fusion-refused-high.err.txt'), 'cline')).toBeNull();
  });

  it('limit: the messages the CLI docs and help print (from the docs, not captured)', async () => {
    for (const t of ["You've hit the rate limit for this model.", "You've hit your session rate limit.", "You've reached your weekly rate limit.", "You've hit your rate limit.", 'Plan: 100% used', 'Premium request quota exhausted']) {
      expect(await classify(1, '', t), t).toBe('limit');
    }
    // a bare word is not a refusal: `quota` and `/login` alone are not matched any more
    for (const t of ['Your quota has run out', 'see the /login command', 'quota']) expect(await classify(1, '', t), t).toBeNull();
  });

  it('judges stderr and the session.error message only: the echoed brief and instructions never classify a failure', async () => {
    const { classifyFailure, copilotFailureText } = await lib();
    const echo = (content: string): string => [
      JSON.stringify({ type: 'user.message', data: { content, transformedContent: content } }),
      JSON.stringify({ type: 'instruction.update', data: { content: 'be careful about the rate limit and the quota; run /login' } }),
    ].join('\n');
    const brief = 'Fix the rate limit handling, the quota code, "not logged in" and "No authentication information found" and a "Permission denied" case';
    expect(classifyFailure(1, echo(brief), '', 'copilot')).toBeNull(); // rc 1, nothing said by the CLI: not limit, not auth, not denied
    expect(classifyFailure(1, `${echo(brief)}\n${JSON.stringify({ type: 'session.error', data: { message: 'Execution failed: Model "x" is not available.' } })}`, '', 'copilot')).toBe('model');
    expect(classifyFailure(1, echo(brief), "You've hit your session rate limit.", 'copilot')).toBe('limit');
    expect(classifyFailure(1, `${echo(brief)}\n${JSON.stringify({ type: 'session.error', data: { message: "You've hit your rate limit." } })}`, '', 'copilot')).toBe('limit');
    // another host's stdout is still read whole, as it always was
    expect(classifyFailure(1, echo(brief), '', 'cline')).toBe('limit');
    expect(copilotFailureText(`${echo('secret words')}\nplain line\n{broken`, 'ERR')).toBe('ERR\nplain line'); // a line that starts with { and does not parse is dropped
  });

  it('a truncated JSONL line (one that starts with { but does not parse) is discarded: never classified, never a reason', async () => {
    const { classifyFailure, copilotFailureText, copilotRefusalReason } = await lib();
    const truncated = '{"type":"user.message","data":{"content":"review rate limit handling"}'; // the closing brace is missing
    expect(copilotFailureText(truncated, '')).toBe('');
    expect(copilotFailureText(`${truncated}\nplain line`, 'ERR')).toBe('ERR\nplain line');
    expect(classifyFailure(1, truncated, '', 'copilot')).toBeNull(); // not limit
    expect(classifyFailure(1, `{"type":"user.message","data":{"content":"Model \\"x\\" is not available. No authentication information found. Permission denied`, '', 'copilot')).toBeNull();
    expect(copilotRefusalReason({ stdout: truncated, stderr: '' })).toBe('copilot refused the model');
    // the other hosts keep reading their stdout whole
    expect(classifyFailure(1, truncated, '', 'cline')).toBe('limit');
  });

  it('an exit-0 stream of recognized events with no assistant text is empty; plain text and a real answer are not', async () => {
    const { judgeRun, copilotHasEvents } = await lib();
    const ev = JSON.stringify({ type: 'user.message', data: { content: 'review rate limit handling' } });
    expect(copilotHasEvents(ev)).toBe(true);
    expect(copilotHasEvents('RAW PLAIN ANSWER\n{broken')).toBe(false);
    expect(copilotHasEvents('{"nottype":1}')).toBe(false);
    expect(judgeRun('copilot', { rc: 0, stdout: ev, stderr: '' }, 'read-only')).toEqual({ ok: false, problem: 'empty' });
    expect(judgeRun('copilot', { rc: 0, stdout: `${ev}\n${JSON.stringify({ type: 'result', exitCode: 0 })}`, stderr: '' }, 'read-only')).toEqual({ ok: false, problem: 'empty' });
    expect(judgeRun('copilot', { rc: 0, stdout: 'RAW PLAIN ANSWER', stderr: '' }, 'read-only')).toEqual({ ok: true, problem: null });
    expect(judgeRun('copilot', { rc: 0, stdout: fixture('copilot-run-ok.jsonl'), stderr: '' }, 'read-only')).toEqual({ ok: true, problem: null });
    // another host's stdout is still judged as before
    expect(judgeRun('codex', { rc: 0, stdout: ev, stderr: '' }, 'read-only')).toEqual({ ok: true, problem: null });
  });

  it('copilotRefusalReason prints only the stderr line or the session.error message, capped, never a raw JSONL line', async () => {
    const { copilotRefusalReason } = await lib();
    const err = fixture('copilot-fusion-refused-high.err.txt');
    expect(copilotRefusalReason({ stdout: '', stderr: err })).toBe('Auto preference "hydrafusion" is disabled: This tier is not available for the user\'s Copilot plan.');
    expect(copilotRefusalReason({ stdout: fixture('copilot-run-model-refused.jsonl'), stderr: '' })).toBe('Model "claude-haiku-5.5" is not available.');
    const long = JSON.stringify({ type: 'session.error', data: { message: `Model "${'m'.repeat(400)}" is not available.` } });
    expect(copilotRefusalReason({ stdout: long, stderr: '' }).length).toBeLessThanOrEqual(200);
    const echoed = JSON.stringify({ type: 'user.message', data: { content: 'Model "x" is not available.' } });
    expect(copilotRefusalReason({ stdout: echoed, stderr: '' })).toBe('copilot refused the model');
    expect(copilotRefusalReason({ stdout: '{"type":"session.error","data":{"message":"Model \\"y\\" is not available."', stderr: '' })).toBe('copilot refused the model'); // a broken JSONL line is not echoed
  });

  it('denied: a refused permission, the policy messages and the unavailable sandbox (from the docs, not captured)', async () => {
    for (const t of ['Permission denied', 'Copilot CLI is disabled by policy', 'Bypass permissions mode has been disabled by your administrator', 'sandbox is unavailable on this host', 'the sandbox is not supported here (E_NOTIMPL)', 'unsupported host for the sandbox']) {
      expect(await classify(1, '', t), t).toBe('denied');
    }
  });

  it('model: a generic unknown or unsupported model wording (from the docs, not captured)', async () => {
    for (const t of ['unknown model claude-haiku-9', 'Error: model "gpt-9" is not available', 'The model gpt-9 was not found', 'unsupported model: x', 'invalid model name']) {
      expect(await classify(1, '', t), t).toBe('model');
    }
  });

  it('an unrecognised failure is a real task failure; success is none', async () => {
    expect(await classify(1, '', 'something odd happened')).toBeNull();
    expect(await classify(0, '', "You've hit your rate limit.")).toBeNull();
  });
});

// ------------------------------------------------------------------------------------------------ the answer stream (SYNTHETIC)

describe('parseCopilotJson: the real shape first, a tolerant fallback after it, isolated so it can be corrected', () => {
  const jsonl = (...o: Any[]): string => `${o.map(x => JSON.stringify(x)).join('\n')}\n`;

  it('REAL stream (captured 2026-11-30, 1.0.117): the answer is the final_answer assistant.message, with the model that answered', async () => {
    const { parseCopilotJson } = await lib();
    const ok = fixture('copilot-run-ok.jsonl');
    expect(ok).toContain('"phase":"final_answer"');
    expect(ok).toContain('"type":"result","timestamp"');
    expect(parseCopilotJson(ok)).toEqual({ text: 'ok', model: 'mai-code-2-flash', resolved: { chosen_model: 'mai-code-2-flash', candidate_models: ['mai-code-2-flash'] } }); // no no_final_answer: it has the final_answer phase
    // the prompt arrived on stdin as the user.message (no -p), and is never taken for the answer
    expect(ok).toContain('"type":"user.message"');
  });

  it('REAL --auto-tier run (captured 2026-11-30): the resolved event names the tier, the chosen model and the candidates', async () => {
    const { parseCopilotJson } = await lib();
    const got = parseCopilotJson(fixture('copilot-run-auto-tier.jsonl'));
    expect(got).toEqual({ text: 'ok', model: 'mai-code-2-flash', resolved: { chosen_model: 'mai-code-2-flash', candidate_models: ['mai-code-2-flash'], auto_tier: 'intelligence' } });
  });

  it('REAL refused-model stream has no answer: the raw stdout is kept', async () => {
    const { parseCopilotJson } = await lib();
    expect(parseCopilotJson(fixture('copilot-run-model-refused.jsonl'))).toBeNull();
  });

  it('prefers the final_answer message over a later commentary one, skips ephemeral lines, and else takes the last assistant.message', async () => {
    const { parseCopilotJson } = await lib();
    const m = (content: string, phase?: string, extra: Any = {}): Any => ({ type: 'assistant.message', data: { model: 'm1', content, ...(phase ? { phase } : {}) }, ...extra });
    expect(parseCopilotJson(jsonl(m('draft'), m('FINAL', 'final_answer'), m('later note', 'commentary')))).toEqual({ text: 'FINAL', model: 'm1' });
    expect(parseCopilotJson(jsonl({ type: 'session.auto_mode_resolved', data: { chosenModel: 'c1', candidateModels: ['c1', 'c2'] } }, m('A', 'final_answer')))).toEqual({ text: 'A', model: 'm1', resolved: { chosen_model: 'c1', candidate_models: ['c1', 'c2'] } });
    expect(parseCopilotJson(jsonl(m('one'), m('two')))).toEqual({ text: 'two', model: 'm1', no_final_answer: true });
    expect(parseCopilotJson(jsonl(m('REAL', 'final_answer'), m('NOISE', 'final_answer', { ephemeral: true })))).toEqual({ text: 'REAL', model: 'm1' });
    expect(parseCopilotJson(jsonl({ type: 'assistant.message', data: { content: 'no model' } }))).toEqual({ text: 'no model', model: null, no_final_answer: true });
  });

  it('falls back to other shapes a final line might take if the real event is absent (synthetic)', async () => {
    const { parseCopilotJson } = await lib();
    expect(parseCopilotJson(jsonl({ type: 'result', result: 'R1' }))).toEqual({ text: 'R1', model: null, no_final_answer: true });
    expect(parseCopilotJson(jsonl({ type: 'assistant', content: 'C1' }))).toEqual({ text: 'C1', model: null, no_final_answer: true });
    expect(parseCopilotJson(jsonl({ type: 'message', message: { content: 'M1' } }))).toEqual({ text: 'M1', model: null, no_final_answer: true });
    expect(parseCopilotJson(`not json\n${jsonl({ type: 'assistant.thing', text: 'T1' })}{"broken":`)).toEqual({ text: 'T1', model: null, no_final_answer: true });
    expect(parseCopilotJson(jsonl({ type: 'user.message', data: { content: 'THE BRIEF' } }, { type: 'assistant.message_delta', data: { deltaContent: 'par' } }, { type: 'tool.execution_complete', data: { result: { content: 'TOOL' } } }))).toBeNull();
  });

  it('returns null when no line carries assistant text, so the caller keeps the raw stdout', async () => {
    const { parseCopilotJson } = await lib();
    expect(parseCopilotJson('')).toBeNull();
    expect(parseCopilotJson('plain text answer')).toBeNull();
    expect(parseCopilotJson(jsonl({ type: 'user.message', data: { content: 'x' } }, { type: 'assistant.message', data: {} }, { type: 'assistant.message', data: { content: '   ' } }))).toBeNull();
  });
});

describe('parseCopilotUsage: the --usage-output-file JSON (shape from `copilot help billing`)', () => {
  it('REAL usage file (captured 2026-11-30): 25796000 nano AIU is 0.025796 credits, one premium request, keyed by the real model', async () => {
    const { parseCopilotUsage } = await lib();
    expect(parseCopilotUsage(fixture('copilot-usage.json'))).toEqual({ ai_credits: 0.025796, premium_requests: 1, models: ['mai-code-2-flash'] });
  });

  it('turns totalNanoAiu into AI credits and keeps the premium requests and the model names', async () => {
    const { parseCopilotUsage } = await lib();
    const text = JSON.stringify({ totalNanoAiu: 1_500_000_000, totalPremiumRequestCost: 0.33, modelMetrics: { 'claude-haiku-5.5': { inputTokens: 10 } }, agentMetrics: {} });
    expect(parseCopilotUsage(text)).toEqual({ ai_credits: 1.5, premium_requests: 0.33, models: ['claude-haiku-5.5'] });
    expect(parseCopilotUsage(JSON.stringify({ totalNanoAiu: 123 }))).toEqual({ ai_credits: 0.000000123 });
    expect(parseCopilotUsage(JSON.stringify({ totalNanoAiu: 0, totalPremiumRequestCost: 0 }))).toEqual({ ai_credits: 0, premium_requests: 0 });
  });

  it('is null for a file that is not that', async () => {
    const { parseCopilotUsage } = await lib();
    for (const t of ['', 'x', '[]', '{}', JSON.stringify({ other: 1 }), JSON.stringify({ totalNanoAiu: null })]) expect(parseCopilotUsage(t), t).toBeNull();
  });
});

// ------------------------------------------------------------------------------------------------ a fake copilot on PATH

/**
 * A fake npm install of @github/copilot: `<dir>/copilot` (sh) and `<dir>/copilot.cmd`, beside `node_modules/@github/copilot/{package.json,npm-loader.js}`.
 * The router starts it the way it starts the real one (node plus the package entry on Windows). Behaviour by FAKE_COPILOT_MODE; every call is
 * logged as one JSON line to FAKE_COPILOT_LOG. The output shapes are SYNTHETIC.
 */
function fakeCopilot(): { dir: string; log: string; env: (mode: string, extra?: Record<string, string>) => Record<string, string>; calls: () => Any[] } {
  const dir = tmp();
  const pkg = path.join(dir, 'node_modules', '@github', 'copilot');
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: '@github/copilot', version: '1.0.117', bin: { copilot: 'npm-loader.js' } }));
  fs.writeFileSync(path.join(pkg, 'npm-loader.js'), `
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('GitHub Copilot CLI 1.0.117.'); console.log("Run 'copilot update' to check for updates."); process.exit(0); }
const stdin = fs.readFileSync(0, 'utf8');
const at = args.indexOf('--usage-output-file');
const usageFile = at >= 0 ? args[at + 1] : null;
const opt = name => { const eq = args.find(a => a.startsWith(name + '=')); if (eq) return eq.slice(name.length + 1); const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const model = opt('--model');
const envSeen = Object.fromEntries(['COPILOT_ALLOW_ALL', 'COPILOT_ASSISTED_APPROVAL', 'COPILOT_PLAN_THEN_AUTOPILOT', 'GITHUB_COPILOT_PROMPT_MODE_REPO_HOOKS', 'GITHUB_COPILOT_PROMPT_MODE_EXTENSIONS', 'GITHUB_COPILOT_PROMPT_MODE_WORKSPACE_MCP'].map(k => [k, process.env[k] ?? null]));
if (process.env.FAKE_COPILOT_LOG) fs.appendFileSync(process.env.FAKE_COPILOT_LOG, JSON.stringify({ args, stdin, usageFile, cwd: process.cwd(), env: envSeen }) + '\\n');
const mode = process.env.FAKE_COPILOT_MODE || 'ok';
const line = o => console.log(JSON.stringify(o));
if (mode === 'auth') { console.error('Error: No authentication information found.\\n\\nCopilot can be authenticated with GitHub using an OAuth Token or a Fine-Grained Personal Access Token.'); process.exit(1); }
if (mode === 'limit') { console.error("You've hit your session rate limit."); process.exit(1); }
const tier = opt('--fusion-tier');
// Replay: FAKE_COPILOT_REPLAY maps a Fusion tier to { stdout, stderr, usage, exit } fixture files, played back as they are.
if (mode === 'replay') {
  const r = JSON.parse(process.env.FAKE_COPILOT_REPLAY)[tier];
  if (!r) { console.error('fake copilot: no replay for tier ' + tier); process.exit(99); }
  if (r.stdout) process.stdout.write(fs.readFileSync(r.stdout, 'utf8'));
  if (r.stderr) process.stderr.write(fs.readFileSync(r.stderr, 'utf8'));
  if (r.usage && usageFile) fs.writeFileSync(usageFile, fs.readFileSync(r.usage, 'utf8'));
  process.exit(r.exit);
}
// This machine's Free plan (captured 2026-11-30): Standard only. High and Max are refused before any model, on STDERR, exit 1, empty stdout.
if (mode === 'free-plan' && tier && tier !== 'standard') {
  console.error('Failed to initialize session: Error: session construction failed: model resolution leaf failed: Auto preference "' + (tier === 'high' ? 'hydrafusion' : 'hydrafusion-' + tier) + '" is disabled: This tier is not available for the user\\'s Copilot plan.; choose an enabled Auto preference or another model');
  process.exit(1);
}
if (mode === 'sandbox-warn') { console.error('Warning: the sandbox is unavailable on this host (E_NOTIMPL); sandboxed shell commands will fail'); }
if (mode === 'raw') { console.log('RAW PLAIN ANSWER'); process.exit(0); }
if (mode === 'echo-only') { line({ type: 'user.message', data: { content: 'review rate limit handling' } }); process.exit(0); }
if (mode === 'draft-fail') { line({ type: 'assistant.message', data: { model: 'm', content: 'a discarded draft', phase: 'commentary' } }); process.exit(3); }
if (mode === 'no-phase') { line({ type: 'assistant.message', data: { model: 'm', content: 'LAST TEXT' } }); process.exit(0); }
if (mode === 'edit' && args.includes('--allow-tool=write')) fs.writeFileSync('made-by-fake.txt', 'x');
const real = model === 'fusion' ? 'mai-code-2-flash' : model;
if (usageFile && mode !== 'no-usage') fs.writeFileSync(usageFile, JSON.stringify({ totalNanoAiu: 2500000000, totalPremiumRequestCost: 0.5, modelMetrics: { [real]: {} } }));
line({ type: 'session.start', data: {} });
if (tier) line({ type: 'session.auto_mode_resolved', data: { chosenModel: real, candidateModels: [real], availableModels: [real] } });
line({ type: 'user.message', data: { content: stdin.slice(0, 20) } });
line({ type: 'assistant.message_delta', ephemeral: true, data: { deltaContent: 'FAKE' } });
line({ type: 'assistant.message', data: { model: real, content: 'FAKE FINAL ANSWER', phase: 'final_answer' } });
line({ type: 'result', exitCode: 0, usage: { premiumRequests: 1 } });
`);
  fs.writeFileSync(path.join(dir, 'copilot'), `#!/bin/sh\nexec node "$(dirname "$0")/node_modules/@github/copilot/npm-loader.js" "$@"\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'copilot.cmd'), '@echo off\r\nnode "%~dp0node_modules\\@github\\copilot\\npm-loader.js" %*\r\n');
  const log = path.join(dir, 'calls.jsonl');
  const env = (mode: string, extra: Record<string, string> = {}): Record<string, string> => ({
    PATH: `${dir}${path.delimiter}${process.env.PATH ?? ''}`, FAKE_COPILOT_MODE: mode, FAKE_COPILOT_LOG: log, ...extra,
  });
  const calls = (): Any[] => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
  return { dir, log, env, calls };
}

describe('through a fake copilot: probe, run, usage, failure and fall-through', () => {
  const runArgs = (cwd: string, extra: string[] = []): string[] => ['run', '--tier', 'simple', '--prompt', 'DO THE THING', '--here', 'local', '--host', 'copilot', '--cwd', cwd, ...extra];

  it('resolves the install the way the other npm hosts are resolved and reads its version line', async () => {
    const fake = fakeCopilot();
    const { resolveCmd, versionLineOf, startKind, looksLikeVersion } = await lib();
    const saved = process.env.PATH;
    process.env.PATH = fake.env('ok').PATH;
    try {
      const cmd = resolveCmd('copilot') as string[];
      expect(cmd).not.toBeNull();
      if (process.platform === 'win32') {
        expect(cmd).toHaveLength(2);
        expect(cmd[1]).toBe(path.join(fake.dir, 'node_modules', '@github', 'copilot', 'npm-loader.js'));
        expect(startKind(cmd)).toBe('npm-entry');
      } else expect(cmd).toEqual([path.join(fake.dir, 'copilot')]);
    } finally { process.env.PATH = saved; }
    expect(looksLikeVersion('GitHub Copilot CLI 1.0.117.')).toBe(false); // the shared check is unchanged
    expect(versionLineOf('copilot', "GitHub Copilot CLI 1.0.117.\nRun 'copilot update' to check for updates.")).toBe('GitHub Copilot CLI 1.0.117.');
    expect(versionLineOf('copilot', 'Some other tool 1.2.3.')).toBeUndefined();
    expect(versionLineOf('codex', 'GitHub Copilot CLI 1.0.117.')).toBeUndefined();
    expect(versionLineOf('codex', 'codex-cli 0.172.0')).toBe('codex-cli 0.172.0');
  });

  it('off Windows, a copilot found under a mounted Windows drive (WSL PATH) is not searched, so that side reports the host missing', async () => {
    const { copilotSearchDirs } = await lib();
    const dirs = ['/usr/bin', '/mnt/c/Users/u/AppData/Roaming/npm', '/mnt/d', '/home/u/.nvm/versions/node/v22/bin', '/mnt/wsl/x'];
    expect(copilotSearchDirs(dirs, 'linux')).toEqual(['/usr/bin', '/home/u/.nvm/versions/node/v22/bin', '/mnt/wsl/x']);
    expect(copilotSearchDirs(dirs, 'win32')).toEqual(dirs); // Windows resolution is unchanged
  });

  it('plan (probe on this side): installed, login unknown, the readout note, first model of the tier', () => {
    const fake = fakeCopilot();
    const r = cli(['plan', '--tier', 'simple', '--here', 'local', '--host', 'copilot'], fake.env('ok'));
    expect(r.status, r.out).toBe(0);
    expect(r.json.selected).toMatchObject({ host: 'copilot', side: 'local', model: 'fusion-standard', effort: 'medium' });
    expect(r.json.notes['copilot/local']).toEqual(['Copilot CLI has no non-interactive usage readout (/usage is interactive); headroom unknown (a refused request falls through). Which Fusion tiers and models this account has is learned only from a refusal, which costs nothing']);
    expect(fake.calls()).toEqual([]); // `--version` only: no run was started
  });

  it('the models command: copilot has no offline model list, so a name is unverified; with no install it is not checked', async () => {
    const fake = fakeCopilot();
    const { modelsLocal } = await lib();
    const saved = process.env.PATH;
    try {
      process.env.PATH = fake.env('ok').PATH;
      const plain = 'unverified (Copilot has no offline model list; the account\'s Fusion tiers and models are learned only from a refusal, which costs nothing)';
      expect(await modelsLocal({ models: { copilot: ['fusion-high', 'claude-sonnet-5.5'] } })).toEqual({ copilot: { 'fusion-high': plain, 'claude-sonnet-5.5': plain } });
      process.env.PATH = tmp();
      expect(await modelsLocal({ models: { copilot: ['claude-haiku-5.5'] } })).toEqual({ copilot: { 'claude-haiku-5.5': 'not checked (host not installed on this side)' } });
    } finally { process.env.PATH = saved; }
  });

  it('a read-only run: the brief reaches stdin, the answer is the final assistant text, the run\'s own credits are printed, the usage file is gone', () => {
    const fake = fakeCopilot();
    const cwd = tmp();
    const r = cli(runArgs(cwd), fake.env('ok'));
    expect(r.status, r.out).toBe(0);
    expect(r.json).toMatchObject({ ok: true, access: 'read-only', output: 'FAKE FINAL ANSWER', usage: { ai_credits: 2.5, premium_requests: 0.5, models: ['mai-code-2-flash'] } });
    // ran.model is the model that answered (assistant.message data.model), the entry is named beside it, with the Fusion tier and what Copilot resolved
    expect(r.json.ran).toMatchObject({ model: 'mai-code-2-flash', requested_model: 'fusion-standard', fusion_tier: 'standard', chosen_model: 'mai-code-2-flash', candidate_models: ['mai-code-2-flash'] });
    expect(r.json.notes).toContain('Copilot Fusion standard chose mai-code-2-flash');
    expect(r.json.ran).toMatchObject({ host: 'copilot', side: 'local', effort: 'medium' });
    const [call] = fake.calls();
    expect(call.args.slice(call.args.indexOf('--model=fusion'), call.args.indexOf('--model=fusion') + 2)).toEqual(['--model=fusion', '--fusion-tier=standard']);
    expect(call.args.some((a: string) => a.startsWith('--effort'))).toBe(false);
    expect(call.stdin).toContain('DO THE THING');
    expect(call.stdin.startsWith('[Routed worker | host-agent-router | tier: simple | access: read-only]')).toBe(true);
    expect(call.args).toContain('--available-tools=view,glob,grep');
    expect(call.args).not.toContain('-p');
    expect(call.args).not.toContain('--sandbox');
    expect(call.args[call.args.indexOf('-C') + 1]).toBe(cwd);
    expect(call.usageFile).toMatch(/har-copilot-usage-[0-9a-f]{8}\.json$/);
    expect(fs.existsSync(call.usageFile)).toBe(false);
    for (const a of call.args) expect(a).not.toMatch(FORBIDDEN);
  });

  it('plain stdout that is not JSON is kept as the output; a run with no usage file has no usage', () => {
    const fake = fakeCopilot();
    const raw = cli(runArgs(tmp()), fake.env('raw'));
    expect(raw.json).toMatchObject({ ok: true, output: 'RAW PLAIN ANSWER' });
    expect(raw.json.usage).toBeUndefined();
    const none = cli(runArgs(tmp()), fake.env('no-usage'));
    expect(none.json.ok).toBe(true);
    expect(none.json.usage).toBeUndefined();
  });

  it('a spend cap: copilot has no budget flag, and the result says so', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp(), ['--max-budget-usd', '3']), fake.env('ok'));
    expect(r.json.ok).toBe(true);
    expect(r.json.attempts[0].budget).toEqual({ usd: 3, applied: false, reason: 'copilot has no budget flag; the run is bounded by --timeout only' });
    expect(r.json.notes).toContain('no budget cap applied: copilot has no budget flag');
    const req = cli(runArgs(tmp(), ['--max-budget-usd', '3', '--require-budget']), fake.env('ok'));
    expect(req.status).toBe(1);
    expect(req.json.error).toBe('no usable host/side');
    expect(fake.calls()).toHaveLength(1); // only the first run started anything
  });

  it('an edit run: grants and denies on the command line, the sandbox flag, the notes in the result, files written inside the folder are seen', () => {
    const fake = fakeCopilot();
    const cwd = tmp();
    const r = cli(runArgs(cwd, ['--access', 'edit', '--allow-cmd', 'git show']), fake.env('edit'));
    expect(r.status, r.out).toBe(0);
    expect(r.json.ok).toBe(true);
    expect(r.json.notes).toContain('default allow line not available on copilot: node --test');
    expect(r.json.changed.created).toEqual(['made-by-fake.txt']);
    const [call] = fake.calls();
    expect(call.args).toContain('--sandbox');
    expect(call.args).toContain('--allow-tool=write');
    expect(call.args).toContain('--allow-tool=shell(git show)');
    expect(call.args).toContain('--deny-tool=shell(git push)');
    expect(call.args).not.toContain('--allow-tool=shell(node)');
    for (const a of call.args) expect(a).not.toMatch(FORBIDDEN);
  });

  it('an edit run with an --allow-cmd line it cannot grant never starts copilot (the run is skipped, so it falls through)', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp(), ['--access', 'edit', '--allow-cmd', 'node --test']), fake.env('ok'));
    expect(r.status).toBe(1);
    expect(r.json.error).toBe('no usable host/side');
    expect(r.json.skipped).toContainEqual({ host: 'copilot', side: 'local', reason: 'allow line not grantable on copilot: node --test' });
    expect(fake.calls()).toEqual([]);
  });

  it('auth failure: classified auth, nothing changed, the signed-out text is in the stderr tail', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp()), fake.env('auth'));
    expect(r.status).toBe(1);
    expect(r.json.ok).toBe(false);
    expect(r.json.attempts[0]).toMatchObject({ host: 'copilot', rc: 1, failure: 'auth' });
    expect(r.json.stderr_tail).toContain('No authentication information found');
  });

  it('limit failure: classified limit', () => {
    const r = cli(runArgs(tmp()), fakeCopilot().env('limit'));
    expect(r.json.attempts[0].failure).toBe('limit');
  });

  const tiersCalled = (fake: ReturnType<typeof fakeCopilot>): string[] => fake.calls().map(c => String(c.args.find((a: string) => a.startsWith('--fusion-tier=')).slice('--fusion-tier='.length)));

  it('an exit-0 run that echoed only the brief is `empty`, falls through, and shows no output', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp()), fake.env('echo-only'));
    expect(r.status).toBe(1);
    expect(r.json.ok).toBe(false);
    expect(r.json.failure).toBe('empty');
    expect(r.json.attempts[0]).toMatchObject({ host: 'copilot', rc: 0, failure: 'empty' });
    expect(r.json.output).toBe('');
  });

  it('the environment is pinned: an ambient COPILOT_ALLOW_ALL=true (and the other permission, trust and autopilot variables) cannot reach the CLI', () => {
    const fake = fakeCopilot();
    const ambient = Object.fromEntries(Object.keys(COPILOT_PINS).map(k => [k, 'true']));
    const r = cli(runArgs(tmp()), fake.env('ok', ambient));
    expect(r.status, r.out).toBe(0);
    const [call] = fake.calls();
    expect(call.env).toEqual(COPILOT_PINS);
    // the same in an edit run, and with a differently cased ambient name (Windows treats names as one)
    const fake2 = fakeCopilot();
    const lower = cli(runArgs(tmp(), ['--access', 'edit']), fake2.env('edit', { copilot_allow_all: 'true', github_copilot_prompt_mode_repo_hooks: '1' }));
    expect(lower.status, lower.out).toBe(0);
    expect(fake2.calls()[0].env.COPILOT_ALLOW_ALL).toBe('false');
    expect(fake2.calls()[0].env.GITHUB_COPILOT_PROMPT_MODE_REPO_HOOKS).toBe('false');
  });

  it('a failed run with no final answer and no known refusal is `empty` (so the tree decides the fall-through), and a draft is not shown as its output', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp()), fake.env('draft-fail'));
    expect(r.status).toBe(1);
    expect(r.json.ok).toBe(false);
    expect(r.json.attempts[0]).toMatchObject({ host: 'copilot', rc: 3, failure: 'empty' });
    expect(r.json.output).toBe('');
  });

  it('an exit-0 run with no final_answer phase shows the last assistant text and says so', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp()), fake.env('no-phase'));
    expect(r.status, r.out).toBe(0);
    expect(r.json.output).toBe('LAST TEXT');
    expect(r.json.notes).toContain('no final_answer event in the Copilot stream: the output is the last assistant text');
  });

  it('a Fusion tier the plan lacks is refused before any model (stderr, exit 1): medium runs High, then falls to Standard, which answers', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp()).map(a => (a === 'simple' ? 'medium' : a)), fake.env('free-plan'));
    expect(r.status, r.out).toBe(0);
    expect(r.json.attempts.map((a: Any) => [a.model, a.failure])).toEqual([['fusion-high', 'model'], ['fusion-standard', null]]);
    expect(tiersCalled(fake)).toEqual(['high', 'standard']);
    expect(r.json.ran).toMatchObject({ host: 'copilot', model: 'mai-code-2-flash', requested_model: 'fusion-standard', fusion_tier: 'standard' });
    expect(r.json.notes).toContain('Copilot Fusion standard chose mai-code-2-flash');
    expect(r.json.output).toBe('FAKE FINAL ANSWER');
    expect(fake.calls().every(c => !c.args.includes('--effort'))).toBe(true);
  });

  it('simple runs Standard alone on that plan', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp()), fake.env('free-plan'));
    expect(r.status, r.out).toBe(0);
    expect(tiersCalled(fake)).toEqual(['standard']);
  });

  it('high is Max then High, never Standard: when both are refused, copilot is out with each refusal listed and the run reports it', () => {
    const fake = fakeCopilot();
    const r = cli(['run', '--tier', 'high', '--prompt', 'x', '--here', 'local', '--host', 'copilot', '--cwd', tmp()], fake.env('free-plan'));
    expect(r.status).toBe(1);
    expect(r.json.ok).toBe(false);
    expect(r.json.attempts.map((a: Any) => [a.model, a.failure])).toEqual([['fusion-max', 'model'], ['fusion-high', 'model']]);
    expect(tiersCalled(fake)).toEqual(['max', 'high']);
    expect(r.json.stderr_tail).toContain('This tier is not available for the user');
  });

  describe('replay of captured and constructed Fusion runs (no live run)', () => {
    const F = (name: string): string => path.join(FIX, name);
    const replayEnv = (fake: ReturnType<typeof fakeCopilot>, map: Record<string, Any>): Record<string, string> => fake.env('replay', { FAKE_COPILOT_REPLAY: JSON.stringify(map) });
    const attemptsOf = (r: Out): Any[] => r.json.attempts.map((a: Any) => [a.model, a.failure]);
    const FREE_HIGH = { stderr: F('copilot-fusion-refused-high.err.txt'), exit: 1 }; // captured on a Free account
    const FREE_MAX = { stderr: F('copilot-fusion-refused-max.err.txt'), exit: 1 }; // captured on a Free account
    const STANDARD = { stdout: F('copilot-run-ok.jsonl'), usage: F('copilot-usage.json'), exit: 0 }; // captured, Standard
    const runTier = (tier: string, env: Record<string, string>, extra: string[] = []): Out => cli(['run', '--tier', tier, '--prompt', 'x', '--here', 'local', '--host', 'copilot', '--cwd', tmp(), ...extra], env);

    it('every constructed fixture says so in its own text', () => {
      for (const f of fs.readdirSync(FIX).filter(x => x.startsWith('copilot-constructed'))) {
        if (f.endsWith('.jsonl')) expect(fixture(f).split('\n')[0], f).toMatch(/"type":"fixture.note","note":"constructed, not captured:/);
        else if (f.endsWith('.err.txt')) expect(fixture(f).split('\n')[0], f).toMatch(/^\[constructed, not captured:/);
        else expect(f, f).toMatch(/\.usage\.json$/); // the usage files sit beside their stream, which carries the note
      }
    });

    it('High available (constructed): the High entry answers, ran.model is the model that answered, and the credits line names every model', () => {
      const fake = fakeCopilot();
      const r = runTier('medium', replayEnv(fake, { high: { stdout: F('copilot-constructed-fusion-high.jsonl'), usage: F('copilot-constructed-fusion-high.usage.json'), exit: 0 } }));
      expect(r.status, r.out).toBe(0);
      expect(attemptsOf(r)).toEqual([['fusion-high', null]]);
      expect(r.json.ran).toMatchObject({ host: 'copilot', model: 'claude-sonnet-5.5', requested_model: 'fusion-high', fusion_tier: 'high', chosen_model: 'gpt-6.1-terra', candidate_models: ['gpt-6.1-terra', 'claude-sonnet-5.5'] });
      expect(r.json.output).toBe('ok');
      expect(r.json.usage).toEqual({ ai_credits: 0.061, premium_requests: 2, models: ['gpt-6.1-terra', 'claude-sonnet-5.5'] });
      expect(r.json.notes).toContain('Copilot Fusion high chose gpt-6.1-terra');
      expect(r.json.notes).toContain('Copilot used 2 models (gpt-6.1-terra, claude-sonnet-5.5): 0.061 AI credits for this run; the router cannot cap Copilot\'s spend');
      expect(r.json.attempts[0].reason).toBeUndefined();
    });

    it('Max available (constructed): the Max entry answers first on the high tier, with three models and their credits', () => {
      const fake = fakeCopilot();
      const r = runTier('high', replayEnv(fake, { max: { stdout: F('copilot-constructed-fusion-max.jsonl'), usage: F('copilot-constructed-fusion-max.usage.json'), exit: 0 } }));
      expect(r.status, r.out).toBe(0);
      expect(attemptsOf(r)).toEqual([['fusion-max', null]]);
      expect(r.json.ran).toMatchObject({ model: 'gpt-6.2-sol', requested_model: 'fusion-max', fusion_tier: 'max', candidate_models: ['gpt-6.2-sol', 'claude-opus-5.5', 'gpt-6.1-terra'] });
      expect(r.json.usage).toEqual({ ai_credits: 0.159, premium_requests: 3, models: ['gpt-6.2-sol', 'claude-opus-5.5', 'gpt-6.1-terra'] });
      expect(r.json.notes.some((n: string) => /^Copilot used 3 models .*0\.159 AI credits/.test(n))).toBe(true);
      expect(tiersCalled(fake)).toEqual(['max']);
    });

    it('Max refused by policy (constructed) and High answers (constructed): the refusal is listed with its reason, then High runs', () => {
      const fake = fakeCopilot();
      const r = runTier('high', replayEnv(fake, {
        max: { stderr: F('copilot-constructed-fusion-max-refused-by-policy.err.txt'), exit: 1 },
        high: { stdout: F('copilot-constructed-fusion-high.jsonl'), usage: F('copilot-constructed-fusion-high.usage.json'), exit: 0 },
      }));
      expect(r.status, r.out).toBe(0);
      expect(attemptsOf(r)).toEqual([['fusion-max', 'model'], ['fusion-high', null]]);
      expect(r.json.attempts[0].reason).toMatch(/^Auto preference "hydrafusion-max" is disabled: One or more models required for this tier are disabled by your organization's policy\./);
      expect(r.json.ran).toMatchObject({ requested_model: 'fusion-high', fusion_tier: 'high' });
      expect(tiersCalled(fake)).toEqual(['max', 'high']);
    });

    it('this Free account (captured): medium falls from High (refused) to Standard, which answers; simple runs Standard', () => {
      const fake = fakeCopilot();
      const r = runTier('medium', replayEnv(fake, { high: FREE_HIGH, standard: STANDARD }));
      expect(r.status, r.out).toBe(0);
      expect(attemptsOf(r)).toEqual([['fusion-high', 'model'], ['fusion-standard', null]]);
      expect(r.json.attempts[0].reason).toBe('Auto preference "hydrafusion" is disabled: This tier is not available for the user\'s Copilot plan.');
      expect(r.json.ran).toMatchObject({ model: 'mai-code-2-flash', requested_model: 'fusion-standard', fusion_tier: 'standard' });
      expect(r.json.usage).toEqual({ ai_credits: 0.025796, premium_requests: 1, models: ['mai-code-2-flash'] });
      expect(r.json.notes.some((n: string) => /^Copilot used \d+ models/.test(n))).toBe(false); // one model: no multi-model credits line
      const simple = runTier('simple', replayEnv(fakeCopilot(), { standard: STANDARD }));
      expect(attemptsOf(simple)).toEqual([['fusion-standard', null]]);
    });

    it('this Free account (captured): high is Max then High, both refused with the real text, and copilot is out', () => {
      const fake = fakeCopilot();
      const r = runTier('high', replayEnv(fake, { max: FREE_MAX, high: FREE_HIGH, standard: STANDARD }));
      expect(r.status).toBe(1);
      expect(r.json.ok).toBe(false);
      expect(attemptsOf(r)).toEqual([['fusion-max', 'model'], ['fusion-high', 'model']]);
      expect(r.json.attempts.map((a: Any) => a.reason)).toEqual([
        'Auto preference "hydrafusion-max" is disabled: This tier is not available for the user\'s Copilot plan.',
        'Auto preference "hydrafusion" is disabled: This tier is not available for the user\'s Copilot plan.',
      ]);
      expect(tiersCalled(fake)).toEqual(['max', 'high']); // Standard is never tried for high
    });

    it('this Free account: the high tier falls through to the next host, with both refusals listed first', async () => {
      const { runAttempts } = await lib();
      const refused = (f: string): Any => ({ rc: 1, stdout: '', stderr: fixture(f), seconds: 0.4 });
      const queue = [refused('copilot-fusion-refused-max.err.txt'), refused('copilot-fusion-refused-high.err.txt'), { rc: 0, stdout: 'the next host answered', stderr: '', seconds: 3 }];
      const cands = [
        { host: 'copilot', side: 'windows', model: 'fusion-max', effort: 'medium', alternates: [{ model: 'fusion-high', effort: 'medium', label: 'Copilot Fusion High' }] },
        { host: 'claude', side: 'windows', model: 'claude-opus-5-5', effort: 'medium' },
      ];
      const seen: string[] = [];
      const res = await runAttempts({ cands, access: 'read-only', cwd: tmp(), tryOne: async (c: Any) => { seen.push(`${c.host}:${c.model}`); return queue.shift(); } });
      expect(seen).toEqual(['copilot:fusion-max', 'copilot:fusion-high', 'claude:claude-opus-5-5']);
      expect(res.attempts.map((a: Any) => [a.host, a.model, a.failure])).toEqual([['copilot', 'fusion-max', 'model'], ['copilot', 'fusion-high', 'model'], ['claude', 'claude-opus-5-5', null]]);
      expect(res.attempts[0].reason).toContain('This tier is not available for the user');
      expect(res.stopped).toBeNull();
    });

    it('a refused run costs nothing and says so in the data it replays: no usage file, zero premium requests', () => {
      expect(fixture('copilot-run-model-refused.jsonl')).toContain('"usage":{"premiumRequests":0');
      const fake = fakeCopilot();
      const r = runTier('high', replayEnv(fake, { max: FREE_MAX, high: FREE_HIGH }));
      expect(r.json.usage).toBeUndefined();
    });
  });

  it('an edit run on Fusion High: the files it changed are listed in `changed`, and the result carries the discarded-draft note', () => {
    const fake = fakeCopilot();
    const cwd = tmp();
    const r = cli(['run', '--tier', 'medium', '--prompt', 'x', '--here', 'local', '--host', 'copilot', '--cwd', cwd, '--access', 'edit'], fake.env('edit'));
    expect(r.status, r.out).toBe(0);
    expect(tiersCalled(fake)).toEqual(['high']);
    expect(r.json.changed.created).toEqual(['made-by-fake.txt']);
    expect(r.json.notes.join('\n')).toMatch(/Fusion high may use several models per task: the file edits of a draft it discards are not undone, so read `changed`/);
    expect(r.json.notes).toContain('Copilot Fusion high chose mai-code-2-flash');
  });

  it('an edit run whose sandbox cannot start: the failure is denied, with the reason, and the run does not count as done', () => {
    const fake = fakeCopilot();
    const r = cli(runArgs(tmp(), ['--access', 'edit']), fake.env('sandbox-warn'));
    expect(r.status).toBe(1);
    expect(r.json.ok).toBe(false);
    expect(r.json.failure).toBe('denied');
    expect(r.json.attempts[0]).toMatchObject({ host: 'copilot', failure: 'denied', reason: 'copilot sandbox unavailable on local' });
    // the same warning in a read-only run (no --sandbox was passed) is not a failure
    const ro = cli(runArgs(tmp()), fake.env('sandbox-warn'));
    expect(ro.json.ok).toBe(true);
  });
});

// ------------------------------------------------------------------------------------------------ the documents

describe('the documents', () => {
  it('SKILL.md is 1.7.1, names Copilot and stays inside the layout gate', () => {
    const t = doc('SKILL.md');
    expect(t).toMatch(/version: 1\.7\.1/);
    expect(t).toMatch(/^description: "Use when /m);
    expect(t).toContain('Cline, Antigravity, Codex, Copilot, Claude');
    expect(t).toContain('headroom (Cline, Copilot: unknown)');
    expect(t.length).toBeLessThanOrEqual(6000);
    expect(t.split('\n').length).toBeLessThanOrEqual(90);
  });

  it('hosts.md has the Copilot section, the 1.4.0 note, the Coming-from section and the evidence line', () => {
    const t = doc('references/hosts.md');
    expect(t).toMatch(/^## Copilot$/m);
    expect(t).toMatch(/^## Coming from 1\.3\.0$/m);
    for (const s of [
      'installed 2026-11-30 via npm, 1.0.117; signed-out error captured',
      'mai-code-2-flash',
      'Model "claude-haiku-5.5" is not available.',
      'Auto preference "hydrafusion" is disabled',
      '--fusion-tier',
      '--auto-tier',
      '--experimental',
      'availableModels',
      '`powershell`',
      '--trust-folder',
      'Copilot Fusion',
      'A probe for a paid plan',
      '~/.copilot/mcp-config.json',
      '~/.copilot/permissions-config.json',
      '--deny-tool=write(.git/**)',
      '--disable-mcp-server=computer-use',
      'COPILOT_ALLOW_ALL',
      '0.026536 AI credits',
      'a real run through the router',
      'never seen live',
      'only ADDS to the shared deny list',
      'is granted without `--allow-prefix-ok`',
      'a stream of recognized events with no assistant text',
      'with a reason that names the arguments',
      'every identifier replaced by a fake constant',
      'constructed, not captured',
      'No authentication information found',
      'not grantable',
      '--allow-prefix-ok',
      'requireSandboxForEdit',
      'MXC ProcessContainer',
      'Not run live:',
      'the maintainer\'s call',
      '~/.copilot/session-state/',
      'npm install -g @github/copilot',
      'no headroom',
    ]) expect(t, s).toContain(s);
    expect(t).toMatch(/1\.4\.0/);
  });

  it('worker-contract.md says the brief travels on stdin for copilot', () => {
    expect(doc('references/worker-contract.md')).toMatch(/Copilot[^\n]*stdin/);
  });
});
