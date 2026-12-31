/**
 * Which workflows (Skills named `workflow-…`, ADR 0016) belong to a Bundle: one answer for the record and for every screen (ADR 0153).
 */
import path from 'node:path';
import fs from 'fs-extra';
import pc from 'picocolors';
import { wrap } from './doctor-view.js';
import { HostProjector } from './projector.js';
import type { RegistryResolver } from './registry.js';
import type { BundleDefinition, LockfileManifest } from './types.js';
import { isWorkflow, shortWorkflowName } from './workflow-names.js';

export interface BundleWorkflows {
  own: string[];
  /** Those of the parent Bundle that the Bundle does not name itself. */
  fromParent: string[];
  parent?: string;
}

export interface WorkflowRow {
  name: string;
  when: string;
}

export interface DescribedWorkflows {
  own: WorkflowRow[];
  fromParent: WorkflowRow[];
  parent?: string;
}

/** More than this and the catalogue lists the names only. */
const ROW_LIMIT = 12;
const BAR = '│   ';
/** Less room than this beside a name, and the text goes on the next row. */
const TEXT_ROOM = 20;

/** The workflows a Bundle names itself. `workflows` is the field of an earlier design. */
export function ownWorkflows(bundle: BundleDefinition): string[] {
  return [...new Set([...(bundle.skills ?? []).filter(isWorkflow), ...(bundle.workflows ?? []).map(name => name.replace(/\.md$/, ''))])];
}

/** Of a Bundle or a `domain:` department of this release; nothing for any other name. */
export async function bundleWorkflows(registry: RegistryResolver, name: string): Promise<BundleWorkflows> {
  if (name.startsWith('domain:')) {
    const resolved = await registry.resolve(name).catch(() => null);
    return { own: (resolved?.skills ?? []).filter(isWorkflow), fromParent: [] };
  }
  const bundle = await registry.getBundle(name).catch(() => null);
  if (!bundle) return { own: [], fromParent: [] };
  const own = ownWorkflows(bundle);
  const parent = bundle.parentBundle ? await registry.getBundle(bundle.parentBundle).catch(() => null) : null;
  return parent ? { own, fromParent: ownWorkflows(parent).filter(skill => !own.includes(skill)), parent: parent.name } : { own, fromParent: [] };
}

/** What the package says an installed Bundle brought, as far as the record holds the Skills. */
async function fromPackage(registry: RegistryResolver, lockfile: LockfileManifest, name: string): Promise<string[]> {
  const { own, fromParent } = await bundleWorkflows(registry, name);
  return [...own, ...fromParent].filter(skill => (lockfile.installed.skills ?? []).includes(skill));
}

/** The workflows of an installed Bundle: as recorded, else worked out from the package (a record of an earlier release). */
export async function installedWorkflows(registry: RegistryResolver, lockfile: LockfileManifest, name: string): Promise<string[]> {
  return lockfile.bundleWorkflows?.[name] ?? await fromPackage(registry, lockfile, name);
}

/** Writes the map anew for the Bundles the record holds; a Bundle this release no longer has keeps what was recorded for it. */
export async function recordBundleWorkflows(registry: RegistryResolver, lockfile: LockfileManifest): Promise<void> {
  const map: Record<string, string[]> = {};
  for (const name of lockfile.installed.bundles) {
    const known = name.startsWith('domain:') || !!await registry.getBundle(name).catch(() => null);
    const skills = known ? await fromPackage(registry, lockfile, name) : lockfile.bundleWorkflows?.[name] ?? [];
    if (skills.length > 0) map[name] = skills;
  }
  if (Object.keys(map).length > 0) lockfile.bundleWorkflows = map;
  else delete lockfile.bundleWorkflows;
}

/** The first clause of a Skill's description, which says when to use it. */
export function whenToUse(description: string): string {
  return description.replace(/\s+/g, ' ').trim().split(/(?<!\be\.g|\bi\.e)[.;](?:\s|$)/)[0]!;
}

async function description(registry: RegistryResolver, skill: string): Promise<string> {
  const file = `skills/${skill}/SKILL.md`;
  const text = await fs.readFile(path.join(registry.getRegistryDir(), file), 'utf8').catch(() => '');
  const value = text ? HostProjector.parseFrontmatter(text, file).meta.description : undefined;
  return typeof value === 'string' ? value : '';
}

export async function describedWorkflows(registry: RegistryResolver, name: string): Promise<DescribedWorkflows> {
  const { own, fromParent, parent } = await bundleWorkflows(registry, name);
  const rows = (skills: string[]): Promise<WorkflowRow[]> =>
    Promise.all(skills.map(async skill => ({ name: shortWorkflowName(skill), when: whenToUse(await description(registry, skill)) })));
  return { own: await rows(own), fromParent: await rows(fromParent), ...(parent ? { parent } : {}) };
}

function cutAtWord(text: string, room: number): string {
  if (text.length <= room) return text;
  const head = text.slice(0, room);
  // The character after the cut tells whether the last word is whole.
  const whole = text[room - 1] === ' ' || head.lastIndexOf(' ') < 0 ? head.slice(0, -1) : head.slice(0, head.lastIndexOf(' '));
  return `${whole.replace(/[\s,:]+$/, '')}…`;
}

/** The section of the catalogue's detail view; no lines for a Bundle without workflows. */
export function workflowLines(view: DescribedWorkflows, width: number, color: boolean): string[] {
  const all = [...view.own, ...view.fromParent];
  if (all.length === 0) return [];
  const c = pc.createColors(color);
  const column = Math.max(...all.map(row => row.name.length)) + 2;
  const room = width - BAR.length - column;
  const rows = (list: WorkflowRow[]): string[] => {
    if (all.length > ROW_LIMIT) return wrap(list.map(row => row.name).join(', '), width, BAR).map(line => c.magenta(line));
    return list.flatMap(row => (room >= TEXT_ROOM
      ? [`${BAR}${c.magenta(row.name.padEnd(column))}${c.dim(cutAtWord(row.when, room))}`.trimEnd()]
      : [`${BAR}${c.magenta(row.name)}`, `${BAR}  ${c.dim(cutAtWord(row.when, width - BAR.length - 2))}`]));
  };
  return [
    `├── 🔄 Workflows (${all.length}):`,
    ...rows(view.own),
    ...(view.fromParent.length > 0 ? [`${BAR}${c.dim(`from ${view.parent}:`)}`, ...rows(view.fromParent)] : []),
  ];
}
