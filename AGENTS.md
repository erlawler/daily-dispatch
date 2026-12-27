# Daily Dispatch agent guide

Instructions for any coding agent working in this repository. Claude Code and Codex both read this file, so keep it the only instruction file. If a tool ever needs a `CLAUDE.md`, make it one line: `@AGENTS.md`.

This repository is public. Never add real briefing data, email addresses, account identifiers or links to private workspaces.

## What this is

An owner-only morning dashboard with a weekday email and push digest. It reads Google Calendar, Gmail, Drive, Todoist, Notion and Spotify. A public demo runs the same decision rules on fictional records.

Read `README.md` for the architecture. Read `docs/evaluation.md` for the release rule, the measurement definitions and the deployment order. The setup guides in `scripts/` describe first-time setup and can lag. Where they disagree with the code or the README, trust the code.

## Rules that do not bend

1. **A failed read is never a zero.** Each of the seven sections reports `ok`, `partial` or `error`. Carry that state through to the summary, the email and the push.
2. **Facts come from code.** The model only picks which verified count leads. Send it counts and eligible section keys, never titles, names, snippets or addresses. Never display text it returns.
3. **Read only.** No send button, no mailbox writes and no wider OAuth scopes. The digest to the owner is the only message this app sends.
4. **Credentials travel through one door.** Worker calls to a provider go through `providerFetch` in `worker/src/http.ts`, which holds the approved origins, rejects redirects and sets the timeout.
5. **Access stays closed.** Keep the host and origin checks, the shared secret check, POST-only refresh, the cooldown and Cloudflare Access.
6. **The demo stays isolated.** Fictional records only, with no network calls or browser storage. Never publish the repository root.
7. **Logs carry counts, states and timings.** Never log titles, addresses, snippets, model text or tokens.

## Repository map

- `worker/src/`: the Cloudflare Worker. `index.ts` holds the route, the cron handler and the binding names in `Env`. `dashboard.ts` assembles the payload. `services/` has one file per provider. `digest.ts` decides when to send and builds the email and push.
- `worker/test/`: the Vitest suite. Fixtures are fictional and providers are mocked.
- `frontend/`: the private page. The Worker and the demo also use `facts.mjs`. The demo also uses `ranking.mjs`, `desk.mjs` and `desk.css`.
- `functions/api/dashboard.js`: the Pages Function that sits between the browser and the Worker.
- `demo/`: source for the public demo. `docs/demo.html` is generated from it, so never edit that file by hand.
- `scripts/`: demo build and staging, metrics, OAuth helpers and setup guides.

## Checks

Use Node 22 and start at the repository root. These run in a clean cloud container with no secrets.

```sh
node scripts/build-demo.mjs --check
cd worker
npm ci
npm run typecheck
npm test -- --maxWorkers=2
npm audit --audit-level=high
npx wrangler deploy --dry-run
```

To see the interface without the private API, open `docs/demo.html`. Serving `frontend/` locally shows the error state, because `/api/dashboard` needs the Pages Function.

## If you change this, also do that

| Change | Also do |
| --- | --- |
| `demo/`, or `facts.mjs`, `ranking.mjs`, `desk.mjs` or `desk.css` in `frontend/` | Run `node scripts/build-demo.mjs` and commit `docs/demo.html` |
| The inline script in `frontend/index.html` | Replace its hash in `frontend/_headers`, using the command below |
| The shape of the dashboard payload | Raise the version in `CACHE_KEY` in `worker/src/cache.ts` |
| A provider or its address | Update the approved origins in `worker/src/http.ts`. Test a failure, a partial page and an empty page |
| Digest timing | Edit `decideDigest` or `decideDelivery` in `worker/src/digest.ts`. Cron runs in UTC, so leave weekday rules out of it |
| A binding | Update `Env`. Plain settings go in `worker/wrangler.toml`. The owner sets secrets |
| Anything the README or `docs/evaluation.md` describes | Update that text in the same pull request |

```sh
# Prints the value that belongs in frontend/_headers. Run from the repository root.
node -e "const c=require('crypto'),h=require('fs').readFileSync('frontend/index.html','utf8');console.log('sha256-'+c.createHash('sha256').update(h.match(/<script>([\s\S]*?)<\/script>/)[1]).digest('base64'))"
```

## Secrets

Never print, commit or ask for a secret value. The checks need none. The owner sets secrets in Cloudflare. Local `.env` and `.dev.vars` files stay out of Git.

## Shipping

- Branch from the latest `main` as `claude/<topic>` or `codex/<topic>`. Keep one topic per pull request.
- `main` takes squash merges only. The `Typecheck & test` check must pass, the branch must be current and review threads must be resolved.
- Merging does not deploy. The Worker, the private app and the public demo are each released by hand in the order given in `docs/evaluation.md`.
- Get the owner's explicit approval before you merge, deploy, or change a secret, a schedule or an access setting. One approval covers one action.

## Working alongside the other agent

- Before you start, fetch, read the open pull requests and check for an active claim in the owner's shared agent memory if you can reach it.
- Do not push to a branch the other agent opened unless the owner asks.
- Push before you stop. Cloud machines are temporary, and the other agent can only see what is on GitHub.
- The pull request description is the handoff. Cover why, what changed, which checks ran with their results, and what is left. Say plainly what you did not verify.

## Done when

- Every check above passes and the results are in the pull request.
- The documents match the behavior.
- New text uses plain words, short sentences and no em or en dashes.
- Examples, fixtures and screenshots contain fictional data only.
