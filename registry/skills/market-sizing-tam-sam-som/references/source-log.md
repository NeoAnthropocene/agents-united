# Source Log and Attribution Rules

Every figure entering a TAM, SAM, SOM or capacity calculation must appear in the source log before it is used in a formula.

## Source-Log Columns

Use these exact columns so another analyst or reviewer can audit every number:

| Column | What to record |
|---|---|
| `Input` | Driver name (e.g. Target accounts, Realised ACV, Regional share). |
| `Value` | Exact number or explicit `low–high` range. |
| `Unit` | Accounts, seats, USD/year, % share, opps/rep/year. |
| `Source` | Publisher, document or report title, and publication date (or `assumption` / `Illustrative assumption`). |
| `URL or doc` | Direct URL, repository file path or `none — assumption` / `gated — unread`. |
| `Retrieved on` | ISO date read (`YYYY-MM-DD`) or `n/a` for assumptions. |
| `What it measures` | Exact scope, geography, year, currency and inclusion/exclusion notes. |
| `Grade` | `A`, `B` or `C` per the table below. |

## Evidence Grades

| Grade | Definition | Examples |
|---|---|---|
| `A` | Primary data directly observed | Audited 10-K filings, official census/business-registry counts, verified internal CRM/billing exports. |
| `B` | Reputable secondary data directly read | Named analyst or trade-association report read in full, peer-reviewed survey with stated methodology. |
| `C` | Estimate, proxy or unsourced assumption | Cross-industry proxy, unverified secondary snippet, user-supplied placeholder or analyst assumption range. |

## Attribution and Refusal Rules

- **Never invent a figure:** if an input has no source, mark it `assumption` (grade `C`), express it as a range with explicit drivers, and ask the user or lead to supply a source.
- **Never misattribute an estimate:** never attribute an internal or team-calculated estimate to a research firm, publisher or analyst that did not publish that number, and never present the model's own output as a third party's figure.
- **Cite what was read:** quoting a source's number requires publisher, title, date and what the number measures (geography, year, scope).
- **Name gated reports explicitly:** if a cited report sits behind a paywall, login or broken link and cannot be read, log it as `gated — unread` and state that plainly; never paraphrase or reconstruct its numbers from memory.
- **Separate derived totals from external facts:** label calculated TAM, SAM and SOM totals as derived from the logged inputs, not as third-party statistics.
