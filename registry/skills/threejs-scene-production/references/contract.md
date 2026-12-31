# Independent 3D production contract

Consultation identifies the destination, visual direction, rights, target dimensions, renderer, budgets, accessibility and proof before production. Consultation alone does not authorize deliverable creation. An accepted complete brief can be handled directly without an agency coordinator.

Use the project-local Three.js browser route for supplied or procedural GLB. Record source and dependent asset provenance, local evidence, rights, hashes, transformations and review status. For personal-private work record unknown rights as unverified; known restrictions block prohibited use. Public or commercial delivery requires scoped reviewer attestation and evidence; a hash does not establish legal clearance. Preserve source, existing project files, and user edits. Missing runtime or unsupported input must be reported as a blocker or unverified; do not fabricate a viewer, validation, rendering, viewing or approval.

For a Motion handoff bind the canonical audiovisual timeline fingerprint, scene and half-open frame range, source and asset hashes, renderer, dimensions, outputs and proof. Source or timeline changes invalidate dependent evidence. Sound synchronization and human acceptance need separate evidence. Avoid credentials, uploads, paid services and global installations without specific authorization.

## Supported capture conventions

The default route produces opaque PNGs against white, with sRGB output and a
full-range RGB encoding. With `--background transparent` it produces RGBA PNGs
with no backdrop, for placing on another picture; edge pixels carry partial
alpha and no white. All other conventions are the same in both modes. The
receipt records these conventions and the actual
perspective camera: field of view, aspect, near/far planes, position, target,
up vector and source-centering offset. The glTF source uses meters and a
right-handed Y-up/Z-forward coordinate system; the viewer centers the default
scene's bounds and rotates a parent pivot around that center. A translated
source must retain the same framing. These fields travel in the Shot Handoff;
missing or unsupported values fail validation.

The receipt's `conventions.alpha` is `false` and `conventions.background` is
`"#ffffff"` for the default white output. With `--background transparent` they
are `true` and `"transparent"`. `shot-handoff.mjs` accepts exactly one of these
two pairs; a mixed pair fails, and with `alpha:true` every frame must be a real
RGBA PNG. The saved viewer.html is transparent too, so the browser shows its own
page colour behind the model. The render has no ground and no shadow; whoever
places it adds the contact shadow. Glass made with `alphaMode: BLEND` lets the
new picture show through as expected. Glass made with transmission
(`KHR_materials_transmission`) has nothing behind it to refract: it comes out
partly transparent, but milkier and in another tint than on white, so look at
it on the real picture. The backend's `contextAlpha` reports a
separate WebGL capability and is not the same as `conventions.alpha`. It can
be true even for opaque output. Neither field establishes display calibration,
target device appearance or human approval. Old receipts missing the convention or
camera fields must be recaptured into new outputs, not relabelled as current.

Implementation references: the selected installed Three.js 0.180.0 source and
the [WebGLRenderer reference](https://threejs.org/docs/pages/WebGLRenderer.html#outputColorSpace),
and the [glTF 2.0 coordinate and units specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#coordinate-system-and-units).
These documents were consulted as API/format evidence; the Skill is original
agents-universe MIT work, and dependency notices remain with runtime resources.

