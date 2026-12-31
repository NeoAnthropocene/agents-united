# Error Budget Policy Template

A draft for the service owner to review. The Skill drafts it; a named human owner approves it. Leave `Status: draft, not approved` until that person signs.

## Header

- Service: `<service>`
- SLO: `<target>` over a rolling `<28 or 30>`-day window
- Policy owner (signs off): `<service owner>`
- Approver for exceptions: `<engineering lead>`
- Status: draft, not approved
- Review cadence: monthly with the SLO report, and after every budget exhaustion

## Thresholds

| Budget consumed in the window | What happens | Who decides |
|---|---|---|
| Under 50% | Normal feature and reliability work | Team |
| 50% | Owner is told; the top reliability item is brought into the next planning | `<service owner>` |
| 75% | Reliability work takes priority over new features; risky changes need extra review | `<service owner>` |
| 100% | Feature freeze: only reliability fixes, security fixes and rollbacks ship | `<service owner>`, with `<engineering lead>` informed |

## Exit rule

The freeze lifts when the rolling-window budget consumed is back under 75%, or earlier when the owner records the cause and the fix in writing.

## Exceptions

- Security fixes and data-loss fixes always ship.
- An exception to the freeze needs `<engineering lead>` written approval, with the reason and the extra risk recorded.
- Outages caused by a dependency outside the service's control are recorded and reviewed; the owner decides whether they count (write the rule down in advance, not after the event).

## Review

At each review: budget consumed, the biggest budget spenders, whether the SLO still matches user evidence, whether the dependency ceiling changed, and whether any threshold needs changing.
