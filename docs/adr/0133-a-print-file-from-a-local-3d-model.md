# ADR 0133: A print file from a local 3D model

- **Status**: Proposed, 2026-12-27. **Postponed, nothing is built.** The maintainer set it aside on 2026-12-25, when the four other 3D Builds uses were approved, and asked for this record on 2026-12-27.
- **Asked for by**: the maintainer, 2026-12-27.
- **Follows**: [ADR 0115](0115-claude-3d-builds-as-a-code-route-for-the-3d-designer.md), decision 9. It was number 5 of the five uses in that study; numbers 1 to 4 are merged.

## Context

A brand wants an award, a figure or a give-away in its own shape. Such a shape is sculpted. 3D Builds draws objects from sizes, so it is good at the base and the lettering and poor at the sculpted part. Our local models make a sculpted shape from a picture.

The two do not connect today:

| Step | Today |
|---|---|
| Picture to shape | Works. The local 3D routes give a GLB |
| Shape into 3D Builds | **Missing.** 3D Builds opens STEP, STL, 3MF and OBJ. It refuses a GLB |
| Base and lettering added | Works with an OBJ that a script of ours made (4,680 triangles): the base was joined and an STL came back. The lettering was drawn but never raised, so lettering is not proved |
| STEP for the workshop | Not possible for a sculpted shape. The workshop gets STL or 3MF |

`built-to-glb.mjs` goes the other way, from 3D Builds to GLB, and does not help here.

## Proposed decision

To be confirmed or changed by the maintainer when the work starts.

1. **One small script, GLB to STL**, in `threejs-scene-production` beside `built-to-glb.mjs`, under the same rules: Node, no dependencies, limits for size and counts, no path outside the project, no text of the file in its report.
2. **The script asks for the real size.** A mesh from a model has no true size. The user names one, for example the height in millimetres, and the script scales to it and turns Y up into Z up.
3. **The script reports, it does not repair.** It counts open edges, edges shared by more than two triangles, and separate pieces. A mesh that is not closed is reported as not ready to print. A repair tool would be a new dependency and a decision of its own.
4. **Colours are lost.** An STL has none. The user hears it before the work starts.
5. **3D Builds adds the base and the lettering**, by the steps for a client's own file in `design-artifact-publishing/references/3d-builds.md`. The go-ahead for a page stays as it is.
6. **The licence of the local model applies**, not only the line for 3D Builds. The routes differ: some allow commercial use, one has conditions, and the texture route does not allow it. The user hears the licence of the route that made the shape.
7. **Rights in the shape.** The user confirms that they may use the picture and the shape. Copyrighted characters are refused, as in ADR 0115.
8. **No weapons**, weapon parts, props, replicas or scale models of them. The script cannot see what a shape is, so the role looks at a picture of it before converting.

### Other ways, not preferred

| Way | Why not |
|---|---|
| Write OBJ instead of STL | It also opens in 3D Builds. It brings no gain for one shape without colours; look again if the pilot shows a problem with STL |
| Convert with `trimesh` in Python | It already comes with some local routes, but not with all, so the step would depend on which model ran |
| Send the user to Blender or a slicer | Blender stays out of this stack, and the user would have to do our step by hand |

## What must be found out first

None of this is tested.

1. **Does 3D Builds take a mesh of this size?** One TripoSG run gave 1,937,440 triangles, another 1,406,008. As STL that is about 97 MB and 70 MB (84 bytes, plus 50 for each triangle). The largest mesh we have tried had 4,680. If it refuses, the mesh must be made smaller first, and that is more than a small script.
2. **Are the meshes closed?** Those two TripoSG meshes were. The other routes have no such record in the 3D reference.
3. **Is it printable?** Thin walls and loose pieces are likely in a shape made from one picture. Only a slicer or a real print shows it.
4. **Does raised lettering work** on a base under an imported shape?

## When to start

When a user or the maintainer has a real job of this kind, or when the maintainer asks for it. Estimated size: medium.

The first step is a pilot with one existing mesh from a local model and no new page. It answers questions 1, 2 and 4, and no code goes into the registry before that. It needs the graphics card only if no suitable mesh is left from earlier work.

**Done when** one shape from a local model comes back from 3D Builds with a base and raised lettering, as a closed STL in the size the user named, and the user was told about colours, licence and what was not tested.

## Consequences

Until this is built, the 3D designer cannot promise a print file from a local model. The user can still get the GLB, or an object that 3D Builds draws from sizes.

If it is built, the agency can offer awards and figures in a brand's own shape. The price is one more script to keep, and results that depend on how clean the model's mesh is.
