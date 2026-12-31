/** The list of `agents add` that gets shorter while the user types: data in, rows out. Nothing here reads a file or a terminal. */
import { stripVTControlCharacters } from 'node:util';
import pc from 'picocolors';
import type { BundleDefinition } from './types.js';

export const RECOMMENDED_LABEL = '[Recommended]';

/** The label of a Bundle's status, with a space in front. A Bundle without a status is stable, and only the detail view says so. */
export function statusLabel(bundle: BundleDefinition, detail = false): string {
  if (bundle.name === 'universal-skills') return pc.green(` ${RECOMMENDED_LABEL}`);
  if (bundle.status === 'under-construction') return pc.yellow(' [Under Construction]');
  if (bundle.status === 'needs-audit') return pc.magenta(' [Needs Audit]');
  if (bundle.status === 'experimental') return pc.cyan(' [Experimental]');
  if (bundle.status === 'deprecated') return pc.red(' [Deprecated]');
  return detail ? pc.green(' [Stable]') : '';
}

export interface BundleChoice {
  name: string;
  title: string;
  /** Short name of the department. */
  department: string;
  /** What else the search looks at: the short text and the aliases. */
  text: string;
}

/** Every word of the search is somewhere in the name, the title, the department, the short text or an alias. */
export function matchesBundle(query: string, choice: BundleChoice): boolean {
  const text = `${choice.name} ${choice.title} ${choice.department} ${choice.text}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));
}

/** One row for each Bundle, with its department where all rows fit on one line. */
export function bundleRows(choices: readonly BundleChoice[], width: number, paint: (text: string) => string = text => text): { value: string; label: string }[] {
  // A title can hold a coloured badge: its codes take no room on the line.
  const room = (title: string): number => stripVTControlCharacters(title).length;
  const longest = Math.max(0, ...choices.map(choice => room(choice.title)));
  const mark = 2;
  const fits = mark + longest + 2 + Math.max(0, ...choices.map(choice => choice.department.length)) <= width;
  return choices.map(({ name, title, department }) => ({
    value: name,
    label: !fits ? title : `${title}${' '.repeat(longest + 2 - room(title))}${paint(department)}`,
  }));
}

/** universal-orchestration and universal-skills first, then a department's base Bundles, then the others by name. */
export function sortBundles(bundles: readonly BundleDefinition[], departments: readonly string[]): BundleDefinition[] {
  const rank = (bundle: BundleDefinition): number =>
    bundle.name === 'universal-orchestration' ? 0 : bundle.name === 'universal-skills' ? 1 : bundle.parentBundle ? 3 : 2;
  const department = (bundle: BundleDefinition): number => departments.indexOf(bundle.domain ?? '');
  return [...bundles].sort((a, b) => department(a) - department(b) || rank(a) - rank(b) || a.name.localeCompare(b.name));
}
