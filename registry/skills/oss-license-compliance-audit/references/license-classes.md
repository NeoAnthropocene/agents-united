# Licence classes

Classify from the declared SPDX id or licence file text. The class is a working label for the report, not a legal reading; the lawyer confirms it. Quote the declaration and note any exception clause.

| Class | Typical SPDX ids | What it usually asks | Watch for |
|---|---|---|---|
| Permissive | MIT, BSD-2-Clause, BSD-3-Clause, ISC, Apache-2.0 | Keep the copyright and licence text; Apache-2.0 also carries NOTICE and a patent clause | Missing licence text in the shipped artefact |
| Weak copyleft | LGPL-2.1, LGPL-3.0, MPL-2.0, EPL-2.0 | Changes to the component itself stay under the same licence; linking rules differ by licence | Static linking, bundling into one binary, relinking rights |
| Strong copyleft | GPL-2.0, GPL-3.0 | A combined work that is distributed is offered under the same licence with its source | Version mismatch (GPL-2.0-only against Apache-2.0), plugin or process boundaries |
| Network copyleft | AGPL-3.0; SSPL-1.0 (not OSI-approved; source-available with a service-wide source condition) | Source offer can also be triggered by users interacting over a network | Hosted services, modified versions, SSPL-1.0's service-wide source condition |
| Source-available | BUSL-1.1, Elastic-2.0, Commons Clause, PolyForm | Use is limited by field of use, competition or a change date; not open source | A conversion date, a production-use limit |
| Unknown or missing | no field, `UNLICENSED`, `SEE LICENSE IN`, free text | No licence granted that you can rely on | Treat as no permission until a person resolves it |

Record `OR` expressions (dual licences) and `WITH` exceptions as written. Do not pick an option.
