// Plan 054, 2026-12-18: what nine sound rounds on one film taught the sound designer's Skills.
import { describe, expect, it } from 'vitest';
import fs from 'fs-extra';

const read = (path: string) => fs.readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const GENERATION = 'registry/skills/audio-generation';
const REVIEW = 'registry/skills/audiovisual-review';

describe('recorded effects (audio-generation)', () => {
  it('the runbook and the route list send everyday sounds to the recordings page', () => {
    expect(read(`${GENERATION}/SKILL.md`)).toContain('(references/recorded-effects.md)');
    expect(read(`${GENERATION}/references/sources-and-routes.md`)).toContain('(recorded-effects.md)');
  });

  it('names a pinned place for single files, the licence field to read, and the yes it needs', () => {
    const page = read(`${GENERATION}/references/recorded-effects.md`);
    expect(page).toContain('Fhrozen/FSD50k');
    expect(page).toMatch(/\b[0-9a-f]{40}\b/);
    expect(page).not.toMatch(/resolve\/main/);
    expect(page).toContain('http://creativecommons.org/publicdomain/zero/1.0/');
    expect(page).toMatch(/by-nc/);
    expect(page).toMatch(/user's yes/);
  });

  it('keeps whole pieces of a walk and bounds the dip of the music', () => {
    const page = read(`${GENERATION}/references/recorded-effects.md`);
    expect(page).toMatch(/longer pieces/);
    expect(page).toMatch(/about 3 dB/);
  });
});

describe('an AI that listens (audiovisual-review)', () => {
  it('the listening step and the acceptance procedure link the page', () => {
    expect(read(`${REVIEW}/SKILL.md`)).toContain('(references/ai-listening.md)');
    expect(read(`${REVIEW}/references/acceptance.md`)).toContain('(ai-listening.md)');
  });

  it('asks for one file at a time, repeats, a swapped order and a control recording', () => {
    const page = read(`${REVIEW}/references/ai-listening.md`);
    expect(page).toMatch(/one file at a time/i);
    expect(page).toMatch(/three times/);
    expect(page).toMatch(/swap/i);
    expect(page).toMatch(/control/i);
    expect(page).toMatch(/user's yes/);
  });

  it('never lets a score or a measurement close the listening review', () => {
    expect(read(`${REVIEW}/references/ai-listening.md`)).toMatch(/does not close the listening review/);
  });
});

describe('the sound-effects entry of the external catalog', () => {
  it('offers single files before the full sample set', () => {
    const { entries } = JSON.parse(read('registry/skills/external-skill-catalog/entries/sound.json'));
    const entry = entries.find((item: { id: string }) => item.id === 'owoevan/sound-effects');
    expect(entry.needs.join('\n')).toMatch(/single recordings first \(audio-generation, references\/recorded-effects\.md\)/);
  });
});
