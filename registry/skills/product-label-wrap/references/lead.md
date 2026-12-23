# The label job, for the lead

The lead of the digital agency reads this file; its rules are the lead's. "The lead", "you" and "above" mean that role and its own instructions. The line for the brief is in `creative-direction/references/brief-lines.md`.

**Which route, and who.** The Skill has three routes; name the product and the shot in the brief and let the runbook choose:

| The product and the shot | Route | Owner |
|---|---|---|
| A straight can that turns, made here from nothing | built in 3D first: `model`, then the clip from its depth, then `turn` | the motion designer |
| The same for a client in the EU, the UK, South Korea or the USA | `can` on an LTX 2.5 clip: the MiniMax H3 licence leaves those out | the motion designer |
| A clip of a blank can that already exists, or one face of a box | `can`, or `flat` for the face | the motion designer |
| The dial, keys, display and words on an appliance's flat glass panel | `panel`, from the client's layout and a font they may use | the motion designer |
| A bottle, tube, drive or round face | not covered: say so to the user. With the 3D designer installed, offer a 3D render with the label as a texture on the mesh | the 3D designer, only on the user's yes |

When the motion designer is not on the team, the label job and its `Label:` line go to the 3D designer (`agency-3d-production`). Never give one label job to both.

**When the label film comes back wrong.** Read the report's `check` figures and the frames it names, then send the fix back to the owner:

- The label changes shape or wobbles on a generated can: the can was printed with `can` on a clip made from nothing. Ask for the turning route.
- The label sits small in the middle of the can: the art fills the straight wall with `--fit height`; ask for it.
- Droplets or marks stand still while the label turns: make the clip again with a dry, plain can.
- `turn` says the clip's can strays from the model: another seed, with the still's can in the model's shape.
- The label stands still in the first second, then catches up: make the clip again; the user watches the start closely.
- On a panel the glass leaves the picture, or half the glass is lost: a shorter move, and the mask from clicks on the glass, not words.
- Odd characters in the printed words: the font must cover every character of the layout.
- ComfyUI does not answer or a model or package is missing: one question to the user, with the name, source and size; nobody starts ComfyUI or downloads without the yes.

Show the user the film before you call it done: the user's eye is the verdict, the figures are a help.
