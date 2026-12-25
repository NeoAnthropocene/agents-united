import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ADR 0116: fframes is offered for one case only, many versions of one film. Offline: repository files only.
 * The helper script has its own suite in fframes-helper.test.ts.
 */

const ROOT = path.resolve(__dirname, '..');
const CATALOG = 'registry/skills/external-skill-catalog';
const PAGE = `${CATALOG}/references/fframes.md`;
const SERIES = 'registry/skills/creative-tech-triage/references/film-series.md';
const COMMIT = '7182563714adf1390bb7a23a34c714c3c6509b94';

const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');

/** The one wording of the rule. Every place a role reads must hold it word for word. */
const RULE = '**Many versions of one film** (about ten or more, such as one per product, language or name, drawn in shapes and words): fframes is a second choice beside HyperFrames. The lead asks the question in `references/film-series.md` of `creative-tech-triage` word for word. HyperFrames stays first for everything else. If the user asks for fframes by name, it is their choice, with the same limits told. Install nothing before the yes.';

const PLACES = [
  'registry/agents/orchestrator-digital-agency.md',
  'registry/agents/orchestrator-marketing.md',
  'registry/hosts/claude/agents/orchestrator-marketing.md',
  'registry/skills/workflow-agency-motion-production/references/lead-production.md',
  'registry/agents/subagent-motion-designer.md',
  'registry/hosts/claude/agents/agency-motion-designer.md',
  SERIES,
];

/** How a lead finds out that a job is a series: the number is reached by multiplying. */
const COUNT = 'Count the films before you plan: messages x languages x formats, because each one is its own file. Real names and customer data stay on this computer; try the film with made-up names first.';
/** Every place where a lead reads the rule before it plans. */
const LEAD_PLACES = [
  'registry/agents/orchestrator-digital-agency.md',
  'registry/agents/orchestrator-marketing.md',
  'registry/hosts/claude/agents/orchestrator-marketing.md',
  'registry/skills/workflow-agency-motion-production/references/lead-production.md',
  SERIES,
];
/** A lead whose team makes no film names the bundle that does. In `full` the designer is installed, but the team guard stops these leads from starting it. */
const FILM_ELSEWHERE = '**A film or an animated clip, one or many,** is made by the team of `orchestrator-marketing` with the bundle `marketing-media-production`. This team makes none and starts no motion designer, also when one is installed, and the short path does not change that. Say so before any plan, recommend these two commands and let the user decide: `agents add marketing-media-production`, then `agents start marketing-media-production`.';
const LEADS_WITHOUT_FILM = ['business', 'design', 'engineering', 'research'];

interface PinRow {
  id: string;
  kind: string;
  status: string;
  notes?: string;
  pin: { commit?: string; publishedAt?: string };
  policy: Record<string, unknown>;
  usedBy: { path: string; match: string }[];
}

describe('fframes: one case, one wording', () => {
  it('holds the same rule word for word in every place a role reads it', () => {
    for (const file of PLACES) expect(read(file).split(RULE).length, file).toBe(2);
  });

  it('makes each lead count the films, in the same words', () => {
    for (const file of LEAD_PLACES) expect(read(file).split(COUNT).length, file).toBe(2);
  });

  it('gives the marketing lead on Claude the path of the question, also for a film alone', () => {
    const text = read('registry/hosts/claude/agents/orchestrator-marketing.md');
    expect(text).toContain('.claude/skills/creative-tech-triage/references/film-series.md');
    expect(text).toMatch(/also when a film is the only piece/);
  });

  it('lets a lead without a film role name the bundle and the lead to start', () => {
    for (const lead of LEADS_WITHOUT_FILM) {
      for (const folder of ['registry/agents', 'registry/hosts/claude/agents']) {
        const file = `${folder}/orchestrator-${lead}.md`;
        expect(read(file).split(FILM_ELSEWHERE).length, file).toBe(2);
      }
    }
    for (const file of ['registry/agents/orchestrator-universal.md', 'registry/hosts/claude/agents/orchestrator-universal.md']) {
      const films = read(file).split('\n').filter(line => /^\| .*(films|clips)/.test(line));
      expect(films.length, file).toBe(1);
      expect(films[0], file).toContain('| `marketing-media-production` | `agents add marketing-media-production` |');
    }
  });

  it('brings the number of films up where a series starts', () => {
    expect(read('registry/skills/ad-creative-design/SKILL.md')).toContain('messages x languages x formats');
    expect(read('registry/skills/ad-creative-design/SKILL.md').length).toBeLessThanOrEqual(6000);
    const crew = read('registry/skills/workflow-creative-production/SKILL.md');
    expect(crew).toContain('messages x languages x formats');
    expect(crew).toContain('references/film-series.md');
  });

  it('is in the catalogue for both bundles that have the motion designer', () => {
    const { entries } = JSON.parse(read(`${CATALOG}/entries/video.json`)) as { entries: Array<{ id: string; bundles: string[] }> };
    for (const id of ['hyperframes/hyperframes', 'hyperframes/hyperframes-cli', 'fframes/fframes-video']) {
      expect(entries.find(entry => entry.id === id)!.bundles, id).toEqual(['digital-agency', 'marketing-media-production']);
    }
    const section = read(`${CATALOG}/references/picking.md`).split('## `marketing-media-production`')[1]?.split('\n## ')[0] ?? '';
    expect(section).toContain('hyperframes/hyperframes');
    expect(section).toContain('fframes/fframes-video');
  });

  it('is never offered on the A to D card, which appears for every film', () => {
    expect(read('registry/skills/creative-tech-triage/references/stacks/video.json')).not.toMatch(/fframes/i);
    expect(read(`${CATALOG}/references/hyperframes.md`)).toContain('[fframes.md](fframes.md)');
  });

  it('names the cases nobody has measured as untested and proposes none of them', () => {
    for (const file of [PAGE, SERIES]) {
      const text = read(file);
      expect(text, file).toMatch(/not tested|untested/i);
      for (const word of ['over 60 seconds', 'cut to sound', 'Rust project', 'captions', 'footage', '3D']) expect(text, `${file}: ${word}`).toContain(word);
    }
  });

  it('gives the steps for a list, three formats, sound and a report clip', () => {
    const page = read(PAGE);
    for (const part of ['rows --project', 'CSV UTF-8', '"16:9"', '"9:16"', '"1:1"', '-c:v copy', 'AnimateRuntimeInput', 'f64', 'GB of memory']) expect(page, part).toContain(part);
    expect(read(`${CATALOG}/templates/fframes/vars.json`)).toContain('"format"');
  });

  it('says what the shader test supports and no more', () => {
    const page = read(PAGE);
    for (const part of ['compile_shader', '2 of 10', '0 of 5', 'loop or a picture', 'clips/', 'uint', 'dFdx', 'look at a still']) expect(page, part).toContain(part);
    expect(read(SERIES)).toContain('A shader background alone is no reason for fframes');
    expect(read(`${CATALOG}/references/picking.md`)).toMatch(/glsl-studies\/study-video.*fframes\.md/);
    const { entries } = JSON.parse(read(`${CATALOG}/entries/video.json`)) as { entries: Array<{ id: string; useWhen: string }> };
    for (const id of ['glsl-studies/study-video', 'shader-skills/shader-art-coding-video']) {
      const { useWhen } = entries.find(entry => entry.id === id)!;
      expect(useWhen, id).toContain('A shader alone is no reason to choose fframes');
      expect(useWhen, id).toContain('references/fframes.md');
    }
  });

  it('no agent file names the catalog', () => {
    for (const file of PLACES.filter(place => place.startsWith('registry/agents') || place.startsWith('registry/hosts'))) {
      expect(read(file), file).not.toContain('external-skill-catalog');
    }
  });
});

describe('the question before any install', () => {
  const text = read(SERIES);

  it('says what, how large, how long, why, and offers HyperFrames as the No', () => {
    for (const part of ['Rust', 'FFmpeg', 'libclang', 'Skia', '300 MB', '3 GB', 'a few minutes', 'about nine times', '16 seconds', '149 seconds', 'in this project folder only', 'MIT']) {
      expect(text, part).toContain(part);
    }
    expect(text).toMatch(/- \*\*Yes, set up fframes\*\*/);
    expect(text).toMatch(/- \*\*No, use HyperFrames\*\*/);
  });

  it('names what the computer needs before the question is asked', () => {
    for (const part of ['Windows', 'graphics card', 'Microsoft C++ build tools', 'plan --project']) expect(text, part).toContain(part);
  });

  it('is reached from the pages that name renderers, without touching the full SKILL.md', () => {
    expect(read('registry/skills/creative-tech-triage/references/asking.md')).toContain('(film-series.md)');
    expect(read('registry/skills/creative-tech-triage/references/video.md')).toContain('(film-series.md)');
    expect(read('registry/skills/creative-tech-triage/SKILL.md').length).toBeLessThanOrEqual(6000);
  });
});

describe('the catalog entry and its pins', () => {
  const page = read(PAGE);
  const entry = (JSON.parse(read(`${CATALOG}/entries/video.json`)) as { entries: Array<Record<string, unknown>> }).entries.find(item => item.id === 'fframes/fframes-video');
  const source = (JSON.parse(read(`${CATALOG}/sources.json`)) as { sources: Record<string, { repo: string; commit: string; licence: string }> }).sources.fframes;
  const row = (JSON.parse(read('registry/tested-pins.json')) as { entries: PinRow[] }).entries.find(item => item.id === 'fframes');

  it('fetches the maker Skill at the commit of v1.5.0', () => {
    expect(source?.repo).toBe('dmtrKovalenko/fframes');
    expect(source?.commit).toBe(COMMIT);
    expect(source?.licence).toBe('MIT');
    expect(entry?.option).toBe('C');
    expect(entry?.path).toBe('skills/fframes-video');
    expect(entry?.useWhen).toMatch(/many versions of one film/i);
    expect(entry?.notFor).toMatch(/sections 1 and 2/i);
  });

  it('has a current row that names every file the build uses, and keeps the validator as it is', () => {
    expect(row?.kind).toBe('git-commit');
    expect(row?.status).toBe('current');
    expect(row?.pin).toEqual({ commit: COMMIT, publishedAt: '2026-12-16' });
    expect(row?.policy).not.toHaveProperty('ageLifted');
    expect([...new Set(row?.usedBy.map(use => use.path))]).toEqual([`${CATALOG}/sources.json`, `${CATALOG}/assets/fframes/downloads.json`]);
    expect(row?.notes).toContain('ADR 0116');
  });

  it('gives our own steps and none of the maker’s installers', () => {
    for (const command of ['plan', 'setup', 'new', 'build', 'render']) expect(page, command).toMatch(new RegExp(`fframes\\.mjs"? ${command} `));
    expect(page).not.toMatch(/curl|winget|rustup update|cargo install|--git\b|\/main\//);
    expect(page).toContain('Do not follow sections 1 and 2');
    expect(page).toContain('YuvMatrix::Bt709');
    expect(page).toMatch(/only media the user trusts/i);
  });

  it('is linked from the picking page and SKILL.md stays small', () => {
    expect(read(`${CATALOG}/references/picking.md`)).toContain('fframes/fframes-video');
    expect(read(`${CATALOG}/references/sources.md`)).toContain(COMMIT);
    expect(read(`${CATALOG}/SKILL.md`).length).toBeLessThanOrEqual(5700);
  });
});

describe('ADR 0116', () => {
  const adr = read('docs/adr/0116-fframes-as-an-external-film-library.md');

  it('is accepted with the measured figures, the lift of the age and the limits', () => {
    expect(adr).toMatch(/\*\*Status\*\*: Accepted, 2026-12-25/);
    for (const part of ['149.2', '16.4', 'Bypass minimum age for these libraries waits on your list.', 'One Windows PC', 'silent', 'two writers', '1,361', 'LLVM was not needed', '44.5', '2 of 10', '181.2', '22.8']) expect(adr, part).toContain(part);
  });
});
