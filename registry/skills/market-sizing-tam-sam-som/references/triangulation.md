# Triangulation and Gap Reconciliation

Triangulation tests whether the top-down and bottom-up TAM builds describe the same market. Never skip it, and never paper over a mismatch with a midpoint average.

## Tolerance Check

1. State the acceptable tolerance before comparing the two builds. The default tolerance is **within a factor of 1.5x** (`ratio <= 1.5`), using a tighter band (such as `1.25x`) when primary registry counts (`Grade A`) are available.
2. Compute the divergence ratio:

   `Ratio = max(TAM_TD, TAM_BU) / min(TAM_TD, TAM_BU)`

3. Compare `Ratio` against the pre-stated tolerance.

## Isolating the Driver When Outside Tolerance

When `Ratio` exceeds the tolerance (for example, a 2x or 4x gap), stop and diagnose the driver before publishing a final market size:

| Check | Common cause of divergence | How to resolve |
|---|---|---|
| Category scope | Top-down includes services, hardware, legacy tools or adjacent categories outside the product. | Tighten top-down filters or document which sub-categories sit outside product scope. |
| Account definition | One build counts parent enterprises while the other counts subsidiaries, sites, teams or individual seats. | Normalise both builds to the same purchasing unit (e.g. billing accounts). |
| Price / ACV basis | Bottom-up uses list price while top-down reflects discounted net spend (or monthly vs annual mix-up). | Replace list price with realised net ACV or adjust period units. |
| Adoption rate | Top-down captures current spending only while bottom-up assumes 100% adoption (or vice versa). | Align both builds on either current spend or full addressable adoption and label clearly. |
| Year / inflation / FX | Builds sit in different calendar years or currencies. | Rebase to one reference year and one FX rate date. |

Re-run the affected build if a scope or unit error is found. If the gap reflects a genuine market uncertainty (such as disputed adoption or fragmented pricing), state the uncertainty explicitly in the report and ask for primary evidence.

## Reporting Rule

- Always report **both** the top-down TAM and bottom-up TAM side by side, together with the divergence ratio, the reconciling driver(s) and the resulting `low – high` range.
- **Never report a simple average** of divergent top-down and bottom-up figures: averaging `$800M` and `$200M` into `$500M` hides a `4.0x` scope or pricing error.
- Name which build anchors SAM and SOM (typically bottom-up, since account counts and realised ACV link directly to sales capacity and SAM filters).
