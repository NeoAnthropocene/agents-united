// Reads one `claude plugin eval --json` result file and prints the verdict of the run-count rule
// (references/run-count.md). Prints only counts, case names and p values, never a cost field.
import fs from 'node:fs';

const THRESHOLD = 0.05;
const TOLERANCE = 1e-9;
const MIN_RUNS = 3;
// The only use check that counts: its input_match is exactly this text around one Skill name, so it names that Skill.
const MATCH_START = String.raw`"skill"\s*:\s*"(?:[\w-]+:)?`;
const MATCH_END = '"';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// Text from the file stays on its own line, so it cannot pose as a verdict line.
const oneLine = value => String(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');

function fail(message) {
  process.stderr.write(`verdict: ${message}\n`);
  process.exitCode = 1;
}

function skillName(grader) {
  if (grader?.type !== 'tool_used' || grader.config?.tool !== 'Skill' || grader.config.max === 0) return null;
  const match = grader.config.input_match;
  if (typeof match !== 'string' || !match.startsWith(MATCH_START) || !match.endsWith(MATCH_END)) return null;
  const name = match.slice(MATCH_START.length, -MATCH_END.length);
  return /^[A-Za-z0-9_-]+$/.test(name) ? name : null;
}

function choose(n, k) {
  if (k < 0 || k > n) return 0n;
  let result = 1n;
  for (let i = 1; i <= k; i += 1) result = (result * BigInt(n - k + i)) / BigInt(i);
  return result;
}

// Exact one-sided p values, stratified by case: every allocation keeps each case's passes and runs fixed.
function pValues(cases) {
  let totals = new Map([[0, 1n]]);
  for (const c of cases) {
    const passes = c.withPasses + c.withoutPasses;
    const fails = c.withRuns + c.withoutRuns - passes;
    const next = new Map();
    for (let x = 0; x <= c.withRuns; x += 1) {
      const ways = choose(passes, x) * choose(fails, c.withRuns - x);
      if (ways === 0n) continue;
      for (const [sum, count] of totals) next.set(sum + x, (next.get(sum + x) ?? 0n) + count * ways);
    }
    totals = next;
  }
  const observed = cases.reduce((sum, c) => sum + c.withPasses, 0);
  let all = 0n;
  let atLeast = 0n;
  let atMost = 0n;
  for (const [sum, count] of totals) {
    all += count;
    if (sum >= observed) atLeast += count;
    if (sum <= observed) atMost += count;
  }
  const share = count => Number((count * 1000000000000n) / all) / 1e12;
  return { better: share(atLeast), worse: share(atMost) };
}

function readCase(entry, index) {
  const withRuns = entry?.arms?.with;
  const withoutRuns = entry?.arms?.without;
  if (!Array.isArray(withRuns) || !Array.isArray(withoutRuns)) return null;
  if (![...withRuns, ...withoutRuns].every(isObject)) return null;
  const checks = (Array.isArray(entry.graders) ? entry.graders : []).filter(g => skillName(g) !== null);
  const useChecks = checks.map(g => g.name);
  const used = run => Array.isArray(run.graders) && run.graders.some(g => useChecks.includes(g?.name) && g.passed === true);
  const passed = runs => runs.filter(run => run.passed === true).length;
  return {
    name: oneLine(entry.name ?? `case ${index + 1}`),
    withRuns: withRuns.length,
    withPasses: passed(withRuns),
    withoutRuns: withoutRuns.length,
    withoutPasses: passed(withoutRuns),
    used: withRuns.filter(used).length,
    skills: checks.map(skillName),
    errors: [...withRuns, ...withoutRuns].filter(run => run.error !== null && run.error !== undefined).length,
    aborted: [...withRuns, ...withoutRuns].filter(run => run.aborted !== undefined).length,
    skipped: [...withRuns, ...withoutRuns].filter(run => run.skippedPaidGraders === true).length,
  };
}

function cannotTell(partial, cases, skills) {
  const reasons = [];
  if (partial) reasons.push('the result is partial');
  for (const c of cases) {
    if (c.errors > 0) reasons.push(`${c.name}: ${c.errors} run(s) with an error`);
    if (c.aborted > 0) reasons.push(`${c.name}: ${c.aborted} aborted run(s)`);
    if (c.skipped > 0) reasons.push(`${c.name}: ${c.skipped} run(s) with skipped graders`);
    if (c.skills.length === 0) reasons.push(`${c.name}: no use check that names a Skill`);
    else if (c.used === 0) reasons.push(`${c.name}: no with-arm run used the Skill`);
  }
  if (skills.length > 1) reasons.push(`the use checks name different Skills: ${skills.join(', ')}`);
  return reasons;
}

function main(args) {
  if (args.length !== 1) return fail('expected exactly one argument, the result JSON file');
  let result;
  try {
    result = JSON.parse(fs.readFileSync(args[0], 'utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    return fail(error instanceof SyntaxError ? 'the file is not JSON' : `the file cannot be read (${oneLine(error.code ?? 'unknown')})`);
  }
  if (!Array.isArray(result?.cases) || result.cases.length === 0) return fail('the result has no cases');
  const cases = result.cases.map(readCase);
  if (cases.includes(null)) return fail('a case is missing the with or the without arm, or a run is not an object');

  const skills = [...new Set(cases.flatMap(c => c.skills))];
  const reasons = cannotTell(result.partial === true, cases, skills);
  const p = pValues(cases);
  let verdict = 'NO DIFFERENCE SHOWN';
  if (reasons.length > 0) verdict = 'CANNOT TELL';
  else if (cases.some(c => c.withRuns < MIN_RUNS || c.withoutRuns < MIN_RUNS)) verdict = 'TOO FEW RUNS';
  else if (p.better <= THRESHOLD + TOLERANCE) verdict = 'BETTER WITH THE SKILL';
  else if (p.worse <= THRESHOLD + TOLERANCE) verdict = 'BETTER WITHOUT THE SKILL';

  const total = key => cases.reduce((sum, c) => sum + c[key], 0);
  const lines = [`VERDICT: ${verdict}`];
  for (const reason of reasons) lines.push(`reason: ${reason}`);
  for (const c of cases) {
    lines.push(`case ${c.name}: with ${c.withPasses}/${c.withRuns} passed, without ${c.withoutPasses}/${c.withoutRuns} passed, use check passed in ${c.used}/${c.withRuns} with-arm runs`);
  }
  lines.push(`total: with ${total('withPasses')}/${total('withRuns')} passed, without ${total('withoutPasses')}/${total('withoutRuns')} passed, use check passed in ${total('used')}/${total('withRuns')} with-arm runs`);
  lines.push(`p (better with the Skill): ${p.better.toFixed(4)}`);
  lines.push(`p (better without the Skill): ${p.worse.toFixed(4)}`);
  lines.push(`counted Skill: ${skills.length === 1 ? skills[0] : 'none'}`);
  const runs = total('withRuns') + total('withoutRuns');
  const passes = total('withPasses') + total('withoutPasses');
  if (runs > 0 && (passes === runs || passes === 0)) {
    lines.push(`note: every run ${passes === 0 ? 'failed' : 'passed'} in both arms; these tasks cannot separate the arms`);
  }
  for (const c of cases) {
    // Cross-multiplied, so arms with different run counts are compared by pass rate without rounding.
    const difference = c.withPasses * c.withoutRuns - c.withoutPasses * c.withRuns;
    if (difference !== 0) lines.push(`differs: ${c.name} passed more often ${difference > 0 ? 'with' : 'without'} the Skill`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

main(process.argv.slice(2));
