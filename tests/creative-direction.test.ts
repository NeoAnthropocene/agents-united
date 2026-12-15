// ADR 0095: a piece gets a direction before it is made. The dealer offers three cards from different families, remembers what
// was used, and the lead writes the pick into every creative's brief.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const SKILL = 'registry/skills/creative-direction';
const SCRIPT = path.join(ROOT, SKILL, 'scripts/deal-directions.mjs');

interface Card { id: string; name: string; mediums: string[]; family: string; idea: string; trap: string; [k: string]: unknown }
interface Deal { cards: string[]; reason?: string }
interface Entry { piece: string; medium: string; deals: Deal[]; pick?: { card?: string; look?: string; by: string; expected?: string; reason?: string } }
const cards = (): Card[] => (JSON.parse(read(`${SKILL}/references/directions.json`)) as { cards: Card[] }).cards;
const family = (id: string): string => cards().find((c) => c.id === id)!.family;

let project: string;
beforeEach(() => { project = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'direction-'))); });
afterEach(() => { fs.rmSync(project, { recursive: true, force: true }); });
const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
const at = (cmd: string, piece: string, medium: string, ...rest: string[]) => run(cmd, '--project', project, '--piece', piece, '--medium', medium, ...rest);
const ledger = (): Entry[] => (JSON.parse(fs.readFileSync(path.join(project, 'media/direction/ledger.json'), 'utf8')) as { pieces: Entry[] }).pieces;
const why = ['--expected', 'the product centred on a plain ground', '--reason', 'it shows the stitches'];

describe('the direction index', () => {
  it('covers every medium with enough families to deal three that differ in structure', () => {
    for (const [medium, min] of [['picture', 24], ['film', 24], ['sound', 10], ['3d', 10]] as const) {
      const of = cards().filter((c) => c.mediums.includes(medium));
      expect(of.length, medium).toBeGreaterThanOrEqual(min);
      expect(new Set(of.map((c) => c.family)).size, medium).toBeGreaterThanOrEqual(5);
    }
  });
  it('gives every card a unique id, an idea and the way it goes wrong, in few words', () => {
    const all = cards();
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const c of all) {
      expect(c.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(c.idea.length, c.id).toBeGreaterThan(40);
      expect(c.trap.length, c.id).toBeGreaterThan(20);
      expect(Object.values(c).join(' ').split(/\s+/).length, c.id).toBeLessThanOrEqual(130);
      for (const k of c.mediums.includes('picture') ? ['compose', 'colour', 'type', 'make'] : c.mediums.includes('film') ? ['move'] : ['shape', 'make']) expect(c[k], `${c.id}.${k}`).toBeTruthy();
      if (c.mediums.includes('film')) expect(c.move, c.id).toBeTruthy();
    }
  });
});

describe('the dealer', () => {
  it('deals three cards of different families and records the deal', () => {
    const r = at('deal', 'poster', 'picture');
    expect(r.status, r.stderr).toBe(0);
    const [e] = ledger();
    expect(e).toMatchObject({ piece: 'poster', medium: 'picture' });
    expect(new Set(e.deals[0].cards.map(family)).size).toBe(3);
    for (const id of e.deals[0].cards) expect(r.stdout).toContain(id);
  });
  it('gives the same deal again instead of a new one, and deals anew once, with a reason', () => {
    at('deal', 'poster', 'picture', '--seed', '1');
    at('deal', 'poster', 'picture', '--seed', '2');
    expect(ledger()[0].deals).toHaveLength(1);
    expect(at('deal', 'poster', 'picture', '--redeal', 'all three need a photograph').status).toBe(0);
    const { deals } = ledger()[0];
    expect(deals).toHaveLength(2);
    expect(deals[1].cards.some((c) => deals[0].cards.includes(c))).toBe(false);
    expect(at('deal', 'poster', 'picture', '--redeal', 'again').status).toBe(2);
  });
  it('is repeatable with a seed and varies without one', () => {
    const ids = (piece: string, ...a: string[]): string => { at('deal', piece, 'picture', ...a); return ledger().find((e) => e.piece === piece)!.deals[0].cards.join(); };
    expect(ids('a', '--seed', '7')).toBe(ids('b', '--seed', '7'));
    expect(new Set(Array.from({ length: 8 }, (_, i) => ids(`p${i}`))).size).toBeGreaterThan(1);
  });
  it('leaves out a card that another piece of the project picked', () => {
    at('deal', 'one', 'sound', '--seed', '3');
    const used = ledger()[0].deals[0].cards[0];
    expect(at('pick', 'one', 'sound', '--card', used, ...why).status).toBe(0);
    for (let i = 0; i < 12; i += 1) at('deal', `n${i}`, 'sound', '--seed', String(i));
    for (const e of ledger().slice(1)) expect(e.deals[0].cards).not.toContain(used);
  });
  it('leaves out what --avoid names', () => {
    const not = cards().filter((c) => c.mediums.includes('3d')).slice(0, 3).map((c) => c.id);
    at('deal', 'x', '3d', '--avoid', not.join(','));
    for (const id of not) expect(ledger()[0].deals[0].cards).not.toContain(id);
    expect(at('deal', 'y', '3d', '--avoid', 'no-such-card').status).toBe(2);
  });
  it('takes a pick only from the deal, with the expected design and a reason, unless the user chose it', () => {
    at('deal', 'poster', 'picture', '--seed', '1');
    const dealt = ledger()[0].deals[0].cards;
    const other = cards().find((c) => c.mediums.includes('picture') && !dealt.includes(c.id))!.id;
    expect(at('pick', 'poster', 'picture', '--card', other, ...why).status).toBe(2);
    expect(at('pick', 'poster', 'picture', '--card', dealt[1]).status).toBe(2);
    const ok = at('pick', 'poster', 'picture', '--card', dealt[1], ...why);
    expect(ok.status, ok.stderr).toBe(0);
    expect(ok.stdout).toContain('Direction:');
    expect(ledger()[0].pick).toMatchObject({ card: dealt[1], by: 'lead', expected: why[1], reason: why[3] });
    expect(ok.stdout).toContain('stay readable');
    expect(ok.stdout).toContain('the picture idea remains the main picture');
    const again = at('pick', 'poster', 'picture', '--card', dealt[0], '--by', 'creative', ...why);
    expect(again.status).toBe(2);
    expect(again.stderr).toContain(dealt[1]);
    expect(at('deal', 'poster', 'picture', '--redeal', 'another').stdout).toContain(dealt[1]);
    expect(ledger()[0].deals).toHaveLength(1);
    expect(at('pick', 'poster', 'picture', '--card', other, '--by', 'user', ...why).status).toBe(0);
    // A lead in the second comparison did not find this route: the refusal and the Skill both name it.
    expect(at('pick', 'no-deal', 'picture', '--card', other, ...why).stderr).toContain('--by user');
    expect(at('pick', 'no-deal', 'picture', '--card', other, '--by', 'user', ...why).stdout).toContain('Direction:');
    expect(fs.readFileSync('registry/skills/creative-direction/SKILL.md', 'utf8')).toContain('pick --card <id> --by user');
    expect(ledger()[0].pick).toMatchObject({ card: other, by: 'user' });
  });
  it('records a look that the user named without a deal', () => {
    const r = at('fixed', 'poster', 'picture', '--look', 'like our 2025 winter poster');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('Direction: fixed by the user');
    const look = { by: 'user', look: 'like our 2025 winter poster' };
    expect(ledger()[0].pick).toEqual(look);
    expect(at('deal', 'poster', 'picture').stdout).toContain(look.look);
    expect(at('pick', 'poster', 'picture', '--card', cards()[0].id, ...why).status).toBe(2);
    expect(ledger()[0].pick).toEqual(look);
  });
  it('shows a card and lists a medium without writing anything', () => {
    const id = cards()[0].id;
    expect(run('show', '--card', id).stdout).toContain(cards()[0].idea);
    expect(run('list', '--medium', 'sound').status).toBe(0);
    expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
  });
  it.each([
    ['no command', []],
    ['a relative project', ['deal', '--project', '.', '--piece', 'a', '--medium', 'picture']],
    ['a path as piece', ['deal', '--project', '@', '--piece', '../a', '--medium', 'picture']],
    ['an unknown medium', ['deal', '--project', '@', '--piece', 'a', '--medium', 'smell']],
    ['an unknown option', ['deal', '--project', '@', '--piece', 'a', '--medium', 'picture', '--force', 'x']],
    ['an option without a value', ['deal', '--project', '@', '--piece', 'a', '--medium']],
    ['an option as a value', ['fixed', '--project', '@', '--piece', 'a', '--medium', 'picture', '--look', '--medium']],
  ])('refuses %s with exit 2 and writes nothing', (_n, args) => {
    const r = run(...(args as string[]).map((a) => (a === '@' ? project : a)));
    expect(r.status).toBe(2);
    expect(r.stderr).not.toMatch(/\n\s+at /);
    expect(fs.existsSync(path.join(project, 'media'))).toBe(false);
  });
  it('deals cards that were not used before it repeats one', () => {
    const of = cards().filter((c) => c.mediums.includes('sound'));
    const fresh = of.filter((c) => c.family === 'voice');
    const pieces = of.filter((c) => c.family !== 'voice').map((c, i) => ({ piece: `p${i}`, medium: 'sound', deals: [], pick: { card: c.id, by: 'user', expected: 'x', reason: 'y' } }));
    fs.mkdirSync(path.join(project, 'media/direction'), { recursive: true });
    fs.writeFileSync(path.join(project, 'media/direction/ledger.json'), JSON.stringify({ schema: 'creative-direction-ledger/1', pieces }));
    expect(at('deal', 'next', 'sound').status).toBe(0);
    const hand = ledger().at(-1)!.deals[0].cards;
    expect(hand.some((id) => fresh.some((c) => c.id === id))).toBe(true);
    expect(new Set(hand.map(family)).size).toBe(3);
  });
  it('loses nothing when several commands write at the same moment', async () => {
    const start = (i: number): Promise<number | null> => new Promise((done) => {
      spawn(process.execPath, [SCRIPT, 'deal', '--project', project, '--piece', `p${i}`, '--medium', 'picture']).on('close', done);
    });
    expect(await Promise.all(Array.from({ length: 8 }, (_, i) => start(i)))).toEqual(Array(8).fill(0));
    expect(ledger().map((e) => e.piece).sort()).toEqual(Array.from({ length: 8 }, (_, i) => `p${i}`));
    expect(fs.readdirSync(path.join(project, 'media/direction'))).toEqual(['ledger.json']);
  });
  it.each([
    ['broken JSON', '{oops'],
    ['an empty pick', JSON.stringify({ schema: 'creative-direction-ledger/1', pieces: [{ piece: 'a', medium: 'picture', deals: [], pick: {} }] })],
    ['an unknown card', JSON.stringify({ schema: 'creative-direction-ledger/1', pieces: [{ piece: 'a', medium: 'picture', deals: [{ cards: ['x', 'y', 'z'] }] }] })],
  ])('keeps a ledger with %s and says so', (_n, content) => {
    const file = path.join(project, 'media/direction/ledger.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    expect(at('deal', 'b', 'picture').status).toBe(2);
    expect(fs.readFileSync(file, 'utf8')).toBe(content);
  });
  it('does not write through a linked folder', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'outside-'));
    try {
      fs.symlinkSync(outside, path.join(project, 'media'), 'junction');
      expect(at('deal', 'a', 'picture').status).toBe(2);
      expect(fs.readdirSync(outside)).toEqual([]);
    } finally { fs.rmSync(outside, { recursive: true, force: true }); }
  });
});

describe('the direction reaches the creatives through the brief', () => {
  const native = (): string => read('registry/hosts/claude/agents/orchestrator-digital-agency.md');
  const canonical = (): string => read('registry/agents/orchestrator-digital-agency.md');
  it('the Claude lead has a Direction line in the template and fills it before it spawns a creative', () => {
    const t = native();
    const template = t.slice(t.indexOf('Every brief is self-contained:'), t.indexOf('**Team mode and relay mode.**'));
    expect(template).toMatch(/\nDirection: </);
    expect(template).toMatch(/\*\*Choose the direction before you brief a creative\.\*\*[^\n]*`creative-direction`/);
    expect(template).toMatch(/one direction for all creatives on the same piece/i);
  });
  it('both leads keep approved content fixed, let the user choose, and compare the first proof with the expected design', () => {
    for (const t of [native(), canonical()]) {
      expect(t).toMatch(/never changes? the approved words, colours, fonts, picture idea or rights/);
      expect(t).toMatch(/put the three dealt directions to the user/);
      expect(t).toMatch(/first proof[^\n]{0,200}expected design/);
    }
  });
  it.each(['marketing-creative-designer', 'motion-designer', 'sound-designer', '3d-designer'])('%s builds on the direction, and deals its own when the brief has none', (role) => {
    const n = role === 'marketing-creative-designer' ? 'creative-designer' : role;
    for (const f of [`registry/agents/subagent-${role}.md`, `registry/hosts/claude/agents/agency-${n}.md`]) {
      expect(read(f), f).toMatch(/\*\*Direction first\.\*\*[^\n]*`Direction` line[^\n]*`creative-direction`/);
    }
  });
  it('a creative meets the direction before any instruction to compose, and never deals twice', () => {
    const t = read('registry/agents/subagent-marketing-creative-designer.md');
    expect(t.indexOf('**Direction first.**')).toBeLessThan(t.indexOf('### Phase 1'));
    expect(t.indexOf('**Direction first.**')).toBeGreaterThan(0);
    for (const n of ['creative', 'motion', 'sound']) {
      const r = read(`registry/hosts/claude/agents/agency-${n}-designer.md`);
      const how = r.slice(r.indexOf('\n## How to work\n'));
      expect(how.indexOf('**Direction first.**'), n).toBeGreaterThan(how.indexOf('**Inputs first.**'));
      expect(how.indexOf('**Direction first.**'), n).toBeLessThan(how.indexOf('\n1. '));
      expect(r, n).toMatch(/no such line and `media\/direction\/ledger\.json` records none/);
    }
    expect(read('registry/skills/marketing-creative-design/SKILL.md')).toMatch(/`Direction` or the recorded pick \(neither: run `creative-direction`\)/);
  });
  it('the lead orders an expected asset, passes the card on whole, and does not accept a weakness it can name (seen live, 2026-12-15)', () => {
    expect(native()).toMatch(/\*\*An asset on this line is ordered, not suggested\*\*[^\n]*In relay mode order it from its owner first/);
    expect(canonical()).toMatch(/as an order and never as a suggestion; when the maker cannot reach the owner directly, order the asset first/);
    for (const t of [native(), canonical()]) {
      expect(t).toMatch(/whole and word for word/);
      expect(t).toMatch(/is a reason to send the piece back once, not a line for the report/);
    }
  });
  it('a look that the user fixed is not sent back for being the expected design', () => {
    for (const t of [native(), canonical()]) expect(t).toMatch(/A look that the user fixed is checked against the user's words instead/);
  });
  it('ships in every Bundle that holds a creative of the agency', () => {
    const { bundles } = JSON.parse(read('registry/bundles.json')) as { bundles: Record<string, { skills: string[] }> };
    for (const name of ['digital-agency', 'agency-3d-production', 'full']) expect(bundles[name].skills, name).toContain('creative-direction');
  });
});
