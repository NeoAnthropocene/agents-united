// What a real job showed on 2026-12-25 (docs/adr/0125): a film grew from 15 to 18 seconds and got one more spoken line, and
// the crew sheet still called it finished with the 15-second mix and without the line. The sheet now remembers what each file
// was made for, is the one record of times, wants the voice heard first, and says early what the team cannot make.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Row = Record<string, unknown>;
interface Sheet {
  schema: string; job: string; seconds: number | null; language?: string; where?: string; format?: Row; loudness?: Row;
  theme: { says: string; feeling: string; words: Row[] }; screens: Row[]; orders: Row[]; tools: Row[]; mix?: Row; final: string; heard: string; made?: Row;
}
interface Finding { level: 'problem' | 'note' | 'again'; where: string; say: string }
interface Crew { main(argv: string[], print?: (line: string) => void): Promise<number>; checkSheet(sheet: Sheet): Finding[] }
interface Review { validateTimeline(timeline: unknown): unknown[]; validateCaptions(timeline: unknown, srt: string): unknown[]; validateAudioManifest(timeline: unknown, manifest: unknown): unknown[] }

const load = async (file: string): Promise<unknown> => import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href);
const crew = await load('registry/skills/workflow-creative-production/scripts/crew.mjs') as Crew;
const review = await load('registry/skills/audiovisual-review/scripts/review.mjs') as Review;

let project: string;
const at = (name: string): string => path.join(project, 'media', name);
const read = (): Sheet => JSON.parse(fs.readFileSync(at('crew.json'), 'utf8')) as Sheet;
const json = (name: string): Row => JSON.parse(fs.readFileSync(at(name), 'utf8')) as Row;
const put = (name: string, body: Buffer | string): void => { fs.mkdirSync(path.dirname(at(name)), { recursive: true }); fs.writeFileSync(at(name), body); };
const save = (sheet: Sheet): void => put('crew.json', JSON.stringify(sheet));
const run = async (...argv: string[]): Promise<{ code: number; out: string }> => {
  const lines: string[] = [];
  const code = await crew.main([...argv, '--project', project], line => lines.push(line));
  return { code, out: lines.join('\n') };
};
const say = (sheet: Sheet, level: Finding['level']): string => crew.checkSheet(sheet).filter(item => item.level === level).map(item => `${item.where}: ${item.say}`).join('\n');
const order = (sheet: Sheet, id: string): Row => sheet.orders.find(item => item.id === id)!;

/** A real wav header with silence: 8000 Hz, mono, 16 bit. `mark` makes two files of one length differ. */
const wav = (seconds: number, mark = 0): Buffer => {
  const size = Math.round(seconds * 16000), file = Buffer.alloc(44 + size);
  file.write('RIFF', 0); file.writeUInt32LE(36 + size, 4); file.write('WAVEfmt ', 8); file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22);
  file.writeUInt32LE(8000, 24); file.writeUInt32LE(16000, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34); file.write('data', 36); file.writeUInt32LE(size, 40);
  file.writeInt16LE(mark, 44);
  return file;
};
const box = (type: string, ...parts: Buffer[]): Buffer => { const body = Buffer.concat(parts); const head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8, 0); head.write(type, 4, 'latin1'); return Buffer.concat([head, body]); };
const track = (kind: string): Buffer => box('trak', box('mdia', box('hdlr', Buffer.concat([Buffer.alloc(8), Buffer.from(kind, 'latin1'), Buffer.alloc(13)]))));
const mp4 = (seconds: number, kinds = ['vide', 'soun']): Buffer => {
  const header = Buffer.alloc(100); header.writeUInt32BE(1000, 12); header.writeUInt32BE(seconds * 1000, 16);
  return Buffer.concat([box('ftyp', Buffer.from('isom0000', 'latin1')), box('mdat', Buffer.alloc(40)), box('moov', box('mvhd', header), ...kinds.map(track))]);
};

/** The lamp film of the study: three screens, three spoken lines, music. */
const lamp = (): Sheet => ({
  schema: 'crew-sheet/2', job: '15-second film for a lamp', seconds: 15, language: 'English', where: 'Instagram, square, a private test',
  format: { fps: 30, width: 1080, height: 1080 }, loudness: { lufs: -16, peak: -1 },
  theme: { says: 'Light wakes you, no alarm.', feeling: 'calm', words: [
    { id: 'w1', text: 'The room is still dark, and you are asleep.', use: 'spoken' },
    { id: 'w2', text: 'Beside the bed, Lumo slowly raises its light.', use: 'spoken' },
    { id: 'w3', text: 'No alarm. Just light to wake you.', use: 'spoken' },
  ] },
  screens: [
    { id: 's1', from: 0, to: 5, see: 'A dark room.', moves: 'The blanket rises.', hear: 'w1', words: ['w1'] },
    { id: 's2', from: 5, to: 10, see: 'Light spreads.', moves: 'The glow grows.', hear: 'w2', words: ['w2'] },
    { id: 's3', from: 10, to: 15, see: 'Two arms.', moves: 'They stretch.', hear: 'w3', words: ['w3'] },
  ],
  orders: [
    { id: 'video', craft: 'video', owner: 'motion designer', screens: ['s1', 's2', 's3'], action: 'draw three screens', keep: 'the lamp', words: [], from: ['voice'], file: '', left: '' },
    { id: 'voice', craft: 'voice', owner: 'sound designer', screens: ['s1', 's2', 's3'], how: 'a calm warm woman', speaker: '', chosen: '', words: ['w1', 'w2', 'w3'], from: [], file: '', left: '' },
    { id: 'music', craft: 'music', owner: 'sound designer', screens: ['s1', 's2', 's3'], style: 'a short tune', mood: 'calm', cues: [{ at: 5, what: 'opens' }, { at: 10, what: 'high point' }], strongest: 's3', quiet: ['s1'], from: [], file: '', left: '' },
  ],
  tools: [
    { craft: 'video', kind: 'code', tool: 'canvas', open: 'none', agreed: 'motion designer' },
    { craft: 'voice', kind: 'model', tool: 'audio.cpp', open: 'none', agreed: 'sound designer' },
    { craft: 'music', kind: 'code', tool: 'own score', open: 'none', agreed: 'sound designer' },
  ],
  final: '', heard: '',
});
const TIMES = 'w1=0.5-3.96,w2=5.3-9.03,w3=10.3-13.15';
const voice = (...more: string[]): Promise<{ code: number; out: string }> => run('deliver', '--order', 'voice', ...more);

/** The same job, with everything delivered for 15 seconds. */
const delivered = async (): Promise<void> => {
  save(lamp());
  put('voice.wav', wav(15)); put('music.wav', wav(15, 1)); put('mix.wav', wav(15, 2)); put('film.mp4', mp4(15));
  for (const step of [
    ['--order', 'voice', '--file', 'media/voice.wav', '--times', TIMES, '--chosen', 'take 2, 2026-12-25'],
    ['--order', 'music', '--file', 'media/music.wav'],
    ['--mix', 'media/mix.wav', '--stems', 'vo=media/voice.wav,music=media/music.wav', '--lufs', '-16.1', '--peak', '-1.4'],
    ['--order', 'video', '--file', 'media/film.mp4'],
    ['--final', 'media/film.mp4'],
  ]) { const { code, out } = await run('deliver', ...step); expect(code, out).toBe(0); }
  const sheet = read(); sheet.heard = 'the user, 2026-12-25'; save(sheet);
};
/** What the client asked for halfway: 18 seconds, a new last screen, one more line, the high point of the music there. */
const longer = (): void => {
  const sheet = read();
  sheet.seconds = 18;
  sheet.theme.words.push({ id: 'w4', text: 'Lumo. Good morning.', use: 'spoken' });
  sheet.screens.push({ id: 's4', from: 15, to: 18, see: 'Only the lamp.', moves: 'The glow settles.', hear: 'w4', words: ['w4'] });
  for (const item of sheet.orders) (item.screens as string[]).push('s4');
  (order(sheet, 'voice').words as string[]).push('w4');
  Object.assign(order(sheet, 'music'), { cues: [{ at: 5, what: 'opens' }, { at: 10, what: 'still building' }, { at: 15, what: 'high point' }], strongest: 's4' });
  save(sheet);
};

beforeEach(() => { project = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-sound-')); });
afterEach(() => { fs.rmSync(project, { recursive: true, force: true }); });

describe('1 the sheet notices old sound', () => {
  it('names what must be made again after a change, and does not block the work that repairs it', async () => {
    await delivered(); longer();
    const { code, out } = await run('check');
    expect(code, out).toBe(0);
    expect(out).toMatch(/AGAIN +order voice: .*w4/);
    expect(out).toMatch(/AGAIN +order music: .*15 s.*18 s/);
    expect(out).toMatch(/AGAIN +mix/);
    expect(out).toMatch(/AGAIN +final/);
    const brief = (await run('orders', '--for', 'sound designer')).out;
    expect(brief).toMatch(/^AGREED/);
    expect(brief).toMatch(/MAKE AGAIN: .*w4/);
    expect(brief).toMatch(/w1, w2, w3 did not change/);
  });

  it('refuses the finished film of the study: 18 seconds, the 15-second mix, a voice without line 4', async () => {
    await delivered(); longer(); put('film.mp4', mp4(18));
    const { code, out } = await run('check', '--done');
    expect(code).toBe(1);
    expect(out).toMatch(/PROBLEM +order voice: .*w4/);
    expect(out).toMatch(/PROBLEM +order music/);
    expect(out).toMatch(/PROBLEM +mix/);
    expect(out).not.toContain('Finished');
  });

  it('refuses it also in an older sheet that remembers nothing, by the length of the sound itself', async () => {
    const old = lamp(); old.schema = 'crew-sheet/1'; for (const key of ['language', 'where', 'format', 'loudness'] as const) delete old[key];
    save(old); longer();
    const sheet = read(); order(sheet, 'video').file = 'media/film.mp4'; order(sheet, 'voice').file = 'media/voice.wav'; order(sheet, 'music').file = 'media/mix.wav'; sheet.final = 'media/film.mp4'; sheet.heard = 'nobody'; save(sheet);
    put('film.mp4', mp4(18)); put('voice.wav', wav(15)); put('mix.wav', wav(15, 2));
    const { code, out } = await run('check', '--done');
    expect(code).toBe(1);
    expect(out).toMatch(/PROBLEM +order music: media\/mix\.wav is 15 s long.*18/);
  });

  it('does not take the same file again for changed orders, unless somebody says why it still fits', async () => {
    await delivered();
    const sheet = read(); order(sheet, 'music').mood = 'calm and warm'; save(sheet);
    const again = await run('deliver', '--order', 'music', '--file', 'media/music.wav');
    expect(again.code).toBe(2);
    expect(again.out).toMatch(/same file.*mood/);
    expect((await run('deliver', '--order', 'music', '--file', 'media/music.wav', '--same', 'only the wording of the mood changed')).code).toBe(0);
    expect(say(read(), 'again')).not.toContain('order music');
  });

  it('notices a file that was changed after it was handed over, and a film joined before the sound was made again', async () => {
    await delivered();
    put('music.wav', wav(15, 9));
    expect((await run('check', '--done')).out).toMatch(/PROBLEM +order music: media\/music\.wav changed after it was handed over/);
    await run('deliver', '--order', 'music', '--file', 'media/music.wav');
    expect(say(read(), 'again')).toMatch(/mix: .*music/);
    await run('deliver', '--mix', 'media/mix.wav', '--stems', 'vo=media/voice.wav,music=media/music.wav', '--lufs', '-16', '--peak', '-1.2', '--same', 'test');
    put('mix.wav', wav(15, 8));
    await run('deliver', '--mix', 'media/mix.wav', '--stems', 'vo=media/voice.wav,music=media/music.wav', '--lufs', '-16', '--peak', '-1.2');
    expect(say(read(), 'again')).toMatch(/final: .*mix/);
  });

  it('wants to know of every file what it was made for', async () => {
    save(lamp()); put('music.wav', wav(15));
    const sheet = read(); order(sheet, 'music').file = 'media/music.wav'; save(sheet);
    expect((await run('check', '--done')).out).toMatch(/PROBLEM +order music: nothing says what .* was made for.*deliver --order music/);
  });

  it('refuses a file that is not there, one outside the project, an order that is not there and music that is too short', async () => {
    save(lamp()); put('short.wav', wav(9));
    for (const [argv, why] of [
      [['--order', 'music', '--file', 'media/none.wav'], /is not there/], [['--order', 'music', '--file', '../x.wav'], /inside the project/],
      [['--order', 'drums', '--file', 'media/short.wav'], /no order "drums"/], [['--order', 'music', '--file', 'media/short.wav'], /9 s long.*15/], [[], /usage|say what/],
    ] as [string[], RegExp][]) { const { code, out } = await run('deliver', ...argv); expect(code, out).toBe(2); expect(out).toMatch(why); }
  });
});

describe('2 one record of times', () => {
  it('writes a timeline, captions and a sound manifest that the shared check accepts', async () => {
    await delivered();
    const timeline = json('timeline.json'), srt = fs.readFileSync(at('captions.srt'), 'utf8');
    expect(review.validateTimeline(timeline)).toEqual([]);
    expect(review.validateCaptions(timeline, srt)).toEqual([]);
    expect(review.validateAudioManifest(timeline, json('audio-manifest.json'))).toEqual([]);
    expect((timeline.cues as Row[]).filter(cue => cue.kind === 'vo').map(cue => [cue.id, cue.startFrame, cue.endFrame])).toEqual([['w1', 15, 119], ['w2', 159, 271], ['w3', 309, 395]]);
    expect(srt).toContain('00:00:05,300 --> 00:00:09,033');
  });

  it('writes them again by itself when the sheet changes: a new line gets a planned time until it is measured', async () => {
    await delivered(); longer();
    const { out } = await run('check');
    const planned = json('timeline.json');
    expect(planned).toMatchObject({ totalFrames: 540 });
    expect(String(planned.revision)).toContain('planned');
    expect(out).toMatch(/w4.*planned/);
    expect(review.validateCaptions(planned, fs.readFileSync(at('captions.srt'), 'utf8'))).toEqual([]);
    put('voice.wav', wav(18, 3));
    await voice('--file', 'media/voice.wav', '--times', 'w4=15.45-16.98');
    const measured = json('timeline.json');
    expect(String(measured.revision)).not.toContain('planned');
    expect((measured.cues as Row[]).find(cue => cue.id === 'w4')).toMatchObject({ startFrame: 464, endFrame: 509 });
  });

  it('keeps the measured times of the lines that did not move, and plans those whose screen moved away', async () => {
    await delivered();
    const sheet = read(); sheet.seconds = 18; Object.assign(sheet.screens[2]!, { from: 13, to: 18 }); Object.assign(sheet.screens[1]!, { to: 13 }); Object.assign(order(sheet, 'music'), { cues: [{ at: 5, what: 'opens' }, { at: 13, what: 'high point' }] }); save(sheet);
    const { code, out } = await run('check');
    expect(code, out).toBe(0);
    expect(out).toMatch(/AGAIN +word w3: .*10\.3.*13 to 18/);
    const cues = json('timeline.json').cues as Row[];
    expect(cues.find(cue => cue.id === 'w1')).toMatchObject({ startFrame: 15 });
    expect(cues.find(cue => cue.id === 'w3')).toMatchObject({ startFrame: 405 });
  });

  it('puts the times, the size, the place, the language and the loudness into the orders', async () => {
    await delivered();
    const motion = (await run('orders', '--for', 'motion designer')).out, sound = (await run('orders', '--for', 'sound designer')).out;
    expect(motion).toContain('caption 0.5 to 3.96 s (measured): "The room is still dark, and you are asleep."');
    expect(motion).toContain('30 frames a second, 1080 x 1080');
    expect(motion).toContain('Shown: Instagram, square, a private test. Language: English.');
    expect(sound).toContain('-16 LUFS, true peak at most -1 dBTP');
    expect(sound).toContain('deliver --order voice');
  });

  it('never writes over a timeline or captions that somebody else made', async () => {
    save(lamp()); put('timeline.json', '{"revision":"r2"}'); put('captions.srt', 'mine');
    put('voice.wav', wav(15));
    const { out } = await voice('--file', 'media/voice.wav', '--times', TIMES, '--chosen', 'take 1');
    expect(out).toMatch(/media\/timeline\.json: it was not written from this sheet/);
    expect(json('timeline.json')).toEqual({ revision: 'r2' });
    expect(fs.readFileSync(at('captions.srt'), 'utf8')).toBe('mine');
  });

  it('asks a new sheet for language, place and size, and the finished film for the measured sync', async () => {
    await run('new', '--job', 'a film', '--seconds', '15', '--crafts', 'video,voice');
    expect(read()).toMatchObject({ schema: 'crew-sheet/2', language: '', where: '', loudness: { lufs: -16, peak: -1 } });
    const empty = read(); empty.theme.words = [{ id: 'w1', text: 'Hello.', use: 'spoken' }]; save(empty);
    const { out } = await run('check');
    for (const word of ['language', 'where', 'format']) expect(out).toMatch(new RegExp(`PROBLEM +${word}`));
    await delivered();
    const done = await run('check', '--done');
    expect(done.code).toBe(1);
    expect(done.out).toMatch(/PROBLEM +sync: .*film-sync\.mjs/);
  });

  it('takes size, place and language in the first command', async () => {
    await run('new', '--job', 'a film', '--seconds', '15', '--crafts', 'video', '--size', '1080x1920', '--where', 'a story', '--language', 'German');
    expect(read()).toMatchObject({ where: 'a story', language: 'German', format: { fps: 30, width: 1080, height: 1920 } });
    fs.rmSync(at('crew.json'));
    expect((await run('new', '--job', 'x', '--seconds', '15', '--crafts', 'video', '--size', 'big')).code).toBe(2);
  });
});

describe('3 the voice comes first', () => {
  it('tells the motion designer to wait with the timing until the user has heard a take, and writes no timeline before', async () => {
    save(lamp());
    const { code, out } = await run('check');
    expect(code, out).toBe(0);
    expect(out).toMatch(/Voice first/);
    expect(fs.existsSync(at('timeline.json'))).toBe(false);
    expect((await run('orders', '--for', 'motion designer')).out).toMatch(/WAIT WITH THE TIMING/);
    expect((await run('orders', '--for', 'sound designer')).out).toMatch(/one or two short takes/);
  });

  it('goes on when the user skips the listening, and never turns that into "heard"', async () => {
    save(lamp()); put('voice.wav', wav(15));
    expect((await voice('--file', 'media/voice.wav', '--times', TIMES, '--chosen', 'nobody heard it: the user said to go on without listening')).code).toBe(0);
    expect(fs.existsSync(at('timeline.json'))).toBe(true);
    expect((await run('orders', '--for', 'motion designer')).out).not.toMatch(/WAIT WITH THE TIMING/);
    expect((await run('check', '--done')).out).toMatch(/note +order voice: .*nobody heard/);
  });

  it('counts all lines together, not each one alone', () => {
    const sheet = lamp();
    sheet.theme.words.push({ id: 'w5', text: 'And one more line that takes four seconds to say.', use: 'spoken' });
    (sheet.screens[1]!.words as string[]).push('w5'); (order(sheet, 'voice').words as string[]).push('w5');
    expect(say(sheet, 'problem')).toMatch(/words: .*w2 and w5.*s2/);
  });

  it('counts the whole film: lines that fit two by two and not all together', () => {
    const sheet = lamp(); sheet.seconds = 15;
    const line = 'one two three four five six seven eight nine ten eleven twelve'; // 4.8 s
    for (const word of sheet.theme.words) word.text = line;
    expect(say(sheet, 'problem')).toMatch(/words: .*14\.4 seconds.*14/);
  });

  it('wants the start and the end of every line, in order, inside the film', async () => {
    save(lamp()); put('voice.wav', wav(15));
    for (const [times, why] of [['w1=0.5-3.9', /w2, w3/], ['w1=0.5-3.9,w2=3-6,w3=10-13', /w1 and w2 overlap/], ['w1=0.5-3.9,w2=5-9,w3=12-16', /w3.*15/], ['w1=soon', /w1=0\.5-3\.9/], [`${TIMES},w9=1-2`, /w9/]] as [string, RegExp][]) {
      const { code, out } = await voice('--file', 'media/voice.wav', '--times', times);
      expect(code, times).toBe(2); expect(out).toMatch(why);
    }
  });

  it('keeps the speaker: the first delivery names the file, and later orders print it', async () => {
    await delivered();
    expect(order(read(), 'voice').speaker).toBe('media/voice.wav');
    longer();
    expect((await run('orders', '--for', 'sound designer')).out).toMatch(/The same speaker as in media\/voice\.wav/);
  });
});

describe('4 what the team cannot make is said before the work starts', () => {
  const without = (told: string): Sheet => { const sheet = lamp(); Object.assign(order(sheet, 'voice'), { left: 'no sound role in this team', told, words: [] }); Object.assign(order(sheet, 'music'), { left: 'no sound role in this team', told }); order(sheet, 'video').from = []; return sheet; };

  it('does not let anybody produce before the user chose, and names the three ways', () => {
    const found = say(without(''), 'problem');
    expect(found).toMatch(/order voice: .*silent.*their own sound.*marketing-media-production/s);
    expect(found).not.toMatch(/word w1/);
  });

  it('says "finished without voice" and names what the user chose', async () => {
    const sheet = without('a silent film, the user, 2026-12-25'); sheet.heard = 'nobody'; save(sheet); put('film.mp4', mp4(15, ['vide']));
    await run('deliver', '--order', 'video', '--file', 'media/film.mp4'); await run('deliver', '--final', 'media/film.mp4');
    const { code, out } = await run('check', '--done');
    expect(code, out).toBe(0);
    expect(out).toMatch(/Finished without voice and music: a silent film, the user/);
    expect(out).not.toMatch(/^Finished:/m);
  });

  it('still wants sound when the user did not choose a film without it', async () => {
    const sheet = without('a silent film'); Object.assign(order(sheet, 'music'), { left: '', told: '' }); save(sheet); put('film.mp4', mp4(15, ['vide']));
    await run('deliver', '--order', 'video', '--file', 'media/film.mp4'); await run('deliver', '--final', 'media/film.mp4');
    expect((await run('check', '--done')).out).toMatch(/PROBLEM +final: it has no sound/);
  });
});

describe('a sheet from before', () => {
  it('opens, says in one note what it does not have, and passes as it did', async () => {
    const old = lamp(); old.schema = 'crew-sheet/1'; for (const key of ['language', 'where', 'format', 'loudness'] as const) delete old[key];
    save(old);
    const { code, out } = await run('check');
    expect(code, out).toBe(0);
    expect(out).toMatch(/note +sheet: .*older.*language.*where.*format/);
    expect(fs.existsSync(at('timeline.json'))).toBe(false);
  });
});

// Found by a review that tried to break the sheet, 2026-12-25.
describe('what a review found', () => {
  const MIX = ['deliver', '--mix', 'media/mix.wav', '--stems', 'vo=media/voice.wav,music=media/music.wav', '--lufs', '-16.1', '--peak', '-1.4'];
  const files = (): void => { put('voice.wav', wav(15)); put('music.wav', wav(15, 1)); put('mix.wav', wav(15, 2)); put('film.mp4', mp4(15)); };

  it('refuses a mix while the sheet has open points, instead of a crash', async () => {
    await delivered();
    const sheet = read(); sheet.screens[1]!.from = 6; save(sheet);
    const { code, out } = await run(...MIX);
    expect(code).toBe(2);
    expect(out).toMatch(/open points.*check/);
  });

  it('refuses a mix while a sound order has no file, and names the order', async () => {
    save(lamp()); files();
    await voice('--file', 'media/voice.wav', '--times', TIMES, '--chosen', 'take 2');
    const { code, out } = await run(...MIX);
    expect(code).toBe(2);
    expect(out).toMatch(/order music has no file/);
  });

  it('calls the mix old when a sound that is in it was taken out', async () => {
    await delivered();
    const sheet = read(); Object.assign(order(sheet, 'music'), { left: 'no music', told: 'only the voice' }); save(sheet);
    expect((await run('check')).out).toMatch(/AGAIN +mix: .*music/);
  });

  it.each<[string, (sheet: Sheet) => void]>([
    ['the shown words', sheet => { sheet.theme.words.find(word => word.id === 't1')!.text = 'Lumo 59'; }],
    ['the camera', sheet => { sheet.screens[0]!.camera = 'from the window'; }],
    ['the clothes of a person', sheet => { (sheet as unknown as { cast: Row[] }).cast[0]!.wears = 'a red coat'; }],
    ['what a person does', sheet => { (sheet.screens[0]!.stage as Row[])[0]!.does = 'sits up'; }],
    ['the place', sheet => { (sheet as unknown as { places: Row[] }).places[0]!.what = 'a blue room'; }],
  ])('calls the picture old after a change of %s', async (_what, change) => {
    const start = lamp();
    start.theme.words.push({ id: 't1', text: 'Lumo 49', use: 'shown' }); (start.screens[2]!.words as string[]).push('t1');
    Object.assign(start, { cast: [{ id: 'p1', who: 'a woman', wears: 'a blue shirt', from: '' }], places: [{ id: 'room', what: 'a small room', from: '' }], things: [] });
    Object.assign(start.screens[0]!, { place: 'room', camera: 'from the door', stage: [{ who: 'p1', side: 'left', looks: 'the lamp', does: 'sleeps', holds: '' }] });
    save(start); files();
    expect((await run('deliver', '--order', 'video', '--file', 'media/film.mp4')).code).toBe(0);
    expect((await run('check')).out).not.toContain('AGAIN');
    const sheet = read(); change(sheet); save(sheet);
    expect((await run('check')).out).toMatch(/AGAIN +order video/);
  });

  it('calls the music old after another tempo', async () => {
    const start = lamp(); order(start, 'music').tempo = '90'; save(start); files();
    await run('deliver', '--order', 'music', '--file', 'media/music.wav');
    const sheet = read(); order(sheet, 'music').tempo = '140'; save(sheet);
    expect((await run('check')).out).toMatch(/AGAIN +order music: .*tempo/);
  });

  it('never deletes or replaces captions and a manifest of somebody else', async () => {
    await delivered();
    put('captions.srt', 'mine'); put('audio-manifest.json', '{"mine":true}');
    const { out } = await run('check');
    expect(fs.readFileSync(at('captions.srt'), 'utf8')).toBe('mine');
    expect(json('audio-manifest.json')).toEqual({ mine: true });
    expect(out).toMatch(/PROBLEM +media\/captions\.srt/);
    expect(out).toMatch(/PROBLEM +media\/audio-manifest\.json/);
    const silent = lamp(); silent.theme.words = []; for (const screen of silent.screens) screen.words = [];
    silent.orders = silent.orders.filter(item => item.craft === 'music'); silent.tools = silent.tools.filter(item => item.craft === 'music'); save(silent);
    await run('check');
    expect(fs.readFileSync(at('captions.srt'), 'utf8')).toBe('mine');
  });

  it('asks the maker of a talking clip for the times, not a voice that nobody ordered', async () => {
    const talk = lamp(); talk.orders = talk.orders.filter(item => item.craft !== 'voice'); talk.tools = talk.tools.filter(item => item.craft !== 'voice');
    Object.assign(order(talk, 'video'), { words: ['w1', 'w2', 'w3'], from: [] }); talk.tools[0]!.kind = 'model'; save(talk); files();
    expect((await run('orders', '--for', 'motion designer')).out).toMatch(/deliver --order video .*--times w1=/);
    await run('deliver', '--order', 'video', '--file', 'media/film.mp4'); await run('deliver', '--order', 'music', '--file', 'media/music.wav');
    const { code, out } = await run(...MIX);
    expect(code).toBe(2);
    expect(out).toMatch(/deliver --order video .*--times/);
  });

  it('says at the end that the user went on without listening', async () => {
    await delivered();
    const sheet = read(); order(sheet, 'voice').chosen = 'Take A, 2026-12-25: the user accepted it without listening and said to go on'; save(sheet);
    expect((await run('check', '--done')).out).toMatch(/note +order voice: nobody heard the voice/);
    order(sheet, 'voice').chosen = 'the user declined to listen, 2026-12-25'; save(sheet);
    expect((await run('check', '--done')).out).toMatch(/note +order voice: nobody heard the voice/);
    order(sheet, 'voice').chosen = 'take 2, the user listened to both'; save(sheet);
    expect((await run('check', '--done')).out).not.toMatch(/nobody heard the voice/);
  });

  it('names the sound file when the speaker is only described', async () => {
    await delivered();
    const sheet = read(); order(sheet, 'voice').speaker = 'calm narrator'; sheet.theme.words[2]!.text = 'Good morning.'; save(sheet);
    const { out } = await run('orders', '--for', 'sound designer');
    expect(out).toMatch(/The same speaker as in media\/voice\.wav \(calm narrator\)/);
    expect(out).toMatch(/MAKE AGAIN: [^\n]*Good morning"\. w1, w2 did not change/);
  });

  it('wants new times with a new take', async () => {
    await delivered(); put('voice.wav', wav(15, 9));
    const { code, out } = await voice('--file', 'media/voice.wav');
    expect(code).toBe(2);
    expect(out).toMatch(/new.*w1, w2, w3/);
  });

  it('takes a corrected measurement of the same files without making the film old', async () => {
    await delivered();
    const { code, out } = await voice('--file', 'media/voice.wav', '--times', 'w1=0.56-3.96');
    expect(code, out).toBe(0);
    expect((await run('check')).out).not.toContain('AGAIN');
    expect((json('timeline.json').cues as Row[]).find(cue => cue.id === 'w1')).toMatchObject({ startFrame: 17 });
  });

  it('only notes crowded lines in an older sheet', async () => {
    const old = lamp(); old.schema = 'crew-sheet/1'; for (const key of ['language', 'where', 'format', 'loudness'] as const) delete old[key];
    old.screens[0]!.words = ['w1', 'w2']; old.screens[1]!.words = []; save(old);
    const { code, out } = await run('check');
    expect(code, out).toBe(0);
    expect(out).toMatch(/note +words: w1 and w2/);
  });
});
