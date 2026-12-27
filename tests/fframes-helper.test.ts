import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain ESM script without type declarations
import * as helper from '../registry/skills/external-skill-catalog/scripts/fframes.mjs';

const catalog = path.join(path.dirname(fileURLToPath(import.meta.url)), '../registry/skills/external-skill-catalog');
const assets = path.join(catalog, 'assets/fframes');
const starter = path.join(catalog, 'templates/fframes');
const read = (...parts: string[]) => fs.readFileSync(path.join(...parts), 'utf8').replace(/\r\n/g, '\n');
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

const made: string[] = [];
function temp(label = 'fframes-test-'): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), label)));
  made.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of made.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** Small stand-ins for the pinned downloads. */
function fakeManifest() {
  const file = (id: string, to: string) => ({
    id, to, url: `https://example.test/${id}`, sha256: sha(`content of ${id}`), bytes: `content of ${id}`.length,
  });
  return {
    schema: 'agents-universe/fframes-downloads@1',
    fframes: { version: '1.5.0', commit: 'x' },
    rust: '1.100.1',
    files: [
      file('rustup-init', 'dl/rustup-init.exe'),
      file('rust-channel', 'dl/dist/channel-rust-1.100.1.toml'),
      file('rustc', 'dl/dist/2026-11-27/rustc.tar.xz'),
      file('ffmpeg', 'dl/ffmpeg.zip'),
      file('libclang', 'dl/libclang.whl'),
      file('skia', 'dl/skia/skia-binaries-abc.tar.gz'),
    ],
  };
}

function deps(over: Record<string, unknown> = {}) {
  const out: string[] = [];
  const calls: { command: string; args: string[]; options: any }[] = [];
  const base = {
    platform: 'win32',
    arch: 'x64',
    env: { Path: 'somewhere', CARGO_HOME: 'elsewhere' },
    manifest: fakeManifest(),
    fetchImpl: async (url: string) => new Response(`content of ${url.split('/').pop()}`),
    buildTools: async () => ({ msvc: true, sdk: true }),
    freeBytes: () => 100 * 1024 ** 3,
    log: (line: string) => out.push(line),
    error: (line: string) => out.push(line),
    exec: async (command: string, args: string[], options: any) => {
      calls.push({ command, args, options });
      const name = path.basename(command);
      if (name === 'tar.exe') {
        const into = path.join(options.cwd, args[args.indexOf('-C') + 1]);
        const inner = args.some((a) => a.includes('ffmpeg'))
          ? 'bin/ffprobe.exe'
          : 'libclang-18.1.1.data/platlib/clang/native/libclang.dll';
        fs.mkdirSync(path.dirname(path.join(into, inner)), { recursive: true });
        fs.writeFileSync(path.join(into, inner), '');
      }
      if (name === 'rustup-init.exe') {
        const bin = path.join(options.env.CARGO_HOME, 'bin');
        fs.mkdirSync(bin, { recursive: true });
        fs.writeFileSync(path.join(bin, 'cargo.exe'), '');
      }
      if (name === 'rustc.exe') return { code: 0, stdout: 'rustc 1.100.1 (x)' };
      if (name === 'cargo.exe' && args[0] === '--version') return { code: 0, stdout: 'cargo 1.100.1 (x)' };
      return { code: 0, stdout: '' };
    },
    ...over,
  };
  return { ...base, out, calls };
}

const toolOf = (project: string) => path.join(project, '.agents-universe', 'fframes');

describe('platform', () => {
  it('refuses every system but Windows x64 with exit 2', async () => {
    for (const [platform, arch] of [['linux', 'x64'], ['darwin', 'arm64'], ['win32', 'arm64']]) {
      const d = deps({ platform, arch });
      expect(await helper.main(['plan', '--project', temp()], d)).toBe(2);
      expect(d.out.join('\n')).toMatch(/Windows x64/);
    }
  });
});

describe('plan and setup', () => {
  it('plan changes nothing and reports sizes and build tools', async () => {
    const project = temp();
    const d = deps({ buildTools: async () => ({ msvc: false, sdk: true }) });
    expect(await helper.main(['plan', '--project', project], d)).toBe(0);
    expect(d.out.join('\n')).toContain('Not checked: a graphics card with a Vulkan driver');
    expect(fs.readdirSync(project)).toEqual([]);
    expect(d.out.join('\n')).toMatch(/3 GB/);
    expect(d.out.join('\n')).toMatch(/several GB more/);
  });

  it('setup without --yes changes nothing and exits 2', async () => {
    const project = temp();
    const d = deps();
    expect(await helper.main(['setup', '--project', project], d)).toBe(2);
    expect(fs.readdirSync(project)).toEqual([]);
    expect(d.calls).toEqual([]);
  });

  it('stops before any download without build tools or with too little space', async () => {
    for (const over of [{ buildTools: async () => ({ msvc: false, sdk: true }) }, { freeBytes: () => 5 * 1024 ** 3 }]) {
      const project = temp();
      const d = deps({ ...over, fetchImpl: async () => { throw new Error('must not download'); } });
      expect(await helper.main(['setup', '--project', project, '--yes'], d)).toBe(2);
      expect(fs.readdirSync(project)).toEqual([]);
    }
  });

  it('a wrong hash leaves no file, stops with exit 3 and runs nothing', async () => {
    const project = temp();
    const d = deps({ fetchImpl: async () => new Response('something else') });
    expect(await helper.main(['setup', '--project', project, '--yes'], d)).toBe(3);
    const files = fs.readdirSync(path.join(toolOf(project), 'dl'), { recursive: true });
    expect(files).toEqual([]);
    expect(d.calls).toEqual([]);
  });

  it('installs inside the project only, and does not repeat finished steps', async () => {
    const project = temp();
    const d = deps();
    expect(await helper.main(['setup', '--project', project, '--yes'], d)).toBe(0);
    const tool = toolOf(project);
    expect(read(tool, '.gitignore')).toBe('*\n');
    const channel = d.manifest.files[1];
    expect(read(tool, 'dl/dist/channel-rust-1.100.1.toml.sha256')).toBe(`${channel.sha256}  channel-rust-1.100.1.toml\n`);
    const rustup = d.calls.find((c) => path.basename(c.command) === 'rustup-init.exe')!;
    expect(rustup.args).toEqual(['-y', '--no-modify-path', '--profile', 'minimal', '--default-toolchain', '1.100.1']);
    expect(rustup.options.env.CARGO_HOME).toBe(path.join(tool, 'cargo'));
    expect(rustup.options.env.TEMP.startsWith(path.join(tool, 'tmp'))).toBe(true);
    expect(fs.readdirSync(path.join(tool, 'tmp'))).toEqual([]);

    const again = deps({ fetchImpl: async () => { throw new Error('must not download'); } });
    expect(await helper.main(['setup', '--project', project, '--yes'], again)).toBe(0);
    expect(again.calls.map((c) => path.basename(c.command))).toEqual(['rustc.exe', 'cargo.exe']);
  });

  it('copies files found under --downloads and keeps the originals', async () => {
    const project = temp();
    const downloads = temp();
    fs.mkdirSync(path.join(downloads, 'deep/er'), { recursive: true });
    const d = deps({ fetchImpl: async () => { throw new Error('must not download'); } });
    for (const file of d.manifest.files) {
      fs.writeFileSync(path.join(downloads, 'deep/er', path.basename(file.to)), `content of ${file.id}`);
    }
    expect(await helper.main(['setup', '--project', project, '--yes', '--downloads', downloads], d)).toBe(0);
    expect(fs.readdirSync(path.join(downloads, 'deep/er'))).toHaveLength(d.manifest.files.length);
  });
});

describe('child environment', () => {
  it('drops inherited Rust settings and has one PATH', () => {
    const tool = temp();
    const env = helper.childEnv(tool, path.join(tool, 'tmp'), fakeManifest(), {
      Path: 'a', CARGO_HOME: 'x', RUSTFLAGS: 'y', RUSTC_WRAPPER: 'z', HTTP_PROXY: 'p',
    });
    expect(env.RUSTFLAGS).toBeUndefined();
    expect(env.RUSTC_WRAPPER).toBeUndefined();
    expect(env.HTTP_PROXY).toBe('p');
    expect(Object.keys(env).filter((k) => k.toUpperCase() === 'PATH')).toEqual(['PATH']);
    expect(env.SKIA_BINARIES_URL.startsWith('file://')).toBe(true);
    expect(env.SKIA_BINARIES_URL.endsWith('/dl/skia/skia-binaries-{key}.tar.gz')).toBe(true);
    expect(env.TMPDIR).toBe(path.join(tool, 'tmp'));
  });

  it('passes on only known names, so that no key of the user reaches a build script', () => {
    const tool = temp();
    const secrets = {
      GITHUB_TOKEN: 'made-up', OPENAI_API_KEY: 'made-up', NPM_TOKEN: 'made-up', AWS_SECRET_ACCESS_KEY: 'made-up',
      SOME_NEW_THING: 'made-up', PROCESSOR_API_KEY: 'made-up', VS_TOKEN: 'made-up', CARGO_REGISTRY_TOKEN: 'made-up',
    };
    const needed = {
      SystemRoot: 'C:\\Windows', 'ProgramFiles(x86)': 'p86', USERPROFILE: 'u', NUMBER_OF_PROCESSORS: '8',
      PROCESSOR_ARCHITECTURE: 'AMD64', https_proxy: 'p', VCINSTALLDIR: 'vc', VS170COMNTOOLS: 'vs', INCLUDE: 'i',
    };
    const env = helper.childEnv(tool, path.join(tool, 'tmp'), fakeManifest(), { ...secrets, ...needed, Path: 'a' });
    expect(Object.values(env)).not.toContain('made-up');
    expect(env).toMatchObject(needed);
    expect(Object.values(helper.allowedEnv({ ...secrets, ...needed }))).not.toContain('made-up');
  });

  it('starts with no #! line, which a Windows checkout with CRLF cannot load', () => {
    expect(read(catalog, 'scripts/fframes.mjs').startsWith('#!')).toBe(false);
  });
});

describe('paths', () => {
  it('refuses .. escapes and links that lead outside', () => {
    const project = temp();
    const outside = temp();
    expect(() => helper.insideProject(project, '../x')).toThrow(/inside the project/);
    expect(() => helper.insideProject(project, outside)).toThrow(/inside the project/);
    expect(() => helper.insideProject(project, '.')).toThrow(/inside the project/);
    fs.symlinkSync(outside, path.join(project, 'link'), 'junction');
    expect(() => helper.insideProject(project, 'link/film')).toThrow(/inside the project/);
    expect(helper.insideProject(project, 'films/ä b')).toBe(path.join(project, 'films', 'ä b'));
  });

  it('setup refuses a tool folder that is a link to another place', async () => {
    const project = temp();
    const outside = temp();
    fs.symlinkSync(outside, path.join(project, '.agents-universe'), 'junction');
    expect(await helper.main(['setup', '--project', project, '--yes'], deps())).toBe(2);
    expect(fs.readdirSync(outside)).toEqual([]);
  });
});

describe('own temporary folder', () => {
  it('is removed after success, failure and Ctrl+C, and a neighbour stays', async () => {
    const tool = temp();
    const neighbour = path.join(tool, 'tmp', 'keep');
    fs.mkdirSync(neighbour, { recursive: true });
    const seen: string[] = [];
    const use = (dir: string) => {
      seen.push(dir);
      fs.writeFileSync(path.join(dir, 'f'), 'x');
    };
    await helper.withOwnTemp(tool, async (dir: string) => use(dir));
    await expect(helper.withOwnTemp(tool, async (dir: string) => {
      use(dir);
      throw new Error('boom');
    })).rejects.toThrow('boom');
    const signals = new EventEmitter();
    let aborted = false;
    await helper.withOwnTemp(tool, async (dir: string, signal: AbortSignal) => {
      use(dir);
      signals.emit('SIGINT');
      aborted = signal.aborted;
    }, { signals });
    expect(aborted).toBe(true);
    expect(signals.listenerCount('SIGINT')).toBe(0);
    expect(new Set(seen).size).toBe(3);
    expect(fs.readdirSync(path.join(tool, 'tmp'))).toEqual(['keep']);
  });
});

const font = Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.alloc(32)]);

async function readyProject() {
  const project = temp();
  expect(await helper.main(['setup', '--project', project, '--yes'], deps())).toBe(0);
  fs.writeFileSync(path.join(project, 'brand.ttf'), font);
  const d = deps();
  expect(await helper.main(
    ['new', '--project', project, '--film', 'films/one', '--font', path.join(project, 'brand.ttf')], d,
  )).toBe(0);
  return project;
}

/** A fake Rust, film program and ffprobe. */
function filmDeps(probe: Record<string, unknown> = {}, renderCode = 0) {
  const d = deps();
  const temps: string[] = [];
  d.exec = async (command: string, args: string[], options: any) => {
    d.calls.push({ command, args, options });
    const name = path.basename(command);
    if (name === 'cargo.exe' && args[0] === 'build') {
      const release = path.join(options.env.CARGO_TARGET_DIR, 'release');
      fs.mkdirSync(release, { recursive: true });
      fs.writeFileSync(path.join(release, 'film.exe'), '');
    }
    if (name === 'film.exe' && args.includes('render')) {
      temps.push(options.env.TEMP);
      fs.writeFileSync(args[args.indexOf('-o') + 1], 'mp4');
      return { code: renderCode, stdout: JSON.stringify({ width: 1920, height: 1080, frames: { start: 0, end: 90 } }) };
    }
    if (name === 'ffprobe.exe') {
      const stream = {
        width: 1920, height: 1080, nb_frames: '90',
        color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709', ...probe,
      };
      return { code: 0, stdout: JSON.stringify({ streams: [stream] }) };
    }
    return { code: 0, stdout: '' };
  };
  return Object.assign(d, { temps });
}

describe('new, build and render', () => {
  it('new copies the template and the font, and refuses an existing folder', async () => {
    const project = await readyProject();
    const film = path.join(project, 'films/one');
    expect(fs.readFileSync(path.join(film, 'media/font.ttf'))).toEqual(font);
    expect(fs.existsSync(path.join(film, 'Cargo.lock'))).toBe(true);
    const args = ['new', '--project', project, '--font', path.join(project, 'brand.ttf'), '--film'];
    expect(await helper.main([...args, 'films/one'], deps())).toBe(2);
    expect(await helper.main([...args, '../escaped'], deps())).toBe(2);
    expect(await helper.main([...args, '.agents-universe/fframes/film'], deps())).toBe(2);
    fs.writeFileSync(path.join(project, 'brand.ttf'), 'not a font');
    expect(await helper.main([...args, 'films/two'], deps())).toBe(2);
    expect(fs.existsSync(path.join(project, 'films/two'))).toBe(false);
  });

  it('builds locked, renders each vars file in its own temporary folder and removes it', async () => {
    const project = await readyProject();
    const d = filmDeps();
    expect(await helper.main(['build', '--project', project, '--film', 'films/one'], d)).toBe(0);
    const clean = ['clean', '--release', '--offline', '--locked', '-p', 'film'];
    const compile = ['build', '--release', '--locked', '--offline'];
    expect(d.calls.map((c) => c.args)).toEqual([['fetch', '--locked'], clean, compile]);
    fs.writeFileSync(path.join(project, 'a.json'), '{}');
    fs.writeFileSync(path.join(project, 'b.json'), '{}');
    const render = ['render', '--project', project, '--film', 'films/one', '--vars', 'a.json', 'b.json', '--out', 'out'];
    expect(await helper.main(render, d)).toBe(0);
    expect(fs.readdirSync(path.join(project, 'out')).sort()).toEqual(['a.mp4', 'b.mp4']);
    expect(new Set(d.temps).size).toBe(2);
    expect(fs.readdirSync(path.join(toolOf(project), 'tmp'))).toEqual([]);
    expect(await helper.main(render, d)).toBe(2);
    expect(await helper.main([...render, '--force'], d)).toBe(0);
  });

  it('removes the crate of the film built before, so the other program is never kept', async () => {
    const project = await readyProject();
    const brand = path.join(project, 'brand.ttf');
    await helper.main(['new', '--project', project, '--film', 'films/two', '--font', brand], deps());
    const d = filmDeps();
    for (const film of ['one', 'one', 'two', 'one']) {
      await helper.main(['build', '--project', project, '--film', `films/${film}`], d);
    }
    expect(d.calls.filter((c) => c.args[0] !== 'fetch').map((c) => c.args[0])).toEqual(
      ['clean', 'build', 'build', 'clean', 'build', 'clean', 'build'],
    );
  });

  it('a wrong colour tag is exit 4, a failed render exit 1; both clean up', async () => {
    for (const [probe, code, exit] of [[{ color_space: 'smpte170m' }, 0, 4], [{}, 1, 1]] as const) {
      const project = await readyProject();
      const d = filmDeps(probe, code);
      await helper.main(['build', '--project', project, '--film', 'films/one'], d);
      fs.writeFileSync(path.join(project, 'a.json'), '{}');
      const neighbour = path.join(toolOf(project), 'tmp', 'keep');
      fs.mkdirSync(neighbour, { recursive: true });
      expect(await helper.main(
        ['render', '--project', project, '--film', 'films/one', '--vars', 'a.json', '--out', 'out'], d,
      )).toBe(exit);
      expect(fs.readdirSync(path.join(toolOf(project), 'tmp'))).toEqual(['keep']);
      expect(fs.readdirSync(path.join(project, 'out'))).toEqual([]);
    }
  });

  it('run passes the film commands through and keeps outputs inside the project', async () => {
    const project = await readyProject();
    const d = filmDeps();
    await helper.main(['build', '--project', project, '--film', 'films/one'], d);
    const run = ['run', '--project', project, '--film', 'films/one', '--'];
    expect(await helper.main([...run, 'frame', '50%'], d)).toBe(0);
    expect(d.calls.at(-1)!.args).toEqual(['frame', '50%']);
    expect(await helper.main([...run, 'frame', '50%', '--vars', 'de.json'], d)).toBe(0);
    expect(d.calls.at(-1)!.args).toEqual(['frame', '50%', '--vars', path.join(project, 'de.json')]);
    expect(await helper.main([...run, 'frame', '50%', '-o', '../../../out'], d)).toBe(2);
  });
});

describe('rows', () => {
  const command = (project: string, table = 'list.csv', out = 'versions') =>
    ['rows', '--project', project, '--table', table, '--out', out];

  it('writes one version per row before setup, with BOM, CRLF and quoted text', async () => {
    const project = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'),
      '\uFEFFname; title ;caption\r\nş ł ß é;  hello  ;example\r\n' +
      'second;"  comma, semicolon; and ""quotes""  ";"two\r\nlines"\r\n\r\n');
    expect(await helper.main(command(project), d)).toBe(0);
    expect(d.out).toEqual(['2 version files in versions']);
    expect(d.calls).toEqual([]);
    expect(fs.readdirSync(project).sort()).toEqual(['list.csv', 'versions']);
    expect(fs.readdirSync(path.join(project, 'versions')).sort()).toEqual(['second.json', 'ş ł ß é.json']);
    expect(JSON.parse(read(project, 'versions/ş ł ß é.json'))).toEqual({ title: 'hello', caption: 'example' });
    expect(JSON.parse(fs.readFileSync(path.join(project, 'versions/second.json'), 'utf8'))).toEqual({
      title: 'comma, semicolon; and "quotes"', caption: 'two\r\nlines',
    });
  });

  it.each([',', '\t'])('reads LF with separator %j and replaces an existing version with --force', async (separator) => {
    const project = temp();
    fs.mkdirSync(path.join(project, 'versions'));
    fs.writeFileSync(path.join(project, 'versions/one.json'), 'old');
    fs.writeFileSync(path.join(project, 'list.csv'),
      ['name', '"other,;;;."', '__proto__'].join(separator) + '\n' +
      ['one', 'value', 'text'].join(separator));
    expect(await helper.main([...command(project), '--force'], deps())).toBe(0);
    expect(JSON.parse(read(project, 'versions/one.json'))).toEqual({ 'other,;;;.': 'value', ['__proto__']: 'text' });
  });

  it.each([
    ['invalid UTF-8 bytes', Buffer.from([0xc3, 0x28]), /save the table as "CSV UTF-8"/],
    ['no separator outside quotes', '"name,title"\none\n', /row 1.*separator/i],
    ['an unclosed quote in the header', 'name,"title\n', /row 1.*quote/i],
    ['an unclosed quote in a later row', 'name,title\none,ok\ntwo,"open\n', /row 3.*quote/i],
    ['text after a closing quote', 'name,title\none,ok\ntwo,"text"more\n', /row 3.*closing quote/i],
    ['a quote in unquoted text', 'name,title\none,ok\ntwo,te"xt\n', /row 3.*quote/i],
    ['a missing name key', 'id,title\none,ok\n', /row 1.*name/i],
    ['an empty key', 'name, ,title\none,ok,text\n', /row 1.*column 2.*empty/i],
    ['a repeated key', 'name,title, title \none,ok,text\n', /row 1.*column 3.*title.*repeat/i],
    ['a missing cell', 'name,title\none,ok\ntwo\n', /row 3.*column 2.*title/i],
    ['an extra cell', 'name,title\none,ok\ntwo,text,extra\n', /row 3.*column 3/i],
    ['an empty cell after a multiline row', 'name,title\none,"first\nsecond"\ntwo,"  "\n', /row 3.*column 2.*title.*empty/i],
    ['an empty line between rows', 'name,title\none,ok\n\ntwo,text\n', /row 3.*column/i],
    ['a table without rows', 'name,title\n\n', /no rows/],
    ['an unsafe name', 'name,title\none,ok\n../two,text\n', /row 3.*column 1.*name/i],
    ['a device name', 'name,title\none,ok\nLpT9,text\n', /row 3.*column 1.*name/i],
    ['a name ending in a space', 'name,title\none,ok\ntwo ,text\n', /row 3.*column 1.*name/i],
    ['a case-insensitive duplicate name', 'name,title\nŞ ł,text\nş Ł,more\n', /row 3.*column 1.*name.*repeat/i],
    ['a duplicate with a final sigma', 'name,title\nΟΣ,text\nοσ,more\n', /row 3.*column 1.*name.*repeat/i],
  ])('refuses %s before writing any file', async (_label, csv, message) => {
    const project = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'), csv);
    expect(await helper.main(command(project), d)).toBe(2);
    expect(d.out.join('\n')).toMatch(message);
    expect(fs.readdirSync(project)).toEqual(['list.csv']);
  });

  it.each([
    ['table outside the project', '../list.csv', 'versions', /inside the project/],
    ['output outside the project', 'list.csv', '../versions', /inside the project/],
    ['table inside the tool folder', '.agents-universe/fframes/list.csv', 'versions', /inside the tool folder/],
    ['output inside the tool folder', 'list.csv', '.agents-universe/fframes/versions', /inside the tool folder/],
    ['missing table file', 'missing.csv', 'versions', /No table file/],
    ['a file as output folder', 'list.csv', 'list.csv', /Not an output folder/],
  ])('refuses %s without writing any file', async (_label, table, out, message) => {
    const project = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'), 'name,title\none,ok\n');
    expect(await helper.main(command(project, table, out), d)).toBe(2);
    expect(d.out.join('\n')).toMatch(message);
    expect(fs.readdirSync(project)).toEqual(['list.csv']);
  });

  it.each([
    ['table', ['--out', 'versions'], /--table <list.csv> is missing/],
    ['output', ['--table', 'list.csv'], /--out <folder> is missing/],
  ])('refuses a missing %s option without writing any file', async (_label, options, message) => {
    const project = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'), 'name,title\none,ok\n');
    expect(await helper.main(['rows', '--project', project, ...options], d)).toBe(2);
    expect(d.out.join('\n')).toMatch(message);
    expect(fs.readdirSync(project)).toEqual(['list.csv']);
  });

  it('refuses an output junction leading outside the project', async () => {
    const project = temp();
    const outside = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'), 'name,title\none,ok\n');
    fs.symlinkSync(outside, path.join(project, 'versions'), 'junction');
    expect(await helper.main(command(project), d)).toBe(2);
    expect(d.out.join('\n')).toMatch(/inside the project/);
    expect(fs.readdirSync(outside)).toEqual([]);
    expect(fs.readdirSync(project).sort()).toEqual(['list.csv', 'versions']);
  });

  it('refuses an existing target without writing earlier versions', async () => {
    const project = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'), 'name,title\none,ok\ntwo,text\n');
    fs.mkdirSync(path.join(project, 'versions'));
    fs.writeFileSync(path.join(project, 'versions/two.json'), 'keep');
    expect(await helper.main(command(project), d)).toBe(2);
    expect(d.out.join('\n')).toMatch(/two\.json exists.*--force/);
    expect(fs.readdirSync(path.join(project, 'versions'))).toEqual(['two.json']);
    expect(read(project, 'versions/two.json')).toBe('keep');
  });

  it('refuses a directory at a target even with --force', async () => {
    const project = temp();
    const d = deps();
    fs.writeFileSync(path.join(project, 'list.csv'), 'name,title\none,ok\ntwo,text\n');
    fs.mkdirSync(path.join(project, 'versions/two.json'), { recursive: true });
    expect(await helper.main([...command(project), '--force'], d)).toBe(2);
    expect(d.out.join('\n')).toMatch(/two\.json.*regular file/);
    expect(fs.readdirSync(path.join(project, 'versions'))).toEqual(['two.json']);
    expect(fs.readdirSync(path.join(project, 'versions/two.json'))).toEqual([]);
  });

  it('keeps the Windows platform gate', async () => {
    const project = temp();
    const d = deps({ platform: 'linux' });
    fs.writeFileSync(path.join(project, 'list.csv'), 'name,title\none,ok\n');
    expect(await helper.main(command(project), d)).toBe(2);
    expect(d.out.join('\n')).toMatch(/Windows x64/);
    expect(fs.readdirSync(project)).toEqual(['list.csv']);
  });
});

describe('the note about a changed film', () => {
  it('ignores stills in the film folder, and speaks up for the code and media/', async () => {
    const project = await readyProject();
    const notes: string[] = [];
    const d = { ...filmDeps(), error: (line: string) => notes.push(line) };
    await helper.main(['build', '--project', project, '--film', 'films/one'], d);
    const film = path.join(project, 'films', 'one');
    const later = new Date(Date.now() + 60_000);
    const touch = (name: string) => {
      const file = path.join(film, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, '\n');
      fs.utimesSync(file, later, later);
    };
    const run = () => helper.main(['run', '--project', project, '--film', 'films/one', '--', 'frame', '50%'], d);
    touch('stills/de/1s.png');
    expect(await run()).toBe(0);
    expect(notes).toEqual([]);
    touch('media/logo.webp');
    await run();
    expect(notes.join()).toContain('changed after the last build');
  });
});

describe('shipped files', () => {
  it('the starter refuses a vars file with a missing or unknown key', () => {
    const code = read(starter, 'src/lib.rs');
    expect(code).toContain('is missing');
    expect(code).toContain('unknown key');
  });

  it('never changes the system or follows a moving branch', () => {
    for (const text of [read(catalog, 'scripts/fframes.mjs'), read(assets, 'downloads.json')]) {
      expect(text).not.toMatch(/setx|winget|refs\/heads|\/main\/|\/master\//i);
    }
  });

  it('pins every download with a hash and a size', () => {
    const manifest = JSON.parse(read(assets, 'downloads.json'));
    expect(manifest.fframes).toEqual({ version: '1.5.0', commit: '7182563714adf1390bb7a23a34c714c3c6509b94' });
    expect(manifest.files).toHaveLength(8);
    for (const file of manifest.files) {
      expect(file.url).toMatch(/^https:\/\//);
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(file.bytes).toBeGreaterThan(0);
      expect(file.to).toMatch(/^dl\/(?!.*\.\.)/);
    }
  });

  it('keeps the locked versions', () => {
    const lock = read(starter, 'Cargo.lock');
    for (const [name, version] of [
      ['fframes', '1.5.0'], ['serde_json', '1.0.157'], ['anyhow', '1.0.103'],
      ['crossbeam-epoch', '0.9.20'], ['memmap2', '0.9.11'],
    ]) {
      const found = [...lock.matchAll(new RegExp(`name = "${name}"\\nversion = "([^"]+)"`, 'g'))].map((m) => m[1]);
      expect(found, name).toEqual([version]);
    }
  });

  it('encodes with BT.709', () => {
    expect(read(starter, 'src/main.rs')).toContain('YuvMatrix::Bt709');
  });
});
