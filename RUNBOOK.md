# Relaydesk runbook

What to check and do when something is wrong, and how to host it. Production is `docker compose` on one machine (see [Hosting](#hosting)). `HOST` below stands for its address, e.g. `http://127.0.0.1:3000` on the machine itself.

## Where things are

| Thing | Where | Control |
| --- | --- | --- |
| App | Next.js 16 in Docker, service `relaydesk` | `docker compose up -d --build`; `/api/health` is its health check |
| Data | Postgres at `DATABASE_URL` (Neon in production). Without it, PGlite (embedded Postgres) in `/data/pglite` in the `relaydesk-data` volume, or `data/pglite` without Docker | `DATABASE_URL`, `RELAYDESK_DB_PATH` |
| Backups | Neon keeps every change for the plan's restore window, and the `backup` service takes a daily `pg_dump` to a bucket; see [Backups](#backups) and [Restore](#restore) | Neon console; bucket; `docker compose exec backup cat /backups/last.json` |
| Secrets | `.env.docker` on the host, never in git or the image | Copy `.env.example` |
| Traces | `eval/traces/live.jsonl`, one OpenTelemetry span per line | `RELAYDESK_TRACE_FILE` (a path, or `0` for none) |
| Model | Optional. Without a key everything still works without a model. | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-haiku-5-5`), through the Anthropic SDK |
| Businesses | `businesses`, `articles`, `staff`, `invites` tables; Nimbus is seeded | `/signup` (gate it with `RELAYDESK_SIGNUP_CODE`), or `scripts/add-business.ts`. `businesses.live = 0` hides one from the public |
| MCP | `/api/mcp`, Streamable HTTP, stateless | Per-business tokens in `mcp_tokens` (hashed; **Setup** to create or revoke). `RELAYDESK_MCP_TOKEN` is the Nimbus demo's. 404 when neither exists |
| Public URL | Embed snippets, invite links, links in staff emails | `RELAYDESK_PUBLIC_URL`, else the request's `Host` (never `X-Forwarded-Host`, which visitors can set) |
| Staff login | `/login`, email + password, signed 7-day cookie | Nimbus demo: `staff@nimbus.demo` / `RELAYDESK_ADMIN_PASSWORD` (default `nimbus-demo`). Signing key: `RELAYDESK_SESSION_SECRET`, else one generated into `settings` |
| Co-pilot | Drafts on every new ticket | **AI drafts on/off** in the inbox header, or `business_settings` key `copilot` |
| Ticket follow-ups | Optional. Inngest runs the ticket emails, co-pilot run, reminders and auto-close (`src/inngest/functions.ts`) through `/api/inngest`; service `inngest` (profile) when self-hosted | `INNGEST_*`. Without them the emails and draft run once after the response, and nothing reminds. See [Ticket follow-ups](#ticket-follow-ups-inngest) |
| CI | `.github/workflows/test.yml` | `npm test`, `npm run test:e2e` |

## Health check

The two chat checks write real rows. The second opens a ticket, so close it afterwards, or run them against a Neon branch instead of production.

```bash
# 1. Site is up: expect 200
curl -s -o /dev/null -w "%{http_code}\n" "$HOST/"

# 2. The widget answers and cites: expect citations to include api-keys and escalated false
curl -s -X POST "$HOST/api/chat" -H 'content-type: application/json' \
  -d '{"business":"nimbus","message":"What is the write-key rate limit?"}' \
  | jq '{escalated, citations: [.citations[].slug]}'

# 3. Escalation opens a ticket: expect escalated true and a ticketId
curl -s -X POST "$HOST/api/chat" -H 'content-type: application/json' \
  -d '{"business":"nimbus","message":"How do I connect Nimbus to Salesforce?"}' | jq '{escalated, ticketId}'

# 4. The co-pilot ran on that ticket: expect holding or answer, not error
psql "$DATABASE_URL" -c \
  "SELECT outcome, detail, created_at FROM agent_runs ORDER BY created_at DESC LIMIT 5;"
```

## Incidents

Order: **stop the damage first, then find the cause.** Write down times as you go; the postmortem needs them.

### Wrong or off-topic answers after a change

- **Check:**
  - Recent commits to `src/lib/articles.ts`, `rag.ts`, `conversation-context.ts`, or `escalate.ts`.
  - Run the evals. Each one is keyless and takes seconds:
    ```bash
    npx --yes tsx eval/compare-retrievers.ts   # hit@1 on golden.csv
    npx --yes tsx eval/conversations.ts        # multi-turn follow-ups
    npx --yes tsx eval/escalation.ts           # when to open a ticket
    npx --yes tsx eval/copilot.ts              # co-pilot triage
    ```
- **Mitigate:** revert the commit (see Rollback).
- **Find one bad answer:**
  ```bash
  jq -c 'select(.name=="support.answer") | {trace: .traceId, q: .attributes.question, escalated: .attributes.escalated}' \
    eval/traces/live.jsonl | tail -20
  jq -c 'select(.traceId=="<trace>") | {name, ms: .durationMs, attributes}' eval/traces/live.jsonl
  ```
  `retrieve.top_slug` is the article it used. `generate.unsupported_anchors` and `generate.unsupported_price` explain an escalation.

### Model provider down, slow, or too expensive

- **What already happens:** a failed model call falls back on its own. The widget quotes articles, and the co-pilot writes holding replies.
- **Mitigate:** unset `ANTHROPIC_API_KEY` and restart. Everything then runs without a model, with no further model cost.

### The co-pilot drafts badly

- **Mitigate:** turn it off. Pending drafts stay; reject them from each ticket. Any of these works:
  - **Inbox:** click **AI drafts on** in the header.
  - **API:** `POST /api/copilot` with `{"enabled": false}` (needs a staff session).
  - **SQL:** `psql "$DATABASE_URL" -c "INSERT INTO business_settings (business_id, key, value) VALUES ('nimbus','copilot','off') ON CONFLICT(business_id, key) DO UPDATE SET value='off';"` (swap in the business id)
- **Check:**
  ```bash
  psql "$DATABASE_URL" -c "SELECT outcome, COUNT(*) FROM agent_runs GROUP BY outcome;"
  psql "$DATABASE_URL" -c "SELECT reject_reason, COUNT(*) FROM agent_drafts WHERE status='rejected' GROUP BY reject_reason;"
  ```
  Each ticket is limited to 5 runs a day, so a loop shows up as `rate_limited`, not runaway cost.

### Visitors can't reach a person

- **Check:** does their phrase escalate? The phrases live in `VISITOR_ESCALATE` in `src/lib/escalate.ts`. `eval/escalation.ts` should pass, and so should the hand-off rows in `eval/conversations.jsonl` (`payment-person`, `seats-didnt-help`, `invoice-need-human`).
- **Fix:** add the phrase together with a test of look-alike questions that must not escalate (see `escalate.test.ts`), then add an eval row.

### Database down or data lost

- **Check:** `/api/health` fails when the database can't be reached. Neon's status page and the project's console show compute and connection errors.
- **Restore:** see [Restore](#restore). Neon's history first; the daily dumps if that doesn't reach back far enough or the Neon project itself is gone.
- **Schema changes are additive.** New tables and columns are created when the app opens the database, and older code ignores them. So a code rollback never needs a database rollback. One exception in behavior, not schema: code from before businesses ignores `business_id` and shows every business's tickets in one inbox. Don't roll back past that change once a real business is on the database.

### Backups failing

- **Check:** `docker compose exec backup cat /backups/last.json`. `ok` false comes with the `error` pg_dump or the upload gave; `docker compose logs --tail 50 backup` has the rest. With a ping URL set, the alert says the same thing first.
- **Database unreachable or auth failed:** the backup URL must be Neon's **direct** connection string (no `-pooler` in the host), and the role must be able to read every table.
- **Upload failed:** the dump is still on the `relaydesk-backups` volume, so nothing is lost yet. Check the bucket name, endpoint and key; R2 needs `AWS_DEFAULT_REGION=auto`. Then `docker compose exec backup backup.sh once` to try again now.
- **`server version mismatch`:** the image's `pg_dump` is 18 and reads Postgres 14–18. A newer Neon Postgres needs the `FROM` line in `backup/Dockerfile` bumped.

### Staff login problems or a leaked password

- **Rotate the demo login:** change `RELAYDESK_ADMIN_PASSWORD` and restart; the Nimbus demo staff password is re-hashed on start.
- **Sign everyone out:** change `RELAYDESK_SESSION_SECRET` (or, without it, delete the `session_secret` row from `settings`) and restart. Sessions are signed with it, so old cookies stop working.
- **Remove someone:** **Team** → **Remove** (only the business's first login, the one that signed up, can do this). Their session stops working on the next request, and their MCP tokens and unaccepted invites are deleted with them.
- **Known limit:** there is no password reset. Remove the login and send a new invite, or add one with `scripts/add-business.ts --id <business> --staff-email <email>`.

## Rollback

- **Code:**
  1. `git revert <sha>` on a branch.
  2. Open a PR and let CI run.
  3. Merge.

  Don't force-push `main`.
- **If `main` must be rewritten** (this happened once, 2026-09-29, to remove commit trailers):
  1. Keep a backup: `git branch backup/main-<reason> <old-sha>`.
  2. Push with the exact old tip as the lease: `git push --force-with-lease=main:<old-sha> origin main`.
  3. Check `git rev-parse main^{tree}` matches the backup's tree when only messages changed.
- **Deployed code (Dokploy):** Dokploy deploys whatever is on `main`, so the normal rollback is the code revert above: merging the revert deploys it. Watch the deployment in the app's **Deployments** tab, then run the [health check](#health-check).
- **When it can't wait for CI:** on the VPS, `docker compose ls` shows the app's compose directory. There, `git checkout <good-sha> && docker compose up -d --build`. The next deploy from `main` replaces it, so land the revert on `main` too. Without Dokploy it's the same command in your checkout.
- **The database needs nothing** for a code rollback, because schema changes are additive (see above). Rolling back past the move to Postgres sends the app back to the old SQLite file, without anything written since. Revert forward instead.
- **Data:** [Restore](#restore).

## Hosting

One machine running `docker compose`: the app and (optionally) a Cloudflare Tunnel for HTTPS. The same files work on any of these:

| Where | Cost | Good for | Catch |
| --- | --- | --- | --- |
| Your own computer + Cloudflare Tunnel | Free | The first pilot shop | Down whenever the computer sleeps or is off |
| Oracle Cloud Always Free (Ampere A1) | Free | Always-on | Card for sign-up; free capacity can run out in a region |
| Any VPS, 2 GB RAM (optionally with Dokploy) | ~$5–7/month | Paying customers | Costs money |

### First deploy

1. Install Docker (Docker Desktop on a Mac; `curl -fsSL https://get.docker.com | sh` on a Linux VM), then `git clone` the repo.
2. `cp .env.example .env.docker` and set at least:
   - `RELAYDESK_SESSION_SECRET`: `openssl rand -base64 32`
   - `RELAYDESK_SIGNUP_CODE`: so strangers can't create businesses
   - `RELAYDESK_ADMIN_PASSWORD`: the Nimbus demo login is public otherwise
   - `RELAYDESK_PUBLIC_URL`: the `https://` address people will use
   - `ANTHROPIC_API_KEY`: optional; without it answers quote the articles
3. `docker compose up -d --build`. Check `curl -s 127.0.0.1:3000/api/health` returns `{"ok":true}`.
4. Run the [health check](#health-check) against `http://127.0.0.1:3000`.

### HTTPS with a Cloudflare Tunnel

No open ports or public IP needed, so it works from home and behind CGNAT.

1. Put the domain's DNS on Cloudflare (free plan).
2. Cloudflare dashboard → Zero Trust → Networks → Tunnels → **Create a tunnel** (cloudflared). Copy its token into `.env.docker` as `TUNNEL_TOKEN`.
3. In the tunnel's **Public hostname**, add e.g. `relaydesk.example.com` → service `http://relaydesk:3000`.
4. `docker compose --profile tunnel up -d`. Then `curl -s https://relaydesk.example.com/api/health` should return `{"ok":true}`.

### HTTPS on a VPS with Dokploy

Dokploy runs this `docker-compose.yml` from `main` and gets the certificate itself, so skip the tunnel.

1. **VPS:** Ubuntu 24.04, 2 GB RAM. The image build runs `next build`, which can run out of memory on 2 GB, so add swap first:
   ```bash
   fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   ```
2. **Dokploy:** as root, `curl -sSL https://dokploy.com/install.sh | sh`. It needs ports 80, 443 and 3000 free. Open `http://<vps-ip>:3000` and create the admin account.
3. **App:** new project → **Compose**, provider GitHub, repo `dyeyyyccc/relaydesk`, branch `main`, compose path `./docker-compose.yml`. Turn on **Autodeploy** so a merge to `main` deploys.
4. **Environment tab:** the values from [First deploy](#first-deploy) step 2, plus:
   - `RELAYDESK_PUBLIC_URL=https://relaydesk.dyeyc.dev` (or whatever domain you use)
   - `RELAYDESK_PORT=3100`: Dokploy's dashboard holds host port 3000.

   Dokploy writes these to `.env` beside the compose file; `env_file` in `docker-compose.yml` passes them to the containers.
5. **DNS:** an `A` record for the hostname pointing at the VPS IP. On Cloudflare, set it to **DNS only** (grey cloud) so Let's Encrypt can reach the server.
6. **Domains tab:** the hostname, path `/`, service `relaydesk`, container port `3000`, HTTPS on with Let's Encrypt. Then **Deploy**.
7. **Check:** `curl -s https://relaydesk.dyeyc.dev/api/health` returns `{"ok":true}`. Then run the [health check](#health-check) with that address as `HOST`.

Set `DATABASE_URL` in the Environment tab so data lives in Neon. Without it, data stays in PGlite in the `relaydesk-data` volume, which survives redeploys but has no backups. Then turn on [Backups](#backups). Once the dashboard has its own domain, close its raw port: `docker service update --publish-rm "published=3000,target=3000,mode=host" dokploy`.

### Ticket follow-ups (Inngest)

Optional. With it, the new-ticket email, the co-pilot run and the reply email retry when they fail, and each goes out once even across retries. Staff get a reminder when a ticket waits 2 hours for a reply (the assignee, else everyone) and again at a day (everyone). With `RELAYDESK_AUTO_CLOSE_DAYS` set, a ticket closes itself that many days after a staff reply the customer never answered. Every Monday at 9:00 Manila time, staff get a gap report: last week's ticket questions that came up more than once, grouped by topic, so they know which articles to write. Set `RELAYDESK_PUBLIC_URL` for its link to Articles. Without Inngest, the emails and the draft run once after the response, as before.

Self-hosted next to the app:

1. In `.env.docker` (or Dokploy's Environment tab): `INNGEST_EVENT_KEY` from `openssl rand -hex 16`, `INNGEST_SIGNING_KEY` from `openssl rand -hex 32`, and `INNGEST_BASE_URL=http://inngest:8288`. On Dokploy, also `COMPOSE_PROFILES=inngest`.
2. `docker compose --profile inngest up -d --build`. The server finds the app at `http://relaydesk:3000/api/inngest` itself.
3. **Check:** `ssh -L 8288:127.0.0.1:8288 <host>`, then open `http://localhost:8288`. The `relaydesk` app should list six functions. Run [health check](#health-check) step 3 and watch `email-staff-new-ticket`, `draft-reply-new-ticket` and `remind-unanswered-ticket` start.

- **Events hold ids only.** Names, emails and messages stay in the database and each step reads them there, so Inngest's run history holds nothing a customer wrote.
- **The database decides, events wake.** A reminder checks the ticket is still `open` before it sends, so a reply that never arrived as an event doesn't cause a wrong nudge.
- **The dashboard has no login**, so its port stays on loopback.
- **Its state** is in the `inngest-data` volume. Losing it loses pending reminders and auto-closes, nothing else: tickets and messages live in the database.

Inngest Cloud works too: set both keys from its dashboard, leave out `INNGEST_BASE_URL` and the profile, and sync `https://<your domain>/api/inngest` under **Apps**.

### Backups

Two layers, for two different failures:

- **Neon's history** undoes a bad change from the last few hours or days: restore to a point in time. It is only as long as the plan's restore window, and it lives in the same Neon project it protects.
- **The `backup` service** takes a `pg_dump` once a day and copies it to an S3-compatible bucket (Cloudflare R2, Backblaze B2, AWS S3) outside Neon. It covers a problem noticed after the window, and losing the Neon project or account.

Each run checks the dump reads back with `pg_restore --list` before calling it good, keeps the newest `RELAYDESK_BACKUP_KEEP` (14) dumps on the `relaydesk-backups` volume, and writes the result to `/backups/last.json`. It needs Postgres: with PGlite there is nothing for `pg_dump` to read.

1. **Bucket:** create a private bucket, e.g. `relaydesk-backups` in R2. Add a lifecycle rule that deletes objects after 30 days (or however far back you want to go).
2. **Key:** an API token for that bucket only, allowed to write objects. It doesn't need to list or delete: the lifecycle rule expires old copies, so a leaked key can't wipe the backups.
3. **Environment tab** (or `.env.docker`), from the Backups block in `.env.example`:
   - `RELAYDESK_BACKUP_DATABASE_URL`: Neon's **direct** connection string (Connection details → turn off **Connection pooling**). `pg_dump` through the pooler can fail. Without it, `DATABASE_URL` is used.
   - `RELAYDESK_BACKUP_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.
   - For R2: `RELAYDESK_BACKUP_S3_ENDPOINT=https://<account id>.r2.cloudflarestorage.com` and `AWS_DEFAULT_REGION=auto`. For B2, its S3 endpoint. For AWS, leave the endpoint out and set the bucket's region.
   - `RELAYDESK_BACKUP_PING_URL`: a [healthchecks.io](https://healthchecks.io) check with a 1-day period and a few hours' grace. It is pinged after each good backup and at `<url>/fail` after a failed one, so you hear about it when backups fail **or** stop.
4. **Turn it on:** `COMPOSE_PROFILES=backup` in Dokploy (with Inngest: `COMPOSE_PROFILES=inngest,backup`), then deploy. Without Dokploy, `docker compose --profile backup up -d --build`.
5. **Check:** `docker compose exec backup cat /backups/last.json` shows `"ok":true`, a `bytes` count and the `uploaded` key; the object is in the bucket; the ping check is green. Then do a [restore drill](#b-from-a-daily-dump).

Take one now (before a risky migration, say): `docker compose exec backup backup.sh once`.

### Restore

**Restore into a scratch database first, look, then into production.** Both ways below let you check before anything changes for customers.

#### A. Neon point-in-time (within the restore window)

1. In the Neon console, open the project and restore the production branch to a time just before the problem. Restoring to a new branch first lets you look before you switch.
2. If you restored to a new branch, point `DATABASE_URL` at it and redeploy.
3. Sign in and check the newest tickets are there.

#### B. From a daily dump

`scripts/restore.sh` loads a dump (a file on the volume or an `s3://` copy) with `pg_restore --clean --if-exists --single-transaction`, so a restore either lands whole or changes nothing. Then it prints row counts and the newest ticket and message times to compare.

1. **Pick the dump:** `docker compose exec backup ls -l /backups` for the local ones; the bucket holds older ones.
2. **Scratch database:** a new Neon branch or database (or any Postgres you can reach). Copy its connection string.
3. **Restore into it:**
   ```bash
   docker compose run --rm backup restore.sh /backups/relaydesk-<time>.dump '<scratch url>'
   docker compose run --rm backup restore.sh s3://<bucket>/relaydesk/relaydesk-<time>.dump '<scratch url>'
   ```
4. **Compare** the printed counts and newest times with what you expect. To look around in the app: point a local checkout at it, `DATABASE_URL='<scratch url>' npm run dev`, and sign in.
5. **Into production,** when that's right: stop writes (`docker compose stop relaydesk`), then the same command with the production URL and `RESTORE_INTO_PRODUCTION=yes` (`docker compose run --rm -e RESTORE_INTO_PRODUCTION=yes backup restore.sh …`). Without that variable, `restore.sh` refuses any target that is the backup's own database, pooled or direct host alike. Start the app and run the [health check](#health-check).

Anything written after the dump was taken is not in it, so when Neon's window (A) still reaches the time you need, use A.

#### Drill log

Restore a dump into scratch once a quarter and after changing anything in `backup/` or `scripts/backup.sh`, and add a line here.

| Date | What | Result |
| --- | --- | --- |
| 2026-12-07 | Local test of the service (Postgres 18 containers, S3 emulator): backup → `s3://` copy → restore into scratch → app signed in against it | Counts matched (2 businesses, 3 tickets, 7 messages); restoring again over the same scratch DB worked. **Not yet done against production Neon and the real bucket.** |

### Moving from SQLite

Before Postgres, data lived in `/data/relaydesk.db` in the `relaydesk-data` volume. To move it:

1. Create a Neon project and copy its pooled connection string.
2. Stop the old app so nothing is written during the copy: `docker compose stop relaydesk`.
3. Copy the database file off the server: `docker compose cp relaydesk:/data/relaydesk.db ./relaydesk.db` (with Dokploy, run it in the app's compose directory on the VPS, then `scp` the file down).
4. From a checkout of this repo: `DATABASE_URL='<neon url>' npx tsx scripts/sqlite-to-postgres.ts ./relaydesk.db` prints the row counts. Add `--yes` to copy. It replaces everything in that database and checks every table's count afterwards.
5. Set `DATABASE_URL` in Dokploy's Environment tab and deploy.
6. Run the [health check](#health-check) and sign in. Keep `relaydesk.db` until you're sure nothing is missing.

## After an incident

Write a short postmortem in the PR that fixes it:

- **What happened:** who was affected, and for how long.
- **Timeline:** detected, mitigated, resolved.
- **Root cause.**
- **Fix:** the PR.
- **What stops it happening again:** a test, an eval row, or an alert. Turn the failing case into a regression check. That's how "I need a human" became a row in both evals.
