import fs from 'node:fs';
import path from 'node:path';

/**
 * Sentences that left the Claude lead of the digital agency (ADR 0113). Each function takes the text a test looks at. When that is this lead, or a part of it,
 * it returns the file that holds the sentence now; another role's whole file comes back unchanged. tests/agency-lead-production-files.test.ts pins that the lead opens them.
 */
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');
const isOtherRole = (text: string): boolean => text.startsWith('---') && !(/^name: orchestrator-digital-agency\s*$/m.test(text) && text.includes('agents-universe:roster:start'));
const moved = (file: string) => (text: string): string => (isOtherRole(text) ? text : read(file));

export const inFilmFile = moved('registry/skills/workflow-agency-motion-production/references/lead-production.md');
export const inPreflightFile = moved('registry/skills/mcp-setup/references/lead-preflight.md');
export const inHistory = moved('docs/adr/0113-the-agency-lead-holds-rules-not-their-history.md');
