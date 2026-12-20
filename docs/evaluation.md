# Daily Dispatch | Reliability and decision quality

## Decision record, December 20, 2026

The previous summary reduced a failed fetch to an empty list and accepted free text from a model. That allowed an unavailable calendar to look open. A failed Gmail thread detail could also disappear from an otherwise successful inbox read. I separated fetch health from item count and limited model output to an eligible lead key.

**Release rule.** Block release on any false zero, missing warning, invented count, unsupported top recommendation in the reference set, unsafe auto-action, credential exposure, broken selection fallback or demo network dependency. All deterministic checks below passed locally. The suite uses fictional fixtures and mocked provider responses.

| Check | Result and scope |
| --- | --- |
| Source state matrix | 2,187 configurations, three states for each of seven sections, checked through dashboard summary, HTML email and push text. No missing expected warning, omitted required core count or forbidden zero in these fixtures. |
| Source adapters | Five empty pages with conflicting coverage signals initially looked successful. An incomplete Drive search also went unmarked. All six now show incomplete coverage. A complete limited preview can still go out on time. The recovery check allows a later verified zero. |
| Rejected model responses | 12 of 12 fell back on the first attempt. Includes invalid lead, extra text, truncation, timeout, rate limit and malformed output. |
| Allowed model response | One mocked valid response changed emphasis while preserving all counts. Only aggregate numbers and eligible keys entered the prompt. |
| Top priority or abstention | 10 of 10 matched the authored policy. Each ranked item resolved to a source row. Includes an imminent meeting, a stale row, a missed deadline and missing coverage. |
| Evidence and feedback | Fixture linked four source types to the correct meeting. Generic title matches were rejected. Preferences were bounded and could be reset. |
| Triage and control | Seven labeled messages plus one owner-sent case. Reply templates were suppressed on risky requests, reference mail and owner-sent messages. Blank or edited replies cannot retain approval. |
| Delivery | Mocked 7 a.m. hold, recovery and last-window degraded send. No delivery provider or personal account was contacted in testing. |

These are release invariants on generated states and curated examples. They do not measure population accuracy, semantic recall, live model quality or production delivery. The same tokens can appear in unrelated titles, risk keywords can miss a deceptive request, and previews can omit relevant history. The user should inspect the original before acting.

### Why an empty result needs a second check

The matrix starts after the source adapters assign a status. Separate tests now check that assignment against synthetic provider responses. An empty Gmail, Drive or Notion page with evidence of another page cannot establish that a search returned no records. Gmail's estimate never supplies a displayed count. An incomplete Drive search can still provide useful rows, so the dashboard preserves them alongside a warning. No additional pages or private fields are fetched. Counts for recent mail describe the preview.

The [Gmail list contract](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.threads/list), [Drive list contract](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) and [Notion pagination guide](https://developers.notion.com/reference/pagination) describe the signals used here. The cases establish how the product responds to those signals. They do not estimate how often the conditions occur.

## Product measures

| Question | Calculation |
| --- | --- |
| Can someone orient quickly? | Seconds from seeing a randomized sample to a submitted first action and correct first actions divided by attempts. Compare against a sources-only view. The practice timer measures from its own start and stores nothing. No human result claimed. |
| Are unsupported summaries getting through? | Independently check each displayed claim against its section status and records. Report unsupported claims divided by claims and missing required facts divided by expected facts. |
| What did a briefing cost? | Same-window provider spend divided by complete fresh builds, including failed model spend in the numerator. Exclude cached reads. No imputed price. |
| Does it finish promptly? | Median and nearest-rank p95 of elapsed fresh Worker build times. Suppress p95 below 30 samples. Browser render time and cache hits are separate. |
| Did the weekday digest run? | Distinct eligible local dates with at least one accepted channel divided by expected weekdays. Inspect degraded attempts and failures separately. Acceptance is not proof of receipt. |

The Worker emits `briefing_build` and `digest_result` events without titles, addresses, snippets, model text or tokens. When logs are available, supply only those JSON objects, one per line, for one complete measurement window. Run `node scripts/briefing-metrics.mjs <usd-spend> <expected-weekdays> < events.ndjson` locally. Omit both arguments to leave unavailable denominators null. The tool does not fetch logs or change retention. Missing or sampled logs cannot support a coverage claim.

## Release and reversal

1. Run the checks in the README and build the Pages Function. Verify the current binding names, private hostname, Access challenge and rejected anonymous requests before and after release.
2. Deploy the merged Worker before the private app. Its new cache key prevents reusing summaries without section status. Keep the same namespace, scopes, schedules and host gate.
3. From a separate directory with no Functions or configuration, publish only the isolated static files. Confirm the hosted HTML matches the approved bytes. A request to the sample API path must return 404.
4. If the gates regress, restore the prior Pages deployment and prior Worker version as a pair. Keep Access active throughout. The public sample can roll back independently. No data migration is needed.

The weekday schedule and channels were tested with mocks. A supervised test does not establish an unattended send.
