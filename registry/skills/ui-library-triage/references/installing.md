# Installing, copying and recording

Only after the user's yes. This page has no version numbers: take them from the option card, the job's page or libraries.json.

## Read the project by hand

For a role without a shell, or when the script cannot run:

| Question | Where to look |
| --- | --- |
| Framework and version | `package.json`: react, next, vue, nuxt, svelte, react-native |
| Package manager | The `packageManager` field, else the lockfile, also in the folders above (a monorepo keeps it at the top) |
| Component base | `components.json`: `base`, or a `style` that starts with `base-`, `radix-` or `aria-`. Neither: it is Radix. Then packages: @base-ui/react, radix-ui, @radix-ui/react-*, react-aria-components, @headlessui/react, @mui/material, @chakra-ui/react, @mantine/core, antd |
| Tailwind | `tailwindcss` in `package.json`; version 4 has no config file |
| A library for this job | The "keep" row on the job's page |
| Earlier choices | The project's instructions file (`CLAUDE.md`, `AGENTS.md` or the host's own) |

## Packages

| Package manager | Command |
| --- | --- |
| npm | `npm install --save-exact <name>@<version>` |
| pnpm | `pnpm add --save-exact <name>@<version>` |
| Yarn | `yarn add --exact <name>@<version>` |
| Bun | `bun add --exact <name>@<version>` |

- Work in the package that uses the library, not at the top of a monorepo.
- A package the project already has keeps its version.
- A refusal by a release-age rule (`minimumReleaseAge`, `npmMinimalAgeGate`, `before`) is an answer: stop and ask. Never change the rule, never add an exception, never use a force flag.
- Afterwards read the changed lines in `package.json` and the lockfile, run the type check and the build, and report each command with its exit code.

## shadcn parts

Its parts are copied from a live website without versions, so the same command can give other code tomorrow.

1. Commit or save the project's state, and keep a copy of `package.json`.
2. Set `DO_NOT_TRACK=1` for the command. Run the shadcn tool at our version, with `--dry-run`. Read the list of files and packages.
3. If a file exists already, look at it with `--diff` first. Never use `--overwrite` without a yes: the team may have changed the file.
4. Run it without `--dry-run`.
5. **Put the versions back.** shadcn writes ranges, and it replaced a newer Recharts with an older one in our test. Compare `package.json` with the copy: every package that was there gets its old version back, every new one gets our exact version. Install once more.
6. Read the added files. Record their hashes (below).

## Copied code at a commit

Magic UI, React Bits, Animate UI, affectUI, Bencho and BoardUI:

1. Take only parts from the list on the job's page. Another part must be read first: look for network calls, remote scripts, `eval`, tracking and cookies. If you find one, do not use the part.
2. Download the raw file at our commit, never from the project's live site: `https://raw.githubusercontent.com/<owner>/<repo>/<commit>/<path>`. A React Bits file is JSON: the code is in `files[0].content`.
3. Run `verify-copy` on the unchanged file. `inspected` means it is the file we read. Anything else: stop and compare.
4. Install the packages the part needs, at our versions.
5. Put the licence file beside the copied files, as `LICENSE.<source>`.
6. Add the reduced-motion guard, then the project's own changes.

Commons Clause (React Bits, Animate UI): fine inside a client's site or app. Not fine in a template, theme or component kit that is sold or handed on as such. Say this on the card.

## The reduced-motion guard

Copied effects and the shadcn dialog, drawer and toast keep moving when the user asked for less motion. Pick what fits:

- CSS: `@media (prefers-reduced-motion: reduce) { .effect, .effect * { animation: none !important; transition: none !important; } }`
- Tailwind: `motion-reduce:animate-none motion-reduce:transition-none`
- Motion: wrap the app in `<MotionConfig reducedMotion="user">`
- A canvas or a timer: read `matchMedia('(prefers-reduced-motion: reduce)')` and draw one still frame
- Embla: duration 0. Swiper: speed 0 and no autoplay

Check it: switch on "reduce motion" in the browser's developer tools and look again. The content must still be there.

## The record

1. With the user's yes, add one line per choice to the project's instructions file:
   `UI library: data tables use TanStack Table (chosen 2026-12-18, reason: own look, sort and filter). Do not add another table library.`
2. Copied files: write `.agents-united/ui-libraries/copied.json`, and nothing else in that folder:
   `{ "schema": "ui-library-copies/1", "files": { "components/ui/toast.tsx": "<sha256>" } }`
   `verify-copy` prints the hash of each file and later says if a file changed.

## Other sources

- Installing a whole outside Skill is another task: see the Skill `external-skill-catalog`.
- An MCP server of a library (shadcn, 21st.dev) is optional and goes through the Skill `mcp-setup`, with its own yes.
