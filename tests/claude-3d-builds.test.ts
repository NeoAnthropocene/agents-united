import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSemanticCore } from '../src/core/semantic-core.js';
import { nativeText } from './helpers/native-roles.js';
import { PAGE_TABLE, pageTypesOfRole, toolsLineOf } from './helpers/artifact-holders.js';

/**
 * ADR 0115, Plan 059 package 1 - Claude 3D Builds as a code route of the 3D designer: who holds the tool, what the publishing text and the Skill
 * say, how the lead routes an object somebody will print, cut or build. The triage has its own cases (creative-tech-triage-3d-builds).
 */
const read = (file: string): string => fs.readFileSync(path.resolve(file), 'utf8').replace(/\r\n/g, '\n');
const DESIGNER = 'agency-3d-designer';
const LEAD = 'orchestrator-digital-agency';
/** The one wording of what the go-ahead question of this type adds, wherever the rule is restated. */
const GO_AHEAD = "It is a beta, it counts toward your plan's limits, and the design, with any client file in it, leaves the project for a private page on your claude.ai account. It makes print and cutting files (STL, 3MF, STEP, DXF, SVG). The page itself makes no GLB; our converter makes one from the exported object, to show it on a web page or in a film. Strength figures are estimates. Commercial use: yes. No third-party model licence; the terms of your Claude plan apply.";
/** What is true about a GLB (the maintainer, 2026-12-24): the page makes none, our converter does, for showing the object only. */
const GLB_FACT = 'The page itself makes no GLB; our converter makes one from the exported object, to show it on a web page or in a film.';
const block = (role: string): string => {
  const text = nativeText(role);
  return text.slice(text.indexOf('agents-universe:publishing:start'), text.indexOf('agents-universe:publishing:end'));
};

describe('the grant', () => {
  it('has the page type 3D Builds, held by the 3D designer only, which holds no other page type', () => {
    expect(PAGE_TABLE.types.find(type => type.id === '3d-builds')).toEqual({ id: '3d-builds', title: '3D Builds', for: 'an object somebody will print, cut or build', filledBy: 'files', needs: [], takesLook: false });
    expect(Object.entries(PAGE_TABLE.holders).filter(([, list]) => list.includes('3d-builds'))).toEqual([['subagent-3d-designer', ['3d-builds']]]);
    expect(pageTypesOfRole(DESIGNER).map(type => type.id)).toEqual(['3d-builds']);
  });

  it('gives the designer Artifact through the class artifacts, and the agency lead already holds it', async () => {
    expect((await loadSemanticCore('registry')).get('subagent-3d-designer')!.capabilities).toContain('artifacts');
    expect(toolsLineOf(DESIGNER)).toContain('Artifact');
    expect(toolsLineOf(LEAD)).toContain('Artifact');
  });

  it('places the publishing Skill in the standalone 3D Bundle', () => {
    const { bundles } = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills: string[] }> };
    expect(bundles['agency-3d-production']!.skills).toContain('design-artifact-publishing');
  });
});

describe('the go-ahead and the rules of the type', () => {
  it.each([DESIGNER, LEAD])('%s reads the 3D Builds bullet with the one go-ahead wording', role => {
    expect(block(role)).toContain('- **3D Builds.**');
    expect(block(role)).toContain(`"${GO_AHEAD}"`);
    expect(block(role)).toContain('weapons and weapon parts');
  });

  it('has the designer use its artifact tools under any name, start the type by title and check the build command', () => {
    const text = block(DESIGNER);
    expect(text).toContain('your artifact tools');
    expect(text).toContain('titled 3D Builds');
    expect(text).toMatch(/checksum check/);
    expect(text).toMatch(/props, replicas or scale models, and copyrighted characters/);
  });

  it('has the same wording in the Skill, with the create, instructions, build, private and update steps', () => {
    const reference = read('registry/skills/design-artifact-publishing/references/3d-builds.md');
    expect(reference).toContain(`"${GO_AHEAD}"`);
    for (const fact of [/title and no files/, /type's own instructions/, /checksum check/, /private/i, /An update[^.]*same/i, /weapons and weapon parts/, /copyrighted characters/]) expect(reference).toMatch(fact);
    const skill = read('registry/skills/design-artifact-publishing/SKILL.md');
    expect(skill).toContain('](references/3d-builds.md)');
    expect(skill).toMatch(/3D Builds/);
    expect(skill).toMatch(/trigger phrases:[^\n]*print/);
  });

  it('has the same wording in the triage reference of the 3D routes', () => {
    expect(read('registry/skills/creative-tech-triage/references/3d.md')).toContain(`"${GO_AHEAD}"`);
  });
});

describe('the way to a GLB', () => {
  const FILES = [
    'src/core/native-publishing.ts',
    'registry/agents/subagent-3d-designer.md',
    'registry/hosts/claude/agents/agency-3d-designer.md',
    `registry/hosts/claude/agents/${LEAD}.md`,
    'registry/skills/workflow-agency-3d-production/SKILL.md',
    'registry/skills/creative-tech-triage/references/3d.md',
    'registry/skills/creative-tech-triage/references/stacks/3d.json',
    'registry/skills/creative-tech-triage/references/stacks/3d.md',
    'registry/skills/design-artifact-publishing/references/3d-builds.md',
  ];

  it.each(FILES)('%s says who makes the GLB, in the one wording, and no longer that there is none', file => {
    const text = read(file);
    expect(text).toContain(GLB_FACT);
    expect(text).not.toMatch(/(?:files|STEP|and|,) no GLB|[Mm]akes no GLB (?:and|\.)|(?:It|3D Builds) makes no GLB/);
  });

  it('has the steps in the publishing Skill: export, convert, inspect, and what the GLB is not for', () => {
    const reference = read('registry/skills/design-artifact-publishing/references/3d-builds.md');
    for (const fact of [/`--built /, /built-to-glb\.mjs/, /`threejs-scene-production`/, /inspect-glb/, /no reason to offer 3D Builds for a scene, a web viewer or a game asset/, /never convert a weapon/i, /colours? only|only colours/i]) expect(reference).toMatch(fact);
  });

  it('has the designer tell the user what is lost, from the notes of the converter', () => {
    const reference = read('registry/skills/design-artifact-publishing/references/3d-builds.md');
    expect(reference).toContain("Your report to the user says what is lost, taken from the converter's `notes`: curves are flat facets (`--fine` gives finer ones), and only colours come over, no material look such as gloss, wood grain or print layers.");
  });

  it('has the command, the refusal and the losses in the Skill that ships the converter', () => {
    expect(fs.existsSync('registry/skills/threejs-scene-production/scripts/built-to-glb.mjs')).toBe(true);
    const skill = read('registry/skills/threejs-scene-production/SKILL.md');
    for (const fact of [/built-to-glb\.mjs convert --project/, /Claude 3D Builds/, /never convert a weapon/i, /only colours/i]) expect(skill).toMatch(fact);
  });

  it.each(['registry/agents/subagent-3d-designer.md', 'registry/hosts/claude/agents/agency-3d-designer.md'])('%s sends the designer to the converter for a picture or a film of the object', file => {
    const paragraph = read(file).split('\n').find(line => line.startsWith('**An object to print, cut or build**'))!;
    expect(paragraph).toMatch(/built-to-glb\.mjs/);
    expect(paragraph).toMatch(/weapons and weapon parts[^.]*, on the page and in the converter/);
  });
});

describe('the roles know the route', () => {
  it.each(['registry/agents/subagent-3d-designer.md', 'registry/hosts/claude/agents/agency-3d-designer.md'])('%s names the need, the two facts and when not to offer it', file => {
    const text = read(file);
    for (const fact of [/`3d-buildable`/, /--host claude --page-types "3D Builds"/, /no route here makes a print or cutting file/, /product shot, a web viewer, a scene, a film or a game asset/, /before you start/]) expect(text).toMatch(fact);
  });

  it.each(['registry/agents/orchestrator-digital-agency.md', `registry/hosts/claude/agents/${LEAD}.md`, 'registry/skills/workflow-agency-3d-production/SKILL.md'])('%s routes an object to build to the 3D designer', file => {
    expect(read(file)).toMatch(/`3d-buildable`/);
  });

  it('keeps the order of the go-ahead options in the 3D Builds bullet of the role and the lead', () => {
    for (const file of ['agency-3d-designer', 'orchestrator-digital-agency']) {
      const bullet = fs.readFileSync(`registry/hosts/claude/agents/${file}.md`, 'utf8').split(/\r?\n/).find(l => l.startsWith('- **3D Builds.**'));
      expect(bullet, file).toContain("The options keep their order and their usual description, also when the page is the only way to a print file: **Keep it in the project** first, **Publish Artifact** second.");
    }
  });
});
