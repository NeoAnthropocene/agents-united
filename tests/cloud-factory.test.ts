import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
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
    for (const text of ['node scripts/cloud-factory.mjs setup --home "$HOME"', 'api.osv.dev\nosv.dev\nhuggingface.co\n*.huggingface.co', 'never gets access to the maintainer\'s computer', 'Let cloud sessions use this computer', 'Not tried in the cloud yet']) expect(guide).toContain(text);
  });
});
