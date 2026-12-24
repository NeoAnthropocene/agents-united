// Plan 058, ADR 0105: music composed in code has one guide, and the lead, the sound designer and the triage lead to it.
import { describe, expect, it } from 'vitest';
import fs from 'fs-extra';

const read = (path: string) => fs.readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const GUIDE = 'registry/skills/audio-generation/references/coded-music.md';
const CLAUDE = 'registry/hosts/claude/agents';

describe('the guide', () => {
  it('names the library, both choices with their reasons, and says that neither sounds better by rule', () => {
    const page = read(GUIDE);
    expect(page).toContain('`owoevan/music-production`');
    for (const need of ['notes must stay changeable', 'hits must fall on exact moments', 'separate stems', 'somebody sings', 'real recording', 'finished as it is']) expect(page, need).toContain(need);
    expect(page).toMatch(/Name both to the user/);
    expect(page).toMatch(/Neither sounds better by rule/);
  });

  // The maintainer's verdicts of 2026-12-19: the orchestral piece has depth; songs and rhythm genres are not for code; the built-in synths alone sound like an 80s games console in every genre.
  it('sends songs and genres that live from a groove to a model, and says what code was judged good for', () => {
    const page = read(GUIDE);
    const model = /^\| A music model \| (.*) \|$/m.exec(page)?.[1] ?? '';
    for (const genre of ['hip hop', 'blues', 'pop', 'rock']) expect(model, genre).toContain(genre);
    expect(page).toMatch(/instrumental film score/);
    expect(page).toMatch(/one listener/);
  });

  it('keeps the built-in synths alone for 80s game music, in every genre', () => {
    const page = read(GUIDE);
    expect(page).toMatch(/The built-in synths alone sound like an 80s home computer or games console, whatever the genre/);
    expect(page).toMatch(/not as the cheap way to any other sound/);
    expect(page).toMatch(/\| 80s game music, chip sounds \| the built-in synths \|/);
  });

  it('gives the 80s sound a worked score that works from any project', () => {
    expect(read(GUIDE)).toContain('(../examples/eighties-game-music.py)');
    const score = read('registry/skills/audio-generation/examples/eighties-game-music.py');
    expect(score).toContain('sys.argv[1:4]');
    expect(score).not.toMatch(/[A-Za-z]:[\\/]|\/Users\/|\/home\//);
    expect(score).not.toMatch(/subprocess|urllib|requests|socket|eval\(|exec\(/);
  });

  it('lets the subject set the size of the cast, small or large', () => {
    const page = read(GUIDE);
    expect(page).toMatch(/a few players, a big scene may need many/);
    expect(page).not.toMatch(/smallest cast/i);
    expect(page).toMatch(/does not have to be strange/);
  });

  it('puts the lightest sound set first, with its size and what was not run, and asks before a download', () => {
    const page = read(GUIDE);
    expect(page.indexOf('built-in synths')).toBeLessThan(page.indexOf('full banks, named one by one'));
    expect(page).toMatch(/lists at v0\.16\.1/);
    expect(page).toMatch(/Surge XT and the lite copies were not run/);
    expect(page).toMatch(/user's yes/);
    expect(page).toMatch(/Never play a real instrument's part on a synth to save a download/);
  });

  // Live check of 2026-12-19: asked for "the total size", the agent gave the parts and no sum. A line to fill in replaces the rule.
  it.each([GUIDE, 'registry/skills/creative-direction/references/brief-lines.md', 'registry/agents/orchestrator-digital-agency.md'])('%s gives the download as a line to fill in, with the sum', page => {
    expect(read(page)).toContain('`Total download: __ MB = base __ + <set> __ + <set> __; smaller choice: __ MB`');
  });

  it('names the orchestration page for a large cast', () => {
    expect(read(GUIDE)).toMatch(/^\| A large cast \| `orchestration\.md` \|$/m);
  });

  // Plan 057 live runs, 2026-12-20, one listening model, one listen per film: a clip with one held tone was heard as a thriller, two films were cut off at the end.
  // Same wording as the check and the orders of the crew sheet (ADR 0106).
  it('refuses one held tone as the music, and lets the last note die away before the film ends', () => {
    const direction = read(GUIDE).split('## Decide, in the sound direction')[1].split('\n## ')[0];
    expect(direction).toMatch(/One held tone is not music and sounds like a threat/);
    expect(direction).toMatch(/a few notes or chords on an instrument/);
    expect(direction).toMatch(/It ends, it is not cut/);
    expect(direction).toMatch(/the last note has died away/);
  });

  it('keeps the plan honest and never calls a measurement good music', () => {
    const page = read(GUIDE);
    expect(page).toMatch(/Never take a promise out of the plan/);
    expect(page).toMatch(/no reason for a narrow volume range/);
    expect(page).toMatch(/do not show that the music is good/);
  });
});

// The maintainer's verdict of 2026-12-24 on one film with one piece of music: the version fitted to the film is usable for coded music.
describe('music for a finished film', () => {
  const section = () => read(GUIDE).split('\n## Music for a finished film\n')[1]?.split('\n## ')[0] ?? '';

  it('takes the cue points from the source of the film, and says what to do without it', () => {
    expect(section()).toMatch(/from the source of the film, not from the picture/);
    expect(section()).toMatch(/motion designer gives the cue list with the film/);
    expect(section()).toMatch(/Without the source/);
    expect(section()).toMatch(/less exact/);
  });

  it('marks each cue, keeps one high point, and ends on the end card at the exact length', () => {
    for (const mark of ['`hard`', '`change`', '`optional`']) expect(section(), mark).toContain(mark);
    expect(section()).toMatch(/One high point/);
    expect(section()).toMatch(/exact length of the film/);
    expect(section()).toMatch(/last chord starts with the end card and has faded before the film ends/);
  });

  it('measures the finished sound with the shipped script, one frame for hard accents, and does not call it listening', () => {
    expect(section()).toContain('scripts/measure-accents.mjs');
    expect(fs.existsSync('registry/skills/audio-generation/scripts/measure-accents.mjs')).toBe(true);
    expect(section()).toMatch(/one film frame/);
    expect(section()).toMatch(/not whether (it|the music) sounds good/);
  });

  it('says how little stands behind it', () => {
    expect(section()).toMatch(/one film and one piece of music/);
  });

  it.each([`${CLAUDE}/agency-sound-designer.md`, 'registry/agents/subagent-sound-designer.md', 'registry/skills/sound-design-direction/references/routes.md'])('%s leads to the section', page => {
    expect(read(page)).toContain('"Music for a finished film"');
  });

  it('both forms of a role say it in the same words', () => {
    const line = (file: string, start: string) => read(file).split('\n').find(text => text.includes(start));
    const sound = '"Music for a finished film"';
    expect(line(`${CLAUDE}/agency-sound-designer.md`, sound)).toBe(line('registry/agents/subagent-sound-designer.md', sound));
    const cue = 'the Motion event sidecar for picture-bound sound and for music written to the film (its cue list)';
    for (const role of [`${CLAUDE}/agency-motion-designer.md`, 'registry/agents/subagent-motion-designer.md']) expect(read(role), role).toContain(cue);
  });
});

describe('the ways to the guide', () => {
  it('the Skill and its pages name it, and the bundled bed is a scratch track', () => {
    const skill = read('registry/skills/audio-generation/SKILL.md');
    expect(skill).toContain('(references/coded-music.md)');
    expect(skill).not.toMatch(/for an original bed use `compose-bed\.mjs`/);
    expect(read('registry/skills/audio-generation/references/music-bed.md')).toContain('(coded-music.md)');
    expect(read('registry/skills/audio-generation/references/sources-and-routes.md')).toContain('(coded-music.md)');
    expect(read('registry/skills/sound-design-direction/references/routes.md')).toContain('(../../audio-generation/references/coded-music.md)');
  });

  it.each([`${CLAUDE}/agency-sound-designer.md`, 'registry/agents/subagent-sound-designer.md'])('%s sends composed music to it', role => {
    expect(read(role)).toContain('`references/coded-music.md`');
  });

  it('both leads hold the same fixed line, and the native template asks for it', () => {
    const native = read(`${CLAUDE}/orchestrator-digital-agency.md`);
    const line = /^Music: (First step,.*)$/m.exec(read('registry/skills/creative-direction/references/brief-lines.md'))?.[1] ?? '';
    for (const part of ['`audio-generation`', '`references/coded-music.md`', 'library pages', 'the scene that is the high point']) expect(line, part).toContain(part);
    expect(native).toMatch(/^Music: <only for the sound designer/m);
    expect(read('registry/agents/orchestrator-digital-agency.md')).toContain(line);
  });
});

describe('the catalog entry', () => {
  it('puts the lightest set before the full banks', () => {
    const { entries } = JSON.parse(read('registry/skills/external-skill-catalog/entries/sound.json'));
    const entry = entries.find((item: { id: string }) => item.id === 'owoevan/music-production');
    const banks = entry.needs.find((need: string) => need.startsWith('sound banks'));
    expect(banks).toMatch(/built-in synths need no extra bank/);
    expect(banks).toMatch(/audio-generation, references\/coded-music\.md/);
  });
});
