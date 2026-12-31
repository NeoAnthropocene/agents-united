import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { inFilmFile } from './helpers/agency-lead-moved.js';

const SKILLS = 'registry/skills';
const REMOTION = `${SKILLS}/remotion-production`;
const SHOTS = `${REMOTION}/references/shots.md`;
const OFFICIAL = `${REMOTION}/references/official-agent-skills.md`;
const SETUP = `${REMOTION}/references/setup-and-elements.md`;
const LESSONS = `${SKILLS}/motion-design-direction/references/film-lessons.md`;
const ADR = 'docs/adr/0101-remotion-follows-latest-and-its-skills-are-read-at-a-pin.md';
const SKILLS_COMMIT = '2d814248b8204fd4ee081ec67a8d334f020a3b88';
const VERSION = '4.0.551';

const read = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

interface PinRow {
  id: string;
  kind: string;
  name: string;
  pin: { version?: string; commit?: string };
  licence: { spdx: string; note?: string };
  usedBy: Array<{ path: string; match: string }>;
  checked: { on: string; evidence: string[] };
  policy: { cadence: string; track?: string; minAgeDays?: number; decided?: { by: string; on: string; adr: string } };
  nextReview: string;
  status: string;
  notes?: string;
}

const rows = (): PinRow[] => (JSON.parse(read('registry/tested-pins.json')) as { entries: PinRow[] }).entries;

function expectLink(file: string, target: string): void {
  const links = [...read(file).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)]
    .map(match => match[1]!)
    .filter(link => !/^[a-z]+:/i.test(link))
    .map(link => path.resolve(path.dirname(file), link));
  expect(links, `${file} links to ${target}`).toContain(path.resolve(target));
  expect(fs.existsSync(target), target).toBe(true);
}

describe('Remotion follows the latest release after a security check', () => {
  it('records the new default with the latest track and the maintainer decision', () => {
    const row = rows().find(entry => entry.id === 'remotion-npm');
    expect(row?.pin.version).toBe(VERSION);
    expect(row?.status).toBe('current');
    expect(row?.policy).toEqual({ cadence: 'weekly', track: 'latest', decided: { by: 'maintainer', on: '2026-12-18', adr: ADR } });
    const evidence = row!.checked.evidence.join('\n');
    for (const part of ['no npm provenance', 'no install script', 'osv.dev', 'GHSA-rfgr-cjwv-66j6', 'licenseKey']) {
      expect(evidence, part).toContain(part);
    }
  });

  it('keeps the last default for existing projects, without the latest track', () => {
    const row = rows().find(entry => entry.id === 'remotion-4-0-550');
    expect(row?.pin.version).toBe('4.0.550');
    expect(row?.policy).toEqual({ cadence: 'weekly', minAgeDays: 14 });
    expect(row?.notes).toContain('existing projects only');
    expect(row?.notes).toContain('GHSA-rfgr-cjwv-66j6');
  });

  it('keeps older versions for locked projects and names their ws advisory', () => {
    for (const id of ['remotion-4-0-539', 'remotion-4-0-540', 'remotion-4-0-541']) {
      const row = rows().find(entry => entry.id === id);
      expect(row?.notes, id).toContain('existing projects only');
      expect(row?.notes, id).toContain('GHSA-37g9-w4hg-h9qr');
      expect(row?.policy.track, id).toBeUndefined();
    }
    expect(read(`${REMOTION}/references/runtime.md`)).toContain('GHSA-37g9-w4hg-h9qr');
    for (const file of [`${REMOTION}/SKILL.md`, `${REMOTION}/references/runtime.md`, `${REMOTION}/references/preflight.md`, SETUP]) {
      expect(read(file), file).toMatch(/updateNeeded[\s\S]{0,200}recommend[\s\S]{0,200}user decides/);
    }
  });

  it('states in the ADR what is weaker than for HyperFrames', () => {
    const adr = read(ADR);
    expect(adr).toMatch(/no npm provenance/i);
    expect(adr).toContain('0099');
    expect(adr).toContain('0059');
    expect(adr).toMatch(/every other npm and PyPI pin keeps the 14-day minimum/i);
  });
});

describe('the official Remotion Skills are read at a pin, on demand', () => {
  it('has one pin row that matches the guide and claims no licence', () => {
    const row = rows().find(entry => entry.id === 'remotion-skills');
    expect(row?.kind).toBe('git-commit');
    expect(row?.name).toBe('remotion-dev/skills');
    expect(row?.pin.commit).toBe(SKILLS_COMMIT);
    expect(row?.licence.spdx).toBe('NOASSERTION');
    expect(row?.usedBy).toEqual([{ path: OFFICIAL, match: SKILLS_COMMIT }]);
  });

  it('gives the fixed address, the folder and the maker version', () => {
    const guide = read(OFFICIAL);
    expect(guide).toContain(`https://raw.githubusercontent.com/remotion-dev/skills/${SKILLS_COMMIT}/skills/`);
    expect(guide).toContain('.agents-universe/external-skills/remotion@2d81424/');
    expect(guide).toContain(VERSION);
    expect(guide).toMatch(/only the file the shot needs/i);
    expect(guide).toMatch(/never .*(?:commit|copy).*(?:repository|project's git)/i);
  });

  it('installs nothing by a floating command', () => {
    for (const file of [OFFICIAL, SETUP, SHOTS, `${REMOTION}/SKILL.md`]) {
      for (const line of read(file).split('\n')) {
        if (!/npx skills add|create-video@latest|npx remotion add/.test(line)) continue;
        expect(line, `${file}: ${line}`).toMatch(/\b(?:not|never|instead of)\b/i);
      }
    }
  });

  it('says which steps of the maker our rules replace', () => {
    const guide = read(OFFICIAL);
    for (const part of ['create-video@latest', 'npx remotion add', 'whisper', 'remotion.media', 'remotion-license', 'remotion-saas', 'API key', 'remotion elements use', 'Studio']) {
      expect(guide, part).toContain(part);
    }
  });

  it('lets a file read satisfy readiness, so nobody waits for a Skill tool call', () => {
    expect(read(SETUP)).toMatch(/reading the pinned files is enough/i);
    for (const role of [
      'registry/agents/orchestrator-digital-agency.md', 'registry/agents/subagent-motion-designer.md',
      'registry/hosts/claude/agents/orchestrator-digital-agency.md', 'registry/hosts/claude/agents/agency-motion-designer.md',
    ]) {
      expect(inFilmFile(read(role)), role).toContain('read the official Skills as files at the pinned commit');
    }
  });
});

describe('the Remotion shot list', () => {
  const PACKAGES: Record<string, string> = {
    '@remotion/three': 'MIT',
    '@remotion/captions': 'MIT',
    '@remotion/motion-blur': 'MIT',
    '@remotion/paths': 'MIT',
    '@remotion/noise': 'MIT',
    '@remotion/shapes': 'MIT',
    '@remotion/rough-notation': 'MIT',
    '@remotion/transitions': 'Remotion',
    '@remotion/effects': 'Remotion',
  };

  it('names each package with its licence on the same row', () => {
    const lines = read(SHOTS).split('\n').filter(line => line.startsWith('|'));
    for (const [name, licence] of Object.entries(PACKAGES)) {
      const line = lines.find(row => row.includes(`\`${name}\``));
      expect(line, name).toBeDefined();
      expect(line, name).toMatch(new RegExp(`\\| ${licence}\\b`));
    }
  });

  it('starts its table with the shot and stays short', () => {
    const text = read(SHOTS);
    expect(text).toMatch(/\| The shot \| Use \| Licence \| Rule \|/);
    expect(text.trimEnd().split('\n').length).toBeLessThanOrEqual(70);
  });

  it('carries the three film libraries over, with their pins and the driver', () => {
    const text = read(SHOTS);
    for (const part of ['matter-js@0.20.0', 'roughjs@4.6.6', 'gsap@3.15.0', 'film-drivers.js', 'useLayoutEffect', 'MorphSVGPlugin']) {
      expect(text, part).toContain(part);
    }
    expect(text).toContain('--save-exact');
    expect(text).toContain('--ignore-scripts');
    expectLink(SHOTS, `${SKILLS}/external-skill-catalog/references/film-libraries.md`);
    expect(read(`${SKILLS}/external-skill-catalog/references/film-libraries.md`)).toContain('Remotion 4.0.550');
  });

  it('tells what was measured and what was not', () => {
    const text = read(SHOTS);
    expect(text).toMatch(/1 and 4 browser tabs/);
    expect(text).toMatch(/not (?:tested|rendered)/i);
  });

  it('is linked from the Skill and the composition page', () => {
    expectLink(`${REMOTION}/SKILL.md`, SHOTS);
    expectLink(`${REMOTION}/references/composition.md`, SHOTS);
  });
});

describe('one page of film lessons for every route', () => {
  it('is linked from the shared Skill and from all three routes', () => {
    for (const file of [
      `${SKILLS}/motion-design-direction/SKILL.md`,
      `${SKILLS}/external-skill-catalog/references/hyperframes.md`,
      `${SKILLS}/native-motion-production/references/protocol.md`,
      `${REMOTION}/references/composition.md`,
    ]) expectLink(file, LESSONS);
  });

  it('asks for a fresh process, because one process hides a cache filled by the first frame', () => {
    const text = read(LESSONS);
    expect(text).toMatch(/new process/i);
    expect(text).toMatch(/rounded/i);
    expect(text).toMatch(/1 and with 4 browser tabs/i);
  });

  it('asks for a check that the story is in the picture', () => {
    const text = read(LESSONS);
    expect(text).toMatch(/## The story in the picture/);
    for (const part of [/inside the picture on every frame/i, /one size/i, /from where/i]) {
      expect(text).toMatch(part);
    }
  });

  it('names the faults that clean technical checks let through', () => {
    const text = read(LESSONS);
    for (const part of [/beside a door/i, /faces the way it moves/i, /one shadow/i, /both feet off the ground/i, /approved drawing/i, /do not say that a film is good/i]) {
      expect(text).toMatch(part);
    }
  });

  it('warns that walking figures drawn in code are the weak point', () => {
    expect(read(LESSONS)).toMatch(/tell the lead before timing/i);
  });

  it('holds the general lessons', () => {
    const text = read(LESSONS);
    for (const part of [/from the time alone/i, /forward, backward and twice/i, /knees and elbows/i, /on every frame/i, /crowds/i, /zero length/i, /sound designer/i, /willReadFrequently/]) {
      expect(text).toMatch(part);
    }
    expect(text.trimEnd().split('\n').length).toBeLessThanOrEqual(50);
  });

  it('leaves only the HyperFrames facts in the HyperFrames card', () => {
    const card = read(`${SKILLS}/external-skill-catalog/references/hyperframes.md`);
    expect(card).not.toMatch(/knees/i);
    expect(card).not.toContain('willReadFrequently');
    expect(card).toContain('film_silent');
    expect(card).toContain('text-hidden');
  });
});

describe('film lessons from the lamp film', () => {
  it('keeps a drawn body whole and the captions with the voice', () => {
    const lessons = read(LESSONS);
    const bullet = (title: string): string => lessons.split('\n').filter(line => line.startsWith(`- **${title}`)).join('\n');
    const body = bullet('Build one shared body');
    for (const part of ['fixed length', 'every frame']) expect(body, part).toContain(part);
    const order = bullet('Move the weight in a real order');
    for (const part of ['elbow', 'pause', 'stays in its place', 'in front of the upper arm', 'full speed']) {
      expect(order, part).toContain(part);
    }
    const captions = bullet('A caption ends');
    expect(captions).toMatch(/voice really ends/);
    expect(captions).toMatch(/background changes/);
    expect(lessons).toMatch(/one viewer, one 18-second film, 2026-12-25/);
  });
});
