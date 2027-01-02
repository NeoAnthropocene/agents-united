/**
 * ADR 0156 — where the Codex guard stands, its one hook group, and the switch in the script's first line. The script itself is
 * the registry file `CODEX_GUARD_SOURCE`.
 */
import type { OurCodexHook } from './codex-hooks-file.js';

export const CODEX_HOOKS_FILE = '.codex/hooks.json';
export const CODEX_GUARD_FILE = '.codex/hooks/agents-universe-guard.cjs';
/** Below the registry folder. */
export const CODEX_GUARD_SOURCE = 'hosts/codex/hooks/agents-universe-guard.cjs';
export const CODEX_GUARD_MARKER = 'agents-universe-guard';

// Once released, a change of this text makes every user trust the hook again.
// It holds no double quote, dollar, percent or backtick, and no exclamation mark: every shell has to hand it to Node as it is.
const CODE = [
  "const p=require('path'),f=require('fs'),r='.codex/hooks/agents-universe-guard.cjs',h=d=>f.existsSync(p.join(d,r)),",
  // In a checkout: the top folder that holds the script, else the top itself. Outside Git: the nearest that holds it.
  "w=d=>{let n,t;for(;;){const u=p.dirname(d);if(h(d)){t=d;n=n||d}if(f.existsSync(p.join(d,'.git')))return t||d;if(u===d)return n||d;d=u}},",
  "x=(m,t,o)=>{console.error('agents-universe guard: this tool call is refused because '+r+m+'. In your own terminal, in '+t+', run: npx agents-universe update software-engineering'+o);process.exitCode=2},",
  'c=process.cwd();let d=w(c);',
  // A linked worktree: the same folder of the main checkout.
  "if(h(d)===false)try{const g=p.resolve(String(require('child_process').execFileSync('git',['rev-parse','--git-common-dir'],{stdio:['ignore','pipe','ignore']})).trim());if(p.basename(g)==='.git')d=w(p.join(p.dirname(g),p.relative(d,c)))}catch(e){}",
  // The script's last line exports this value: without it the file is empty or cut off, and no guard ran.
  "const k=()=>x(' cannot run',d,' -t codex --force');",
  "if(h(d))try{require(p.join(d,r))==='whole'||k()}catch(e){k()}else x(' was not found','the project folder (in a Git worktree: in the main checkout)','')",
].join('');

export const CODEX_GUARD_COMMAND = `node -e "${CODE}"`;

export const CODEX_GUARD_HOOK: OurCodexHook = {
  marker: CODEX_GUARD_MARKER,
  group: { matcher: '*', hooks: [{ type: 'command', command: CODEX_GUARD_COMMAND, timeout: 30, onFailure: 'block' }] },
};

const FIRST_LINE = /^const everySession=(true|false);(?=\r?\n)/;

/** The switch of a script; undefined where its first line is not ours. */
export function everySessionOf(script: Buffer): boolean | undefined {
  const found = FIRST_LINE.exec(script.toString('utf8'));
  return found ? found[1] === 'true' : undefined;
}

/** The script with its first line set. Nothing else changes. */
export function withEverySession(script: Buffer, on: boolean): Buffer {
  const text = script.toString('utf8');
  if (!FIRST_LINE.test(text)) throw new Error('The guard script does not have the switch in its first line.');
  return Buffer.from(text.replace(FIRST_LINE, `const everySession=${on};`), 'utf8');
}
