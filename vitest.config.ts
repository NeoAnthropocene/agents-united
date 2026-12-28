import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [{
    name: 'script-hashbang',
    enforce: 'pre',
    transform(code, id) {
      // Vite SSR prepends exports before a script's hashbang; vite-node then misses its leading-hashbang
      // cleanup when the line ends with CRLF, as on a Windows checkout. Preserve every source position.
      if (!id.split('?')[0].endsWith('.mjs') || !code.startsWith('#!')) return;
      return { code: code.replace(/^#![^\r\n]*/, line => ' '.repeat(line.length)), map: null };
    },
  }],
  test: {
    // Gives the worker's event loop a turn between tests; see the file for why.
    setupFiles: ['tests/setup/yield-to-runner.ts'],
    // host-library/ holds untrusted upstream snapshots (skills, docs). They are data: their own
    // test files must never be discovered or executed by this suite (Plan 032 / ADR 0025).
    // Ignored scratch checkouts are archived test data, not this candidate's suite.
    // Worktrees under .claude/worktrees are other checkouts, with their own copy of this suite.
    exclude: [...configDefaults.exclude, 'host-library/**', 'scratch/**', '.claude/**'],
  },
});
