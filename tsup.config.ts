import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'src/cli.ts', 'session-report': 'scripts/hostlib/session-entry.ts' },
  format: ['esm'],
  target: 'node24',
  clean: true,
  dts: { entry: 'src/cli.ts' },
  minify: false,
  // Each entry is one file: a shared chunk beside dist/cli.js would not be pinned with it.
  splitting: false,
  // The factory's review jobs pin dist/cli.js, at most 1 MiB, and the program had all but reached that. So identifiers are shortened too.
  // `keepNames` gives functions and classes their names back, so an error stack can still be read; local names are not needed for that.
  esbuildOptions: options => {
    options.minifyWhitespace = true;
    options.minifySyntax = true;
    options.minifyIdentifiers = true;
    options.keepNames = true;
  },
  sourcemap: true,
  banner: {
    js: '#!/usr/bin/env node',
  },
});
