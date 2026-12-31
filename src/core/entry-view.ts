/**
 * The first screen of `agents` alone and the short texts for a mistyped command, name or option: data in, lines out. Nothing here reads
 * a file or a terminal. A command is never broken.
 */
import pc from 'picocolors';
import { wrap } from './doctor-view.js';
import { asTyped } from './own-command.js';

export interface FirstScreenInput {
  version: string;
  bundleCount: number;
  /** Titles of the Bundles installed in this folder. */
  project: readonly string[];
  /** The same for the home folder. */
  home: readonly string[];
  /** Full command, e.g. `agents start software-engineering`; absent when nothing can be started. */
  start?: string;
  width: number;
  color: boolean;
  /** How this person types the program; `agents` when absent. */
  command?: string;
}

const TITLE_LIMIT = 3;
/** Width of a label and the spaces after it, at least; longer commands widen it. */
const COLUMN = 17;

/** The first three names and the number of the others. */
export function shortList(names: readonly string[]): string {
  const shown = names.slice(0, TITLE_LIMIT).join(', ');
  return names.length > TITLE_LIMIT ? `${shown} and ${names.length - TITLE_LIMIT} more` : shown;
}

export function renderFirstScreen(input: FirstScreenInput): string[] {
  const { width, start } = input;
  const colors = pc.createColors(input.color);
  const typed = (text: string): string => asTyped(text, input.command);
  const column = Math.max(COLUMN, typed('agents --help').length + 4);

  const row = (label: string, value: string, paint: (text: string) => string = text => text): string[] => {
    const head = `  ${label.padEnd(column)}`;
    const [first, ...rest] = wrap(value, width, ' '.repeat(head.length), head);
    return [first.replace(label, paint(label)), ...rest];
  };
  const command = (name: string, what: string): string[] => row(typed(name), what, colors.cyan);

  const lead = start ? 'Start it:' : 'Start here:';
  const next = start ?? typed('agents add');
  const nextLines = lead.length + 1 + next.length <= width
    ? [`${lead} ${colors.cyan(next)}`]
    : [lead, `  ${colors.cyan(next)}`];

  return [
    colors.bold(`Agents Universe ${input.version}`),
    '',
    ...row('This project', input.project.length ? shortList(input.project) : 'nothing installed yet'),
    ...(input.home.length ? row('Home folder', shortList(input.home)) : []),
    '',
    ...command('agents add', 'install a team of agents'),
    ...command('agents list', `look through the ${input.bundleCount} Bundles`),
    ...command('agents doctor', 'check what is installed here'),
    ...command('agents --help', 'all commands'),
    '',
    ...nextLines,
  ];
}

/** Words that people type for a command of another tool. A Map, so that `constructor` and its like are no synonym. */
const SYNONYMS = new Map<string, string>([
  ['install', 'add'], ['i', 'add'], ['delete', 'remove'], ['rm', 'remove'], ['uninstall', 'remove'], ['upgrade', 'update'],
  ['run', 'start'], ['launch', 'start'], ['check', 'doctor'], ['status', 'doctor'], ['search', 'find'], ['ls', 'list'],
]);

/** Levenshtein distance. */
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** The closest known word: synonyms first, then an edit distance of at most 2 (1 for words of 3 letters or fewer), else undefined. */
export function closest(typed: string, known: readonly string[]): string | undefined {
  const word = typed.toLowerCase();
  const synonym = SYNONYMS.get(word);
  if (synonym && known.includes(synonym)) return synonym;

  // A synonym of one or two letters is near almost every short word, so it counts only when typed exactly.
  const candidates: [string, string][] = [
    ...known.map((name): [string, string] => [name, name]),
    ...[...SYNONYMS].filter(([from, to]) => from.length > 2 && known.includes(to)),
  ];
  let best: string | undefined;
  let bestDistance = word.length <= 3 ? 2 : 3;
  for (const [spelling, target] of candidates) {
    const found = distance(word, spelling.toLowerCase());
    // A distance as long as the word would mean that no letter of it is kept.
    if (found < bestDistance && found < word.length) {
      best = target;
      bestDistance = found;
    }
  }
  return best;
}

export function unknownCommandLines(typed: string, known: readonly string[]): string[] {
  const match = closest(typed, known);
  return [`Unknown command: ${typed}`, ...(match ? [`Did you mean: agents ${match}`] : []), 'All commands: agents --help'];
}

/** `message` is the text of a CACError, `command` the matched command name (may be undefined), `installed` the names of installed Bundles. */
export function usageErrorLines(message: string, command: string | undefined, installed: readonly string[]): string[] {
  const options = `See the options: agents ${command ? `${command} ` : ''}--help`;

  const unknown = /^Unknown option `([^`]+)`/.exec(message);
  if (unknown) return [`Unknown option ${unknown[1]}.`, options];

  if (/^missing required args for command `start\b/.test(message)) {
    return [
      'agents start needs the name of a Bundle.',
      installed.length ? `Run: agents start ${installed[0]}` : 'Nothing here can be started yet. Run: agents add',
    ];
  }

  const valueless = /^option `([^`]+)` value is missing/.exec(message);
  if (valueless) {
    const flag = /--[\w-]+/.exec(valueless[1])?.[0] ?? valueless[1].split(' ')[0];
    return [`${flag} needs a value.`, options];
  }

  const text = message.replace(/`/g, '').trim();
  return [`${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? '' : '.'}`, options];
}

/** For `update` and `start`: the name is known to the registry but not installed, or not known at all. */
export function nameErrorLines(input: {
  typed: string;
  name: string;
  known: boolean;
  installed: readonly string[];
  suggestion?: string;
  global: boolean;
  /** The full command that reaches it, when it is installed only in the other place. */
  elsewhere?: string;
  /** `remove`: to install it is no answer. */
  removing?: boolean;
}): string[] {
  if (!input.known) {
    const argument = /^[\w:.@/-]+$/.test(input.typed) ? input.typed : JSON.stringify(input.typed);
    return [
      `"${input.typed}" is not a Bundle, agent, Skill or workflow.`,
      ...(input.suggestion ? [`Did you mean: ${input.suggestion}`] : []),
      `Look for it: agents find ${argument}`,
    ];
  }
  return [
    `${input.name} is not installed in ${input.global ? 'your home folder' : 'this project'}.`,
    ...(input.elsewhere ? [`It is installed in ${input.global ? 'this project' : 'your home folder'}: ${input.elsewhere}`]
      : input.removing ? [] : [`Install it: agents add ${input.name}${input.global ? ' -g' : ''}`]),
    ...(input.installed.length ? [`Installed here: ${input.installed.join(', ')}`] : []),
  ];
}
