import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import fs from 'fs-extra';
import { CODEX_GUARD_SCRIPT } from '../../src/core/codex-guard.js';

/** The file the package ships; `codex-guard.test.ts` ties it to the module's text. */
export const GUARD_FILE = path.resolve('registry/hosts/codex/hooks/agents-universe-guard.cjs');

/** The same text as a script file of its own, so the rules are tested from the module whatever stands in the registry. */
const SCRIPT_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'au-codex-script-')), 'agents-universe-guard.cjs');
fs.writeFileSync(SCRIPT_FILE, CODEX_GUARD_SCRIPT);
process.on('exit', () => fs.removeSync(path.dirname(SCRIPT_FILE)));

/** What the guard answered: `deny` with its reason, or `pass`, with the note it shows the user when it has one. */
export interface Answer {
  decision: 'deny' | 'pass';
  reason: string;
  note: string;
  stdout: string;
  stderr: string;
  status: number;
}

export function answerOf(stdout: string, stderr: string, status: number): Answer {
  const parsed = stdout ? JSON.parse(stdout) : {};
  const denied = parsed.hookSpecificOutput?.permissionDecision === 'deny';
  return { decision: denied ? 'deny' : 'pass', reason: parsed.hookSpecificOutput?.permissionDecisionReason ?? '', note: parsed.systemMessage ?? '', stdout, stderr, status };
}

/** The script file, started as Codex's hook entry starts it: required from a `node -e` line, the hook input on stdin. */
export function inProcess(input: unknown, file = SCRIPT_FILE): Answer {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  const result = spawnSync(process.execPath, ['-e', 'require(process.argv[1])', file], { input: text, encoding: 'utf8' });
  return answerOf(result.stdout, result.stderr, result.status ?? -1);
}

export interface VmOptions {
  platform?: NodeJS.Platform;
  everySession?: boolean;
  /** Paths the script touched through `fs`. */
  touched?: string[];
  /** Makes the platform question throw, to stand for any fault inside the script. */
  broken?: boolean;
  /** Changes the script text, to stand for what no input can bring about. */
  edit?: (source: string) => string;
}

const realRequire = createRequire(import.meta.url);

/** The same script text in a `vm`, for the long tables and for the platform the tests do not run on. */
export function inVm(input: unknown, options: VmOptions = {}): Answer {
  let source = CODEX_GUARD_SCRIPT;
  if (options.everySession) source = source.replace('const everySession=false;', 'const everySession=true;');
  if (options.edit) source = options.edit(source);
  let stdout = '';
  let stderr = '';
  const stdin = Object.assign(new EventEmitter(), { setEncoding: () => undefined });
  let status = 0;
  const fake = {
    stdin,
    exit: (code = 0) => { status = code; },
    set exitCode(code: number) { status = code; },
    stdout: { write: (text: string) => { stdout += text; return true; } },
    stderr: { write: (text: string) => { stderr += text; return true; } },
    get platform() {
      if (options.broken) throw new Error('a fault inside the script');
      return options.platform ?? process.platform;
    },
  };
  const recording = (id: string): unknown => {
    const real = realRequire(id);
    if (id !== 'fs' && id !== 'node:fs') return real;
    return new Proxy(real as Record<string, unknown>, {
      get: (target, key: string) => {
        const value = target[key];
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (typeof args[0] === 'string') options.touched?.push(args[0]);
          return (value as (...a: unknown[]) => unknown)(...args);
        };
      },
    });
  };
  new vm.Script(source).runInNewContext({ process: fake, require: recording, module: { exports: {} }, Buffer });
  stdin.emit('data', typeof input === 'string' ? input : JSON.stringify(input));
  stdin.emit('end');
  return answerOf(stdout, stderr, status);
}

export interface Call {
  tool: string;
  input?: unknown;
  role?: string;
  transcript?: string | null;
}

/** A hook input as Codex sends it; a specialist's call carries `agent_id` and `agent_type`. */
export function hookInput({ tool, input, role, transcript = null }: Call): Record<string, unknown> {
  return {
    session_id: '019a0000-0000-7000-8000-000000000000',
    transcript_path: transcript,
    cwd: os.tmpdir(),
    hook_event_name: 'PreToolUse',
    tool_name: tool,
    tool_input: input,
    ...(role === undefined ? {} : { agent_id: '019a0000-0000-7000-8000-000000000001', agent_type: role }),
  };
}

export const shell = (command: unknown, rest: Partial<Call> = {}): Record<string, unknown> => hookInput({ tool: 'Bash', input: { command }, ...rest });
