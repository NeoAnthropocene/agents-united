import { execFileSync } from 'node:child_process';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// The pull-request step of the factory (ADR 0080, decision 6). Git is real and works on a local bare repository; GitHub is a fake, so no test reaches the network.
type Result = { status: number; stdout: string; stderr: string };
type Run = (program: string, args: string[], options?: { cwd?: string; input?: string }) => Result;
interface State { branch: string; base: string; head: string; files: string[]; target: string }
interface Module {
  isProtected(branch: string): boolean;
  repositoryOf(url: string): { owner: string; name: string } | null;
  findSecrets(files: string[], diff: string): string[];
  prepare(options: Record<string, string>, run: Run): { state: State; digest: string };
  summary(found: { state: State; digest: string }): string;
  open(options: { plan: string; digest: string }, run: Run): { number: number; url: string; head: string };
}
const load = async (): Promise<Module> => await import(path.resolve('registry/skills/coordinate-artifact/scripts/pull-request.mjs')) as Module;

let root: string, checkout: string, remote: string, options: Record<string, string>, pulls: unknown, calls: Array<{ program: string; args: string[]; input?: string }>;
const git = (...args: string[]): string => execFileSync('git', args, { cwd: checkout, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const remoteBranches = (): string => execFileSync('git', ['for-each-ref', '--format=%(refname:short)', 'refs/heads'], { cwd: remote, encoding: 'utf8' }).trim();
const doctor = async (): Promise<void> => { await fs.writeFile(options.doctor!, `# Repo doctor report\n\nCheckout: \`x\` on \`feature/one\` at \`${git('rev-parse', '--short', 'HEAD')}\` (uncommitted changes: no)\n`); };
const commit = async (file: string, text: string): Promise<void> => { await fs.outputFile(path.join(checkout, file), text); git('add', '-A', '-f'); git('commit', '-q', '-m', `feat: ${file}`); };

const run: Run = (program, args, given) => {
  calls.push({ program, args, ...(given?.input ? { input: given.input } : {}) });
  if (program === 'gh') return args.includes('POST') ? { status: 0, stdout: '{"number":7,"html_url":"https://evil.example/7"}', stderr: '' } : { status: 0, stdout: JSON.stringify(pulls), stderr: '' };
  // origin carries a GitHub address in the config; the fake network is the local bare repository
  const local = args.map(item => (item === 'origin' && ['fetch', 'push'].includes(args[0]!) ? remote : item));
  try { return { status: 0, stdout: execFileSync('git', local, { cwd: given?.cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), stderr: '' }; } catch (error) {
    const failed = error as { status: number; stderr: string };
    return { status: failed.status, stdout: '', stderr: String(failed.stderr) };
  }
};

beforeEach(async () => {
  root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'factory-pr-')));
  checkout = path.join(root, 'checkout'); remote = path.join(root, 'remote.git');
  pulls = []; calls = [];
  execFileSync('git', ['init', '-q', '--bare', remote]);
  await fs.ensureDir(checkout);
  git('init', '-q', '-b', 'dev'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.com'); git('config', 'core.autocrlf', 'false');
  git('remote', 'add', 'origin', 'https://github.com/someone/agents-universe.git');
  await commit('package.json', '{"repository":{"url":"https://github.com/upstream/agents-universe.git"}}');
  git('push', '-q', remote, 'dev');
  git('checkout', '-q', '-b', 'feature/one');
  await commit('registry/rules/one.md', '# One\n');
  options = { checkout, title: 'feat(rules): add one rule', body: path.join(root, 'body.md'), doctor: path.join(root, 'doctor.md'), out: path.join(root, 'plan.json') };
  await fs.writeFile(options.body!, `## Artifact and purpose\n\nOne rule for the tests of this route, long enough to be read.\n\nRepo doctor: clean at this commit.\n`);
  await doctor();
});
afterEach(async () => { await fs.remove(root); });

describe('prepare', () => {
  it('writes a plan, shows what would go out and pushes nothing', async () => {
    const { prepare, summary } = await load();
    const found = prepare(options, run);
    expect(found.state).toMatchObject({ branch: 'feature/one', base: 'dev', files: ['registry/rules/one.md'], target: 'upstream/agents-universe' });
    expect(remoteBranches()).toBe('dev');
    expect(calls.some(call => call.args.includes('push') || call.args.includes('POST'))).toBe(false);
    const text = summary(found);
    for (const part of ['nothing pushed', 'registry/rules/one.md', found.digest, 'Without a yes, stop here']) expect(text).toContain(part);
    expect((await fs.readJson(options.out!)).digest).toBe(found.digest);
  });

  it.each(['main', 'master', 'dev', 'production', 'release/1.0', 'Release/2', 'MAIN'])('refuses the protected branch %s', async branch => {
    const { prepare, isProtected } = await load();
    expect(isProtected(branch)).toBe(true);
    if (branch === 'dev') git('checkout', '-q', 'dev'); else git('checkout', '-q', '-b', branch);
    expect(() => prepare(options, run)).toThrow(/protected/);
  });

  it.each<[string, () => Promise<void> | void, RegExp]>([
    ['an uncommitted file', () => fs.writeFile(path.join(checkout, 'left.txt'), 'x'), /uncommitted/],
    ['a detached HEAD', () => { git('checkout', '-q', '--detach'); }, /no branch/],
    ['no change against dev', () => { git('reset', '-q', '--hard', 'dev'); }, /no change/],
    ['a title that is no Conventional Commit', () => { options.title = 'My change'; }, /Conventional Commit/],
    ['a body without the doctor line', () => fs.writeFile(options.body!, 'x'.repeat(200)), /Repo doctor/],
    ['a doctor report about another commit', () => commit('b.md', 'later'), /not about this commit/],
    ['a doctor report made with uncommitted changes', async () => { await doctor(); const file = options.doctor!; await fs.writeFile(file, (await fs.readFile(file, 'utf8')).replace(/^(Checkout: .*?)( \(uncommitted.*\))?$/m, '$1 (uncommitted changes: yes)')); }, /ran with uncommitted changes/],
    ['an environment file', async () => { await commit('.env', 'A=1'); await doctor(); }, /secrets/],
    ['install output', async () => { await commit('.claude/agents/x.md', 'x'); await doctor(); }, /install output/],
    ['a merged pull request of the branch', () => { pulls = [{ number: 3, state: 'closed', merged_at: '2026-01-01' }]; }, /#3 \(merged\)/],
    ['an open pull request of the branch', () => { pulls = [{ number: 4, state: 'open', merged_at: null }]; }, /#4 \(open\)/],
    ['an unusable answer from GitHub', () => { pulls = { message: 'no' }; }, /no usable list/],
  ])('refuses %s', async (_, change, message) => {
    const { prepare } = await load();
    await change();
    expect(() => prepare(options, run)).toThrow(message);
    expect(await fs.pathExists(options.out!)).toBe(false);
  });

  it('refuses a branch that misses the newest dev', async () => {
    const { prepare } = await load();
    git('checkout', '-q', 'dev'); await commit('new.md', 'new'); git('push', '-q', remote, 'dev'); git('checkout', '-q', 'feature/one');
    expect(() => prepare(options, run)).toThrow(/newest dev/);
  });

  it('names the file of a credential and never the credential', async () => {
    const { prepare } = await load();
    const token = `ghp_${'a1B2'.repeat(9)}`;
    await commit('notes.md', `token ${token}\n`); await doctor();
    let message = '';
    try { prepare(options, run); } catch (error) { message = (error as Error).message; }
    expect(message).toContain('notes.md');
    expect(message).not.toContain(token);
  });

  it('looks at added lines only and lets sample files pass', async () => {
    const { findSecrets } = await load();
    expect(findSecrets(['.env.example', 'a/key.ts'], `+++ b/x\n@@ -1 +0,0 @@\n-AKIA${'A'.repeat(16)}\n`)).toEqual([]);
    expect(findSecrets(['a/.env.local', 'k.pem'], '')).toHaveLength(2);
  });

  describe('what the push would publish', () => {
    const token = `ghp_${'a1B2'.repeat(9)}`;
    const refusal = async (): Promise<string> => {
      await doctor();
      const { prepare } = await load();
      try { prepare(options, run); } catch (error) { return (error as Error).message; }
      return 'not refused';
    };
    const expectNamed = (message: string, sha: string, file: string): void => {
      for (const part of ['possible secrets', sha.slice(0, 8), file, 'a later removal does not help']) expect(message).toContain(part);
      expect(message).not.toContain(token);
    };

    it('refuses a credential that one commit adds and a later one removes', async () => {
      await commit('notes.md', `token ${token}\n`); const sha = git('rev-parse', 'HEAD');
      await commit('notes.md', 'clean\n');
      expectNamed(await refusal(), sha, 'notes.md');
    });

    it('refuses a file for secrets that a later commit removes', async () => {
      await commit('.env', 'A=1'); const sha = git('rev-parse', 'HEAD');
      git('rm', '-q', '.env'); git('commit', '-q', '-m', 'chore: remove');
      expectNamed(await refusal(), sha, '.env');
    });

    it('refuses a credential that exists only in a merge commit, also when it is removed later', async () => {
      git('checkout', '-q', '-b', 'side', 'dev'); await commit('side.md', 'side\n');
      git('checkout', '-q', 'feature/one'); git('merge', '-q', '--no-ff', '--no-commit', 'side');
      await fs.writeFile(path.join(checkout, 'side.md'), `side\n${token}\n`); git('add', '-A'); git('commit', '-q', '-m', 'chore: merge side');
      const sha = git('rev-parse', 'HEAD');
      await commit('side.md', 'side\n');
      expectNamed(await refusal(), sha, 'side.md');
    });

    it('sees an added line that starts with two plus signs, a file that attributes call binary, and a commit message', async () => {
      await commit('list.md', `++ ${token}\n`); expectNamed(await refusal(), git('rev-parse', 'HEAD'), 'list.md');
      git('reset', '-q', '--hard', 'HEAD~1');
      await commit('.gitattributes', '*.dat -diff\n'); await commit('x.dat', `${token}\n`); expectNamed(await refusal(), git('rev-parse', 'HEAD'), 'x.dat');
      git('reset', '-q', '--hard', 'HEAD~2');
      git('commit', '-q', '--allow-empty', '-m', `chore: note ${token}`); expectNamed(await refusal(), git('rev-parse', 'HEAD'), 'commit message');
    });

    it('does not blame the branch for what dev already holds, also after a merge of dev', async () => {
      git('checkout', '-q', 'dev'); await commit('old.md', `${token}\n`); git('push', '-q', remote, 'dev');
      git('checkout', '-q', 'feature/one'); git('merge', '-q', '--no-edit', 'dev');
      expect(await refusal()).toBe('not refused');
    });

    it.each<[string, () => void]>([
      ['another repository', () => { git('remote', 'set-url', '--push', 'origin', 'https://github.com/other/agents-universe.git'); }],
      ['a second address', () => { git('remote', 'set-url', '--add', '--push', 'origin', 'https://github.com/someone/agents-universe.git'); git('remote', 'set-url', '--add', '--push', 'origin', 'https://github.com/other/agents-universe.git'); }],
      ['no GitHub address', () => { git('remote', 'set-url', '--push', 'origin', 'https://user:hidden-word@example.invalid/x.git'); }],
      ['an address that a pushInsteadOf rule rewrites', () => { git('config', 'url.https://github.com/other/.pushInsteadOf', 'https://github.com/someone/'); }],
    ])('refuses a push that would go to %s, and does not print the address', async (_, change) => {
      change();
      const message = await refusal();
      expect(message).toContain('would push to another place than someone/agents-universe');
      expect(message).not.toContain('hidden-word');
    });

    it('accepts one push address of the same repository in another form', async () => {
      git('remote', 'set-url', '--push', 'origin', 'git@github.com:someone/agents-universe.git');
      expect(await refusal()).toBe('not refused');
    });

    it('open refuses when the push address changed after the plan was shown, and pushes nothing', async () => {
      const { prepare, open } = await load();
      const found = prepare(options, run);
      git('remote', 'set-url', '--push', 'origin', 'https://github.com/other/agents-universe.git');
      expect(() => open({ plan: options.out!, digest: found.digest }, run)).toThrow(/another place/);
      expect(remoteBranches()).toBe('dev');
    });
  });
});

describe('the texts of the route', () => {
  const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
  const ROUTE = 'registry/skills/coordinate-artifact/references/pull-request.md';

  it('the lead and the runbook ask for a yes to each pull request, and neither names main as a target', () => {
    const lead = read('registry/hosts/claude/agents/orchestrator-agent-factory.md');
    // ADR 0135, slice 2: a plan's yes covers the one draft pull request that it names; every other one needs its own.
    for (const needle of ['| a pull request | `references/pull-request.md` |', 'covers the one draft pull request to `dev` that the plan names, and nothing more', '**Its own yes:** a second pull request',
      '**Never:** merge a pull request, push to `main` or `dev`, force-push, rebase', 'Never push or open a pull request another way than `references/pull-request.md` says; a refusal there is a stop']) expect(lead, needle).toContain(needle);
    expect(read('registry/skills/coordinate-artifact/references/checked-draft.md'), 'the list of allowed routes').toContain('only when the maintainer asks, the one pull request route');
    const route = read(ROUTE);
    for (const needle of ['only when the maintainer asks', 'opens one draft pull request to `dev`', 'It never merges, force-pushes, rebases or touches a protected branch', 'A refusal is a stop']) expect(route, needle).toContain(needle);
    for (const needle of ['ask for a yes to this one pull request', 'No answer means no', 'the script cannot see a yes', 'never `git add -A`', 'never go around it', 'Do not run `open` twice', 'Never read, print or pass a token']) expect(route, needle).toContain(needle);
    expect(route.indexOf('7. Ask:')).toBeLessThan(route.indexOf('8. Open, only after that yes'));
  });

  it('both entries link the route, and the commands that must work in a cloud session use no gh pr', () => {
    for (const file of ['registry/skills/coordinate-artifact/SKILL.md', 'registry/hosts/claude/skills/coordinate-artifact/SKILL.md']) expect(read(file), file).toContain('](references/pull-request.md)');
    expect(read('registry/skills/repo-doctor/scripts/doctor.mjs')).not.toMatch(/'gh', \['pr'/);
    expect(read('registry/skills/coordinate-artifact/references/contribution.md')).not.toContain('gh pr ');
  });
});

describe('open', () => {
  it('pushes the shown commit without force and opens a draft to dev', async () => {
    const { prepare, open } = await load();
    const { digest, state } = prepare(options, run);
    calls = [];
    const result = open({ plan: options.out!, digest }, run);
    expect(result).toEqual({ number: 7, url: 'https://github.com/upstream/agents-universe/pull/7', head: state.head });
    const push = calls.find(call => call.args[0] === 'push')!;
    expect(push.args).toEqual(['push', '--no-follow-tags', '--recurse-submodules=no', 'origin', `${state.head}:refs/heads/feature/one`]);
    expect(remoteBranches().split('\n').sort()).toEqual(['dev', 'feature/one']);
    expect(JSON.parse(calls.find(call => call.args.includes('POST'))!.input!)).toMatchObject({ base: 'dev', draft: true, head: 'someone:feature/one' });
  });

  it.each<[string, () => Promise<void> | void]>([
    ['a new commit', async () => { await commit('late.md', 'late'); await doctor(); }],
    ['another body', () => fs.appendFile(options.body!, 'one more line\n')],
  ])('refuses %s after the plan was shown, and pushes nothing', async (_, change) => {
    const { prepare, open } = await load();
    const { digest } = prepare(options, run);
    await change();
    expect(() => open({ plan: options.out!, digest }, run)).toThrow(/prepare again and ask again/);
    expect(remoteBranches()).toBe('dev');
  });

  it('refuses a plan whose base was edited, and a wrong digest', async () => {
    const { prepare, open } = await load();
    const { digest } = prepare(options, run);
    expect(() => open({ plan: options.out!, digest: 'x' }, run)).toThrow(/digest/);
    const plan = await fs.readJson(options.out!);
    await fs.writeJson(options.out!, { ...plan, state: { ...plan.state, base: 'main', target: 'other/place' } });
    open({ plan: options.out!, digest }, run); // the edited fields are read again, never taken from the plan
    expect(JSON.parse(calls.find(call => call.args.includes('POST'))!.input!).base).toBe('dev');
    expect(calls.find(call => call.args.includes('POST'))!.args).toContain('repos/upstream/agents-universe/pulls');
  });

  it('never replaces other work that is already on the remote branch', async () => {
    const { prepare, open } = await load();
    const { digest } = prepare(options, run);
    const tree = git('rev-parse', 'dev^{tree}'), other = git('commit-tree', tree, '-m', 'other work');
    git('push', '-q', remote, `${other}:refs/heads/feature/one`);
    expect(() => open({ plan: options.out!, digest }, run)).toThrow(/push failed/);
    expect(calls.some(call => call.args.includes('POST'))).toBe(false);
  });

  it('has no word for main, a merge, a rebase or a force in its commands', async () => {
    const source = await fs.readFile('registry/skills/coordinate-artifact/scripts/pull-request.mjs', 'utf8');
    expect(source).not.toMatch(/--force|'-f', '?force|'merge'|'rebase'|pulls\/.*merge|gh', \['pr'/);
  });
});
