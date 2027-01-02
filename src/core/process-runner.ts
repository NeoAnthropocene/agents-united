import { execFile, spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import type { ProcessRunner, ProcessRunnerResult } from './types.js';

export type OutputStream = 'stdout' | 'stderr';

/** The input of a program that is talked to. Neither call throws, also where the program no longer reads. */
export interface ProcessInput {
  send: (line: string) => void;
  end: () => void;
}

export interface WatchedOptions {
  cwd: string;
  timeoutMs: number;
  /** How long a program that was asked to end may take before it is killed. */
  graceMs?: number;
  /** Each line of both outputs, as it comes. */
  onLine: (line: string, from: OutputStream) => void;
  /** With it the input is open; it is called once, after the start. Without it the input is empty. */
  converse?: (input: ProcessInput) => void;
  /** With it a line longer than `length` is never handed on, neither whole nor cut: `over` is called for it instead. */
  lineLimit?: { length: number; over: (from: OutputStream) => void };
  /** Called when the time limit passes, before the program is asked to end: every line after it came late. */
  onTimeout?: () => void;
  /**
   * For a question that opens nothing of the user's: outside Windows, after the time limit the process group is killed also
   * where the program closed before the grace time.
   */
  killGroup?: boolean;
}
export type WatchedRunner = (executable: string, args: string[], options: WatchedOptions) => Promise<ProcessRunnerResult>;

const KEPT = 100_000;
const TASKKILL_MS = 2000;
/** By its full path: Windows looks a bare name up in the current folder first. */
const TASKKILL = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');

/** Runs a host's program from an argument array, never through a shell, with a hard timeout; it never throws. */
export const defaultProcessRunner: ProcessRunner = (
  executable: string,
  args: string[],
  options?: { cwd?: string; env?: Record<string, string>; timeoutMs?: number; closeStdin?: boolean }
): Promise<ProcessRunnerResult> => {
  return new Promise((resolve) => {
    const timeout = options?.timeoutMs ?? 5000;
    try {
      const child = execFile(
        executable,
        args,
        {
          cwd: options?.cwd,
          env: options?.env ? { ...process.env, ...options.env } : process.env,
          timeout,
          shell: false,
        },
        (error, stdout, stderr) => {
          if (error) {
            const exitCode = typeof error.code === 'number' ? error.code : 1;
            resolve({
              exitCode,
              stdout: (stdout || '').toString(),
              stderr: (stderr || error.message || '').toString(),
              // `killed` is also set where the output grew too large, which has a code of its own.
              ...(error.killed && typeof error.code !== 'string' ? { timedOut: true } : {}),
            });
          } else {
            resolve({
              exitCode: 0,
              stdout: (stdout || '').toString(),
              stderr: (stderr || '').toString(),
            });
          }
        }
      );
      if (options?.closeStdin) child.stdin?.end();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      resolve({
        exitCode: 1,
        stdout: '',
        stderr: msg,
      });
    }
  });
};

/**
 * As the runner above, for a program that says something while it still runs: no shell, an empty input unless it is talked to, a hard time limit. The program is gone when the answer
 * comes, and it does not outlive this process. Outside Windows it has a process group of its own, which is killed only after the time limit, where the program
 * does not end on request: a browser that it opened is in that group too. With `killGroup` it is killed also where the program did end on request. After
 * the limit the answer comes within a bounded time, also where nothing ends the program.
 */
export const runWatchedProcess: WatchedRunner = (executable, args, options) => new Promise(resolve => {
  const windows = process.platform === 'win32';
  const grace = options.graceMs ?? 2000;
  const out = { stdout: '', stderr: '' };
  const fail = (message: string): void => resolve({ exitCode: 1, stdout: '', stderr: message });
  let child: ReturnType<typeof spawn>;
  try {
    child = spawn(executable, args, { cwd: options.cwd, shell: false, stdio: [options.converse ? 'pipe' : 'ignore', 'pipe', 'pipe'], detached: !windows });
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
  let timedOut = false;
  let settled = false;
  const timers: NodeJS.Timeout[] = [];
  const running = (): boolean => child.exitCode === null && child.signalCode === null;
  /** Ask it to end. The npm `codex` hands the signal on to its own program; on Windows nothing hands on, so the whole tree goes. */
  const ask = (): void => {
    if (!running() || child.pid === undefined) return;
    if (!windows) {
      child.kill('SIGTERM');
      return;
    }
    // The call blocks this process, so it has a limit of its own. Where it fails, the program itself is ended.
    const killed = spawnSync(TASKKILL, ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', timeout: TASKKILL_MS });
    if (killed.error || killed.status !== 0) child.kill();
  };
  const stopReading = (): void => {
    child.stdout?.destroy();
    child.stderr?.destroy();
  };
  const force = (): void => {
    try {
      if (!windows && child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
    } catch {
      // Nothing of the group is left.
    }
    stopReading();
  };
  /** After the grace time by force; after that time again we answer, whatever happened. */
  const later = (): void => {
    timers.push(setTimeout(force, grace), setTimeout(() => end(child.exitCode ?? 1), 2 * grace));
  };

  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
  const numbers = { SIGINT: 2, SIGTERM: 15, SIGHUP: 1 };
  const interrupted = (signal: keyof typeof numbers): void => process.exit(128 + numbers[signal]);
  process.on('exit', ask);
  for (const signal of signals) process.on(signal, interrupted);

  const rest = { stdout: '', stderr: '' };
  const limited = options.lineLimit;
  /** The line that comes now is over the limit: what follows of it is dropped. */
  const dropping = { stdout: false, stderr: false };
  for (const stream of ['stdout', 'stderr'] as const) {
    child[stream]!.setEncoding('utf8');
    child[stream]!.on('data', (text: string) => {
      out[stream] = (out[stream] + text).slice(-KEPT);
      const lines = (rest[stream] + text).split(/\r?\n/);
      let last = lines.pop()!;
      for (const line of lines) {
        if (dropping[stream]) dropping[stream] = false;
        else if (limited && line.length > limited.length) limited.over(stream);
        else options.onLine(line, stream);
      }
      if (limited && !dropping[stream] && last.length > limited.length) {
        dropping[stream] = true;
        limited.over(stream);
      }
      if (dropping[stream]) last = '';
      rest[stream] = limited ? last : last.slice(-KEPT);
    });
    child[stream]!.on('error', () => {});
  }

  if (options.converse) {
    const input = child.stdin!;
    // A program that has ended or closed its input gives an error here (EPIPE), which says nothing new.
    input.on('error', () => {});
    options.converse({
      send: line => {
        if (input.writable) input.write(`${line}\n`);
      },
      end: () => {
        input.end();
      },
    });
  }

  const limit = setTimeout(() => {
    timedOut = true;
    options.onTimeout?.();
    ask();
    later();
  }, options.timeoutMs);
  timers.push(limit);

  const end = (exitCode: number): void => {
    if (settled) return;
    settled = true;
    for (const timer of timers) clearTimeout(timer);
    process.off('exit', ask);
    for (const signal of signals) process.off(signal, interrupted);
    for (const stream of ['stdout', 'stderr'] as const) if (rest[stream]) options.onLine(rest[stream], stream);
    // A program that closed before the grace time can leave others of its group; one that never closed keeps nothing of ours waiting.
    if (timedOut) {
      if (options.killGroup) force();
      child.stdin?.destroy();
      child.unref();
    }
    resolve({ exitCode, ...out, ...(timedOut ? { timedOut: true } : {}) });
  };
  // A program that it left behind, such as a browser, can hold the output open: after the grace time we stop reading. It is ended only after the time limit.
  child.on('exit', () => {
    if (timedOut) return later();
    // It ended in time: the limit no longer counts, also while the output stays open.
    clearTimeout(limit);
    timers.push(setTimeout(stopReading, grace));
  });
  child.on('close', code => end(code ?? 1));
  child.on('error', error => {
    out.stderr ||= error.message;
    end(1);
  });
});
