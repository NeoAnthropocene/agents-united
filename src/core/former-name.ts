/**
 * ADR 0132: the name the project had before agents-universe. The old name is read, never written. A reader that has to know it takes it
 * from here, so that support for it can be removed in one place. Two places cannot: the byte-exact copies of earlier guard texts keep it
 * inside their own strings (`guard.ts`, `session-guard.ts`), and `skill-quality.ts` and `scripts/hostlib` import no code of `src/`.
 */
export const FORMER_NAME = 'agents-united';

/** This repository's address path under either name, for the checks that ask whether a source is this project's own. */
export const OWN_REPOSITORY = /NeoAnthropocene\/agents-(?:universe|united)/i;

/** True when a Skill's author value names this project, under either name. */
export const isProjectAuthor = (author: string): boolean => author === 'agents-universe' || author === FORMER_NAME;

/** The ownership marker every earlier guard text carries. */
export const FORMER_GUARD_OWNERSHIP_MARKER = `Blocked by ${FORMER_NAME} guard`;

/** The session guard's script file, as the manual route inside the earlier session scripts names it. */
export const FORMER_SESSION_GUARD_SCRIPT_NAME = `${FORMER_NAME}-session-guard.js`;

/** Each spelling of the name: as it was, and as it is now. */
const SPELLINGS: ReadonlyArray<readonly [former: string, current: string]> = [
  [FORMER_NAME, 'agents-universe'],
  ['agents_united', 'agents_universe'],
  ['AGENTS_UNITED', 'AGENTS_UNIVERSE'],
  ['agentsUnited', 'agentsUniverse'],
  ['Agents United', 'Agents Universe'],
];
/** `text` with the current name wherever it has the former one. */
export const currentSpelling = (text: string): string => SPELLINGS.reduce((out, [former, current]) => out.split(former).join(current), text);

export const FORMER_LOCKFILE = `${FORMER_NAME}.json`;
/** The store-less sidecar of an install made under the former name, relative to the workspace root (POSIX form). */
export const FORMER_SIDECAR_DIR = `.claude/.${FORMER_NAME}`;
export const FORMER_SESSION_TEAM_GUARD_NAME = `${FORMER_NAME}-session-team-guard.js`;
export const FORMER_ANTIGRAVITY_HOOK_NAME = `${FORMER_NAME}-guard`;
/** The folder of a Bundle package that holds its team manifest, as it was named. */
export const FORMER_TEAMS_FOLDER = `${FORMER_NAME}/teams`;

/** Does `text` carry the marker of a file we manage, written under either name? */
export const carriesManagedMarker = (text: string): boolean => text.includes('managed-by: agents-universe') || text.includes(`managed-by: ${FORMER_NAME}`);
