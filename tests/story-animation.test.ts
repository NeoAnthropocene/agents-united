import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { checkSkillLayout, supportingText } from './helpers/skill-layout.ts';
import { validateRewrittenSkill } from './helpers/skill-contract.ts';

/**
 * The Skill `story-animation`: short animated stories with local models or with code. It is our own text under Apache-2.0.
 * These tests pin what a reader relies on: one page for each style with the same parts, a licence line beside each picture,
 * the facts about who may use which video model, and that nothing of a hosted service is needed.
 */

const SKILLS = path.resolve('registry/skills');
const DIR = path.join(SKILLS, 'story-animation');
const STYLES = path.join(DIR, 'references', 'styles');
const read = (...parts: string[]): string => fs.readFileSync(path.join(DIR, ...parts), 'utf8').replace(/\r\n/g, '\n');
const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
const stylePages = (): string[] => fs.readdirSync(STYLES).filter(file => file.endsWith('.md') && file !== 'index.md');

const STYLE_HEADINGS = ['## The look, to paste into every prompt', '## Figures', '## Light and camera', '## Keep the same in every shot', '## Character prompt', '## Place prompt', '## It goes wrong as', '## In code', '## Pictures'];
/** The words of one section of a page, without its heading. */
const section = (text: string, heading: string): string => text.split(`${heading}\n`)[1]?.split(/^## /m)[0]?.trim() ?? '';
const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

describe('story-animation: the Skill', () => {
  it('follows the layout and the contract of our own Skills', () => {
    expect(checkSkillLayout(SKILLS, 'story-animation')).toEqual([]);
    expect(validateRewrittenSkill('story-animation', read('SKILL.md'), supportingText(DIR))).toEqual([]);
  });

  it('is under Apache-2.0 and carries the whole licence', () => {
    const front = YAML.parse(read('SKILL.md').match(/^---\n([\s\S]*?)\n---/)![1]!) as { metadata: { license: string; source?: string } };
    expect(front.metadata.license).toBe('Apache-2.0');
    expect(front.metadata.source).toBeUndefined();
    const licence = read('LICENSE');
    expect(licence).toContain('Version 2.0, January 2004');
    expect(licence).toContain('END OF TERMS AND CONDITIONS');
    expect(licence).toContain('9. Accepting Warranty or Additional Liability');
  });

  it('works alone, and takes the crew sheet when there is one', () => {
    const text = read('SKILL.md');
    expect(text).toContain('media/crew.json');
    expect(text).toMatch(/without (a|the) crew sheet/i);
  });

  it('needs no hosted service and names none', () => {
    for (const file of walk(DIR).filter(name => /\.(md|json)$/.test(name))) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/open ?art\b|seedream|nano banana|happy ?wan|seedance|kling|\bcredits? cost/i);
      expect(text, file).not.toMatch(/[A-Z]:[\\/]|\/Users\/|\/home\//);
    }
  });

  it('says where MiniMax H3 is not licensed and what to take there', () => {
    const film = read('references', 'film.md');
    for (const place of ['EU', 'UK', 'South Korea', 'USA']) expect(film).toContain(place);
    expect(film).toContain('LTX 2.5');
  });

  it('keeps the two lessons that earlier films paid for', () => {
    const pictures = read('references', 'pictures.md');
    expect(pictures).toMatch(/whole body/i);
    expect(pictures).toMatch(/before (any|a|the first) clip/i);
    expect(read('references', 'code.md')).toMatch(/walk/i);
  });

  it('stops for a yes to the pictures, and lets the user waive that stop in writing', () => {
    for (const parts of [['SKILL.md'], ['references', 'pictures.md'], ['assets', 'story-sheet.md'], ['evals', 'evals.json']]) expect(read(...parts), parts.join('/')).toMatch(/waive/i);
    // The waiver is for the pictures only: the pictures are still shown, and a licence or a download still needs its own answer.
    expect(read('references', 'pictures.md')).toMatch(/waive[\s\S]*show[\s\S]*licence/i);
  });

  it('gives one unbroken action one take from the first picture only', () => {
    const film = read('references', 'film.md');
    expect(film).toMatch(/unbroken action/i);
    expect(film).toMatch(/first picture only/i);
    expect(film).not.toMatch(/not settled|still open/i);
    expect(read('SKILL.md')).toMatch(/unbroken action/i);
    expect(read('SKILL.md')).not.toMatch(/one long take of 15 seconds/i);
  });

  it('says what a first film run needs and the pages had left out', () => {
    const film = read('references', 'film.md');
    // The small test has a size, a length and a call, and says what to do when ComfyUI is not there.
    expect(section(film, '## Small first')).toMatch(/0\.4 megapixels[\s\S]*5 seconds[\s\S]*run-template\.mjs run/);
    expect(film).toMatch(/ComfyUI does not answer[\s\S]*do not start or stop it/i);
    // A held pair as one take only when both pictures share camera, place and sizes.
    expect(section(film, '## A held pair')).toMatch(/same camera, place and sizes[\s\S]*melts/i);
    // Each clip: a frame sheet, the stretch that holds, and its own sound measured.
    expect(film).toMatch(/four frames a second[\s\S]*from which second/i);
    expect(film).toMatch(/own sound[\s\S]*measure/i);
    expect(film).toMatch(/three takes of the music/i);
    // A whole film is too large for the enlarger on a 16 GB card: one kept piece at a time.
    expect(section(film, '## Small first')).toMatch(/each kept piece on its own[\s\S]*split_latent/i);
    // The picture of a shot is its first frame, and sizes are measured in every picture.
    const pictures = read('references', 'pictures.md');
    expect(pictures).toMatch(/first frame of its shot/i);
    expect(section(pictures, '## 5. The yes')).toMatch(/measure/i);
  });

  it('keeps what the film run of the worked example taught', () => {
    const film = read('references', 'film.md');
    const pictures = read('references', 'pictures.md');
    // The two pictures of a held pair are laid over each other before any clip.
    expect(section(pictures, '## 5. The yes')).toMatch(/held pair[\s\S]*over each other/i);
    // A small repair of a flat look is painted: clone the ground, cut a new piece.
    expect(pictures).toMatch(/paint the repair[\s\S]*new piece/i);
    // A faster enlarger: read the licence of its model first.
    expect(film).toMatch(/faster enlarger[\s\S]*personal work only/i);
    // While ComfyUI is away, do the work that needs no card.
    expect(film).toMatch(/needs no card/i);
    // LTX 2.5 against H3 on paper figures, with how sure.
    expect(film).toMatch(/LTX 2\.5 is faster[\s\S]*smeared[\s\S]*How sure/i);
    // A clip changes only what its words ask to change.
    expect(film).toMatch(/changes only what the words ask/i);
    // The example tells the film: card minutes, what worked, what failed, faults, and the sound nobody heard.
    const example = section(read('examples', 'the-warm-light.md'), '## The film');
    for (const word of ['card', 'melted', 'smeared', 'shot 6', 'shot 7', 'listened']) expect(example, word).toMatch(new RegExp(word, 'i'));
  });

  it('teaches light, depth, camera and composition, since correct pictures in even light look weak', () => {
    const part = section(read('references', 'pictures.md'), '## 3. Direct it like a film frame');
    expect(part).toMatch(/take the light sentence out of the look/i);
    expect(read('assets', 'story-sheet.md')).toMatch(/Camera and light/);
    for (const word of ['light', 'near', 'far', 'camera', 'dark', 'accent', 'brows', 'middle']) expect(part, word).toMatch(new RegExp(word, 'i'));
    for (const file of stylePages()) expect(words(section(read('references', 'styles', file), '## Light and camera')), file).toBeGreaterThanOrEqual(30);
  });

  it('gives rules and how sure they are, not the history of who tried what', () => {
    for (const file of walk(DIR).filter(name => name.endsWith('.md'))) {
      expect(fs.readFileSync(file, 'utf8'), file).not.toMatch(/\bour (team|runs?|trial|first|one trial|four|eyes)\b|\bwe (tried|saw|made|ran|had)\b|maintainer|not observed/i);
    }
  });

  it('has a story sheet with who is there, who is not, and what changes', () => {
    const sheet = read('assets', 'story-sheet.md');
    for (const part of ['Turn', 'In the shot', 'Not in the shot', 'What changes']) expect(sheet).toContain(part);
  });

  it('has a worked example whose shots follow each other without a gap', () => {
    const rows = [...read('examples', 'the-warm-light.md').matchAll(/^\| (\d+) \| ([\d.]+) to ([\d.]+) \|/gm)].map(row => [Number(row[1]), Number(row[2]), Number(row[3])] as const);
    expect(rows.map(row => row[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(rows[0]![1]).toBe(0);
    for (let i = 1; i < rows.length; i += 1) expect(rows[i]![1]).toBe(rows[i - 1]![2]);
    expect(rows.at(-1)![2]).toBe(12);
  });
});

describe('story-animation: the styles', () => {
  it('starts with six styles of different kinds, each with the same parts', () => {
    expect(stylePages().length).toBeGreaterThanOrEqual(6);
    for (const file of stylePages()) {
      const text = read('references', 'styles', file);
      for (const heading of STYLE_HEADINGS) expect(text, `${file}: ${heading}`).toContain(`${heading}\n`);
      expect(text.split('\n').length, file).toBeLessThanOrEqual(60);
      expect(words(section(text, STYLE_HEADINGS[0]!)), file).toBeGreaterThanOrEqual(60);
      expect(words(section(text, '## Character prompt')), file).toBeGreaterThanOrEqual(80);
      expect(words(section(text, '## Place prompt')), file).toBeGreaterThanOrEqual(50);
    }
  });

  it('gives no two styles the same look, character or place', () => {
    for (const heading of [STYLE_HEADINGS[0]!, '## Character prompt', '## Place prompt']) {
      const texts = stylePages().map(file => section(read('references', 'styles', file), heading));
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('keeps body proportions out of the look, which is pasted for candles and kettles too', () => {
    for (const file of stylePages()) {
      const text = read('references', 'styles', file);
      expect(section(text, STYLE_HEADINGS[0]!), file).not.toMatch(/heads tall|\blimbs?\b|\bbodies are\b/i);
      expect(section(text, '## Figures'), file).toMatch(/heads tall/);
    }
    expect(read('references', 'styles', 'index.md')).toMatch(/arms and legs/);
  });

  it('keeps out of the prompts the words that drew a thing nobody wanted', () => {
    for (const file of stylePages()) {
      const text = read('references', 'styles', file);
      const look = section(text, STYLE_HEADINGS[0]!);
      for (const part of [look, section(text, '## Character prompt'), section(text, '## Place prompt')]) expect(part, file).not.toMatch(/\blamps?\b/i);
      // The look is pasted into the empty place too: a word for a face puts a face there.
      expect(look, file).not.toMatch(/\b(faces?|eyes?|nose|mouth)\b/i);
    }
  });

  it('asks for nobody else\'s style', () => {
    for (const file of stylePages()) expect(read('references', 'styles', file), file).not.toMatch(/in the style of|\b(disney|pixar|ghibli|aardman|laika|lego|nintendo)\b/i);
  });

  it('names the model, its licence and the date beside each picture, or says that there is none yet', () => {
    for (const file of stylePages()) {
      const text = read('references', 'styles', file);
      const part = section(text, '## Pictures');
      const pictures = [...text.matchAll(/!\[[^\]]+\]\(([^)]+\.webp)\)/g)].map(match => match[1]!);
      if (pictures.length === 0) {
        expect(part, file).toContain('Not made yet');
      } else {
        expect(part, file).toMatch(/Model: .+\. Licence: (Apache-2\.0|MIT|Ideogram 4\.6 Non-Commercial Model Agreement|FLUX Kommunity License v1\.0)\b.*\d{4}-\d{2}-\d{2}/);
        // A picture from a model under other terms is not ours to give away: say so, and pass its limits on.
        if (/Licence: (Ideogram|FLUX)/.test(part)) {
          expect(part, file).toMatch(/not under the Skill's Apache-2\.0 licence/);
          expect(part, file).toMatch(/US\$[\d,]+ yearly revenue/);
          expect(part, file).toMatch(/train (a competing model|or improve a model)/);
        }
        for (const picture of pictures) expect(fs.statSync(path.join(STYLES, picture)).size, picture).toBeLessThanOrEqual(80_000);
      }
    }
  });
  it('names in the index every look whose pictures are outside the Skill\'s licence', () => {
    const index = read('references', 'styles', 'index.md');
    for (const file of stylePages()) {
      const licence = /Licence: (Ideogram|FLUX)/.exec(section(read('references', 'styles', file), '## Pictures'))?.[1];
      if (!licence) continue;
      const model = licence === 'FLUX' ? 'FLUX 3 klein' : 'Ideogram 4.6';
      const line = index.split('\n').find(row => row.includes(`(${file})`) && row.includes(model));
      expect(line, `${file}: the index names it with ${model}`).toBeDefined();
    }
  });
  it('makes pixel pictures sharp: a small base, a fixed palette, a whole-number enlargement and a test', () => {
    const code = section(read('references', 'styles', 'pixel-picture.md'), '## In code');
    expect(code).toMatch(/fixed palette of 16 to 24 colours/);
    expect(code).toMatch(/whole number/);
    expect(code).toMatch(/nearest neighbour only/);
    expect(code).toMatch(/without loss/);
    expect(code).toMatch(/test of sharp: every block of that size is exactly one colour/);
  });
});

describe('how the agency reaches it', () => {
  const lead = (file: string): string => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const NATIVE = 'registry/hosts/claude/agents/orchestrator-digital-agency.md';
  const CANONICAL = 'registry/agents/orchestrator-digital-agency.md';

  it('the crew Workflow sends a short animated story to it, and it fills the crew sheet when there is one', () => {
    const crew = lead('registry/skills/workflow-creative-production/SKILL.md');
    expect(crew).toMatch(/short animated story with characters[^.]*the Skill `story-animation`/);
    expect(read('SKILL.md')).toContain('`media/crew.json`');
  });

  it('is in the digital-agency Bundle and in the full Bundle', () => {
    const { bundles } = JSON.parse(fs.readFileSync('registry/bundles.json', 'utf8')) as { bundles: Record<string, { skills?: string[] }> };
    for (const name of ['digital-agency', 'full']) expect(bundles[name]?.skills, name).toContain('story-animation');
  });

  it('both leads hold the same fixed line, and the native template asks for it', () => {
    const native = lead(NATIVE);
    const line = /^Story animation: (First step,.*)$/m.exec(read('..', 'creative-direction', 'references', 'brief-lines.md'))?.[1] ?? '';
    for (const part of ['`story-animation`', '`references/styles/index.md`', 'story sheet', 'before any clip', 'model and licence of each picture']) expect(line, part).toContain(part);
    expect(native).toMatch(/^Story animation: <only for each creative who makes a part of a short animated story/m);
    expect(lead(CANONICAL)).toContain(`> Story animation: ${line}`);
  });

  it('names every look whose pictures are outside the Skill licence in the page and in the index', () => {
    const index = read('references', 'styles', 'index.md');
    for (const file of stylePages()) {
      const pictures = section(read('references', 'styles', file), '## Pictures');
      const other = /Licence: (Ideogram 4\.6|FLUX)/.exec(pictures)?.[1];
      if (!other) continue;
      expect(pictures, file).toContain("not under the Skill's Apache-2.0 licence");
      expect(index, file).toContain(`(${file})`);
    }
  });
});
