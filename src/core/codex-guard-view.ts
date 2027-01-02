/**
 * ADR 0156 — what the user reads about the Codex guards. Strings in, strings out; `cli.ts` prints them. Whether a guard runs
 * depends on the user's trust: only `agents start` asks Codex about it, and only its sentences say what Codex reported.
 */
import { SAVED_FIRST } from './backup.js';
import { CODEX_GUARD_FILE } from './codex-guard-entry.js';
import type { CodexGuardState, CodexGuardTrust } from './types.js';

const REPAIR = 'agents update software-engineering';
const FORCE = `${REPAIR} -t codex --force`;
const HOOKS = '.codex/hooks.json';

const scope = (everySession: boolean): string => (everySession
  ? 'The one against destructive commands holds in every Codex session in this project. code-reviewer and repo-index only read, and starting further agents is limited for our specialists and our lead.'
  : 'The rules against destructive commands hold for our four specialists and for a session with our lead. code-reviewer and repo-index also only read.');

/** `blocked`: something stops Codex from taking our hooks here, so no line says whom the guards hold. */
export function codexGuardDoctorLine(state: CodexGuardState, everySession: boolean, blocked = false): string {
  switch (state) {
    case 'healthy': return blocked ? 'Codex guards: installed and unchanged.' : `Codex guards: installed and unchanged. ${scope(everySession)} Codex runs them only after you trust them, which this command cannot see. Look in Codex under /hooks.`;
    case 'not-installed': return `The Codex guards are not installed. Run: ${REPAIR}`;
    case 'script-changed': return `The guard script was changed after installation. Codex does not ask again for a changed script. Run: ${FORCE}`;
    case 'script-missing': return `The guard script is missing.${blocked ? '' : ' Where its entry is trusted, Codex refuses every tool call here.'} Run: ${REPAIR}`;
    case 'script-blocked': return `A folder stands where the guard script belongs. Move or delete it, then run: ${REPAIR}`;
    case 'script-unfinished': return `The guard script was not written to its end. Run: ${REPAIR}`;
    case 'script-link': return `The guard script is a link. Put a file in its place or remove it, then run: ${REPAIR}`;
    case 'entry-edited': return `The guard entry in ${HOOKS} was changed by hand and left as it is. To restore it: ${FORCE}`;
    case 'entry-missing': return `The guard entry is missing from ${HOOKS}, so Codex runs no guard of ours. Run: ${REPAIR}`;
    case 'entry-elsewhere': return `The guard entry in ${HOOKS} stands under another event than PreToolUse, so it guards nothing. To restore it: ${FORCE}`;
    case 'entry-doubled': return `${HOOKS} holds the guard entry more than once. The copies were left as they are.`;
    case 'unreadable': return `${HOOKS} cannot be read as a hooks file, so the guard entry was not checked. Correct that file, then run: agents doctor`;
  }
}

const TRUST_FIRST = 'The guards run only after you trust them';
const TRUST_ENTRY = 'choose "Review hooks" and trust the entry that names agents-universe-guard.';
const NOT_ALL = 'Do not choose "Trust all": that also trusts hooks we did not write.';

/** Said after `add`, and after an update whose hook definition is new to the user. */
export const codexGuardTrustText = (everySession: boolean): string[] => [
  `${TRUST_FIRST}: start codex here, ${TRUST_ENTRY}`,
  scope(everySession),
  NOT_ALL,
];

const TRUST_REASON = {
  untrusted: 'Codex reports that our guard is not trusted yet.',
  missing: 'Codex does not name our guard for this folder. It may not trust the folder yet, or hooks are switched off in your Codex settings.',
  changed: 'The hooks file that Codex reads here does not hold our guard as we install it.',
  unknown: 'Codex did not tell us whether our guard is trusted.',
} as const;

/** The task goes to Codex only where the guard is trusted, or where the user has switched it off. */
export const codexTaskKept = (trust: CodexGuardTrust): boolean => trust !== 'trusted' && trust !== 'off';

/** The restore command of this folder would repair nothing in another one, so doctor there names what to do. */
const DOCTOR_THERE = 'In that folder, run: agents doctor';

/** The hook runs the script of `folder`, above the project; it is one of ours that was edited there. */
export const codexScriptAboveEdited = (folder: string): string[] => [
  `Codex would run the guard script of ${folder}, which was changed after installation. Codex does not ask again for a changed script.`,
  DOCTOR_THERE,
];

/**
 * Said before Codex opens. `task`: one was typed. `configOff`: the note on config.toml already says that hooks are off.
 * `linked`: a linked worktree, whose hooks file is the main checkout's. `folder`: where the script that would run stands, if above.
 */
export function codexTrustText(
  trust: CodexGuardTrust, { task, configOff, linked, folder }: { task: boolean; configOff: boolean; linked: boolean; folder?: string },
): string[] {
  if (trust === 'trusted') return ['Codex reports our guard as trusted.'];
  if (trust === 'off') return configOff ? [] : ['Our guard is switched off in Codex, so it does not run.'];
  const kept = task ? ['Your task was not handed over. Give it to Codex once the guard is trusted.'] : [];
  if (trust === 'other-script') return [...kept, `Codex would run the guard script of ${folder}, which is not as we install it.`,
    // Doctor says nothing in a folder without an install of ours.
    `${DOCTOR_THERE}. If our team is not installed there, move ${CODEX_GUARD_FILE} away.`];
  return [
    ...kept,
    TRUST_REASON[trust],
    // Trusting an entry that is not ours as installed would not help. In the main checkout the team may be missing too: doctor tells which.
    ...(trust === 'changed' ? [linked ? 'In the main checkout, run: agents doctor' : `Restore it: ${FORCE}`] : [`When Codex asks, ${TRUST_ENTRY}`, NOT_ALL]),
  ];
}

export const CODEX_SCRIPT_CHANGED = 'The guard script changed. Codex does not ask you again for a changed script.';
/** Said after an update that changed the script: what holds now. */
export const codexGuardChangedText = (everySession: boolean): string[] => [CODEX_SCRIPT_CHANGED, scope(everySession)];
export const CODEX_TRUST_AGAIN = `Codex may ask you to trust again the hooks that stood after ours in ${HOOKS}.`;

/** After a removal that had to leave a command which names the script. */
export const CODEX_STILL_NAMED = `A command in ${HOOKS} still names the guard script, which is gone. Codex can refuse tool calls here until you take that command out.`;

export const CODEX_LINKED_WORKTREE = 'This is a linked Git worktree. Codex takes its hooks from the main checkout, so install the team there for the guards.';

/** For the project's `.codex/config.toml`, as `codexConfigHooks` reads it. */
export const codexConfigNotes = (found: { holds: boolean; off: boolean }): string[] => [
  ...(found.holds ? ['Your .codex/config.toml holds hooks too. Codex loads both and shows a warning at startup.'] : []),
  ...(found.off ? ['Your .codex/config.toml switches hooks off, so Codex runs no guard of ours.'] : []),
];

/** What the plan of an install, update or removal has to say. */
export const CODEX_GUARD_NOTES = {
  scriptWasMissing: 'The guard script was missing and was written again.',
  entryWasMissing: `The guard entry was missing from ${HOOKS} and was added again.`,
  entryEdited: `User modifications detected in ${HOOKS}: our guard entry was changed by hand and left as it is. To restore it, run: ${FORCE}. ${SAVED_FIRST}`,
  scriptEdited: `The guard script has user modifications and was left as it is. To restore it, run: ${FORCE}`,
  entryElsewhere: `The guard entry in ${HOOKS} stands under another event than PreToolUse and was left there, so it guards nothing. Use --force to put it back.`,
  entryDoubled: `${HOOKS} holds the guard entry more than once. The copies were left as they are.`,
  switchNotChanged: 'The switch was not changed: the guard script has user modifications.',
};
