# Hugging Face hardware fit, reproduced locally

## Why not Hugging Face's own panel

Hugging Face model pages with GGUF or MLX files show a "Hardware compatibility" panel (Hub docs, read 2026-11-27). It estimates whether each quantization runs on the viewer's saved hardware. Two facts rule it out:

- It needs a logged-in user who has saved their hardware. Without a login it only offers "Log In to add your hardware".
- Saved hardware is public by default: the API returns it as `hardwareItems` from the user overview. Using the panel would mean signing in to Hugging Face and publishing the machine's details.

So the Skill gives the same estimate locally, with no login and nothing sent.

## The local reproduction

1. File sizes, quantization and SHA-256 come from the maintainer's snapshot in `references/stacks/<modality>.json`. The snapshot was read from the public file-list API (`/api/models/<repo>/tree/<revision>?recursive=true`), which returns each file's `path`, `size` and `lfs.oid`.
2. `node "${CLAUDE_SKILL_DIR}/scripts/hf-fit.mjs" --sheet <sheet> --stack <stack>` compares those sizes with the sheet by the rules in [fit-rules](fit-rules.md). It prints, for each entry and package, the precision, size, memory needed, device, memory available and verdict. It makes no request.

## When `--refresh` may run

Only when the snapshot is broken:

- a download answers 404 or similar;
- the pinned revision is gone;
- a downloaded file's size or SHA-256 does not match (`fetch-stack` exit 3);
- the model manager names a package the snapshot lacks.

`node "${CLAUDE_SKILL_DIR}/scripts/hf-fit.mjs" --refresh <repo> --stack <stack> [--revision <sha>]` sends one GET to `https://huggingface.co/api/models/<repo>/tree/<revision>?recursive=true`. It sends only the repo id and the revision: no token, no sheet value, no project path. It prints the differences against the stack's rows (path, bytes, sha256) and never writes the shipped stack file. The specialist reports the differences to the lead, who passes them to the maintainer; downloads stay on the old pins until a new snapshot lands.
