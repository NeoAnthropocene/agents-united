/**
 * The screens of `add`, `remove` and `update`: data in, lines out. Nothing here reads a file or a terminal.
 * A command and a path are never broken.
 */
import pc from 'picocolors';
import { wrap } from './doctor-view.js';
import { asTyped } from './own-command.js';
import { shortWorkflowName } from './workflow-names.js';

export interface InstallResultInput {
  title: string;
  name: string;
  /** `several`: more than one name in one command. */
  kind: 'bundle' | 'department' | 'item' | 'several';
  scope: 'project' | 'global';
  lead?: string;
  /** Display names, without `subagent-` and `.md`. */
  team: readonly string[];
  /** Titles, for a department and for several. */
  bundles?: readonly string[];
  skills: number;
  /** The workflow Skills among them, by their full name. */
  workflows: readonly string[];
  files: readonly { folder: string; count: number }[];
  /** Absent: nothing to say. */
  guard?: { state: 'on' | 'off'; reach: 'project' | 'home' };
  /** Runs as an Agent Team: teammates are guarded only by the session guard. */
  agentTeam?: boolean;
  /** Full commands: one, or one for each lead. */
  start?: string | readonly string[];
  reload: readonly string[];
  /** MCP servers not set up. */
  mcpMissing: number;
  /** A Claude Code install: `agents connect` adds them. */
  connect?: boolean;
  /** Names of required things not found. */
  missing?: readonly string[];
  /** Names of the installed dynamic workflows. */
  dynamicWorkflows: readonly string[];
  /** Paragraphs, shown last under "Good to know". */
  notes: readonly string[];
  /** Said after everything else, about the Codex guards. */
  closing?: readonly string[];
  width: number;
  color: boolean;
  /** How this person types the program; `agents` when absent. */
  command?: string;
}

/** What `add` is about to do, above its one question. */
export interface InstallPlanInput {
  /** Titles of the Bundles, and the names of single items. */
  bundles: readonly string[];
  items: readonly string[];
  scope: 'project' | 'global';
  files: readonly { folder: string; count: number }[];
  /** Absent: this install has no session guard. */
  guard?: string;
  width: number;
}

export interface StoppedInstallInput {
  titles: readonly string[];
  /** Whether all of them are Bundles. */
  bundles: boolean;
  /** How many were installed before one failed. */
  done: number;
  error: string;
  /** The command that finishes the rest. */
  command: string;
  width: number;
}

export interface RemovePlanInput {
  title: string;
  scope: 'project' | 'global';
  deleted: number;
  kept: number;
  owners: readonly string[];
  edited: readonly string[];
  listAll: string;
  width: number;
  color: boolean;
}

export interface UpdatePlanInput {
  edited: readonly string[];
  listAll: string;
  width: number;
  color: boolean;
}

export interface UpdateResultInput {
  items: readonly { title: string; version: string; scope: 'project' | 'global' }[];
  files: readonly { folder: string; count: number }[];
  notes: readonly string[];
  closing?: readonly string[];
  width: number;
  color: boolean;
  command?: string;
}

const LABEL = 10;
const TEAM_LIMIT = 8;
const WORKFLOW_LIMIT = 4;
const PATH_LIMIT = 10;
const SAVED = 'saved first under .agents-universe-backup/:';

/** Commands inside a sentence; their spaces are held so that wrap() keeps each on one line. */
const COMMAND = /`[^`]+`|git push --force|vercel --prod|(?:npx agents-universe|agents) [a-z]+(?: [a-z0-9][\w-]*)?(?: --?[a-z][\w-]*(?: claude\b)?)+|(?:npx agents-universe|agents) [a-z]+ [a-z0-9]+(?:-[a-z0-9]+)+/g;
const HELD = '\u00a0';
const hold = (text: string): string => text.replace(/ /g, HELD);

/** wrap() of doctor-view.ts, with the commands of the sentence and `whole` kept unbroken. */
export function flow(text: string, width: number, indent = '', first = indent, whole: readonly string[] = []): string[] {
  let held = text;
  for (const part of whole) held = held.split(part).join(hold(part));
  return wrap(held.replace(COMMAND, hold), width, indent, first).map(line => line.split(HELD).join(' '));
}

const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

const place = (scope: 'project' | 'global'): string => (scope === 'global' ? 'your home folder' : 'this project');

const and = (names: readonly string[]): string =>
  (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');

/** Sections with one blank line between them; an empty one is left out. */
const stack = (sections: readonly string[][]): string[] =>
  sections.filter(section => section.length > 0).flatMap((section, index) => (index > 0 ? ['', ...section] : section));

const field = (label: string, value: string, width: number, whole?: readonly string[]): string[] =>
  flow(value, width, ' '.repeat(LABEL), label.padEnd(LABEL), whole);

/** How many workflows, the first of them, and where all are listed. */
function workflowsField(workflows: readonly string[], width: number, command?: string): string[] {
  if (workflows.length === 0) return [];
  const names = workflows.slice(0, WORKFLOW_LIMIT).map(shortWorkflowName).join(', ');
  const rest = workflows.length - WORKFLOW_LIMIT;
  const doctor = asTyped('agents doctor', command);
  return field('Workflows', `${workflows.length}: ${names}${rest > 0 ? ` and ${rest} more: ${doctor}` : ''}`, width, [doctor]);
}

function filesField(files: InstallResultInput['files'], width: number): string[] {
  const parts = files.filter(file => file.count > 0).map(file => `${file.count} in ${file.folder}`);
  return parts.length > 0 ? field('Files', parts.join(', '), width, files.map(file => file.folder)) : [];
}

function goodToKnow(notes: readonly string[], width: number, color: boolean, command?: string): string[] {
  const paragraphs = notes.map(note => note.trim()).filter(Boolean).map(note => flow(asTyped(note, command), width));
  return paragraphs.length > 0 ? [pc.createColors(color).bold('Good to know'), ...stack(paragraphs)] : [];
}

function guardValue(input: InstallResultInput, guard: NonNullable<InstallResultInput['guard']>): { value: string; command?: string } {
  if (guard.state === 'off') {
    const command = asTyped(`agents update ${input.name} --session-guard${input.scope === 'global' ? ' -g' : ''}`, input.command);
    return { value: `off. Turn it on: ${command}`, command };
  }
  const reach = guard.reach === 'home' ? 'in all your Claude sessions' : 'in this project';
  return { value: `on: blocks git push --force, .env writes and vercel --prod ${reach}, and holds each lead to its team` };
}

function summary(input: InstallResultInput): string[] {
  const { width } = input;
  const c = pc.createColors(input.color);
  // Several have no title of their own: the first line names them.
  const out = input.kind === 'several' ? [] : flow(input.kind === 'item' ? input.name : input.title, width).map(line => c.bold(line));
  if (input.kind === 'department' || input.kind === 'several') {
    if (input.bundles?.length) out.push(...field(input.title === 'items' ? 'Items' : 'Bundles', input.bundles.join(', '), width));
    if (input.lead) out.push(...field('Lead', input.lead, width));
    if (input.kind === 'several' && input.team.length > 0) out.push(...field('Team', plural(input.team.length, 'sub-agent'), width));
  } else if (input.kind === 'bundle') {
    if (input.lead) out.push(...field('Lead', input.lead, width));
    if (input.team.length > 0) {
      const rest = input.team.length - TEAM_LIMIT;
      out.push(...field('Team', `${input.team.slice(0, TEAM_LIMIT).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`, width));
    }
  }
  if (input.skills > 0) out.push(...field('Skills', `${input.skills}`, width));
  if (input.kind !== 'item') out.push(...workflowsField(input.workflows, width, input.command));
  out.push(...filesField(input.files, width));
  if (input.guard) {
    const { value, command } = guardValue(input, input.guard);
    // A command too long for the value column starts further left, so that it stays whole.
    if (command && LABEL + command.length > width) out.push(...field('Guard', value.slice(0, -command.length).trimEnd(), width), `  ${command}`);
    else out.push(...field('Guard', value, width, command ? [command] : []));
  }
  if (input.agentTeam) out.push(...field('', 'It runs as an Agent Team: the session guard is the only guard its teammates get.', width));
  return out;
}

function nextStep(input: InstallResultInput): string[] {
  const { width } = input;
  const start = input.start?.length ? input.start : undefined;
  const out: string[] = [];
  if (start) out.push(...(typeof start === 'string' ? [start] : start));
  if (input.reload.length > 0) {
    const lead = start ? 'or in' : 'In';
    out.push(...flow(`${lead} an open Claude session: ${and(input.reload)}`, width));
  }
  return out.length > 0 ? [pc.createColors(input.color).bold('Next step'), ...out] : [];
}

function optional(input: InstallResultInput): string[] {
  const { width, mcpMissing, dynamicWorkflows, missing = [] } = input;
  const out: string[] = [];
  const add = input.connect ? asTyped(`agents connect${input.scope === 'global' ? ' -g' : ''}`, input.command) : undefined;
  const command = add ?? asTyped('agents doctor --host claude', input.command);
  if (mcpMissing > 0) {
    out.push(...flow(`${plural(mcpMissing, 'MCP server')} ${mcpMissing === 1 ? 'gives' : 'give'} some roles more tools.`, width));
    out.push(...flow(`${add ? 'Add' : 'See'} ${mcpMissing === 1 ? 'it' : 'them'}: ${command}`, width, '', '', [command]));
  }
  if (missing.length > 0) {
    const subject = input.kind === 'item' ? 'It works' : 'The team works';
    out.push(...flow(`Not found yet: ${missing.join(', ')}. ${subject} without them, with fewer tools.`, width));
    // The count above already names the command.
    if (mcpMissing === 0) out.push(...flow(`MCP servers: ${command}`, width, '', '', [command]));
  }
  if (dynamicWorkflows.length > 0) {
    const one = dynamicWorkflows.length === 1;
    // A switch reaches a whole install, so the command names no Bundle.
    const back = asTyped(`agents update --no-native${input.scope === 'global' ? ' -g' : ''}`, input.command);
    out.push(...flow(
      `${and(dynamicWorkflows.map(name => `/${name}`))} ${one ? 'exists' : 'exist'} only while "Dynamic workflows" is on in Claude Code. ` +
      `Claude Pro starts with it off: turn it on in /config. Until then ${one ? 'this command is' : 'these commands are'} missing. ` +
      `To have ${one ? 'it as a Skill' : 'them as Skills'} instead: ${back}`, width, '', '', [back]));
  }
  return out.length > 0 ? [pc.createColors(input.color).bold('Optional'), ...out] : [];
}

const PLAN_LIMIT = 10;

/** Each name on its own line. */
function names(label: string, all: readonly string[], width: number): string[] {
  const shown = all.length > PLAN_LIMIT + 1 ? [...all.slice(0, PLAN_LIMIT), `and ${all.length - PLAN_LIMIT} more`] : all;
  return shown.flatMap((name, index) => field(index === 0 ? label : '', name, width));
}

export function renderInstallPlan(input: InstallPlanInput): string[] {
  const { bundles, items, width } = input;
  const files = input.files.filter(file => file.count > 0).map(file => `${plural(file.count, 'file')} in ${file.folder}`);
  return [
    ...names(bundles.length === 1 ? 'Bundle' : 'Bundles', bundles, width),
    ...names(items.length === 1 ? 'Item' : 'Items', items, width),
    ...field('Where', [place(input.scope), ...files].join(', '), width),
    ...(input.guard ? field('Guard', input.guard, width) : []),
  ];
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** One of several failed while it was written: what is there, what is not, and the command that finishes. */
export function renderStoppedInstall(input: StoppedInstallInput): { heading: string; lines: string[]; closing: string } {
  const { titles, done, width } = input;
  const what = `${titles.length} ${input.bundles ? 'Bundles' : 'items'}`;
  const longest = Math.max(...titles.map(title => title.length));
  const state = (index: number): [string, string] => (index < done ? ['✔', 'installed'] : index === done ? ['✖', 'failed'] : ['-', 'not started']);
  const rows = titles.map((title, index) => {
    const [mark, word] = state(index);
    // Too narrow for a column: the word follows the name.
    return longest + 16 > width ? `${mark} ${title}: ${word}` : `${mark} ${title.padEnd(longest + 3)} ${word}`;
  });
  return {
    heading: `Stopped at the ${ORDINALS[done] ?? `number ${done + 1}`} of ${what}`,
    lines: stack([rows, input.error.split('\n').flatMap(line => flow(line, width)), ['When that is solved, finish with:', input.command]]),
    closing: `Error: ${done} of ${what} ${done === 1 ? 'is' : 'are'} installed.`,
  };
}

/** The last section: what the Codex guards still need from the user. */
function codexGuards(lines: readonly string[], width: number, color: boolean): string[] {
  if (lines.length === 0) return [];
  return [pc.createColors(color).bold('Codex guards'), ...lines.flatMap(line => flow(line, width, '', '', ['"Review hooks"', '"Trust all"']))];
}

export function renderInstallResult(input: InstallResultInput): { heading: string; lines: string[] } {
  return {
    heading: `Installed in ${place(input.scope)}`,
    lines: stack([
      summary(input), nextStep(input), optional(input), goodToKnow(input.notes, input.width, input.color, input.command),
      codexGuards(input.closing ?? [], input.width, input.color),
    ]),
  };
}

/** The edited files, each whole on its own line. */
function pathList(paths: readonly string[], listAll: string, width: number): string[] {
  const out = paths.slice(0, PATH_LIMIT).map(path => `  ${path}`);
  const rest = paths.length - PATH_LIMIT;
  if (rest > 0) out.push(...flow(`and ${rest} more (${listAll} lists all)`, width, '  ', '  ', [listAll]));
  return out;
}

export function renderRemovePlan(input: RemovePlanInput): { lines: string[]; question: string } {
  const { width, deleted, kept, edited } = input;
  const where = place(input.scope);
  const lines = flow(`${deleted === 0 ? 'No files' : plural(deleted, 'file')} will be deleted in ${where}.`, width);
  if (kept > 0) {
    const owners = input.owners.length > 0 ? and(input.owners) : 'other Bundles';
    const stay = kept === 1 ? 'stays: it also belongs' : 'stay: they also belong';
    lines.push(...flow(`${plural(kept, 'file')} ${stay} to ${owners}.`, width));
  }
  if (edited.length > 0) {
    const copy = edited.length === 1 ? 'A copy is' : 'A copy of each is';
    lines.push(...flow(`You edited ${edited.length} of these files. ${copy} ${SAVED}`, width));
    lines.push(...pathList(edited, input.listAll, width));
  }
  return { lines, question: `Remove ${input.title} from ${where}?` };
}

export function renderUpdatePlan(input: UpdatePlanInput): { lines: string[]; question: string } {
  const { width, edited } = input;
  const one = edited.length === 1;
  const lines = edited.length === 0 ? [] : [
    ...flow(`You edited ${plural(edited.length, 'file')} that this update replaces. ${one ? 'A copy is' : 'A copy of each is'} ${SAVED}`, width),
    ...pathList(edited, input.listAll, width),
  ];
  return { lines, question: `Replace ${one ? 'it' : 'them'} with the shipped text?` };
}

export function renderUpdateResult(input: UpdateResultInput): { heading: string; lines: string[] } {
  const { width, items } = input;
  const scopes = [...new Set(items.map(item => item.scope))];
  const both = scopes.length > 1;
  const rows = items.flatMap(item => {
    const tail = `${item.version}${both ? `  in ${place(item.scope)}` : ''}`;
    const line = `${item.title}  ${tail}`;
    return line.length <= width ? [line] : [...flow(item.title, width), ...flow(tail, width, '  ')];
  });
  return {
    heading: scopes.length === 1 ? `Updated in ${place(scopes[0])}` : 'Updated',
    lines: stack([
      [...rows, ...filesField(input.files, width)], goodToKnow(input.notes, width, input.color, input.command),
      codexGuards(input.closing ?? [], width, input.color),
    ]),
  };
}
