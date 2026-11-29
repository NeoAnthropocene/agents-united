# Test set for projects without a test stack

Use only when the project has no test stack and the user said yes to installing one. Reuse the project's own stack first; this set is never added to a project that already tests. Install these as dev dependencies with exact versions, with the project's package manager:

| Package | Pin |
| --- | --- |
| Vitest | `vitest@5.1.2` |
| jsdom | `jsdom@31.0.1` |
| Testing Library for React | `@testing-library/react@16.3.3` |
| Testing Library DOM | `@testing-library/dom@10.4.2` |
| Testing Library user-event | `@testing-library/user-event@14.6.13` |

Example for npm: `npm install --save-dev --save-exact vitest@5.1.2 jsdom@31.0.1 @testing-library/react@16.3.3 @testing-library/dom@10.4.2 @testing-library/user-event@14.6.13`. Use `-D -E` with pnpm, Yarn or Bun. Run the tests serially and report the command and its exit code. If the project's release-age policy blocks a pin, stop and ask.

Each pin is a `candidate` in `registry/tested-pins.json` until the weekly check moves it; read that list for the current value.
