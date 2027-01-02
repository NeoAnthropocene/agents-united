import { describe, expect, it } from 'vitest';
import { runWatchedProcess } from '../src/core/process-runner.js';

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
