#!/usr/bin/env node
/**
 * hf-fit: reproduce a hardware-fit table for the stack's packages locally from the shipped snapshot, and, only when the snapshot
 * is broken, compare one repository's live file listing with the stack's rows. Node 20+, built-ins only.
 *
 *   node hf-fit.mjs --sheet <json> --stack <json> [--json]
 *   node hf-fit.mjs --refresh <repo> --stack <json> [--revision <sha>]
 *
 * The table uses the same fit rules as triage.mjs (references/fit-rules.md). `--refresh` sends one GET to
 * https://huggingface.co/api/models/<repo>/tree/<revision>?recursive=true through the injected fetch, with no token and
 * nothing but the repo id and the revision, prints the differences, and never writes the stack file.
 *
 * Exit codes: 0 done (refresh: no difference), 1 an input could not be used or the refresh found differences, 2 usage error.
 */
import path from 'node:path';
import { isLtxSdcpp, pickVideo } from './fit-video.mjs';
import { pickImage } from './fit-image.mjs';
import {
  deriveMachine, fitPackage, loadSheet, loadStack, packageBytes, parseArgv, round2, runMain, cleanLabel, GIB,
} from './lib.mjs';

export const FIT_SCHEMA = 'creative-tech-triage-hf-fit/1';
const REPO = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const REF = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

/** The fit table of every option A package of a stack on one machine. */
export function fitTable(sheet, stack) {
  const machine = deriveMachine(sheet);
  const runtimes = new Map(stack.runtimes.map(r => [r.id, r]));
  const entries = stack.entries.filter(e => e.option === 'A' && e.status !== 'held').map(entry => ({
    id: entry.id,
    packages: entry.packages.map(pkg => {
      const runtime = runtimes.get(entry.runtime);
      const comfyImage = stack.modality === 'image' && entry.runtime === 'comfyui';
      const fit = comfyImage ? pickImage(machine, runtime, entry, { packageId: pkg.id })
        : entry.runtime === 'comfyui' || isLtxSdcpp(entry) ? pickVideo(machine, runtime, entry, { packageId: pkg.id }) : fitPackage(machine, runtime, entry, pkg);
      return {
        id: pkg.id, precision: pkg.precision, bytes: packageBytes(pkg), sizeGiB: round2(packageBytes(pkg) / GIB),
        needGiB: Number.isFinite(fit.needGiB) ? round2(fit.needGiB) : null, device: fit.device ?? null,
        availableGiB: Number.isFinite(fit.availableGiB) ? round2(fit.availableGiB) : null,
        verdict: fit.verdict, reason: fit.reason,
        ...(comfyImage ? { heuristic: `Fit: largest loading stage x 1.25 + 1 GiB, a heuristic. Sizes: ${entry.evidence.source}. Read ${entry.evidence.readOn}.` } : {}),
        ...(!comfyImage && entry.runtime === 'comfyui' ? { heuristic: `Fit: ${entry.fitHeuristic.source}. Sizes: ${entry.evidence.source}. Read ${entry.evidence.readOn}.` } : {}),
        ...(isLtxSdcpp(entry) ? { heuristic: `Largest component and clip allowance, unverified. Sizes: ${entry.evidence.source}. Read ${entry.evidence.readOn}.` } : {}),
      };
    }),
  }));
  return { schema: FIT_SCHEMA, machineClass: machine.machineClass, entries };
}

/** Render the fit table as plain text. */
export function renderFitTable(table) {
  const lines = [`# hf-fit (${FIT_SCHEMA}), machine class ${table.machineClass}`, ''];
  for (const e of table.entries) {
    lines.push(e.id);
    for (const p of e.packages) {
      lines.push(`  ${p.id}: ${p.precision}, ${p.sizeGiB} GiB, needs ${p.needGiB ?? 'unknown'} GiB, ${p.device ?? 'no device'} (${p.availableGiB ?? 'unknown'} GiB available), ${p.verdict}${p.reason ? ` (${p.reason})` : ''}${p.heuristic ? `. Heuristic. ${p.heuristic}` : ''}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

/** Compare a live tree listing (an array of `{ type, path, size, lfs }`) with the stack's file rows of one repo and revision. */
export function diffTree(files, tree) {
  const live = new Map(tree.filter(t => t && t.type === 'file').map(t => [t.path, t]));
  const out = [];
  for (const f of files) {
    const item = live.get(f.path);
    if (!item) { out.push(`${f.path}: missing in the live listing`); continue; }
    const bytes = item.lfs?.size ?? item.size;
    if (bytes !== f.bytes) out.push(`${f.path}: bytes stack ${f.bytes}, live ${bytes}`);
    const sha = item.lfs?.oid;
    if (!sha) out.push(`${f.path}: the live listing has no sha256 for this file`);
    else if (String(sha).toLowerCase() !== String(f.sha256).toLowerCase()) out.push(`${f.path}: sha256 stack ${f.sha256.slice(0, 16)}..., live ${String(sha).slice(0, 16)}...`);
  }
  return out;
}

const HELP = `hf-fit: local hardware fit for the stack's packages.

  node hf-fit.mjs --sheet <json> --stack <json> [--json]
  node hf-fit.mjs --refresh <repo> --stack <json> [--revision <sha>]

Exit codes: 0 done (refresh: no difference), 1 an input could not be used or the refresh found differences, 2 usage error.
`;
const usage = message => ({ code: 2, out: '', err: `${message}\n\n${HELP}` });
const fail = message => ({ code: 1, out: '', err: `${message}\n` });

/** Run the command line against `deps`; returns `{ code, out, err }` and prints nothing itself. */
export async function runCli(argv, deps) {
  if (argv[0] === 'help' || argv[0] === '--help') return { code: 0, out: HELP, err: '' };
  const parsed = parseArgv(argv, { sheet: 'value', stack: 'value', json: 'bool', refresh: 'value', revision: 'value' });
  if (parsed.error) return usage(parsed.error);
  const { opts } = parsed;
  if (parsed.positionals.length) return usage('unexpected argument');
  if (!opts.stack) return usage('--stack is required');
  const cwd = deps.cwd();
  const stack = loadStack(deps, path.resolve(cwd, opts.stack));
  if (stack.error) return fail(stack.error);

  if (opts.refresh !== undefined) {
    if (opts.sheet) return usage('--refresh does not take --sheet');
    return refresh(opts, stack.stack, deps);
  }
  if (!opts.sheet) return usage('--sheet is required');
  const sheet = loadSheet(deps, path.resolve(cwd, opts.sheet));
  if (sheet.error) return fail(sheet.error);
  const table = fitTable(sheet.sheet, stack.stack);
  return { code: 0, out: opts.json ? `${JSON.stringify(table, null, 2)}\n` : renderFitTable(table), err: '' };
}

async function refresh(opts, stack, deps) {
  const repo = opts.refresh;
  if (!REPO.test(repo)) return usage('--refresh needs a repository id like owner/name');
  const rows = stack.entries.filter(e => e.option === 'A').flatMap(e => e.packages.flatMap(p => p.files)).filter(f => f.repo === repo);
  if (!rows.length) return fail('that repository has no file rows in the stack: nothing to compare');
  const revision = opts.revision ?? rows[0].revision;
  if (!REF.test(revision) || revision.includes('..')) return usage('--revision must be a commit id or a branch name');
  let tree;
  try {
    const res = await deps.fetch(`https://huggingface.co/api/models/${repo}/tree/${revision}?recursive=true`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return fail(`the listing request failed (HTTP ${Number(res.status) || 'error'})`);
    tree = await res.json();
  } catch {
    return fail('the listing request failed (no answer)');
  }
  if (!Array.isArray(tree)) return fail('the listing answer is not a file list');
  const diffs = diffTree(rows, tree);
  const note = rows.some(f => f.revision !== revision) ? `the live listing is for ${cleanLabel(revision)}, the stack rows pin other revisions; compared by path\n` : '';
  const head = `${repo}@${cleanLabel(revision).slice(0, 12)}`;
  if (!diffs.length) return { code: 0, out: `${head}: ${rows.length} file(s) match the stack\n${note}`, err: '' };
  return { code: 1, out: `${head}: ${diffs.length} difference(s)\n${diffs.map(d => `- ${d}`).join('\n')}\n${note}`, err: '' };
}

runMain(import.meta.url, runCli);
