/**
 * Whether a hook command of `.codex/hooks.json` runs the guard script: `node` that takes it as the script or as a preload, or
 * that loads it in the code of -e or -p. A command that only names the file is the user's.
 */
import { CODEX_GUARD_FILE } from './codex-guard-entry.js';

const PARTS = /(&&|\|\||[;|&\n])|((?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s"';|&]+)+)/g;
const QUOTED = /"((?:\\.|[^"\\])*)"|'([^']*)'/g;
const CODE_OPTIONS = ['-e', '--eval', '-p', '--print', '-pe'];
const PRELOAD_OPTIONS = ['-r', '--require', '--import', '--loader', '--experimental-loader'];
const OTHER_OPTIONS_WITH_A_VALUE = ['-C', '--conditions', '--title', '--env-file'];
const LOADS = /\b(require|import)\s*\(/;

/** The words of each simple command in the line, without their quotes. */
function commandsIn(line: string): string[][] {
  const found: string[][] = [[]];
  for (const [, operator, word] of line.matchAll(PARTS)) {
    if (operator) found.push([]);
    else found.at(-1)!.push(word!.replace(QUOTED, (_all, double: string | undefined, single: string | undefined) => single ?? double!.replace(/\\(["\\])/g, '$1')));
  }
  return found;
}

const slashed = (text: string): string => text.replace(/\\+/g, '/');
const isScript = (word: string): boolean => slashed(word) === CODEX_GUARD_FILE || slashed(word).endsWith(`/${CODEX_GUARD_FILE}`);

function runs(words: string[]): boolean {
  const program = words.findIndex(word => !/^[A-Za-z_]\w*=/.test(word));
  if (program < 0 || !/(^|\/)node(\.exe)?$/i.test(slashed(words[program]!))) return false;
  for (let at = program + 1; at < words.length; at += 1) {
    const word = words[at]!;
    if (word === '--') return isScript(words[at + 1] ?? '');
    if (word === '-c' || word === '--check') return false;
    if (!word.startsWith('-')) return isScript(word);
    const equals = word.indexOf('=');
    const option = equals < 0 ? word : word.slice(0, equals);
    const value = (): string => (equals < 0 ? words[++at] ?? '' : word.slice(equals + 1));
    // What follows the code are its arguments: nothing there is run.
    if (CODE_OPTIONS.includes(option)) {
      const code = slashed(value());
      return code.includes(CODEX_GUARD_FILE) && LOADS.test(code);
    }
    if (PRELOAD_OPTIONS.includes(option)) {
      if (isScript(value())) return true;
    } else if (OTHER_OPTIONS_WITH_A_VALUE.includes(option)) value();
  }
  return false;
}

export const runsGuardScript = (command: string): boolean => commandsIn(command).some(runs);
