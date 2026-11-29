# SLI Selection

An SLI is a ratio of good events to valid events, measured where the user feels it. Pick SLIs from user-facing journeys, not from the components that are easy to graph.

`SLI = good events / valid events`

## Steps

1. List the journeys users care about (sign in, search, checkout, upload, report ready).
2. For each journey, pick the SLI type that matches the failure users notice.
3. Define "valid" first (what is counted at all), then "good" (what counts as served well).
4. Measure at the load balancer, gateway or client, not inside the service that can fail silently.

## SLI types

| Type | Good event | Valid event | Typical journey |
|---|---|---|---|
| Availability | Request answered without a server-side error (for example status below 500) | Every request that is not excluded as invalid | Any request-response API or page |
| Latency | Request answered faster than the threshold (a count of fast requests, not an average; for example under 300 ms) | Successful requests | Interactive reads and writes |
| Freshness | Read returns data younger than the threshold (for example under 5 minutes) | Reads of the pipeline output | Dashboards, search indexes, batch outputs |
| Correctness | Output verified correct by a checker or sample | Outputs checked | Payments, calculations, data pipelines |

## Rules

- Exclude from "valid": health checks, requests from known bad clients, client errors (4xx) that are the caller's fault. Write each exclusion down.
- A latency SLI needs a threshold and a good ratio, not an average: "99% of valid requests under 300 ms" becomes a ratio of fast requests to valid requests.
- One or two SLIs per journey is enough; more dilutes the budget.
- Take thresholds from user evidence (support tickets, abandonment, a contract) or label them `illustrative`. Never invent a measured value.
- Dependencies get their own SLI only when you own the journey that depends on them; otherwise record them for the ceiling check in [error budget math](error-budget-math.md).

For instrumentation and dashboards that produce these metrics, use the `telemetry-monitoring` Skill.
