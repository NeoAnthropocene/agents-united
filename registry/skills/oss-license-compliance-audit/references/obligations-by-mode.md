# Obligations by distribution mode

Rows show what to look for per mode. They are prompts for the report and the lawyer, not conclusions. Reports state "the licence typically asks" and cite the declaration.

| Class | Internal use only | SaaS (users reach it over a network) | Distributed binary or app | Published library |
|---|---|---|---|---|
| Permissive | Usually none | Usually none; keep notices if bundled in a client | Ship licence text and copyright notices; NOTICE for Apache-2.0 | Same, and carry the text in the package |
| Weak copyleft | Usually none | Usually none unless modified and distributed | Offer source of the component and any changes; check linking and relinking | Check whether consumers can swap the component |
| Strong copyleft | Usually none | Usually none unless distributed; check client bundles | The combined work is typically offered under the same licence with source | Consumers inherit the terms; check the library's own licence |
| Network copyleft | Check scope of "users" | Source offer can apply to the hosted version and its modifications | As strong copyleft, plus the network clause | Consumers' hosted use inherits the terms |
| Source-available | Check field-of-use limits | Check competition and managed-service limits | Check redistribution limits | Usually cannot be relicensed or republished |
| Unknown or missing | Resolve before relying | Resolve before relying | Do not ship until resolved | Do not publish until resolved |

## Compatibility with the project's own licence

For each strong, weak, network or source-available component, state the project's licence and whether the pair is a candidate conflict (for example a permissive or proprietary project that bundles a strong-copyleft component in a distributed binary). Mark it `candidate conflict, for the lawyer`, never "compatible" or "incompatible".

## Notices

List which of these the build must carry and whether each is present: licence texts, copyright lines, Apache-2.0 NOTICE content, a third-party notices file, source-offer text. Cite the path, or say the file is missing.
