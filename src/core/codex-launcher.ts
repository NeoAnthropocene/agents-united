/**
 * `agents start` for the native Codex package (ADR 0156): the checks before a start, the one argument that Codex gets, and the
 * session itself. Nothing here prints. The task goes to Codex and into the dry-run text only: no other sentence and no error holds it.
 * It goes there only where Codex reports our guard as trusted or switched off; else the message of a start without a task goes.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'fs-extra';
import { findCodex, type CodexProgram } from './codex-connect.js';
import { codexHealth, type CodexHealth } from './codex-doctor.js';
import { CODEX_GUARD_FILE } from './codex-guard-entry.js';
import { codexHooksHere, codexScriptFolder } from './codex-guard-install.js';
import { askCodexTrust } from './codex-guard-trust.js';
import { CODEX_LINKED_WORKTREE, codexConfigNotes, codexScriptAboveEdited, codexTaskKept, codexTrustText } from './codex-guard-view.js';
import { CODEX_BUNDLE, CODEX_LEAD, CODEX_START } from './codex-projector.js';
import { ALLOW_TBA_FLAG } from './hosts.js';
import { isHomeFolder } from './inventory.js';
import { isCodexRecord } from './lockfile-check.js';
import { runWatchedProcess, type WatchedRunner } from './process-runner.js';
import { codexStateDir, lockfilePathIn } from './state-dir.js';
import type { CodexGuardState, CodexStartAnswer, CodexStartPlan } from './types.js';

/** A request to Codex, not a lock. */
const NO_TASK = 'I have not named a task yet. Ask me what to work on, and run nothing before I answer.';
const MIN_VERSION = [0, 180, 0] as const;
const VERSION_TIMEOUT_MS = 15_000;

/** It always begins with `$`, so no task can be read as a subcommand or an option of Codex. */
export const codexFirstMessage = (task?: string): string => `$${CODEX_LEAD}\n\n${task?.trim() ? task : NO_TASK}`;

export const CODEX_DASH_TASK = 'A task that begins with "-" needs a space before it.';

/** Every option of `start`, by the name the parser gives it, is in exactly one of the two; a test holds the command to it. */
export const CODEX_START_OPTIONS: { readonly works: readonly string[]; readonly refused: readonly string[] } = {
  works: ['host', 'dryRun'],
  refused: ['global', 'headless', 'bg', 'teams', 'plugin', 'team', 'allowAddons'],
};

const REFUSAL_REASONS: Readonly<Record<string, string>> = {
  global: '-g does not work with Codex: its team is installed for one project only, not in your home folder.',
  headless: '--headless does not work with Codex: nobody could answer its question about trusting the guards.',
};

/** The sentences that refuse a typed option; `options` is what the parser hands to the command. */
export function codexOptionRefusal(options: Readonly<Record<string, unknown>>): string[] | undefined {
  // One letter is the parser's short alias of an option that stands here under its long name too; `--` is not an option.
  const typed = Object.entries(options).filter(([name, value]) => name.length > 1 && name !== '--' && value !== undefined && !CODEX_START_OPTIONS.works.includes(name));
  if (typed.length === 0) return undefined;
  const flag = (name: string, value: unknown): string => `--${value === false ? 'no-' : ''}${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;
  return [...typed.map(([name, value]) => REFUSAL_REASONS[name] ?? `${flag(name, value)} does not work with Codex.`), 'Run the command again without it.'];
}

const VERSION = /(?<![\d.])(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?!\.?\d)/;

/** The version in the line `codex-cli <version>`. No such line, or two that differ: undefined. */
function versionLine(output: string): string | undefined {
  const found = new Set(output.split('\n').flatMap(line => {
    const version = /^codex-cli (\S+)\s*$/.exec(line)?.[1];
    return version !== undefined && VERSION.exec(version)?.[0] === version ? [version] : [];
  }));
  return found.size === 1 ? [...found][0] : undefined;
}

/** What `codex --version` names, or undefined where it cannot be read. A program that does not answer is ended with all that it started. */
export async function readCodexVersion(
  program: { executable: string; prefixArgs: string[] },
  options: { cwd: string; timeoutMs?: number; watched?: WatchedRunner },
): Promise<string | undefined> {
  const result = await (options.watched ?? runWatchedProcess)(program.executable, [...program.prefixArgs, '--version'], {
    cwd: options.cwd, timeoutMs: options.timeoutMs ?? VERSION_TIMEOUT_MS, onLine: () => {}, killGroup: true,
  });
  if (result.timedOut || result.exitCode !== 0) return undefined;
  return versionLine(result.stdout);
}

/** By the order of semantic versions: a pre-release comes before its release. */
export function codexTooOld(version: string): boolean {
  const [, major, minor, patch, pre] = VERSION.exec(version)!;
  const found = [major, minor, patch].map(Number);
  const first = found.findIndex((part, index) => part !== MIN_VERSION[index]);
  return first === -1 ? pre !== undefined : found[first]! < MIN_VERSION[first]!;
}

/** One argument as the command line of Windows holds it. */
const quoted = (arg: string): string => (arg !== '' && !/[ \t"]/.test(arg) ? arg : `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`);

/** Windows takes 32,767 characters for a whole command line, Linux 131,072 bytes for one argument; some room is left on both. */
export function codexCommandTooLong(executable: string, args: readonly string[], platform: NodeJS.Platform = process.platform): boolean {
  if (platform === 'win32') return [executable, ...args].map(quoted).join(' ').length > 32_000;
  return args.some(arg => Buffer.byteLength(arg) > 131_000);
}

const TOO_LONG = 'The task is too long to hand to Codex on the command line. Shorten it, or start without a task and paste it into Codex.';
const ADD = `agents add ${CODEX_BUNDLE} -t codex ${ALLOW_TBA_FLAG}`;
const LEAD_REL = `.agents/skills/${CODEX_LEAD}/SKILL.md`;
/** The guard is not there, or not where Codex would run it. What the user changed themselves is said, and Codex starts. */
const CLOSED: ReadonlySet<CodexGuardState> = new Set<CodexGuardState>([
  'not-installed', 'script-missing', 'script-blocked', 'script-link', 'script-unfinished', 'entry-missing', 'entry-elsewhere', 'unreadable',
]);

const refused = (...lines: string[]): CodexStartAnswer => ({ ok: false, lines });

/** Whether the Codex record of this folder holds the Bundle. */
const holds = async (dir: string, bundle: string): Promise<boolean> => {
  const lock: unknown = await fs.readJson(lockfilePathIn(codexStateDir(dir))).catch(() => null);
  return isCodexRecord(lock) && !!(lock as { installed?: { bundles?: string[] } }).installed?.bundles?.includes(bundle);
};

/**
 * The nearest folder above that has the install, up to the Git top: nothing above the folder that holds `.git` is looked at, so a
 * linked worktree never names its main checkout.
 */
export async function codexInstallAbove(root: string, bundle: string = CODEX_BUNDLE): Promise<string | undefined> {
  for (let dir = path.resolve(root); dir !== path.dirname(dir) && !await fs.pathExists(path.join(dir, '.git'));) {
    dir = path.dirname(dir);
    if (!isHomeFolder(dir) && await holds(dir, bundle)) return dir;
  }
  return undefined;
}

async function notInstalled(root: string, noNativeFiles: boolean): Promise<CodexStartAnswer> {
  if (noNativeFiles) {
    return refused('This project has the Codex files of --no-native, which agents start cannot open.',
      `Remove them first: agents remove ${CODEX_BUNDLE} -t codex`, `Then: ${ADD}`);
  }
  const above = await codexInstallAbove(root);
  if (above) return refused(`The Codex team is installed in ${above}, not in this folder.`, `Go to that folder and run: ${CODEX_START}`);
  return refused('The native Codex package is not installed in this project.', `Install it: ${ADD}`);
}

/** What of the install keeps Codex closed, and what is only said before it opens. */
async function judge(root: string, health: CodexHealth): Promise<{ closed: string[]; said: string[] }> {
  const closed = (health.guardStates ?? []).filter(one => CLOSED.has(one.state)).map(one => one.line);
  const isLead = (finding: CodexHealth['findings'][number]): boolean => finding.kind === 'missing' && finding.item === LEAD_REL;
  const line = (finding: CodexHealth['findings'][number]): string =>
    finding.fix && !finding.message.includes(finding.fix) ? `${finding.message} Run: ${finding.fix}` : finding.message;
  if (!await fs.stat(path.join(root, LEAD_REL)).then(stat => stat.isFile(), () => false)) {
    const found = health.findings.find(isLead);
    closed.unshift(found ? line(found) : `Missing installed file ${LEAD_REL}. Run: agents update ${CODEX_BUNDLE}`);
  }
  const off = codexConfigNotes({ holds: false, off: true });
  const said = [
    ...(health.guard ?? []).filter(note => note === CODEX_LINKED_WORKTREE || off.includes(note)),
    ...health.findings.filter(finding => !isLead(finding) && !closed.includes(finding.message)).map(line),
  ];
  return { closed, said };
}

/**
 * Where Codex would run the script of a folder above `root`: that folder, and what its script is by the record of that folder.
 * `edited`: changed after the install. `foreign`: no record of ours names it, or it is a link, a folder or cut off.
 */
async function scriptAbove(root: string): Promise<{ folder: string; script: 'unchanged' | 'edited' | 'foreign' } | undefined> {
  const folder = await codexScriptFolder(root);
  if (folder === path.resolve(root)) return undefined;
  const health = await codexHealth(folder).catch(() => undefined);
  const states = health?.guardStates?.map(one => one.state) ?? [];
  if (!health?.record?.projections?.[CODEX_GUARD_FILE] || states.some(state => CLOSED.has(state) && state.startsWith('script-'))) {
    return { folder, script: 'foreign' };
  }
  return { folder, script: states.includes('script-changed') ? 'edited' : 'unchanged' };
}

export interface CodexStartInput {
  bundle: string;
  /** The folder of the project. */
  root: string;
  /** As the parser hands them to the command. */
  options: Readonly<Record<string, unknown>>;
  /** The words typed after the Bundle, also those after `--`. */
  words: readonly string[];
  /** The project holds the Codex files of --no-native. */
  noNativeFiles: boolean;
  find?: () => CodexProgram;
  versionTimeoutMs?: number;
  trustTimeoutMs?: number;
}

/** Everything that is checked before a session: the command line, then the install, then Codex itself. Nothing is written. */
export async function planCodexStart(input: CodexStartInput): Promise<CodexStartAnswer> {
  const { bundle, root } = input;
  // The parser reads the word after --dry-run as its value: it is a word of the task.
  const words = typeof input.options.dryRun === 'string' ? [...input.words, input.options.dryRun] : input.words;
  const option = codexOptionRefusal(input.options);
  if (option) return refused(...option);
  if (words.length > 1) return refused(`There are extra words without quotes. Put the whole task in quotes: ${CODEX_START} "<your task>"`);
  if (bundle !== CODEX_BUNDLE) return refused(`A Codex team exists for the Bundle ${CODEX_BUNDLE} only.`, `Run: ${CODEX_START}`);
  if (isHomeFolder(root)) {
    return refused('The Codex team is installed for one project only, and this is your home folder.', `Go to the project folder and run: ${CODEX_START}`);
  }

  const health = await codexHealth(root);
  if (!health) return notInstalled(root, input.noNativeFiles);
  // Doctor's own sentence, which names the repair.
  if (!health.record) return input.noNativeFiles ? notInstalled(root, true) : refused(...health.findings.map(finding => finding.message));
  const { closed, said } = await judge(root, health);
  if (closed.length > 0) return refused(...closed);

  const program = (input.find ?? findCodex)();
  if (!program.found) return refused(program.reason);
  const version = await readCodexVersion(program, { cwd: root, timeoutMs: input.versionTimeoutMs });
  if (version === undefined) return refused('The version of Codex could not be read. Try: codex --version');
  if (codexTooOld(version)) {
    return refused(`Codex ${version} is too old for this team. It needs ${MIN_VERSION.join('.')} or later. Update Codex, then run the command again.`);
  }

  // A task that is too long is refused before Codex is asked anything.
  const full = codexFirstMessage(words[0]);
  if (codexCommandTooLong(program.executable, [...program.prefixArgs, full])) return refused(TOO_LONG);
  const { off, linked } = await codexHooksHere(root);
  const above = await scriptAbove(root);
  const asked = await askCodexTrust(program, { root, off, timeoutMs: input.trustTimeoutMs });
  // A bad answer and "off" say what they say; for any other, the script that would run has to be ours.
  const trust = above?.script === 'foreign' && asked !== 'unknown' && asked !== 'off' ? 'other-script' : asked;
  const args = [...program.prefixArgs, codexTaskKept(trust) ? codexFirstMessage() : full];
  const edited = above?.script === 'edited' ? codexScriptAboveEdited(above.folder) : [];
  const told = codexTrustText(trust, { task: !!words[0]?.trim(), configOff: off, linked, folder: above?.folder });
  return { ok: true, plan: { executable: program.executable, args, cwd: root }, said: [...said, ...edited, ...told] };
}

/** In lines of at most `width` characters, cut after a space where one is; every character stays. */
const folded = (line: string, width: number): string[] => line.match(new RegExp(`.{1,${width}}(?<= |$)|.{1,${width}}`, 'gu')) ?? [line];

/**
 * For the dry run: the one screen that shows the task. A terminal wraps it itself; `width` is for where there is none, so that
 * the argument does not draw a box as wide as the task.
 */
export const codexPlanText = ({ executable, args, cwd }: CodexStartPlan, width?: number): string => {
  const argument = `Argument: ${JSON.stringify(args.at(-1))}`;
  return [
    `Program: ${[executable, ...args.slice(0, -1)].join(' ')}`,
    `Folder: ${cwd}`,
    ...(width ? folded(argument, width) : [argument]),
  ].join('\n');
};

/** What is shown before Codex takes the terminal. */
export const codexStartingText = ({ executable, args, cwd }: CodexStartPlan): string =>
  [`Program: ${[executable, ...args.slice(0, -1)].join(' ')}`, `Folder: ${cwd}`].join('\n');

export const codexEndText = (code: number): string => (code === 0 ? '✔ Codex session finished.' : `Codex ended with exit code ${code}.`);

/** A sentence of our own: the error of Node carries the arguments, and with them the task. */
function startFailure(error: unknown): Error {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'E2BIG' || code === 'ENAMETOOLONG') return new Error(TOO_LONG);
  return new Error(`Codex could not be started${typeof code === 'string' ? ` (${code})` : ''}.`);
}

/**
 * Opens the session in this terminal, with the environment as it is and no shell, and answers with the exit code of Codex, or 128 and
 * the number of the signal that ended it. Ctrl+C reaches Codex too, which decides what it means, so it is ignored here meanwhile.
 */
export function launchCodex({ executable, args, cwd }: CodexStartPlan): Promise<number> {
  return new Promise((resolve, reject) => {
    let child: ChildProcess;
    try {
      child = spawn(executable, args, { cwd, stdio: 'inherit', shell: false });
    } catch (error) {
      reject(startFailure(error));
      return;
    }
    const ignore = (): void => {};
    // Windows sends these to every program of the console itself, and `kill` there would end only the first one.
    const handOn = (signal: NodeJS.Signals): void => {
      if (process.platform !== 'win32') child.kill(signal);
    };
    const listeners = [['SIGINT', ignore], ['SIGTERM', handOn], ['SIGHUP', handOn]] as const;
    for (const [signal, listener] of listeners) process.on(signal, listener);
    const done = (): void => {
      for (const [signal, listener] of listeners) process.off(signal, listener);
    };
    child.on('error', error => {
      // After a start it is about a signal that could not be handed on; the session goes on.
      if (child.pid !== undefined) return;
      done();
      reject(startFailure(error));
    });
    child.on('exit', (code, signal) => {
      done();
      resolve(code ?? 128 + os.constants.signals[signal!]);
    });
  });
}
