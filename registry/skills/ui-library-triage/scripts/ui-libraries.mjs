/**
 * ui-library-triage: read a project and print the library options for one job.
 *
 *   node ui-libraries.mjs detect      [--project <folder>]
 *   node ui-libraries.mjs options     --job <id> [--project <folder>] [--asked "<the user's words>"]
 *   node ui-libraries.mjs verify-copy [--recorded <copied.json>] <file>...
 *
 * Node 20+, built-ins only. It reads files and prints JSON. It writes, installs, runs and downloads nothing: the commands in its
 * output are for the role that installs, after the user's yes. Exit 0: done. Exit 1: a copied file changed. Exit 2: a bad call.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(HERE, '..', 'references', 'libraries.json');
const RECORD_FILE = path.join('.agents-universe', 'ui-libraries', 'copied.json');
const FORMER_RECORD_FILE = path.join('.agents-united', 'ui-libraries', 'copied.json'); // made before the rename: read, never written

/** Packages that are a component base of their own. A project should have one. */
const BASES = {
  '@base-ui/react': 'Base UI', '@base-ui-components/react': 'Base UI', 'radix-ui': 'Radix', 'react-aria-components': 'React Aria',
  '@headlessui/react': 'Headless UI', '@ark-ui/react': 'Ark UI', '@ui-sdk/react': 'UI SDK', '@mui/material': 'MUI', '@chakra-ui/react': 'Chakra UI',
  '@mantine/core': 'Mantine', antd: 'Ant Design', '@heroui/react': 'HeroUI', '@fluentui/react-components': 'Fluent UI',
};
/** Radix helpers that any project may hold without using Radix as its base. */
const RADIX_HELPERS = new Set(['@radix-ui/react-icons', '@radix-ui/react-slot', '@radix-ui/colors']);
const SHADCN_BASES = { base: 'Base UI', radix: 'Radix', aria: 'React Aria', 'ui-sdk': 'UI SDK' };
const LOCKFILES = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['package-lock.json', 'npm'], ['npm-shrinkwrap.json', 'npm']];
const INSTALL = { npm: 'npm install --save-exact', pnpm: 'pnpm add --save-exact', yarn: 'yarn add --exact', bun: 'bun add --exact' };
const RUN = { npm: 'npx --yes', pnpm: 'pnpm dlx', yarn: 'yarn dlx', bun: 'bunx' };

class UsageError extends Error {}

const nameOf = spec => spec.slice(0, spec.lastIndexOf('@'));
const versionOf = spec => spec.slice(spec.lastIndexOf('@') + 1);
const majorOf = range => Number(/\d+/.exec(range ?? '')?.[0] ?? Number.NaN);

/** Whether a version or range such as ^1.21.4 starts below `floor`. A word such as "latest" is not. */
const startsBelow = (range, floor) => {
  const [have, want] = [range, floor].map(text => /(\d+)\.(\d+)\.(\d+)/.exec(text)?.slice(1).map(Number));
  if (!have) return false;
  const at = have.findIndex((part, index) => part !== want[index]);
  return at >= 0 && have[at] < want[at];
};

/** Why an installed package of this library needs an update, or null when its version is safe or has no known floor. */
function updateNeeded({ safeFrom }, name, project) {
  if (!safeFrom?.packages.includes(name) || !startsBelow(project.installed[name], safeFrom.version)) return null;
  return `${safeFrom.why} It needs an update to ${safeFrom.version} or later; the project's owner decides.`;
}

export function loadData(file = DATA_FILE) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new UsageError(`Cannot read ${label}: ${error.message}`);
  }
}

/** The folder and every folder above it, nearest first, up to the repository root. */
function upward(dir) {
  const dirs = [];
  for (let current = dir; ; current = path.dirname(current)) {
    dirs.push(current);
    if (fs.existsSync(path.join(current, '.git')) || path.dirname(current) === current) return dirs;
  }
}

function findPackageManager(dirs, notes) {
  for (const dir of dirs) {
    const manifest = path.join(dir, 'package.json');
    if (fs.existsSync(manifest)) {
      const field = /^(npm|pnpm|yarn|bun)@/.exec(String(readJson(manifest, 'package.json').packageManager ?? ''));
      if (field) return field[1];
    }
    const found = LOCKFILES.filter(([file]) => fs.existsSync(path.join(dir, file)));
    if (new Set(found.map(([, name]) => name)).size > 1) notes.push(`More than one lockfile in ${path.basename(dir)}: ${found.map(([file]) => file).join(', ')}. Ask which package manager is used.`);
    if (found.length > 0) return found[0][1];
  }
  notes.push('No lockfile found: npm is assumed. Confirm it before an install.');
  return 'npm';
}

function findFramework(deps, root) {
  if (deps['react-native'] || deps.expo) return 'react-native';
  if (deps.react || deps.next) return 'react';
  if (deps.vue || deps.nuxt) return 'vue';
  if (deps.svelte || deps['@sveltejs/kit']) return 'svelte';
  if (fs.existsSync(path.join(root, 'index.html'))) return 'html';
  return 'unknown';
}

function findShadcn(root, bases) {
  const file = path.join(root, 'components.json');
  if (!fs.existsSync(file)) return null;
  const config = readJson(file, 'components.json');
  const byStyle = /^(base|radix|aria|ui-sdk)-/.exec(String(config.style ?? ''))?.[1];
  // Before shadcn wrote the base down, it was always Radix.
  return { base: SHADCN_BASES[config.base] ?? SHADCN_BASES[byStyle] ?? bases[0] ?? 'Radix' };
}

/** Read what the project is and has. The nearest package.json above the folder counts; its lockfile may be further up. */
export function detectProject(dir) {
  const start = path.resolve(dir);
  if (!fs.existsSync(start) || !fs.statSync(start).isDirectory()) throw new UsageError(`No such folder: ${dir}`);
  const notes = [];
  const dirs = upward(start);
  const root = dirs.find(item => fs.existsSync(path.join(item, 'package.json'))) ?? start;
  const manifest = fs.existsSync(path.join(root, 'package.json')) ? readJson(path.join(root, 'package.json'), 'package.json') : {};
  const installed = { ...manifest.devDependencies, ...manifest.peerDependencies, ...manifest.dependencies };
  const bases = [...new Set(Object.keys(installed).flatMap(name =>
    BASES[name] ?? (/^@radix-ui\/react-/.test(name) && !RADIX_HELPERS.has(name) ? 'Radix' : [])))];
  const shadcn = findShadcn(root, bases);
  if (shadcn && !bases.includes(shadcn.base)) bases.push(shadcn.base);
  if (bases.length > 1) notes.push(`The project already has ${bases.length} component bases (${bases.join(', ')}). Say so; do not add another.`);
  const framework = findFramework(installed, root);
  if (framework === 'unknown') notes.push('No framework found: ask which one. The options below are for React.');
  return {
    root, framework, app: installed.next ? 'next' : installed.vite ? 'vite' : null, react: installed.react ?? null, tailwind: installed.tailwindcss ?? null,
    packageManager: findPackageManager(upward(root), notes), bases, shadcn, installed, notes,
  };
}

/** Refused, held or named-only entries that the user's words name, or that the project holds. */
function refusedIn(data, project, asked) {
  const text = ` ${asked.toLowerCase()} `;
  const named = word => new RegExp(`(?<![\\w-])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(text);
  return data.refused.filter(item => item.words.some(named) || item.packages.some(name => project.installed[name]));
}

function commandsFor(library, project, pins) {
  const { packageManager, installed, shadcn } = project;
  // A part has the same name on every base. On Radix, `drawer` installs Vaul, so the part is only right on the base we mean.
  const otherBase = Boolean(library.shadcnItems && shadcn && library.fit.brings && library.fit.brings !== shadcn.base);
  const viaShadcn = Boolean(library.shadcnItems) && !otherBase && (Boolean(shadcn) || library.id === 'shadcn');
  const wanted = library.packages.filter(name => !installed[name] && !(library.copied && name !== library.packages[0]));
  const specs = wanted.filter(name => name !== 'shadcn').map(name => pins.get(name));
  const commands = [];
  if (viaShadcn) {
    const cli = `${RUN[packageManager]} ${pins.get('shadcn')}`;
    if (!shadcn) commands.push(`${cli} init${project.app ? ` -t ${project.app}` : ''} -b base -p nova -y --no-monorepo`);
    commands.push(`${cli} add ${library.shadcnItems.join(' ')} --dry-run`, `${cli} add ${library.shadcnItems.join(' ')}`);
  }
  // Copied parts that need a package say so themselves, so nothing is installed for the others.
  if (specs.length > 0 && !(library.delivery === 'copied code' && library.copied)) commands.push(`${INSTALL[packageManager]} ${specs.join(' ')}`);
  return { commands, viaShadcn, otherBase };
}

/** What the installing role does after the commands. It stands on the card: in a live test no role opened the install page. */
function stepsAfter(commands, viaShadcn, source, repair) {
  if (commands.length === 0 && !source) return [];
  const steps = [];
  if (viaShadcn) steps.push('Compare package.json with its state before (git diff, or a copy kept inside the project). Put every version that was there back, set the new packages to the versions on this card, and install once more.');
  if (source) steps.push(`Run verify-copy on each file before you change it: it must say "inspected". Put the licence beside the files as LICENSE.${source.id}, and add the reduced-motion guard.`);
  if (repair) steps.push(repair);
  if (viaShadcn || source) steps.push(`Read the added files. After your last change to them, run verify-copy again and write each hash into ${RECORD_FILE.replaceAll(path.sep, '/')}: { "schema": "ui-library-copies/1", "files": { "<path>": "<sha256>" } }`);
  steps.push('Run the type check and the build, and report every command with its exit code.', 'If the yes covered it, add one line to the project\'s instructions file: UI library: <job> uses <name> (chosen <date>, reason: <reason>).');
  return steps;
}

function cardFor(data, option, project) {
  const library = data.libraries.find(item => item.id === option.library);
  const pins = new Map(data.packages.map(item => [nameOf(item.spec), item.spec]));
  const warnings = [];
  const blockers = [];
  if (library.fit.react && project.react && majorOf(project.react) < library.fit.react) blockers.push(`Needs React ${library.fit.react} or newer; the project has ${project.react}.`);
  if (library.fit.tailwind && !project.tailwind) blockers.push('Needs Tailwind 4, which the project does not have. Never add it without saying so.');
  else if (library.fit.tailwind && majorOf(project.tailwind) < 4) blockers.push(`Needs Tailwind 4; the project has ${project.tailwind}.`);
  const { brings } = library.fit;
  if (brings && project.bases.length > 0 && !project.bases.includes(brings)) {
    blockers.push(`Adds ${brings} as a second component base beside ${project.bases.join(' and ')}. Needs this warning and a separate yes.`);
  }
  for (const name of library.packages.filter(item => project.installed[item])) {
    const update = updateNeeded(library, name, project);
    warnings.push(`${name} is already there at ${project.installed[name]}. ${update ?? `Keep that version (we tested ${versionOf(pins.get(name))}).`}`);
  }
  const { commands, viaShadcn, otherBase } = commandsFor(library, project, pins);
  if (otherBase) warnings.push(`Take it from ${library.source}, not the shadcn part: here shadcn would add its ${project.shadcn.base} version, which can install something else.`);
  if (viaShadcn) {
    warnings.push('shadcn writes loose versions and can replace yours with an older one: compare package.json before and after, put every version that was there back, then run the last command.');
  } else if (library.delivery === 'copied code' && library.shadcnItems) {
    warnings.push('These are shadcn parts: set up the job component-base first.');
  }
  const source = data.copied.find(item => item.id === library.copied);
  // A repair without a base belongs to the package itself; one with a base only to the shadcn part on that base.
  const repairFits = library.repair && (!library.repair.base || (viaShadcn && library.repair.base === (project.shadcn?.base ?? 'Base UI')));
  const repair = repairFits ? library.repair.do : undefined;
  return {
    job: option.when, library: library.id, name: library.name, recommended: false, status: blockers.length > 0 ? 'does not fit as it is' : 'fits',
    why: library.useWhen, not: library.notWhen, warnings: [...blockers, ...warnings], commands, needs: library.needs, afterInstall: stepsAfter(commands, viaShadcn, source, repair),
    versions: library.packages.map(name => pins.get(name)),
    ...(source ? { copyFrom: { repository: source.repository, commit: source.commit, licence: source.licence, licenceFile: source.licenceFile, parts: source.items.map(item => `${item.name}${item.needs.length > 0 ? ` (needs ${item.needs.join(', ')})` : ''}`) } } : {}),
    licence: library.licence, cost: library.cost, size: library.size, accessibility: library.accessibility, reducedMotion: library.reducedMotion, notChecked: library.checked.not,
  };
}

/** The option cards of one job in this project: no library first, then what is there, then the default and the alternatives. */
export function optionsFor(data, jobId, project, asked = '') {
  const job = data.jobs.find(item => item.id === jobId);
  if (!job) throw new UsageError(`Unknown job "${jobId}". Known jobs: ${data.jobs.map(item => item.id).join(', ')}`);
  const result = {
    job: job.id, noLibrary: { when: job.noLibraryWhen, do: job.noLibraryDo }, recommended: '', cards: [], refused: refusedIn(data, project, asked), notes: [...project.notes],
  };
  if (project.framework === 'react-native') {
    result.recommended = 'This Skill does not cover React Native.';
    return result;
  }
  if (['vue', 'svelte', 'html'].includes(project.framework)) {
    const row = data.otherFrameworks.find(item => item.job === job.id);
    result.recommended = row ? row[project.framework] : 'We checked no library for this job and framework: build it by hand, or ask.';
    result.notes.push('Checked for licence, age and known vulnerabilities, but not built: there is no tested version. Find a version at least 14 days old, show it, and wait for the yes.');
    return result;
  }
  const options = [job.default, ...job.alternatives].filter(option => 'library' in option);
  result.cards = options.map(option => cardFor(data, option, project));
  const there = Object.keys(job.installed).filter(name => project.installed[name]);
  if (job.id === 'component-base' && project.bases.length > 0) {
    result.recommended = `Keep the base the project has: ${project.shadcn ? `shadcn/ui on ${project.shadcn.base}` : project.bases.join(', ')}. No new library.`;
  } else if (there.length > 0) {
    result.recommended = `Keep ${there.map(name => `${name} (${project.installed[name]})`).join(', ')}, already in the project. Change only when it cannot do the job, and say what is missing.`;
    for (const library of data.libraries) {
      for (const name of there) {
        const update = updateNeeded(library, name, project);
        if (update) result.recommended += ` ${name}: ${update}`;
      }
    }
  } else if ('own' in job.default) {
    result.recommended = `${job.default.own}: no new library.`;
  } else {
    // An alternative with `asked` words is made for that wish, so it goes before the default.
    const wish = job.alternatives.find(option => option.asked?.some(words => asked.toLowerCase().includes(words)));
    const first = result.cards.find(card => card.status === 'fits' && card.library === wish?.library) ?? result.cards.find(card => card.status === 'fits');
    if (first) {
      first.recommended = true;
      result.recommended = first.name;
    } else {
      result.recommended = job.blocked ?? `${job.noLibraryDo} None of the options fits this project as it is.`;
    }
  }
  return result;
}

/** SHA-256 of the text with LF line ends, so a Windows checkout gives the same value. */
export const hashText = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

/** `inspected`: the file we read. `recorded`: as it was when copied. `changed`: not as recorded. `unknown`: neither. */
export function verifyCopies(data, files, recorded = {}) {
  const known = new Map(data.copied.flatMap(source => source.items.flatMap(item => item.files.map(file => [file.sha256, `${source.id} ${item.name}`]))));
  return files.map(file => {
    const sha256 = hashText(fs.readFileSync(file, 'utf8'));
    if (known.has(sha256)) return { file, status: 'inspected', sha256, match: known.get(sha256) };
    if (recorded[file] === undefined) return { file, status: 'unknown', sha256 };
    return { file, status: recorded[file] === sha256 ? 'recorded' : 'changed', sha256 };
  });
}

function parseArgs(args, allowed) {
  const flags = {};
  const rest = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (!arg.startsWith('--')) {
      rest.push(arg);
      continue;
    }
    const name = arg.slice(2);
    if (!allowed.includes(name)) throw new UsageError(`Unknown option ${arg}`);
    const value = args[++index];
    if (value === undefined) throw new UsageError(`${arg} needs a value`);
    flags[name] = value;
  }
  return { flags, rest };
}

function main([command, ...args]) {
  if (command === 'detect') {
    const { flags, rest } = parseArgs(args, ['project']);
    if (rest.length > 0) throw new UsageError(`Unexpected argument ${rest[0]}`);
    return [detectProject(flags.project ?? '.'), 0];
  }
  if (command === 'options') {
    const { flags, rest } = parseArgs(args, ['job', 'project', 'asked']);
    if (rest.length > 0) throw new UsageError(`Unexpected argument ${rest[0]}`);
    if (!flags.job) throw new UsageError('options needs --job');
    return [optionsFor(loadData(), flags.job, detectProject(flags.project ?? '.'), flags.asked), 0];
  }
  if (command === 'verify-copy') {
    const { flags, rest } = parseArgs(args, ['recorded']);
    if (rest.length === 0) throw new UsageError('verify-copy needs at least one file');
    for (const file of rest) if (!fs.existsSync(file)) throw new UsageError(`No such file: ${file}`);
    const record = flags.recorded ?? (!fs.existsSync(RECORD_FILE) && fs.existsSync(FORMER_RECORD_FILE) ? FORMER_RECORD_FILE : RECORD_FILE);
    if (flags.recorded && !fs.existsSync(record)) throw new UsageError(`No such file: ${record}`);
    const recorded = fs.existsSync(record) ? readJson(record, 'the record of copied files').files ?? {} : {};
    const result = verifyCopies(loadData(), rest, recorded);
    return [result, result.some(item => item.status === 'changed') ? 1 : 0];
  }
  throw new UsageError('Use: detect | options --job <id> | verify-copy <file>...');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [result, code] = main(process.argv.slice(2));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    process.exitCode = code;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    process.stderr.write(`ui-libraries: ${error.message}\n`);
    process.exitCode = 2;
  }
}
