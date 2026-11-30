> **Not legal advice.** This is an engineering inventory of open-source licence obligations to prepare a qualified lawyer's review; it is not legal advice and creates no lawyer-client relationship.

# Open-source licence audit: Kestrel Ledger

Fictional project. Scope: the `web/` service and its `package-lock.json` (lockfile version 3), 212 locked packages. The project's own licence is proprietary (`"license": "UNLICENSED"` in `package.json`). Distribution mode named by the requester: SaaS, with a desktop export helper shipped to customers as a binary. No SBOM was supplied. Advisories and upgrade paths are out of scope; `supply-chain-risk-audit` and `dependency-management` cover them.

## Inventory by class

| Class | Components | Declared in |
|---|---|---|
| Permissive | 196 (MIT 151, ISC 22, BSD-3-Clause 14, Apache-2.0 9) | `license` field of each lockfile entry |
| Weak copyleft | 3 (MPL-2.0 2, LGPL-3.0-only 1) | same |
| Network copyleft | 1 (`ledger-sync-db` 4.2.0, AGPL-3.0-only) | same |
| Strong copyleft | 1 (`pdf-stamp` 1.0.3, GPL-2.0-only), in the desktop helper only | `helper/package.json` |
| Unknown or missing | 11 (no `license` field 10, `SEE LICENSE IN` a missing file 1) | lockfile entries |

## Findings

### F1. Network-copyleft database library in the hosted service
- Evidence: `package-lock.json`, `node_modules/ledger-sync-db`, `"license": "AGPL-3.0-only"`; imported at `web/src/store/sync.ts` line 4.
- Class and mode: network copyleft, SaaS. The licence typically asks for source of the hosted version where users interact with it over a network; the reach of that duty depends on how the component is used and on modifications.
- Project licence: proprietary, so a candidate conflict for the lawyer.

### F2. Strong-copyleft component in a distributed helper
- Evidence: `helper/package.json`, dependency `pdf-stamp` 1.0.3, `"license": "GPL-2.0-only"`; the helper is built into `dist/helper.exe` by `scripts/package-helper.mjs`.
- Class and mode: strong copyleft, distributed binary. Combined-work and source-offer questions arise; the project licence is proprietary, so a candidate conflict for the lawyer.

### F3. Eleven components with no usable licence declaration
- Evidence: `package-lock.json`, entries with no `license` field (for example `node_modules/tiny-slug-pad`); `node_modules/old-chart-axes` says `SEE LICENSE IN LICENSE.md`, and no such file exists in the lockfile's resolved folder.
- Class and mode: unknown, SaaS and distributed binary. No permission can be relied on until a person resolves each one.

### F4. Apache-2.0 notices not carried in the desktop build
- Evidence: 9 Apache-2.0 components in the lockfile; `scripts/package-helper.mjs` copies no `NOTICE` or third-party notices file into `dist/`, and `dist/` holds none.
- Class and mode: permissive with notice duties, distributed binary. The licence typically asks for the text and NOTICE content to travel with the binary.

## Open questions

- Is `ledger-sync-db` modified, or used unmodified from the registry?
- Does the helper call `pdf-stamp` in-process or as a separate program?

## Human review required
- Reviewer: a qualified lawyer experienced in open-source licensing where the project is distributed
- Status: NOT REVIEWED. Do not release, distribute, acquire or certify before this review.
- Decisions for the reviewer:
  - Decide whether the hosted service's use of `ledger-sync-db` triggers a source offer and whether to replace it, relicense it or accept the risk.
  - Decide whether the helper may keep `pdf-stamp` in a proprietary binary, and read the licence text for the eleven unknown components before any release.
