/**
 * The home menu of plain `agents`: the state above it, its rows, and the arguments that each row runs. Data in, data out. No row answers
 * a question of its command: that is the command's to ask.
 */
import pc from 'picocolors';
import { wrap } from './doctor-view.js';
import { shortList } from './entry-view.js';

export interface HomeInput {
  /** Titles of what is installed in this folder. */
  project: readonly string[];
  /** The same for the home folder. */
  home: readonly string[];
  /** e.g. `Claude Code 2.1.358 found`; absent when it was not looked for. */
  harness?: string;
  health?: { ok: boolean; text: string };
  /** Why the record of this folder cannot be read, in the words of doctor. */
  unreadable?: string;
  /** The record of the home folder, where it cannot be read. */
  homeBroken?: string;
  /** The teams that can be started, with the arguments that start them. */
  starts: readonly { title: string; args: string[] }[];
  bundleCount: number;
  departmentCount: number;
  /** Some optional MCP servers are not set up. */
  mcp: boolean;
  /** The install that lacks them is the one in the home folder. */
  mcpHome?: boolean;
  /** Doctor can repair something. */
  repair: boolean;
  /** The last choice installed something. */
  added: boolean;
  /** This folder is the home folder. */
  inHome: boolean;
  width: number;
  color: boolean;
}

/** `value`: the arguments of the command; none for Leave or Back; one of `WHICH_TEAM` and `UPDATE_OR_REMOVE` for a second list; `CHECK_HOME` for doctor in the home folder. */
export interface HomeRow {
  value: string[];
  label: string;
}

export const WHICH_TEAM = 'which-team';
export const UPDATE_OR_REMOVE = 'update-or-remove';
export const CHECK_HOME = 'check-home';
const COLUMN = 15;

export function renderHome(input: HomeInput): string[] {
  const c = pc.createColors(input.color);
  const row = (label: string, value: string): string[] => wrap(value, input.width, ' '.repeat(COLUMN), label.padEnd(COLUMN));
  const health = input.unreadable ? { ok: false, text: input.unreadable } : input.health;
  const names = (list: readonly string[], broken = false): string => (list.length > 0 ? shortList(list) : broken ? 'the record cannot be read' : 'nothing installed yet');
  const here = input.unreadable !== undefined;
  return [
    ...(input.inHome ? [] : row('This project', names(input.project, here))),
    ...(input.home.length > 0 || input.inHome || input.homeBroken ? row('Home folder', input.homeBroken ? `${input.homeBroken} cannot be read` : names(input.home, input.inHome && here)) : []),
    ...(input.harness ? row('Harness', input.harness) : []),
    ...(health ? row('Health', `${health.ok ? '✔' : '⚠'} ${health.text}`).map(line => line.replace(health.ok ? '✔' : '⚠', health.ok ? c.green('✔') : c.yellow('⚠'))) : []),
  ];
}

export function homeMenu(input: HomeInput): { message: string; options: HomeRow[]; initialValue: string[] } {
  const { starts } = input;
  const broken = input.unreadable !== undefined;
  const nothing = input.project.length === 0 && input.home.length === 0;
  const empty = nothing && !broken && !input.homeBroken;
  const add = ['add', ...(input.inHome ? ['-g'] : [])];
  const doctor = { value: ['doctor'], label: empty ? 'Check this project' : 'Check and repair' };
  const catalogue = { value: ['list'], label: 'Look through the catalogue' };
  const options: HomeRow[] = [
    ...(broken ? [doctor] : []),
    ...(input.homeBroken ? [{ value: [CHECK_HOME], label: 'Check the home folder' }] : []),
    ...(starts.length === 1 ? [{ value: starts[0].args, label: 'Start the team' }] : starts.length > 1 ? [{ value: [WHICH_TEAM], label: 'Start a team' }] : []),
    { value: add, label: empty ? `Set up a team: add a Bundle (${input.bundleCount} in ${input.departmentCount} departments)` : 'Add another Bundle' },
    ...(empty ? [catalogue] : []),
    ...(input.mcp ? [{ value: ['connect', ...(input.mcpHome || input.inHome ? ['-g'] : [])], label: 'Connect services (optional MCP servers)' }] : []),
    ...(broken ? [] : [doctor]),
    ...(empty ? [] : [...(nothing ? [] : [{ value: [UPDATE_OR_REMOVE], label: 'Update or remove' }]), catalogue]),
    { value: ['--help'], label: 'Help and all commands' },
    { value: [], label: 'Leave' },
  ];
  return { message: input.added ? 'What next?' : 'What do you want to do?', options, initialValue: (input.repair || broken ? doctor : options[0]).value };
}

const BACK: HomeRow = { value: [], label: 'Back' };

export const teamMenu = (starts: HomeInput['starts']): HomeRow[] =>
  [...starts.map(({ title, args }) => ({ value: args, label: args.includes('-g') ? `${title} (home folder)` : title })), BACK];

export const updateMenu = (): HomeRow[] =>
  [{ value: ['update'], label: 'Update what is installed' }, { value: ['remove'], label: 'Remove a Bundle or an item' }, BACK];
