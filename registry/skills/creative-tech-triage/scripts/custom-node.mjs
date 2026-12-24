/**
 * Custom node packs for ComfyUI (ADR 0119): is our checked version the newest one, and how is one full commit installed?
 *
 *   node custom-node.mjs list                                   the packs of our library
 *   node custom-node.mjs check <name | folder | owner/name | https://github.com/owner/name> [--json]
 *   node custom-node.mjs record <name> --commit <sha> --before <sha | none | text> --choice <ours|newer|new>
 *                        --checked-on <YYYY-MM-DD> [--repo owner/name] [--licence X] [--note text] [--file media/comfyui-nodes.json]
 *
 * It installs nothing and starts nothing. check sends plain GET requests to https://api.github.com without a sign-in; record
 * writes the project's own record. What GitHub returns is data of a stranger: no commit message is printed. Exit codes:
 * 0 the same version, 1 a decision is needed (newer, rewritten or unknown), 2 wrong call, 3 the repository cannot be reached.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Refusal } from './workflow-job.mjs';

const LIBRARY = fileURLToPath(new URL('../references/custom-nodes.json', import.meta.url));
const API = 'https://api.github.com';
const RECORD = 'media/comfyui-nodes.json';
const SHA = /^[0-9a-f]{40}$/;
const REPO = /^[A-Za-z0-9][A-Za-z0-9-]*\/(?!\.{1,2}$)[A-Za-z0-9._-]+$/;
const USAGE = 'usage: custom-node.mjs list | check <name or github.com address> [--json] | record <name> --commit <sha> --before <sha|none|text> --choice <ours|newer|new> --checked-on <date>';
const EXIT = { same: 0, newer: 1, rewritten: 1, unknown: 1, unreachable: 3 };

export const loadPacks = (file = LIBRARY) => JSON.parse(fs.readFileSync(file, 'utf8')).packs;

/** Data of a stranger: no control, direction or invisible characters, and not without end. */
export const clean = (value, most = 200) => String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').slice(0, most);

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** The pack of ours and the repository that a word names. No search: a plain name that is not ours has no repository. */
export function target(text, packs) {
  const supported = () => new Refusal('only github.com repositories are supported: give the name of a pack, owner/name or https://github.com/owner/name');
  let repo = null;
  if (/^[a-z][a-z0-9+.-]*:|@/i.test(text)) {
    const address = /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(text);
    if (!address) throw supported();
    repo = `${address[1]}/${address[2]}`;
  } else if (text.includes('/')) repo = text;
  if (repo !== null) {
    if (!REPO.test(repo)) throw supported();
    return { repo, pack: packs.find(pack => same(pack.repo, repo)) ?? null };
  }
  const pack = packs.find(item => [item.id, item.name, item.folder].some(name => same(name, text))) ?? null;
  return { repo: pack?.repo ?? null, pack };
}

// -------------------------------------------------------------------------------------------------------------------- GitHub

class Unreachable extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function get(fetcher, route) {
  let response;
  try {
    response = await fetcher(`${API}${route}`, { headers: { 'User-Agent': 'agents-united', Accept: 'application/vnd.github+json' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (response.url && !response.url.startsWith(`${API}/`)) throw new Unreachable('GitHub sent the request to another host, so it was not used');
    if (response.ok) return await response.json();
  } catch (error) {
    if (error instanceof Unreachable) throw error;
    throw new Unreachable(error?.name === 'TimeoutError' ? 'no answer within 20 seconds' : 'no connection, or an answer that could not be read');
  }
  const limited = response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0');
  throw new Unreachable(limited ? "GitHub's hourly limit for requests without a sign-in is used up" : `GitHub answered ${response.status}`, response.status);
}

function commitOf(body) {
  if (!SHA.test(body?.sha ?? '')) throw new Unreachable('GitHub did not give a commit');
  return { sha: body.sha, date: day(body.commit?.committer?.date) };
}
const day = value => (/^\d{4}-\d{2}-\d{2}/.test(value ?? '') ? value.slice(0, 10) : 'unknown date');

/** Files of a change that run at install or at start, or that nobody can read. */
const FIRST = /(^|\/)(install[^/]*|prestartup_script\.py|setup\.py|pyproject\.toml|__init__\.py|requirements[^/]*)$|\.(sh|bat|cmd|ps1|so|pyd|dll|dylib|exe|bin|whl|zip|7z|tar|gz|pkl|pickle|pt|pth|ckpt|pyc|node|jar)$/i;
function sortFiles(files) {
  const first = [], rest = [];
  for (const file of files) {
    const name = String(file?.filename ?? '');
    const unreadable = file?.patch === undefined && file?.changes === 0 && ['added', 'modified'].includes(file?.status);
    (FIRST.test(name) || unreadable ? first : rest).push(clean(name));
  }
  return { first, others: rest.length, cutOff: files.length >= 300 };
}

/** What is known about one repository. It throws nothing for an unreachable one: that is a state. */
export async function look({ repo, pack }, packs, fetcher) {
  const result = { state: 'unreachable', pack, repo, ours: pack?.commit ?? null, newest: null };
  try {
    const info = await get(fetcher, `/repos/${repo}`);
    const full = clean(info?.full_name);
    const branch = info?.default_branch;
    if (!REPO.test(full) || typeof branch !== 'string' || !branch) throw new Unreachable('GitHub did not describe a repository');
    // A renamed repository that is now one of ours is still ours.
    const mine = pack ?? packs.find(item => same(item.repo, full)) ?? null;
    Object.assign(result, { pack: mine, ours: mine?.commit ?? null, licence: clean(info.license?.spdx_id) || 'none named', archived: info.archived === true, pushedOn: day(info.pushed_at) });
    if (!same(full, mine?.repo ?? repo)) result.movedTo = full;
    const head = commitOf(await get(fetcher, `/repos/${full}/commits/${encodeURIComponent(branch)}`));
    Object.assign(result, { newest: head.sha, newestOn: head.date });
    if (!mine) return { ...result, state: 'unknown' };
    if (head.sha === mine.commit) return { ...result, state: 'same' };
    let compare;
    // One commit a page: the first page holds the oldest change and the list of files (at most 300); ahead_by has the number.
    try { compare = await get(fetcher, `/repos/${full}/compare/${mine.commit}...${head.sha}?per_page=1&page=1`); } catch (error) {
      if (error instanceof Unreachable && error.status === 404) return { ...result, state: 'rewritten' };
      throw error;
    }
    if (compare?.status === 'identical') return { ...result, state: 'same' };
    if (compare?.status !== 'ahead') {
      if (compare?.status === 'diverged' || compare?.status === 'behind') return { ...result, state: 'rewritten' };
      throw new Unreachable('GitHub did not compare the two versions');
    }
    if (!Number.isInteger(compare.ahead_by)) throw new Unreachable('GitHub did not count the changes');
    return { ...result, state: 'newer', changes: compare.ahead_by, oldestOn: day(compare.commits?.[0]?.commit?.committer?.date), files: sortFiles(Array.isArray(compare.files) ? compare.files : []) };
  } catch (error) {
    if (!(error instanceof Unreachable)) throw error;
    return { ...result, state: 'unreachable', why: error.message };
  }
}

// --------------------------------------------------------------------------------------------------------------- the answer

function tellUser(result) {
  const { state, pack } = result;
  const name = pack?.name ?? result.repo?.split('/')[1];
  if (state === 'same') return `The version of ${name} that we checked on ${pack.checkedOn} is the newest one in its repository. Checked means that the code was looked at on that date, as far as our record says.`;
  if (state === 'newer') return `${name} has ${result.changes} newer ${result.changes === 1 ? 'change' : 'changes'} since the version that we checked on ${pack.checkedOn} (oldest ${result.oldestOn}, newest ${result.newestOn}). I can install our checked version now, or check the newer one first and install it if it passes.`;
  if (state === 'rewritten') return `The history of ${name} was rewritten, so the version that we checked on ${pack.checkedOn} is no longer in its main branch. I can install our checked version if it can still be fetched, or check the newest one first, as a new pack.`;
  if (state === 'unknown') return result.newest
    ? `${name} is not in our library, so I check its code first. A pack that fails the check is not installed. I tell you what I find and ask before I install it.`
    : `${result.name} is not in our library and I do not know its repository. Please give me the address of its repository on github.com.`;
  return pack
    ? `I could not compare versions, because the repository of ${name} cannot be reached. I can install the version that we checked on ${pack.checkedOn}, if it can still be fetched.`
    : 'I could not compare versions, because that repository cannot be reached. I cannot check the pack, so it is not installed.';
}

function installSteps(result, commit) {
  const { pack } = result;
  const repo = result.movedTo ?? pack?.repo ?? result.repo;
  const folder = `<ComfyUI>/custom_nodes/${pack?.folder ?? repo.split('/')[1]}`;
  return [
    `Note what is there now: git -C ${folder} rev-parse HEAD (no folder: none), and <ComfyUI's python> -m pip freeze.`,
    `New folder: git clone --no-checkout https://github.com/${repo}.git ${folder}, then git -C ${folder} checkout --detach ${commit}. Folder already there: git -C ${folder} fetch origin ${commit}, then the same checkout.`,
    `When the pack has requirements: <ComfyUI's python> -m pip install --dry-run --only-binary=:all: -r ${folder}/requirements.txt, and read what would change (without that option a dry run can run the build code of a package). A change of PyTorch or of a package of ComfyUI itself is a question to the user. Then install without --dry-run.`,
    'Ask the user before you restart ComfyUI. Never use install_node.',
    `Write the record: node custom-node.mjs record ${pack?.name ?? repo.split('/')[1]} --commit ${commit} --before <sha or none> --choice <ours|newer|new>${pack ? '' : ` --repo ${repo}`} --checked-on <YYYY-MM-DD> --note "<read line by line; only searched; cannot be read>".`,
  ];
}

function nextSteps(result) {
  const { state, pack, newest } = result;
  const steps = ['Read references/custom-nodes.md, give the user the words above (with the Our record line and each Finding line), and install nothing before their yes.'];
  if (state === 'unknown' && !newest) return ['Ask the user for the address of its repository. Never guess it and never search for it.', 'Then run: custom-node.mjs check <address>.'];
  if (state === 'unreachable' && !pack) return [...steps, 'Install nothing. Try the check again later.'];
  if (state === 'unknown') {
    steps.push(`Check https://github.com/${result.movedTo ?? result.repo} at ${newest} as a new pack: search all of it and read line by line what the check list names. A pack that fails, or a check that you cannot finish: install nothing.`);
    steps.push('Stop here: tell the user what you found and what you only searched, and ask if they still want it. Their request to install came before the findings, so it is not that yes.');
    return [...steps, ...installSteps(result, newest)];
  }
  if (state === 'newer') {
    const { first, others, cutOff } = result.files;
    steps.push(`Ask which one: our checked ${pack.commit}, or the newer ${newest} after a security check.`);
    steps.push(`For the newer one, read what changed: https://github.com/${result.movedTo ?? pack.repo}/compare/${pack.commit}...${newest}\n   Look first at: ${first.join(', ') || 'no install, start or binary file changed'}\n   ${others} other changed ${others === 1 ? 'file' : 'files'}.${cutOff ? " GitHub's list of files is cut off at 300: there are more." : ''}\n   It fails, or you cannot finish the check: take ours and say why. It passes with a finding: tell the user before you install it.`);
    return [...steps, ...installSteps(result, '<commit>'), `<commit> is our ${pack.commit}, or ${newest} when the user chose it and it passed. Nothing else.`];
  }
  if (state === 'rewritten') steps.push(`To take the newest one instead, check it as a new pack at ${newest}. A pack that fails is not installed.`);
  return [...steps, ...installSteps(result, pack.commit)];
}

const findings = result => [
  ...(result.movedTo ? [`Finding: the repository now lives at ${result.movedTo} (a new name or owner). This counts as a finding of the security check.`] : []),
  ...(result.archived ? ['Finding: the repository is archived, so it gets no more changes.'] : []),
  ...(result.pack && result.licence && !['none named', ...result.pack.licence.split(' AND ')].includes(result.licence) ? [`Finding: GitHub names the licence ${result.licence}; we noted ${result.pack.licence}.`] : []),
];

const recordLine = pack => `Our record of ${pack.checkedOn}: licence ${pack.licence}. ${pack.found} Python packages: ${pack.pip}.`;

function firstLine(result) {
  const { state, pack, ours, newest } = result;
  const newestText = newest ? `${newest} (${result.newestOn})` : 'not known';
  if (state === 'unknown') return `unknown: not in our library; newest commit ${newestText}`;
  if (state === 'unreachable') return `unreachable: ${result.why}; ${pack ? `our commit ${ours} (${pack.committedOn})` : 'no checked commit'}; newest commit not known`;
  return `${state}: our commit ${ours} (${pack.committedOn}); newest commit ${newestText}`;
}

async function check(words, opts, print, fetcher) {
  if (words.length !== 1) throw new Refusal('check needs one name or one address');
  const packs = loadPacks();
  const wanted = target(words[0], packs);
  const result = wanted.repo ? await look(wanted, packs, fetcher) : { state: 'unknown', pack: null, repo: null, ours: null, newest: null, name: clean(words[0]) };
  const tell = tellUser(result);
  const next = nextSteps(result);
  if (opts.json) {
    const { pack, ...rest } = result;
    print(JSON.stringify({ ...rest, name: pack?.name ?? result.name ?? null, ...(pack ? { record: { checkedOn: pack.checkedOn, licence: pack.licence, found: pack.found, pip: pack.pip } } : {}), findings: findings(result), tellUser: tell, next }, null, 2));
  } else print([firstLine(result), 'Tell the user:', tell, ...(result.pack ? [recordLine(result.pack)] : []), ...findings(result), 'Next:', ...next.map((step, i) => `${i + 1}. ${step}`)].join('\n'));
  return EXIT[result.state];
}

// --------------------------------------------------------------------------------------------------------------- the record

/** A drive, a share, a home or a root folder: none of them belongs in a record. An https address does. */
const MACHINE_PATH = /(?<![A-Za-z])[A-Za-z]:[\\/]|\\\\|file:|~[\\/]|\$HOME|%[A-Za-z_]+%|(^|[\s"'=(,:;])\/(?!\/)[^\s]/i;

function insideFolder(cwd, file) {
  const root = fs.realpathSync(cwd);
  const full = path.resolve(root, file);
  let there = full;
  while (!fs.existsSync(there)) there = path.dirname(there);
  const outside = from => { const to = path.relative(root, from); return to.startsWith('..') || path.isAbsolute(to); };
  if (outside(full) || outside(fs.realpathSync(there)) || full === root) throw new Refusal('--file must be a file inside the current folder');
  return full;
}

function record(words, opts, print, cwd) {
  if (words.length !== 1) throw new Refusal('record needs one pack name');
  const pack = loadPacks().find(item => [item.id, item.name, item.folder].some(name => same(name, words[0]))) ?? null;
  const { commit, before, choice, 'checked-on': checkedOn, note } = opts;
  if (!SHA.test(commit ?? '')) throw new Refusal('--commit must be the full commit of 40 characters');
  if (!before) throw new Refusal('--before is needed: the commit that was there, none, or a short text');
  if (!['ours', 'newer', 'new'].includes(choice)) throw new Refusal('--choice must be ours, newer or new');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(checkedOn ?? '') ? new Date(`${checkedOn}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== checkedOn) throw new Refusal('--checked-on must be a real date, YYYY-MM-DD');
  if (choice === 'ours' && commit !== pack?.commit) throw new Refusal(`--choice ours means our pinned commit${pack ? ` ${pack.commit}` : '; this pack is not in our library'}`);
  const repo = opts.repo ?? pack?.repo ?? null;
  if (repo !== null && !REPO.test(repo)) throw new Refusal('--repo must be owner/name');
  for (const [flag, value] of [['the name', words[0]], ['--before', before], ['--note', note], ['--licence', opts.licence]]) {
    if (value !== undefined && MACHINE_PATH.test(value)) throw new Refusal(`${flag} holds a path of this computer; a record names no folder and no user`);
  }
  if ((note ?? '').length > 1000) throw new Refusal('--note is longer than 1000 characters');
  const file = insideFolder(cwd, opts.file ?? RECORD);
  let list = [];
  if (fs.existsSync(file)) {
    try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { list = null; }
    if (!Array.isArray(list)) throw new Refusal('the record file is not a list; it is not overwritten');
  }
  const name = pack?.name ?? clean(words[0]);
  const at = list.findIndex(item => same(String(item?.name ?? ''), name));
  const { earlier = [], ...old } = at < 0 ? {} : list[at];
  const entry = {
    name, repo, commit, before: clean(before), choice, checkedOn,
    licence: clean(opts.licence ?? pack?.licence ?? 'not noted'), ...(note ? { note: clean(note, 1000) } : {}),
    ...(at < 0 ? {} : { earlier: [...earlier, old] }),
  };
  if (at < 0) list.push(entry); else list[at] = entry;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  print(`recorded: ${name} at ${commit} in ${clean(path.relative(fs.realpathSync(cwd), file).replace(/\\/g, '/'))}`);
  return 0;
}

// -------------------------------------------------------------------------------------------------------------- the command

const FLAGS = { json: true, commit: false, before: false, choice: false, 'checked-on': false, repo: false, licence: false, note: false, file: false };
export function parseArgs(argv) {
  const opts = {}, words = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { words.push(argv[i]); continue; }
    const key = argv[i].slice(2);
    if (!Object.hasOwn(FLAGS, key)) throw new Refusal(`unknown option ${argv[i]}`);
    if (!FLAGS[key] && (argv[i + 1] === undefined || argv[i + 1].startsWith('--'))) throw new Refusal(`${argv[i]} needs a value`);
    opts[key] = FLAGS[key] ? true : argv[++i];
  }
  return { command: words[0], words: words.slice(1), opts };
}

export async function main(argv, print = console.log, { fetch: fetcher = globalThis.fetch, cwd = process.cwd() } = {}) {
  try {
    const { command, words, opts } = parseArgs(argv);
    if (command === 'list') {
      for (const pack of loadPacks()) print(`${pack.name}: ${pack.commit}, committed ${pack.committedOn}, ${pack.licence}, checked ${pack.checkedOn}`);
      return 0;
    }
    if (command === 'check') return await check(words, opts, print, fetcher);
    if (command === 'record') return record(words, opts, print, cwd);
    throw new Refusal(USAGE);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    print(`Refused: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2));
