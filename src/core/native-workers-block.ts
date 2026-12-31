import { type BlockMarkers, checkBlock, removeBlock, writeBlock } from './native-blocks.js';
import { REQUESTS_START } from './native-requests.js';

/**
 * The workers block of a native Claude lead (ADR 0015, amendment of 2026-12-22): where its workers run and are seen, how a launch is named, the fixed
 * values that every brief carries, and the check of the final report. The only statement of these rules. Pure string work: no I/O, no clock.
 */

export const WORKERS_START =
  '<!-- agents-universe:workers-block:start (generated from src/core/native-workers-block.ts, regenerate with UPDATE_NATIVE=1, do not edit) -->';
export const WORKERS_END = '<!-- agents-universe:workers-block:end -->';

/** The leads that start workers of a team. The universal lead starts none; the factory lead runs fixed jobs with their own records. */
export const WORKERS_BLOCK_LEADS: readonly string[] = [
  'orchestrator-business',
  'orchestrator-design',
  'orchestrator-digital-agency',
  'orchestrator-engineering',
  'orchestrator-marketing',
  'orchestrator-research',
  'orchestrator-security',
  'orchestrator-system-architecture',
];

const TEXT: readonly string[] = [
  '## Workers: launch, brief and report',
  '',
  '- **Where they run.** Your workers run inside your session. With the first launch, say in one sentence where the user can see them: in the desktop app in the **Background tasks** pane, not in the sidebar; in a terminal in the panel below the prompt. Most launches run in the background and report later, also when you asked to wait. Take what kind of worker you have from what your launch returns, never from a setting, and make no plan that needs a team whose workers talk to each other unless you have seen that you have one. A session of its own is something else: it needs its own rule in this file and its own yes.',
  '- **Name each launch.** Set `description` to `<type>: <piece of work>`, for example `backend-architect: orders API`, so that the user can tell the workers apart. Leave `name` out unless your own rules give the workers names.',
  '- **Fixed values.** When two or more pieces share a value (a name, a number, a colour, an address, a version, a date, a limit), write one block with the heading `Fixed values` before the first brief, each value exactly as the user gave it or accepted it. Copy the block unchanged into every brief, also where a worker seems not to need it. When a value changes, send the new block to every worker that is still at work and to every one whose result used the old value. When nothing is shared, write no block.',
  '- **Before the final report,** compare each claim in it with the task list, the briefs and the reports: a piece is done only when its evidence is there, a task has its true state, and a command ran as you say it ran. "Every worker was told" is true only when every brief holds it, and a decision is the user\'s only when the user made it. When a claim and the record differ, correct the sentence, not the record.',
];

const MARKERS: BlockMarkers = { label: 'workers-block', start: WORKERS_START, end: WORKERS_END };

/** The text between the markers, the same in every lead. */
export function renderWorkersBlock(): string {
  return TEXT.join('\n');
}

function anchorPoint(text: string): number {
  const at = text.indexOf(REQUESTS_START);
  if (at < 0) throw new Error('Native workers-block error: the file has no requests block to place the workers block before.');
  return at;
}

/** Writes the block: replaces what is between the markers, or inserts the whole block directly before the requests block. */
export function syncWorkersBlock(text: string): string {
  return writeBlock(text, MARKERS, renderWorkersBlock(), anchorPoint);
}

export function checkWorkersBlock(text: string): string[] {
  return checkBlock(text, MARKERS, renderWorkersBlock());
}

/** The file without the block: what the lead says in its own words. */
export function removeWorkersBlock(text: string): string {
  return removeBlock(text, MARKERS);
}
