import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BundlesManifest } from '../src/core/types.js';

/**
 * Plan 054, ADR 0094: the creative designer's code path. The Skill `coded-art-production` draws SVG, HTML and one-pass fragment shaders to PNG. The CLI and
 * picture checks run without a browser. For the render tests use local Playwright or set CODED_ART_PLAYWRIGHT to its package folder.
 */

const ROOT = 'registry/skills/coded-art-production';
const SCRIPT = path.resolve(ROOT, 'scripts/render-coded-art.mjs');
const read = (rel: string): string => fs.readFileSync(path.resolve(rel), 'utf8').replace(/\r\n/g, '\n');

interface Picture { distinct: number; black: number; white: number; transparent: number }
interface TextRun { text: string; size: number; edge: number; colour: number[]; samples: number[][] }
interface Renderer {
  wordWarnings(file: string, short: number, lines: TextRun[][]): string[];
  PLAYWRIGHT_VERSION: string;
  parseSizes(text: string): Array<{ width: number; height: number }>;
  parseTimes(text: string): number[];
  parseUniforms(list: string[]): Record<string, number | number[]>;
  parseArgs(argv: string[]): Record<string, unknown>;
  outsideReferences(svg: string): string[];
  svgRatio(svg: string): number | undefined;
  pictureWarnings(stats: Picture): string[];
  readableType(relative: string, base: string): string | undefined;
  readableFile(root: string, relative: string, base: string): Promise<string>;
  ensureFolder(root: string, relative: string): Promise<string>;
}
const lib = (await import(pathToFileURL(SCRIPT).href)) as Renderer;

interface HostScope { completeFragment(source: string): { form: string; source: string; addedLines: number } }
const host = ((): HostScope => {
  const scope = vm.createContext({});
  vm.runInContext(read(`${ROOT}/scripts/shader-host.js`), scope);
  return scope as unknown as HostScope;
})();

let project = '';
beforeEach(() => { project = fs.mkdtempSync(path.join(os.tmpdir(), 'coded-art-')); });
afterEach(() => { fs.rmSync(project, { recursive: true, force: true }); });
const put = (rel: string, text: string): void => {
  fs.mkdirSync(path.dirname(path.join(project, rel)), { recursive: true });
  fs.writeFileSync(path.join(project, rel), text);
};
const cli = (...args: string[]): { code: number | null; out: string; err: string } => {
  const run = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { code: run.status, out: run.stdout, err: run.stderr };
};
const render = (source: string, ...more: string[]): ReturnType<typeof cli> =>
  cli('render', '--project', project, '--source', source, '--sizes', '64x64', '--out-dir', 'out', ...more);

describe('tier 1: the argument contract', () => {
  it('reads sizes, times and uniforms', () => {
    expect(lib.parseSizes('1080x1080, 1200x628')).toEqual([{ width: 1080, height: 1080 }, { width: 1200, height: 628 }]);
    expect(lib.parseTimes('0,1.2')).toEqual([0, 1.2]);
    expect(lib.parseUniforms(['uLightMode=2', 'uTint=0.1:0.2:-0.3'])).toEqual({ uLightMode: 2, uTint: [0.1, 0.2, -0.3] });
  });

  it('prints its help and writes only the pinned package file in setup', () => {
    expect(cli('--help').code).toBe(0);
    expect(cli('setup', '--project', project).code).toBe(0);
    const file = path.join(project, 'media/coded-art/package.json');
    expect((JSON.parse(fs.readFileSync(file, 'utf8')) as { devDependencies: Record<string, string> }).devDependencies).toEqual({ playwright: lib.PLAYWRIGHT_VERSION });
    expect(fs.readdirSync(path.dirname(file))).toEqual(['package.json']);
    const again = cli('setup', '--project', project);
    expect(again.code).toBe(1);
    expect(again.err).toContain('is kept');
  });

  it('uses the Playwright version the native motion Skill uses, so one install serves both', () => {
    expect(read('registry/skills/native-motion-production/scripts/render-native.mjs')).toContain(lib.PLAYWRIGHT_VERSION);
  });
});

describe('tier 2: what it refuses before a browser starts', () => {
  it.each(['', '10x10', '1080', '1080x', '9000x100', '8192x8192', '64x64,64x64', '1080x1080;rm'])('refuses the size "%s"', text => {
    expect(() => lib.parseSizes(text)).toThrow();
  });
  it.each(['', '-1', 'x', '0,0', '3601'])('refuses the time "%s"', text => {
    expect(() => lib.parseTimes(text)).toThrow();
  });
  it.each(['u', 'u=', 'u=a', 'u=1:2:3:4:5', 'u=1.2.3', '1u=2'])('refuses the uniform "%s"', item => {
    expect(() => lib.parseUniforms([item])).toThrow();
  });
  it('refuses a uniform, a size option or a flag given twice, and an unknown option', () => {
    expect(() => lib.parseUniforms(['u=1', 'u=2'])).toThrow(/twice/);
    const base = ['render', '--project', project, '--source', 'a.svg', '--sizes', '64x64', '--out-dir', 'out'];
    expect(() => lib.parseArgs([...base, '--sizes', '32x32'])).toThrow(/twice/);
    expect(() => lib.parseArgs([...base, '--network', 'on'])).toThrow(/unknown/);
  });

  it.each(['../a.svg', '/etc/a.svg', 'C:/a.svg', 'src\\a.svg', '.git/a.svg', 'src/../../a.svg'])('refuses the source path %s', source => {
    expect(render(source).code).toBe(2);
  });
  it('refuses a file type it does not draw, uniforms for an SVG and a time for an SVG', () => {
    put('a.png', 'x');
    put('a.svg', '<svg viewBox="0 0 1 1"/>');
    expect(render('a.png').code).toBe(2);
    expect(render('a.svg', '--set', 'u=1').code).toBe(2);
    expect(render('a.svg', '--times', '1').code).toBe(2);
  });

  it('refuses to overwrite a picture or a receipt', () => {
    put('a.svg', '<svg viewBox="0 0 1 1"/>');
    put('out/a.receipt.json', '{}');
    const run = render('a.svg');
    expect(run.code).toBe(1);
    expect(run.err).toContain('Nothing is overwritten');
  });

  it('without Playwright it stops, names the step that needs the user, and writes no picture', () => {
    put('a.svg', '<svg viewBox="0 0 1 1"/>');
    const run = render('a.svg');
    expect(run.code).toBe(1);
    expect(run.err).toContain('After the user agrees');
    expect(fs.readdirSync(path.join(project, 'out'))).toEqual([]);
  });
});

describe('tier 2: what a page may read and where a picture may go', () => {
  const real = (): string => fs.realpathSync(project);
  const link = (target: string, at: string): void => {
    fs.mkdirSync(path.dirname(path.join(project, at)), { recursive: true });
    fs.symlinkSync(path.join(project, target), path.join(project, at), 'junction');
  };

  it('reads the folder of the source and media/assets, and no hidden, foreign or unknown file', () => {
    for (const ok of ['src/a.png', 'src/deep/a.css', 'media/assets/font.woff2']) expect(lib.readableType(ok, 'src'), ok).toBeTruthy();
    for (const no of ['other/a.png', 'src/.env', 'src/.git/a.json', 'src/a.exe', 'srcx/a.png', 'src//a.png', 'media/a.png']) expect(lib.readableType(no, 'src'), no).toBeUndefined();
  });
  it('judges a link by where it ends', async () => {
    put('.secret/k.json', '{}');
    put('other/b.json', '{}');
    put('src/c.json', '{}');
    link('.secret', 'src/hidden');
    link('other', 'src/elsewhere');
    await expect(lib.readableFile(real(), 'src/c.json', 'src')).resolves.toContain('c.json');
    await expect(lib.readableFile(real(), 'src/hidden/k.json', 'src')).rejects.toThrow(/not allowed/);
    await expect(lib.readableFile(real(), 'src/elsewhere/b.json', 'src')).rejects.toThrow(/not allowed/);
  });
  it('creates nothing behind a link that leaves the project', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'coded-art-outside-'));
    try {
      fs.symlinkSync(outside, path.join(project, 'out'), 'junction');
      await expect(lib.ensureFolder(real(), 'out/new')).rejects.toThrow(/leaves the project/);
      fs.symlinkSync(outside, path.join(project, 'media'), 'junction');
      expect(cli('setup', '--project', project).code).toBe(1);
      expect(fs.readdirSync(outside)).toEqual([]);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
  it('refuses an unknown graphics path, and one for an SVG', () => {
    put('a.svg', '<svg viewBox="0 0 1 1"/>');
    expect(render('a.svg', '--graphics', 'metal').code).toBe(2);
    expect(render('a.svg', '--graphics', 'opengl').code).toBe(2);
  });
});

describe('tier 2: the picture and SVG checks', () => {
  it('finds what an SVG asks for from outside itself, and nothing inside it', () => {
    const svg = '<svg><image href="https://x.test/a.png"/><use xlink:href="#b"/><rect fill="url(#g)"/><image href="data:image/png;base64,AA"/><style>@import "f.css"; a{background:url(b.png)}</style></svg>';
    expect(lib.outsideReferences(svg).sort()).toEqual(['b.png', 'f.css', 'https://x.test/a.png']);
  });
  it('reads the shape from the viewBox, then from width and height', () => {
    expect(lib.svgRatio('<svg viewBox="0 0 200 100" width="5" height="5">')).toBe(2);
    expect(lib.svgRatio('<svg width="300px" height="100">')).toBe(3);
    expect(lib.svgRatio('<svg>')).toBeUndefined();
  });
  it('calls a flat, empty or almost black picture a likely fault', () => {
    expect(lib.pictureWarnings({ distinct: 1, black: 1, white: 0, transparent: 0 })).toEqual(['the picture is one flat colour']);
    expect(lib.pictureWarnings({ distinct: 0, black: 0, white: 0, transparent: 1 })).toEqual(['the picture is fully transparent']);
    expect(lib.pictureWarnings({ distinct: 9, black: 0.99, white: 0, transparent: 0 })[0]).toContain('black');
    expect(lib.pictureWarnings({ distinct: 1, black: 0, white: 0, transparent: 0.4 }), 'a one-colour shape on a clear ground').toEqual([]);
    expect(lib.pictureWarnings({ distinct: 900, black: 0.4, white: 0.1, transparent: 0.2 })).toEqual([]);
  });
});

describe('tier 2: the words in picture pixels', () => {
  const white = [255, 255, 255];
  const grey = [128, 128, 128];
  const line: TextRun = { text: 'Subtitle', size: 45, edge: 40, colour: [...grey, 1], samples: Array(32).fill(white) };
  const check = (...lines: TextRun[]): string[] => lib.wordWarnings('poster-1080x1440.png', 1080, lines.map(run => [run]));

  it('uses the short side, includes the limits and relaxes contrast only at twice the minimum size', () => {
    expect(check(line)).toEqual([expect.stringMatching(/1080x1440.*Subtitle.*contrast.*3\.95.*4\.5/)]);
    expect(check({ ...line, size: 90 })).toEqual([]);
    expect(check({ ...line, size: 90, colour: [200, 200, 200, 1] })[0]).toMatch(/contrast.*1\.67.*3:1/);
    expect(check({ ...line, colour: [0, 0, 0, 0.3] })[0]).toContain('contrast');
  });

  it('tolerates a few ink pixels and leaves an uneven or transparent ground alone', () => {
    const dark = [0, 0, 0];
    expect(check({ ...line, samples: [...line.samples, dark, dark] })).toHaveLength(1);
    expect(check({ ...line, samples: [...line.samples, ...Array(32).fill(dark)] })).toEqual([]);
    expect(check({ ...line, samples: [] })).toEqual([]);
  });

  it('reports the whole line just once when adjacent spans have different sizes', () => {
    const words = [{ ...line, text: 'Some ', size: 38 }, { ...line, text: 'words', size: 30 }];
    expect(lib.wordWarnings('poster-1080x1080.png', 1080, [words])).toEqual([
      expect.stringMatching(/"Some words".*font.*30 px/), expect.stringMatching(/"Some words".*contrast/),
    ]);
  });

  it('caps each kind at five and quotes only the first 60 characters', () => {
    const text = 'a'.repeat(60);
    const warnings = check(...Array(7).fill({ ...line, text: text + 'overflow', size: 38, edge: 2 }));
    expect(warnings).toHaveLength(15);
    for (const kind of ['font', 'contrast', 'edge']) expect(warnings.filter(w => w.includes(kind))).toHaveLength(5);
    for (const warning of warnings) expect(warning).toContain(`"${text}"`);
  });
});

function localBrowser(): { folder: string; executable: string } | undefined {
  const require = createRequire(import.meta.url);
  const name = process.env.CODED_ART_PLAYWRIGHT || 'playwright';
  try {
    const paths = ['media/coded-art', 'media/native'].map(dir => path.resolve(dir));
    const folder = path.dirname(require.resolve(`${name}/package.json`, { paths }));
    const { chromium } = require(folder) as { chromium: { executablePath(): string } };
    const executable = process.env.CODED_ART_BROWSER || chromium.executablePath();
    if (fs.existsSync(executable)) return { folder, executable };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND' || process.env.CODED_ART_PLAYWRIGHT) throw error;
  }
}

const browser = localBrowser();
describe.skipIf(!browser)('tier 4: words in a rendered poster (needs Playwright and Chromium)', () => {
  beforeEach(() => {
    const modules = path.join(project, 'media/coded-art/node_modules');
    fs.mkdirSync(modules, { recursive: true });
    fs.symlinkSync(browser!.folder, path.join(modules, 'playwright'), 'junction');
  });
  const poster = (name: string, source: string, code: number): string[] => {
    put(name, source);
    const dir = path.parse(name).name;
    const run = cli('render', '--project', project, '--source', name, '--sizes', '1080x1080', '--out-dir', dir, '--browser', browser!.executable);
    expect(run.code, run.err || run.out).toBe(code);
    const receipt = JSON.parse(read(path.join(project, dir, `${dir}.receipt.json`))) as { warnings: string[] };
    expect(receipt.warnings).toEqual(JSON.parse(run.out).warnings);
    return receipt.warnings;
  };
  const svg = (words: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 540">
    <rect width="540" height="540" fill="#eee"/>${words}</svg>`;
  const html = (words: string): string => `<!doctype html><style>body{margin:0;background:#eee}div{position:absolute;left:100px;font:60px Arial}</style>${words}`;
  const check = (warnings: string[]): void => {
    expect(warnings).toHaveLength(3);
    expect(warnings).toContainEqual(expect.stringMatching(/1080x1080.*"Small".*font.*38 px.*45 px/));
    expect(warnings).toContainEqual(expect.stringMatching(/1080x1080.*"Pale".*contrast.*4\.5:1/));
    expect(warnings).toContainEqual(expect.stringMatching(/1080x1080.*"Edge".*10 px.*edge.*40 px/));
  };

  it('checks SVG tspans, viewBox scaling and group transforms without running scripts or changing the image', () => {
    const source = svg(`<g transform="scale(.5)"><text id="copy" x="100" y="200" font-size="38">Small</text></g>
      <text x="50" y="180" font-size="30">Headline<tspan x="50" dy="60" fill="#bbb">Pale</tspan></text>
      <text x="5" y="350" font-size="30">Ed<tspan>ge</tspan></text>
      <script>document.getElementById("copy").textContent = "Script ran"</script>`);
    check(poster('art.svg', source, 3));
    poster('image.html', html(`<img style="display:block;width:100vw;height:100vh;object-fit:contain" src="data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}">`), 0);
    const png = (dir: string): Buffer => fs.readFileSync(path.join(project, dir, `${dir}-1080x1080.png`));
    expect(png('art').equals(png('image'))).toBe(true);
  });

  it('checks HTML after CSS scaling and samples the ground directly behind the words', () => {
    check(poster('art.html', html(`<div style="top:100px;transform:scale(.5);font-size:76px">Sm<span>all</span></div>
      <div style="top:300px;background:#222;color:#555;padding:30px">Pale</div>
      <div style="top:500px;left:10px">Edge</div>`), 3));
  });

  it('keeps just the cut warning for the affected HTML line', () => {
    const warnings = poster('cut.html', html('<div style="top:-30px;line-height:90px;white-space:pre">Cut\nSafe</div>'), 3);
    expect(warnings).toEqual([expect.stringMatching(/"Cut".*partly or fully outside the picture/)]);
  });

  it('leaves legible posters, decoration, definitions and invisible words alone', () => {
    expect(poster('good.svg', svg(`<text x="80" y="160" font-size="24">Readable</text>
      <defs><text>Unused</text></defs><g aria-hidden="true"><text y="20">Art</text></g>
      <text fill-opacity="0" y="40">Clear</text><text visibility="hidden">Hidden</text>`), 0)).toEqual([]);
    expect(poster('fine.html', html(`<div style="top:200px">Readable</div><small aria-hidden="true">Art</small>
      <span style="opacity:0">Clear</span><span hidden>Hidden</span>`), 0)).toEqual([]);
  });

  // Seen on finished posters, 2026-12-17: the line box reached the edge while the letters did not, and Chromium's range ignored textLength.
  it('measures the letters, not the empty part of the line box, also when textLength squeezes them', () => {
    expect(poster('letters.svg', svg(`<text x="270" y="52" font-size="40" text-anchor="middle">noon</text>
      <text x="270" y="250" font-size="66" text-anchor="middle" textLength="460" lengthAdjust="spacingAndGlyphs">Say that again, all of it?</text>`), 0)).toEqual([]);
  });

  it('still delivers the picture if text measurement fails', () => {
    expect(poster('fault.html', html(`<div style="top:200px">Readable</div>
      <script>document.createRange = () => { throw Error('unavailable') }</script>`), 3))
      .toEqual([expect.stringMatching(/1080x1080.*words were not checked/)]);
  });
});

describe('tier 2: the two shader forms', () => {
  it('completes a Shadertoy source and reports the lines it added', () => {
    const out = host.completeFragment('void mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }');
    expect(out.form).toBe('shadertoy');
    expect(out.source.startsWith('#version 300 es\n')).toBe(true);
    expect(out.source.split('\n')[out.addedLines]).toContain('void mainImage');
    expect(out.source).toContain('void main()');
  });
  it('keeps a complete fragment as it is, and counts the leading comments it cut, so an error names the right line', () => {
    expect(host.completeFragment('// credit\n#version 300 es\nvoid main() {}')).toEqual({ form: 'webgl2', source: '#version 300 es\nvoid main() {}', addedLines: -1 });
    expect(host.completeFragment('#version 300 es\nvoid main() {}').addedLines).toBe(0);
  });
  it('starts at the real version line, not at one in a comment', () => {
    expect(host.completeFragment('// needs #version 300 es\n/* two\nlines */\n#version 300 es\nvoid main() {}')).toMatchObject({ source: '#version 300 es\nvoid main() {}', addedLines: -3 });
  });
  it('refuses another GLSL version, a source with no entry point, and one that needs another pass', () => {
    expect(() => host.completeFragment('#version 330 core\nvoid main() {}')).toThrow(/300 es/);
    expect(() => host.completeFragment('float f() { return 1.0; }')).toThrow(/mainImage/);
    expect(() => host.completeFragment('void mainImage(out vec4 c, in vec2 p) { c = texture(iChannel0, p); }')).toThrow(/iChannel/);
  });
  it('does not mistake a comment for an input', () => {
    expect(host.completeFragment('// no iChannel0 here\nvoid mainImage(out vec4 c, in vec2 p) { c = vec4(1.0); }').form).toBe('shadertoy');
  });
});

describe('tier 3: the wiring', () => {
  const manifest = JSON.parse(read('registry/bundles.json')) as BundlesManifest;
  const designer = read('registry/hosts/claude/agents/agency-creative-designer.md');
  interface StackEntry { id: string; option: string; tasks: string[]; helpers?: string[]; qualityNote?: string; catalog?: { domain: string; entries?: string[]; entry?: string } }
  const stack = (name: string): StackEntry[] => (JSON.parse(read(`registry/skills/creative-tech-triage/references/stacks/${name}.json`)) as { entries: StackEntry[] }).entries;
  const coded = (name: string, id: string): StackEntry => {
    const found = stack(name).find(e => e.id === id);
    expect(found, id).toBeDefined();
    return found!;
  };

  it('ships where the triage and the outside catalog ship with the designer, and not in the marketing Bundles', () => {
    for (const name of ['digital-agency', 'full']) expect(manifest.bundles[name].skills, name).toContain('coded-art-production');
    for (const name of ['growth-marketing', 'performance-paid-acquisition']) expect(manifest.bundles[name].skills, name).not.toContain('coded-art-production');
  });

  it('is the helper of the coded option in the image stack', () => {
    const entry = coded('image', 'image.d.coded-art');
    expect(entry.helpers).toEqual(['coded-art-production/scripts/render-coded-art.mjs']);
    expect(entry.qualityNote).toContain('never a photograph');
    expect(fs.existsSync(path.resolve('registry/skills', entry.helpers![0]))).toBe(true);
  });

  it('offers the shader libraries as outside Skills for a picture and for a film', () => {
    for (const [name, id, suffix] of [['image', 'image.c.shader-art', ''], ['video', 'video.c.shader-art', '-video']]) {
      const entry = coded(name, id);
      expect(entry.option).toBe('C');
      expect(entry.catalog?.entries).toEqual([`glsl-studies/study${suffix}`, `shader-skills/shader-art-coding${suffix}`]);
      const catalog = (JSON.parse(read(`registry/skills/external-skill-catalog/entries/${name}.json`)) as { entries: Array<{ id: string; visible: boolean }> }).entries;
      for (const want of entry.catalog!.entries!) expect(catalog.find(e => e.id === want)?.visible, want).toBe(true);
    }
  });

  it('the designer loads it for code, looks at the result, and hands over what is not hers', () => {
    expect(designer).toContain('| `coded-art-production` |');
    const section = /\*\*Pictures made with code\.\*\*[^\n]+/.exec(designer)?.[0] ?? '';
    for (const phrase of ['coded-art-production', 'open every PNG with `Read`', 'never a photograph', 'Motion Designer', 'through the lead']) expect(section, phrase).toContain(phrase);
  });

  it('every route names a Skill that exists here, and every linked file exists', () => {
    const skill = read(`${ROOT}/SKILL.md`);
    const routes = read(`${ROOT}/references/routes.md`);
    for (const name of ['threejs-scene-production', 'native-motion-production', 'remotion-production', 'image-creation', 'brand-identity']) {
      expect(routes).toContain(`\`${name}\``);
      expect(fs.existsSync(path.resolve('registry/skills', name, 'SKILL.md')), name).toBe(true);
    }
    for (const [, target] of skill.matchAll(/\]\(([^)]+)\)/g)) expect(fs.existsSync(path.resolve(ROOT, target)), target).toBe(true);
    for (const rel of ['LICENSE', 'evals/evals.json', 'examples/shader-film.html', 'scripts/shader-host.js']) expect(fs.existsSync(path.resolve(ROOT, rel)), rel).toBe(true);
  });
});
