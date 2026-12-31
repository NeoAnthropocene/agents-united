import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { BundlesManifest } from '../src/core/types.js';

/** ADR 0150: the 3D designer and the four 3D Skills belong to `digital-agency`; the separate 3D Bundle is gone. */

const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const bundles = (JSON.parse(read('registry/bundles.json')) as BundlesManifest).bundles;
const OLD_NAME = 'agency-3d-production';
const DESCRIPTION = 'A capable, full-service digital product agency: strategy, copy, design, web, film, sound and 3D.';
const THREE_D_SKILLS = ['3d-design-direction', 'threejs-scene-production', '3d-asset-review', 'workflow-agency-3d-production'];

describe('digital-agency holds the 3D work', () => {
  it('has Arda, the native role and the four 3D Skills, and the separate Bundle is gone', () => {
    const agency = bundles['digital-agency']!;
    expect(agency.agents).toContain('subagent-3d-designer.md');
    expect(agency.nativeRoles?.['subagent-3d-designer.md']).toBe('agency-3d-designer');
    expect(agency.personaAliases?.['arda-3d']).toBe('subagent-3d-designer');
    for (const skill of THREE_D_SKILLS) expect(agency.skills, skill).toContain(skill);
    expect(Object.keys(bundles)).not.toContain(OLD_NAME);
  });

  it('is described by one sentence, in the registry and in the program', () => {
    expect(bundles['digital-agency']!.description).toBe(DESCRIPTION);
    expect(read('src/cli.ts')).toContain(DESCRIPTION.replace(/\.$/, ''));
  });

  it('leaves full without the 3D role, the 3D Skills and the agency lead', () => {
    const full = bundles.full!;
    expect(full.agents).not.toContain('subagent-3d-designer.md');
    expect(full.agents).not.toContain('orchestrator-digital-agency.md');
    for (const skill of THREE_D_SKILLS) expect(full.skills, skill).not.toContain(skill);
  });

  it('names the old Bundle in no shipped file, source file or user page', () => {
    // `workflow-agency-3d-production` is the Skill and stays.
    const listed = spawnSync('git', ['ls-files', '-co', '--exclude-standard', 'registry', 'src', 'scripts', 'README.md', 'CONTEXT.md', 'PROJECT.md', 'CREDITS.md',
      'docs/catalogue.md', 'docs/organization-bundles.md', 'docs/cli.md', 'docs/safety.md', 'docs/harnesses.md'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    expect(listed.status).toBe(0);
    const files = listed.stdout.split('\n').filter(file => /\.(md|json|ts|mjs|js|ya?ml)$/.test(file) && fs.existsSync(file));
    expect(files.length).toBeGreaterThan(500);
    expect(files.filter(file => /(?<!workflow-)agency-3d-production/.test(read(file)))).toEqual([]);
  });
});
