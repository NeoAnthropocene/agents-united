// Installs fframes (Rust + SVG film renderer) inside one project and builds and renders
// films with it. Windows x64 only. Nothing outside <project>/.agents-universe/fframes/ and
// the film and output folders is written; PATH and the registry stay as they are.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fframes');
const TEMPLATE = path.join(ASSETS, '..', '..', 'templates', 'fframes');
const GIB = 1024 ** 3;
const NEEDED_FREE = 6 * GIB;
const PACKAGES_MB = 40;

const USAGE = `Usage: node fframes.mjs <command>
  plan   [--project <dir>] [--json]
  setup  --project <dir> --yes [--downloads <dir>]
  new    --project <dir> --film <folder> --font <file.ttf|otf>
  build  --project <dir> --film <folder>
  rows   --project <dir> --table <list.csv> --out <folder> [--force]
  render --project <dir> --film <folder> --vars <a.json> [<b.json> ...] --out <folder> [--force] [--json]
  run    --project <dir> --film <folder> -- <the film's own command, e.g. frame 50%>
--film, --table, --vars (also after --) and --out are relative to the project. Other paths after -- are relative to the film.`;

/** An expected stop with a plain message. 2: refused, 3: wrong hash, 4: render check failed. */
export class Stop extends Error {
  constructor(message, code = 2) {
    super(message);
    this.code = code;
  }
}

export function loadManifest(file = path.join(ASSETS, 'downloads.json')) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function downloadBytes(manifest) {
  return manifest.files.reduce((sum, file) => sum + file.bytes, 0);
}

function lstatOrNull(file) {
  try {
    return fs.lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

function nearestExisting(target) {
  let current = path.resolve(target);
  const rest = [];
  while (!lstatOrNull(current) && path.dirname(current) !== current) {
    rest.unshift(path.basename(current));
    current = path.dirname(current);
  }
  return { current, rest };
}

/**
 * The real path of `target` (relative to the project), which must lie below the project.
 * Links and junctions are followed first, so one that leads outside is refused.
 */
export function insideProject(project, target, label = 'This path') {
  const root = fs.realpathSync(project);
  const { current, rest } = nearestExisting(path.resolve(root, target));
  let real;
  try {
    real = fs.realpathSync(current);
  } catch {
    throw new Stop(`${label} goes through a broken link: ${current}`);
  }
  const full = path.join(real, ...rest);
  const relative = path.relative(root, full);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Stop(`${label} must be inside the project: ${target}`);
  }
  return full;
}

// Tools installed before the rename, under `.agents-united/`, are used where they are (about 3 GB) while there is no new folder.
const toolFolder = (project) => {
  const at = (folder) => insideProject(project, path.join(folder, 'fframes'), 'The tool folder');
  const former = at('.agents-united');
  return !fs.existsSync(at('.agents-universe')) && fs.existsSync(path.join(former, 'setup.json')) ? former : at('.agents-universe');
};
const forward = (file) => file.split(path.sep).join('/');
const fileFor = (manifest, id) => manifest.files.find((file) => file.id === id);

/**
 * The only names of the user's environment that a child program gets. The build scripts of
 * all Rust packages can read their environment, so a key or token must never be in it.
 */
const ALLOWED_ENV = new Set([
  // Windows itself
  'SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'COMSPEC', 'PATHEXT', 'OS', 'ALLUSERSPROFILE', 'PROGRAMDATA', 'PUBLIC',
  'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432', 'COMMONPROGRAMFILES', 'COMMONPROGRAMFILES(X86)', 'COMMONPROGRAMW6432',
  // the user's folders
  'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'HOME', 'USERNAME', 'APPDATA', 'LOCALAPPDATA',
  // the processor
  'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'PROCESSOR_ARCHITEW6432', 'PROCESSOR_IDENTIFIER', 'PROCESSOR_LEVEL', 'PROCESSOR_REVISION',
  // the network behind a company proxy
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
  // Microsoft's C++ tools, when the user starts from their command prompt
  'VSINSTALLDIR', 'VCINSTALLDIR', 'VCTOOLSINSTALLDIR', 'VCTOOLSVERSION', 'VISUALSTUDIOVERSION', 'VSCMD_ARG_TGT_ARCH', 'VSCMD_ARG_HOST_ARCH',
  'WINDOWSSDKDIR', 'WINDOWSSDKVERSION', 'WINDOWSSDKLIBVERSION', 'UNIVERSALCRTSDKDIR', 'UCRTVERSION', 'INCLUDE', 'LIB', 'LIBPATH',
]);

/** The part of an environment that may be passed on, without PATH and the temporary folder. */
export function allowedEnv(base) {
  return Object.fromEntries(Object.entries(base).filter(([key]) => ALLOWED_ENV.has(key.toUpperCase()) || /^VS\d+COMNTOOLS$/i.test(key)));
}

/** The environment of every child program: Rust, FFmpeg and Skia from the tool folder. */
export function childEnv(tool, tmp, manifest, base = process.env) {
  const inheritedPath = Object.entries(base).find(([key, value]) => key.toUpperCase() === 'PATH' && value)?.[1] ?? '';
  const skia = path.dirname(path.join(tool, fileFor(manifest, 'skia').to));
  return Object.assign(allowedEnv(base), {
    PATH: [path.join(tool, 'cargo', 'bin'), path.join(tool, 'ffmpeg', 'bin'), inheritedPath].join(path.delimiter),
    CARGO_HOME: path.join(tool, 'cargo'),
    RUSTUP_HOME: path.join(tool, 'rustup'),
    CARGO_TARGET_DIR: path.join(tool, 'target'),
    RUSTUP_TOOLCHAIN: manifest.rust,
    RUSTUP_NO_UPDATE_CHECK: '1',
    RUSTUP_INIT_SKIP_PATH_CHECK: 'yes',
    RUSTUP_DIST_SERVER: pathToFileURL(path.join(tool, 'dl')).href,
    LIBCLANG_PATH: path.join(tool, 'libclang', 'libclang-18.1.1.data', 'platlib', 'clang', 'native'),
    FFMPEG_DIR: path.join(tool, 'ffmpeg'),
    // skia-bindings reads what follows file:// as a plain path: no percent encoding.
    SKIA_BINARIES_URL: `file://${forward(skia)}/skia-binaries-{key}.tar.gz`,
    TEMP: tmp,
    TMP: tmp,
    TMPDIR: tmp,
  });
}

/**
 * Runs `work` with a new temporary folder of its own inside the tool folder, and removes
 * exactly that folder afterwards, also after a failure or Ctrl+C.
 */
export async function withOwnTemp(tool, work, { signals = process } = {}) {
  const base = path.join(tool, 'tmp');
  fs.mkdirSync(base, { recursive: true });
  const dir = fs.mkdtempSync(path.join(base, 'run-'));
  const abort = new AbortController();
  const onSignal = () => abort.abort();
  const names = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
  for (const name of names) signals.on(name, onSignal);
  try {
    return await work(dir, abort.signal);
  } finally {
    for (const name of names) signals.off(name, onSignal);
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (error) {
      console.error(`Could not remove the temporary folder ${dir}: ${error.message}`);
    }
  }
}

/** Runs one program with its own temporary folder. */
function runChild(context, tool, command, args, { cwd, capture = false } = {}) {
  return withOwnTemp(tool, async (tmp, signal) => {
    const env = childEnv(tool, tmp, context.manifest, context.env);
    const result = await context.exec(command, args, { cwd, env, capture, signal });
    if (signal.aborted) throw new Stop('Stopped.', 130);
    return result;
  });
}

function execDefault(command, args, { cwd, env, capture, signal }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit' });
    let stdout = '';
    child.stdout?.setEncoding('utf8').on('data', (text) => (stdout += text));
    const stop = () => child.kill();
    signal?.addEventListener('abort', stop);
    child.on('error', (error) => reject(new Stop(`Could not start ${command}: ${error.message}`, 1)));
    child.on('close', (code) => resolve({ code: code ?? 1, stdout }));
  });
}

async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** Files of this name below `folder`, the least deep first. Links are not followed. */
function findByName(folder, name) {
  const found = [];
  const queue = [folder];
  while (queue.length) {
    const dir = queue.shift();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) queue.push(path.join(dir, entry.name));
      else if (entry.isFile() && entry.name === name) found.push(path.join(dir, entry.name));
    }
  }
  return found;
}

/** Puts one pinned file into the tool folder. It gets its real name only after the hash matched. */
export async function fetchVerified(entry, tool, { fetchImpl = fetch, downloads, log = () => {} } = {}) {
  const final = path.join(tool, entry.to);
  if (fs.existsSync(final)) {
    if ((await hashFile(final)) === entry.sha256) return final;
    fs.rmSync(final);
  }
  fs.mkdirSync(path.dirname(final), { recursive: true });
  const part = `${final}.part`;
  fs.rmSync(part, { force: true });
  try {
    const candidates = downloads ? findByName(downloads, path.basename(final)) : [];
    if (candidates.length) {
      let source = candidates[0];
      for (const candidate of candidates) {
        if ((await hashFile(candidate)) === entry.sha256) {
          source = candidate;
          break;
        }
      }
      log(`Copying ${path.basename(final)} from the downloads folder`);
      fs.copyFileSync(source, part);
    } else {
      log(`Downloading ${entry.url} (${Math.ceil(entry.bytes / 1e6)} MB)`);
      const response = await fetchImpl(entry.url, { redirect: 'follow' });
      if (!response.ok || !response.body) throw new Stop(`Download failed (${response.status}): ${entry.url}`, 1);
      const handle = fs.openSync(part, 'wx');
      try {
        for await (const chunk of response.body) fs.writeSync(handle, chunk);
      } finally {
        fs.closeSync(handle);
      }
    }
    const hash = await hashFile(part);
    if (hash !== entry.sha256) {
      throw new Stop(`Wrong SHA-256 for ${path.basename(final)}: expected ${entry.sha256}, got ${hash}.`, 3);
    }
    fs.renameSync(part, final);
    return final;
  } finally {
    fs.rmSync(part, { force: true });
  }
}

async function findBuildTools(context) {
  const programs = context.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const vswhere = path.join(programs, 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  let msvc = false;
  if (fs.existsSync(vswhere)) {
    const result = await context.exec(
      vswhere,
      ['-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath', '-utf8'],
      { env: allowedEnv(context.env), capture: true },
    );
    msvc = result.code === 0 && result.stdout.trim() !== '';
  }
  const libs = path.join(programs, 'Windows Kits', '10', 'Lib');
  const sdk = fs.existsSync(libs) && fs.readdirSync(libs).some((version) => fs.existsSync(path.join(libs, version, 'um', 'x64', 'kernel32.lib')));
  return { msvc, sdk };
}

const stepHash = (manifest, ids) => createHash('sha256').update(ids.map((id) => fileFor(manifest, id).sha256).join()).digest('hex');

/** The three install steps: what they are made of and the file that shows they ran. */
function steps(manifest) {
  const rust = manifest.files.filter((file) => /^(rust|cargo)/.test(file.id)).map((file) => file.id);
  return [
    { name: 'rust', ids: rust, proof: ['cargo', 'bin', 'cargo.exe'] },
    { name: 'ffmpeg', ids: ['ffmpeg'], proof: ['ffmpeg', 'bin', 'ffprobe.exe'] },
    { name: 'libclang', ids: ['libclang'], proof: ['libclang'] },
  ].map((step) => ({ ...step, hash: stepHash(manifest, step.ids) }));
}

function readMarkers(tool) {
  try {
    return JSON.parse(fs.readFileSync(path.join(tool, 'setup.json'), 'utf8'));
  } catch {
    return {};
  }
}

function pendingSteps(tool, manifest) {
  const done = readMarkers(tool);
  return steps(manifest).filter((step) => done[step.name] !== step.hash || !fs.existsSync(path.join(tool, ...step.proof)));
}

async function planReport(context, project) {
  const tool = toolFolder(project);
  const tools = await (context.buildTools ?? (() => findBuildTools(context)))();
  const free = context.freeBytes(nearestExisting(tool).current);
  return {
    toolFolder: tool,
    installs: [`Rust ${context.manifest.rust} (own copy)`, 'FFmpeg (shared build with libx264)', 'libclang', 'Skia (prebuilt)', `fframes ${context.manifest.fframes.version} Rust packages`],
    downloadMB: Math.round(downloadBytes(context.manifest) / 1e6) + PACKAGES_MB,
    diskGB: 3,
    freeGB: Math.round((free / GIB) * 10) / 10,
    msvcBuildTools: tools.msvc,
    windowsSdk: tools.sdk,
    installed: pendingSteps(tool, context.manifest).length === 0,
  };
}

const MISSING_TOOLS = 'The Microsoft C++ build tools and a Windows SDK are needed. They are not part of this install and take several GB more: install "Build Tools for Visual Studio" with the "Desktop development with C++" workload yourself, then try again.';

function printPlan(context, plan, json) {
  if (json) return context.log(JSON.stringify(plan, null, 2));
  const yes = (found) => (found ? 'found' : 'MISSING');
  context.log([
    `Installs into: ${plan.toolFolder}`,
    ...plan.installs.map((item) => `  - ${item}`),
    `Download: about ${plan.downloadMB} MB. Disk: about 3 GB. Free there: ${plan.freeGB} GB.`,
    `Microsoft C++ build tools: ${yes(plan.msvcBuildTools)}. Windows SDK: ${yes(plan.windowsSdk)}.`,
    ...(plan.msvcBuildTools && plan.windowsSdk ? [] : [MISSING_TOOLS]),
    ...(plan.installed ? [] : ['Not checked: a graphics card with a Vulkan driver. Without one the first render stops.']),
    ...(plan.installed ? ['Already installed.'] : []),
  ].join('\n'));
}

async function setup(context, project, options) {
  const plan = await planReport(context, project);
  if (!options.yes) {
    printPlan(context, plan, false);
    throw new Stop('Nothing was changed. Run setup again with --yes to install.');
  }
  if (!plan.msvcBuildTools || !plan.windowsSdk) throw new Stop(MISSING_TOOLS);
  if (!plan.installed && context.freeBytes(nearestExisting(plan.toolFolder).current) < NEEDED_FREE) {
    throw new Stop(`At least 6 GB of free disk space are needed; ${plan.freeGB} GB are free.`);
  }
  const downloads = options.downloads ? path.resolve(context.cwd, options.downloads) : undefined;
  if (downloads && !fs.existsSync(downloads)) throw new Stop(`The downloads folder does not exist: ${downloads}`);

  const tool = plan.toolFolder;
  const { manifest } = context;
  fs.mkdirSync(tool, { recursive: true });
  fs.writeFileSync(path.join(tool, '.gitignore'), '*\n');
  // Every file is checked before any of them is run or unpacked.
  for (const entry of manifest.files) {
    await fetchVerified(entry, tool, { fetchImpl: context.fetchImpl, downloads, log: context.log });
  }
  const channel = fileFor(manifest, 'rust-channel');
  fs.writeFileSync(path.join(tool, `${channel.to}.sha256`), `${channel.sha256}  ${path.basename(channel.to)}\n`);

  for (const step of pendingSteps(tool, manifest)) {
    context.log(`Installing ${step.name}`);
    const started = Date.now();
    if (step.name === 'rust') {
      const installer = path.join(tool, fileFor(manifest, 'rustup-init').to);
      const args = ['-y', '--no-modify-path', '--profile', 'minimal', '--default-toolchain', manifest.rust];
      const result = await runChild(context, tool, installer, args, { cwd: tool });
      if (result.code !== 0) throw new Stop(`rustup-init failed with exit code ${result.code}.`, 1);
    } else {
      await unpack(context, tool, step.name, fileFor(manifest, step.name).to);
    }
    if (!fs.existsSync(path.join(tool, ...step.proof))) throw new Stop(`${step.name} did not install: ${path.join(tool, ...step.proof)} is missing.`, 1);
    fs.writeFileSync(path.join(tool, 'setup.json'), `${JSON.stringify({ ...readMarkers(tool), [step.name]: step.hash }, null, 2)}\n`);
    context.log(`Installed ${step.name} in ${seconds(started)} s`);
  }

  for (const name of ['rustc', 'cargo']) {
    const result = await runChild(context, tool, path.join(tool, 'cargo', 'bin', `${name}.exe`), ['--version'], { cwd: tool, capture: true });
    if (result.code !== 0 || !result.stdout.includes(` ${manifest.rust} `)) {
      throw new Stop(`${name} ${manifest.rust} was expected, got: ${result.stdout.trim() || `exit code ${result.code}`}`, 1);
    }
    context.log(result.stdout.trim());
  }
  context.log(`fframes is set up in ${tool}`);
  return 0;
}

/** Unpacks an archive into a new folder and gives it its name only when tar succeeded. */
async function unpack(context, tool, name, archive) {
  const staging = `${name}.new`;
  for (const folder of [staging, name]) fs.rmSync(path.join(tool, folder), { recursive: true, force: true });
  fs.mkdirSync(path.join(tool, staging));
  const tar = path.join(context.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  // Relative names, so the project's path never reaches tar's command line.
  const args = ['-xf', archive, '-C', staging, ...(name === 'ffmpeg' ? ['--strip-components=1'] : [])];
  const result = await runChild(context, tool, tar, args, { cwd: tool });
  if (result.code !== 0) throw new Stop(`Unpacking ${archive} failed with exit code ${result.code}.`, 1);
  fs.renameSync(path.join(tool, staging), path.join(tool, name));
}

const seconds = (since) => Math.round((Date.now() - since) / 100) / 10;

function filmFolder(project, film) {
  if (!film) throw new Stop('--film <folder> is missing.');
  const folder = insideProject(project, film, 'The film folder');
  const tool = toolFolder(project);
  if (folder === tool || folder.startsWith(tool + path.sep)) throw new Stop('The film folder cannot be inside the tool folder.');
  return folder;
}

function isFontFile(file) {
  const handle = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(4);
    fs.readSync(handle, head, 0, 4, 0);
    return head.equals(Buffer.from([0, 1, 0, 0])) || ['OTTO', 'true'].includes(head.toString('latin1'));
  } finally {
    fs.closeSync(handle);
  }
}

function newFilm(context, project, options) {
  const film = filmFolder(project, options.film);
  if (fs.existsSync(film)) throw new Stop(`The film folder already exists: ${film}`);
  if (!options.font) throw new Stop('--font <file.ttf|otf> is missing. Use a font of the project that it may use in films.');
  const font = path.resolve(context.cwd, options.font);
  const extension = path.extname(font).toLowerCase();
  if (!['.ttf', '.otf'].includes(extension) || !fs.existsSync(font) || !isFontFile(font)) {
    throw new Stop(`Not a .ttf or .otf font file: ${font}`);
  }
  fs.mkdirSync(path.dirname(film), { recursive: true });
  fs.cpSync(TEMPLATE, film, { recursive: true, errorOnExist: true });
  fs.mkdirSync(path.join(film, 'media'));
  fs.copyFileSync(font, path.join(film, 'media', `font${extension}`));
  context.log(`New film in ${film}. Change src/lib.rs, then run build.`);
  return 0;
}

/** Where the built program of one film is kept: the films share one build folder. */
function programOf(project, tool, film) {
  const key = createHash('sha256').update(path.relative(fs.realpathSync(project), film).toLowerCase()).digest('hex').slice(0, 16);
  return path.join(tool, 'bin', key, 'film.exe');
}

function readyTool(context, project) {
  const tool = toolFolder(project);
  if (pendingSteps(tool, context.manifest).length) throw new Stop('fframes is not set up in this project. Run setup first.');
  return tool;
}

async function build(context, project, options) {
  const film = filmFolder(project, options.film);
  if (!fs.existsSync(path.join(film, 'Cargo.toml'))) throw new Stop(`No film here (Cargo.toml is missing): ${film}`);
  const tool = readyTool(context, project);
  await fetchVerified(fileFor(context.manifest, 'skia'), tool, { fetchImpl: context.fetchImpl, log: context.log });
  const cargo = path.join(tool, 'cargo', 'bin', 'cargo.exe');
  // Cargo names the outputs of every film alike and judges them by file times, so after
  // another film it could keep that film's program. Then the film's own crate is removed
  // first; the other Rust packages stay built.
  const owner = path.join(tool, 'last-built-film.txt');
  const exe = programOf(project, tool, film);
  const steps = [['fetch', '--locked'], ['build', '--release', '--locked', '--offline']];
  if (!fs.existsSync(owner) || fs.readFileSync(owner, 'utf8') !== exe) {
    const name = /^name\s*=\s*"([^"]+)"/m.exec(fs.readFileSync(path.join(film, 'Cargo.toml'), 'utf8'))?.[1] ?? 'film';
    steps.splice(1, 0, ['clean', '--release', '--offline', '--locked', '-p', name]);
  }
  const started = Date.now();
  for (const args of steps) {
    if (args[0] === 'build') fs.writeFileSync(owner, exe);
    const result = await runChild(context, tool, cargo, args, { cwd: film });
    if (result.code !== 0) throw new Stop(`cargo ${args[0]} failed with exit code ${result.code}.`, 1);
  }
  const built = path.join(tool, 'target', 'release', 'film.exe');
  if (!fs.existsSync(built)) throw new Stop('The build made no film.exe. Keep the program name "film" in Cargo.toml.', 1);
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.copyFileSync(built, exe);
  fs.utimesSync(exe, new Date(), new Date());
  context.log(`Built in ${seconds(started)} s`);
  return 0;
}

// What a build reads. Stills and films of `run` also land in the film folder and do not count.
const SOURCES = ['Cargo.toml', 'Cargo.lock', 'build.rs', 'src', 'media'];

function newestChange(film) {
  const newest = (file) => {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat) return 0;
    return stat.isDirectory() ? Math.max(0, ...fs.readdirSync(file).map((name) => newest(path.join(file, name)))) : stat.mtimeMs;
  };
  return Math.max(...SOURCES.map((name) => newest(path.join(film, name))));
}

function builtFilm(context, project, options) {
  const film = filmFolder(project, options.film);
  const tool = readyTool(context, project);
  const exe = programOf(project, tool, film);
  if (!fs.existsSync(exe) || !fs.existsSync(film)) throw new Stop('This film is not built yet. Run build first.');
  if (newestChange(film) > fs.statSync(exe).mtimeMs) context.error('Note: the film changed after the last build. Run build to see the change.');
  return { film, tool, exe };
}

async function checkVideo(context, tool, file, expected) {
  const result = await runChild(context, tool, path.join(tool, 'ffmpeg', 'bin', 'ffprobe.exe'), [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,nb_frames,color_space,color_primaries,color_transfer',
    '-of', 'json', file,
  ], { capture: true });
  const stream = result.code === 0 ? JSON.parse(result.stdout).streams?.[0] : undefined;
  if (!stream) throw new Stop('The check of the video failed: ffprobe found no video stream.', 4);
  const frames = Number(stream.nb_frames);
  const wrong = [];
  if (stream.width !== expected.width || stream.height !== expected.height) wrong.push(`size ${stream.width}x${stream.height}, expected ${expected.width}x${expected.height}`);
  if (!(frames > 0)) wrong.push('no frames');
  for (const key of ['color_space', 'color_primaries', 'color_transfer']) {
    if (stream[key] !== 'bt709') wrong.push(`${key} is ${stream[key] ?? 'not set'}, expected bt709`);
  }
  if (wrong.length) throw new Stop(`The check of the video failed: ${wrong.join('; ')}.`, 4);
  return { width: stream.width, height: stream.height, frames };
}

function move(from, to) {
  try {
    fs.renameSync(from, to);
  } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    fs.copyFileSync(from, to);
  }
}

function csvSeparator(text) {
  const counts = new Map([[',', 0], [';', 0], ['\t', 0]]);
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '\n') break;
    else if (!quoted && counts.has(char)) counts.set(char, counts.get(char) + 1);
  }
  if (quoted) throw new Stop('Row 1 has an unclosed quote.');
  const [separator, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (!count) throw new Stop('Row 1 needs a comma, semicolon or tab separator.');
  return separator;
}

function csvBreak(text, i) {
  if (text[i] === '\n') return 1;
  if (text[i] === '\r' && text[i + 1] === '\n') return 2;
  return 0;
}

function csvCell(text, start, separator, row) {
  if (text[start] !== '"') {
    let end = start;
    while (end < text.length && text[end] !== separator && !csvBreak(text, end)) {
      if (text[end] === '"') throw new Stop(`Row ${row} has a quote inside an unquoted cell.`);
      end++;
    }
    return { cell: text.slice(start, end), end };
  }

  let quote = text.indexOf('"', start + 1);
  while (quote !== -1 && text[quote + 1] === '"') quote = text.indexOf('"', quote + 2);
  if (quote === -1) throw new Stop(`Row ${row} has an unclosed quote.`);
  const end = quote + 1;
  if (end < text.length && text[end] !== separator && !csvBreak(text, end)) {
    throw new Stop(`Row ${row} has text after a closing quote.`);
  }
  return { cell: text.slice(start + 1, quote).replaceAll('""', '"'), end };
}

function csvRow(text, start, separator, row) {
  const cells = [];
  while (true) {
    const { cell, end } = csvCell(text, start, separator, row);
    cells.push(cell);
    if (text[end] !== separator) return { cells, next: end + csvBreak(text, end) };
    start = end + 1;
  }
}

function filenameCase(name) {
  // Match case variants without expanding a letter such as ß into two letters.
  return [...name.toLowerCase()].map((char) => {
    const upper = char.toUpperCase();
    return upper.length === char.length ? upper : char;
  }).join('');
}

function versionRows(table) {
  const bytes = fs.readFileSync(table);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Stop('Please save the table as "CSV UTF-8".');
  }
  let end = text.length;
  while (text[end - 1] === '\n') {
    end -= text[end - 2] === '\r' ? 2 : 1;
  }
  text = text.slice(0, end);
  const separator = csvSeparator(text);
  const header = csvRow(text, 0, separator, 1);
  const keys = header.cells.map((cell) => cell.trim());
  const seen = new Set();
  keys.forEach((key, index) => {
    const column = `Row 1, column ${index + 1}`;
    if (!key) throw new Stop(`${column} has an empty key.`);
    if (seen.has(key)) throw new Stop(`${column} key "${key}" is repeated.`);
    seen.add(key);
  });
  const nameIndex = keys.indexOf('name');
  if (nameIndex < 0) throw new Stop('Row 1 needs a column called "name".');

  const names = new Set();
  const versions = [];
  let next = header.next;
  for (let row = 2; next < text.length; row++) {
    const record = csvRow(text, next, separator, row);
    next = record.next;
    const label = (index) => `Row ${row}, column ${index + 1} ("${keys[index]}")`;
    if (record.cells.length < keys.length) throw new Stop(`${label(record.cells.length)} is missing.`);
    if (record.cells.length > keys.length) throw new Stop(`Row ${row}, column ${keys.length + 1} is extra.`);
    const cells = record.cells.map((cell, index) => {
      const value = cell.trim();
      if (!value) throw new Stop(`${label(index)} is empty.`);
      return value;
    });
    const name = record.cells[nameIndex];
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(name) || name.endsWith(' ') ||
        /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])$/i.test(name)) {
      throw new Stop(`${label(nameIndex)} is not a valid file name: "${name}".`);
    }
    const folded = filenameCase(name);
    if (names.has(folded)) throw new Stop(`${label(nameIndex)} repeats the name "${name}".`);
    names.add(folded);
    const entries = keys.flatMap((key, index) => index === nameIndex ? [] : [[key, cells[index]]]);
    versions.push({ name, data: Object.fromEntries(entries) });
  }
  if (!versions.length) throw new Stop('The table has no rows below its header.');
  return versions;
}

function rowsPath(project, target, label) {
  const file = insideProject(project, target, label);
  const tool = toolFolder(project);
  if (file === tool || file.startsWith(tool + path.sep)) throw new Stop(`${label} cannot be inside the tool folder.`);
  return file;
}

function rows(context, project, options) {
  if (!options.table) throw new Stop('--table <list.csv> is missing.');
  if (!options.out) throw new Stop('--out <folder> is missing.');
  const table = rowsPath(project, options.table, 'The table');
  const out = rowsPath(project, options.out, 'The output folder');
  if (!fs.statSync(table, { throwIfNoEntry: false })?.isFile()) throw new Stop(`No table file here: ${options.table}`);
  if (!fs.statSync(nearestExisting(out).current).isDirectory()) throw new Stop(`Not an output folder: ${options.out}`);
  const jobs = versionRows(table).map(({ name, data }) => {
    const file = path.join(out, `${name}.json`);
    const existing = lstatOrNull(file);
    if (existing && !options.force) throw new Stop(`${file} exists. Use --force to replace it.`);
    if (existing && !existing.isFile()) throw new Stop(`${file} is not a regular file.`);
    return { file, json: `${JSON.stringify(data, null, 2)}\n` };
  });
  fs.mkdirSync(out, { recursive: true });
  for (const { file, json } of jobs) fs.writeFileSync(file, json);
  context.log(`${jobs.length} version files in ${options.out}`);
  return 0;
}

async function render(context, project, options) {
  if (!options.vars.length) throw new Stop('--vars <file.json> is missing.');
  if (!options.out) throw new Stop('--out <folder> is missing.');
  const { film, tool, exe } = builtFilm(context, project, options);
  const out = insideProject(project, options.out, 'The output folder');
  if (out === tool || out.startsWith(tool + path.sep)) throw new Stop('The output folder cannot be inside the tool folder.');
  const names = new Set();
  const jobs = options.vars.map((given) => {
    const vars = insideProject(project, given, 'The vars file');
    if (!fs.existsSync(vars)) throw new Stop(`The vars file does not exist: ${vars}`);
    const name = `${path.basename(vars, path.extname(vars))}.mp4`;
    if (names.has(name.toLowerCase())) throw new Stop(`Two vars files would both make ${name}.`);
    names.add(name.toLowerCase());
    const output = insideProject(project, path.join(out, name), 'The video');
    if (fs.existsSync(output) && !options.force) throw new Stop(`${output} exists. Use --force to replace it.`);
    return { vars, output };
  });
  fs.mkdirSync(out, { recursive: true });

  const results = [];
  for (const { vars, output } of jobs) {
    const started = Date.now();
    // The video is made and checked in a temporary folder: a failed one never gets the name.
    await withOwnTemp(tool, async (staging) => {
      const video = path.join(staging, 'out.mp4');
      const run = await runChild(context, tool, exe, ['--vars', vars, '--json', 'render', '-o', video], { cwd: film, capture: true });
      if (run.code !== 0) throw new Stop(`Rendering ${path.basename(output)} failed with exit code ${run.code}. ${run.stdout.trim()}`, 1);
      let expected;
      try {
        expected = JSON.parse(run.stdout.slice(run.stdout.indexOf('{')));
      } catch {
        throw new Stop(`The film printed no result for ${path.basename(output)}.`, 1);
      }
      const checked = await checkVideo(context, tool, video, expected);
      move(video, output);
      results.push({ vars, output, ...checked, seconds: seconds(started) });
    });
    const last = results.at(-1);
    (options.json ? context.error : context.log)(`${last.output}: ${last.width}x${last.height}, ${last.frames} frames, BT.709, ${last.seconds} s`);
  }
  if (options.json) context.log(JSON.stringify({ films: results }, null, 2));
  return 0;
}

async function run(context, project, options) {
  if (!options.rest.length) throw new Stop('Give the film\'s own command after --, e.g. -- frame 50%');
  const { film, tool, exe } = builtFilm(context, project, options);
  const args = [...options.rest];
  args.forEach((arg, index) => {
    // The film runs in its own folder; --vars means the same file here as in render.
    if (arg === '--vars' && args[index + 1] !== undefined) {
      args[index + 1] = insideProject(project, args[index + 1], 'The vars file');
    } else if (arg.startsWith('--vars=')) {
      args[index] = `--vars=${insideProject(project, arg.slice('--vars='.length), 'The vars file')}`;
    }
  });
  options.rest.forEach((arg, index) => {
    let value;
    if (arg === '-o' || arg === '--output') value = options.rest[index + 1];
    else if (arg.startsWith('--output=')) value = arg.slice('--output='.length);
    else if (/^-o./.test(arg)) value = arg.slice(2).replace(/^=/, '');
    if (value !== undefined) insideProject(project, path.resolve(film, value), 'The output');
  });
  const result = await runChild(context, tool, exe, args, { cwd: film });
  return result.code;
}

function parseArgs(argv) {
  const [command, ...args] = argv;
  const options = { vars: [], rest: [] };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') {
      options.rest = args.slice(i + 1);
      break;
    }
    const name = arg.slice(2);
    if (['--yes', '--force', '--json'].includes(arg)) options[name] = true;
    else if (['--project', '--film', '--font', '--downloads', '--table', '--out', '--vars'].includes(arg)) {
      if (args[i + 1] === undefined || args[i + 1].startsWith('--')) throw new Stop(`${arg} needs a value.`);
      if (name === 'vars') {
        while (args[i + 1] !== undefined && !args[i + 1].startsWith('--')) options.vars.push(args[++i]);
      } else options[name] = args[++i];
    } else throw new Stop(`Unknown argument: ${arg}\n${USAGE}`);
  }
  return { command, options };
}

const COMMANDS = {
  plan: async (context, project, options) => {
    printPlan(context, await planReport(context, project), options.json);
    return 0;
  },
  setup,
  new: newFilm,
  build,
  rows,
  render,
  run,
};

/** Runs one command and returns the exit code. `deps` replaces the outside world in tests. */
export async function main(argv, deps = {}) {
  const context = {
    platform: process.platform,
    arch: process.arch,
    env: process.env,
    cwd: process.cwd(),
    fetchImpl: fetch,
    exec: execDefault,
    log: (line) => console.log(line),
    error: (line) => console.error(line),
    freeBytes: (folder) => {
      const stats = fs.statfsSync(folder);
      return stats.bavail * stats.bsize;
    },
    ...deps,
  };
  try {
    if (!argv.length || argv[0] === '--help' || argv[0] === 'help') {
      context.log(USAGE);
      return argv.length ? 0 : 2;
    }
    if (context.platform !== 'win32' || context.arch !== 'x64') {
      throw new Stop(`This helper works on Windows x64 only, not on ${context.platform} ${context.arch}.`);
    }
    const { command, options } = parseArgs(argv);
    if (!Object.hasOwn(COMMANDS, command)) throw new Stop(`Unknown command: ${command}\n${USAGE}`);
    if (!options.project && command !== 'plan') throw new Stop('--project <dir> is missing.');
    const project = path.resolve(context.cwd, options.project ?? '.');
    if (!fs.existsSync(project)) throw new Stop(`The project folder does not exist: ${project}`);
    context.manifest ??= loadManifest();
    return await COMMANDS[command](context, project, options);
  } catch (error) {
    if (!(error instanceof Stop)) {
      context.error(`Failed: ${error.message}`);
      return 1;
    }
    context.error(error.message);
    return error.code;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
