/**
 * ADR 0156 — what `doctor` finds about the native Codex package of a project, beside whatever else the folder has: its record, and each
 * file that the record names. Files that no record of ours names are the user's and are never looked at.
 */
import path from 'node:path';
import fs from 'fs-extra';
import { hasHash } from './backup.js';
import { codexRecord } from './codex-install.js';
import { CODEX_BUNDLE } from './codex-projector.js';
import { ALLOW_TBA_FLAG } from './hosts.js';
import { isHomeFolder } from './inventory.js';
import { assertLockfileUsable, isCodexRecord } from './lockfile-check.js';
import { skillOf, storeRecordAt } from './shared-skills.js';
import { CODEX_STATE_DIR, codexStateDir, lockfilePathIn } from './state-dir.js';
import type { LockfileManifest } from './types.js';
import type { DoctorFinding } from './doctor.js';

export interface CodexHealth {
  /** Absent where the record is missing or cannot be used. */
  record?: LockfileManifest;
  findings: DoctorFinding[];
  files?: { total: number; ok: number };
}

const ADD = `agents add ${CODEX_BUNDLE} -t codex ${ALLOW_TBA_FLAG}`;

/** A role file that carries our marker: what is left of an install whose record is gone. */
async function ourRoles(root: string): Promise<boolean> {
  const dir = path.join(root, '.codex', 'agents');
  for (const name of await fs.readdir(dir).catch(() => [] as string[])) {
    const text = await fs.readFile(path.join(dir, name), 'utf8').catch(() => '');
    if (text.startsWith('# managed-by: agents-universe |')) return true;
  }
  return false;
}

/** Undefined where the project has no Codex install. */
export async function codexHealth(root: string): Promise<CodexHealth | undefined> {
  if (isHomeFolder(root)) return undefined;
  const file = lockfilePathIn(codexStateDir(root));
  const shown = path.relative(root, file).split(path.sep).join('/');
  if (!await fs.pathExists(file)) {
    if (!await ourRoles(root)) return undefined;
    const message = `No lockfile found at ${shown}, but the Codex role files of agents-universe are in .codex/agents. Run: ${ADD}`;
    return { findings: [{ severity: 'warning', message, fix: ADD }] };
  }
  try {
    const lock: unknown = await fs.readJson(file);
    await assertLockfileUsable(lock, shown, { stateDir: path.dirname(file) });
    if (!isCodexRecord(lock)) throw new Error(`${shown} is not the record of a Codex install.`);
  } catch (error) {
    // Behind a link the file is another install's, so it is the link that goes.
    let link: string | undefined;
    for (const rel of ['.codex', CODEX_STATE_DIR, shown]) {
      if ((await fs.lstat(path.join(root, rel)).catch(() => null))?.isSymbolicLink()) link ??= rel;
    }
    const remedy = link ? `${link} is a link: remove that link, not what it leads to.` : 'Delete that file.';
    const message = `Corrupt lockfile at ${file}: ${(error as Error).message}\n${remedy} Run: ${ADD}`;
    return { findings: [{ severity: 'issue', message, fix: ADD }] };
  }
  const record = (await codexRecord(root)).lock!;
  const findings: DoctorFinding[] = [];
  // Without the store's record no shared Skill can be judged, and every command for these files would be refused.
  const store = await storeRecordAt(root).catch((error: Error) => {
    findings.push({ severity: 'warning', message: `${error.message.replace('Nothing was changed. ', '')} The Skills that both use were not compared.` });
    return undefined;
  });
  const entries = Object.entries(record.projections ?? {});
  let total = entries.length;
  let ok = 0;
  for (const [rel, entry] of entries) {
    const target = path.join(root, rel);
    const bytes = await fs.readFile(target).catch(() => undefined);
    // A shared Skill can hold what the store's record says.
    if (bytes && (hasHash(bytes, entry.hash) || store?.matches(target, bytes))) {
      ok += 1;
      continue;
    }
    if (bytes && !store && skillOf(rel)) {
      total -= 1;
      continue;
    }
    // A plain update writes a missing file again; only --force writes over an edit, and -t keeps it to Codex.
    const fix = bytes ? `agents update ${CODEX_BUNDLE} -t codex --force` : `agents update ${CODEX_BUNDLE}`;
    const message = bytes ? `Content drift ${rel} — edited after installation.` : `Missing installed file ${rel}.`;
    findings.push({ severity: 'warning', message, kind: bytes ? 'changed' : 'missing', item: rel, ...(store ? { fix } : {}) });
  }
  return { record, findings, files: { total, ok } };
}
