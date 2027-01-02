import nodeFs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CODEX_GUARD_HOOK } from '../src/core/codex-guard-entry.js';
import { askCodexTrust, judgeCodexHooks } from '../src/core/codex-guard-trust.js';
import type { WatchedRunner } from '../src/core/process-runner.js';
import { alive } from './helpers/alive.js';
import { OUR_HOOK, fakeAppServer } from './helpers/fake-app-server.js';

/** What `agents start` asks Codex's app server about the trust in our guard, with a fake app server and no built program. */

// A folder that is there: the paths of the answer are compared as the disk has them.
const HERE = nodeFs.realpathSync.native(process.cwd());
const HOOKS_FILE = path.join(HERE, '.codex', 'hooks.json');
const mine = (change: Record<string, unknown> = {}): Record<string, unknown> => ({ ...OUR_HOOK, sourcePath: HOOKS_FILE, ...change });
const listed = (...hooks: unknown[]): unknown => ({ data: [{ cwd: HERE, hooks, warnings: [], errors: [] }] });
const judged = (result: unknown, off = false, entries = 1): string => judgeCodexHooks(result, { root: HERE, off, entries, ours: file => file === HOOKS_FILE });
const withErrors = (errors: unknown, ...hooks: unknown[]): unknown => ({ data: [{ cwd: HERE, hooks, warnings: [], errors }] });

describe('judging the answer', () => {
  it.each([
    ['trusted', [mine()]],
    ['trusted', [mine({ trustStatus: 'managed' })]],
    ['untrusted', [mine({ trustStatus: 'untrusted' })]],
    ['untrusted', [mine({ trustStatus: 'modified' })]],
    ['off', [mine({ enabled: false })]],
    ['off', [mine({ enabled: false, trustStatus: 'untrusted' })]],
    ['unknown', [mine({ trustStatus: 'sometimes' })]],
    ['unknown', [mine(), mine({ trustStatus: 'sometimes' })]],
    // Several of ours: those that are enabled count, and all of them must be trusted.
    ['untrusted', [mine(), mine({ trustStatus: 'untrusted' })]],
    ['trusted', [mine(), mine({ enabled: false, trustStatus: 'untrusted' })]],
    ['missing', []],
  ])('%s for %j', (answer, hooks) => {
    expect(judged(listed(...hooks), false, Math.max(hooks.length, 1))).toBe(answer);
  });

  it.each([
    ['source', { source: 'user' }],
    ['event', { eventName: 'postToolUse' }],
    ['handler type', { handlerType: 'prompt' }],
    ['command', { command: `${OUR_HOOK.command} ` }],
    ['narrower matcher', { matcher: 'Bash' }],
    ['no matcher', { matcher: null }],
    ['other file', { sourcePath: path.join(HERE, 'sub', '.codex', 'hooks.json') }],
  ])('an entry with another %s is not ours', (_name, change) => {
    expect(judged(listed(mine(change)))).toBe('missing');
    // Where the config switches hooks off, that is why none of ours is there.
    expect(judged(listed(mine(change)), true)).toBe('off');
  });

  it.each([
    ['none of ours', []],
    ['a trusted one', [mine()]],
    ['an untrusted one', [mine({ trustStatus: 'untrusted' })]],
    ['one that is switched off', [mine({ enabled: false })]],
  ])('changed where the file does not hold our guard and Codex lists %s', (_name, hooks) => {
    expect(judged(listed(...hooks), false, 0)).toBe('changed');
  });

  it('comes to the file only after a bad answer and after config.toml', () => {
    expect(judged('text', false, 0)).toBe('unknown');
    expect(judged(listed(mine({ trustStatus: 'sometimes' })), false, 0)).toBe('unknown');
    expect(judged(listed(), true, 0)).toBe('off');
    expect(judged(listed(mine()), true, 0)).toBe('changed');
  });

  it.each([[['a file could not be read']], [[{}]], [null], ['no'], [{}]])('unknown where none of ours is listed and errors is %j', errors => {
    expect(judged(withErrors(errors))).toBe('unknown');
    expect(judged(withErrors(errors), true)).toBe('unknown');
    expect(judged(withErrors(errors), false, 0)).toBe('unknown');
  });

  // The hooks file holds `entries` of ours: Codex has to say something about each.
  it.each([
    ['unknown', 2, [mine()]],
    ['unknown', 2, [mine({ trustStatus: 'untrusted' })]],
    ['unknown', 2, [mine({ enabled: false })]],
    ['unknown', 1, [mine(), mine()]],
    ['trusted', 2, [mine(), mine()]],
    ['missing', 2, []],
  ])('%s where the file holds %i of ours and Codex lists %j', (answer, entries, hooks) => {
    expect(judged(listed(...hooks), false, entries)).toBe(answer);
    expect(judged(withErrors(['x'], ...hooks), false, entries)).toBe(hooks.length === 0 ? 'unknown' : answer);
  });

  it.each(['.', '', path.relative(path.dirname(HERE), HERE)])('unknown where the folder is named as %j, which is not absolute', cwd => {
    expect(judged({ data: [{ cwd, hooks: [mine()] }] })).toBe('unknown');
  });

  // As on a directory where Windows tells the two apart: the disk then names each with its own letters.
  it('takes a folder that differs in the case of letters as another one, where the disk does', () => {
    const disk = vi.spyOn(nodeFs.realpathSync, 'native').mockImplementation(file => String(file));
    try {
      expect(judged({ data: [{ cwd: HERE.toUpperCase(), hooks: [mine()] }] })).toBe('unknown');
    } finally {
      disk.mockRestore();
    }
  });

  it('does not mind errors where ours is listed, nor an empty or absent list', () => {
    expect(judged(withErrors(['x'], mine()))).toBe('trusted');
    expect(judged(withErrors(['x'], mine({ trustStatus: 'untrusted' })))).toBe('untrusted');
    expect(judged(withErrors([]))).toBe('missing');
    expect(judged(withErrors(undefined))).toBe('missing');
  });

  it('reads no more of a hook that is not ours than its command', () => {
    expect(judged(listed({ command: 'x', enabled: 'yes' }, { command: null, handlerType: 'prompt' }, {}, mine()))).toBe('trusted');
  });

  it.each([
    ['no object', 'text'],
    ['no data', {}],
    ['data is no list', { data: {} }],
    ['no item', { data: [] }],
    ['two items', { data: [{ cwd: HERE, hooks: [mine()] }, { cwd: HERE, hooks: [mine()] }] }],
    ['another folder', { data: [{ cwd: path.resolve('elsewhere'), hooks: [mine()] }] }],
    ['no folder', { data: [{ hooks: [mine()] }] }],
    ['hooks are no list', { data: [{ cwd: HERE, hooks: {} }] }],
    ['a hook is no object', listed('hook', mine())],
    ['a command is a number', listed({ command: 7 }, mine())],
    ['enabled is a word', listed(mine({ enabled: 'true' }))],
    ['the trust is a number', listed(mine({ trustStatus: 1 }))],
    ['the source is a list', listed(mine({ source: ['project'] }))],
    ['the event is missing', listed(mine({ eventName: undefined }))],
    ['the handler type is a number', listed(mine({ handlerType: 1 }))],
    ['the matcher is a number', listed(mine({ matcher: 1 }))],
    ['the path is a number', listed(mine({ sourcePath: 1 }))],
  ])('unknown where %s', (_name, result) => {
    expect(judged(result)).toBe('unknown');
  });
});

/** A hooks.json with our group as we install it. */
const installed = JSON.stringify({ hooks: { PreToolUse: [CODEX_GUARD_HOOK.group] } }, null, 2);
/** Our group with one field of its handler changed by hand. */
const edited = (change: Record<string, unknown>): object => {
  const [handler] = CODEX_GUARD_HOOK.group.hooks as object[];
  return { ...CODEX_GUARD_HOOK.group, hooks: [{ ...handler, ...change }] };
};

describe('asking the app server', () => {
  let temp = '';
  let root = '';
  beforeEach(async () => {
    temp = fs.realpathSync.native(await fs.mkdtemp(path.join(os.tmpdir(), 'au-trust-')));
    root = path.join(temp, 'my project');
    await fs.outputFile(path.join(root, '.codex', 'hooks.json'), installed);
  });
  // A program that was just ended can hold its folder a moment longer on Windows.
  afterEach(async () => { await fs.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });

  const ask = async (source: string, options: { root?: string; off?: boolean; timeoutMs?: number; watched?: WatchedRunner } = {}): Promise<string> => {
    const script = path.join(temp, 'server.cjs');
    await fs.writeFile(script, source);
    return askCodexTrust({ executable: process.execPath, prefixArgs: [script] }, { root, off: false, timeoutMs: 20_000, ...options });
  };
  /** A server of its own making: `answers` runs for every message of ours, with `say` for a line of the server's. */
  const server = (answers: string, before = ''): string => [
    "const say = message => process.stdout.write((typeof message === 'string' ? message : JSON.stringify(message)) + '\\n');",
    `const hook = ${JSON.stringify(OUR_HOOK)};`,
    "const sourcePath = require('node:path').join(process.cwd(), '.codex', 'hooks.json');",
    "const list = (more = {}) => ({ id: 2, result: { data: [{ cwd: process.cwd(), hooks: [{ ...hook, sourcePath }], ...more }] } });",
    before,
    "require('node:readline').createInterface({ input: process.stdin }).on('line', line => {",
    '  const message = JSON.parse(line);',
    answers,
    '});',
  ].join('\n');
  const INIT = "  if (message.method === 'initialize') say({ id: 1, result: {} });";
  const onList = (code: string): string => `${INIT}\n  if (message.method === 'hooks/list') { ${code} }`;

  it('answers trusted', async () => {
    expect(await ask(fakeAppServer())).toBe('trusted');
  });

  it('starts the program without the plugins, in the project, and sends the three lines', async () => {
    const log = path.join(temp, 'seen');
    const source = server(`  require('node:fs').appendFileSync(${JSON.stringify(log)}, line + '\\n');\n${onList('say(list())')}`,
      `require('node:fs').writeFileSync(${JSON.stringify(log)}, JSON.stringify([process.argv.slice(2), process.cwd()]) + '\\n');`);
    expect(await ask(source)).toBe('trusted');
    const [started, first, second, third] = (await fs.readFile(log, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    expect(started).toEqual([['-c', 'features.plugins=false', 'app-server'], root]);
    expect(first).toMatchObject({ id: 1, method: 'initialize', params: { clientInfo: { name: 'agents-universe', title: null } } });
    expect(first.params.clientInfo.version).toMatch(/^\d/);
    expect(second).toEqual({ method: 'initialized' });
    expect(third).toEqual({ id: 2, method: 'hooks/list', params: { cwds: [root] } });
  });

  it('skips notifications, requests of the server, other ids and lines that are no JSON', async () => {
    const noise = "say({ method: 'remoteControl/status/changed', params: {} }); say({ id: 2, method: 'ask/me' }); say('not json'); say('null'); say({ id: 9, result: {} });";
    expect(await ask(server(`${noise}\n${onList(`${noise} say(list());`)}`))).toBe('trusted');
  });

  it('does not read the error output as answers', async () => {
    expect(await ask(server(onList("process.stderr.write(JSON.stringify({ id: 2, error: {} }) + '\\n'); say(list());")))).toBe('trusted');
  });

  it.each([
    ['never answers', 'setInterval(() => {}, 1000);'],
    ['is silent after initialize', server(INIT, 'setInterval(() => {}, 1000);')],
  ])('unknown from a server that %s, after the limit', async (_name, source) => {
    expect(await ask(source, { timeoutMs: 1500 })).toBe('unknown');
  });

  it.each([
    ['dies at once', 'process.exit(1);'],
    ['ends without an answer', ''],
    ['writes rubbish', "console.log('hello'); console.log('{');"],
    ['answers the first with an error', server("  say({ id: 1, error: { message: 'no' } });")],
    ['answers the second with an error', server(onList("say({ id: 2, error: { message: 'no' } });"))],
    ['answers with neither result nor error', server(onList('say({ id: 2 });'))],
    ['answers the first twice', server("  if (message.method === 'initialize') { say({ id: 1, result: {} }); say({ id: 1, result: {} }); }\n  if (message.method === 'hooks/list') say(list());")],
    ['answers the second twice', server(onList('say(list()); say(list());'))],
    ['answers the second before the first', server("  say(list());")],
    ['names another folder', server(onList("say(list({ cwd: process.cwd() + 'x' }));"))],
    ['sends a line over the limit', server(onList("say(list({ warnings: ['x'.repeat(1_000_001)] }));"))],
    ['sends a line over the limit before its answer', server(onList("say('x'.repeat(1_000_001)); say(list());"))],
  ])('unknown from a server that %s', async (_name, source) => {
    expect(await ask(source)).toBe('unknown');
  });

  it('reads a very large answer under the limit', async () => {
    expect(await ask(server(onList("say(list({ warnings: ['x'.repeat(900_000)] }));")))).toBe('trusted');
  });

  it('a program that cannot be started is unknown', async () => {
    expect(await askCodexTrust({ executable: path.join(temp, 'no such program'), prefixArgs: [] }, { root, off: false })).toBe('unknown');
  });

  it('counts an answer of a program that does not end when its input closes, and leaves neither it nor what it started', async () => {
    const pids = path.join(temp, 'pids');
    const source = server(onList('say(list());'), [
      "const inner = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });",
      `require('node:fs').writeFileSync(${JSON.stringify(pids)}, process.pid + ' ' + inner.pid);`,
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    expect(await ask(source, { timeoutMs: 3000 })).toBe('trusted');
    const started = (await fs.readFile(pids, 'utf8')).split(' ').map(Number);
    expect(started).toHaveLength(2);
    for (const pid of started) await expect.poll(() => alive(pid)).toBe(false);
  }, 30_000);

  // A watched program of our own: the limit passes between the lines, wherever the test wants it.
  it.each([
    ['before', 'trusted'],
    ['after', 'unknown'],
  ])('counts only what came before the limit: the answer came %s it', async (when, said) => {
    const watched: WatchedRunner = async (_executable, _args, options) => {
      options.converse!({ send: () => {}, end: () => {} });
      options.onLine(JSON.stringify({ id: 1, result: {} }), 'stdout');
      const result = { data: [{ cwd: root, hooks: [mine({ sourcePath: path.join(root, '.codex', 'hooks.json') })] }] };
      const answer = (): void => options.onLine(JSON.stringify({ id: 2, result }), 'stdout');
      if (when === 'before') answer();
      options.onTimeout?.();
      if (when === 'after') answer();
      return { exitCode: 1, stdout: '', stderr: '', timedOut: true };
    };
    expect(await ask('', { watched })).toBe(said);
  });

  // Windows ends a program at once, so there it cannot answer a request to end.
  it.runIf(process.platform !== 'win32')('unknown from a server that answers only when it is asked to end', async () => {
    const source = server(INIT + "\n  if (message.method === 'hooks/list') process.on('SIGTERM', () => { say(list()); process.exit(0); });", 'setInterval(() => {}, 1000);');
    expect(await ask(source, { timeoutMs: 3000 })).toBe('unknown');
  });

  it('asks with a limit of five seconds, and leaves nothing of the program after it', async () => {
    let seen: unknown;
    await askCodexTrust({ executable: 'codex', prefixArgs: [] }, {
      root, off: false, watched: async (_executable, _args, options) => { seen = options; return { exitCode: 0, stdout: '', stderr: '' }; },
    });
    expect(seen).toMatchObject({ timeoutMs: 5000, killGroup: true });
  });

  describe('which hooks.json is ours', () => {
    const answering = (sourcePath: string): string => fakeAppServer([{ sourcePath }]);
    const hooksIn = async (dir: string): Promise<string> => {
      const file = path.join(dir, '.codex', 'hooks.json');
      await fs.outputFile(file, installed);
      return file;
    };
    const EDITS: [string, Record<string, unknown>][] = [['onFailure', { onFailure: 'allow' }], ['timeout', { timeout: 1 }]];
    const write = (dir: string, hooks: object): Promise<void> => fs.outputJson(path.join(dir, '.codex', 'hooks.json'), { hooks });

    // Codex's answer stays the same and says trusted: only the file tells that the entry was changed.
    it.each(EDITS)('that holds our entry with another %s is changed', async (_name, change) => {
      expect(await ask(fakeAppServer())).toBe('trusted');
      await write(root, { PreToolUse: [edited(change)] });
      expect(await ask(fakeAppServer())).toBe('changed');
    });

    it('that holds our entry twice needs an answer on both', async () => {
      await write(root, { PreToolUse: [CODEX_GUARD_HOOK.group, CODEX_GUARD_HOOK.group] });
      expect(await ask(fakeAppServer())).toBe('unknown');
      expect(await ask(fakeAppServer([{}, {}]))).toBe('trusted');
    });

    it('that holds our entry under another event only is changed', async () => {
      await write(root, { PostToolUse: [CODEX_GUARD_HOOK.group] });
      expect(await ask(fakeAppServer([]))).toBe('changed');
    });

    it('that holds an edited entry beside an exact one under another event is changed', async () => {
      await write(root, { PreToolUse: [edited({ timeout: 1 })], PostToolUse: [CODEX_GUARD_HOOK.group] });
      expect(await ask(fakeAppServer())).toBe('changed');
    });

    it.each([['cannot be parsed', '{ broken'], ['holds no entry', '{}']])('that %s is changed', async (_name, text) => {
      await fs.writeFile(path.join(root, '.codex', 'hooks.json'), text);
      expect(await ask(fakeAppServer())).toBe('changed');
    });

    it('that is not there is changed, and off where config.toml switches hooks off', async () => {
      await fs.remove(path.join(root, '.codex', 'hooks.json'));
      expect(await ask(fakeAppServer([]))).toBe('changed');
      expect(await ask(fakeAppServer([]), { off: true })).toBe('off');
    });

    it('in a main checkout without an install is changed', async () => {
      const gitdir = path.join(temp, 'main', '.git', 'worktrees', 'side');
      await fs.ensureDir(gitdir);
      await fs.writeFile(path.join(root, '.git'), `gitdir: ${gitdir}\n`);
      expect(await ask(fakeAppServer([]))).toBe('changed');
    });

    it.each(EDITS)('in a linked worktree is read from the main checkout: another %s there', async (_name, change) => {
      const main = path.join(temp, 'main');
      const gitdir = path.join(main, '.git', 'worktrees', 'side');
      await fs.ensureDir(gitdir);
      await fs.writeFile(path.join(root, '.git'), `gitdir: ${gitdir}\n`);
      const answers = answering(await hooksIn(main));
      expect(await ask(answers)).toBe('trusted');
      await write(main, { PreToolUse: [edited(change)] });
      expect(await ask(answers)).toBe('changed');
    });

    it.runIf(process.platform === 'win32')('is the same file in another case of letters on Windows', async () => {
      expect(await ask(answering(path.join(root, '.codex', 'hooks.json').toUpperCase()))).toBe('trusted');
    });

    it('is not another file, one that is not there, or a relative path', async () => {
      expect(await ask(answering(await hooksIn(path.join(temp, 'other'))))).toBe('missing');
      expect(await ask(answering(path.join(temp, 'gone', 'hooks.json')))).toBe('missing');
      expect(await ask(answering(path.join('.codex', 'hooks.json')))).toBe('missing');
    });

    it.each(['absolute', 'relative'])('in a linked worktree with an %s gitdir is that of the main checkout', async kind => {
      const main = path.join(temp, 'main');
      const gitdir = path.join(main, '.git', 'worktrees', 'side');
      await fs.ensureDir(gitdir);
      await fs.writeFile(path.join(root, '.git'), `gitdir: ${kind === 'absolute' ? gitdir : path.relative(root, gitdir)}\n`);
      expect(await ask(answering(await hooksIn(main)))).toBe('trusted');
      expect(await ask(answering(path.join(root, '.codex', 'hooks.json')))).toBe('missing');
    });

    it('in a subfolder of a worktree is that of the same subfolder of the main checkout', async () => {
      const main = path.join(temp, 'main');
      const tree = path.join(temp, 'tree');
      await fs.ensureDir(path.join(main, '.git', 'worktrees', 'tree'));
      await fs.outputFile(path.join(tree, '.git'), `gitdir: ${path.join(main, '.git', 'worktrees', 'tree')}\n`);
      const here = path.join(tree, 'packages', 'app');
      await hooksIn(here);
      expect(await ask(answering(await hooksIn(path.join(main, 'packages', 'app'))), { root: here })).toBe('trusted');
      expect(await ask(answering(await hooksIn(main)), { root: here })).toBe('missing');
    });

    it('is none where no main checkout is to be found', async () => {
      const bare = path.join(temp, 'bare.git', 'worktrees', 'side');
      await fs.ensureDir(bare);
      await fs.writeFile(path.join(root, '.git'), `gitdir: ${bare}\n`);
      expect(await ask(answering(path.join(root, '.codex', 'hooks.json')))).toBe('changed');
    });

    it('is that of a submodule itself', async () => {
      await fs.writeFile(path.join(root, '.git'), 'gitdir: ../.git/modules/my-project\n');
      expect(await ask(fakeAppServer())).toBe('trusted');
    });
  });
});
