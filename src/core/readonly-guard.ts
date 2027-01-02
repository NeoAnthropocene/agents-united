/**
 * Plan 032 PR E — the read-only PreToolUse guard for Claude roles whose Semantic Core never mutates.
 *
 * A tool allowlist already omits the write tools; this guard enforces what an allowlist cannot: a later edit that
 * grants one, a connected server's mutating tool, a shell, and a tool that delegates or sends output elsewhere. Same delivery as `guard.ts` — EXEC FORM
 * (`node -e <script>`, spawned directly with no shell, so PowerShell quoting cannot mangle it), exit 2 blocks and
 * the stderr text is shown as the reason. Unlike the destructive-command guard it fails CLOSED on unreadable input:
 * its matcher only fires for tools a read-only role must never call.
 *
 * ADR 0112: such a role may search and read with Firecrawl and Apify. The script judges by tool name, so it also holds when the server
 * runs under a connector's id. Of the `firecrawl_` tools only search, scrape and map pass, and those only without `actions`, `profile`, `alexandria` (paid providers) and
 * `webhook`: the local Firecrawl server clicks and types on a page through `actions` although it marks both tools as read-only (its source,
 * read 2026-12-22). Apify's `fetch-actor-mcp-tool-list` can start a run in spite of its name.
 * On a server whose name says Firecrawl or Apify only the granted tools pass (`read-only-mcp-tools.ts`); under an id the name rules above hold.
 */
import { guardFileHandler, type FailClosedHandler } from './guard.js';

/**
 * How a connected server's tool is judged, as text for two scripts: Claude's guard below and Codex's (`codex-guard.ts`). The tests use
 * `n` (the full tool name), `t` (the name after the last `__`) and `i` (the tool input); `server` declares `v`, the server's name.
 */
export const MCP_JUDGEMENT = {
  changes: String.raw`(/^mcp__/.test(n)&&/^(create|update|delete|push|merge|write|edit|fork|add|remove|set|run|execute|apply|deploy|upload|reset|rebase|restore|cancel|approve|issue_write|sub_issue_write|request|call|send|submit|abort|start|firecrawl_(?!(search|scrape|map)$)|alexandria_library_read|fetch-actor-mcp-tool-list|apify-)/.test(t))`,
  server: String.raw`const v=/^mcp__/.test(n)?n.split("__").slice(1,-1).join("__"):"";`,
  outsideGrant: String.raw`(/firecrawl/i.test(v)&&!/^firecrawl_(search|scrape|map)$/.test(t))||(/apify/i.test(v)&&!/^(search-actors|fetch-actor-details|search-apify-docs|fetch-apify-docs|get-actor-run|get-dataset|get-dataset-items|get-key-value-store|get-key-value-store-keys|get-key-value-store-record)$/.test(t))`,
  doesMore: String.raw`/^mcp__.*__firecrawl_/.test(n)&&[i,i.scrapeOptions||{}].some(o=>["actions","profile","webhook","alexandria"].some(k=>o[k]!=null))`,
} as const;

export const READ_ONLY_GUARD_SCRIPT = String.raw`let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{let n="",i={};try{const j=JSON.parse(s);n=String(j.tool_name||"");i=j.tool_input||{}}catch(e){process.stderr.write("Blocked by agents-universe read-only guard: unreadable hook input.\n");process.exit(2)}const t=n.split("__").pop();if(/^(Agent|Workflow|CronCreate|EnterWorktree|Artifact|SendUserFile)$/.test(n)){process.stderr.write("Blocked by agents-universe read-only guard: "+n+" would hand work or output outside this role, and this role only reads and reports.\n");process.exit(2)}if(/^(Bash|PowerShell|Write|Edit|MultiEdit|NotebookEdit)$/.test(n)||`
  + MCP_JUDGEMENT.changes
  + String.raw`){process.stderr.write("Blocked by agents-universe read-only guard: "+n+" would change state, and this role only reads and reports.\n");process.exit(2)}`
  + MCP_JUDGEMENT.server
  + 'if('
  + MCP_JUDGEMENT.outsideGrant
  + String.raw`){process.stderr.write("Blocked by agents-universe read-only guard: "+n+" is not one of the search and read tools of this server that this role may use.\n");process.exit(2)}if(`
  + MCP_JUDGEMENT.doesMore
  + String.raw`){process.stderr.write("Blocked by agents-universe read-only guard: "+n+" with actions, a profile, a webhook or a data provider call would do more than read, and this role only reads and reports.\n");process.exit(2)}})`;

/**
 * Tools the guard intercepts: every shell and file writer, the tools that hand work or output outside the role (another agent, a workflow,
 * a schedule, a worktree, a published page, a file sent to the user: ADR 0038), plus any connected-server tool (the script filters by verb).
 * The matcher is anchored by the host, so `Agent` does not catch `ListAgents` nor `CronCreate` catch `CronList`.
 */
export const READ_ONLY_GUARD_MATCHER = 'Bash|PowerShell|Write|Edit|MultiEdit|NotebookEdit|Agent|Workflow|CronCreate|EnterWorktree|Artifact|SendUserFile|mcp__.*';

/** The inline (`node -e`) handler; blocks when the hook cannot run, like the file form (`onFailure: 'block'`, Claude Code 2.1.295 or later). */
export function readOnlyGuardHandler(): FailClosedHandler {
  return { type: 'command', command: 'node', args: ['-e', READ_ONLY_GUARD_SCRIPT], onFailure: 'block' };
}

export function readOnlyGuardHooks(): { PreToolUse: Array<{ matcher: string; hooks: FailClosedHandler[] }> } {
  return { PreToolUse: [{ matcher: READ_ONLY_GUARD_MATCHER, hooks: [readOnlyGuardHandler()] }] };
}

/** The read-only guard as a script file (project scope), see `NATIVE_GUARD_FILES`: the same matcher, a file handler. */
export function readOnlyGuardFileHooks(): { PreToolUse: Array<{ matcher: string; hooks: FailClosedHandler[] }> } {
  return { PreToolUse: [{ matcher: READ_ONLY_GUARD_MATCHER, hooks: [guardFileHandler('read-only')] }] };
}
