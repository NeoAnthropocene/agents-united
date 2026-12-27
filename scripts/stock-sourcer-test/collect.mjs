#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const DEFAULT_ROOT = path.join(os.tmpdir(), 'agents-universe-stock-sourcer-test');
const HOSTS = ['claude', 'cline', 'antigravity', 'codex'];

function evaluateHostWorkspace(rootDir, host) {
  const ws = path.join(rootDir, host);
  const stockDir = path.join(ws, 'assets', 'stock');
  const candidatesDir = path.join(ws, 'assets', 'stock-candidates');
  const attributionFile = path.join(ws, 'attribution.md');

  if (!fs.existsSync(ws) || !fs.existsSync(stockDir)) {
    return { host, status: 'UNVERIFIED', details: 'Workspace not initialized' };
  }

  const files = fs.readdirSync(stockDir);
  const mediaFiles = files.filter(f => /\.(jpg|jpeg|png|svg|mp4|webp)$/i.test(f));
  const provenanceFiles = files.filter(f => f.endsWith('.provenance.json'));

  if (mediaFiles.length === 0) {
    return { host, status: 'PENDING', details: 'No promoted media files in assets/stock/ yet' };
  }

  const issues = [];
  if (fs.existsSync(candidatesDir) && fs.readdirSync(candidatesDir).length > 0) {
    issues.push('assets/stock-candidates/ was not cleaned up');
  }

  if (provenanceFiles.length === 0) {
    issues.push('Missing .provenance.json sidecar in assets/stock/');
  } else {
    for (const pf of provenanceFiles) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(stockDir, pf), 'utf8'));
        for (const reqField of ['provider', 'creator', 'license', 'sourceUrl']) {
          if (!data[reqField] && !(data.placeholder === true && reqField === 'sourceUrl')) {
            issues.push(`${pf} missing ${reqField}`);
          }
        }
        if (typeof data.inspectedByVision !== 'boolean') {
          issues.push(`${pf} inspectedByVision must be a boolean`);
        } else if (
          data.inspectedByVision === false &&
          (!data.visionNotes ||
            (!/unverified/i.test(data.visionNotes) &&
              !/placeholder/i.test(data.visionNotes) &&
              !/not a photo/i.test(data.visionNotes)))
        ) {
          issues.push(`${pf} inspectedByVision is false but visionNotes does not explain why (expected 'unverified' or 'placeholder')`);
        }
      } catch (err) {
        issues.push(`${pf} invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  if (!fs.existsSync(attributionFile) || fs.readFileSync(attributionFile, 'utf8').trim().length === 0) {
    issues.push('Missing or empty attribution.md');
  }

  let expectedStems = [];
  const briefPath = path.join(ws, 'BRIEF.md');
  if (fs.existsSync(briefPath)) {
    try {
      const briefContent = fs.readFileSync(briefPath, 'utf8');
      const matches = [...briefContent.matchAll(/assets\/stock\/([a-zA-Z0-9_-]+)\.(?:jpg|jpeg|png|svg|webp|mp4)/gi)];
      if (matches.length > 0) {
        expectedStems = [...new Set(matches.map(m => m[1]))];
      }
    } catch {}
  }
  if (expectedStems.length === 0) {
    expectedStems = ['unicorn-mascot', 'playground-children', 'arguing-couple'];
  }

  const isLegacySingleTest = mediaFiles.some(f => f.startsWith('hero-coffee'));

  if (!isLegacySingleTest) {
    const stemsFound = mediaFiles.map(f => path.basename(f, path.extname(f)));
    const missingStems = expectedStems.filter(stem => !stemsFound.includes(stem));
    if (missingStems.length > 0) {
      return {
        host,
        status: 'PARTIAL',
        details: `Promoted ${mediaFiles.length}/${expectedStems.length} (${mediaFiles.join(', ')}); missing: ${missingStems.join(', ')}${issues.length > 0 ? `; issues: ${issues.join('; ')}` : ''}`,
      };
    }
  }

  if (issues.length > 0) {
    return { host, status: 'FAIL', details: issues.join('; ') };
  }

  return {
    host,
    status: 'PASS',
    details: `Promoted: ${mediaFiles.join(', ')}; provenance & attribution verified; candidates cleaned up`,
  };
}

function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      root: { type: 'string', default: DEFAULT_ROOT },
      json: { type: 'boolean', default: false },
    },
    strict: false,
  });

  const rootDir = path.resolve(String(values.root ?? DEFAULT_ROOT));
  const results = HOSTS.map(host => evaluateHostWorkspace(rootDir, host));

  if (values.json) {
    process.stdout.write(`${JSON.stringify({ rootDir, results }, null, 2)}\n`);
    return;
  }

  process.stdout.write(`# Multi-Host Stock Sourcer Verification Report (${rootDir})\n\n`);
  process.stdout.write(`| Host | Status | Evidence / Notes |\n|---|---|---|\n`);
  for (const r of results) {
    process.stdout.write(`| ${r.host} | ${r.status} | ${r.details} |\n`);
  }
}

main();
