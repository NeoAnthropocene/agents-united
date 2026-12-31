import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { codexSandbox, type CodexSandbox } from './helpers/codex-sandbox.js';

const CANCEL = vi.hoisted(() => Symbol('cancel'));
const prompts = vi.hoisted(() => ({
  intro: vi.fn(), outro: vi.fn(), note: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), message: vi.fn() },
  select: vi.fn(), multiselect: vi.fn(), confirm: vi.fn(), text: vi.fn(), autocomplete: vi.fn(), autocompleteMultiselect: vi.fn(),
  isCancel: (value: unknown) => typeof value === 'symbol',
  spinner: vi.fn(),
}));
const spun = { start: vi.fn(), stop: vi.fn(), error: vi.fn(), message: vi.fn() };

// The terminal is the external boundary; the command, the screens and the program that is started are real.
vi.mock('@clack/prompts', () => prompts);

import { cli } from '../src/cli.js';

/** The questions of `agents connect --host codex` in a terminal, and a sign-in while Codex waits. */

const originalCwd = process.cwd();
const env = { ...process.env };
const tty = { stdin: Object.getOwnPropertyDescriptor(process.stdin, 'isTTY'), stdout: Object.getOwnPropertyDescriptor(process.stdout, 'isTTY') };
let box: CodexSandbox;

// eslint-disable-next-line no-control-regex
const said = (mock: { mock: { calls: unknown[][] } }): string => mock.mock.calls.flat().join('\n').replace(/\x1b\[[0-9;]*m/g, '');
const run = async (...args: string[]): Promise<void> => {
  cli.parse([process.execPath, 'agents', 'connect', '--host', 'codex', ...args], { run: false });
  await cli.runMatchedCommand();
};
const changes = () => box.calls().filter(args => args.includes('add'));

beforeEach(() => {
  vi.resetAllMocks();
  prompts.spinner.mockImplementation(() => spun);
  prompts.confirm.mockResolvedValue(true);
  prompts.multiselect.mockResolvedValue(CANCEL);
  box = codexSandbox();
  box.set({ marketplaces: ['openai-api-curated'] });
  Object.assign(process.env, { HOME: box.home, USERPROFILE: box.home, CODEX_HOME: box.codexHome, PATH: box.bin });
  delete process.env.CI;
  delete process.env.CODEX_BIN_PATH;
  process.chdir(box.project);
  for (const stream of ['stdin', 'stdout'] as const) Object.defineProperty(process[stream], 'isTTY', { configurable: true, value: true });
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = 0;
  for (const key of ['HOME', 'USERPROFILE', 'CODEX_HOME', 'CODEX_BIN_PATH', 'PATH', 'CI', 'FAKE_SIGNIN']) {
    if (env[key] === undefined) delete process.env[key];
    else process.env[key] = env[key];
  }
  for (const stream of ['stdin', 'stdout'] as const) {
    if (tty[stream]) Object.defineProperty(process[stream], 'isTTY', tty[stream]!);
    else delete (process[stream] as { isTTY?: boolean }).isTTY;
  }
  box.remove();
});

describe('agents connect --host codex in a terminal', () => {
  it('a list of the services with nothing ticked; cancelled, nothing is run', async () => {
    await run();
    const [{ options, initialValues }] = prompts.multiselect.mock.calls[0] as [{ options: { value: string }[]; initialValues?: unknown }];
    expect(initialValues).toBeUndefined();
    expect(options.map(option => option.value).sort()).toEqual([
      'apify', 'chrome-devtools-mcp', 'context7', 'elevenlabs', 'figma', 'firecrawl', 'fish-audio', 'github', 'higgsfield', 'klingai', 'markitdown', 'playwright',
    ]);
    expect(said(prompts.log.message)).toContain('Codex itself is still TBA');
    expect(said(prompts.outro)).toContain('Cancelled. Nothing was changed.');
    expect(changes()).toEqual([]);
  });

  it('the services that take your own key are not in the list: it says how to see their commands', async () => {
    prompts.multiselect.mockResolvedValue([]);
    await run();
    expect(said(prompts.log.message)).toContain('agents connect --host codex image-gen stitch');
    expect(said(prompts.outro)).toContain('Nothing was ticked. Nothing was changed.');
  });

  it('one question, after the commands and the sign-ins; no is nothing run', async () => {
    prompts.confirm.mockResolvedValue(false);
    await run('klingai', 'figma');
    expect(said(prompts.log.message)).toContain('Codex opens your browser to sign in to Kling AI');
    expect(prompts.confirm).toHaveBeenCalledTimes(1);
    expect(changes()).toEqual([]);
  });

  it('an entry that appears while the question is open is left as it is: not a failure, not added by us', async () => {
    prompts.confirm.mockImplementation(async () => {
      box.set({ servers: [{ name: 'playwright', env: { TOKEN: 'theirs' } }] });
      return true;
    });
    await run('playwright');
    expect(changes()).toEqual([]);
    expect(box.servers()).toEqual([{ name: 'playwright', env: { TOKEN: 'theirs' } }]);
    const screen = said(prompts.log.message).replace(/\s+/g, ' ');
    expect(screen).toContain('It is in Codex already, added meanwhile. Left as it is.');
    expect(screen).not.toMatch(/codex mcp remove|Start a new Codex session/);
    expect(said(spun.stop)).toContain('Nothing had to be added');
    expect(said(prompts.outro)).toContain('Nothing had to be added.');
    expect(process.exitCode ?? 0).toBe(0);
  });

  it('a hosted service: the sign-in and its address are shown while Codex waits, and the result says signed in', async () => {
    await run('klingai', '-y');
    expect(prompts.confirm).not.toHaveBeenCalled();
    expect(said(spun.stop)).toContain('Sign in to Kling AI in your browser');
    expect(said(prompts.log.message)).toContain('https://sign.example/authorize?server=klingai&state=abc');
    expect(said(prompts.log.message)).toContain('hosted · signed in');
    expect(said(prompts.outro)).toContain('1 service is added.');
  });

  it('the sign-in is named only when the add starts, after the list was read once more', async () => {
    const seen: [string, string][] = [];
    spun.message.mockImplementation((message: string) => seen.push([message, box.calls().at(-1)!.join(' ')]));
    await run('klingai', '-y');
    expect(seen).toEqual([
      ['Adding Kling AI...', 'plugin marketplace list --json'],
      ['Sign in to Kling AI in your browser...', 'mcp list --json'],
    ]);
  });

  it('a sign-in that is not finished: added, with the command for the sign-in', async () => {
    process.env.FAKE_SIGNIN = 'fail';
    await run('klingai');
    expect(said(prompts.log.message)).toContain('added, sign-in open: codex mcp login klingai');
    expect(process.exitCode ?? 0).toBe(0);
    prompts.log.message.mockClear();
    await run('klingai');
    expect(said(prompts.log.message)).toContain('Sign-in open: codex mcp login klingai');
  });
});

describe('the way back in agents connect --host codex', () => {
  const pressed = (key: { name: string; ctrl?: boolean }) => async (): Promise<symbol> => {
    process.stdin.emit('keypress', '', key);
    return CANCEL;
  };

  it('Esc in the question shows the list again, with the ticks kept, and nothing is run', async () => {
    prompts.multiselect.mockResolvedValueOnce(['context7']).mockImplementationOnce(pressed({ name: 'c', ctrl: true }));
    prompts.confirm.mockImplementationOnce(pressed({ name: 'escape' }));
    await run();
    expect(prompts.multiselect).toHaveBeenCalledTimes(2);
    expect((prompts.multiselect.mock.calls[1]![0] as { initialValues?: string[] }).initialValues).toEqual(['context7']);
    expect(changes()).toEqual([]);
  });
});
