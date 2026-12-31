// The crew sheet of the Skill workflow-creative-production: one file that the creatives of a piece share, and a script
// that refuses production while the theme, the screens, the orders or the shared tools do not fit together.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Row = Record<string, unknown>;
interface Sheet {
  schema: string; where?: string; format?: Row; job: string; seconds: number | null; theme: { says: string; feeling: string; words: Row[] };
  screens: Row[]; orders: Row[]; tools: Row[]; final: string; heard: string;
}
interface Finding { level: 'problem' | 'note'; where: string; say: string }
interface Crew {
  main(argv: string[], print?: (line: string) => void, deps?: { catalog?: unknown }): Promise<number>;
  checkSheet(sheet: Sheet): Finding[];
  mp4Facts(file: string): { video: boolean; sound: boolean; seconds: number | null } | null;
}

const SCRIPT = path.resolve('registry/skills/workflow-creative-production/scripts/crew.mjs');
const crew = await import(/* @vite-ignore */ pathToFileURL(SCRIPT).href) as Crew;

let project: string;
const sheetFile = (): string => path.join(project, 'media', 'crew.json');
const read = (): Sheet => JSON.parse(fs.readFileSync(sheetFile(), 'utf8')) as Sheet;
const save = (sheet: Sheet): void => { fs.mkdirSync(path.dirname(sheetFile()), { recursive: true }); fs.writeFileSync(sheetFile(), JSON.stringify(sheet)); };
const run = async (argv: string[], deps?: { catalog?: unknown }): Promise<{ code: number; out: string }> => {
  const lines: string[] = [];
  const code = await crew.main([...argv, '--project', project], line => lines.push(line), deps);
  return { code, out: lines.join('\n') };
};
const problems = (sheet: Sheet): string[] => crew.checkSheet(sheet).filter(item => item.level === 'problem').map(item => `${item.where}: ${item.say}`);
const notes = (sheet: Sheet): string[] => crew.checkSheet(sheet).filter(item => item.level === 'note').map(item => `${item.where}: ${item.say}`);

/** A 15-second film that is agreed: three screens, a clip, a music order and one spoken line. */
const agreed = (): Sheet => ({
  schema: 'crew-sheet/1', job: 'a 15-second film for a teapot', seconds: 15,
  theme: { says: 'Good tea needs no hurry.', feeling: 'calm, warm', words: [{ id: 'w1', text: 'Take your time.', use: 'spoken' }] },
  screens: [
    { id: 's1', from: 0, to: 5, see: 'She fills the teapot.', moves: 'Steam rises.', hear: 'water', words: [] },
    { id: 's2', from: 5, to: 10, see: 'She pours.', moves: 'The tea runs.', hear: 'pouring', words: ['w1'] },
    { id: 's3', from: 10, to: 15, see: 'The cup stands in the light.', moves: 'Slow push in.', hear: 'room', words: [] },
  ],
  orders: [
    { id: 'clips', craft: 'video', owner: 'motion designer', screens: ['s1', 's2', 's3'], action: 'fill, pour, wait', keep: 'her face and the teapot', words: ['w1'], from: [], file: '' },
    { id: 'score', craft: 'music', owner: 'sound designer', screens: ['s1', 's2', 's3'], style: 'solo piano', mood: 'calm', cues: [{ at: 5, what: 'the tea runs, a second voice enters' }, { at: 10, what: 'thins out' }], strongest: 's2', quiet: ['s3'], from: [], file: '' },
  ],
  tools: [
    { craft: 'video', kind: 'model', tool: 'ComfyUI', with: 'person-and-product', reason: '', open: 'none', yes: '', agreed: 'motion designer' },
    { craft: 'music', kind: 'code', tool: 'coded score', with: 'a sampled piano', reason: '', open: 'none', yes: '', agreed: 'sound designer' },
  ],
  final: '', heard: '',
});

/** The smallest mp4 that says what it holds: the two kinds of track and a length. */
const box = (type: string, ...parts: Buffer[]): Buffer => { const body = Buffer.concat(parts); const head = Buffer.alloc(8); head.writeUInt32BE(body.length + 8, 0); head.write(type, 4, 'latin1'); return Buffer.concat([head, body]); };
const track = (kind: string): Buffer => box('trak', box('mdia', box('hdlr', Buffer.concat([Buffer.alloc(8), Buffer.from(kind, 'latin1'), Buffer.alloc(13)]))));
const film = (kinds: string[], seconds: number): Buffer => {
  const header = Buffer.alloc(100); header.writeUInt32BE(1000, 12); header.writeUInt32BE(seconds * 1000, 16);
  return Buffer.concat([box('ftyp', Buffer.from('isom0000', 'latin1')), box('mdat', Buffer.alloc(40)), box('moov', box('mvhd', header), ...kinds.map(track))]);
};

beforeEach(() => { project = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-sheet-')); });
afterEach(() => { fs.rmSync(project, { recursive: true, force: true }); });

describe('a new sheet', () => {
  it('cuts the length into screens of about five seconds and lays out what each craft must say', async () => {
    const { code, out } = await run(['new', '--job', 'a film', '--seconds', '15', '--crafts', 'video,music,voice']);
    expect(code).toBe(0);
    const sheet = read();
    expect(sheet.screens.map(item => [item.from, item.to])).toEqual([[0, 5], [5, 10], [10, 15]]);
    expect(sheet.orders.map(item => [item.craft, item.owner])).toEqual([['video', 'motion designer'], ['music', 'sound designer'], ['voice', 'sound designer']]);
    expect(Object.keys(sheet.orders[1]!)).toEqual(expect.arrayContaining(['style', 'mood', 'cues', 'strongest', 'quiet']));
    expect(sheet.tools.map(item => item.craft)).toEqual(['video', 'music', 'voice']);
    expect(out).toContain('media/crew.json');
  });

  it('ends the last screen at the length when five does not divide it', async () => {
    await run(['new', '--job', 'a film', '--seconds', '12', '--crafts', 'video']);
    const screens = read().screens;
    expect(screens[0]!.from).toBe(0);
    expect(screens.at(-1)!.to).toBe(12);
    for (let i = 1; i < screens.length; i++) expect(screens[i]!.from).toBe(screens[i - 1]!.to);
  });

  it('is a row of pictures without a length for a team that makes no film', async () => {
    await run(['new', '--job', 'three posts', '--pictures', '3', '--crafts', 'picture']);
    expect(read().seconds).toBeNull();
    expect(read().screens).toHaveLength(3);
    expect(read().screens[0]).not.toHaveProperty('from');
  });

  it('never writes over a sheet that is there', async () => {
    save(agreed());
    const { code, out } = await run(['new', '--job', 'another', '--seconds', '5', '--crafts', 'video']);
    expect(code).toBe(2);
    expect(out).toContain('exists');
    expect(read().job).toBe('a 15-second film for a teapot');
  });

  it('refuses a craft that nobody has, and a length that is no number', async () => {
    expect((await run(['new', '--job', 'x', '--seconds', '15', '--crafts', 'dance'])).out).toContain('picture, video, music, effects, voice, 3d');
    expect((await run(['new', '--job', 'x', '--seconds', 'long', '--crafts', 'video'])).code).toBe(2);
    expect((await run(['new', '--job', 'x', '--crafts', 'video'])).code).toBe(2);
  });

  it('does not pass its own check before anybody has filled it in', async () => {
    await run(['new', '--job', 'a film', '--seconds', '15', '--crafts', 'video,music']);
    const { code, out } = await run(['check']);
    expect(code).toBe(1);
    expect(out).toContain('theme');
    expect(out).toContain('strongest');
  });
});

describe('the check before production', () => {
  it('passes the agreed sheet and prints the order of work', async () => {
    const sheet = agreed();
    sheet.orders.unshift({ id: 'still', craft: 'picture', owner: 'creative designer', screens: ['s1'], subject: 'her kitchen', frame: 'wide', style: 'photo', keep: 'nothing', from: [], file: '' });
    sheet.orders[1]!.from = ['still'];
    sheet.tools.push({ craft: 'picture', kind: 'model', tool: 'ComfyUI', with: 'quick-photo', reason: '', open: 'none', yes: '', agreed: 'creative designer' });
    save(sheet);
    const { code, out } = await run(['check']);
    expect(problems(sheet)).toEqual([]);
    expect(code).toBe(0);
    expect(out.indexOf('still')).toBeLessThan(out.indexOf('clips'));
  });

  it('refuses a theme without a sentence and screens with a gap or an empty picture', () => {
    const sheet = agreed();
    sheet.theme.says = '';
    sheet.screens[1]!.from = 6;
    sheet.screens[2]!.see = ' ';
    const found = problems(sheet).join('\n');
    expect(found).toMatch(/theme.*says/);
    expect(found).toMatch(/s2.*starts at 6.*ends at 5/);
    expect(found).toMatch(/s3.*see/);
  });

  it('refuses a film that ends before or after its length', () => {
    const sheet = agreed();
    sheet.screens[2]!.to = 14;
    expect(problems(sheet).join('\n')).toMatch(/ends at 14.*15/);
  });

  it('refuses "gentle music bed": music needs a style, a mood, cue points, one strongest screen and the quiet ones', () => {
    const sheet = agreed();
    sheet.orders[1] = { id: 'score', craft: 'music', owner: 'sound designer', screens: ['s1'], style: 'gentle music bed', mood: '', cues: [], strongest: '', quiet: [], from: [] };
    const found = problems(sheet).join('\n');
    for (const word of ['mood', 'cues', 'strongest', 'quiet']) expect(found, word).toContain(word);
  });

  it('takes exactly one strongest screen, and the tempo stays the choice of the sound designer', () => {
    const sheet = agreed();
    sheet.orders[1]!.strongest = ['s1', 's2'];
    expect(problems(sheet).join('\n')).toMatch(/strongest.*exactly one/);
    expect(problems(agreed()).join('\n')).not.toContain('tempo');
  });

  it('refuses one held tone as the music of a film', () => {
    for (const style of ['A single warm sustained tone, coded, no melody', 'a low drone', 'one long note under the picture']) {
      const sheet = agreed(); sheet.orders[1]!.style = style;
      expect(problems(sheet).join('\n')).toMatch(/order score: one held tone is not music/);
    }
    for (const style of ['solo piano, warm in tone', 'sparse piano without a melody in the first bars', 'harmonium over a drone, with a slow tune']) {
      const sheet = agreed(); sheet.orders[1]!.style = style;
      expect(problems(sheet).join('\n')).not.toContain('held tone');
    }
  });

  it('refuses a cue outside the film and says when no cue falls on a change of screen', () => {
    const sheet = agreed();
    sheet.orders[1]!.cues = [{ at: 22, what: 'end' }];
    expect(problems(sheet).join('\n')).toMatch(/22.*15/);
    sheet.orders[1]!.cues = [{ at: 7, what: 'a bell' }];
    expect(notes(sheet).join('\n')).toMatch(/change of screen/);
  });

  it('finds a spoken line that nobody makes, that two make, and that is too long for its screen', () => {
    const none = agreed(); none.orders[0]!.words = [];
    expect(problems(none).join('\n')).toMatch(/w1.*nobody/);
    const twice = agreed(); twice.orders.push({ id: 'say', craft: 'voice', owner: 'sound designer', screens: ['s2'], words: ['w1'], how: 'calm', from: [] }); twice.tools.push({ craft: 'voice', kind: 'model', tool: 'ComfyUI', with: 'x', reason: '', open: 'none', yes: '' });
    expect(problems(twice).join('\n')).toMatch(/w1.*clips.*say/);
    const long = agreed(); long.theme.words[0]!.text = Array(30).fill('word').join(' ');
    expect(problems(long).join('\n')).toMatch(/w1.*12 seconds.*5/);
  });

  it('refuses an order that waits for itself or for an order that is not there', () => {
    const circle = agreed(); circle.orders[0]!.from = ['score']; circle.orders[1]!.from = ['clips'];
    expect(problems(circle).join('\n')).toMatch(/wait for each other/);
    const gone = agreed(); gone.orders[0]!.from = ['still'];
    expect(problems(gone).join('\n')).toMatch(/still/);
  });

  it('wants somebody to make the picture of every screen', () => {
    const sheet = agreed();
    sheet.orders[0]!.screens = ['s1', 's2'];
    expect(problems(sheet).join('\n')).toMatch(/s3.*nobody/);
  });
});

describe('one shared model runtime', () => {
  const withVoice = (row: Row): Sheet => {
    const sheet = agreed();
    sheet.orders[0]!.words = [];
    sheet.orders.push({ id: 'say', craft: 'voice', owner: 'sound designer', screens: ['s2'], words: ['w1'], how: 'calm', from: [] });
    sheet.tools.push({ craft: 'voice', kind: 'model', tool: 'audio.cpp', with: 'Kokoro', reason: '', open: 'none', yes: '', agreed: 'sound designer', ...row });
    return sheet;
  };

  it('refuses a second one without a reason and takes it with one', () => {
    expect(problems(withVoice({})).join('\n')).toMatch(/audio\.cpp.*ComfyUI.*reason/);
    expect(problems(withVoice({ reason: 'ComfyUI has no checked voice workflow here' }))).toEqual([]);
  });

  it('does not count a version or another spelling as a second one', () => {
    expect(problems(withVoice({ tool: 'comfyui 0.49.0' }))).toEqual([]);
  });

  it('never refuses work in code', () => {
    const sheet = agreed();
    sheet.tools.push({ craft: 'video', kind: 'code', tool: 'HyperFrames', with: 'the title', reason: '', open: 'none', yes: '', agreed: 'motion designer' });
    expect(problems(sheet)).toEqual([]);
  });

  it('does not let a model runtime pass as code', () => {
    const sheet = agreed();
    sheet.tools[1] = { craft: 'music', kind: 'code', tool: 'audio.cpp', with: 'ACE', reason: '', open: 'none', yes: '' };
    expect(problems(sheet).join('\n')).toMatch(/audio\.cpp.*loads a model/);
  });

  it('wants a tool for every craft that has an order', () => {
    const sheet = agreed();
    sheet.tools.pop();
    expect(problems(sheet).join('\n')).toMatch(/music.*tool/);
  });

  it('waits for the user when a download, a cost or a licence is open', () => {
    expect(problems(withVoice({ tool: 'ComfyUI', open: 'download' })).join('\n')).toMatch(/ask the user.*download/);
    expect(problems(withVoice({ tool: 'ComfyUI', open: 'download', yes: 'yes, 4.8 GB, 2026-12-19' }))).toEqual([]);
    expect(problems(withVoice({ kind: 'service', tool: 'a voice service', open: 'none' })).join('\n')).toMatch(/ask the user.*service/);
  });

  it.each(['no', 'not yet', 'asked, waiting', 'ok for me, see chat', 'yesterday', 'yes?', 'yes/no', 'yes or no',
    'yes, but', 'yes, if', 'yes, unless', 'yes, once', 'YES, 4.8 GB if approved', '“yes” or no'])('refuses an unclear or negative answer: %s', yes => {
    const errors = problems(withVoice({ tool: 'ComfyUI', open: 'download', yes }));
    expect(errors.join('\n')).toContain(`"yes" holds "${yes}": write the user's yes with what it covers and the date, such as "yes, 4.8 GB, 2026-12-19", or choose another tool`);
  });

  it('checks service consent even with no open issue and accepts a quoted yes', () => {
    const service = { kind: 'service', tool: 'a voice service', open: 'none' };
    expect(problems(withVoice({ ...service, yes: 'no' })).join('\n')).toContain('"yes" holds "no"');
    for (const yes of ['YES', '"Yes, voice, 2026-12-19"', '“yes”, voice, 2026-12-19']) {
      expect(problems(withVoice({ ...service, yes }))).toEqual([]);
    }
    expect(problems(withVoice({ tool: 'ComfyUI', yes: '' }))).toEqual([]);
  });

  it.each(['yes, 4 GB or less, 2026-12-19', 'yes, download once, 2026-12-19', 'yes, voice or music from this service, 2026-12-19'])('keeps a clear yes that says what it covers: %s', yes => {
    expect(problems(withVoice({ tool: 'ComfyUI', open: 'download', yes }))).toEqual([]);
  });

  it('wants the decision of the lead when an owner objects', () => {
    expect(problems(withVoice({ tool: 'ComfyUI', objection: 'its voice lisps' })).join('\n')).toMatch(/objection.*decision/);
    expect(problems(withVoice({ tool: 'ComfyUI', objection: 'its voice lisps', decision: 'we take it, one line only' }))).toEqual([]);
  });
});

describe('a team without that craft', () => {
  it('keeps the order as open work and asks for no tool', () => {
    const sheet = agreed();
    sheet.orders[1]!.left = 'this team has no sound designer; digital-agency has one';
    sheet.tools.pop();
    expect(problems(sheet)).toEqual([]);
    expect(notes(sheet).join('\n')).toMatch(/score.*not made here/);
  });
});

describe('a film of several shots from a video model', () => {
  it('asks for one start picture, which the shots cut from', async () => {
    const bare = agreed(); bare.orders[0]!.from = [];
    expect(notes(bare).join('\n')).toMatch(/order clips: .*one start picture/);
    const still = agreed();
    still.orders.unshift({ id: 'still', craft: 'picture', owner: 'creative designer', screens: ['s1'], subject: 'her kitchen', frame: 'wide', style: 'photo', keep: 'nothing', from: [], file: '' });
    still.orders[1]!.from = ['still'];
    still.tools.push({ craft: 'picture', kind: 'model', tool: 'ComfyUI', with: 'x', reason: '', open: 'none', yes: '', agreed: 'creative designer' });
    expect(notes(still).join('\n')).not.toContain('start picture');
    const drawn = agreed(); drawn.tools[0]!.kind = 'code';
    expect(notes(drawn).join('\n')).not.toContain('start picture');
    save(still);
    expect((await run(['orders', '--for', 'clips'])).out).toMatch(/one take from the start picture alone, up to about 15 seconds/);
    const picture = (await run(['orders', '--for', 'still'])).out;
    expect(picture).toMatch(/first the place, empty.*then the person.*then the product/);
    expect(picture).toMatch(/where the body meets the table and the chair/);
    const clips = (await run(['orders', '--for', 'clips'])).out;
    expect(clips).toMatch(/Cut only where the story cuts/);
    expect(clips).toMatch(/A last picture only where a thing must end in an exact position/);
    expect(clips).not.toMatch(/one action for each shot|give the clip its last picture too/);
    expect(clips).toMatch(/small takes first.*enlarge only the chosen ones/i);
    expect(clips).toMatch(/two takes/);
  });

  it('lets the pose change in further pictures of the film, and keeps only who the person is', async () => {
    const page = fs.readFileSync('registry/skills/workflow-creative-production/examples/worked-example.md', 'utf8');
    const sheet = JSON.parse(/```json\r?\n([\s\S]*?)```/.exec(page)![1]!) as Sheet;
    sheet.orders.splice(1, 0, { ...sheet.orders[0]!, id: 'ends', from: ['still'], file: 'media/assets/full.png' });
    sheet.orders.find(order => order.id === 'clips')!.from = ['still', 'ends'];
    save(sheet);
    const last = (await run(['orders', '--for', 'ends'])).out;
    expect(last).not.toContain('This is the start picture');
    expect(last).toMatch(/eyes, head, shoulders, body and the free hand/);
    expect(last).toMatch(/Never write "keep the face" or "the pose exactly the same"/);
    expect(last).toMatch(/closes round/);
    expect(last).not.toContain('everything else in the still');
    const first = (await run(['orders', '--for', 'still'])).out;
    expect(first).toContain('This is the start picture');
    expect(first).toMatch(/hand that will do the work is in plain sight/);
    expect(first).not.toContain('eyes, head, shoulders');
  });

  it('is what the worked example shows', () => {
    const page = fs.readFileSync('registry/skills/workflow-creative-production/examples/worked-example.md', 'utf8');
    const sheet = JSON.parse(/```json\r?\n([\s\S]*?)```/.exec(page)![1]!) as Sheet;
    expect(crew.checkSheet(sheet)).toEqual([]);
    expect(sheet.orders.map(order => order.craft)).toEqual(['picture', 'video', 'music']);
    expect(sheet.orders[1]!.action).toMatch(/^One take/);
  });
});

describe('the orders', () => {
  it('never prints the meaning of the piece as if it were speech or writing', async () => {
    save(agreed());
    const { out } = await run(['orders', '--for', 'all']);
    expect(out).toContain('(the meaning, not words to speak or to write): Good tea needs no hurry.');
    expect(out).not.toMatch(/It says:|must say/);
    expect(out).toContain('the exact words: "Take your time." (spoken');
    const empty = agreed(); empty.theme.says = '';
    expect(problems(empty).join()).toMatch(/the meaning of the piece.*spoken or shown go into "words"/);
  });

  it('ask for an ending: the music comes to rest and the last word leaves room', async () => {
    save(agreed());
    expect((await run(['orders', '--for', 'score'])).out).toContain('It ends, it is not cut: the last note has died away at 15 s.');
    expect((await run(['orders', '--for', 'clips'])).out).toContain('The last spoken word is over by 14 s.');
    const silent = agreed(); silent.theme.words[0]!.use = 'shown'; save(silent);
    expect((await run(['orders', '--for', 'clips'])).out).not.toContain('last spoken word');
  });

  it('say first whether the sheet is agreed, so that no maker starts from a draft', async () => {
    const draft = agreed(); draft.tools[1]!.agreed = ''; save(draft);
    const early = await run(['orders', '--for', 'motion designer']);
    expect(early.code).toBe(0);
    expect(early.out.split('\n')[0]).toMatch(/^NOT AGREED YET: 1 point to settle.*make nothing/);
    expect(early.out).toContain('fill, pour, wait');
    save(agreed());
    expect((await run(['orders', '--for', 'motion designer'])).out.split('\n')[0]).toMatch(/^AGREED/);
  });

  it('prints one that can go into a brief as it is', async () => {
    save(agreed());
    const { code, out } = await run(['orders', '--for', 'sound designer']);
    expect(code).toBe(0);
    for (const part of ['Good tea needs no hurry.', 'solo piano', '5 s: the tea runs', 'strongest: s2', 'quiet: s3', 'coded score', '5 to 10 s']) expect(out, part).toContain(part);
    expect(out).not.toContain('person-and-product');
  });

  it('gives the exact words to the one who makes them, and warns that a video model talks where nobody speaks', async () => {
    save(agreed());
    const { out } = await run(['orders', '--for', 'video']);
    expect(out).toContain('"Take your time."');
    expect(out).toMatch(/silent/);
  });

  it('says who has orders when the name fits nobody', async () => {
    save(agreed());
    const { code, out } = await run(['orders', '--for', 'painter']);
    expect(code).toBe(2);
    expect(out).toContain('motion designer');
  });
});

describe('the tools that are ready', () => {
  const found = (name: string, state: string): unknown => ({ ours: [{ name, what: 'x', check: { state } }], templates: [{ name: 'a_standard_one', title: 't', pinned: null, check: { state: 'ready' } }] });
  const catalog = { async main(argv: string[], print: (line: string) => void): Promise<number> { print(JSON.stringify({ comfyui: '0.49.0', result: [argv[1] === 'image-to-video' ? found('video_h3_strong_movement', 'ready') : found('not_here', 'files missing')] })); return 0; } };

  it('are one table for all crafts, and only an empty row of a picture craft is filled', async () => {
    const sheet = agreed();
    sheet.tools = [{ craft: 'video', kind: '', tool: '', with: '', reason: '', open: 'none', yes: '' }, { craft: 'music', kind: '', tool: '', with: '', reason: '', open: 'none', yes: '' }];
    save(sheet);
    const { code, out } = await run(['lanes', '--write'], { catalog });
    expect(code).toBe(0);
    expect(out).toContain('video_h3_strong_movement');
    expect(read().tools[0]).toMatchObject({ kind: 'model', tool: 'ComfyUI', with: 'video_h3_strong_movement' });
    expect(read().tools[1]).toMatchObject({ kind: '', tool: '' });
    expect(out).toMatch(/music \(sound designer\)[\s\S]*a coded score/);
  });

  it('never offers a workflow whose files are missing as ready', async () => {
    save(agreed());
    const { out } = await run(['lanes'], { catalog });
    expect(out).toMatch(/not_here.*files missing/);
  });

  it('says so and goes on when the triage Skill is not installed', async () => {
    save(agreed());
    const { code, out } = await run(['lanes'], { catalog: null });
    expect(code).toBe(0);
    expect(out).toContain('creative-tech-triage is not installed');
  });
});

describe('the check at the end', () => {
  const done = (): Sheet => { const sheet = agreed(); sheet.orders[0]!.file = 'media/a.mp4'; sheet.orders[1]!.file = 'media/m.wav'; sheet.final = 'media/film.mp4'; sheet.heard = 'the sound designer'; return sheet; };
  const put = (name: string, bytes: Buffer): void => { fs.mkdirSync(path.join(project, 'media'), { recursive: true }); fs.writeFileSync(path.join(project, 'media', name), bytes); };

  it('passes one film with picture and sound of the right length', async () => {
    save(done()); put('a.mp4', film(['vide'], 15)); put('m.wav', Buffer.from('RIFF')); put('film.mp4', film(['vide', 'soun'], 15));
    const { code, out } = await run(['check', '--done']);
    expect(out).not.toContain('PROBLEM');
    expect(code).toBe(0);
  });

  it('refuses a film without sound, of another length, or a missing part', async () => {
    save(done()); put('a.mp4', film(['vide'], 15)); put('film.mp4', film(['vide'], 9));
    const { code, out } = await run(['check', '--done']);
    expect(code).toBe(1);
    expect(out).toMatch(/no sound/);
    expect(out).toMatch(/9(\.0)? seconds/);
    expect(out).toMatch(/m\.wav/);
  });

  it('wants to know who listened', async () => {
    const sheet = done(); sheet.heard = ''; save(sheet); put('a.mp4', film(['vide'], 15)); put('m.wav', Buffer.from('RIFF')); put('film.mp4', film(['vide', 'soun'], 15));
    expect((await run(['check', '--done'])).out).toMatch(/who listened/);
  });

  it('takes no file from outside the project', async () => {
    const sheet = done(); sheet.final = '../film.mp4'; save(sheet);
    expect((await run(['check', '--done'])).out).toMatch(/inside the project/);
  });

  it('reads nothing out of a file that is no film', () => {
    put('x.mp4', Buffer.from('not a film at all'));
    expect(crew.mp4Facts(path.join(project, 'media', 'x.mp4'))).toBeNull();
  });
});

describe('a broken sheet', () => {
  it('is named, not thrown', async () => {
    fs.mkdirSync(path.join(project, 'media')); fs.writeFileSync(sheetFile(), '{ "job": ');
    const { code, out } = await run(['check']);
    expect(code).toBe(2);
    expect(out).toContain('not valid JSON');
    expect((await run(['dance'])).code).toBe(2);
  });

  it('with a missing list gives findings and no crash', () => {
    expect(problems({ schema: 'crew-sheet/1', job: 'x', seconds: 15 } as unknown as Sheet).length).toBeGreaterThan(2);
  });
});

// Every case below came out of an independent review of the first version (2026-12-19).
describe('a sheet in a slightly wrong shape', () => {
  it('does not turn a film into a row of pictures when the length is a text', async () => {
    const sheet = agreed(); (sheet as unknown as Row).seconds = '15'; save(sheet);
    expect(problems(sheet).join('\n')).toMatch(/seconds.*number/);
    expect((await run(['check', '--done'])).code).toBe(1);
    (sheet as unknown as Row).seconds = null;
    expect(problems(sheet).join('\n')).toMatch(/seconds/);
  });

  it('names a list that is a text, and a text that is a list, instead of calling it empty', () => {
    const sheet = agreed(); sheet.orders[0]!.from = 'score'; sheet.orders[1]!.quiet = 's3'; sheet.orders[0]!.keep = ['her face'];
    const found = problems(sheet).join('\n');
    expect(found).toMatch(/order clips: "from" is a list/);
    expect(found).toMatch(/order score: "quiet" is a list/);
    expect(found).toMatch(/order clips: "keep" is one text/);
  });

  it('survives any craft name', async () => {
    for (const craft of ['constructor', 'toString', ['music'], null, 7]) {
      const sheet = agreed(); sheet.orders[1]!.craft = craft; save(sheet);
      expect((await run(['check'])).out, String(craft)).toContain('"craft" is one of');
      expect((await run(['orders', '--for', 'all'])).code).toBe(0);
      expect((await run(['lanes'], { catalog: null })).code).toBe(0);
    }
  });

  it('says so when a field has a name that nobody reads', () => {
    const sheet = agreed(); sheet.tools[0]!.objects = 'too slow';
    expect(notes(sheet).join('\n')).toMatch(/objects.*nobody reads/);
  });

  it('takes times that a script has added up', () => {
    const sheet = agreed(); sheet.screens[0]!.to = 5.000000000000001;
    expect(problems(sheet)).toEqual([]);
  });
});

describe('a proposal is no agreement', () => {
  it('waits for the answer of the owner after lanes --write', () => {
    const sheet = agreed(); sheet.tools[0]!.agreed = '';
    expect(problems(sheet).join('\n')).toMatch(/tool for video.*agreed/);
  });

  it('lays out the fields for an objection, the decision and an order that is left open', async () => {
    await run(['new', '--job', 'a film', '--seconds', '15', '--crafts', 'video']);
    expect(read().tools[0]).toMatchObject({ agreed: '', objection: '', decision: '' });
    expect(read().orders[0]).toMatchObject({ left: '' });
  });

  it('asks for one reason, whichever runtime is the second one', () => {
    const sheet = agreed();
    sheet.orders.push({ id: 'line', craft: 'voice', owner: 'sound designer', screens: ['s2'], how: 'calm', words: [], from: [], file: '' });
    sheet.tools = [{ craft: 'video', kind: 'model', tool: 'ComfyUI', reason: 'audio.cpp makes no video', agreed: 'x' }, { craft: 'music', kind: 'model', tool: 'audio.cpp', agreed: 'x' }, { craft: 'voice', kind: 'model', tool: 'audio.cpp v0.9.6', agreed: 'x' }];
    expect(problems(sheet)).toEqual([]);
  });

  it('knows one runtime by its two names', () => {
    const sheet = agreed();
    sheet.orders.push({ id: 'still', craft: 'picture', owner: 'creative designer', screens: ['s1'], subject: 'a', frame: 'b', style: 'c', keep: 'd', from: [], file: '' });
    sheet.tools = [{ craft: 'video', kind: 'model', tool: 'sd.cpp', agreed: 'x' }, { craft: 'music', kind: 'code', tool: 'a score', agreed: 'x' }, { craft: 'picture', kind: 'model', tool: 'stable-diffusion.cpp', agreed: 'x' }];
    expect(problems(sheet)).toEqual([]);
  });
});

describe('an order that this team cannot make', () => {
  it('needs the reason and the facts that are known, and no more', async () => {
    await run(['new', '--job', 'three posts', '--pictures', '3', '--crafts', 'picture,music']);
    const sheet = read();
    sheet.theme = { says: 'a', feeling: 'b', words: [] };
    for (const screen of sheet.screens) screen.see = 'x';
    sheet.where = 'our page';
    Object.assign(sheet.orders[0]!, { subject: 'a', frame: 'b', style: 'c', keep: 'd' });
    Object.assign(sheet.tools[0]!, { kind: 'model', tool: 'ComfyUI', agreed: 'creative designer' });
    sheet.orders[1]!.left = 'no sound creative here';
    expect(problems(sheet).join()).toMatch(/^order music: .*the user, who chooses/);
    sheet.orders[1]!.told = 'pictures without music, 2026-12-25';
    expect(problems(sheet)).toEqual([]);
    save(sheet);
    for (const name of ['1.png', '2.png']) fs.writeFileSync(path.join(project, 'media', name), 'x');
    expect((await run(['deliver', '--order', 'picture', '--file', 'media/1.png,media/2.png'])).code).toBe(0);
    expect((await run(['check', '--done'])).code).toBe(0);
    fs.rmSync(path.join(project, 'media', '2.png'));
    expect((await run(['check', '--done'])).out).toContain('2.png');
  });
});

describe('the order of work', () => {
  it('follows the crafts where no order waits for another', async () => {
    const sheet = agreed(); sheet.orders.reverse();
    sheet.orders.push({ id: 'still', craft: 'picture', owner: 'creative designer', screens: ['s1'], subject: 'a', frame: 'b', style: 'c', keep: 'd', from: [], file: '' });
    sheet.tools.push({ craft: 'picture', kind: 'model', tool: 'ComfyUI', agreed: 'x' }); save(sheet);
    const line = (await run(['check'])).out.split('\n').find(item => item.startsWith('Agreed'))!;
    expect(line.indexOf('still')).toBeLessThan(line.indexOf('clips'));
    expect(line.indexOf('clips')).toBeLessThan(line.indexOf('score'));
  });
});

describe('the ready tools, as the real index answers', () => {
  const answer = (over: Record<string, unknown>): { catalog: unknown } => ({ catalog: { async main(_argv: string[], print: (line: string) => void): Promise<number> { print(JSON.stringify({ comfyui: '0.49.0', result: [{ ours: [], templates: [], ...over }] })); return 0; } } });
  it('names a script of our own without saying that ComfyUI is silent', async () => {
    save(agreed());
    const { out } = await run(['lanes'], answer({ ours: [{ run: 'run-ideogram.mjs picture', what: 'a poster', check: null }] }));
    expect(out).toContain('run-ideogram.mjs picture');
    expect(out).not.toContain('does not answer');
  });
  it('goes on when the index breaks', async () => {
    save(agreed());
    const { code, out } = await run(['lanes'], { catalog: { async main(): Promise<number> { throw new Error('timeout'); } } });
    expect(code).toBe(0);
    expect(out).toContain('timeout');
  });
});

describe('a film file that is out of the ordinary', () => {
  const header = (units: number): Buffer => { const bytes = Buffer.alloc(100); bytes.writeUInt32BE(1000, 12); bytes.writeUInt32BE(units, 16); return box('mvhd', bytes); };
  const put = (bytes: Buffer): string => { const file = path.join(project, 'x.mp4'); fs.writeFileSync(file, bytes); return file; };
  it('has no known length when it is written in fragments', () => {
    for (const units of [0, 0xffffffff]) expect(crew.mp4Facts(put(Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', header(units), track('vide'), track('soun'))])))).toEqual({ video: true, sound: true, seconds: null });
  });
  it('is no film when it ends in the middle of its header', () => {
    const whole = Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', header(5000), track('vide'))]);
    expect(crew.mp4Facts(put(whole.subarray(0, whole.length - 10)))).toBeNull();
    expect(crew.mp4Facts(put(Buffer.concat([box('mdat', Buffer.alloc(64)), Buffer.from([0, 0, 0, 1]), Buffer.from('moov')])))).toBeNull();
  });
  it('is not taken through a link that leaves the project', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-outside-'));
    try {
      fs.writeFileSync(path.join(outside, 'film.mp4'), film(['vide', 'soun'], 15));
      const sheet = agreed(); sheet.final = 'media/out/film.mp4'; save(sheet);
      fs.symlinkSync(outside, path.join(project, 'media', 'out'), 'junction');
      expect((await run(['check', '--done'])).out).toMatch(/film\.mp4: name a file inside the project/);
    } finally { fs.rmSync(path.join(project, 'media', 'out'), { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); }
  });
});

// Found in four live runs with ordinary requests: three leads had to read this script to understand its answer.
describe('what the crews wrote in the live runs', () => {
  it('says how a word is written when it is a plain text, and does not blame the screens for it', () => {
    const sheet = agreed();
    (sheet.theme as { words: unknown }).words = ['Take your time.'];
    sheet.screens[1].words = ['Take your time.'];
    const found = problems(sheet);
    expect(found.filter(item => item.startsWith('theme.words'))).toEqual([expect.stringMatching(/"id": "w1", "text": .*"use": "spoken" or "shown"/)]);
    expect(found.join('\n')).not.toContain('not in the theme');
  });

  it('asks for the id when a screen or an order repeats the words themselves', () => {
    const sheet = agreed();
    sheet.screens[1].words = ['Take your time.'];
    sheet.orders[0].words = ['Take your time.'];
    const found = problems(sheet).join('\n');
    expect(found).toContain('screen s2: name the words by their id: w1');
    expect(found).toContain('order clips: name the words by their id: w1');
  });

  it('takes a supplied picture as an input, and names it in the order', async () => {
    const sheet = agreed();
    sheet.orders[0].from = ['assets/teapot.png'];
    expect(problems(sheet)).toEqual([]);
    save(sheet);
    const missing = await run(['check']);
    expect(missing.code).toBe(1);
    expect(missing.out).toContain('order clips: it uses assets/teapot.png, and there is no such file: name a supplied file, or the order that makes it');
    fs.mkdirSync(path.join(project, 'assets'));
    fs.writeFileSync(path.join(project, 'assets', 'teapot.png'), 'x');
    expect((await run(['check'])).code).toBe(0);
    expect((await run(['orders', '--for', 'video'])).out).toContain('input: assets/teapot.png (supplied)');
  });

  it('still refuses an order that is not there, and asks for the order and not for its file', () => {
    const sheet = agreed();
    sheet.orders[0].from = ['stills'];
    expect(problems(sheet).join('\n')).toContain('order clips: it waits for stills, and there is no such order');
    sheet.orders[0].from = [];
    sheet.orders[0].file = 'media/assets/clips.mp4';
    sheet.orders[1].from = ['media/assets/clips.mp4'];
    expect(problems(sheet).join('\n')).toContain('order score: it waits for the file of clips: name the order, "clips"');
  });

  it('tells the makers of pictures and clips to count the parts of what must stay the same', async () => {
    save(agreed());
    expect((await run(['orders', '--for', 'video'])).out).toMatch(/Compare .*"keep".* count its parts.*before the next shot/);
    expect((await run(['orders', '--for', 'music'])).out).not.toContain('count its parts');
  });

  it('says both shapes when the sheet is new', async () => {
    const { out } = await run(['new', '--job', 'x', '--seconds', '15', '--crafts', 'video,voice']);
    expect(out).toContain('"use": "spoken" or "shown"');
    expect(out).toMatch(/"from" takes .*orders.* supplied files/);
  });
});

describe('effects made in code', () => {
  const withEffects = (what: string, kind: string): Sheet => {
    const sheet = agreed();
    sheet.orders.push({ id: 'fx', craft: 'effects', owner: 'sound designer', screens: ['s2'], cues: [{ at: 6, what }], from: [], file: '' });
    sheet.tools.push({ craft: 'effects', kind, tool: kind === 'code' ? 'coded effects' : 'ComfyUI', with: '', reason: '', open: 'none', yes: '', agreed: 'sound designer' });
    return sheet;
  };

  it('are warned about water, steam and wind, which code can only make from noise', () => {
    for (const what of ['water pour and bubble hiss', 'Steam rises', 'a soft wind', 'tea is poured']) {
      const sheet = withEffects(what, 'code');
      expect(problems(sheet)).toEqual([]);
      expect(notes(sheet).join('\n'), what).toMatch(/order fx: .*6 s.*code makes it from noise.*hiss.*clip.*leave it out/);
    }
  });

  it('are left alone for a tick or a chime, and when they do not come from code', () => {
    expect(notes(withEffects('a soft ceramic clink and a chime', 'code')).join('\n')).not.toContain('noise');
    expect(notes(withEffects('window opens', 'code')).join('\n')).not.toContain('noise');
    expect(notes(withEffects('water pour', 'model')).join('\n')).not.toContain('noise');
  });

  it('are ordered few and quiet', async () => {
    save(withEffects('a chime', 'code'));
    expect((await run(['orders', '--for', 'fx'])).out).toMatch(/Few and quiet, under the music/);
  });
});

describe('the people and where they stand', () => {
  const anna: Row = { id: 'p1', who: 'a woman of about 70, slim, oval face, light skin, blue eyes, short silver hair, round glasses', wears: 'a sage cardigan, a cream shirt, brown trousers, brown slippers', from: '' };
  const ben: Row = { id: 'p2', who: 'a man of about 30, tall, a scar on the chin', wears: 'a blue shirt, black jeans, white trainers', from: '' };
  const at = (who: string, side = '', more: Row = {}): Row => ({ who, side, does: '', holds: '', ...more });
  /** The agreed film drawn in code, so that the advice about a start picture for a video model stays out of the way. */
  const drawn = (): Sheet => { const sheet = agreed(); Object.assign(sheet.tools[0]!, { kind: 'code', tool: 'HyperFrames' }); return sheet; };
  /** The same film with a cast, both in the kitchen on every screen. */
  const staged = (): Sheet & { cast: Row[] } => {
    const sheet = drawn() as Sheet & { cast: Row[] };
    sheet.cast = [{ ...anna }, { ...ben }];
    for (const screen of sheet.screens) Object.assign(screen, { place: 'her kitchen', stage: [at('p1', 'left'), at('p2', 'right')] });
    return sheet;
  };
  const found = (sheet: Sheet): string => problems(sheet).join('\n');

  it('is laid out by new, for films and for pictures', async () => {
    for (const size of [['--seconds', '10'], ['--pictures', '2']]) {
      fs.rmSync(path.join(project, 'media'), { recursive: true, force: true });
      await run(['new', '--job', 'x', ...size, '--crafts', 'picture']);
      const sheet = read() as Sheet & { cast: Row[] };
      expect(sheet.cast).toEqual([]);
      expect(sheet.screens[0]).toMatchObject({ place: '', stage: [] });
    }
  });

  it('passes a sheet with everybody described and placed', () => {
    expect(crew.checkSheet(staged())).toEqual([]);
  });

  it('refuses a person without "who" or "wears", and two with one id', () => {
    const sheet = staged();
    sheet.cast[0]!.wears = ' ';
    sheet.cast[1]!.who = '';
    expect(found(sheet)).toContain('cast p1: empty: wears');
    expect(found(sheet)).toContain('cast p2: empty: who');
    const twice = staged(); twice.cast[1]!.id = 'p1';
    expect(found(twice)).toContain('cast: each one needs its own id');
  });

  it('refuses a stage row for nobody, an unknown side and a person who stands twice', () => {
    const sheet = staged();
    sheet.screens[0]!.stage = [at('p9', 'left')];
    sheet.screens[1]!.stage = [at('p1', 'middle')];
    sheet.screens[2]!.stage = [at('p1', 'left'), at('p1', 'right')];
    expect(found(sheet)).toContain('screen s1: "p9" in "stage" is nobody from the "cast"');
    expect(found(sheet)).toContain('screen s2: "side" of p1 is left, centre or right');
    expect(found(sheet)).toContain('screen s3: p1 is in "stage" twice');
  });

  it('wants a side of their own for each of two or three people, and no side for one alone', () => {
    const none = staged(); none.screens[0]!.stage = [at('p1', 'left'), at('p2')];
    expect(found(none)).toContain('screen s1: two or more people: give each one a "side"');
    const same = staged(); same.screens[0]!.stage = [at('p1', 'left'), at('p2', 'left')];
    expect(found(same)).toContain('screen s1: p1 and p2 are both on the left: each one needs its own side');
    const alone = staged(); for (const screen of alone.screens) screen.stage = [at('p1')];
    expect(found(alone)).toBe('');
  });

  it('lets sides repeat only when there are more people than sides', () => {
    const sheet = staged();
    sheet.cast.push({ ...ben, id: 'p3' }, { ...ben, id: 'p4' });
    sheet.screens[0]!.stage = [at('p1', 'left'), at('p2', 'left'), at('p3', 'centre'), at('p4', 'right')];
    for (const screen of sheet.screens.slice(1)) screen.stage = [];
    sheet.screens[1]!.see = 'The pot.'; sheet.screens[2]!.see = 'The cup.';
    expect(found(sheet)).toBe('');
  });

  it('refuses two people who swap sides in the same place without a reason', () => {
    const sheet = staged();
    sheet.screens[1]!.stage = [at('p1', 'right'), at('p2', 'left')];
    sheet.screens[2]!.stage = [at('p1', 'right'), at('p2', 'left')];
    expect(found(sheet)).toBe('screen s2: p1 and p2 swapped sides since screen s1: the camera jumped to the other side of them. Keep the sides, or say in "crosses" why they changed');
    sheet.screens[1]!.crosses = 'she walks round the table';
    expect(found(sheet)).toBe('');
  });

  it('lets sides change with another place, without a place, and when nobody passes the other', () => {
    const moved = staged();
    moved.screens[1]!.stage = moved.screens[2]!.stage = [at('p1', 'right'), at('p2', 'left')];
    moved.screens[1]!.place = moved.screens[2]!.place = 'the garden';
    expect(found(moved)).toBe('');
    for (const screen of moved.screens) screen.place = '';
    expect(found(moved)).toBe('');
    const closer = staged(); closer.screens[1]!.stage = [at('p1', 'left'), at('p2', 'centre')];
    expect(found(closer)).toBe('');
  });

  it.each(['She pours.', 'HE waits.', 'A woman sits.', "The woman's cup.", 'Two men talk.', 'A girl and a boy.', 'A child laughs.', 'People walk by.', 'A couple dances.', 'One person, seen from behind.'])('wants a stage for a screen that names a person: %s', words => {
    const sheet = staged();
    for (const key of ['see', 'moves']) {
      sheet.screens[0]!.see = 'The pot.'; sheet.screens[0]!.moves = 'Steam rises.';
      sheet.screens[0]![key] = words; sheet.screens[0]!.stage = [];
      expect(found(sheet), key).toMatch(/^screen s1: "see" or "moves" names a person \(".+"\), and "stage" is empty/);
    }
  });

  it('sees nothing of this in a film or a picture without people', async () => {
    await run(['new', '--job', 'a can', '--seconds', '5', '--crafts', 'video']);
    const sheet = read();
    sheet.theme = { says: 'Cold.', feeling: 'fresh', words: [] };
    Object.assign(sheet.screens[0]!, { see: 'The can turns. Water runs down its side.', moves: 'The hand pours. A manual pump, a human scale, a snowman, a man-made shelf, the theatre, seen in person.', hear: 'ice' });
    Object.assign(sheet, { where: 'our page', format: { fps: 30, width: 1920, height: 1080 } });
    Object.assign(sheet.orders[0]!, { action: 'turn', keep: 'the can' });
    Object.assign(sheet.tools[0]!, { kind: 'code', tool: 'HyperFrames', agreed: 'motion designer' });
    expect(crew.checkSheet(sheet)).toEqual([]);
    save(sheet);
    const { out } = await run(['orders', '--for', 'video']);
    expect(out).not.toMatch(/word for word|Place:|cast|stage/);
    const old = drawn(); old.screens[0]!.see = old.screens[1]!.see = 'The can turns.';
    expect(crew.checkSheet(old)).toEqual([]);
  });

  it('only notes a person in an older film without a cast, and an unused cast row', () => {
    const old = drawn();
    expect(problems(old)).toEqual([]);
    expect(notes(old)).toEqual([expect.stringMatching(/^cast: a person is in the words and the sheet has no "cast".*"wears".*"stage"/)]);
    const sheet = staged();
    sheet.cast.push({ ...ben, id: 'p3' });
    expect(problems(sheet)).toEqual([]);
    expect(notes(sheet)).toEqual(['cast p3: no screen has this person in its "stage"']);
  });

  it('names a list that is no list, and a field that nobody reads', () => {
    const sheet = staged();
    (sheet as unknown as Row).cast = 'Anna';
    sheet.screens[0]!.stage = 'p1';
    expect(found(sheet)).toContain('cast: the cast is a list: [ ... ]');
    expect(found(sheet)).toContain('screen s1: "stage" is a list');
    const odd = staged(); odd.cast[0]!.shoes = 'brown'; odd.screens[0]!.stage = [at('p1', 'left', { mood: 'up' }), at('p2', 'right')];
    expect(notes(odd).join('\n')).toMatch(/cast p1: "shoes" is a field that nobody reads/);
    expect(notes(odd).join('\n')).toMatch(/screen s1: "mood" is a field that nobody reads/);
  });

  it('takes the picture of a person as it takes an input of an order', async () => {
    const sheet = staged(); sheet.cast[0]!.from = 'assets/anna.png'; sheet.cast[1]!.from = 'score'; save(sheet);
    expect((await run(['check'])).out).toContain('cast p1: it uses assets/anna.png, and there is no such file');
    fs.mkdirSync(path.join(project, 'assets'));
    fs.writeFileSync(path.join(project, 'assets', 'anna.png'), 'x');
    expect((await run(['check'])).code).toBe(0);
    sheet.cast[0]!.from = 'portrait';
    expect(found(sheet)).toContain('cast p1: it waits for portrait, and there is no such order');
  });

  it('puts the full words of each person into the picture and video orders', async () => {
    const sheet = staged();
    sheet.cast[0]!.from = 'assets/anna.png';
    sheet.screens[0]!.stage = [at('p1', 'left', { does: 'pours', holds: 'the pot' }), at('p2', 'right')];
    save(sheet);
    const { out } = await run(['orders', '--for', 'video']);
    expect(out).toContain('  Place: her kitchen');
    expect(out).toContain(`  p1, say this in every shot, word for word: ${anna.who}. Wears: ${anna.wears}. Picture: assets/anna.png. Side: left. Does: pours. Holds: the pot.`);
    expect(out).toContain(`  p2, say this in every shot, word for word: ${ben.who}. Wears: ${ben.wears}. Side: right.`);
    expect(out.split(String(anna.wears))).toHaveLength(4);
    expect((await run(['orders', '--for', 'score'])).out).not.toContain('word for word');
  });
});

/** The orders send the maker to a page: it has to be there. */
const REPO = path.resolve(__dirname, '..');

describe('the places and things that return', () => {
  const RADIO = 'an old table radio, a chestnut brown wooden case, a square loudspeaker on the left, a black glass dial on the right, two ivory knobs';
  const SHOP = 'a repair workshop, a long dark workbench across the picture, a green lamp on its left end, a tall window in the left wall';
  const at = (who: string, side: string, more: Row = {}): Row => ({ who, side, does: '', holds: '', spot: 'behind the bench', turned: '', looks: 'at the radio', ...more });
  type Kept = Sheet & { cast: Row[]; places: Row[]; things: Row[] };
  /** Three screens in one workshop with one radio, made by a video model from three pictures. */
  const kept = (): Kept => {
    const sheet = agreed() as Kept;
    sheet.cast = [{ id: 'p1', who: 'a woman of fifty', wears: 'a green shirt, blue jeans', from: '' }, { id: 'p2', who: 'a man of sixty', wears: 'a red cardigan, grey trousers', from: '' }];
    sheet.places = [{ id: 'shop', what: SHOP, from: 'shop-picture' }];
    sheet.things = [{ id: 'radio', what: RADIO, from: 'radio-picture' }];
    for (const screen of sheet.screens) Object.assign(screen, { place: 'shop', things: ['radio'], camera: 'in front of the bench, facing the shelves', stage: [at('p1', 'left'), at('p2', 'right')] });
    const video = sheet.orders.find(order => order.craft === 'video')!;
    const picture = (id: string): Row => ({ id, craft: 'picture', owner: 'creative designer', screens: ['s1'], words: [], from: [], subject: id, frame: 'wide', style: 'photo', keep: 'nothing yet' });
    sheet.orders.push(picture('shop-picture') as never, picture('radio-picture') as never);
    video.from = [...((video.from as string[] | undefined) ?? []), 'shop-picture', 'radio-picture'];
    if (!sheet.tools.some(row => row.craft === 'picture')) sheet.tools.push({ ...sheet.tools.find(row => row.craft === 'video')!, craft: 'picture' });
    return sheet;
  };
  const found = (sheet: Sheet): string => problems(sheet).join('\n');

  it('are laid out by new, empty', async () => {
    await run(['new', '--job', 'x', '--seconds', '10', '--crafts', 'video']);
    const sheet = read() as Kept;
    expect([sheet.places, sheet.things]).toEqual([[], []]);
    expect(sheet.screens[0]).toMatchObject({ place: '', camera: '', things: [], stage: [] });
  });

  it('pass when each has one description and one picture', () => {
    expect(crew.checkSheet(kept())).toEqual([]);
  });

  it('are refused without a description', () => {
    const sheet = kept(); sheet.places[0]!.what = ' '; sheet.things[0]!.what = '';
    expect(found(sheet)).toContain('place shop: empty: what');
    expect(found(sheet)).toContain('thing radio: empty: what');
    const loose = kept(); loose.places = [];
    expect(found(loose)).toMatch(/^places: "shop" is the place of s1, s2.* and no row describes it/m);
    const unknown = kept(); unknown.screens[0]!.things = ['lamp'];
    expect(found(unknown)).toContain('screen s1: "lamp" in "things" is no row of "things"');
  });

  it('are found in what two screens hold in the same words', () => {
    const sheet = kept();
    sheet.screens[0]!.stage = [at('p1', 'left', { holds: 'The red cup.' }), at('p2', 'right')];
    expect(found(sheet)).toBe('');
    sheet.screens[1]!.stage = [at('p1', 'left'), at('p2', 'right', { holds: 'a red cup' })];
    expect(found(sheet)).toMatch(/^things: "red cup" is held in s1, s2 and no row describes it/m);
    sheet.things.push({ id: 'red cup', what: 'a red cup with one handle', from: 'radio-picture' });
    expect(found(sheet)).toBe('');
  });

  it('are found under an arm, as in the story film, and a film without any is reminded', () => {
    const sheet = kept(); sheet.things = [];
    for (const screen of sheet.screens) screen.things = [];
    sheet.screens[0]!.stage = [at('p1', 'left'), at('p2', 'right', { holds: 'an old brown wooden radio' })];
    expect(found(sheet)).toBe('');
    expect(notes(sheet)).toEqual([expect.stringMatching(/^things: the list is empty: name what is seen in more than one shot/)]);
    sheet.screens[2]!.stage = [at('p1', 'left'), at('p2', 'right', { holds: 'the old brown wooden radio under his left arm' })];
    expect(found(sheet)).toMatch(/^things: "old brown wooden radio" is held in s1, s3 and no row describes it/m);
    sheet.things = [{ id: 'old brown wooden radio', what: RADIO, from: 'radio-picture' }];
    expect(found(sheet)).toBe('');
  });

  it('need a picture when a video model makes the film, and only then', () => {
    const sheet = kept(); sheet.places[0]!.from = ''; sheet.things[0]!.from = '';
    expect(found(sheet)).toMatch(/^place shop: it returns in s1, s2.* and has no picture/m);
    expect(found(sheet)).toMatch(/^thing radio: it returns in s1, s2.* and has no picture/m);
    for (const row of sheet.tools) if (row.craft === 'video') Object.assign(row, { kind: 'code', tool: 'HyperFrames' });
    expect(found(sheet)).toBe('');
  });

  it('send their picture to the maker of the clips', () => {
    const sheet = kept(); const video = sheet.orders.find(order => order.craft === 'video')!;
    video.from = (video.from as string[]).filter(id => id !== 'radio-picture');
    expect(found(sheet)).toMatch(/order .*: the picture of the thing radio comes from the order radio-picture: name it in "from"/);
    const wrong = kept(); wrong.places[0]!.from = 'nowhere';
    expect(found(wrong)).toContain('place shop: it waits for nowhere, and there is no such order');
  });

  /** The same film; its second screen is a close shot with a picture of its own, made from the first picture of the place. */
  const withView = (): Kept => {
    const sheet = kept(); const video = sheet.orders.find(order => order.craft === 'video')!;
    Object.assign(sheet.screens[1]!, { see: 'Medium close-up of the woman.', view: 'close' });
    sheet.places[0]!.views = [{ id: 'close', what: 'the left end of the bench with the lamp', from: 'shop-close' }];
    sheet.orders.push({ ...sheet.orders.find(order => order.id === 'shop-picture')!, id: 'shop-close', from: ['shop-picture'] });
    video.from = [...(video.from as string[]), 'shop-close'];
    return sheet;
  };

  it('have one picture for each view, made from the first, and the shot names it', () => {
    expect(crew.checkSheet(withView())).toEqual([]);
    const unknown = withView(); unknown.screens[1]!.view = 'from the door';
    expect(found(unknown)).toContain('screen s2: "from the door" in "view" is no row of "views" of the place shop');
    const empty = withView(); empty.places[0]!.views = [{ id: 'close', what: '', from: '' }];
    expect(found(empty)).toContain('place shop, view close: empty: what, from');
    const missing = withView(); const video = missing.orders.find(order => order.craft === 'video')!;
    video.from = (video.from as string[]).filter(id => id !== 'shop-close');
    expect(found(missing)).toMatch(/the picture of the place shop, view close comes from the order shop-close: name it in "from"/);
    const closeOnly = withView(); const first = closeOnly.orders.find(order => order.craft === 'video')!;
    closeOnly.orders.push({ ...first, id: 'close-clip', screens: ['s2'], words: [], from: ['shop-close', 'radio-picture'] });
    first.screens = (first.screens as string[]).filter(id => id !== 's2');
    expect(found(closeOnly)).not.toContain('the picture of the place shop comes from');
    const other = withView(); other.orders.find(order => order.id === 'shop-close')!.from = [];
    expect(found(other)).toMatch(/^order shop-close: it shows the place shop in another view and is not made from its first picture: name shop-picture in "from"/m);
  });

  it('get a note when a close shot points to the wide picture, and only then', () => {
    const sheet = kept(); sheet.screens[1]!.see = 'Medium close-up of the woman.';
    expect(found(sheet)).toBe('');
    expect(notes(sheet)).toEqual([expect.stringMatching(/^place shop: s2 is a close shot and takes the wide picture/)]);
    expect(notes(withView())).toEqual([]);
    for (const screen of sheet.screens) screen.see = 'Close-up of the hands.';
    expect(notes(sheet)).toEqual([]);
    for (const row of sheet.tools) if (row.craft === 'video') Object.assign(row, { kind: 'code', tool: 'HyperFrames' });
    sheet.screens[0]!.see = 'Wide shot.';
    expect(notes(sheet).join()).not.toContain('close shot');
  });

  /** The same film from the user's own pictures: a real room in two views, a real product, a real person. No picture is ordered. */
  const supplied = (): Kept => {
    const sheet = withView(); const video = sheet.orders.find(order => order.craft === 'video')!;
    sheet.orders = sheet.orders.filter(order => order.craft !== 'picture'); video.from = [];
    sheet.tools = sheet.tools.filter(row => row.craft !== 'picture');
    sheet.cast[0]!.from = 'assets/woman.png'; sheet.places[0]!.from = 'assets/shop.png'; sheet.things[0]!.from = 'assets/radio.png';
    (sheet.places[0]!.views as Row[])[0]!.from = 'assets/shop-close.png';
    return sheet;
  };
  const REFERENCE = 'A picture of one person, place or thing is a reference, not a start picture', TAKES = 'Plan more than one take of each close shot with a person (s2)', START = 'one take from the start picture alone';
  const clips = async (sheet: Sheet): Promise<string> => { save(sheet); return (await run(['orders', '--for', 'video'])).out; };

  it('count the same when the user supplies the pictures', async () => {
    expect(crew.checkSheet(supplied())).toEqual([]);
    const out = await clips(supplied());
    expect(out).toContain(REFERENCE); expect(out).toContain(TAKES); expect(out).not.toContain(START);
    // one supplied picture is enough, whatever it shows
    const rowsOf = (sheet: Kept): Row[] => [sheet.cast[0]!, sheet.places[0]!, (sheet.places[0]!.views as Row[])[0]!, sheet.things[0]!];
    for (const only of [0, 1, 2, 3]) {
      const sheet = supplied(); rowsOf(sheet).forEach((row, i) => { if (i !== only) row.from = ''; });
      const one = await clips(sheet);
      expect(one, String(only)).toContain(REFERENCE); expect(one, String(only)).toContain(TAKES);
    }
    // one supplied, one ordered
    const mixed = withView(); mixed.things[0]!.from = 'assets/radio.png';
    mixed.orders = mixed.orders.filter(order => order.id !== 'radio-picture');
    const video = mixed.orders.find(order => order.craft === 'video')!; video.from = (video.from as string[]).filter(id => id !== 'radio-picture');
    expect(crew.checkSheet(mixed)).toEqual([]);
    const both = await clips(mixed);
    expect(both).toContain(REFERENCE); expect(both).toContain(TAKES); expect(both).not.toContain(START);
  });

  it('take a supplied picture only for the screens that show it, for one row, and for a film from a model', async () => {
    const shared = supplied(); shared.cast[0]!.from = '';
    for (const row of [shared.places[0]!, (shared.places[0]!.views as Row[])[0]!, shared.things[0]!]) row.from = 'assets/all.png';
    expect(notes(shared)).toEqual([]);
    const start = await clips(shared);
    expect(start).not.toContain(REFERENCE); expect(start).not.toContain(TAKES); expect(start).toContain(START);
    const elsewhere = supplied(); const video = elsewhere.orders.find(order => order.craft === 'video')!;
    elsewhere.screens[2]!.place = 'street'; elsewhere.screens[2]!.things = []; elsewhere.screens[2]!.stage = [at('p2', 'right')];
    video.screens = ['s1', 's2']; elsewhere.orders.push({ ...video, id: 'last', screens: ['s3'], words: [] });
    save(elsewhere);
    const [, first, last] = (await run(['orders', '--for', 'video'])).out.split('\nORDER ');
    expect(first).toContain(REFERENCE); expect(last).toMatch(/^last/); expect(last).not.toContain(REFERENCE);
    const drawn = supplied(); for (const row of drawn.tools) if (row.craft === 'video') Object.assign(row, { kind: 'code', tool: 'HyperFrames' });
    const code = await clips(drawn);
    expect(code).not.toContain(REFERENCE); expect(code).not.toContain(TAKES);
  });

  it('still ask for a start picture when a place or a returning thing has no picture', () => {
    const NOTE = /order \S+: several shots from a video model and no picture order/;
    const place = supplied(); place.places[0]!.from = '';
    expect(notes(place).join('\n')).toMatch(NOTE);
    const thing = supplied(); thing.things[0]!.from = '';
    expect(notes(thing).join('\n')).toMatch(NOTE);
    const once = supplied(); once.things[0]!.from = ''; once.screens[1]!.things = []; once.screens[2]!.things = [];
    expect(notes(once).join('\n')).not.toMatch(NOTE);
    const view = supplied(); (view.places[0]!.views as Row[])[0]!.from = '';
    expect(notes(view).join('\n')).toMatch(NOTE);
    const people = supplied(); people.places = []; people.things = [];
    for (const screen of people.screens) Object.assign(screen, { place: '', things: [], view: '' });
    expect(notes(people).join('\n')).toMatch(NOTE);
  });

  it('send the picture of its view to each shot, and say how many people are in the frame', async () => {
    const sheet = withView(); sheet.screens[1]!.stage = [at('p1', 'left')];
    save(sheet);
    const { out } = await run(['orders', '--for', 'video']);
    expect(out.match(/Picture: the file of shop-picture\./g)).toHaveLength(sheet.screens.length - 1);
    expect(out).toContain(`word for word: ${SHOP}. In this shot: the left end of the bench with the lamp. Picture: the file of shop-close.`);
    expect(out.match(/Write: "One person is in the frame: \.\.\."/g)).toHaveLength(1);
    expect(out.match(/Write: "Two people are in the frame: \.\.\."/g)).toHaveLength(sheet.screens.length - 1);
    expect(out.match(/Plan more than one take of each close shot with a person \(s2\)/g)).toHaveLength(1);
    save(kept());
    expect((await run(['orders', '--for', 'video'])).out).not.toContain('Plan more than one take');
    save(sheet);
    const pictures = (await run(['orders', '--for', 'picture'])).out;
    expect(pictures).toMatch(/This picture shows the place shop again, empty, in another view: the left end of the bench with the lamp\. Make it from its first picture/);
    expect(pictures).not.toContain('These are further pictures of the same film');
  });

  it('ask for the glance of each person, and only note a missing spot or camera', () => {
    const sheet = kept(); sheet.screens[0]!.stage = [at('p1', 'left', { looks: '' }), at('p2', 'right')];
    expect(found(sheet)).toMatch(/^screen s1: nothing says where p1 looks/m);
    const loose = kept(); delete loose.screens[1]!.camera; loose.screens[0]!.stage = [at('p1', 'left', { spot: '' }), at('p2', 'right')];
    expect(found(loose)).toBe('');
    expect(notes(loose)).toEqual([expect.stringMatching(/^screens: no spot for a person or no camera in s1, s2:/)]);
  });

  it('refuse a spot that jumps to the other side between two neighbours in one place', () => {
    const sheet = kept();
    sheet.screens[0]!.stage = [at('p1', 'left', { spot: 'behind the left end of the bench' })];
    sheet.screens[1]!.stage = [at('p1', 'left', { spot: 'at the right end of the bench' })];
    expect(found(sheet)).toMatch(/^screen s2: p1 stands "behind the left end of the bench" in screen s1 and "at the right end of the bench" here/m);
    sheet.screens[1]!.crosses = 'she walked round the bench';
    expect(found(sheet)).toBe('');
    delete sheet.screens[1]!.crosses; sheet.screens[1]!.place = 'the street';
    expect(found(sheet)).not.toContain('stands "behind');
  });

  it('ask nothing of a piece with one shot, or of an older sheet', () => {
    const sheet = kept();
    const one = { ...sheet, seconds: Number(sheet.screens[0]!.to), screens: [{ ...sheet.screens[0]!, see: 'The can turns.', place: 'a kitchen', things: [], camera: '', stage: [] }], cast: [], places: [], things: [] } as unknown as Kept;
    expect(found(one)).not.toMatch(/place|thing|looks|camera/);
    const old = kept() as Partial<Kept> & Sheet; delete old.places; delete old.things;
    for (const screen of old.screens) { delete screen.things; delete screen.camera; screen.stage = [{ who: 'p1', side: 'left', does: '', holds: 'the radio' }]; }
    expect(problems(old)).toEqual([]);
    expect(notes(old).join('\n')).toMatch(/places: "shop" is the place of s1, s2/);
  });

  it('ask nothing of a film in one take, however many screens it has', () => {
    const sheet = kept(); const video = sheet.orders.find(order => order.craft === 'video')!;
    sheet.places = []; sheet.things = []; sheet.orders = sheet.orders.filter(order => order.craft !== 'picture'); video.from = [];
    for (const screen of sheet.screens) { screen.things = []; delete screen.camera; screen.stage = [at('p1', 'left', { looks: '', spot: '', holds: 'the radio' })]; }
    expect(found(sheet)).toMatch(/places: "shop"[\s\S]*things: "radio"[\s\S]*nothing says where p1 looks/);
    video.action = 'One take of 15 seconds, without a cut.';
    expect(found(sheet)).toBe('');
    video.screens = ['s1', 's2'];
    sheet.orders.push({ ...video, id: 'last', screens: ['s3'], words: [], action: 'he waves' });
    expect(found(sheet)).toMatch(/^places: "shop" is the place of s1, s2, s3/m);
  });

  it('stand in every picture and video order in the same words, with the picture', async () => {
    const sheet = kept(); sheet.orders.find(order => order.id === 'shop-picture')!.file = 'assets/shop.png';
    fs.mkdirSync(path.join(project, 'assets'), { recursive: true }); fs.writeFileSync(path.join(project, 'assets', 'shop.png'), 'x');
    sheet.screens[0]!.stage = [at('p1', 'left', { spot: 'behind the left end of the bench', turned: 'to the man', looks: 'at the radio' }), at('p2', 'right')];
    save(sheet);
    const { out } = await run(['orders', '--for', 'video']);
    expect(out.split(`  The place shop, say this in every shot, word for word: ${SHOP}. Picture: assets/shop.png.`)).toHaveLength(sheet.screens.length + 1);
    expect(out.split(`  The thing radio, say this in every shot, word for word: ${RADIO}. Picture: the file of radio-picture.`)).toHaveLength(sheet.screens.length + 1);
    expect(out).toContain('  Camera: in front of the bench, facing the shelves.');
    expect(out).toContain('Side: left. Spot: behind the left end of the bench. Turned: to the man. Looks: at the radio.');
    const [, page, skill] = /read (references\/\S+\.md) of the Skill ([a-z-]+)/.exec(out)!;
    expect(fs.existsSync(path.join(REPO, 'registry', 'skills', skill!, page!))).toBe(true);
    expect(out.match(/In a close shot name only the clothes that the frame shows/g)).toHaveLength(1);
    expect(out).not.toContain('one take from the start picture alone');
    const pictures = (await run(['orders', '--for', 'picture'])).out;
    expect(pictures).toContain('This picture shows the place shop alone, empty, without people');
    expect(pictures).toContain('This picture shows the thing radio alone');
    expect(pictures).not.toContain('This is the start picture of the film');
  });
});
