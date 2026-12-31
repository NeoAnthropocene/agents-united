# ADR 0122: The maintainer can lift the minimum age for one named version

- **Status**: Accepted, 2026-12-24.
- **Asked for by**: the maintainer, 2026-12-24: "Bypass minimum age for these libraries waits on your list." The list held fframes, Conform, UI SDK, comfy-cli and glcontext.
- **Amends**: [ADR 0085](0085-one-tested-pins-list-and-the-follow-pins-routine.md), decision 5 (minimum age), and [ADR 0102](0102-ui-libraries-are-chosen-from-an-inspected-list.md), decision 2. **Closes** the follow-up of [ADR 0104](0104-conform-is-held-until-its-security-fix-is-14-days-old.md).

## Context

An npm or PyPI pin must be at least 14 days old when it becomes `current`. The wait gives others time to find a bad release. Some libraries waited only for that date, although a check could be made today. The page check refused such a pin, and there was no way to record that the maintainer had said yes.

## Decision

1. **The general rule stays.** 14 days, for every npm and PyPI pin. Only the maintainer lifts it, by name.
2. **A lift is recorded on the row, for one version:** `policy.ageLifted: { version, by, on, adr }`. It is for `npm` and `pypi` rows only, and not for a row that always follows the latest release ([ADR 0090](0090-comfy-mcp-follows-latest.md)). The version must equal the pin, and the check must not be older than the lift.
3. **It ends when the pin moves.** The next version waits 14 days again. `scripts/tested-pins.mjs` refuses a lift that names another version, and `workflow-follow-pins` takes it away when it moves a pin.
4. **The lift covers the age and nothing else.** Licence, install scripts, advisories, the dependency tree and a test are still needed. A version that fails one of them is not taken.
5. **It covers our pin, not what an install brings with it.** A young dependency is written on the row.

## Result, 2026-12-24

| Library | Pin | Age that day | What the check found |
| --- | --- | --- | --- |
| UI SDK | 0.1.0-beta.26, before beta.20 | 6 days | Our app and its 12 tests pass unchanged. Upstream removed the link to its beta terms, so we do not know if they still apply. |
| Conform | 1.21.5, new | 10 days | The three advisories are fixed. Its older form pattern loses the values after a server error; the card carries the pattern that keeps them. |
| comfy-cli | 1.33.0, before 1.29.0 | 2 days | Same 43 tools and schemas as before. It brings `comfy-sdk`, which was one day old. No generation was run. |
| glcontext | 3.3.0, was a candidate | 6 days | Same source as 3.2.0 but for the version number, same pictures. Upstream has no tag and no provenance for it. |

fframes has its own work and its own record.

No other row in use waits for its age alone. The candidate for the Hugging Face client chose 2.4.0 because 2.5.0 was too young then. That is over, but the row waits for a test of its commands, so it stays as it is.

## Result, 2026-12-25

The maintainer lifted the age for two security fixes: "Actually you can make this security fixes right now."

| Library | Pin | Age that day | What the check found |
| --- | --- | --- | --- |
| urllib3 | 2.8.1, before 2.8.0 | 10 days | It ends four advisories, three of them high. Every changed line was read; nothing against it. |
| PyYAML | 6.0.5, before 6.0.4 | 10 days | It fixes CVE-2026-142207. Every changed line was read; nothing against it. As before, PyPI has no provenance for it. |

Both are used by the 3D converter. It gives the same files with the old and the new versions, tested with small files made for the check.

## Consequences

- A young version can carry a fault that nobody has reported yet. These rows are looked at again on 2026-12-31, the two of 2026-12-25 on 2027-01-01.
- npm audit and OSV did not know the Conform advisories ten days after they came out. The project's own page must be read as well.
