// The crew sheet of the Skill workflow-creative-production: one file that the creatives of a piece share, and a script
// that refuses production while the theme, the screens, the orders or the shared tools do not fit together.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Row = Record<string, unknown>;
interface Sheet {
  schema: string; job: string; seconds: number | null; theme: { says: string; feeling: string; words: Row[] };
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
    Object.assign(sheet.orders[0]!, { subject: 'a', frame: 'b', style: 'c', keep: 'd', file: ['media/1.png', 'media/2.png'] });
    Object.assign(sheet.tools[0]!, { kind: 'model', tool: 'ComfyUI', agreed: 'creative designer' });
    sheet.orders[1]!.left = 'no sound creative here';
    expect(problems(sheet)).toEqual([]);
    save(sheet);
    for (const name of ['1.png', '2.png']) fs.writeFileSync(path.join(project, 'media', name), 'x');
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
