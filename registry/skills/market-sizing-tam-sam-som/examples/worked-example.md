# Worked Example: Illustrative B2B SaaS Market Sizing

All inputs below are **illustrative assumptions (Grade C)** constructed for this example; no external source is cited. This example is not investment advice.

## Market Definition

- **Product:** Cloud-cost governance SaaS (automated cloud spend anomaly detection, idle-resource tagging and commitment tracking).
- **Buyer:** Mid-market software companies (50–500 employees).
- **Geography:** North America (US and Canada).
- **Period & currency:** 2026 nominal USD, annual recurring basis (`ACV`, `ARR`).
- **Entity unit:** Paying company accounts (one billing account per company).

## Top-Down TAM (Illustrative Assumptions)

`TAM_TD = Global Cloud Management Spend × NA Share × FinOps Share × Mid-Market Share`

- Global cloud-management software spend (2026): `$12,000,000,000` (`$12.0B`)
- North America share (`45%`): `$12,000,000,000 × 0.45 = $5,400,000,000`
- FinOps / cost-governance sub-category (`20%`): `$5,400,000,000 × 0.20 = $1,080,000,000`
- Mid-market share (`30%`): `$1,080,000,000 × 0.30 = $324,000,000` (**`$324.0M`**)

## Bottom-Up TAM (Illustrative Assumptions)

`TAM_BU = Target Accounts × Cloud-Governance Adoption × Realised ACV`

- Countable NA mid-market software companies (50–500 employees): `18,000` accounts
- Cloud-governance adoption rate: `80%` → `18,000 × 0.80 = 14,400` adoptable accounts
- Realised net ACV: `$18,000` per account per year
- `TAM_BU = 14,400 × $18,000 = $259,200,000` (**`$259.2M`**)

## Triangulation

- **Pre-stated tolerance:** within a factor of `1.5x`.
- **Observed ratio:** `$324,000,000 / $259,200,000 = 1.25x` (within `1.5x` tolerance).
- **Explaining driver (illustrative):** In this example the `$64.8M` gap (`+25%` higher top-down) is attributed to the top-down FinOps slice including bundled cloud-management suites and non-software tech verticals, whereas the bottom-up build isolates standalone SaaS buyers at `80%` adoption.
- **Reported TAM:** Bottom-up **`$259.2M`** and Top-down **`$324.0M`** (range **`$259.2M – $324.0M`**, never averaged). Bottom-up (`$259.2M`, `14,400` adoptable accounts) anchors SAM and SOM.

## SAM and 3-Year Capacity-Backed SOM

### SAM (Serviceable Addressable Market)

- Geography and segment fit (`100%`): geography (North America) and segment (50–500 employee software companies) are already bounded in the market definition, so no additional geography or segment discount applies.
- Product fit (requires AWS or GCP v1 connectors): `70%` of `14,400` = `10,080` accounts
- Channel & compliance fit (English inside-sales reachable, non-FedRAMP): `75%` of `10,080` = `7,560` eligible accounts
- `SAM = 7,560 × $18,000 = $136,080,000` (**`$136.08M`**, `52.5%` of bottom-up TAM)

### 3-Year SOM (Sales Capacity Build, 10% Annual Gross ARR Churn)

Capacity assumptions (all Grade C): ramped AEs are `2` in Year 1, `3` in Year 2 and `5` in Year 3; each ramped AE works `100` qualified opportunities/year at a `25%` win rate (`25` new accounts/AE/year = `$450,000` new ARR/AE/year).

| Year | Ramped AEs | Opening ARR | Retained ARR (90%) | New Accounts | New ARR | Ending ARR | Ending Accounts |
|---|---:|---:|---:|---:|---:|---:|---:|
| Y1 | 2 | $0 | $0 | 50 | $900,000 | $900,000 | 50 |
| Y2 | 3 | $900,000 | $810,000 | 75 | $1,350,000 | $2,160,000 | 120 |
| Y3 | 5 | $2,160,000 | $1,944,000 | 125 | $2,250,000 | $4,194,000 | 233 |

- **3-Year SOM:** **`$4,194,000` (`$4.19M` ARR, `233` active accounts)**.
- **Derived implied % of SAM:** `$4,194,000 / $136,080,000 = 233 / 7,560 ≈ 3.08%` (derived from rep capacity and churn, not assumed as a bare percentage).
- **Onboarding-capacity check (Grade C assumption):** With `2 / 3 / 4` onboarding specialists in Y1/Y2/Y3 completing `40` implementations/specialist/year (range `35–50`), delivery capacity is `80 / 120 / 160` new accounts/year (low end `70 / 105 / 140`), which exceeds sales capacity (`50 / 75 / 125` new accounts/year) in every year; sales capacity is the tighter bound and governs 3-Year SOM.

## Source Log

| Input | Value | Unit | Source | URL or doc | Retrieved on | What it measures | Grade |
|---|---|---|---|---|---|---|---|
| Global cloud-mgmt spend | $12,000,000,000 (range $10.0B–$14.0B) | USD/yr | Illustrative assumption | none — assumption | n/a | 2026 global cloud-management software | C |
| NA regional share | 45% (range 40%–50%) | share | Illustrative assumption | none — assumption | n/a | US and Canada share of global spend | C |
| FinOps category share | 20% (range 15%–25%) | share | Illustrative assumption | none — assumption | n/a | Cost-governance share of cloud mgmt | C |
| Mid-market share | 30% (range 25%–35%) | share | Illustrative assumption | none — assumption | n/a | 50–500 employee tier share | C |
| Target accounts | 18,000 (range 15,000–21,000) | accounts | Illustrative assumption | none — assumption | n/a | NA 50–500 emp. software firms | C |
| Adoption rate | 80% (range 60%–100%) | share | Illustrative assumption | none — assumption | n/a | Share adopting cloud-cost tooling | C |
| Realised ACV | $18,000 (range $14,000–$22,000) | USD/yr | Illustrative assumption | none — assumption | n/a | Net annual contract value per account | C |
| Product fit filter | 70% (range 60%–80%) | share | Illustrative assumption | none — assumption | n/a | AWS/GCP v1 connector coverage | C |
| Channel & compliance filter | 75% (range 65%–85%) | share | Illustrative assumption | none — assumption | n/a | Inside-sales English, non-FedRAMP | C |
| Ramped AEs (Y1/Y2/Y3) | 2 / 3 / 5 (range 2–3 / 3–4 / 4–6) | reps | Illustrative assumption | none — assumption | n/a | Full-quota account executives | C |
| Opps per AE & win rate | 100 & 25% (range 80–120 & 20%–30%) | opps/yr, % | Illustrative assumption | none — assumption | n/a | Qualified pipeline & close rate | C |
| Annual gross ARR churn | 10% (range 8%–15%) | %/yr | Illustrative assumption | none — assumption | n/a | Annual contraction and logo loss | C |
| Onboarding capacity (Y1/Y2/Y3) | 80 / 120 / 160 (range 70–100 / 105–150 / 140–200) | accounts/yr | Illustrative assumption | none — assumption | n/a | 2/3/4 specialists × 40 (35–50) onboardings/yr | C |

## Sensitivity (One Driver Varied at a Time)

| Driver | Low | Base | High | Metric impacted (Low / Base / High) |
|---|---|---|---|---|
| Realised ACV | $14,000 | $18,000 | $22,000 | Bottom-up TAM `$201.6M / $259.2M / $316.8M`; SAM `$105.84M / $136.08M / $166.32M`; 3-Year SOM `$3,262,000 / $4,194,000 / $5,126,000` (at $14,000, triangulation ratio is 1.61x > 1.5x) |
| Adoption rate | 60% | 80% | 100% | Bottom-up TAM `$194.4M / $259.2M / $324.0M`; SAM `$102.06M / $136.08M / $170.10M` (at 60%, triangulation ratio is `1.67x` > `1.5x`); SOM unchanged (capacity-bound) |
| AE win rate | 20% | 25% | 30% | 3-Year SOM (`10%` annual ARR churn) `$3,355,200 / $4,194,000 / $5,032,800` |

## Sources requested before external use

Replace the Grade C placeholders above before using this model in an investor deck or board document:

- **Grade A (primary data directly observed):**
  - Target accounts (`18,000`): official business-registry or census count (e.g. US Census County Business Patterns, Statistics Canada) for NA 50–500 employee software companies.
  - Realised ACV (`$18,000`), annual gross ARR churn (`10%`), opps per AE & win rate (`100` & `25%`), ramped AE headcount (`2 / 3 / 5`), and onboarding capacity (`80 / 120 / 160` accounts/yr): verified CRM and billing exports (approved hiring and delivery-capacity plans are intent, not observed data: Grade B at best).
  - Product fit (`70%`) and channel & compliance fit (`75%`): internal win/loss logs, telemetry or documented buyer-qualification records.
- **Grade B (reputable secondary data directly read):**
  - Global cloud-management software spend (`$12.0B`) and narrowing shares (NA `45%`, FinOps `20%`, mid-market `30%`): named analyst or trade-association report read in full, logging publisher, title, date, year and scope.
  - Cloud-governance adoption rate (`80%`): published industry survey with stated sample and methodology (or a Grade A primary buyer survey).
