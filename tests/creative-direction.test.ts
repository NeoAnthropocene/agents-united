// ADR 0095: the user chooses the style of a piece from pictures. The script offers three styles out of those that suit, and
// records the choice; the lead writes it into every creative's brief, and leaves the line out when nobody chose.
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
interface Entry { piece: string; offers: { cards: string[]; reason?: string }[]; pick?: { card?: string; look?: string; meaning: string } }
const index = (): { needs: { say: string; cards: string[] }[]; cards: Card[] } => JSON.parse(read(`${SKILL}/references/directions.json`)) as ReturnType<typeof index>;
const cards = (): Card[] => index().cards;
const family = (id: string): string => cards().find((c) => c.id === id)!.family;
/** Two styles from each of the first four families. */
const suited = (): string[] => [...new Set(cards().map((c) => c.family))].slice(0, 4).flatMap((f) => cards().filter((c) => c.family === f).slice(0, 2)).map((c) => c.id);

let project: string;
beforeEach(() => { project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'direction-'))); });
afterEach(() => { fs.rmSync(project, { recursive: true, force: true }); });
const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
const at = (cmd: string, piece: string, ...rest: string[]) => run(cmd, '--project', project, '--piece', piece, ...rest);
const offer = (piece: string, ...rest: string[]) => at('offer', piece, '--suits', suited().join(','), ...rest);
const ledger = (): Entry[] => (JSON.parse(fs.readFileSync(path.join(project, 'media/direction/ledger.json'), 'utf8')) as { pieces: Entry[] }).pieces;
const meaning = ['--meaning', 'The lamp stands in a night of paper sheets.'];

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

describe('the script that offers styles', () => {
  it('offers three suited styles of different families, each with its picture, and names the gallery', () => {
    const r = offer('poster');
    expect(r.status, r.stderr).toBe(0);
    const [three] = ledger()[0].offers.map((o) => o.cards);
    expect(new Set(three.map(family)).size).toBe(3);
    for (const id of three) {
      expect(suited()).toContain(id);
      expect(r.stdout).toContain(path.join('gallery', `${id}.webp`));
    }
    expect(r.stdout).toContain('gallery.md');
    expect(ledger()[0].pick).toBeUndefined();
  });
  it('repeats the same offer, and offers three others once, with a reason', () => {
    const wide = cards().filter((c) => ['scale', 'type', 'print', 'order'].includes(c.family)).map((c) => c.id).slice(0, 12).join(',');
    const go = (...a: string[]) => at('offer', 'poster', '--suits', wide, ...a);
    go('--seed', '1');
    go('--seed', '2');
    expect(ledger()[0].offers).toHaveLength(1);
    expect(go('--again', 'all too loud').status).toBe(0);
    const { offers } = ledger()[0];
    expect(offers[1].cards.some((c) => offers[0].cards.includes(c))).toBe(false);
    const third = go('--again', 'again');
    expect(third.status).toBe(2);
    expect(third.stderr).toContain('gallery');
  });
  it('is repeatable with a seed and varies without one', () => {
    const ids = (piece: string, ...a: string[]): string => { offer(piece, ...a); return ledger().find((e) => e.piece === piece)!.offers[0].cards.join(); };
    expect(ids('a', '--seed', '7')).toBe(ids('b', '--seed', '7'));
    expect(new Set(Array.from({ length: 8 }, (_, i) => ids(`p${i}`))).size).toBeGreaterThan(1);
  });
  it('leaves out a style that another piece has, while others are left', () => {
    const used = suited()[0];
    expect(at('pick', 'one', '--card', used, ...meaning).status).toBe(0);
    for (let i = 0; i < 12; i += 1) offer(`n${i}`, '--seed', String(i));
    for (const e of ledger().slice(1)) expect(e.offers[0].cards).not.toContain(used);
  });
  it('records the choice of the user, also one that was not offered, as one line without the rest of the card', () => {
    offer('poster', '--seed', '1');
    const other = cards().find((c) => !ledger()[0].offers[0].cards.includes(c.id))!;
    const r = at('pick', 'poster', '--card', other.id, '--meaning', 'One link fills the sheet');
    expect(r.status, r.stderr).toBe(0);
    expect(ledger()[0].pick).toEqual({ card: other.id, meaning: 'One link fills the sheet.' });
    const line = r.stdout.split('\n').find((l) => l.startsWith('Direction: '))!;
    expect(line).toContain(`"${other.name}", chosen by the user. For this piece: One link fills the sheet.`);
    expect(line).toContain('approved words, colours, fonts, picture idea and rights stay');
    expect(r.stdout).not.toContain(other.compose);
    expect(offer('poster').stdout).toContain(line);
    expect(at('pick', 'poster', '--look', 'like our winter poster', ...meaning).stdout).toContain('"like our winter poster", chosen by the user');
    expect(ledger()[0].pick).toEqual({ look: 'like our winter poster', meaning: meaning[1] });
  });
  it('adds a look and a movement to the line, and tells only the lead how they are made', () => {
    const args = ['pick', '--project', project, '--piece', 'tea-film', '--card', 'the-long-line', '--meaning', 'One line of tea runs through the day.'];
    expect(run(...args, '--material', 'nothing-like-it').status).toBe(2);
    expect(run(...args, '--movement', 'watercolour').status).toBe(2);
    const { status, stdout } = run(...args, '--material', 'watercolour', '--movement', 'draws-itself');
    expect(status).toBe(0);
    const [line, rest] = stdout.split('For you, not for the brief:');
    expect(line).toContain('Direction: "The long line", made of "Watercolour", moving as "Draws itself", chosen by the user.');
    expect(line).not.toContain('It goes wrong as');
    expect(rest).toContain('Best made with: a picture model');
    expect(rest).toContain('Sound:');
    expect(run('offer', '--project', project, '--piece', 'tea-film', '--suits', cards().slice(0, 8).map((c) => c.id).join(',')).stdout).toContain('made of "Watercolour"');
    expect(run('list', '--shelf', 'looks').stdout.trim().split('\n').length).toBeGreaterThan(20);
    expect(run('list', '--shelf', 'cupboard').status).toBe(2);
    const glass = run('pick', '--project', project, '--piece', 'perfume', '--card', 'the-long-line', '--meaning', 'One line of light.', '--material', 'solid-glass').stdout;
    expect(glass).toContain('made of "Solid glass"');
    expect(glass).toContain(path.join('gallery', 'spaces', 'solid-glass.webp'));
    expect(run('list', '--shelf', 'spaces').stdout).toContain('solid-glass  [matter]');
    expect(run('show', '--card', 'neon-tubes').stdout).toContain(path.join('gallery', 'looks', 'neon-tubes.webp'));
  });
  it('remembers that the user wanted no style', () => {
    offer('poster', '--seed', '1');
    expect(at('none', 'poster').status).toBe(0);
    expect(ledger()[0].pick).toEqual({ none: true });
    const again = offer('poster').stdout;
    expect(again).toContain('wanted no style');
    expect(again).not.toContain('Direction:');
    expect(at('pick', 'poster', '--card', 'two-inks', ...meaning).stdout).toContain('Direction: "Two inks"');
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
    const pieces = Array.from({ length: 9000 }, (_, i) => ({ piece: `p${i}`, offers: [], pick: { look: 'x', meaning: 'y'.repeat(25) } }));
    const full = JSON.stringify({ schema: 'creative-direction-ledger/1', pieces });
    expect(full.length).toBeLessThan(1024 * 1024);
    expect(JSON.stringify({ pieces }, null, 2).length).toBeGreaterThan(1024 * 1024);
    fs.writeFileSync(file, full);
    expect(offer('new').status).toBe(2);
    expect(fs.readFileSync(file, 'utf8')).toBe(full);
  });
  it('shows and lists without writing anything', () => {
    const [c] = cards();
    expect(run('show', '--card', c.id).stdout).toContain(c.idea);
    expect(run('list').stdout.trim().split('\n')).toHaveLength(30);
    expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
  });
  it.each([
    ['no command', []],
    ['a relative project', ['offer', '--project', '.', '--piece', 'a', '--suits', '@suited']],
    ['a path as piece', ['offer', '--project', '@', '--piece', '../a', '--suits', '@suited']],
    ['too few styles', ['offer', '--project', '@', '--piece', 'a', '--suits', 'two-inks,paper-layers']],
    ['an unknown style', ['offer', '--project', '@', '--piece', 'a', '--suits', 'no-such-style']],
    ['a choice by nobody', ['pick', '--project', '@', '--piece', 'a', '--card', 'two-inks', '--by', 'lead']],
    ['a style and a look together', ['pick', '--project', '@', '--piece', 'a', '--card', 'two-inks', '--look', 'x', '--meaning', 'y']],
    ['a choice without its meaning', ['pick', '--project', '@', '--piece', 'a', '--card', 'two-inks']],
    ['an option as a value', ['pick', '--project', '@', '--piece', 'a', '--look', '--meaning']],
  ])('refuses %s with exit 2 and writes no ledger', (_n, args) => {
    const r = run(...(args as string[]).map((a) => (a === '@' ? project : a === '@suited' ? suited().join(',') : a)));
    expect(r.status).toBe(2);
    expect(r.stderr).not.toMatch(/\n\s+at /);
    expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
  });
  it('loses nothing when several commands write at the same moment', async () => {
    const start = (i: number): Promise<number | null> => new Promise((done) => {
      spawn(process.execPath, [SCRIPT, 'offer', '--project', project, '--piece', `p${i}`, '--suits', suited().join(',')]).on('close', done);
    });
    expect(await Promise.all(Array.from({ length: 8 }, (_, i) => start(i)))).toEqual(Array(8).fill(0));
    expect(ledger().map((e) => e.piece).sort()).toEqual(Array.from({ length: 8 }, (_, i) => `p${i}`));
    expect(fs.readdirSync(path.join(project, 'media/direction'))).toEqual(['ledger.json']);
  });
  it.each([
    ['broken JSON', '{oops'],
    ['an empty pick', JSON.stringify({ schema: 'creative-direction-ledger/1', pieces: [{ piece: 'a', offers: [], pick: {} }] })],
    ['an unknown style', JSON.stringify({ schema: 'creative-direction-ledger/1', pieces: [{ piece: 'a', offers: [{ cards: ['x', 'y', 'z'] }] }] })],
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

describe('the choice reaches the creatives through the brief', () => {
  const native = (): string => read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
  const canonical = (): string => read('registry/agents/orchestrator-digital-agency.md');
  it('the Claude lead asks before it spawns a creative, and the template has the line', () => {
    const t = native();
    const template = t.slice(t.indexOf('Every brief is self-contained:'), t.indexOf('**Team mode and relay mode.**'));
    expect(template).toMatch(/\nDirection: <only when the user chose or named a style[^\n]*Otherwise leave this line out>/);
    expect(template).toMatch(/\*\*Let the user choose the style from pictures\.\*\*[^\n]*`creative-direction`[^\n]*`AskUserQuestion`/);
  });
  it('both leads never choose for the user, work as before without a choice, and keep approved content', () => {
    for (const t of [native(), canonical()]) {
      expect(t).toContain('Never choose a style for the user.');
      // Seen live, 2026-12-15: a lead that was allowed to ask skipped the question "since you asked for low effort".
      expect(t).toMatch(/a low effort, an accepted plan[^\n]{0,60}is no reason to skip it; only the user's word not to ask is/);
      // Seen live the same day: the lead asked, but with three styles of its own and no pictures.
      expect(t).toMatch(/Never make up the styles: before you write the question[^\n]{0,160}the three names, their pictures and the gallery come from there/);
      expect(t).toMatch(/Only when there is no choice [^\n]{0,120}leave the line out and brief as usual/);
      expect(t).toMatch(/A style that the user named needs no question: record it[^\n]{0,90}also when the user said to ask nothing/);
      expect(t).toMatch(/never changes the approved words, colours, fonts, picture idea or rights; when the choice and the brief disagree, ask which one wins/);
      expect(t).toMatch(/send the piece back once before you report; report what is still weak after that/);
    }
  });
  it('the lead orders an expected asset instead of suggesting it (seen live, 2026-12-15)', () => {
    expect(native()).toMatch(/\*\*An asset on this line is ordered, not suggested\*\*[^\n]*In relay mode order it from its owner first/);
    expect(canonical()).toMatch(/as an order and never as a suggestion; when the maker cannot reach the owner directly, order the asset first/);
  });
  it.each(['marketing-creative-designer', 'motion-designer', 'sound-designer', '3d-designer'])('%s builds on the line, and works from the brief without it', (role) => {
    const n = role === 'marketing-creative-designer' ? 'creative-designer' : role;
    for (const f of [`registry/agents/subagent-${role}.md`, `registry/hosts/claude/agents/agency-${n}.md`]) {
      expect(read(f), f).toMatch(/\*\*Direction first\.\*\*[^\n]*a style that the user chose[^\n]*Without that line design from the brief as usual/);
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
  it('ships with the lead that uses it', () => {
    const { bundles } = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills: string[] }> };
    for (const name of ['digital-agency', 'full']) expect(bundles[name].skills, name).toContain('creative-direction');
  });
});
