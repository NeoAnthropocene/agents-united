# The no-build route (option B)

For a plain HTML page or a project with no bundler. Nothing is fetched when the page loads.

## In a project

1. Ask first (runbook step 4). Copy only after the answer B.
2. Get the pinned tarball with the project's own tools, for example `npm pack @ui-sdk/web@0.1.0-beta.20` in a scratch folder, and compare its integrity with the `ui-sdk` row of `registry/tested-pins.json`. Do not run anything from the tarball.
3. Copy its `browser/` folder (1.4 MB: `web.js`, `web.css`, `web/`) to `public/vendor/ui-sdk@0.1.0-beta.20/`, and put the tarball's `LICENSE` in the same folder.
4. Load `web.js` with a module script tag and `web.css` with a stylesheet tag in the page head, both by relative path into that folder. Never a remote URL.
5. Read the docs from the tarball's `docs/llms.txt` and the Skill from the catalog entry `vercel-ui/ui-sdk` at the pinned commit.

## On each later use

The folder name carries the version. Compare it with the pin. If it differs, use it for this job and offer the update as a separate step: copy the new folder, change the two tags, and remove the old folder only after the user agrees.

## In a Claude Artifact

An Artifact has no project folder and allows stylesheets only from Google Fonts. The Claude layer of this Skill loads the pinned `web.js` as a module from the CDN and inlines `web.css` in a style block with the Apache-2.0 notice. Other hosts use the project route above.

## Never

- A remote stylesheet or script URL that is not pinned to an exact version.
- The vendor's own website for loader files or docs.
- Copying `browser/` without its `LICENSE`.
