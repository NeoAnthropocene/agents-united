import { execFile } from 'node:child_process';
import type { ProcessRunner, ProcessRunnerResult } from './types.js';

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
