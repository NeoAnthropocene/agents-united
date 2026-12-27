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
