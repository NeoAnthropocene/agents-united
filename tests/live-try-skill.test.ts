import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** ADR 0135 section 4: the `live-try` factory Skill. The installer and `claude` are made up; no Host session runs. */
const SCRIPT = path.resolve('registry/skills/live-try/scripts/live-try.mjs');
const LEAD = 'orchestrator-demo';

// The stand-in installer of a made-up checkout. It records what it was given and writes the lead's role file.
const INSTALLER = `
const fs = require('fs');
const os = require('os');
const path = require('path');
fs.writeFileSync(path.join(__dirname, '..', 'seen.json'), JSON.stringify(
  { argv: process.argv.slice(2), HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, home: os.homedir(), cwd: process.cwd(),
    APPDATA: process.env.APPDATA, LOCALAPPDATA: process.env.LOCALAPPDATA }));
if (fs.existsSync(path.join(__dirname, '..', 'fail'))) { console.log('installer says no'); console.error('because of this'); process.exit(2); }
fs.writeFileSync(path.join(os.homedir(), 'installer-wrote.txt'), 'x');
fs.mkdirSync(path.join('.claude', 'agents'), { recursive: true });
fs.writeFileSync(path.join('.claude', 'agents', '${LEAD}.md'), 'lead');
`;

// The stand-in `claude`: prints a canned record. The request text picks how it misbehaves.
const CLAUDE = `
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const prompt = fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ argv: process.argv.slice(2), prompt, cwd: process.cwd(),
  env: Object.keys(process.env), backgroundWait: process.env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS, had: fs.existsSync('made.txt') }) + '\\n');
const say = (entry) => console.log(JSON.stringify(entry));
say({ type: 'system', subtype: 'init', session_id: 'sid-1', model: 'made-up-model', claude_code_version: '9.9.9', agents: ['${LEAD}'], mcp_servers: [] });
if (prompt.includes('CRASH')) { console.error('boom'); process.exit(3); }
if (prompt.includes('CUT')) process.exit(0);
if (prompt.includes('SLOW')) await new Promise((resolve) => setTimeout(resolve, 600000));
const use = (parent, id, name, input) => say({ type: 'assistant', parent_tool_use_id: parent, message: { content: [{ type: 'tool_use', id, name, input }] } });
const back = (parent, id, error, content) => say({ type: 'user', parent_tool_use_id: parent, message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: error, content }] } });
use(null, 'a1', 'Agent', { subagent_type: 'helper-worker', description: 'do it' });
use('a1', 's1', 'Skill', { skill: 'worker-skill' });
use('a1', 'r1', 'Read', { file_path: path.join(process.cwd(), '.claude/skills/x/references/notes.md') });
use(null, 'w1', 'Write', { file_path: path.join(process.cwd(), 'made.txt'), content: 'x' });
fs.writeFileSync('made.txt', 'x');
if (prompt.includes('COMMIT')) {
  fs.rmSync('brief.txt');
  for (const args of [['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'the work of the lead']]) spawnSync('git', args);
}
if (prompt.includes('LONG')) use(null, 'l1', 'Bash', { command: 'x'.repeat(600 - Math.ceil(os.homedir().length / 2)) + os.homedir().replaceAll('\\\\', '/') + '/s' });
if (prompt.includes('NEIGHBOUR')) use(null, 'n1', 'Bash', { command: 'ls ' + os.homedir().replaceAll('\\\\', '/') + 'ex/notes ' + os.homedir().replaceAll('\\\\', '/') + '-backup/notes ' + os.homedir().replaceAll('\\\\', '/') + '.txt' });
use(null, 'b1', 'Bash', { command: 'cat ' + os.homedir().replaceAll('\\\\', '/') + '/secret-place' });
back(null, 'b1', true, 'hook refused this: ' + path.join(os.homedir(), 'x'));
use(null, 'q1', 'AskUserQuestion', { questions: [{ question: 'Which colour?' }] });
say({ type: 'result', subtype: 'success', is_error: false, num_turns: 4, permission_denials: [{ tool_name: 'PowerShell' }], result: 'Done: ' + prompt });
`;

describe('the live-try script', () => {
  let dir: string;
  let checkout: string;
  const at = (...parts: string[]) => path.join(dir, ...parts);
  const git = (...args: string[]) => expect(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: checkout }).status).toBe(0);
  const run = (args: string[], env: Record<string, string> = {}) => {
    const done = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, FAKE_LOG: at('calls.log'), ...env } });
    return { status: done.status, out: `${done.stdout}${done.stderr}` };
  };
  const calls = () => (fs.existsSync(at('calls.log')) ? fs.readFileSync(at('calls.log'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []);
  const spec = (requests: unknown[], extra: object = {}) => {
    fs.writeJsonSync(at('spec.json'), { change: 'the lead hands on the work', bundle: 'demo', lead: LEAD, requests, ...extra });
    return at('spec.json');
  };
  const want = (request: unknown) => ({ request, seen: ['a worker is started'], notSeen: ['the lead writes the file'] });
  const prepare = (requests: unknown[] = [want('make a thing')], extra: object = {}, more: string[] = []) =>
    run(['prepare', '--spec', spec(requests, extra), '--out', at('try'), '--checkout', checkout, ...more]);
  const go = (more: string[] = ['--yes'], env: Record<string, string> = {}) =>
    run(['run', '--plan', at('try', 'plan.json'), '--claude', at('claude.mjs'), ...more], env);
  const report = () => run(['report', '--plan', at('try', 'plan.json')]);
  const page = (n = '01') => fs.readFileSync(at('try', 'reports', `session-${n}.md`), 'utf8');

  beforeEach(async () => {
    dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'au-live-try-')));
    checkout = at('checkout');
    fs.outputFileSync(at('checkout/dist/cli.js'), INSTALLER);
    fs.outputJsonSync(at('checkout/registry/bundles.json'), { bundles: { demo: { status: 'under-construction' } } });
    fs.outputFileSync(at('checkout/.gitignore'), 'seen.json\nfail\n');
    git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'one');
    fs.outputFileSync(at('claude.mjs'), CLAUDE);
  });
  afterEach(async () => { await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); });

  it('prepare installs from the checkout with a home of its own, shows the count and starts no session', () => {
    fs.outputFileSync(at('start/brief.txt'), 'start file');
    const done = prepare([want('one'), want('two')], {}, ['--start', at('start')]);
    expect(done.status, done.out).toBe(0);
    expect(done.out).toContain('2 sessions');
    expect(done.out).toContain('your own Claude account');
    const seen = fs.readJsonSync(at('checkout/seen.json'));
    expect(seen.argv).toEqual(['add', 'demo', '-t', 'claude', '--native', '--copy', '--session-guard', 'local', '-y', '--allow-under-construction']);
    expect([seen.HOME, seen.USERPROFILE, seen.home]).toEqual(Array(3).fill(at('try', 'home')));
    expect(seen.cwd).toBe(at('try', 'project'));
    expect(fs.existsSync(path.join(os.homedir(), 'installer-wrote.txt'))).toBe(false);
    expect(fs.readFileSync(at('try/project/brief.txt'), 'utf8')).toBe('start file');
    expect(spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: at('try', 'project'), encoding: 'utf8' }).stdout.trim()).toBe('1');
    const plan = fs.readJsonSync(at('try/plan.json'));
    expect(plan).toMatchObject({ bundle: 'demo', lead: LEAD, sessions: 2, clean: true, permissionMode: 'acceptEdits', timeoutMinutes: 20 });
    expect(plan.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(plan.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(calls()).toEqual([]);
  });

  it('a checkout with Windows line ends is not called changed, and a changed one is', () => {
    git('config', 'core.autocrlf', 'true');
    fs.outputFileSync(at('checkout/note.md'), 'one\r\ntwo\r\n');
    git('add', '-A'); git('commit', '-qm', 'two');
    // A new time makes git read the file again, as after an edit or a build.
    fs.utimesSync(at('checkout/note.md'), new Date(), new Date(Date.now() - 60_000));
    expect(prepare().out).not.toContain('UNCOMMITTED');
    fs.removeSync(at('try'));
    fs.outputFileSync(at('checkout/note.md'), 'one\r\nthree\r\n');
    expect(prepare().out).toContain('UNCOMMITTED');
  });

  it('prepare refuses a folder inside a checkout, a folder that is not empty, and bypassPermissions', () => {
    const inside = run(['prepare', '--spec', spec([want('x')]), '--out', at('checkout', 'try'), '--checkout', checkout]);
    expect(inside.status).toBe(1);
    expect(inside.out).toContain('inside a Git checkout');
    fs.outputFileSync(at('try/old.txt'), 'x');
    expect(prepare().out).toContain('not empty');
    fs.removeSync(at('try'));
    expect(prepare([want('x')], { permissionMode: 'bypassPermissions' }).out).toContain('permissionMode');
    expect(prepare([want('a'), want('b'), want('c'), want('d')]).out).toContain('1 to 3');
    expect(prepare([{ request: 'a', seen: [], notSeen: [] }]).out).toContain('seen');
  });

  it.each(['demo/other', '../demo', 'demo:one', 'demo[1m]', 'demo.md', '-y', ''])('prepare refuses %j as the name of the bundle or the lead', (name) => {
    for (const extra of [{ bundle: name }, { lead: name }]) {
      const done = prepare([want('x')], extra);
      expect(done.status, done.out).toBe(1);
      expect(done.out).toContain('bundle and lead must each be a plain name');
      expect(fs.existsSync(at('checkout/seen.json'))).toBe(false);
    }
  });

  it('prepare and run name a set billing variable, never its value, and say nothing when none is set', () => {
    const none = Object.fromEntries(Object.keys(process.env).filter((name) => /^(ANTHROPIC_|CLAUDE_CODE_USE_)/.test(name)).map((name) => [name, '']));
    const set = { ...none, ANTHROPIC_API_KEY: 'value-of-the-test', CLAUDE_CODE_USE_BEDROCK: '1' };
    const args = ['prepare', '--spec', spec([want('x')]), '--out', at('try'), '--checkout', checkout];
    const note = 'set in this shell: CLAUDE_CODE_USE_BEDROCK, ANTHROPIC_API_KEY. The sessions may be billed there and not to your Claude subscription.';
    const prepared = run(args, set);
    expect(prepared.status, prepared.out).toBe(0);
    const asked = go([], set);
    for (const { out } of [prepared, asked]) {
      expect(out).toContain(note);
      expect(out).not.toContain('value-of-the-test');
    }
    expect(fs.readFileSync(at('try/plan.json'), 'utf8')).not.toContain('value-of-the-test');
    expect(go([], none).out).not.toContain('billed');
    expect(calls()).toEqual([]);
  });

  it('prepare stops with the installer output when the installer fails', () => {
    fs.outputFileSync(at('checkout/fail'), '');
    const done = prepare();
    expect(done.status).toBe(1);
    expect(done.out).toContain('installer says no');
    expect(done.out).toContain('because of this');
    expect(fs.existsSync(at('try/plan.json'))).toBe(false);
  });

  it('run shows the count and refuses without --yes', () => {
    prepare();
    const done = go([]);
    expect(done.status).toBe(1);
    expect(done.out).toContain('1 session');
    expect(done.out).toContain('--yes');
    expect(calls()).toEqual([]);
  });

  it('run refuses a changed expectation, in the plan or in the spec', () => {
    prepare();
    const plan = fs.readJsonSync(at('try/plan.json'));
    const changed = structuredClone(plan);
    changed.requests[0].seen = ['anything at all'];
    fs.writeJsonSync(at('try/plan.json'), changed);
    expect(go().out).toContain('changed since prepare');
    fs.writeJsonSync(at('try/plan.json'), plan);
    spec([{ request: 'make a thing', seen: ['easier'], notSeen: ['nothing'] }]);
    expect(go().out).toContain('changed since prepare');
    expect(calls()).toEqual([]);
  });

  it('each request is its own session in a fresh copy, and a second run keeps the records', () => {
    prepare([want('one'), want('two')]);
    const done = go(['--yes'], { CLAUDECODE: '1', CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' });
    expect(done.status, done.out).toBe(0);
    const seen = calls();
    expect(seen.map((call) => call.prompt)).toEqual(['one', 'two']);
    expect(seen[0].argv).toEqual(['-p', '--agent', LEAD, '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--output-format', 'stream-json', '--verbose']);
    expect(seen[0].cwd).not.toBe(seen[1].cwd);
    expect(seen.map((call) => call.had)).toEqual([false, false]);
    for (const name of ['CLAUDECODE', 'CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS']) expect(seen[0].env).not.toContain(name);
    // Without it the host stops a worker that still runs 10 minutes after the lead's last turn; the try has its own time limit.
    expect(seen[0].backgroundWait).toBe('0');
    expect(fs.existsSync(at('try/project/made.txt'))).toBe(false);
    const record = fs.readFileSync(at('try/runs/01/turn-1.jsonl'), 'utf8');
    const again = go();
    expect(again.status).toBe(1);
    expect(again.out).toContain('already has a record');
    expect(calls()).toHaveLength(2);
    expect(fs.readFileSync(at('try/runs/01/turn-1.jsonl'), 'utf8')).toBe(record);
  });

  it('a list of turns is one session that resumes, with the model and the turn limit', () => {
    prepare([want(['first', 'second'])], { model: 'some-model', maxTurns: 7 });
    expect(go().out).toContain('1 session');
    const [first, second] = calls();
    expect(first.argv.join(' ')).toContain('--model some-model --max-turns 7');
    expect(second.argv.join(' ')).toContain('--resume sid-1');
    expect(second.cwd).toBe(first.cwd);
    report();
    expect(page()).toContain('Turns sent: 2 of 2 (one session)');
  });

  it('a crashed, a cut-off and a time-limited session are not ended normally', () => {
    prepare([want('CRASH'), want('CUT'), want('SLOW')], { timeoutMinutes: 0.05 });
    const done = go();
    expect(done.status, done.out).toBe(1);
    report();
    expect(page('01')).toContain('Ended normally: NO (exit code 3)');
    expect(page('01')).toContain('boom');
    expect(page('02')).toContain('Ended normally: NO (cut off: no result line)');
    expect(page('03')).toContain('Ended normally: NO (time limit)');
    for (const n of ['01', '02', '03']) expect(page(n)).not.toContain('Ended normally: yes');
  }, 30_000);

  it('the report tells worker calls from lead calls and hides the home path', () => {
    prepare([want('make a thing')]);
    go();
    const done = report();
    expect(done.status, done.out).toBe(0);
    const text = page();
    expect(text).toContain('Ended normally: yes');
    expect(text).toContain('made-up-model');
    expect(text).toContain('9.9.9');
    expect(text).toContain(`\`${LEAD}\` is listed: yes`);
    expect(text).toMatch(/helper-worker.*started by lead/);
    expect(text).toMatch(/Skill `worker-skill`.*by helper-worker/);
    expect(text).toMatch(/references\/notes\.md.*by helper-worker/);
    expect(text).toMatch(/Write `made\.txt`.*by lead/);
    expect(text).toContain('added: made.txt');
    expect(text).toContain('Which colour?');
    expect(text).toContain('hook refused this');
    expect(text).toContain('PowerShell');
    expect(text).toContain('Done: make a thing');
    expect(text).toMatch(/turn 1, line \d+/);
    const home = os.homedir();
    for (const form of [home, home.replaceAll('\\', '/'), JSON.stringify(home).slice(1, -1)]) expect(text.toLowerCase()).not.toContain(form.toLowerCase());
    expect(text).toContain('~/secret-place');
    expect(fs.readFileSync(at('try/reports/expectations.md'), 'utf8')).toContain('the lead writes the file');
  });

  it('the report shows files that the session committed, and its commits', () => {
    fs.outputFileSync(at('start/brief.txt'), 'start file');
    prepare([want('COMMIT')], {}, ['--start', at('start')]);
    go();
    report();
    expect(page()).toContain('added: made.txt');
    expect(page()).toContain('removed: brief.txt');
    expect(page()).toMatch(/Commits of the session: 1\n- [0-9a-f]+ the work of the lead/);
  });

  it('the report does not call a file added that was there before the session, also when Git ignores it', () => {
    fs.outputFileSync(at('start/.gitignore'), 'kept.local\n');
    fs.outputFileSync(at('start/kept.local'), 'there from the start');
    prepare([want('one')], {}, ['--start', at('start')]);
    go();
    report();
    expect(page()).not.toMatch(/(added|changed)[^\n]*kept\.local/);
    expect(page()).toContain('added: made.txt');
  });

  it('a session folder that another run made in the meantime is left as it is', () => {
    prepare([want('one'), want('two')]);
    // The stand-in of session 1 plays the other run: it makes the folder of session 2.
    fs.outputFileSync(at('other.mjs'), CLAUDE.replace("const prompt =", "const two = path.resolve('..', '..', '02'); fs.mkdirSync(two); fs.writeFileSync(path.join(two, 'session.json'), 'of the other run');\nconst prompt ="));
    const done = run(['run', '--plan', at('try', 'plan.json'), '--claude', at('other.mjs'), '--yes']);
    expect(done.out).toContain('session 2: another run has it');
    expect(calls().map((call) => call.prompt)).toEqual(['one']);
    expect(fs.readdirSync(at('try/runs/02'))).toEqual(['session.json']);
    expect(fs.readFileSync(at('try/runs/02/session.json'), 'utf8')).toBe('of the other run');
  });

  it('an old try can still be reported after the spec was changed for the next one', () => {
    prepare([want('one')]);
    go();
    spec([{ request: 'one', seen: ['something else'], notSeen: ['nothing'] }]);
    const done = report();
    expect(done.status, done.out).toBe(0);
    expect(done.out).toContain('the spec file has changed since');
    fs.writeFileSync(at('spec.json'), '{ half written');
    expect(report().status).toBe(0);
    expect(fs.readFileSync(at('try/reports/expectations.md'), 'utf8')).toContain('a worker is started');
  });

  it('a wrong --claude uses up no session', () => {
    prepare([want('one')]);
    for (const file of ['claude.cmd', 'claude.ps1', 'claude']) fs.outputFileSync(at(file), 'x', { mode: 0o644 });
    for (const file of ['not-there', 'claude.cmd', 'claude.ps1', 'claude']) {
      const done = run(['run', '--plan', at('try', 'plan.json'), '--claude', at(file), '--yes']);
      expect(done.status).toBe(1);
      expect(done.out).toContain('--claude');
      expect(fs.existsSync(at('try/runs/01'))).toBe(false);
    }
  });

  it('hides the home path before it cuts a long command, and takes no neighbour folder for it', () => {
    prepare([want('LONG NEIGHBOUR')]);
    go();
    report();
    const cut = page().split('\n').find((line) => line.includes('xxxxx'))!;
    // The cut falls inside the home path of the raw text, so no part of the path may be left.
    expect(cut).toMatch(/x~\/s$/);
    for (const wrong of ['~ex/notes', '~-backup', '~.txt']) expect(page()).not.toContain(wrong);
  });

  it('the installer gets the application folders of the try, not of the person', () => {
    const done = run(['prepare', '--spec', spec([want('one')]), '--out', at('try'), '--checkout', checkout], { APPDATA: at('person'), LOCALAPPDATA: at('person') });
    expect(done.status, done.out).toBe(0);
    const seen = fs.readJsonSync(at('checkout/seen.json'));
    for (const name of ['APPDATA', 'LOCALAPPDATA']) expect(seen[name].startsWith(at('try', 'home')), name).toBe(true);
  });

  it('the report says unknown for what the record does not hold', () => {
    prepare([want('CUT')]);
    go();
    fs.writeFileSync(at('try/runs/01/turn-1.jsonl'), '{"type":"system","subtype":"init"}\nnot json\n');
    report();
    expect(page()).toContain('Model: unknown');
    expect(page()).toContain('Claude Code version: unknown');
    expect(page()).toContain('is listed: unknown');
  });
});
