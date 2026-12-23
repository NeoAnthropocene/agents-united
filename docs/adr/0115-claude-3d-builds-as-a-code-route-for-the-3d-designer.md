# ADR 0115: Claude 3D Builds as a code route for the 3D designer

- **Status**: Proposed, 2026-12-23. Nothing is built. Work package 1 of [Plan 059](../../plans/059-creative-follow-ups.md).
- **Asked for by**: the maintainer, 2026-12-23.
- **Would amend**: [ADR 0077](0077-roles-that-make-documents-publish-pages-with-a-go-ahead.md), which gives the roles that make 3D media no `Artifact` tool, and [ADR 0078](0078-the-roles-hold-the-other-page-types-by-role-fit.md), whose list of page types is older than this one.

## Context

3D Builds is a new type of Claude artifact. Claude writes the object as code in a CAD language, and the page lets the user turn, measure, change and export it. The maintainer wants it as a code route for the 3D roles on the Claude host, published as a private artifact when the user chooses it, and listed in `creative-tech-triage`.

Read on 2026-12-23 in the [help article](https://support.claude.com/en/articles/19151300-get-started-with-claude-3d-builds.md) and in the instructions that ship with the type:

| Fact | What it means for us |
|---|---|
| It designs physical objects: brackets, furniture, machines, printed parts | It is not a general 3D tool. Its own guidance says not to use it for game assets |
| It exports STL, 3MF and STEP | No GLB, which is what our 3D designer delivers today for the web and for film |
| Beta, on the Pro, Max and Ultra plans | The article names no Team, Enterprise or API access. The route needs a check before it is offered |
| It counts toward the plan's limits, and a design uses more than a normal chat | The option must say so |
| Working on it needs a shell, Node 22 or newer and the `Artifact` tool | Our 3D designer has a guarded shell and no `Artifact` tool |
| Strength tests are estimates | A part that carries weight or protects someone needs a qualified person's check |
| It refuses weapons and weapon parts, also as props or scale models, and copyrighted characters | The role says this before it starts, and does not look for another way |

### The licence question

The request says that there is no licence liability, so a user can use the result in commercial work. The first part is mostly right, the second is not settled:

- No model licence of a third party is involved, unlike most of our local 3D models. The consumer terms (effective 2025-10-08) assign Anthropic's rights in the output to the user.
- The same terms give the output "as is", without a promise that it infringes nothing. "No liability" is therefore too strong.
- The same terms limit use "for evaluation purposes" to personal, non-commercial use. Whether a beta feature on a paid plan counts as evaluation is not said. The terms can also differ by country, and we read one version.

## Proposed decision

1. **Where it stands.** One new entry in option D (native coding) of the 3D stack, for a new need, `3d-buildable`: an object that somebody will print, cut or build. Three.js stays the route for scenes, web viewers and film.
2. **Claude only.** The option appears only when the session runs on Claude and the type is in the account's list. Every other host gets the present options.
3. **The user chooses, and the page is private.** The go-ahead rule of ADR 0077 applies: one yes for each new page, none for an update of it. The role never shares a page.
4. **Who holds the tool.** `agency-3d-designer` gets `Artifact`, and so does each lead that starts it, because a worker only gets what its lead has.
5. **The licence line** says: "No third-party model licence. Your Anthropic plan's terms apply. We have not confirmed commercial use while this is a beta." It changes only after a source is read and dated.
6. **Into film and web work** only if the pilot shows that an exported file can be turned into a GLB with its colours.

## Open until the pilot

- Whether a subagent can create and fill a page of this type, and whether our guard lets its build command run.
- How much of the plan's limit one simple object uses.
- Whether a 3MF file keeps its colours on the way to a GLB.

## Consequences

The agency gets a route to things a client can hold, such as a display stand, packaging or a give-away, without a model download. The price is a tool that only one host has, in a beta that can change. If the pilot fails on the first open point, the lead makes the page itself and the role writes the specification.
