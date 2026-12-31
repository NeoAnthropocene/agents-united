import { describe, expect, it } from 'vitest';
import { keepOwnership } from '../src/core/release.js';
import type { LockfileManifest } from '../src/core/types.js';

describe('the claims of what this release no longer has', () => {
  it('are written down, also one that only the bundle field names and one of a library file on its copy', () => {
    const lockfile = {
      files: { 'skills/a/SKILL.md': { hash: 'x', bundle: 'gone', owners: [] }, 'skills/b/SKILL.md': { hash: 'x', owners: ['kept', 'item:lost'] } },
      projections: { '.claude/skills/b/SKILL.md': { owners: ['kept'], canonical: '.agents/skills/b/SKILL.md' } },
    } as unknown as LockfileManifest;

    expect(keepOwnership(lockfile, ['gone', 'lost'])).toBe(true);
    expect(lockfile.files['skills/a/SKILL.md']!.owners).toEqual(['gone']);
    expect(lockfile.projections!['.claude/skills/b/SKILL.md']!.owners).toEqual(['kept', 'item:lost']);
    expect(keepOwnership(lockfile, ['gone', 'lost'])).toBe(false);
  });
});
