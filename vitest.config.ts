import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [{
    name: 'script-hashbang',
    enforce: 'pre',
    transform(code, id) {
      // A script with a #! line and CRLF line ends, as on a Windows checkout, cannot be loaded without this: Vite's
      // SSR transform finds that line with /^#!.*\n/, which does not match before \r, and writes its export and
      // import code above the #!. Blank the line and keep every source position. tests/script-line-ends.test.ts.
      if (!id.split('?')[0].endsWith('.mjs') || !code.startsWith('#!')) return;
      return { code: code.replace(/^#![^\r\n]*/, line => ' '.repeat(line.length)), map: null };
    },
  }],
  test: {
    // host-library/ holds untrusted upstream snapshots (skills, docs). They are data: their own
    // test files must never be discovered or executed by this suite (Plan 032 / ADR 0025).
    // Ignored scratch checkouts are archived test data, not this candidate's suite.
    // Worktrees under .claude/worktrees are other checkouts, with their own copy of this suite.
    exclude: [...configDefaults.exclude, 'host-library/**', 'scratch/**', '.claude/**'],
  },
});
