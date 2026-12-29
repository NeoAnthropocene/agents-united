import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// scripts/cloud-factory.mjs puts the agent-factory Bundle into a cloud session (ADR 0124). Every run here uses throwaway folders as home and
// checkout, so no test touches the real user settings.
const SCRIPT = path.resolve('scripts/cloud-factory.mjs');
const LEAD = 'orchestrator-agent-factory';
const TEAM = [LEAD, 'factory-builder', 'factory-author', 'factory-triager', 'code-reviewer', 'deep-research', 'factory-realizer', 'factory-evaluator', 'factory-sync'];

let root: string, home: string, checkout: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'cloud-factory-'));
  home = path.join(root, 'home');
  checkout = path.join(root, 'checkout');
  await fs.ensureDir(home);
  await fs.ensureDir(checkout);
  execFileSync('git', ['init', '-q', checkout]);
  // the repository tracks this folder, so Claude Code watches it from the start of the session
  await fs.outputFile(path.join(checkout, '.claude/skills/realize-for-host/SKILL.md'), 'tracked');
  await fs.outputFile(path.join(checkout, '.claude/settings.json'), '{"hooks":{}}\n');
});
afterEach(async () => { await fs.remove(root); });

const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', windowsHide: true });
const setup = () => run('setup', '--home', home);
const session = () => run('session', '--home', home, '--checkout', checkout);
const settings = () => fs.readJson(path.join(home, '.claude/settings.json'));

describe('cloud-factory setup', () => {
  it('makes the factory lead the main agent and puts its team in the home folder', async () => {
    const result = setup();
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const written = await settings();
    expect(written.agent).toBe(LEAD);
    expect(written.env).toEqual({ CLAUDE_CODE_ENABLE_TODO_TOOLS: '1', CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '0' });
    for (const name of TEAM) expect(await fs.pathExists(path.join(home, '.claude/agents', `${name}.md`)), name).toBe(true);
    expect((await fs.readJson(path.join(home, '.claude/agents-universe-cloud.json'))).bundle).toBe('agent-factory');
  });

  it('grants nothing: no allow rule, no permission mode, no trust, no server', async () => {
    setup();
    expect(Object.keys(await settings()).sort()).toEqual(['agent', 'env', 'hooks']);
    expect(await fs.pathExists(path.join(home, '.claude.json'))).toBe(false);
  });

  it('points every guard at a file in the home folder, never at the checkout', async () => {
    setup();
    const files = [path.join(home, '.claude/settings.json'), ...TEAM.map(name => path.join(home, '.claude/agents', `${name}.md`))];
    let guards = 0;
    for (const file of files) {
      const text = await fs.readFile(file, 'utf8');
      const hooks = text.split('\n').filter(line => /\/\.claude\/hooks\//.test(line)).join('\n');
      expect(hooks, file).not.toContain('CLAUDE_PROJECT_DIR}/.claude/hooks/');
      for (const [, name] of hooks.matchAll(/\/\.claude\/hooks\/([\w.-]+\.js)/g)) {
        guards += 1;
        expect(await fs.pathExists(path.join(home, '.claude/hooks', name!)), name).toBe(true);
      }
    }
    expect(guards).toBeGreaterThan(3);
  });

  it('has a guard in the user settings that really blocks a force push and lets a status call pass', async () => {
    setup();
    const { hooks } = await settings();
    const guard = hooks.PreToolUse.find((item: { matcher: string }) => item.matcher.includes('Bash')).hooks[0];
    expect(guard.onFailure).toBe('block');
    const call = (command: string) => spawnSync(process.execPath, guard.args, {
      encoding: 'utf8', cwd: checkout, input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: checkout }),
    });
    expect(call('git push --force origin dev').status).toBe(2);
    expect(call('git status').status).toBe(0);
  });

  it('holds the factory lead to its team from the user settings, with the script in the home folder', async () => {
    setup();
    const { hooks } = await settings();
    const guards = hooks.PreToolUse.filter((item: { matcher: string }) => item.matcher === 'Agent|Task|Workflow').flatMap((item: { hooks: Array<{ args: string[] }> }) => item.hooks);
    expect(guards).toHaveLength(1);
    const [script] = guards[0].args;
    expect(script).toContain(home.split(path.sep).join('/'));
    expect(await fs.pathExists(script)).toBe(true);
    const call = (input: object) => spawnSync(process.execPath, guards[0].args, {
      encoding: 'utf8', cwd: checkout, input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Agent', cwd: checkout, ...input }),
    }).status;
    expect(call({ agent_type: LEAD, tool_input: { subagent_type: 'general-purpose' } })).toBe(2);
    expect(call({ agent_type: LEAD, tool_input: { subagent_type: 'factory-builder' } })).toBe(0);
    expect(call({ tool_input: { subagent_type: 'general-purpose' } })).toBe(0);
  });

  it('keeps settings that are already there and can run twice', async () => {
    await fs.outputJson(path.join(home, '.claude/settings.json'), { theme: 'dark', env: { OTHER: 'x' }, hooks: { Stop: [] } });
    expect(setup().status).toBe(0);
    const first = await fs.readFile(path.join(home, '.claude/settings.json'), 'utf8');
    expect(setup().status).toBe(0);
    expect(await fs.readFile(path.join(home, '.claude/settings.json'), 'utf8')).toBe(first);
    const written = JSON.parse(first);
    expect(written.theme).toBe('dark');
    expect(written.env.OTHER).toBe('x');
    expect(written.hooks.Stop).toEqual([]);
  });

  it.each([
    ['another main agent', '{"agent":"someone-else"}', /someone-else/],
    ['settings that are no JSON', '{ broken', /settings\.json/],
  ])('refuses %s and writes nothing', async (_, text, message) => {
    await fs.outputFile(path.join(home, '.claude/settings.json'), text);
    const result = setup();
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(message);
    expect(await fs.readFile(path.join(home, '.claude/settings.json'), 'utf8')).toBe(text);
    expect(await fs.readdir(path.join(home, '.claude'))).toEqual(['settings.json']);
  });

  it.each([[[]], [['setup']], [['setup', '--home']], [['setup', '--home', 'relative']], [['other', '--home', os.tmpdir()]]])('refuses the arguments %j', args => {
    expect(run(...args).status).toBe(2);
  });
});

describe('cloud-factory session', () => {
  it('does nothing at all without the marker of the setup, so other sessions stay as they are', async () => {
    const result = session();
    expect([result.status, result.stdout, result.stderr]).toEqual([0, '', '']);
    expect(await fs.readdir(path.join(checkout, '.claude'))).toEqual(['settings.json', 'skills']);
  });

  it('installs the Bundle of the checkout and says that the lead is current', async () => {
    setup();
    const before = await fs.readFile(path.join(checkout, '.claude/settings.json'), 'utf8');
    const result = session();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('The lead is current.');
    for (const name of ['author-rule', 'coordinate-artifact', 'repo-doctor']) expect(await fs.pathExists(path.join(checkout, '.claude/skills', name, 'SKILL.md')), name).toBe(true);
    expect(await fs.readFile(path.join(checkout, '.claude/settings.json'), 'utf8')).toBe(before);
    expect(session().status).toBe(0); // a resumed session runs it again
  });

  it('says so when the lead of the session is older than the checkout, and refreshes the workers', async () => {
    setup();
    const lead = path.join(home, '.claude/agents', `${LEAD}.md`), worker = path.join(home, '.claude/agents/factory-sync.md');
    const wanted = await fs.readFile(worker, 'utf8');
    await fs.appendFile(lead, '\nolder text\n');
    await fs.appendFile(worker, '\nolder text\n');
    const result = session();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('The lead of this session is not the one in this checkout.');
    expect(await fs.readFile(worker, 'utf8')).toBe(wanted);
  });
});

describe('a cloud session from the setup to the first call', () => {
  const tree = async (folder: string): Promise<Record<string, string>> => {
    const found: Record<string, string> = {};
    for (const item of await fs.readdir(folder, { recursive: true, withFileTypes: true })) {
      const file = path.join(item.parentPath, item.name);
      if (item.isFile()) found[path.relative(folder, file)] = await fs.readFile(file, 'utf8');
    }
    return found;
  };

  it('holds the lead to its team and its workflows with the installed guards, after setup and session', async () => {
    const own = { matcher: 'Read', hooks: [{ type: 'command', command: 'true' }] };
    await fs.outputJson(path.join(home, '.claude/settings.json'), { hooks: { PreToolUse: [own] } });
    expect(setup().status).toBe(0);
    expect(session().status).toBe(0);
    const written = await settings();
    expect(written.agent).toBe(LEAD);
    expect(written.hooks.PreToolUse).toContainEqual(own);
    const guard = (tool: string) => {
      const items = written.hooks.PreToolUse.filter((item: { matcher: string }) => item.matcher.split('|').includes(tool));
      expect(items, tool).toHaveLength(1);
      expect(items[0].hooks[0].onFailure).toBe('block');
      return items[0].hooks[0].args as string[];
    };
    const call = (tool_name: string, tool_input: object) => spawnSync(process.execPath, guard(tool_name), {
      encoding: 'utf8', cwd: checkout, input: JSON.stringify({ hook_event_name: 'PreToolUse', agent_type: LEAD, tool_name, tool_input, cwd: checkout }),
    }).status;

    expect(call('Bash', { command: 'git push --force origin dev' })).toBe(2);
    expect(call('Write', { file_path: path.join(checkout, '.env'), content: 'A=1' })).toBe(2);
    expect(call('Write', { file_path: path.join(checkout, 'notes.md'), content: 'x' })).toBe(0);

    // the map in the installed team guard script
    const map = JSON.parse(/const LEADS=(\{.*?\});/.exec(await fs.readFile(guard('Agent')[0]!, 'utf8'))![1]!);
    for (const entry of [...TEAM.filter(name => name !== LEAD), 'workflow:workflow-follow-pins']) expect(map[LEAD]).toContain(entry);

    expect(call('Agent', { subagent_type: 'general-purpose' })).toBe(2);
    expect(call('Agent', { subagent_type: 'factory-builder' })).toBe(0);
    expect(call('Workflow', { script: 'await agent("x")' })).toBe(2);
    expect(call('Workflow', { name: 'workflow-follow-pins', script: 'await agent("x")' })).toBe(2);
    expect(call('Workflow', { name: 'workflow-follow-pins' })).toBe(0);
    expect(await fs.pathExists(path.join(home, '.claude/workflows/workflow-follow-pins.js'))).toBe(true);
  });

  it('changes nothing in the home folder on a second setup', async () => {
    setup();
    const first = await tree(home);
    expect(setup().status).toBe(0);
    expect(await tree(home)).toEqual(first);
  });

  it('leaves a checkout with the ignore rules of this repository clean', async () => {
    await fs.copy('.gitignore', path.join(checkout, '.gitignore'));
    const git = (...args: string[]) => execFileSync('git', ['-C', checkout, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8' });
    git('add', '-A');
    git('commit', '-qm', 'start');
    setup();
    expect(session().status).toBe(0);
    expect(git('status', '--porcelain')).toBe('');
  });
});

// Git Bash on Windows (the `bash` on the path there can be the one of WSL), `bash` elsewhere
const BASH = ((): string | undefined => {
  if (process.platform !== 'win32') return spawnSync('bash', ['--version']).status === 0 ? 'bash' : undefined;
  const found = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
  const file = found && path.resolve(found, '../../../bin/bash.exe');
  return file && fs.existsSync(file) ? file : undefined;
})();

describe.skipIf(!BASH)('the session start script, with stand-ins for nvm, npm and node', () => {
  const posix = (file: string) => file.split(path.sep).join('/');
  /** Runs the script in an empty project; every program it calls writes its name and arguments to a log. */
  async function start(env: Record<string, string>): Promise<{ status: number | null; calls: string[]; envFile: string; output: string }> {
    const bin = path.join(root, 'bin'), log = path.join(root, 'calls.log'), envFile = path.join(root, 'env-file'), script = path.join(root, 'start.sh');
    await fs.outputFile(script, (await fs.readFile('scripts/cloud-session-start.sh', 'utf8')).replace(/\r\n/g, '\n'));
    for (const name of ['npm', 'node']) await fs.outputFile(path.join(bin, name), `#!/bin/sh\necho "${name} $*" >> "${posix(log)}"\n[ "$*" != "\${FAIL:-}" ]\n`, { mode: 0o755 });
    // As the real nvm.sh in a fresh session: sourced without --no-use it switches to the .nvmrc version, not installed yet, and returns 3.
    await fs.outputFile(path.join(root, 'nvm/nvm.sh'), `nvm() { echo "nvm $*" >> "${posix(log)}"; [ "$1" != which ] || echo /opt/stand-in/bin/node; }\n[ "\${1:-}" = --no-use ] || return 3\n`);
    await fs.outputFile(path.join(checkout, '.nvmrc'), '24\n');
    const result = spawnSync(BASH!, ['-c', 'PATH="$(cd "$1" && pwd):$PATH" exec bash "$2"', 'x', posix(bin), posix(script)], {
      encoding: 'utf8', env: { ...process.env, HOME: posix(home), CLAUDE_PROJECT_DIR: posix(checkout), CLAUDE_ENV_FILE: posix(envFile), AGENTS_NVM_DIR: posix(path.join(root, 'nvm')), CLAUDE_CODE_REMOTE: 'true', ...env },
    });
    const calls = (await fs.pathExists(log)) ? (await fs.readFile(log, 'utf8')).trim().split('\n') : [];
    return { status: result.status, calls, envFile: (await fs.pathExists(envFile)) ? await fs.readFile(envFile, 'utf8') : '', output: result.stdout + result.stderr };
  }

  it('does nothing outside the cloud', async () => {
    const result = await start({ CLAUDE_CODE_REMOTE: '' });
    expect([result.status, result.calls, result.envFile]).toEqual([0, [], '']);
  });

  it('loads nvm while Node 24 is missing, installs it, installs packages, builds, installs the Bundle and keeps Node on the path', async () => {
    const result = await start({});
    expect(result.status, result.output).toBe(0);
    expect(result.calls.filter(line => !line.startsWith('nvm which'))).toEqual([
      'nvm install 24', 'nvm use 24', 'npm ci', 'npm run build', expect.stringMatching(/^node scripts\/cloud-factory\.mjs session --home .+ --checkout .+/),
    ]);
    expect(result.envFile).toContain('export PATH="/opt/stand-in/bin:$PATH"');
  });

  it('stops at a failed build', async () => {
    const result = await start({ FAIL: 'run build' });
    expect(result.status).not.toBe(0);
    expect(result.calls.at(-1)).toBe('npm run build');
  });
});

describe.skipIf(!BASH)('the session start script and an old checkout', () => {
  const posix = (file: string) => file.split(path.sep).join('/');
  const SCRIPT_FILE = 'scripts/cloud-session-start.sh';
  // the fields of the documented input, over several lines, with a title that could mislead a simple search
  const STARTUP = `${JSON.stringify({
    session_id: 'abc123', transcript_path: '/home/u/.claude/projects/p/abc123.jsonl', cwd: '/home/u/p', hook_event_name: 'SessionStart',
    source: 'startup', model: 'claude-opus-5', session_title: 'a {title} with "source":"resume" and } in "quotes"',
  }, null, 2)}\n`;
  const SAID = /checkout is old|could not be checked|brought up to date/;
  let origin: string, work: string, clone: string, bin: string, log: string, env: NodeJS.ProcessEnv, script: string;

  const git = (folder: string, ...args: string[]) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const tip = () => git(clone, 'rev-parse', 'HEAD');
  const known = () => git(clone, 'rev-parse', 'refs/remotes/origin/dev');

  /** A new bare origin and a seed repository that sends its commits there. */
  function seed(bare: string, folder: string) {
    execFileSync('git', ['init', '-q', '--bare', '--initial-branch=dev', bare], { env });
    execFileSync('git', ['init', '-q', '--initial-branch=dev', folder], { env });
    git(folder, 'remote', 'add', 'origin', posix(bare));
  }

  /** A commit on dev of the seed repository; `publish` also sends it to origin. */
  async function commit(files: Record<string, string>, publish = true): Promise<string> {
    for (const [name, text] of Object.entries(files)) {
      await fs.outputFile(path.join(work, name), text);
      git(work, 'add', '-f', '--', name);
    }
    git(work, 'commit', '-qm', Object.keys(files).join(' '));
    if (publish) git(work, 'push', '-q', 'origin', 'dev');
    return git(work, 'rev-parse', 'HEAD');
  }

  beforeEach(async () => {
    [origin, work, clone, bin, log] = ['origin.git', 'work', 'clone', 'bin', 'calls.log'].map(name => path.join(root, name)) as [string, string, string, string, string];
    const config = path.join(root, 'gitconfig');
    await fs.outputFile(config, '[user]\n\tname = t\n\temail = t@example.invalid\n[commit]\n\tgpgsign = false\n[core]\n\tautocrlf = false\n');
    env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|AGENTS_|CLAUDE_)/.test(name))),
      HOME: posix(home), XDG_CONFIG_HOME: posix(home), GIT_CONFIG_GLOBAL: posix(config), GIT_CONFIG_NOSYSTEM: '1',
    };
    script = (await fs.readFile(SCRIPT_FILE, 'utf8')).replace(/\r\n/g, '\n');
    for (const name of ['npm', 'node']) await fs.outputFile(path.join(bin, name), `#!/bin/sh\necho "${name} $*" >> "${posix(log)}"\n`, { mode: 0o755 });
    await fs.outputFile(path.join(root, 'nvm/nvm.sh'), `nvm() { echo "nvm $*" >> "${posix(log)}"; [ "$1" != which ] || echo /opt/stand-in/bin/node; }\n`);
    seed(origin, work);
    await commit({ [SCRIPT_FILE]: script, '.nvmrc': '24\n' }, false);
    await commit({ '.gitignore': 'ignored.txt\n', 'file.txt': 'one\n' });
    // shallow, as the clone of a cloud session is
    execFileSync('git', ['clone', '-q', '--depth', '1', '--branch', 'dev', pathToFileURL(origin).href, clone], { env });
  });

  /** Starts the script that the clone holds. `input: null` leaves stdin open for as long as the script runs. */
  async function start(input: string | null = STARTUP, extra: Record<string, string> = {}, project = clone) {
    await fs.remove(log);
    const envFile = path.join(root, 'env-file');
    const child = spawn(BASH!, ['-c', 'PATH="$(cd "$1" && pwd):$PATH" exec bash "$2"', 'x', posix(bin), posix(path.join(clone, SCRIPT_FILE))], {
      env: { ...env, CLAUDE_PROJECT_DIR: posix(project), CLAUDE_ENV_FILE: posix(envFile), AGENTS_NVM_DIR: posix(path.join(root, 'nvm')), CLAUDE_CODE_REMOTE: 'true', ...extra },
    });
    let output = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    child.stdin.on('error', () => {});
    if (input !== null) child.stdin.end(input);
    // 'close' also waits for every process that still holds the output open
    const status = await new Promise<number | null>(done => child.on('close', done));
    child.stdin.destroy();
    const calls = (await fs.pathExists(log)) ? (await fs.readFile(log, 'utf8')).trim().split('\n') : [];
    return { status, output, calls, envFile: (await fs.pathExists(envFile)) ? await fs.readFile(envFile, 'utf8') : '' };
  }
  const wentOn = (result: { status: number | null; calls: string[]; output: string }) => {
    expect(result.status, result.output).toBe(0);
    expect(result.calls.filter(line => line === 'npm ci' || line === 'npm run build')).toEqual(['npm ci', 'npm run build']);
  };

  it('brings dev up to date before anything is installed, and goes on with the new script', async () => {
    const before = tip();
    const next = await commit({ '.nvmrc': '25\n', [SCRIPT_FILE]: `${script}echo "the new script ran"\n` });
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(next);
    expect(git(clone, 'status', '--porcelain')).toBe('');
    expect(result.calls[0]).toBe('nvm install 25');
    expect(result.output.match(/the new script ran/g)).toHaveLength(1);
    expect(result.output).toContain(`brought up to date, from ${before.slice(0, 7)} to ${next.slice(0, 7)}`);
    expect(result.envFile).not.toContain('AGENTS_');
  });

  it('goes on with the installation itself when the updated dev no longer holds the script', async () => {
    git(work, 'rm', '-q', SCRIPT_FILE);
    git(work, 'commit', '-qm', 'remove the script');
    git(work, 'push', '-q', 'origin', 'dev');
    const next = git(work, 'rev-parse', 'HEAD');
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(next);
    expect(await fs.pathExists(path.join(clone, SCRIPT_FILE))).toBe(false);
    expect(result.output).toContain('brought up to date');
    expect(result.output).not.toMatch(/It was not updated|could not be checked/);
  });

  it('starts itself again only once, also when dev has moved on again meanwhile', async () => {
    const next = await commit({ [SCRIPT_FILE]: `${script}echo "the new script ran"\n` });
    await commit({ 'later.txt': 'later\n' }, false);
    git(work, 'update-ref', 'refs/heads/later', 'HEAD');
    // origin moves on right after the update, before the script starts again
    await fs.outputFile(path.join(clone, '.git/hooks/post-merge'), `#!/bin/sh\nunset GIT_DIR GIT_WORK_TREE\ngit -C "${posix(work)}" push -q origin later:dev\ngit -C "${posix(clone)}" fetch -q origin\n`, { mode: 0o755 });
    const result = await start();
    wentOn(result);
    expect(known()).not.toBe(next);
    expect(tip()).toBe(next);
    expect(result.output.match(/brought up to date/g)).toHaveLength(1);
    expect(result.output.match(/the new script ran/g)).toHaveLength(1);
    // the second run skips the whole step, so it says nothing either
    expect(result.output).not.toContain('checkout is old');
  });

  it.each([
    ['a new file that is not committed', /not committed/, async () => {
      git(clone, 'config', 'status.showUntrackedFiles', 'no');
      await fs.outputFile(path.join(clone, 'mine.txt'), 'mine\n');
    }],
    ['a changed file', /not committed/, async () => { await fs.outputFile(path.join(clone, 'file.txt'), 'mine\n'); }],
    ['a staged file', /not committed/, async () => {
      await fs.outputFile(path.join(clone, 'mine.txt'), 'mine\n');
      git(clone, 'add', 'mine.txt');
    }],
    ['a commit of its own', /commits of its own/, async () => { git(clone, 'commit', '-q', '--allow-empty', '-m', 'mine'); }],
    ['another branch', /branch mine is checked out/, async () => { git(clone, 'switch', '-qc', 'mine'); }],
    ['no branch', /no branch is checked out/, async () => { git(clone, 'switch', '-q', '--detach'); }],
    ['an ignored file that the update would overwrite', /Git refused.*ignored\.txt/, async () => {
      await fs.outputFile(path.join(clone, 'ignored.txt'), 'mine\n');
    }],
  ])('leaves a checkout with %s as it is and says that it is old', async (_, reason, prepare) => {
    await commit({ 'file.txt': 'two\n', 'ignored.txt': 'theirs\n' });
    await prepare();
    const state = async () => [tip(), git(clone, 'status', '--porcelain', '--untracked-files=all', '--ignored'), git(clone, 'diff', 'HEAD'),
      ...await Promise.all(['file.txt', 'mine.txt', 'ignored.txt'].map(async name => (await fs.pathExists(path.join(clone, name))) ? fs.readFile(path.join(clone, name), 'utf8') : null))];
    const before = await state();
    const result = await start();
    wentOn(result);
    expect(await state()).toEqual(before);
    const line = result.output.split('\n').filter(text => SAID.test(text));
    expect(line, result.output).toHaveLength(1);
    expect(line[0]).toContain('The checkout is old: it lacks 1 change of origin/dev.');
    expect(line[0]).toMatch(reason);
  });

  it.each([
    ['up to date', () => {}],
    ['only ahead', () => { git(clone, 'commit', '-q', '--allow-empty', '-m', 'mine'); }],
  ])('says nothing when the checkout is %s', async (_, prepare) => {
    prepare();
    const before = tip();
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(before);
    expect(result.output).not.toMatch(SAID);
  });

  it.each([
    ...['resume', 'clear', 'compact', 'fork'].map(source => [source, JSON.stringify({ source })]),
    ['no source', JSON.stringify({ hook_event_name: 'SessionStart' })],
    ['a source in an inner object only', JSON.stringify({ extra: { source: 'startup' } })],
    ['the word startup in a title', JSON.stringify({ session_title: 'x "source":"startup"', source: 'resume' })],
    ['the word startup in a title and no source', JSON.stringify({ session_title: '{"source":"startup"}' })],
    ['broken JSON', '{"source":"startup"'],
    ['JSON that is cut off after an inner object', '{"source":"startup","extra":{}'],
    ['no JSON', 'source startup'],
    ['empty input', ''],
  ])('changes nothing in the checkout or its refs for %s', async (_, input) => {
    await commit({ 'file.txt': 'two\n' });
    const before = [tip(), known()];
    const result = await start(input);
    wentOn(result);
    expect([tip(), known()]).toEqual(before);
    expect(result.output).not.toMatch(SAID);
  });

  it('says from the last fetch that the checkout is old when a session is resumed', async () => {
    await commit({ 'file.txt': 'two\n' });
    git(clone, 'fetch', '-q', 'origin');
    const before = tip();
    const result = await start(JSON.stringify({ source: 'resume' }));
    wentOn(result);
    expect(tip()).toBe(before);
    expect(result.output).toContain('The checkout is old: it lacks 1 change of origin/dev, as of the last fetch.');
  });

  it('goes on and says so when origin cannot be reached', async () => {
    git(clone, 'remote', 'set-url', 'origin', posix(path.join(root, 'gone.git')));
    const before = tip();
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(before);
    expect(result.output).toContain('It could not be checked whether the checkout is old');
  });

  it('says from the last fetch that the checkout is old when origin cannot be reached, and updates nothing', async () => {
    await commit({ 'file.txt': 'two\n' });
    await commit({ 'file.txt': 'three\n' });
    git(clone, 'fetch', '-q', 'origin');
    git(clone, 'remote', 'set-url', 'origin', posix(path.join(root, 'gone.git')));
    const before = tip();
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(before);
    expect(result.output).toContain('The checkout is old: it lacks 2 changes of origin/dev, as of the last fetch. It was not updated: dev could not be fetched from origin.');
    expect(result.output).not.toMatch(/could not be checked|brought up to date/);
  });

  /** A branch forked before the shallow boundary of the clone, merged into dev: one change, more commits than that. */
  async function mergeOldSideBranch(): Promise<string> {
    git(work, 'switch', '-qc', 'side', 'HEAD~1');
    await commit({ 'side.txt': 'side\n' }, false);
    git(work, 'switch', '-q', 'dev');
    git(work, 'merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    git(work, 'push', '-q', 'origin', 'dev');
    return git(work, 'rev-parse', 'HEAD');
  }

  it('counts a merged side branch as one change in a shallow clone', async () => {
    await mergeOldSideBranch();
    await fs.outputFile(path.join(clone, 'mine.txt'), 'mine\n');
    const before = tip();
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(before);
    expect(result.output).toContain('The checkout is old: it lacks 1 change of origin/dev. It was not updated');
  });

  it('brings a shallow clone up to date over a merged side branch', async () => {
    const next = await mergeOldSideBranch();
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(next);
    expect(result.output).toContain('brought up to date');
  });

  it.skipIf(process.platform === 'win32')('ends a fetch that never answers, with its children, and goes on', async () => {
    const pid = path.join(root, 'pid');
    git(clone, 'config', 'remote.origin.uploadpack', `echo $$ > "${pid}"; exec sleep 600 #`);
    const result = await start(STARTUP, { AGENTS_FETCH_SECONDS: '5' });
    wentOn(result);
    expect(result.output).toContain('It could not be checked whether the checkout is old');
    const server = Number(await fs.readFile(pid, 'utf8'));
    // a killed process stays listed as a zombie until somebody reaps it
    await expect.poll(() => spawnSync('ps', ['-o', 'stat=', '-p', String(server)], { encoding: 'utf8' }).stdout.trim()).toMatch(/^(Z.*)?$/);
  }, 60_000);

  it('goes on when stdin is never closed', async () => {
    wentOn(await start(null));
  }, 60_000);

  it('goes on and says so when the folder is no Git checkout', async () => {
    const plain = path.join(root, 'plain');
    await fs.outputFile(path.join(plain, '.nvmrc'), '24\n');
    const result = await start(STARTUP, {}, plain);
    wentOn(result);
    expect(result.output).toContain('It could not be checked whether the checkout is old');
  });

  it('goes on and says so when there is no common history with origin', async () => {
    // a second origin with a history of its own
    const other = path.join(root, 'other.git');
    work = path.join(root, 'other-work');
    seed(other, work);
    await commit({ 'other.txt': 'another history\n' });
    git(clone, 'remote', 'set-url', 'origin', pathToFileURL(other).href);
    const before = tip();
    const result = await start();
    wentOn(result);
    expect(tip()).toBe(before);
    expect(result.output).toContain('It could not be checked whether the checkout is old');
  });
});

describe('the pin check as a cloud session would run it', () => {
  const DETECT = path.resolve('registry/skills/workflow-follow-pins/scripts/detect-pins.mjs');
  const base = (id: string, kind: string, name: string, source: string, pin: object) =>
    ({ id, kind, name, source, pin, status: 'current', policy: {}, usedBy: [], nextReview: '2026-01-01' });
  const list = { entries: [
    base('npm-same', 'npm', 'demo', 'https://github.com/other/demo', { version: '1.0.0', publishedAt: '2026-01-01' }),
    base('commit', 'git-commit', 'other/skills', 'https://github.com/other/skills', { commit: 'a'.repeat(40), publishedAt: '2026-01-01' }),
    base('release', 'github-release', 'other/tool', 'https://github.com/other/tool', { tag: 'v1', commit: 'b'.repeat(40), publishedAt: '2026-01-01' }),
  ] };
  // The worst case: the registries answer, and nothing about another repository does (api.github.com, github.com, gh, git).
  const STAND_IN = `import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
childProcess.execFile = (file, args, options, done) => done(new Error('refused'), '', 'gh: HTTP 403');
syncBuiltinESMExports();
globalThis.fetch = async url => {
  const host = new URL(url).host;
  if (host === 'registry.npmjs.org') return Response.json({ 'dist-tags': { latest: '1.0.0' }, repository: 'https://github.com/other/demo', versions: { '1.0.0': {} }, time: { '1.0.0': '2026-01-01' } });
  if (host === 'api.osv.dev') return Response.json(String(url).endsWith('querybatch') ? { results: [] } : {});
  return new Response('', { status: 403 });
};
`;

  async function detectPins(...args: string[]) {
    await fs.outputJson(path.join(checkout, 'registry/tested-pins.json'), list);
    const standIn = path.join(root, 'stand-in.mjs');
    await fs.outputFile(standIn, STAND_IN);
    return spawnSync(process.execPath, ['--import', pathToFileURL(standIn).href, DETECT, '--root', checkout, '--today', '2026-12-29', ...args], { encoding: 'utf8', windowsHide: true });
  }

  it('says what is due from the list alone', async () => {
    const result = await detectPins('--due');
    expect([result.status, result.stderr]).toEqual([0, '']);
    expect(result.stdout).toContain('3 tested pins are due');
  });

  it.each([[[]], [['--gh']]])('counts no row as "nothing newer" when its repository is refused %j', async extra => {
    const out = path.join(root, 'out');
    const result = await detectPins('--out', out, ...extra);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Checked 3 rows on 2026-12-29: 0 with nothing newer, 0 with something newer, 3 not read.');
    const { records } = await fs.readJson(path.join(out, 'detect.json'));
    expect(records.map((record: { ok: boolean; need: unknown }) => [record.ok, record.need])).toEqual([[false, null], [false, null], [false, null]]);
    // only pages of api.github.com can be handed in by a connected server
    const { pages } = await fs.readJson(path.join(out, 'unread-pages.json'));
    for (const page of pages) expect(page.url).toMatch(/^https:\/\/api\.github\.com\/repos\/other\//);
  });
});

describe('the session start script and the guide', () => {
  it('installs only in the cloud, after the build', async () => {
    const text = (await fs.readFile('scripts/cloud-session-start.sh', 'utf8')).replace(/\r\n/g, '\n');
    expect(text.indexOf('exit 0')).toBeLessThan(text.indexOf('cloud-factory.mjs'));
    expect(text.indexOf('npm run build')).toBeLessThan(text.indexOf('node scripts/cloud-factory.mjs session --home "$HOME" --checkout "$PWD"'));
  });

  it('keeps the main agent out of the committed settings', async () => {
    expect(await fs.readJson('.claude/settings.json')).not.toHaveProperty('agent');
  });

  it('names the setup text, the sites and the two kinds of session', async () => {
    const guide = (await fs.readFile('docs/agent-factory-in-the-cloud.md', 'utf8')).replace(/\r\n/g, '\n');
    for (const text of ['node scripts/cloud-factory.mjs setup --home "$HOME"', 'api.osv.dev\nosv.dev\nhuggingface.co\n*.huggingface.co', 'never gets access to the maintainer\'s computer', 'Let cloud sessions use this computer', '**State: Tried twice in the cloud, on 2026-12-29.**']) expect(guide).toContain(text);
  });

  it('starts with at most ten steps for the maintainer and says what was not confirmed', async () => {
    const guide = (await fs.readFile('docs/agent-factory-in-the-cloud.md', 'utf8')).replace(/\r\n/g, '\n');
    const steps = guide.split('\n## What the maintainer does\n')[1]!.split('\n## ')[0]!.split('\n').filter(line => /^\d+\. /.test(line));
    expect(steps.length).toBeGreaterThan(4);
    expect(steps.length).toBeLessThanOrEqual(10);
    expect(guide.indexOf('## What the maintainer does')).toBe(guide.indexOf('\n## ') + 1);
    for (const text of ['branch `dev`', 'saved workflow', 'the file ends with the session', 'does not read outside sites', 'not confirmed', 'a hook of the main session gets the lead\'s name in the cloud when the `agent` setting chose it']) expect(guide).toContain(text);
    expect(guide).not.toContain('takes no answers');
    const cloud = await fs.readFile('registry/skills/workflow-follow-pins/references/cloud.md', 'utf8');
    for (const text of ['{ "answers": "<out>" }', 'take-answer.mjs --out <out>']) expect(cloud).toContain(text);
  });
});
