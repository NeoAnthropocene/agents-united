import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGE_READER_LINE } from '../src/core/native-roster.js';
import { heldTools } from './helpers/held-tools.js';

const DIR = path.resolve('registry/hosts/claude/agents');
const leads = fs.readdirSync(DIR).filter(file => /^orchestrator-.*\.md$/.test(file));

describe('the page reader line of a lead roster (ADR 0112)', () => {
  it.each(leads)('%s says it exactly when the lead may start web-fetch', file => {
    const text = fs.readFileSync(path.join(DIR, file), 'utf8').replace(/\r\n/g, '\n');
    const held = heldTools(text);
    const mayStart = held.includes('WebFetch') && held.some(tool => tool.startsWith('Agent(')) && !/^tools:/m.test(text);
    expect(text.split(PAGE_READER_LINE)).toHaveLength(mayStart ? 2 : 1);
  });
});
