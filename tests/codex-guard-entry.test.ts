import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CODEX_GUARD_COMMAND, CODEX_GUARD_FILE, CODEX_GUARD_HOOK, CODEX_GUARD_MARKER, CODEX_GUARD_SOURCE, CODEX_HOOKS_FILE,
  everySessionOf, withEverySession,
} from '../src/core/codex-guard-entry.js';

/** A change of this text makes every user of the guard trust it again. */
const LINE = `node -e "const p=require('path'),f=require('fs'),r='.codex/hooks/agents-universe-guard.cjs',h=d=>f.existsSync(p.join(d,r)),w=d=>{for(;;){const u=p.dirname(d);if(h(d)||f.existsSync(p.join(d,'.git'))||u===d)return d;d=u}},x=(m,o)=>{console.error('agents-universe guard: this tool call is refused because '+r+m+'. In your own terminal, in the project folder (in a Git worktree: in the main checkout), run: npx agents-universe update software-engineering'+o);process.exitCode=2},c=process.cwd();let d=w(c);if(h(d)===false)try{const g=p.resolve(String(require('child_process').execFileSync('git',['rev-parse','--git-common-dir'],{stdio:['ignore','pipe','ignore']})).trim());if(p.basename(g)==='.git')d=w(p.join(p.dirname(g),p.relative(d,c)))}catch(e){}if(h(d))try{require(p.join(d,r))}catch(e){x(' cannot run',' -t codex --force')}else x(' was not found','')"`;

describe('the hook entry', () => {
  it('is one group with one handler', () => {
    expect(CODEX_GUARD_HOOK).toEqual({
      marker: CODEX_GUARD_MARKER,
      group: { matcher: '*', hooks: [{ type: 'command', command: LINE, timeout: 30, onFailure: 'block' }] },
    });
    expect(CODEX_GUARD_COMMAND).toBe(LINE);
    expect(LINE).toContain(CODEX_GUARD_MARKER);
  });

  it('names its places', () => {
    expect(CODEX_HOOKS_FILE).toBe('.codex/hooks.json');
    expect(CODEX_GUARD_FILE).toBe('.codex/hooks/agents-universe-guard.cjs');
    expect(CODEX_GUARD_SOURCE).toBe('hosts/codex/hooks/agents-universe-guard.cjs');
  });
});

describe('the switch in the first line of the script', () => {
  const script = (line: string, nl = '\n'): Buffer => Buffer.from(`${line}${nl}const rest = 'const everySession=false;';${nl}`, 'utf8');

  it.each(['\n', '\r\n'])('is set and read, with line ends %j', nl => {
    const off = script('const everySession=false;', nl);
    const on = script('const everySession=true;', nl);
    expect(withEverySession(off, true)).toEqual(on);
    expect(withEverySession(on, false)).toEqual(off);
    expect(withEverySession(off, false)).toEqual(off);
    expect(everySessionOf(off)).toBe(false);
    expect(everySessionOf(on)).toBe(true);
  });

  it.each(['', 'x', '// const everySession=true;', 'const everySession = true;', 'const everySession=maybe;'])('is unknown for a first line %j', line => {
    expect(everySessionOf(script(line))).toBeUndefined();
    expect(() => withEverySession(script(line), true)).toThrow('first line');
  });
});

/** The command line in every shell that is here, from the places it has to find the script from. */
describe('the command line', () => {
  let base: string;
  const put = (root: string, text: string): void => {
    fs.mkdirSync(path.join(root, '.codex', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(root, CODEX_GUARD_FILE), text);
  };
  const good = (name: string): string => `let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{process.stdout.write('${name}:'+JSON.parse(s).tool)})`;
  let cases: Array<[string, string, string]>;

  beforeAll(() => {
    base = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'codex line ')), 'hard cases');
    fs.mkdirSync(base, { recursive: true });
    put(base, good('PARENT')); // no project below may use this one
    const project = (name: string): string => {
      const root = path.join(base, name);
      fs.mkdirSync(path.join(root, 'sub dir', 'deep'), { recursive: true });
      fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
      fs.writeFileSync(path.join(root, 'sub dir', 'deep', 'a.txt'), 'a');
      fs.writeFileSync(path.join(root, '.gitignore'), '.codex\n');
      const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
      git('init', '-q');
      git('add', '-A');
      git('-c', 'user.name=x', '-c', 'user.email=x@example.invalid', 'commit', '-qm', 'x');
      git('worktree', 'add', '-q', '-b', 'linked', path.join(base, `${name} tree`));
      return root;
    };
    const main = project('main one');
    put(main, good('MAIN'));
    const part = project('part');
    put(path.join(part, 'sub dir'), good('PART'));
    const none = project('none');
    const broken = project('broken');
    put(broken, 'const = 1');
    const folder = project('folder');
    fs.mkdirSync(path.join(folder, CODEX_GUARD_FILE), { recursive: true });
    const bare = path.join(base, 'bare.git');
    execFileSync('git', ['clone', '-q', '--bare', main, bare], { stdio: 'pipe' });
    execFileSync('git', ['-C', bare, 'worktree', 'add', '-q', '-b', 'of-bare', path.join(base, 'bare tree')], { stdio: 'pipe' });
    execFileSync('git', ['-C', main, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', none, 'module'], { stdio: 'pipe' });
    cases = [
      ['root', main, 'MAIN:x'],
      ['subfolder', path.join(main, 'sub dir', 'deep'), 'MAIN:x'],
      ['worktree, subfolder', path.join(base, 'main one tree', 'sub dir'), 'MAIN:x'],
      ['install in a subfolder', path.join(part, 'sub dir', 'deep'), 'PART:x'],
      ['the same, in a worktree', path.join(base, 'part tree', 'sub dir', 'deep'), 'PART:x'],
      ['no script', none, 'was not found'],
      ['no script, worktree', path.join(base, 'none tree'), 'was not found'],
      ['worktree of a bare repository', path.join(base, 'bare tree'), 'was not found'],
      ['submodule without a script', path.join(main, 'module'), 'was not found'],
      ['syntax error in the script', broken, 'cannot run'],
      ['a folder in its place', folder, 'cannot run'],
    ];
  }, 120_000);

  afterAll(() => fs.rmSync(path.dirname(base), { recursive: true, force: true }));

  interface Shell { program: string; args: (line: string) => string[]; verbatim?: boolean }
  const windows = process.platform === 'win32';
  const onPath = (program: string): string | undefined => (process.env.PATH ?? '').split(path.delimiter)
    .map(folder => path.join(folder, program)).find(file => fs.existsSync(file));
  const ps = (program: string): Shell => ({ program, args: line => ['-NoProfile', '-Command', line] });
  const sh = (program: string): Shell => ({ program, args: line => ['-lc', line] });
  const cmd = (...flags: string[]): Shell => ({ program: process.env.COMSPEC!, args: line => [...flags, '/C', `"${line}"`], verbatim: true });
  const gitBash = 'C:/Program Files/Git/bin/bash.exe';
  const shells: Array<[string, Shell | undefined]> = windows
    ? [
        ['cmd', cmd()],
        ['cmd with delayed expansion', cmd('/V:ON')],
        ['pwsh', onPath('pwsh.exe') ? ps('pwsh') : undefined],
        ['Windows PowerShell', onPath('powershell.exe') ? ps('powershell') : undefined],
        ['Git Bash', fs.existsSync(gitBash) ? sh(gitBash) : undefined],
      ]
    : [
        ['sh', sh('/bin/sh')],
        ...['bash', 'zsh', 'dash'].map((name): [string, Shell | undefined] => [name, onPath(name) ? sh(name) : undefined]),
      ];

  const run = (shell: Shell, cwd: string): Promise<{ status: number | null; stdout: string; stderr: string }> => new Promise((resolve, reject) => {
    const child = spawn(shell.program, shell.args(CODEX_GUARD_COMMAND), { cwd, windowsVerbatimArguments: shell.verbatim });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', piece => { stdout += piece; });
    child.stderr.on('data', piece => { stderr += piece; });
    child.on('error', reject);
    child.on('close', status => resolve({ status, stdout, stderr }));
    child.stdin.end('{"tool":"x"}');
  });

  for (const [name, shell] of shells) {
    it.skipIf(!shell)(`finds the script or refuses with one line, in ${name}`, async () => {
      for (const [what, cwd, expected] of cases) {
        const result = await run(shell!, cwd);
        const text = `${result.stdout}${result.stderr}`.trim();
        if (expected.endsWith(':x')) {
          expect({ what, text, status: result.status }).toEqual({ what, text: expected, status: 0 });
          continue;
        }
        expect(text, what).toContain(expected);
        expect(text, what).not.toContain('\n');
        // Plain PowerShell turns exit 2 into 1.
        expect([1, 2], what).toContain(result.status);
      }
    }, 120_000);
  }
});
