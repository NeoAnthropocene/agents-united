import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REFERENCES = 'registry/skills/creative-direction/references';
interface Card { id: string; name: string; family: string; idea: string; suits: string; not: string; make: string; trap: string; shows: string; film?: string; sound?: string; route?: string }
interface Shelves { looks: Card[]; spaces: Card[]; movements: Card[]; spaceNeeds: [string, string[]][]; lookNeeds: [string, string[]][]; movementNeeds: [string, string[]][] }
const shelves = JSON.parse(fs.readFileSync(`${REFERENCES}/shelves.json`, 'utf8')) as Shelves;
const gallery = JSON.parse(fs.readFileSync(`${REFERENCES}/directions.json`, 'utf8')) as { cards: { id: string; name: string }[] };
const page = (name: string): string => fs.readFileSync(`${REFERENCES}/${name}`, 'utf8').replace(/\r\n/g, '\n');
const slug = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s/g, '-');

describe('the looks, the 3D looks and the movements beside the style gallery (ADR 0096)', () => {
  it('keeps the pages in step with shelves.json', () => {
    expect(() => execFileSync(process.execPath, ['scripts/build-style-shelves.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });
  it('says who chooses and when', () => {
    expect(page('looks.md').slice(0, 400)).toMatch(/wish[\s\S]*picture model/i);
    expect(page('spaces.md').slice(0, 400)).toMatch(/people who browse[^\n]*user who names one/i);
    expect(page('movements.md').slice(0, 400)).toMatch(/people who browse[^\n]*user who names one/i);
  });
  it('uses each id once over all shelves and fills every field', () => {
    const all = [...shelves.looks, ...shelves.spaces, ...shelves.movements];
    const ids = [...all, ...gallery.cards].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of all) for (const f of ['name', 'family', 'idea', 'suits', 'not', 'make', 'trap', 'shows'] as const) expect(c[f], `${c.id} ${f}`).toBeTruthy();
    for (const c of [...shelves.looks, ...shelves.spaces]) { expect(c.film, c.id).toBeTruthy(); expect(['code', 'model', '3d', 'photo'], c.id).toContain(c.route); }
    for (const c of shelves.movements) expect(c.sound, c.id).toBeTruthy();
  });
  it('leads from what the user wants to every entry', () => {
    for (const [cards, needs] of [[shelves.looks, shelves.lookNeeds], [shelves.spaces, shelves.spaceNeeds], [shelves.movements, shelves.movementNeeds]] as const) {
      expect([...new Set(needs.flatMap(([, ids]) => ids))].sort()).toEqual(cards.map((c) => c.id).sort());
    }
  });
  it.each(['looks.md', 'spaces.md', 'movements.md', 'gallery.md'])('has no dead link or missing picture on %s', (name) => {
    const text = page(name);
    const headings = new Set([...text.matchAll(/^#{1,3} (.+)$/gm)].map((m) => slug(m[1])));
    for (const [, target] of [...text.matchAll(/\]\(([^)]+)\)/g), ...text.matchAll(/href="([^"]+)"/g)]) {
      const [file, anchor] = target.split('#');
      if (file) expect(fs.existsSync(path.join(REFERENCES, file)), target).toBe(true);
      const there = file ? new Set([...page(file).matchAll(/^#{1,3} (.+)$/gm)].map((m) => slug(m[1]))) : headings;
      if (anchor) expect([...there], target).toContain(anchor);
    }
    for (const [, src] of text.matchAll(/(?:src|srcset)="([^"]+)"/g)) expect(fs.existsSync(path.join(REFERENCES, src)), src).toBe(true);
  });
  it('keeps the pictures small, and gives each loop a still for people who switch movement off', () => {
    for (const c of shelves.looks) expect(fs.statSync(`${REFERENCES}/gallery/looks/${c.id}.webp`).size, c.id).toBeLessThan(60_000);
    for (const [shelf, c] of [...shelves.spaces.map((c) => ['spaces', c] as const), ...shelves.movements.map((c) => ['movements', c] as const)]) {
      const loop = fs.readFileSync(`${REFERENCES}/gallery/${shelf}/${c.id}.webp`);
      expect(loop.includes('ANIM'), c.id).toBe(true);
      expect(loop.length, c.id).toBeLessThan(150_000);
      expect(fs.existsSync(`${REFERENCES}/gallery/${shelf}/${c.id}-still.webp`), c.id).toBe(true);
    }
  });
});
