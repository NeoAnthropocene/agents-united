import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADR 0149: the Codex page of `mcp-setup` says what was run and what was not, offers `agents connect --host codex` for the user to confirm, and gives
 * each service its route.
 */

const PAGE = fs.readFileSync(path.resolve('registry/skills/mcp-setup/references/codex.md'), 'utf8').replace(/\r\n/g, '\n');
const section = (heading: string): string => {
  const start = PAGE.indexOf(`\n## ${heading}`);
  if (start === -1) return '';
  const end = PAGE.indexOf('\n## ', start + 4);
  return PAGE.slice(start, end === -1 ? undefined : end);
};

describe('mcp-setup: references/codex.md', () => {
  it('names the version and the date of what was run, and what was not', () => {
    const checked = PAGE.split('\n').find(line => line.startsWith('**Checked**')) ?? '';
    for (const needle of [/2026-12-31/, /0\.180\.0/, /signed out/, /Linux/, /[Nn]o sign-in to a real service was finished/, /Not run:[^\n]*tool call[^\n]*Windows[^\n]*macOS/]) expect(checked).toMatch(needle);
  });

  it('lets a lead offer the command for the user to confirm, and not run it', () => {
    const text = section('`agents connect --host codex`');
    expect(text).toContain('`agents connect --host codex <names>`');
    expect(text).toMatch(/You may offer it: the user runs it[^\n]*confirms\. Do not run it yourself/);
    expect(text).toMatch(/`--host`[^\n]*`agents connect --help`|`agents connect --help`[^\n]*`--host`/);
  });

  it('lets the lead run the plugin and local commands after a yes, and leaves a hosted one to the user', () => {
    expect(section('`agents connect --host codex`')).toMatch(/[Ww]ithout the command[^\n]*lead may run the plugin and local commands[^\n]*user's yes[^\n]*hosted[^\n]*user/);
  });

  it('warns about the tables and entries that break or lose settings', () => {
    const text = section('Where it is written');
    for (const needle of [/only `enabled`[^\n]*invalid transport/, /[Nn]ever write one/, /`enabled = false`[^\n]*\.codex\/config\.toml`[^\n]*wins/, /`codex mcp add`[^\n]*drops[^\n]*header/]) expect(text).toMatch(needle);
  });

  it('says once that the GitHub plugin needs no token', () => {
    expect(section('Plugin')).toMatch(/GitHub[^\n]*browser[^\n]*no token/);
  });

  it('gives the plugin route, from the catalogue of OpenAI and from the publisher', () => {
    const text = section('Plugin');
    for (const needle of [
      'openai-curated', 'openai-api-curated', 'codex plugin marketplace list', 'codex plugin add figma@openai-api-curated', 'github@', 'higgsfield@',
      'codex plugin marketplace add upstash/context7', 'codex plugin add context7@context7-marketplace',
      'codex plugin marketplace add apify/apify-codex-plugin', 'codex plugin add apify@apify-plugins',
    ]) expect(text, needle).toContain(needle);
    expect(text).toMatch(/started once/);
  });

  it('gives the hosted address of firecrawl and the media servers, and the local pins', () => {
    for (const line of [
      'codex mcp add firecrawl --url https://mcp.firecrawl.dev/v2/mcp-oauth', 'codex mcp add klingai --url https://kling.ai/mcp',
      'codex mcp add elevenlabs --url https://api.elevenlabs.io/v1/mcp', 'codex mcp add fish-audio --url https://api.fish.audio/mcp',
    ]) expect(section('Hosted address'), line).toContain(line);
    expect(section('Hosted address')).toContain('disabled_tools = ["firecrawl_save_skill"]');
    for (const pin of ['@upstash/context7-mcp@4.9.2', '@playwright/mcp@0.0.83', 'chrome-devtools-mcp@1.10.1', 'markitdown-mcp@0.0.1a7']) expect(section('Local, pinned'), pin).toContain(pin);
  });

  it('writes Stitch with the name of a variable and no key', () => {
    const text = section('A service that needs your key');
    expect(text).toContain('[mcp_servers.stitch]');
    expect(text).toContain('env_http_headers = { "X-Goog-Api-Key" = "STITCH_API_KEY" }');
  });

  it('says how to sign in and to take a service away, names the open faults and keeps claude.ai connectors out', () => {
    for (const needle of ['codex mcp login', 'codex plugin remove', 'codex mcp remove', '16475', '38342']) expect(PAGE, needle).toContain(needle);
    expect(PAGE).toMatch(/claude\.ai connector[^\n]*Codex has its own apps/);
  });
});
