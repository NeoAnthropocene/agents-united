// ADR 0095 and ADR 0097: the user chooses one of three picture ideas, each with the style that serves it. The script checks the
// three and records the choice; the picture goes into every creative's brief, the style only when there is one.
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
interface Idea { picture: string; card?: string }
interface Entry { piece: string; offers: { ideas: Idea[]; reason?: string }[]; pick?: { picture?: string; card?: string; wish?: string; none?: true } }
const index = (): { needs: { say: string; cards: string[] }[]; cards: Card[] } => JSON.parse(read(`${SKILL}/references/directions.json`)) as ReturnType<typeof index>;
const cards = (): Card[] => index().cards;
/** One style from each of the first four families. */
const styles = (): string[] => [...new Set(cards().map((c) => c.family))].slice(0, 4).map((f) => cards().find((c) => c.family === f)!.id);
const ideas = (...use: string[]): string[] => (use.length > 0 ? use : styles().slice(0, 3)).flatMap((id, i) => ['--idea', `${id} | A lamp burns in window ${i + 1}`]);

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
  it('prints three ideas, each with its style, what that style is not for, and its picture', () => {
    const r = offer('poster');
    expect(r.status, r.stderr).toBe(0);
    styles().slice(0, 3).forEach((id, i) => {
      const card = cards().find((c) => c.id === id)!;
      expect(r.stdout).toContain(`${i + 1}. A lamp burns in window ${i + 1}.`);
      expect(r.stdout).toContain(`Less fit for: ${card.not}`);
      expect(r.stdout).toContain(path.join('gallery', `${id}.webp`));
    });
    expect(r.stdout).toContain('gallery.md');
    expect(ledger()[0].offers[0].ideas[0]).toEqual({ picture: 'A lamp burns in window 1.', card: styles()[0] });
    expect(ledger()[0].pick).toBeUndefined();
  });
  it('takes an idea without a style', () => {
    const r = at('offer', 'poster', ...ideas('none', 'none', styles()[0]));
    expect(r.status, r.stderr).toBe(0);
    expect(ledger()[0].offers[0].ideas[0]).toEqual({ picture: 'A lamp burns in window 1.' });
  });
  // Seen in two of three jobs, 2026-12-17: names of looks were offered as styles.
  it.each(['kintsugi', 'solid-glass', 'draws-itself'])('says what "%s" is when it is offered as a style', (id) => {
    const r = at('offer', 'poster', ...ideas(id, 'none', 'none'));
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(new RegExp(`"${id}" is a (look|movement), not a style`));
  });
  it('offers once, and once more with a reason', () => {
    offer('poster');
    expect(at('offer', 'poster', ...ideas('none', 'none', styles()[3])).stdout).toContain('offered before');
    expect(ledger()[0].offers).toHaveLength(1);
    expect(at('offer', 'poster', ...ideas('none', 'none', styles()[3]), '--again', 'all too quiet').status).toBe(0);
    expect(ledger()[0].offers).toHaveLength(2);
    const third = offer('poster', '--again', 'again');
    expect(third.status).toBe(2);
    expect(third.stderr).toContain('own words');
  });
  it('tells the lead when another piece has that style already', () => {
    offer('one');
    at('pick', 'one', '--choice', '1');
    expect(offer('two').stdout).toContain('The piece "one" has this style');
  });
  it('turns the choice into the lines of the brief, and prints nothing that does not belong there', () => {
    offer('poster');
    const r = at('pick', 'poster', '--choice', '2');
    expect(r.status, r.stderr).toBe(0);
    const card = cards().find((c) => c.id === styles()[1])!;
    expect(ledger()[0].pick).toEqual({ picture: 'A lamp burns in window 2.', card: card.id });
    const [, lines] = r.stdout.split('\n\n');
    expect(lines.trim().split('\n').map((l) => l.split(':')[0])).toEqual(['Picture', 'Layout', 'Direction']);
    expect(lines).toContain('Picture: A lamp burns in window 2. The user chose this idea: keep what it shows');
    // Seen in the fourth comparison, 2026-12-17: the pictures were richer and the headlines weaker than without the step.
    expect(lines).toMatch(/\nLayout: [^\n]*one main subject[^\n]*headline[^\n]*clear space[^\n]*margin on all four sides[^\n]*two quick layouts[^\n]*270 px[^\n]*only the approved colours, in small details too/i);
    expect(lines).toContain(`Direction: build it as "${card.name}". The picture comes first`);
    expect(lines).toContain('approved words, colours, fonts, picture idea and rights stay');
    for (const part of [card.compose, card.trap, 'not for the brief']) expect(r.stdout).not.toContain(part);
    expect(offer('poster').stdout).toContain(lines.trim());
  });
  it('records an idea, a wish or a style that the user named instead', () => {
    const own = at('pick', 'banner', '--picture', 'The winter banner with tulips in place of snow', '--wish', 'like our winter banner');
    expect(own.status, own.stderr).toBe(0);
    expect(own.stdout).toContain('Direction: in the user\'s words: "like our winter banner".');
    offer('poster');
    at('pick', 'poster', '--choice', '1', '--card', 'two-inks', '--wish', 'made of clay');
    expect(ledger()[1].pick).toEqual({ picture: 'A lamp burns in window 1.', card: 'two-inks', wish: 'made of clay' });
    at('pick', 'poster', '--choice', '1', '--card', 'none');
    expect(ledger()[1].pick).toEqual({ picture: 'A lamp burns in window 1.' });
    const plain = at('pick', 'poster', '--choice', '3', '--card', 'none').stdout;
    expect(plain).toContain('Picture: ');
    expect(plain).not.toContain('Direction:');
  });
  it('never says that the user chose what the lead chose', () => {
    // Seen in five of five jobs, 2026-12-17: "You decide" became "The user chose this idea".
    offer('poster');
    const r = at('pick', 'poster', '--choice', '1', '--by', 'lead');
    expect(r.status, r.stderr).toBe(0);
    expect(ledger()[0].pick).toEqual({ picture: 'A lamp burns in window 1.', card: styles()[0], by: 'lead' });
    expect(r.stdout).toContain('Picture: A lamp burns in window 1. The lead chose this idea:');
    expect(r.stdout).not.toContain('The user chose');
    const again = offer('poster').stdout;
    expect(again).toContain('This piece has its picture already.');
    expect(again).not.toMatch(/The user (chose|has answered)/);
    expect(at('pick', 'asked-nobody', '--picture', 'A lamp on a roof', '--by', 'lead').stdout).toContain('Layout: ');
    at('pick', 'poster', '--choice', '2');
    expect(ledger()[0].pick).not.toHaveProperty('by');
    expect(run('none', '--project', project, '--piece', 'poster').status).toBe(2);
  });
  it('keeps the list short: one line for a style, and nothing of the looks and movements', () => {
    const { stdout } = run('list');
    expect(stdout.trim().split('\n')).toHaveLength(30);
    expect(stdout.length).toBeLessThan(6_500);
    expect(stdout).not.toMatch(/kintsugi|solid-glass|draws-itself/);
    expect(run('list', '--shelf', 'looks').status).toBe(2);
    expect(run('show', '--card', 'neon-tubes').stdout).toContain(path.join('gallery', 'looks', 'neon-tubes.webp'));
    expect(run('show', '--card', cards()[0].id).stdout).toContain(cards()[0].idea);
    expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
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
    const full = JSON.stringify({ schema: 'creative-direction-ledger/2', pieces });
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
    ['two ideas', ['offer', '--project', '@', '--piece', 'a', '--idea', 'none | one', '--idea', 'none | two']],
    ['an idea that is only a style', ['offer', '--project', '@', '--piece', 'a', '--idea', 'two-inks', '--idea', 'none | one', '--idea', 'none | two']],
    ['the same idea twice', ['offer', '--project', '@', '--piece', 'a', '--idea', 'none | one', '--idea', 'none | One', '--idea', 'none | two']],
    ['two styles of one family', ['offer', '--project', '@', '--piece', 'a', '--idea', 'two-inks | one', '--idea', 'carved-block | two', '--idea', 'none | three']],
    ['an unknown style', ['offer', '--project', '@', '--piece', 'a', '--idea', 'no-such | one', '--idea', 'none | two', '--idea', 'none | three']],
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
    ['an empty pick', JSON.stringify({ schema: 'creative-direction-ledger/2', pieces: [{ piece: 'a', offers: [], pick: {} }] })],
    ['an unknown style', JSON.stringify({ schema: 'creative-direction-ledger/2', pieces: [{ piece: 'a', offers: [{ ideas: [{ picture: 'x', card: 'x' }, { picture: 'y' }, { picture: 'z' }] }] }] })],
  ])('keeps a ledger with %s and says so', (_n, content) => {
    const file = path.join(project, 'media/direction/ledger.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    expect(offer('b').status).toBe(2);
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
    expect(template).toMatch(/\nPicture: <for every piece that someone will see[^\n]*what people see[^\n]*>\nLayout: <[^\n]*words[^\n]*>\nDirection: <only when[^\n]*Otherwise leave this line out>/);
    expect(template).toMatch(/\*\*Let the user choose the picture\.\*\*[^\n]*`creative-direction`[^\n]*`AskUserQuestion`/);
  });
  it('both leads start from the idea, ask one question, and always brief the picture', () => {
    for (const t of [native(), canonical()]) {
      // Seen in the third comparison, 2026-12-17: briefs with a style named no picture, and the maintainer preferred the others.
      expect(t).toMatch(/three different picture ideas[^\n]{0,200}what people see/);
      expect(t).toMatch(/The picture goes into every brief of the piece, also when nobody was asked/);
      expect(t).toContain('Offer no looks, 3D looks or movements');
      expect(t).toMatch(/the printed lines word for word into the brief of every creative on the piece, the 3D designer included, and add nothing else from the Skill/);
      // Seen live, 2026-12-15: a lead that was allowed to ask skipped the question "since you asked for low effort".
      expect(t).toMatch(/a low effort, an accepted plan[^\n]{0,60}is no reason to skip it; only the user's word not to ask is/);
      expect(t).toMatch(/approved words, colours, fonts, picture idea and rights always win/);
      // Seen in the fourth comparison: every lead sent a detail back (a sign, a hand, a heap), and none the headline or the layout.
      expect(t).toMatch(/look at the 270 px copy first[^\n]*headline[^\n]*one main subject[^\n]*approved colour[^\n]*a layout fault comes before a detail/);
      expect(t).toMatch(/send the piece back once, with the most serious fault, before you report; report what is still weak after that/);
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
  it('the Skill prefers a simple picture, and a style that takes things away', () => {
    const t = read('registry/skills/creative-direction/SKILL.md');
    expect(t).toMatch(/One main subject/);
    expect(t).toMatch(/hands, faces, crowds and heaps/);
    expect(t).toMatch(/A style that only adds things to the picture/);
    expect(t).toMatch(/A number in the words/);
  });
  it('ships with the lead that uses it', () => {
    const { bundles } = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills: string[] }> };
    for (const name of ['digital-agency', 'full']) expect(bundles[name].skills, name).toContain('creative-direction');
  });
});
