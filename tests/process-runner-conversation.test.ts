import { ChildProcess, spawnSync } from 'node:child_process';
import type * as ChildProcesses from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runWatchedProcess } from '../src/core/process-runner.js';
import { alive } from './helpers/alive.js';

/** `spawnSync` runs `taskkill`; a test can let that call fail. */
vi.mock('node:child_process', async original => {
  const real = await original<typeof ChildProcesses>();
  return { ...real, spawnSync: vi.fn(real.spawnSync) };
});

/** A watched program that is talked to, and the limit on its lines. */

describe('a conversation with a watched program', () => {
  const run = async (code: string, options: Partial<Parameters<typeof runWatchedProcess>[2]> = {}) => {
    const lines: string[] = [];
    const result = await runWatchedProcess(process.execPath, ['-e', code], { cwd: process.cwd(), timeoutMs: 20_000, onLine: line => lines.push(line), ...options });
    return { lines, result };
  };

  it('has an empty input where none is asked for', async () => {
    const { lines } = await run("let n=0;process.stdin.on('data',d=>n+=d.length).on('end',()=>console.log('read '+n))");
    expect(lines).toEqual(['read 0']);
  });

  it('sends lines and closes the input', async () => {
    const { lines, result } = await run("process.stdin.on('data',d=>process.stdout.write('got '+d)).on('end',()=>console.log('closed'))", {
      converse: input => { input.send('one'); input.end(); input.send('late'); input.end(); },
    });
    expect(lines).toEqual(['got one', 'closed']);
    expect(result.exitCode).toBe(0);
  });

  it('does not throw where the program no longer reads', async () => {
    const { result } = await run('process.exit(3)', { converse: input => { for (let i = 0; i < 50; i++) input.send('x'.repeat(100_000)); } });
    expect(result.exitCode).toBe(3);
  });

  it('never hands on a line over the limit, whole or cut, and says so', async () => {
    const over: string[] = [];
    const code = "const w=s=>process.stdout.write(s);w('a\\n'+'b'.repeat(2000)+'\\nc\\n');w('d'.repeat(900000));w('tail\\ne\\n');w('f'.repeat(5000))";
    const { lines, result } = await run(code, { lineLimit: { length: 1000, over: from => over.push(from) } });
    expect(lines).toEqual(['a', 'c', 'e']);
    expect(over).toEqual(['stdout', 'stdout', 'stdout']);
    expect(result.stdout.length).toBeLessThanOrEqual(100_000);
  });

  it('hands on a long line whole where it is under the limit', async () => {
    const { lines } = await run("process.stdout.write('x'.repeat(500000)+'\\n')", { lineLimit: { length: 1_000_000, over: () => {} } });
    expect(lines.map(line => line.length)).toEqual([500_000]);
  });
});

describe('the end of a watched program after the time limit', () => {
  const platform = process.platform;
  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: platform });
    vi.restoreAllMocks();
    vi.mocked(spawnSync).mockClear();
  });

  const run = async (code: string, more: Partial<Parameters<typeof runWatchedProcess>[2]> = {}) => {
    const lines: string[] = [];
    const began = Date.now();
    const result = await runWatchedProcess(process.execPath, ['-e', code],
      { cwd: process.cwd(), timeoutMs: 3000, graceMs: 2000, onLine: line => lines.push(line), ...more });
    return { lines, result, took: Date.now() - began };
  };
  /** It ends by itself after a while, so that a failing test leaves nothing behind. */
  const STAYS = 'console.log(process.pid);setTimeout(()=>{},20000)';

  it('says that the limit passed before it hands on what comes later', async () => {
    const seen: string[] = [];
    await run("process.stdout.write('a\\nb');setTimeout(()=>{},20000)", { onLine: line => seen.push(line), onTimeout: () => seen.push('limit') });
    expect(seen).toEqual(['a', 'limit', 'b']);
  });

  // A program that ends when asked, before the grace time: what it started is still in its group.
  const ENDS_WHEN_ASKED = "process.on('SIGTERM',()=>process.exit(0));" + STAYS;

  /** As outside Windows, with the signals to a group only noted. */
  const groupSignals = () => {
    Object.defineProperty(process, 'platform', { value: 'linux' });
    const real = process.kill.bind(process);
    return vi.spyOn(process, 'kill').mockImplementation((pid, signal) => (pid < 0 ? true : real(pid, signal)));
  };

  it('with killGroup kills the process group also where the program closed before the grace time', async () => {
    const kill = groupSignals();
    const { lines, result } = await run(ENDS_WHEN_ASKED, { killGroup: true });
    expect(result.timedOut).toBe(true);
    expect(kill).toHaveBeenCalledWith(-Number(lines[0]), 'SIGKILL');
  });

  // A browser that a sign-in opened is in that group.
  it('without it leaves the group of a program that ended when asked', async () => {
    const kill = groupSignals();
    const { result } = await run(ENDS_WHEN_ASKED);
    expect(result.timedOut).toBe(true);
    expect(kill.mock.calls.filter(([pid]) => pid < 0)).toEqual([]);
  });

  it.runIf(platform !== 'win32')('leaves no program that has its own streams', async () => {
    const { lines, result } = await run("const c=require('child_process').spawn(process.execPath,['-e','setTimeout(()=>{},20000)'],{stdio:'ignore'});"
      + "console.log(c.pid);process.on('SIGTERM',()=>process.exit(0));setTimeout(()=>{},20000)", { killGroup: true });
    expect(result.timedOut).toBe(true);
    const pid = Number(lines[0]);
    expect(pid).toBeGreaterThan(0);
    await expect.poll(() => alive(pid)).toBe(false);
  });

  describe.runIf(platform === 'win32')('where taskkill does not do its work', () => {
    const failing = (): void => {
      vi.mocked(spawnSync).mockReturnValue({ error: new Error('ETIMEDOUT'), status: null } as ReturnType<typeof spawnSync>);
    };
    afterEach(async () => {
      const real = (await vi.importActual<typeof ChildProcesses>('node:child_process')).spawnSync;
      vi.mocked(spawnSync).mockImplementation(real);
    });

    it('gives it two seconds and then kills the program itself', async () => {
      failing();
      const { lines, result, took } = await run(STAYS);
      expect(result.timedOut).toBe(true);
      expect(took).toBeLessThan(10_000);
      expect(vi.mocked(spawnSync).mock.calls[0]![2]).toMatchObject({ timeout: 2000 });
      await expect.poll(() => alive(Number(lines[0]))).toBe(false);
    });

    it('answers in time also where nothing ends the program', async () => {
      failing();
      const kill = vi.spyOn(ChildProcess.prototype, 'kill').mockReturnValue(false);
      const { lines, result, took } = await run(STAYS);
      kill.mockRestore();
      process.kill(Number(lines[0]));
      expect(result.timedOut).toBe(true);
      expect(took).toBeLessThan(12_000);
    });
  });
});
