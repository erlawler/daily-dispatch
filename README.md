# The Daily Dispatch

[![CI](https://github.com/erlawler/daily-dispatch/actions/workflows/ci.yml/badge.svg)](https://github.com/erlawler/daily-dispatch/actions/workflows/ci.yml)

**[Try a fictional morning](https://daily-dispatch-demo-erl.pages.dev/) · [Download the offline demo](https://github.com/erlawler/daily-dispatch/raw/refs/heads/main/docs/demo.html) · [Read the evaluation](docs/evaluation.md)**

I built Daily Dispatch to answer a question I used to take to six apps every morning. What deserves attention first, and what information am I missing?

The owner-only dashboard brings together Google Calendar, Gmail, Drive, Todoist, Notion and Spotify. A weekday email and push digest use the same briefing. The public sample runs the same presentation and decision rules on fictional records, with no connection to the private deployment.

## A one-minute walkthrough

1. Open **Launch day**. Expand **Why this rank?** to see the evidence behind the first meeting. Follow the task, file, note and message that share its title words.
2. Select **More Gmail** twice. Check which request moves up, then reset. An overdue or highest-priority task and a meeting starting within 30 minutes have protected scores.
3. Edit a proposed reply, approve it, then edit it again. Copying requires fresh approval. Select the unusual request to see when the app withholds a draft.
4. Compare **Source outage** with **Quiet day**. Missing data and verified zeroes lead to different headlines, counts and recommendations.
5. Try the timed judgment check. The answer and timer stay in the open page. The demo neither records participants nor estimates real time saved.

## What deserves AI?

An unbounded summary could turn missing data into an all-clear. I moved the factual claims into code. For a complete briefing with competing signals, Claude Haiku can choose which verified count leads. It sees numeric counts and eligible section keys. It never supplies the displayed claims, a priority score, a recipient or a reply. An overdue or highest-priority task leads by rule. An invalid choice, timeout or upstream error returns the same verified facts.

The ranking uses event time, task urgency, title overlap and bounded feedback for this briefing. Possible connections stay labeled. Message triage and editable replies are local rules and templates. The dashboard has no send action or mailbox-write path. This keeps private text away from the model while the need for richer inference remains unproven.

A previous estimate of about $0.001 applied to a fresh inference with the earlier prompt. A cached read makes no new model call. The revised prompt, production latency, user benefit and actual cost per complete briefing need observed samples. [Measurement definitions and release checks](docs/evaluation.md) distinguish what the tests establish.

## Architecture

```text
Public demo     > isolated static HTML > fictional records only
Owner browser   > Cloudflare Access > Pages > same-origin Function
                                            > authenticated Worker > provider APIs
                                                                   > five-minute KV cache
                                                                   > optional lead selection
Weekday trigger > same Worker build > delivery decision > email / push
```

- The custom domain is restricted to the owner through Access. The Pages Function checks its host and origin, keeps the proxy secret server-side and blocks alternate Pages hostnames. The Worker independently checks the shared secret. The proxy relies on the gateway for identity and does not independently verify an Access JWT.
- Credentialed requests use approved HTTPS origins, reject redirects and time out after 15 seconds. The private dashboard still uses Google Fonts and a keyless weather request. The public demo uses neither.
- Manual refresh requires same-origin POST with a 60-second cooldown. In-flight calls share a build inside one isolate. KV is eventually consistent, so the cooldown and daily marker are best-effort across regions. Provider limits remain separate.
- Seven sections report available, partial or unavailable. Calendar failures are isolated from the preview. Missing Gmail details and truncated task windows are visible. Recent threads, notes, files and upcoming events are bounded previews.
- The weekday digest targets 7 a.m. Central. An incomplete build leaves the day open for the 8 and 9 a.m. attempts. The last attempt explicitly marks missing sections. A day marker precedes delivery to reduce duplicates. Provider acceptance cannot confirm arrival in an inbox.

## Build and verify

Use Node 22 and run from the repository root.

```sh
node scripts/build-demo.mjs --check
cd worker
npm ci
npm run typecheck
npm test -- --maxWorkers=2
npm audit --audit-level=high
npx wrangler deploy --dry-run
```

Open `docs/demo.html` directly for the offline sample. To edit it, change `demo/` and the shared modules in `frontend/`, then run `node scripts/build-demo.mjs`. Tests detect drift and verify the script and style hashes. A separate static upload uses only the generated HTML, a restrictive header file and a plain 404 page. Never publish the repository root as the demo.

The private app lives in `frontend/`, `functions/api/dashboard.js` and `worker/src/`. The setup guides in `scripts/` cover OAuth and Access. Keep secrets in Cloudflare. Never commit local environment files. An edit to the private inline script requires updating its SHA-256 hash in `frontend/_headers`. Use the release checks before deployment.

[MIT license](LICENSE)
