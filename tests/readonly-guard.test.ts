import { spawnSync } from 'node:child_process';
import { READ_ONLY_MCP_TOOL_GRANTS } from '../src/core/read-only-mcp-tools.js';
import { withRoutes } from '../src/core/claude-mcp-routes.js';
import { describe, expect, it } from 'vitest';
import { READ_ONLY_GUARD_SCRIPT, readOnlyGuardHandler, readOnlyGuardHooks } from '../src/core/readonly-guard.js';

/**
 * Plan 032 PR E, milestone 1 — the read-only PreToolUse guard for Claude roles whose Semantic Core says
 * "never mutates". Exercised through the real exec form (`node -e <script>`, no shell), with Windows-style
 * payloads, because a PowerShell-quoted guard that fails open is the failure this lane exists to prevent.
 */

const run = (stdin: string): { status: number | null; stderr: string } => {
  const handler = readOnlyGuardHandler();
  const result = spawnSync(handler.command, handler.args, { input: stdin, encoding: 'utf8' });
  return { status: result.status, stderr: result.stderr };
};
const call = (tool_name: string, tool_input: Record<string, unknown> = {}): { status: number | null; stderr: string } =>
  run(JSON.stringify({ tool_name, tool_input }));

describe('read-only guard', () => {
  it.each([
    ['Write', { file_path: 'C:\\repo\\src\\a.ts', content: 'x' }],
    ['Edit', { file_path: 'C:\\repo\\src\\a.ts' }],
    ['MultiEdit', { file_path: 'C:\\repo\\src\\a.ts' }],
    ['NotebookEdit', { notebook_path: 'C:\\repo\\n.ipynb' }],
    ['Bash', { command: 'rm -rf C:\\repo' }],
    ['PowerShell', { command: 'Remove-Item C:\\repo -Recurse' }],
  ])('blocks %s with exit 2 and a reason on stderr', (tool, input) => {
    const result = call(tool, input);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/Blocked by agents-universe read-only guard/);
    expect(result.stderr).toContain(tool);
  });

  it.each([
    'mcp__github__create_pull_request',
    'mcp__github__merge_pull_request',
    'mcp__github__push_files',
    'mcp__github__issue_write',
    'mcp__github__add_issue_comment',
    'mcp__github__delete_file',
    'mcp__claude_ai_Supabase__execute_sql',
  ])('blocks the mutating server tool %s', tool => {
    expect(call(tool).status).toBe(2);
  });

  // A role that only reads and reports must not hand work or output to anything outside itself: not to another agent, a workflow, a
  // schedule, a worktree, a published page or a file sent to the user. Widened on 2026-10-04 (maintainer decision, ADR 0038); before
  // that these were withheld by the role's allowlist alone.
  it.each(['Agent', 'Workflow', 'CronCreate', 'EnterWorktree', 'Artifact', 'SendUserFile'])('blocks the delegation tool %s with exit 2 and a short reason', tool => {
    const result = call(tool, { prompt: 'x' });
    expect(result.status).toBe(2);
    expect(result.stderr).toBe(`Blocked by agents-universe read-only guard: ${tool} would hand work or output outside this role, and this role only reads and reports.\n`);
    expect(result.stderr.length).toBeLessThan(200);
  });

  it.each([
    'Read',
    'Grep',
    'Glob',
    'LSP',
    'Skill',
    'SendMessage',
    'SubagentHandback',
    'ToolSearch',
    'ListAgents',
    'TaskList',
    'TaskGet',
    'CronList',
    'WebFetch',
    'mcp__github__search_code',
    'mcp__github__get_file_contents',
    'mcp__github__list_pull_requests',
    'mcp__github__pull_request_read',
    'mcp__context7__resolve-library-id',
    'mcp__context7__query-docs',
  ])('allows %s', tool => {
    expect(call(tool).status).toBe(0);
  });

  // ADR 0112: search and read tools of Firecrawl and Apify, under the server's own name and under a connector's id (an invented one).
  const CONNECTOR = 'mcp__11111111-2222-4333-8444-555555555555';

  it.each([
    ['firecrawl_search', { query: 'q', limit: 5 }],
    ['firecrawl_search', { query: 'q', scrapeOptions: { formats: ['markdown'] } }],
    ['firecrawl_scrape', { url: 'https://example.com', formats: ['markdown'], onlyMainContent: true }],
    ['firecrawl_map', { url: 'https://example.com', search: 'docs' }],
    ['search-actors', { search: 'actions profile webhook' }],
    ['fetch-actor-details', { actor: 'a/b' }],
    ['search-apify-docs', { query: 'q' }],
    ['fetch-apify-docs', { url: 'https://docs.apify.com' }],
    ['get-actor-run', { runId: 'r' }],
    ['get-dataset-items', { datasetId: 'd' }],
    ['get-key-value-store-record', { storeId: 's', recordKey: 'k' }],
  ])('allows the reading tool %s', (tool, input) => {
    for (const server of [tool.startsWith('firecrawl_') ? 'mcp__firecrawl' : 'mcp__apify', CONNECTOR]) expect(call(`${server}__${tool}`, input).status, server).toBe(0);
  });

  it.each([
    ['firecrawl_scrape', { url: 'https://example.com', actions: [{ type: 'click', selector: '#buy' }] }],
    ['firecrawl_scrape', { url: 'https://example.com', profile: { name: 'me', saveChanges: true } }],
    ['firecrawl_search', { query: 'q', scrapeOptions: { actions: [{ type: 'write', text: 'x' }] } }],
    ['firecrawl_search', { query: 'q', scrapeOptions: { profile: { name: 'me' } } }],
    ['firecrawl_scrape', { url: 'https://example.com', webhook: 'https://example.com/hook' }],
    ['firecrawl_scrape', { alexandria: { provider: 'x', capability: 'y' } }],
  ])('refuses %s when its input acts on the page, uses a signed-in profile or calls out', (tool, input) => {
    for (const server of ['mcp__firecrawl', CONNECTOR]) {
      const result = call(`${server}__${tool}`, input);
      expect(result.status, server).toBe(2);
      expect(result.stderr).toMatch(/would do more than read/);
    }
  });

  it.each([
    'firecrawl_interact', 'firecrawl_interact_stop', 'firecrawl_agent', 'firecrawl_agent_status', 'firecrawl_crawl', 'firecrawl_monitor_create', 'firecrawl_job_create',
    'firecrawl_job_status', 'firecrawl_parse', 'firecrawl_save_skill', 'firecrawl_feedback', 'firecrawl_some_new_tool', 'alexandria_library_read',
    'call-actor', 'call-actor-mcp-tool', 'fetch-actor-mcp-tool-list', 'send-server-actor-request', 'abort-actor-run', 'create-actor', 'apify-api-read', 'apify-api-write', 'web-search',
    'send-feedback', 'submit-docs-feedback',
  ])('refuses %s, which acts, spends, starts a job or is not on the list', tool => {
    const servers = tool === 'web-search' ? [`mcp__apify__apify-`, `${CONNECTOR}__apify-`] : ['mcp__firecrawl', 'mcp__apify', CONNECTOR];
    for (const server of servers) expect(call(tool === 'web-search' ? `${server}-${tool}` : `${server}__${tool}`).status, server).toBe(2);
  });

  it('lets only the granted tools through on a server named after Firecrawl or Apify, whatever the tool is called', () => {
    for (const tool of ['people_company_enrich', 'jobs_search', 'invoke-actor', 'put-key-value-store-record']) {
      for (const server of ['mcp__firecrawl', 'mcp__apify', 'mcp__claude_ai_Firecrawl', 'mcp__plugin_apify_apify']) expect(call(`${server}__${tool}`).status, `${server}__${tool}`).toBe(2);
    }
    for (const tool of [...READ_ONLY_MCP_TOOL_GRANTS.firecrawl!, ...READ_ONLY_MCP_TOOL_GRANTS.apify!]) expect(call(tool).status, tool).toBe(0);
  });

  it('lets the same read-only tools through under the plugin and connector names, and still blocks a writing one (ADR 0138)', () => {
    for (const tool of withRoutes(Object.values(READ_ONLY_MCP_TOOL_GRANTS).flat())) expect(call(tool).status, tool).toBe(0);
    for (const tool of [
      'mcp__plugin_github_github__create_pull_request', 'mcp__plugin_github_github__issue_write', 'mcp__plugin_context7_context7__update_docs',
      'mcp__plugin_firecrawl_firecrawl__firecrawl_crawl', 'mcp__plugin_apify_apify__call-actor',
    ]) expect(call(tool).status, tool).toBe(2);
  });

  it('fails closed on unreadable hook input', () => {
    expect(run('not json').status).toBe(2);
    expect(run('').status).toBe(2);
  });

  it('is exec form: node with the script as one argument, no shell quoting involved', () => {
    const handler = readOnlyGuardHandler();
    expect(handler).toEqual({ type: 'command', command: 'node', args: ['-e', READ_ONLY_GUARD_SCRIPT], onFailure: 'block' });
  });

  it('hooks cover every tool the script can block', () => {
    const groups = readOnlyGuardHooks().PreToolUse;
    expect(groups).toHaveLength(1);
    const matcher = new RegExp(`^(?:${groups[0].matcher})$`);
    for (const tool of ['Bash', 'PowerShell', 'Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Agent', 'Workflow', 'CronCreate', 'EnterWorktree', 'Artifact', 'SendUserFile', 'mcp__github__create_issue']) {
      expect(matcher.test(tool), tool).toBe(true);
    }
    // The matcher is anchored: `Agent` must not catch `ListAgents`, nor `CronCreate` catch `CronList`.
    for (const tool of ['Read', 'Grep', 'Glob', 'ListAgents', 'CronList', 'SendMessage', 'ToolSearch', 'TaskList']) expect(matcher.test(tool), tool).toBe(false);
  });
});
