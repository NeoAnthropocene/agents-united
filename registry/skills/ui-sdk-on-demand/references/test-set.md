# Test set for projects without a test stack

Use only when the project has no test stack: ask the user before installing this pinned set, and install only after they say yes. Reuse the project's own stack first; this set is never added to a project that already tests. Install these as dev dependencies with exact versions, with the project's package manager:

| Package | Pin |
| --- | --- |
| Vitest | `vitest@5.1.2` |
| jsdom | `jsdom@31.0.1` |
| Testing Library for React | `@testing-library/react@16.3.3` |
| Testing Library DOM | `@testing-library/dom@10.4.2` |
| Testing Library user-event | `@testing-library/user-event@14.6.13` |

`@testing-library/react` is only for React projects; Vue, Svelte, Solid and plain HTML use their own testing library or none.

Example for a React project with npm: `npm install --save-dev --save-exact vitest@<version> jsdom@<version> @testing-library/react@<version> @testing-library/dom@<version> @testing-library/user-event@<version>`, with each `<version>` replaced by the version of that package in the table above (omit `@testing-library/react` for non-React projects). Use `-D -E` with pnpm, Yarn or Bun. Run the tests serially and report the command and its exit code. If the project's release-age policy blocks a pin, stop and ask.

These pins are `current` in `registry/tested-pins.json`, and only the React route was run with them. The weekly check can move a pin: read that list for the current value, and if one is a `candidate` again, say so.
