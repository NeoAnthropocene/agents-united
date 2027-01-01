import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'src/cli.ts', 'session-report': 'scripts/hostlib/session-entry.ts' },
  format: ['esm'],
  target: 'node24',
  clean: true,
  dts: { entry: 'src/cli.ts' },
  minify: false,
  // Spaces, comments and long spellings go; names stay readable in a stack trace. The factory's review jobs pin dist/cli.js, at most 1 MiB.
  esbuildOptions: options => {
    options.minifyWhitespace = true;
    options.minifySyntax = true;
  },
  sourcemap: true,
  banner: {
    js: '#!/usr/bin/env node',
  },
});
