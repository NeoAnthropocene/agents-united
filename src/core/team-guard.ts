/**
 * ADR 0112 — the team limit of a lead. A lead's role file has no `tools` line any more, so the list of agent types it may start is held
 * by a PreToolUse hook on `Agent`: any other type, or a call without a type (the host would start a general worker), is refused, because
 * such a worker would inherit every connected server. The role form takes the types as arguments, so one script file serves every lead;
 * the settings form (`session-team-guard.ts`) carries a map of lead name to types and picks by the hook input field `agent_type`.
 * Exec form, exit 2 blocks, unreadable input blocks.
 *
 * ADR 0136 — the tool `Workflow` starts workers too, and they fire no `Agent` hook. So the guard also matches it and lets through only a
 * call that names a saved workflow of `LEAD_WORKFLOWS`; the list travels behind the types, as `workflow:...` tokens.
 */
import { NATIVE_GUARD_FILES, type FailClosedHandler } from './guard.js';

export const TEAM_GUARD_MATCHER = 'Agent|Task|Workflow';
/** The matcher of the former guard, which held no `Workflow` call; an install that carries it is still ours. */
export const FORMER_TEAM_GUARD_MATCHER = 'Agent|Task';

/**
 * The saved workflows a lead may start, as guard tokens: `workflow:<name>` or `workflow:<name>:<arg>=<v1>|<v2>`. With an argument rule,
 * `args.<arg>` must be one of the values, an empty value meaning "may be left out": the argument picks the worker type there, so the name
 * alone would reach a type outside the team.
 */
export const LEAD_WORKFLOWS: Readonly<Record<string, readonly string[]>> = {
  'orchestrator-agent-factory': ['workflow:workflow-follow-pins'],
  'orchestrator-engineering': ['workflow:workflow-implement', 'workflow:workflow-review', 'workflow:workflow-test:specialist=|backend|frontend'],
  'orchestrator-security': ['workflow:workflow-test:specialist=security'],
};

export const leadWorkflows = (lead: string): readonly string[] => (Object.hasOwn(LEAD_WORKFLOWS, lead) ? LEAD_WORKFLOWS[lead]! : []);
export const isWorkflowToken = (entry: string): boolean => entry.startsWith('workflow:');

/** The host's page reader: an agent type that holds `WebFetch` only. Without a `tools` line a main agent gets it instead of `WebFetch`. */
export const WEB_FETCH_TYPE = 'web-fetch';

/** What a lead may start: its team, and the page reader when it holds `WebFetch`. */
export function startableTypes(team: readonly string[], holdsWebFetch: boolean): string[] {
  return holdsWebFetch && team.length > 0 ? [...team, WEB_FETCH_TYPE] : [...team];
}

const READ_INPUT = String.raw`let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const block=m=>{process.stderr.write("Blocked by agents-universe team guard: "+m+"\n");process.exit(2)};let i;try{i=JSON.parse(s.trim())}catch(e){}if(i===null||typeof i!=="object"||Array.isArray(i))block("unreadable hook input, so the guard cannot tell which agent type this call starts.");`;

const CHECK_TYPE = String.raw`const t=i.tool_input&&i.tool_input.subagent_type;if(typeof t!=="string"||!allowed.includes(t))block((typeof t==="string"&&t?"the agent type "+JSON.stringify(t.slice(0,80))+" is":"a worker without a subagent_type is")+" not in this lead's team, and such a worker could see every connected server. Allowed types: "+(allowed.join(", ")||"none")+".")});`;

/** The whole `Workflow` branch; `list` is the script's expression for types and tokens. It reads no tool input but the call's. */
const checkWorkflow = (list: string): string => String.raw`if(i.tool_name==="Workflow"){const W=new Map(${list}.filter(x=>x.startsWith("workflow:")).map(x=>x.slice(9).split(":"))),u=i.tool_input,q=v=>JSON.stringify(v.slice(0,80)),has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),say=w=>block(w+". Allowed workflows: "+([...W].map(([n,r])=>{if(!r)return n;const[k,v]=r.split("="),l=v.split("|");return n+" with args."+k+" "+l.filter(Boolean).map(x=>JSON.stringify(x)).join(" or ")+(l.includes("")?", or left out":"")}).join(", ")||"none")+". A worker started another way could see every connected server: start the workers with Agent instead.");if(u===null||typeof u!=="object"||Array.isArray(u))say("a Workflow call without a tool_input object is refused");for(const k of["script","scriptPath"])if(has(u,k))say("a Workflow call with "+k+" is refused (to resume a run, give name and resumeFromRunId)");const n=u.name;if(typeof n!=="string")say("a Workflow call without the name of a saved workflow is refused");if(!W.has(n))say("the workflow "+q(n)+" is not one this lead may start");const r=W.get(n);if(r){const[k,v]=r.split("="),l=v.split("|"),g=u.args;if(g!==undefined&&(g===null||typeof g!=="object"||Array.isArray(g)))say("the args of "+n+" must be a plain object");const x=g!==undefined&&has(g,k)?g[k]:undefined;if(x===undefined?!l.includes(""):typeof x!=="string"||x===""||!l.includes(x))say(x===undefined?n+" needs args."+k:"args."+k+(typeof x==="string"?" "+q(x):"")+" is not allowed for "+n)}return}`;

/** `node <file> types... tokens...` and `node -e <script> ...`: only a type name is taken, so neither the script's own path nor a token counts as one. */
const ROLE_ALLOWED = String.raw`const allowed=process.argv.slice(1).filter(a=>/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a));`;
export const TEAM_GUARD_SCRIPT = `${READ_INPUT}${ROLE_ALLOWED}${checkWorkflow('process.argv.slice(1)')}${CHECK_TYPE}`;
/** The role script of the former guard, rendered from the same pieces. */
export const FORMER_TEAM_GUARD_SCRIPT = `${READ_INPUT}${ROLE_ALLOWED}${CHECK_TYPE}`;

/** Lead name to the types it may start and its workflow tokens. */
export type LeadTeams = Record<string, readonly string[]>;

const PICK_LEAD = String.raw`const a=i.agent_type;if(typeof a!=="string"||!Object.prototype.hasOwnProperty.call(LEADS,a))return;`;

function renderSession(teams: LeadTeams, check: string): string {
  const sorted = Object.fromEntries(Object.keys(teams).sort().map(lead => [lead, teams[lead]]));
  return `const LEADS=${JSON.stringify(sorted)};\n${READ_INPUT}${PICK_LEAD}${check}${CHECK_TYPE}`;
}

/** The settings-level script: the map on its first line; a call by any other agent, or by a session without a role, passes. */
export function sessionTeamGuardScript(teams: LeadTeams): string {
  return renderSession(teams, `const list=LEADS[a],allowed=list.filter(x=>!x.startsWith("workflow:"));${checkWorkflow('list')}`);
}

/** The settings-level script of the former guard for a map. */
export function formerSessionTeamGuardScript(teams: LeadTeams): string {
  return renderSession(teams, 'const allowed=LEADS[a];');
}

type TeamGroups = { PreToolUse: Array<{ matcher: string; hooks: FailClosedHandler[] }> };

const groupsOf = (args: string[]): TeamGroups => ({ PreToolUse: [{ matcher: TEAM_GUARD_MATCHER, hooks: [{ type: 'command', command: 'node', args, onFailure: 'block' }] }] });

/** The group of a lead's role file (project scope): the script file, the types and workflow tokens as arguments. */
export function teamGuardFileHooks(types: readonly string[]): TeamGroups {
  return groupsOf([NATIVE_GUARD_FILES.team.reference, ...types]);
}

/** The inline form a global install carries. */
export function teamGuardInlineHooks(types: readonly string[]): TeamGroups {
  return groupsOf(['-e', TEAM_GUARD_SCRIPT, ...types]);
}
