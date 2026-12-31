import { stripVTControlCharacters } from 'node:util';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { statusLabel } from '../src/core/choice-view.js';
import type { BundleDefinition } from '../src/core/types.js';

const label = (status: string | undefined, detail = false, name = 'x'): string =>
  stripVTControlCharacters(statusLabel({ name, status } as BundleDefinition, detail));

describe('the status label of a Bundle', () => {
  it.each([
    ['under-construction', ' [Under Construction]'],
    ['needs-audit', ' [Needs Audit]'],
    ['experimental', ' [Experimental]'],
    ['deprecated', ' [Deprecated]'],
  ])('says %s the same way in a list and in the detail view', (status, text) => {
    expect(label(status)).toBe(text);
    expect(label(status, true)).toBe(text);
  });

  it.each([['stable'], [undefined]])('names a stable Bundle (%s) in the detail view only', status => {
    expect(label(status)).toBe('');
    expect(label(status, true)).toBe(' [Stable]');
  });

  it('marks universal-skills as recommended', () => {
    expect(label('stable', false, 'universal-skills')).toBe(' [Recommended]');
  });

  it('keeps "Stable" out of the catalogue', () => {
    const out = execFileSync(process.execPath, [path.resolve('dist/cli.js'), 'list'], { encoding: 'utf8' });
    expect(out).not.toContain('[Stable]');
    expect(out).not.toContain('(TBA)]');
  });
});
