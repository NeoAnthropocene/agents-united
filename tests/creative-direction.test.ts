// ADR 0097: the user and lead choose what people see. Each maker decides how.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const SKILL = 'registry/skills/creative-direction';
const SCRIPT = path.join(ROOT, SKILL, 'scripts/offer-directions.mjs');

interface Card { id: string; name: string; family: string; idea: string; compose: string; suits: string; not: string; trap: string; film: string; shows: string }
interface Idea { picture: string }
interface Entry { piece: string; offers: { ideas: Idea[]; reason?: string }[]; pick?: Idea & { card?: string; wish?: string; by?: 'lead' } }
const index = (): { needs: { say: string; cards: string[] }[]; cards: Card[] } => JSON.parse(read(`${SKILL}/references/directions.json`)) as ReturnType<typeof index>;
const cards = (): Card[] => index().cards;
const pictures = [1, 2, 3].map((n) => `A lamp burns in window ${n}`);
const ideas = (...use: string[]): string[] => (use.length ? use : pictures).flatMap((p) => ['--idea', p]);

let project: string;
beforeEach(() => { project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'direction-'))); });
afterEach(() => { fs.rmSync(project, { recursive: true, force: true }); });
const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
const at = (cmd: string, piece: string, ...rest: string[]) => run(cmd, '--project', project, '--piece', piece, ...rest);
const offer = (piece: string, ...rest: string[]) => at('offer', piece, ...ideas(), ...rest);
const ledger = (): Entry[] => (JSON.parse(fs.readFileSync(path.join(project, 'media/direction/ledger.json'), 'utf8')) as { pieces: Entry[] }).pieces;

describe('the style index and its gallery', () => {
  it('has 30 styles in enough families, each with what it suits and what it does not', () => {
    const all = cards();
    expect(all).toHaveLength(30);
    expect(new Set(all.map((c) => c.id)).size).toBe(30);
    expect(new Set(all.map((c) => c.family)).size).toBeGreaterThanOrEqual(6);
    for (const c of all) {
      expect(c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      for (const k of ['name', 'idea', 'compose', 'suits', 'not', 'trap', 'film', 'shows'] as const) expect(c[k]?.length, `${c.id}.${k}`).toBeGreaterThan(5);
    }
  });
  it('lets the user start from what they want to say, and leads to every style', () => {
    const ids = cards().map((c) => c.id);
    const { needs } = index();
    for (const need of needs) {
      expect(need.cards.length, need.say).toBeGreaterThanOrEqual(2);
      for (const id of need.cards) expect(ids, need.say).toContain(id);
    }
    expect(new Set(needs.flatMap((n) => n.cards)).size).toBe(ids.length);
  });
  it('has one small picture and one drawing for every style, and no others', () => {
    const names = (dir: string, ext: string): string[] => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort();
    const ids = cards().map((c) => c.id).sort();
    expect(names(`${SKILL}/references/gallery`, '.webp')).toEqual(ids);
    expect(names('docs/assets/creative-direction', '.svg')).toEqual(ids);
    for (const id of ids) {
      const picture = fs.readFileSync(path.join(ROOT, SKILL, 'references/gallery', `${id}.webp`));
      expect(picture.toString('latin1', 8, 12), id).toBe('WEBP');
      expect(picture.length, id).toBeLessThan(60 * 1024);
      expect(read(`docs/assets/creative-direction/${id}.svg`), id).not.toMatch(/<script|<foreignObject|<image|\son\w+\s*=|href\s*=\s*["'](?!#)/i);
    }
  });
  it('the page is built from the index and shows every picture', () => {
    const check = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build-direction-gallery.mjs'), '--check'], { encoding: 'utf8' });
    expect(check.status, check.stderr).toBe(0);
    const page = read(`${SKILL}/references/gallery.md`);
    expect(page).not.toContain('three styles suggested');
    expect(page).toMatch(/lead.*picture idea[\s\S]*"No style"/);
    for (const c of cards()) expect(page.split(`src="gallery/${c.id}.webp"`), c.id).toHaveLength(3);
    const headings = [...page.matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-'));
    expect(new Set(headings).size).toBe(headings.length);
    const links = [...page.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(links).toHaveLength(30);
    const jumps = [...page.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]);
    expect(jumps.length).toBeGreaterThan(30);
    for (const link of [...links, ...jumps]) expect(headings).toContain(link);
    // GitHub shrinks the pictures of a table to 75 pixels on a phone (measured 2026-12-17); a run of pictures wraps instead.
    expect(page).not.toMatch(/^\|/m);
    // A jump to a heading inside a closed fold does not open it.
    expect(page.match(/<details>[\s\S]*?<\/details>/g)!.join('')).not.toMatch(/^#/m);
  });
});

describe('the script that checks the offer and records the choice', () => {
  it('prints only a heading and three numbered pictures and saves no style', () => {
    const r = offer('poster');
    expect(r.status, r.stderr).toBe(0);
    const [heading, ...lines] = r.stdout.trim().split('\n');
    expect(heading).toMatch(/user.*recommendation.*chooses one, changes one.*leaves it to the lead/);
    expect(r.stdout).not.toMatch(/style|gallery|example/i);
    expect(lines).toEqual(pictures.map((p, i) => `${i + 1}. ${p}.`));
    expect(fs.readFileSync(path.join(project, 'media/direction/ledger.json'), 'utf8')).toContain('creative-direction-ledger/3');
    expect(ledger()[0].offers[0].ideas).toEqual(pictures.map((p) => ({ picture: `${p}.` })));
    expect(ledger()[0].pick).toBeUndefined();
  });
  it('explains why the old form is refused', () => {
    const r = at('offer', 'poster', ...ideas('two-inks | one', 'two', 'three'));
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/a style is no longer part of an idea/i);
  });
  it.each(['kintsugi', 'solid-glass', 'draws-itself'])('says what "%s" is when picked as a style', (id) => {
    const r = at('pick', 'poster', '--picture', 'A lamp', '--card', id, '--by', 'user');
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(new RegExp(`"${id}" is a (look|movement), not a style`));
  });
  it('offers once, and once more with a reason', () => {
    offer('poster');
    const changed = ideas('one', 'two', 'three');
    const repeat = at('offer', 'poster', ...changed).stdout;
    expect(repeat).toContain('offered before');
    expect(repeat).toContain(pictures[0]);
    expect(ledger()[0].offers).toHaveLength(1);
    expect(at('offer', 'poster', ...changed, '--again', 'all too quiet').status).toBe(0);
    expect(ledger()[0].offers).toHaveLength(2);
    const third = offer('poster', '--again', 'again');
    expect(third.status).toBe(2);
    expect(third.stderr).toContain('own words');
    expect(at('pick', 'poster', '--choice', '1', '--by', 'user').stdout).toContain('Picture: one.');
  });
  it('routes the picture, words and two ways of making the piece, also on a repeat', () => {
    offer('poster');
    const r = at('pick', 'poster', '--choice', '2', '--by', 'user');
    expect(r.status, r.stderr).toBe(0);
    expect(ledger()[0].pick).toEqual({ picture: 'A lamp burns in window 2.', by: 'user' });
    const [all, words, motion, space] = r.stdout.trim().split('\n\n');
    expect(all).toMatch(/For every brief of the piece:\nPicture: A lamp burns in window 2\. The user chose this idea: keep what it shows\. Draw its one subject with care/);
    expect(r.stdout).not.toMatch(/Layout:|Direction:|not for the brief/);
    expect(words).toMatch(/^Only for the one who sets the words, when the piece has words:\nWords: .*two quick layouts.*not centred.*270 px.*one axis.*margin.*1\/20.*approved colours, in small details too.*warning.*270 px/);
    const command = `node "${SCRIPT.replaceAll('\\', '/')}" list --shelf`;
    expect(motion).toContain(`Only for a motion designer:\nMaking: before you build the timeline, run: ${command} movements.`);
    expect(motion).toContain('and its Sound line');
    expect(space).toContain(`Only for a 3D designer:\nMaking: before you build, run: ${command} spaces.`);
    expect(space).not.toContain('Sound');
    // The line carries the pointer because an agent file may not name the dormant catalog.
    expect(motion).toMatch(/MUST READ for a coded film: .*fall or collide.*`external-skill-catalog`.*`references\/film-libraries\.md`/);
    expect(space).not.toContain('external-skill-catalog');
    for (const line of [motion, space]) expect(line).toMatch(/show --card <id>.*open its picture.*Made like this.*It goes wrong as.*report.*If none fits/);
    expect(offer('poster').stdout).toContain(r.stdout.slice(r.stdout.indexOf('For every brief')));
  });
  it('passes the user’s style with its instructions and trap to everyone', () => {
    const card = cards()[0];
    const r = at('pick', 'poster', '--picture', 'A lamp', '--card', card.id, '--by', 'user');
    expect(r.stdout.split('\n\n')[0]).toContain(`\nDirection: build it as "${card.name}": ${card.compose} It goes wrong as: ${card.trap} The picture comes first`);
    expect(r.stdout).toContain('approved words, colours, fonts, picture idea and rights stay');
  });
  it('records an idea, a wish or a style that the user named instead', () => {
    const own = at('pick', 'banner', '--picture', 'The winter banner with tulips in place of snow', '--wish', 'like our winter banner', '--by', 'user');
    expect(own.status, own.stderr).toBe(0);
    expect(own.stdout).toContain('Direction: in the user\'s words: "like our winter banner".');
    offer('poster');
    const both = at('pick', 'poster', '--choice', '1', '--card', 'two-inks', '--wish', 'made of clay', '--by', 'user');
    expect(both.stdout).toMatch(/Direction: build it as .*It goes wrong as: .*in the user's words: "made of clay"/);
    expect(ledger()[1].pick).toEqual({ picture: 'A lamp burns in window 1.', card: 'two-inks', wish: 'made of clay', by: 'user' });
    expect(offer('poster').stdout).toContain(both.stdout);
    at('pick', 'poster', '--choice', '1', '--card', 'none', '--by', 'user');
    expect(ledger()[1].pick).toEqual({ picture: 'A lamp burns in window 1.', by: 'user' });
    const plain = at('pick', 'poster', '--choice', '3', '--picture', 'A lamp by the door', '--card', 'none', '--by', 'user').stdout;
    expect(plain).toContain('Picture: A lamp by the door.');
    expect(plain).not.toContain('Direction:');
  });
  it('never says that the user chose what the lead chose', () => {
    // Seen in five of five jobs, 2026-12-17: "You decide" became "The user chose this idea". With an optional --by it came back in two of seven.
    offer('poster');
    const r = at('pick', 'poster', '--choice', '1', '--by', 'lead');
    expect(r.status, r.stderr).toBe(0);
    expect(ledger()[0].pick).toEqual({ picture: 'A lamp burns in window 1.', by: 'lead' });
    expect(r.stdout).toContain('Picture: A lamp burns in window 1. The lead chose this idea:');
    expect(r.stdout).not.toContain('The user chose');
    const again = offer('poster').stdout;
    expect(again).toContain('This piece has its picture already.');
    expect(again).not.toMatch(/The user (chose|has answered)/);
    expect(at('pick', 'asked-nobody', '--picture', 'A lamp on a roof', '--by', 'lead').stdout).toContain('Words: ');
    at('pick', 'poster', '--choice', '2', '--by', 'user');
    expect(ledger()[0].pick).toHaveProperty('by', 'user');
    expect(run('none', '--project', project, '--piece', 'poster').status).toBe(2);
  });
  it('keeps the list short: one line for a style, and nothing of the looks and movements', () => {
    const { stdout } = run('list');
    expect(stdout.trim().split('\n')).toHaveLength(30);
    expect(stdout.length).toBeLessThan(6_500);
    expect(stdout).not.toMatch(/kintsugi|solid-glass|draws-itself/);
    expect(run('list', '--shelf', 'styles').stdout).toBe(stdout);
    expect(run('list', '--shelf', 'other').status).toBe(2);
    expect(run('show', '--card', 'neon-tubes').stdout).toContain(path.join('gallery', 'looks', 'neon-tubes.webp'));
    expect(run('show', '--card', cards()[0].id).stdout).toContain(cards()[0].idea);
    expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
  });
  it.each(['looks', 'spaces', 'movements'])('lists each entry on %s in one line', (shelf) => {
    const data = JSON.parse(read(`${SKILL}/references/shelves.json`)) as Record<string, Pick<Card, 'id' | 'idea' | 'suits' | 'not'>[]>;
    const r = run('list', '--shelf', shelf);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim().split('\n')).toEqual(data[shelf].map((c) => `${c.id}  ${c.idea} Suits: ${c.suits}. Less fit for: ${c.not}.`));
  });
  it('never removes the lock of another command, and names one that was left behind', () => {
    offer('poster');
    const lock = path.join(project, 'media/direction/ledger.lock');
    fs.writeFileSync(lock, '');
    const old = new Date(Date.now() - 5 * 60_000);
    fs.utimesSync(lock, old, old);
    const r = offer('next');
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('ledger.lock');
    expect(fs.existsSync(lock)).toBe(true);
    expect(ledger()).toHaveLength(1);
  });
  it('does not write a ledger that it would refuse to read', () => {
    const file = path.join(project, 'media/direction/ledger.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const pieces = Array.from({ length: 9000 }, (_, i) => ({ piece: `p${i}`, offers: [], pick: { wish: 'x', picture: 'y'.repeat(25) } }));
    const full = JSON.stringify({ schema: 'creative-direction-ledger/3', pieces });
    expect(full.length).toBeLessThan(1024 * 1024);
    expect(JSON.stringify({ pieces }, null, 2).length).toBeGreaterThan(1024 * 1024);
    fs.writeFileSync(file, full);
    expect(offer('new').status).toBe(2);
    expect(fs.readFileSync(file, 'utf8')).toBe(full);
  });
  it.each([
    ['no command', []],
    ['a relative project', ['offer', '--project', '.', '--piece', 'a', '@ideas']],
    ['a path as piece', ['offer', '--project', '@', '--piece', '../a', '@ideas']],
    ['two ideas', ['offer', '--project', '@', '--piece', 'a', ...ideas('one', 'two')]],
    ['four ideas', ['offer', '--project', '@', '--piece', 'a', '@ideas', '--idea', 'four']],
    ['an empty idea', ['offer', '--project', '@', '--piece', 'a', ...ideas('one', '  ', 'two')]],
    ['the same idea twice', ['offer', '--project', '@', '--piece', 'a', ...ideas('one', 'One.', 'two')]],
    ['an unknown style', ['pick', '--project', '@', '--piece', 'a', '--picture', 'one', '--card', 'no-such']],
    ['a choice that does not say who made it', ['pick', '--project', '@', '--piece', 'a', '--picture', 'x']],
    ['a choice by somebody else', ['pick', '--project', '@', '--piece', 'a', '--picture', 'x', '--by', 'client']],
    ['a choice out of an offer that was never made', ['pick', '--project', '@', '--piece', 'a', '--choice', '1']],
    ['a style without a picture', ['pick', '--project', '@', '--piece', 'a', '--card', 'two-inks']],
    ['an option as a value', ['pick', '--project', '@', '--piece', 'a', '--picture', '--wish']],
  ])('refuses %s with exit 2 and writes no ledger', (_n, args) => {
    const r = run(...(args as string[]).flatMap((a) => (a === '@' ? [project] : a === '@ideas' ? ideas() : [a])));
    expect(r.status).toBe(2);
    expect(r.stderr).not.toMatch(/\n\s+at /);
    expect(fs.existsSync(path.join(project, 'media/direction/ledger.json'))).toBe(false);
  });
  it('loses nothing when several commands write at the same moment', async () => {
    const start = (i: number): Promise<number | null> => new Promise((done) => {
      spawn(process.execPath, [SCRIPT, 'offer', '--project', project, '--piece', `p${i}`, ...ideas()]).on('close', done);
    });
    expect(await Promise.all(Array.from({ length: 8 }, (_, i) => start(i)))).toEqual(Array(8).fill(0));
    expect(ledger().map((e) => e.piece).sort()).toEqual(Array.from({ length: 8 }, (_, i) => `p${i}`));
    expect(fs.readdirSync(path.join(project, 'media/direction'))).toEqual(['ledger.json']);
  });
  it.each([
    ['broken JSON', '{oops'],
    ['the older format', JSON.stringify({ schema: 'creative-direction-ledger/1', pieces: [] })],
    ['a version two ledger', JSON.stringify({ schema: 'creative-direction-ledger/2', pieces: [] })],
    ['an empty pick', JSON.stringify({ schema: 'creative-direction-ledger/3', pieces: [{ piece: 'a', offers: [], pick: {} }] })],
    ['an unknown style', JSON.stringify({ schema: 'creative-direction-ledger/3', pieces: [{ piece: 'a', offers: [], pick: { picture: 'x', card: 'x' } }] })],
    ['an obsolete pick field', JSON.stringify({ schema: 'creative-direction-ledger/3', pieces: [{ piece: 'a', offers: [], pick: { picture: 'x', none: true } }] })],
    ['a style in an offer', JSON.stringify({ schema: 'creative-direction-ledger/3', pieces: [{ piece: 'a', offers: [{ ideas: [{ picture: 'x', card: 'two-inks' }, { picture: 'y' }, { picture: 'z' }] }] }] })],
  ])('keeps a ledger with %s and says so', (_n, content) => {
    const file = path.join(project, 'media/direction/ledger.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    const result = offer('b');
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(content === '{oops' ? 'not readable JSON' : 'another format or names an unknown style');
    expect(fs.readFileSync(file, 'utf8')).toBe(content);
  });
  it('does not write through a linked folder', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'outside-'));
    try {
      fs.symlinkSync(outside, path.join(project, 'media'), 'junction');
      expect(offer('a').status).toBe(2);
      expect(fs.readdirSync(outside)).toEqual([]);
    } finally { fs.rmSync(outside, { recursive: true, force: true }); }
  });
});

describe('the picture and the style reach the creatives through the brief', () => {
  const native = (): string => read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
  const canonical = (): string => read('registry/agents/orchestrator-digital-agency.md');
  it('the Claude lead asks before it spawns a creative, and the template has the lines, the picture first', () => {
    const t = native();
    const template = t.slice(t.indexOf('Every brief is self-contained:'), t.indexOf('**Team mode and relay mode.**'));
    expect(template).not.toContain('Layout:');
    expect(template).toMatch(/\nPicture: <for every piece that someone will see: the printed line, unchanged>\nWords: <only for the one who sets the words: the printed line, unchanged>\nMaking: <only for the motion or 3D designer: the printed line, unchanged>\nDirection: <only when printed: the printed line, unchanged>/);
    expect(template).toMatch(/\*\*Let the user choose the picture\.\*\*[^\n]*`creative-direction`[^\n]*`AskUserQuestion`/);
  });
  it('both leads start from the idea, ask one question, and always brief the picture', () => {
    for (const t of [native(), canonical()]) {
      // Seen in the third comparison, 2026-12-17: briefs with a style named no picture, and the maintainer preferred the others.
      expect(t).toMatch(/Let the user choose the picture\.[^\n]*before[^\n]*first[^\n]*creative[^\n]*`creative-direction`[^\n]*one question[^\n]*"You decide"/i);
      expect(t).toMatch(/The picture goes into every brief of the piece, also when nobody was asked/);
      expect(t).toContain('each printed line word for word into the briefs it names, and nothing else from the Skill');
      // Seen live, 2026-12-15: a lead that was allowed to ask skipped the question "since you asked for low effort".
      expect(t).toMatch(/a low effort, an accepted plan[^\n]{0,60}is no reason to skip it; only the user's word not to ask is/);
      expect(t).toMatch(/approved words, colours, fonts, picture idea and rights always win/);
      expect(t).toMatch(/send the piece back once, with the most serious fault of the picture, before you report\. Report what is still weak after that/i);
      expect(t).toMatch(/`--by lead`/);
      expect(t).not.toMatch(/offers? two looks|two movements/);
    }
  });
  it('the lead orders an expected asset instead of suggesting it (seen live, 2026-12-15)', () => {
    expect(native()).toMatch(/\*\*An asset on this line is ordered, not suggested\*\*[^\n]*In relay mode order it from its owner first/);
    expect(canonical()).toMatch(/as an order and never as a suggestion; when the maker cannot reach the owner directly, order the asset first/);
  });
  it.each(['marketing-creative-designer', 'motion-designer', 'sound-designer', '3d-designer'])('%s starts from the picture, builds on the style, and works from the brief without them', (role) => {
    const n = role === 'marketing-creative-designer' ? 'creative-designer' : role;
    for (const f of [`registry/agents/subagent-${role}.md`, `registry/hosts/claude/agents/agency-${n}.md`]) {
      expect(read(f), f).toMatch(/\*\*Direction first\.\*\*[^\n]*`Picture` line[^\n]*what people must see[^\n]*`Direction` line[^\n]*never replaces the picture[^\n]*Without these lines design from the brief as usual/);
      if (n === 'creative-designer') expect(read(f), f).toMatch(/Direction first\.[^\n]*piece has words[^\n]*`Words`/);
      if (n === 'motion-designer' || n === '3d-designer') expect(read(f), f).toMatch(/Direction first\.[^\n]*`Making`[^\n]*before building/);
      expect(read(f), f).not.toContain('`creative-direction`');
    }
  });
  it('a creative reads its inputs first, then the line, then the steps', () => {
    const t = read('registry/agents/subagent-marketing-creative-designer.md');
    expect(t.indexOf('**Direction first.**')).toBeGreaterThan(0);
    expect(t.indexOf('**Direction first.**')).toBeLessThan(t.indexOf('### Phase 1'));
    for (const n of ['creative', 'motion', 'sound']) {
      const r = read(`registry/hosts/claude/agents/agency-${n}-designer.md`);
      const how = r.slice(r.indexOf('\n## How to work\n'));
      expect(how.indexOf('**Direction first.**'), n).toBeGreaterThan(how.indexOf('**Inputs first.**'));
      expect(how.indexOf('**Direction first.**'), n).toBeLessThan(how.indexOf('\n1. '));
    }
  });
  it('the Skill stays short and tests the picture before the offer', () => {
    const t = read('registry/skills/creative-direction/SKILL.md');
    expect(t).toMatch(/One main subject/);
    expect(t).toMatch(/hands, faces, crowds and heaps/);
    expect(t.split('\n---\n')[1].length).toBeLessThan(6_000);
    expect(t).toContain('Two ideas alike? Run `list`');
    expect(t).toMatch(/nobody can be asked[^\n]*`--by lead`/i);
    expect(t).not.toMatch(/--idea "[^"]*\||Layout:|each with an example style/);
    expect(t).toMatch(/A number in the words/);
  });
  it('ships with the lead that uses it', () => {
    const { bundles } = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills: string[] }> };
    for (const name of ['digital-agency', 'full']) expect(bundles[name].skills, name).toContain('creative-direction');
  });
});
