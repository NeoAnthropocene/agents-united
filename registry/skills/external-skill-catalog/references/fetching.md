# Fetching an entry at its pin

Read this at step 4 of the runbook.

- Use only the full commit from `sources.json`, never a branch or a tag.
- Text files: `https://raw.githubusercontent.com/<repo>/<full commit>/<path>/<file>`.
- Directory listings: `https://api.github.com/repos/<repo>/contents/<path>?ref=<full commit>`, with the repository-relative directory path. The pinned archive also works.
- Assets: `https://codeload.github.com/<repo>/tar.gz/<full commit>`.
- Unpack only the files and directories listed in `fetch`, and honour `skip` for every download.
- Refuse archive entries with absolute paths, paths containing `..`, or links that resolve outside the target folder.
- Put the files in `.agents-universe/external-skills/<source>@<7-char commit>/<last path segment>/` inside the project. A copy fetched before the rename, under `.agents-united/external-skills/`, is as good while there is none here. Before recording a use, take over any older `.agents-united/external-skills/used.json`.
- Git is never required.
