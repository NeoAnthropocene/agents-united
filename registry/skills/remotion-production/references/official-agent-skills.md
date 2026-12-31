# Official Remotion Agent Skills: read at a pin, on demand

Use for Remotion-selected production, or when the user asks to look at the official Skills. Looking at them in a Native or HyperFrames project does not switch its renderer.

## Distribution and licence boundary

Agents Universe does **not distribute** the official Remotion Skills. Their repository has no licence file and states no licence (read 2026-12-18 at the pin). ADR 0059 keeps the history; ADR 0101 sets this route. Never commit or copy their text into this repository or into the project's git. The `remotion-production` Skill, its helpers and templates remain MIT. Whether the user may use the runtime is a separate question: see [preflight](preflight.md).

## Read one file at the pin

The pin is commit `2d814248b8204fd4ee081ec67a8d334f020a3b88` of `remotion-dev/skills` (2026-12-21, written for Remotion 4.0.551).

1. Choose the file from the table below. Take only the file the shot needs.
2. Fetch it from `https://raw.githubusercontent.com/remotion-dev/skills/2d814248b8204fd4ee081ec67a8d334f020a3b88/skills/<Skill>/<file>`. Never a branch, never `npx skills add`: that takes the newest files and writes into the host's Skill folder.
3. Keep it in `.agents-universe/external-skills/remotion@2d81424/<Skill>/` in the project (a copy under `.agents-united/`, made before the rename, is as good), and see that git ignores this folder.
4. Open it with the file tool. The Skill tool does not find it. Record it as **reference use**, which is not a Skill invocation.

| The work | File |
|---|---|
| any composition: start here | `remotion-markup/SKILL.md` |
| a new project (layout and text size) | `remotion-create/video-layout.md` |
| 3D | `remotion-markup/3d.md` |
| scene changes | `remotion-markup/transitions.md` |
| effects over a layer, motion blur | `remotion-markup/effects.md`, `remotion-markup/motion-blur.md` |
| marks on text | `remotion-markup/text-highlights.md` |
| captions on screen | `remotion-captions/display-captions.md` |
| fonts from a file | `remotion-markup/local-fonts.md` |
| more than one scene | `remotion-markup/multi-scene-video.md` |
| the user works in Studio | `remotion-interactivity/SKILL.md`, `remotion-studio/SKILL.md` |

An official plugin that the user already has may be used instead. Then invoke its router and `remotion-markup`; the router sends a new project to the `remotion-create` reference. Load others only when needed. Do not install a plugin for a job.

## Our rules come first

The maker's files are advice for a person at the Studio. Where they differ, this list wins.

| The maker says | Here |
|---|---|
| `npx create-video@latest` | never: our helper makes the project with exact versions |
| `npx remotion add` | never: `npm install --save-exact --ignore-scripts`, as in [shots](shots.md) |
| `remotion elements use <address>` | never as it stands: read the source, then adapt it ([Elements](setup-and-elements.md)) |
| open Studio first and after each change | only when the user chose [Studio](studio.md) |
| media from `remotion.media` and other addresses | local files in `public/` only, with their rights recorded |
| whisper or video matting | a model download: ask the user first |
| maps with an API key (Mapbox, MapTiler, Google) | ask the user; a key never goes into source or chat |
| `remotion-license`: sign-in, checkout, members | leave this Skill alone: buying is the user's own act |
| `remotion-saas`, Lambda, uploads | outside a film job |
| `remotion-upgrade` | only for an accepted upgrade to a version we reviewed |

Our preflight, licence record, timeline, Sound handoff, proof review, helper render and final checks stay in force. Reading these files does not upgrade the project.

## Where a host keeps Skills

Only for finding a copy or plugin that is already there. The table was read on 2026-10-29.

| Host | Project Skills | User-global Skills |
|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| Codex | `.agents/skills/` | `~/.agents/skills/` |
| Cursor | `.agents/skills/` | `~/.cursor/skills/` |
| Antigravity | `.agents/skills/` | `~/.gemini/antigravity/skills/` |
| OpenCode | `.agents/skills/` | `~/.config/opencode/skills/` |
| GitHub Copilot | `.agents/skills/` | `~/.copilot/skills/` |
| Kimi Code | `.agents/skills/` | `~/.agents/skills/` |

## Existing Agents Universe-managed installations

Removing source folders from a new package does not uninstall previously copied files. Inventory the existing installation and back up customized Skills and project source before migration. Keep the agency installed as its own Bundle if it must survive removing the historical child Bundle. The dry run must show the intended scope:

```text
agents remove remotion-agent-skills --dry-run
agents remove remotion-agent-skills -y
```

Run in the installed project and select the actual scope/state location. Run the second command only after the user has agreed to what the dry run shows: `-y` answers the question, and without a terminal nothing is removed without it. Do not use `--force` to bypass edited-file conflicts. If a conflict occurs, preserve/reconcile the edits and repeat the dry run. Check the removed paths and remaining agency roles, shared Skills and project source. After that, read the Skills at the pin as above, or use the plugin that is there. Global and other-host migrations need their matching scope/location; the local fixture proof does not establish every host.
