import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CODEX_GUARD_COMMAND, CODEX_GUARD_FILE, CODEX_GUARD_HOOK, CODEX_GUARD_MARKER, CODEX_GUARD_SOURCE, CODEX_HOOKS_FILE,
  everySessionOf, withEverySession,
} from '../src/core/codex-guard-entry.js';
import { codexScriptFolder } from '../src/core/codex-guard-install.js';
import { CODEX_GUARD_SCRIPT } from '../src/core/codex-guard.js';
import { runLine, shells } from './helpers/shells.js';

/** A change of this text makes every user of the guard trust it again. */
const LINE = `node -e "const p=require('path'),f=require('fs'),r='.codex/hooks/agents-universe-guard.cjs',h=d=>f.existsSync(p.join(d,r)),w=d=>{let n,t;for(;;){const u=p.dirname(d);if(h(d)){t=d;n=n||d}if(f.existsSync(p.join(d,'.git')))return t||d;if(u===d)return n||d;d=u}},x=(m,t,o)=>{console.error('agents-universe guard: this tool call is refused because '+r+m+'. In your own terminal, in '+t+', run: npx agents-universe update software-engineering'+o);process.exitCode=2},c=process.cwd();let d=w(c);if(h(d)===false)try{const g=p.resolve(String(require('child_process').execFileSync('git',['rev-parse','--git-common-dir'],{stdio:['ignore','pipe','ignore']})).trim());if(p.basename(g)==='.git')d=w(p.join(p.dirname(g),p.relative(d,c)))}catch(e){}const k=()=>x(' cannot run',d,' -t codex --force');if(h(d))try{require(p.join(d,r))==='whole'||k()}catch(e){k()}else x(' was not found','the project folder (in a Git worktree: in the main checkout)','')"`;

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

/** The entry's code with the guard's own script, whole and incomplete. */
describe('a script that is not whole', () => {
  const code = CODEX_GUARD_COMMAND.slice('node -e "'.length, -1);
  let root: string;
  beforeAll(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex cut ')));
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, '.codex', 'hooks'), { recursive: true });
  });
  afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

  const call = (script: string, command: string) => {
    fs.writeFileSync(path.join(root, CODEX_GUARD_FILE), script);
    const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command }, agent_type: 'backend-architect' });
    return spawnSync(process.execPath, ['-e', code], { cwd: root, input, encoding: 'utf8' });
  };
  const text = CODEX_GUARD_SCRIPT;
  const CUTS: Array<[string, string]> = [
    ['empty', ''],
    ['after the first line', text.slice(0, text.indexOf('\n') + 1)],
    ['inside the header', text.slice(0, 300)],
    ['in the middle', text.slice(0, Math.floor(text.length / 2))],
    ['just before the last line', text.slice(0, text.lastIndexOf('module.exports'))],
    ['inside the last line', text.slice(0, -6)],
  ];

  it.each(CUTS)('is refused as a guard that cannot run: %s', (_, script) => {
    const result = call(script, 'git status');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(`cannot run. In your own terminal, in ${root}, run: npx agents-universe update software-engineering -t codex --force`);
  });

  it.each([false, true])('runs when it is whole, with the switch %j', on => {
    const script = withEverySession(Buffer.from(text), on).toString();
    expect(call(script, 'git status')).toMatchObject({ status: 0, stdout: '', stderr: '' });
    const refused = call(script, 'git push --force');
    expect(refused).toMatchObject({ status: 0, stderr: '' });
    expect(refused.stdout).toContain('"permissionDecision":"deny"');
  });
});

/** `codexScriptFolder` says in our own code what the shipped command does: here both answer for the same layouts. */
describe('the folder whose script the command runs, for a project folder that holds one', () => {
  const code = CODEX_GUARD_COMMAND.slice('node -e "'.length, -1);
  let base: string;
  beforeAll(() => { base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'codex folder '))); });
  afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

  type Layout = { scripts: string[]; git?: Record<string, 'folder' | 'file'>; from: string; runs: string };
  it.each<[string, Layout]>([
    ['the Git top holds one too', { scripts: ['', 'a/b'], git: { '': 'folder' }, from: 'a/b', runs: '' }],
    ['the Git top holds none', { scripts: ['a/b'], git: { '': 'folder' }, from: 'a/b', runs: 'a/b' }],
    ['a folder between holds one', { scripts: ['a', 'a/b'], git: { '': 'folder' }, from: 'a/b', runs: 'a' }],
    ['the project folder is the Git top', { scripts: ['', 'a'], git: { a: 'folder' }, from: 'a', runs: 'a' }],
    ['no Git', { scripts: ['', 'a'], from: 'a', runs: 'a' }],
    ['.git is a file', { scripts: ['', 'a'], git: { '': 'file' }, from: 'a', runs: '' }],
    ['a linked worktree', { scripts: ['', 'tree', 'tree/a'], git: { '': 'folder', tree: 'file' }, from: 'tree/a', runs: 'tree' }],
  ])('%s', async (name, { scripts, git = {}, from, runs }) => {
    const top = path.join(base, name);
    const cwd = path.join(top, from);
    fs.mkdirSync(cwd, { recursive: true });
    for (const folder of scripts) {
      fs.mkdirSync(path.join(top, folder, '.codex', 'hooks'), { recursive: true });
      fs.writeFileSync(path.join(top, folder, CODEX_GUARD_FILE), "process.stdout.write(__dirname);module.exports='whole'");
    }
    for (const [folder, kind] of Object.entries(git)) {
      if (kind === 'folder') fs.mkdirSync(path.join(top, folder, '.git'));
      else fs.writeFileSync(path.join(top, folder, '.git'), 'gitdir: /somewhere/.git/worktrees/x\n');
    }
    const ran = spawnSync(process.execPath, ['-e', code], { cwd, input: '', encoding: 'utf8' });
    expect(ran.status, ran.stderr).toBe(0);
    expect(path.resolve(ran.stdout, '..', '..')).toBe(path.resolve(top, runs));
    expect(await codexScriptFolder(cwd)).toBe(path.resolve(top, runs));
  });
});

/** The command line in every shell that is here, from the places it has to find the script from. */
describe('the command line', () => {
  let base: string;
  const put = (root: string, text: string): void => {
    fs.mkdirSync(path.join(root, '.codex', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(root, CODEX_GUARD_FILE), text);
  };
  const good = (name: string): string => `let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{process.stdout.write('${name}:'+JSON.parse(s).tool)});module.exports='whole'`;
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
    const both = project('both');
    put(both, good('TOP'));
    put(path.join(both, 'sub dir'), good('LOWER'));
    const own = project('own');
    put(own, good('OF MAIN'));
    put(path.join(base, 'own tree'), good('TREE'));
    put(path.join(base, 'own tree', 'sub dir'), good('LOWER'));
    const loose = path.join(base, 'loose');
    put(loose, good('OUTER'));
    put(path.join(loose, 'in'), good('INNER'));
    fs.mkdirSync(path.join(loose, 'in', 'deeper'));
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
      ['installs in the top folder and in a subfolder', path.join(both, 'sub dir', 'deep'), 'TOP:x'],
      ['the same, in a worktree', path.join(base, 'both tree', 'sub dir', 'deep'), 'TOP:x'],
      ['a worktree with its own', path.join(base, 'own tree', 'sub dir', 'deep'), 'TREE:x'],
      ['no Git: the nearest', path.join(loose, 'in', 'deeper'), 'INNER:x'],
      ['no script', none, 'was not found'],
      ['no script, worktree', path.join(base, 'none tree'), 'was not found'],
      ['worktree of a bare repository', path.join(base, 'bare tree'), 'was not found'],
      ['submodule without a script', path.join(main, 'module'), 'was not found'],
      ['syntax error in the script', broken, 'cannot run'],
      ['the same, from a subfolder', path.join(broken, 'sub dir'), 'cannot run'],
      ['a folder in its place', folder, 'cannot run'],
    ];
  }, 120_000);

  afterAll(() => fs.rmSync(path.dirname(base), { recursive: true, force: true }));

  for (const [name, shell] of shells) {
    it.skipIf(!shell)(`finds the script or refuses with one line, in ${name}`, async () => {
      for (const [what, cwd, expected] of cases) {
        const result = await runLine(shell!, CODEX_GUARD_COMMAND, cwd, '{"tool":"x"}');
        const text = `${result.stdout}${result.stderr}`.trim();
        if (expected.endsWith(':x')) {
          expect({ what, text, status: result.status }).toEqual({ what, text: expected, status: 0 });
          continue;
        }
        expect(text, what).toContain(expected);
        expect(text, what).not.toContain('\n');
        // A script that was found names its folder; without one nothing is known to name.
        expect(text, what).toMatch(expected === 'cannot run'
          ? /In your own terminal, in [^,]*[\\/](broken|folder), run: npx/
          : /in the project folder \(in a Git worktree: in the main checkout\), run: npx/);
        // Plain PowerShell turns exit 2 into 1.
        expect([1, 2], what).toContain(result.status);
      }
    }, 120_000);
  }
});
