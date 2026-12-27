// Reads one `claude plugin eval --json` result file and prints the verdict of the run-count rule
// (references/run-count.md), or the graded result of compare-text.mjs, where `with` is the new text and
// `without` the old one. Prints only counts, case names, commits and p values, never a cost field.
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

// The words that differ between the two kinds of result.
const SKILL_WORDS = { with: 'with', without: 'without', betterWith: 'with the Skill', betterWithout: 'without the Skill' };
const TEXT_WORDS = { with: 'new', without: 'old', betterWith: 'with the new text', betterWithout: 'with the old text' };

function readCase(entry, index) {
  const withRuns = entry?.arms?.with;
  const withoutRuns = entry?.arms?.without;
  if (!Array.isArray(withRuns) || !Array.isArray(withoutRuns)) return null;
  if (![...withRuns, ...withoutRuns].every(isObject)) return null;
  const checks = (Array.isArray(entry.graders) ? entry.graders : []).filter(g => skillName(g) !== null);
  const useChecks = checks.map(g => g.name);
  const used = run => Array.isArray(run.graders) && run.graders.some(g => useChecks.includes(g?.name) && g.passed === true);
  const passed = runs => runs.filter(run => run.passed === true).length;
  const opened = run => Array.isArray(run.openedTexts) && run.openedTexts.length > 0;
  return {
    name: oneLine(entry.name ?? `case ${index + 1}`),
    withRuns: withRuns.length,
    withPasses: passed(withRuns),
    withoutRuns: withoutRuns.length,
    withoutPasses: passed(withoutRuns),
    used: withRuns.filter(used).length,
    skills: checks.map(skillName),
    ungraded: [...withRuns, ...withoutRuns].filter(run => typeof run.passed !== 'boolean').length,
    openedWith: withRuns.filter(opened).length,
    openedWithout: withoutRuns.filter(opened).length,
    errors: [...withRuns, ...withoutRuns].filter(run => run.error !== null && run.error !== undefined).length,
    aborted: [...withRuns, ...withoutRuns].filter(run => run.aborted !== undefined).length,
    skipped: [...withRuns, ...withoutRuns].filter(run => run.skippedPaidGraders === true).length,
  };
}

const list = value => (Array.isArray(value) ? value : []);

// comparison is null for a plugin eval result, else the old-new result itself.
function cannotTell(partial, cases, skills, comparison) {
  const reasons = [];
  if (partial) reasons.push('the result is partial');
  for (const c of cases) {
    if (c.errors > 0) reasons.push(`${c.name}: ${c.errors} run(s) with an error`);
    if (c.aborted > 0) reasons.push(`${c.name}: ${c.aborted} aborted run(s)`);
    if (c.skipped > 0) reasons.push(`${c.name}: ${c.skipped} run(s) with skipped graders`);
    if (comparison) {
      if (c.ungraded > 0) reasons.push(`${c.name}: ${c.ungraded} run(s) without a grade`);
      // A text loaded at the start needs no opening. Otherwise each side that has a changed text must have opened one.
      if (comparison.identical !== true && list(comparison.loadedAtStart).length === 0) {
        const unread = [['new', c.openedWith], ['old', c.openedWithout]].filter(([side, count]) => count === 0 && list(comparison.sides?.[side]).length > 0);
        if (c.openedWith + c.openedWithout === 0) reasons.push(`${c.name}: no run opened a changed text`);
        else for (const [side] of unread) reasons.push(`${c.name}: no ${side} run opened a changed text`);
      }
    } else if (c.skills.length === 0) reasons.push(`${c.name}: no use check that names a Skill`);
    else if (c.used === 0) reasons.push(`${c.name}: no with-arm run used the Skill`);
  }
  if (!comparison && skills.length > 1) reasons.push(`the use checks name different Skills: ${skills.join(', ')}`);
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
  if (result.comparison !== undefined && result.comparison !== 'old-new') return fail('the result has an unknown comparison value');
  const comparison = result.comparison === 'old-new' ? result : null;
  const words = comparison ? TEXT_WORDS : SKILL_WORDS;
  const cases = result.cases.map(readCase);
  if (cases.includes(null)) return fail('a case is missing the with or the without arm, or a run is not an object');

  const skills = [...new Set(cases.flatMap(c => c.skills))];
  const reasons = cannotTell(result.partial === true, cases, skills, comparison);
  const p = pValues(cases);
  let verdict = 'NO DIFFERENCE SHOWN';
  if (reasons.length > 0) verdict = 'CANNOT TELL';
  else if (cases.some(c => c.withRuns < MIN_RUNS || c.withoutRuns < MIN_RUNS)) verdict = 'TOO FEW RUNS';
  else if (p.better <= THRESHOLD + TOLERANCE) verdict = `BETTER ${words.betterWith.toUpperCase()}`;
  else if (p.worse <= THRESHOLD + TOLERANCE) verdict = `BETTER ${words.betterWithout.toUpperCase()}`;

  const total = key => cases.reduce((sum, c) => sum + c[key], 0);
  const lines = [`VERDICT: ${verdict}`];
  for (const reason of reasons) lines.push(`reason: ${reason}`);
  for (const c of cases) {
    const detail = comparison
      ? comparison.identical === true ? '' : `, changed text opened in ${c.openedWith}/${c.withRuns} new and ${c.openedWithout}/${c.withoutRuns} old runs`
      : `, use check passed in ${c.used}/${c.withRuns} with-arm runs`;
    lines.push(`case ${c.name}: ${words.with} ${c.withPasses}/${c.withRuns} passed, ${words.without} ${c.withoutPasses}/${c.withoutRuns} passed${detail}`);
  }
  const used = comparison ? '' : `, use check passed in ${total('used')}/${total('withRuns')} with-arm runs`;
  lines.push(`total: ${words.with} ${total('withPasses')}/${total('withRuns')} passed, ${words.without} ${total('withoutPasses')}/${total('withoutRuns')} passed${used}`);
  lines.push(`p (better ${words.betterWith}): ${p.better.toFixed(4)}`);
  lines.push(`p (better ${words.betterWithout}): ${p.worse.toFixed(4)}`);
  if (comparison) {
    lines.push(`old: ${oneLine(comparison.old)}`, `new: ${oneLine(comparison.new)}`);
    const runsOf = arm => result.cases.flatMap(c => c.arms[arm]);
    const opened = new Set([...list(comparison.loadedAtStart), ...[...runsOf('with'), ...runsOf('without')].flatMap(run => list(run.openedTexts))]);
    const unopened = list(comparison.differs).filter(file => !opened.has(file));
    if (unopened.length > 0) lines.push(`not opened in any run, so not tested: ${unopened.map(oneLine).join(', ')}`);
    const tools = arm => [...new Set(runsOf(arm).map(run => list(run.tools).join(', ') || 'none'))].sort().join(' / ');
    if (tools('with') !== tools('without')) lines.push(`note: the sides had different tools: new ${oneLine(tools('with'))}; old ${oneLine(tools('without'))}`);
    if (verdict === 'NO DIFFERENCE SHOWN') lines.push('note: this does not show that the two texts are the same, or that a cut lost nothing');
    if (comparison.identical === true) lines.push('note: control, both texts are identical; any claim here is chance or a fault in the method');
  } else {
    lines.push(`counted Skill: ${skills.length === 1 ? skills[0] : 'none'}`);
  }
  const runs = total('withRuns') + total('withoutRuns');
  const passes = total('withPasses') + total('withoutPasses');
  if (runs > 0 && (passes === runs || passes === 0)) {
    lines.push(`note: every run ${passes === 0 ? 'failed' : 'passed'} in both arms; these tasks cannot separate the arms`);
  }
  for (const c of cases) {
    // Cross-multiplied, so arms with different run counts are compared by pass rate without rounding.
    const difference = c.withPasses * c.withoutRuns - c.withoutPasses * c.withRuns;
    if (difference !== 0) lines.push(`differs: ${c.name} passed more often ${difference > 0 ? words.betterWith : words.betterWithout}`);
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}

main(process.argv.slice(2));
