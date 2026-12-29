import fs from 'fs-extra';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';

// The labels that the issue forms name, and the script that creates the missing ones. GitHub is a fake, so no test reaches the network.
type Result = { status: number; stdout: string; stderr: string };
type Run = (program: string, args: string[], options?: { input?: string }) => Result;
interface Label { name: string; color: string; description: string }
interface Module { main(argv: string[], run: Run): { code: number; out: string; err: string } }
const load = async (): Promise<Module> => await import(path.resolve('scripts/github-labels.mjs')) as Module;

const wanted = fs.readJsonSync(path.resolve('.github/labels.json')) as Label[];
const NAMES = ['triage', 'proposal', 'catalog', 'agent', 'skill', 'workflow', 'bundle'];
// The labels that GitHub gives every new repository.
const GITHUB_DEFAULTS = ['bug', 'documentation', 'duplicate', 'enhancement', 'good first issue', 'help wanted', 'invalid', 'question', 'wontfix'];

interface Fake { run: Run; labels: Label[]; calls: Array<{ args: string[]; input?: string }>; posts(): Label[] }
const fake = (start: Label[], broken: { read?: Result; post?: Result; lose?: boolean } = {}): Fake => {
  const labels = [...start];
  const calls: Fake['calls'] = [];
  const posts = (): Label[] => calls.filter((call) => call.args.includes('POST')).map((call) => JSON.parse(call.input!) as Label);
  const run: Run = (program, args, options) => {
    expect(program).toBe('gh');
    calls.push({ args, ...(options?.input ? { input: options.input } : {}) });
    if (args.includes('POST')) {
      if (broken.post) return broken.post;
      if (!broken.lose) labels.push(JSON.parse(options!.input!) as Label);
      return { status: 0, stdout: '{}', stderr: '' };
    }
    return broken.read ?? { status: 0, stdout: labels.map((label) => JSON.stringify(label)).join('\n'), stderr: '' };
  };
  return { run, labels, calls, posts };
};
const digestOf = (out: string): string => /--create --digest ([0-9a-f]{64})/.exec(out)![1]!;

describe('.github/labels.json', () => {
  it('holds the seven labels, each with a colour and a short description', () => {
    expect(wanted.map((label) => label.name).sort()).toEqual([...NAMES].sort());
    for (const label of wanted) {
      expect(label.color).toMatch(/^[0-9a-f]{6}$/);
      expect(label.description.length).toBeGreaterThan(0);
      expect(label.description.length).toBeLessThanOrEqual(100);
    }
  });

  it('knows every label that an issue form names', () => {
    const folder = path.resolve('.github/ISSUE_TEMPLATE');
    const known = new Set([...wanted.map((label) => label.name), ...GITHUB_DEFAULTS]);
    const named = fs.readdirSync(folder).flatMap((file) => (YAML.parse(fs.readFileSync(path.join(folder, file), 'utf8')) as { labels?: string[] }).labels ?? []);
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !known.has(name))).toEqual([]);
  });
});

describe('scripts/github-labels.mjs', () => {
  const [first, second, ...rest] = wanted as [Label, Label, ...Label[]];
  // one label is missing, one has another colour, one unrelated label exists
  const start: Label[] = [{ ...second, color: '000000' }, ...rest, { name: 'mine', color: 'ffffff', description: 'kept' }];

  it('reads with GET only, plans, and changes nothing', async () => {
    const { main } = await load();
    const github = fake(start);
    const { code, out } = main([], github.run);
    expect(code).toBe(0);
    expect(out).toContain('NeoAnthropocene/agents-universe');
    expect(out).toContain(`missing: ${first.name}`);
    expect(out).toContain(`differs: ${second.name}`);
    expect(out).toContain(`fine: ${rest[0]!.name}`);
    expect(out).not.toContain('mine');
    expect(digestOf(out)).toBeTruthy();
    expect(github.calls).toHaveLength(1);
    expect(github.calls[0]!.args).toEqual(expect.arrayContaining(['api', '--paginate', '--method', 'GET', 'repos/NeoAnthropocene/agents-universe/labels?per_page=100']));
  });

  it('creates only the missing labels, reads back and reports', async () => {
    const { main } = await load();
    const github = fake(start);
    const digest = digestOf(main([], github.run).out);
    const { code, out } = main(['--create', '--digest', digest], github.run);
    expect(code).toBe(0);
    expect(github.posts()).toEqual([first]);
    expect(out).toContain(`created: ${first.name}`);
    expect(github.calls.at(-1)!.args).toContain('GET');
    for (const call of github.calls) for (const method of ['PATCH', 'PUT', 'DELETE']) expect(call.args).not.toContain(method);
    expect(github.labels.find((label) => label.name === second.name)!.color).toBe('000000');
  });

  it('matches names without case, as GitHub does', async () => {
    const { main } = await load();
    const github = fake(wanted.map((label) => ({ ...label, name: label.name.toUpperCase() })));
    expect(main([], github.run).out).not.toContain('missing:');
  });

  it('refuses when the labels changed after the plan, and creates nothing', async () => {
    const { main } = await load();
    const github = fake(start);
    const digest = digestOf(main([], github.run).out);
    github.labels.push({ ...first });
    const { code, err } = main(['--create', '--digest', digest], github.run);
    expect(code).toBe(1);
    expect(err).toMatch(/plan changed/);
    expect(github.posts()).toEqual([]);
  });

  it.each<[string, Result]>([
    ['fails', { status: 1, stdout: '', stderr: 'HTTP 401' }],
    ['answers with no JSON', { status: 0, stdout: '<html>', stderr: '' }],
    ['answers with something else', { status: 0, stdout: '{"message":"Not Found"}', stderr: '' }],
  ])('stops when the read %s: a failed read is not "none exist"', async (_, read) => {
    const { main } = await load();
    const github = fake([], { read });
    for (const argv of [[], ['--create', '--digest', 'a'.repeat(64)]]) {
      const { code, out, err } = main(argv, github.run);
      expect(code).toBe(1);
      expect(out).not.toContain('missing:');
      expect(err).toMatch(/could not read/);
    }
    expect(github.posts()).toEqual([]);
  });

  it('reports a create that fails', async () => {
    const { main } = await load();
    const github = fake(start, { post: { status: 1, stdout: '', stderr: 'HTTP 403' } });
    const { code, err } = main(['--create', '--digest', digestOf(main([], github.run).out)], github.run);
    expect(code).toBe(1);
    expect(err).toContain('HTTP 403');
  });

  it('fails when the read back does not show a created label', async () => {
    const { main } = await load();
    const github = fake(start, { lose: true });
    const { code, err } = main(['--create', '--digest', digestOf(main([], github.run).out)], github.run);
    expect(code).toBe(1);
    expect(err).toContain(first.name);
  });

  it.each([
    [['--create']], [['--digest', 'a'.repeat(64)]], [['--create', '--digest']], [['--create', '--digest', 'short']], [['--delete']], [['extra']],
  ])('exits 2 on wrong usage %j and calls nothing', async (argv) => {
    const { main } = await load();
    const github = fake(start);
    expect(main(argv, github.run).code).toBe(2);
    expect(github.calls).toEqual([]);
  });
});
