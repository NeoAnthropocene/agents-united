/**
 * Plan 029 A2 / Risk R1 (owner decision: Option B) — what a READ-ONLY (`plan`) role receives for
 * each server it declares. A bare `mcp__<server>` grant resolves to EVERY tool that server
 * exposes — write tools included — and the projector only strips the built-ins, so a
 * read-only role never takes a server-level grant. It takes these exact read-only tool names
 * instead. A server absent from this table gets NO grant at all (fail closed): the role keeps the
 * `mcpServers:` name reference and the grant is withheld deliberately — a posture, not a
 * translation loss — so nothing is dropped silently.
 */
export const READ_ONLY_MCP_TOOL_GRANTS: Record<string, readonly string[]> = {
  // Only GitHub tools whose names are read-only verbs (`search_*`, `get_*`, `list_*`, `*_read`).
  github: [
    'mcp__github__search_code',
    'mcp__github__get_file_contents',
    'mcp__github__list_pull_requests',
    'mcp__github__pull_request_read',
  ],
  // Context7 is documentation lookup only, so its published tools are read-only by construction.
  // Plan 029 Step 3 pin correction: `get-library-docs` is Context7's DEPRECATED tool name; the
  // current surface is `resolve-library-id` + `query-docs` (verified against the live MCP server).
  context7: ['mcp__context7__resolve-library-id', 'mcp__context7__query-docs'],
  firecrawl: ['mcp__firecrawl__firecrawl_search', 'mcp__firecrawl__firecrawl_scrape', 'mcp__firecrawl__firecrawl_map'],
  // Search, documentation and reading of stored results: nothing that starts, changes or deletes a run or a store.
  apify: [
    'search-actors', 'fetch-actor-details', 'search-apify-docs', 'fetch-apify-docs', 'get-actor-run', 'get-dataset', 'get-dataset-items',
    'get-key-value-store', 'get-key-value-store-keys', 'get-key-value-store-record',
  ].map(tool => `mcp__apify__${tool}`),
};
