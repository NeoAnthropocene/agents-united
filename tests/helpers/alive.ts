import fs from 'node:fs';

/** A killed process that is not reaped yet still takes signal 0, so on Linux its state is read. */
export const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return process.platform !== 'linux' || !/\) [ZX] /.test(fs.readFileSync(`/proc/${pid}/stat`, 'utf8'));
  } catch {
    return false;
  }
};
