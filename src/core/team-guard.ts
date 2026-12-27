/**
 * ADR 0112 — the team limit of a lead. A lead's role file has no `tools` line any more, so the list of agent types it may start is held
 * by a PreToolUse hook on `Agent`: any other type, or a call without a type (the host would start a general worker), is refused, because
 * such a worker would inherit every connected server. The role form takes the types as arguments, so one script file serves every lead;
 * the settings form (`session-team-guard.ts`) carries a map of lead name to types and picks by the hook input field `agent_type`.
 * Exec form, exit 2 blocks, unreadable input blocks.
 */
import { NATIVE_GUARD_FILES, type FailClosedHandler } from './guard.js';

export const TEAM_GUARD_MATCHER = 'Agent|Task';

/** The host's page reader: an agent type that holds `WebFetch` only. Without a `tools` line a main agent gets it instead of `WebFetch`. */
export const WEB_FETCH_TYPE = 'web-fetch';

/** What a lead may start: its team, and the page reader when it holds `WebFetch`. */
export function startableTypes(team: readonly string[], holdsWebFetch: boolean): string[] {
  return holdsWebFetch && team.length > 0 ? [...team, WEB_FETCH_TYPE] : [...team];
}

const READ_INPUT = String.raw`let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const block=m=>{process.stderr.write("Blocked by agents-universe team guard: "+m+"\n");process.exit(2)};let i;try{i=JSON.parse(s.trim())}catch(e){}if(i===null||typeof i!=="object"||Array.isArray(i))block("unreadable hook input, so the guard cannot tell which agent type this call starts.");`;

const CHECK_TYPE = String.raw`const t=i.tool_input&&i.tool_input.subagent_type;if(typeof t!=="string"||!allowed.includes(t))block((typeof t==="string"&&t?"the agent type "+JSON.stringify(t.slice(0,80))+" is":"a worker without a subagent_type is")+" not in this lead's team, and such a worker could see every connected server. Allowed types: "+(allowed.join(", ")||"none")+".")});`;

/** `node <file> types...` and `node -e <script> types...`: only a type name is taken, so the script's own path never counts as one. */
export const TEAM_GUARD_SCRIPT = `${READ_INPUT}${String.raw`const allowed=process.argv.slice(1).filter(a=>/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a));`}${CHECK_TYPE}`;

/** Lead name to the types it may start. */
export type LeadTeams = Record<string, readonly string[]>;

/** The settings-level script: the map on its first line; a call by any other agent, or by a session without a role, passes. */
export function sessionTeamGuardScript(teams: LeadTeams): string {
  const sorted = Object.fromEntries(Object.keys(teams).sort().map(lead => [lead, teams[lead]]));
  return `const LEADS=${JSON.stringify(sorted)};\n${READ_INPUT}${String.raw`const a=i.agent_type;if(typeof a!=="string"||!Object.prototype.hasOwnProperty.call(LEADS,a))return;const allowed=LEADS[a];`}${CHECK_TYPE}`;
}

type TeamGroups = { PreToolUse: Array<{ matcher: string; hooks: FailClosedHandler[] }> };

const groupsOf = (args: string[]): TeamGroups => ({ PreToolUse: [{ matcher: TEAM_GUARD_MATCHER, hooks: [{ type: 'command', command: 'node', args, onFailure: 'block' }] }] });

/** The group of a lead's role file (project scope): the script file, the types as arguments. */
export function teamGuardFileHooks(types: readonly string[]): TeamGroups {
  return groupsOf([NATIVE_GUARD_FILES.team.reference, ...types]);
}

/** The inline form a global install carries. */
export function teamGuardInlineHooks(types: readonly string[]): TeamGroups {
  return groupsOf(['-e', TEAM_GUARD_SCRIPT, ...types]);
}
