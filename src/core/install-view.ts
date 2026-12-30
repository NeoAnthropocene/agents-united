/**
 * The screens of `add`, `remove` and `update`: data in, lines out. Nothing here reads a file or a terminal.
 * A command and a path are never broken.
 */
import pc from 'picocolors';
import { wrap } from './doctor-view.js';

export interface InstallResultInput {
  title: string;
  name: string;
  kind: 'bundle' | 'department' | 'item';
  scope: 'project' | 'global';
  lead?: string;
  /** Display names, without `subagent-` and `.md`. */
  team: readonly string[];
  /** Titles, for a department. */
  bundles?: readonly string[];
  skills: number;
  workflowSkills: number;
  files: readonly { folder: string; count: number }[];
  /** Absent: nothing to say. */
  guard?: { state: 'on' | 'off'; reach: 'project' | 'home' };
  /** Runs as an Agent Team: teammates are guarded only by the session guard. */
  agentTeam?: boolean;
  /** Full command. */
  start?: string;
  reload: readonly string[];
  /** MCP servers not set up. */
  mcpMissing: number;
  /** Names of required things not found. */
  missing?: readonly string[];
  /** Names of the installed dynamic workflows. */
  dynamicWorkflows: readonly string[];
  /** Paragraphs, shown last under "Good to know". */
  notes: readonly string[];
  width: number;
  color: boolean;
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
  width: number;
  color: boolean;
}

const LABEL = 10;
const TEAM_LIMIT = 8;
const PATH_LIMIT = 10;
const SAVED = 'saved first under .agents-universe-backup/:';

/** Commands inside a sentence; their spaces are held so that wrap() keeps each on one line. */
const COMMAND = /`[^`]+`|git push --force|vercel --prod|agents [a-z]+(?: [a-z0-9][\w-]*)?(?: --?[a-z][\w-]*(?: claude\b)?)+|agents [a-z]+ [a-z0-9]+(?:-[a-z0-9]+)+/g;
const HELD = '\u00a0';
const hold = (text: string): string => text.replace(/ /g, HELD);

/** wrap() of doctor-view.ts, with the commands of the sentence and `whole` kept unbroken. */
function flow(text: string, width: number, indent = '', first = indent, whole: readonly string[] = []): string[] {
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

function filesField(files: InstallResultInput['files'], width: number): string[] {
  const parts = files.filter(file => file.count > 0).map(file => `${file.count} in ${file.folder}`);
  return parts.length > 0 ? field('Files', parts.join(', '), width, files.map(file => file.folder)) : [];
}

function goodToKnow(notes: readonly string[], width: number, color: boolean): string[] {
  const paragraphs = notes.map(note => note.trim()).filter(Boolean).map(note => flow(note, width));
  return paragraphs.length > 0 ? [pc.createColors(color).bold('Good to know'), ...stack(paragraphs)] : [];
}

function guardValue(input: InstallResultInput, guard: NonNullable<InstallResultInput['guard']>): { value: string; command?: string } {
  if (guard.state === 'off') {
    const command = `agents update ${input.name} --session-guard${input.scope === 'global' ? ' -g' : ''}`;
    return { value: `off. Turn it on: ${command}`, command };
  }
  const reach = guard.reach === 'home' ? 'in all your Claude sessions' : 'in this project';
  return { value: `on: blocks git push --force, .env writes and vercel --prod ${reach}, and holds each lead to its team` };
}

function summary(input: InstallResultInput): string[] {
  const { width } = input;
  const c = pc.createColors(input.color);
  const out = flow(input.kind === 'item' ? input.name : input.title, width).map(line => c.bold(line));
  if (input.kind === 'department') {
    if (input.bundles?.length) out.push(...field('Bundles', input.bundles.join(', '), width));
    if (input.lead) out.push(...field('Lead', input.lead, width));
  } else if (input.kind === 'bundle') {
    if (input.lead) out.push(...field('Lead', input.lead, width));
    if (input.team.length > 0) {
      const rest = input.team.length - TEAM_LIMIT;
      out.push(...field('Team', `${input.team.slice(0, TEAM_LIMIT).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`, width));
    }
  }
  if (input.skills > 0) {
    const workflows = input.workflowSkills > 0 ? `, of these ${plural(input.workflowSkills, 'workflow skill')}` : '';
    out.push(...field('Skills', `${input.skills}${workflows}`, width));
  }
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
  const { width, start } = input;
  const out: string[] = [];
  if (start) out.push(start);
  if (input.reload.length > 0) {
    const lead = start ? 'or in' : 'In';
    out.push(...flow(`${lead} an open Claude session: ${and(input.reload)}`, width));
  }
  return out.length > 0 ? [pc.createColors(input.color).bold('Next step'), ...out] : [];
}

function optional(input: InstallResultInput): string[] {
  const { width, mcpMissing, dynamicWorkflows, missing = [] } = input;
  const out: string[] = [];
  if (mcpMissing > 0) {
    out.push(...flow(`${plural(mcpMissing, 'MCP server')} ${mcpMissing === 1 ? 'gives' : 'give'} some roles more tools.`, width));
    const command = 'agents doctor --host claude';
    out.push(...flow(`See ${mcpMissing === 1 ? 'it' : 'them'}: ${command}`, width, '', '', [command]));
  }
  if (missing.length > 0) {
    const subject = input.kind === 'item' ? 'It works' : 'The team works';
    out.push(...flow(`Not found yet: ${missing.join(', ')}. ${subject} without them, with fewer tools.`, width));
    // The count above already names the command.
    if (mcpMissing === 0) out.push(...flow('MCP servers: agents doctor --host claude', width, '', '', ['agents doctor --host claude']));
  }
  if (dynamicWorkflows.length > 0) {
    const one = dynamicWorkflows.length === 1;
    // A switch reaches a whole install, so the command names no Bundle.
    const back = `agents update --no-native${input.scope === 'global' ? ' -g' : ''}`;
    out.push(...flow(
      `${and(dynamicWorkflows.map(name => `/${name}`))} ${one ? 'exists' : 'exist'} only while "Dynamic workflows" is on in Claude Code. ` +
      `Claude Pro starts with it off: turn it on in /config. Until then ${one ? 'this command is' : 'these commands are'} missing. ` +
      `To have ${one ? 'it as a Skill' : 'them as Skills'} instead: ${back}`, width, '', '', [back]));
  }
  return out.length > 0 ? [pc.createColors(input.color).bold('Optional'), ...out] : [];
}

export function renderInstallResult(input: InstallResultInput): { heading: string; lines: string[] } {
  return {
    heading: `Installed in ${place(input.scope)}`,
    lines: stack([summary(input), nextStep(input), optional(input), goodToKnow(input.notes, input.width, input.color)]),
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
    lines: stack([[...rows, ...filesField(input.files, width)], goodToKnow(input.notes, width, input.color)]),
  };
}
