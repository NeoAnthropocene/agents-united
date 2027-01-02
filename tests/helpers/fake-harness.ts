import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach } from 'vitest';
import { npmShim } from './cmd-shim-fixtures.js';
import { fakeAppServer } from './fake-app-server.js';

/** The built program in a fresh project with fake harness programs, which write down what they receive. No real one can be reached. */

const builtCli = path.resolve('dist/cli.js');

export interface FakeCall { program: string; args: string[]; cwd: string; pid: number }
export interface Run { status: number | null; signal: NodeJS.Signals | null; all: string; raw: string }

const PACKAGES = { claude: ['@anthropic-ai', 'claude-code', 'cli.js'], agy: ['fake-agy', 'cli.js'], codex: ['@openai', 'codex', 'bin', 'codex.js'] } as const;
export type FakeName = keyof typeof PACKAGES;

/**
 * The fake program: npm's `.cmd` shim with a script beside it on Windows, a script elsewhere. `--version` answers with the text of
 * `<bin>/<name>.version`; any other call is logged, then ends with FAKE_EXIT, or runs `<bin>/<name>.run.cjs` where there is one.
 * `codex -c features.plugins=false app-server` runs `<bin>/codex.server.cjs` instead, which answers on stdin and stdout.
 */
export async function writeFake(bin: string, name: FakeName, log: string, version: string): Promise<void> {
  const source = [
    "const fs = require('node:fs');",
    'const args = process.argv.slice(2);',
    `fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ program: ${JSON.stringify(name)}, args, cwd: process.cwd(), pid: process.pid }) + '\\n');`,
    `if (args[0] === '--version') { process.stdout.write(fs.readFileSync(${JSON.stringify(path.join(bin, `${name}.version`))}, 'utf8')); process.exit(0); }`,
    "if (args[0] === '--help') { process.stdout.write('Usage: [options] --agent <name> --prompt-interactive --plugin-dir --mode <m>\\n'); process.exit(0); }",
    `const run = ${JSON.stringify(path.join(bin, `${name}.run.cjs`))};`,
    `if (args[2] === 'app-server') require(${JSON.stringify(path.join(bin, `${name}.server.cjs`))});`,
    'else if (fs.existsSync(run)) require(run);',
    'else process.exit(Number(process.env.FAKE_EXIT || 0));',
    '',
  ].join('\n');
  await fs.outputFile(path.join(bin, `${name}.version`), version);
  if (name === 'codex') await fs.outputFile(path.join(bin, 'codex.server.cjs'), fakeAppServer());
  if (process.platform === 'win32') {
    const within = ['node_modules', ...PACKAGES[name]];
    await fs.outputFile(path.join(bin, ...within), source);
    await fs.outputFile(path.join(bin, `${name}.cmd`), npmShim(within.join('\\')));
  } else {
    await fs.outputFile(path.join(bin, `${name}.js`), source);
    await fs.outputFile(path.join(bin, name), `#!${process.execPath}\nrequire(${JSON.stringify(path.join(bin, `${name}.js`))});\n`, { mode: 0o755 });
  }
}

export interface Harnesses {
  temp: string;
  dir: string;
  home: string;
  bin: string;
  env: () => NodeJS.ProcessEnv;
  agents: (args: readonly string[], options?: { cwd?: string; env?: Record<string, string> }) => Run;
  /** Every call of a fake program since the last `forget`. */
  calls: () => FakeCall[];
  /** The calls that are no probe and no question to the app server: what would have opened a session. */
  sessions: () => FakeCall[];
  forget: () => void;
}

export const ADD_CODEX = ['add', 'software-engineering', '-t', 'codex', '--allow-tba-hosts', '-y'];
export const ADD_CLAUDE = ['add', 'software-engineering', '-t', 'claude', '-y'];
export const ADD_ANTIGRAVITY = ['add', 'software-engineering', '-t', 'agents', '--allow-tba-hosts', '-y'];

export function useHarnesses(): Harnesses {
  let log = '';
  const box: Harnesses = {
    temp: '',
    dir: '',
    home: '',
    bin: '',
    env: () => ({
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !['PATH', 'CODEX_HOME'].includes(key.toUpperCase()))),
      PATH: box.bin, CLAUDE_BIN_PATH: '', AGY_BIN_PATH: '', CODEX_BIN_PATH: '',
      HOME: box.home, USERPROFILE: box.home, APPDATA: path.join(box.home, 'appdata'), CI: 'true', FORCE_COLOR: '0', NO_COLOR: '1',
    }),
    agents: (args, options = {}) => {
      const res = spawnSync(process.execPath, [builtCli, ...args], { cwd: options.cwd ?? box.dir, encoding: 'utf8', timeout: 120_000, env: { ...box.env(), ...options.env } });
      const raw = `${res.stdout}${res.stderr}`.replace(/\x1B\[[0-9;?]*[a-zA-Z]/g, '');
      return { status: res.status, signal: res.signal, raw, all: raw.replace(/[\s│|]+/g, ' ') };
    },
    calls: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as FakeCall) : []),
    sessions: () => box.calls().filter(call => call.args[0] !== '--version' && call.args[0] !== '--help' && call.args.at(-1) !== 'app-server'),
    forget: () => fs.removeSync(log),
  };
  beforeEach(async () => {
    // The real path, so that it reads as the program reads its own folder (macOS, 8.3 names).
    box.temp = fs.realpathSync.native(await fs.mkdtemp(path.join(os.tmpdir(), 'au-start-')));
    // Spaces in every path that reaches a program.
    box.dir = path.join(box.temp, 'my project');
    box.home = path.join(box.temp, 'home folder');
    box.bin = path.join(box.temp, 'npm bin');
    log = path.join(box.temp, 'calls.jsonl');
    await fs.ensureDir(box.dir);
    await fs.ensureDir(box.home);
    await writeFake(box.bin, 'claude', log, '2.1.358 (Claude Code)\n');
    await writeFake(box.bin, 'agy', log, '1.2.99\n');
    await writeFake(box.bin, 'codex', log, 'codex-cli 0.180.0\n');
  });
  afterEach(async () => { await fs.remove(box.temp); });
  return box;
}
