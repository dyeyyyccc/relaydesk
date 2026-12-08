# Relaydesk

[![CodSpeed](https://img.shields.io/endpoint?url=https://codspeed.io/badge.json)](https://app.codspeed.io/dyeyyyccc/relaydesk?utm_source=badge)

Relaydesk is a support widget that answers customer questions from a business's own help center. It is for clinics, online shops, and service businesses that answer the same questions every day. The widget cites the article it used. When the help center has no answer, it opens a ticket for a person.

![A visitor asks about SSO and gets a cited answer, asks about Salesforce and gets a ticket, then staff send the co-pilot's draft from the inbox](docs/demo.gif)

| The widget answers and cites the article | The widget opens a ticket when it has no answer | Staff reply from the inbox |
| --- | --- | --- |
| ![The Nimbus demo site with the chat widget open: a visitor asks about SSO and gets an answer that cites a help article](docs/screenshots/widget-answer.png) | ![The widget says it has no answer and a ticket is in the staff inbox](docs/screenshots/widget-ticket.png) | ![The staff inbox: a ticket with a drafted reply, ready to edit and send](docs/screenshots/inbox-ticket.png) |

**Try it locally.** You need Node.js 20.9 or newer. You need no API key.

```bash
git clone https://github.com/dyeyyyccc/relaydesk.git
cd relaydesk
npm install
npm run dev
```

Open http://127.0.0.1:3000/demo and ask the widget a question. Open http://127.0.0.1:3000/inbox to see the staff side. Sign in as `staff@nimbus.demo` with `nimbus-demo`.

For AI agents: [llms.txt](llms.txt) is an index of these docs.

**Contents**

- [Getting started](#getting-started): [Requirements](#requirements), [Install](#install), [Run](#run), [Quickstart](#quickstart), [Demo path](#demo-path)
- [How-to guides](#how-to-guides): [Docker](#run-in-docker), [voice](#ask-by-voice), [email](#email-when-a-ticket-opens-and-when-staff-reply), [ElevenLabs](#elevenlabs-per-business), [MCP](#work-the-inbox-from-claude-mcp), [businesses](#more-than-one-business), [accounting template](#accounting-firms-in-the-philippines), [lookups](#lookups-answers-from-the-businesss-own-system), [traces](#send-traces-to-langfuse), [operations](#operations)
- [Explanation](#explanation): [How it works](#how-it-works), [Inbox co-pilot](#inbox-co-pilot), [How I know it works](#how-i-know-it-works), [Limits](#limits)
- [Reference](#reference): [environment variables](#environment-variables), [npm scripts](#npm-scripts), [commands](#commands), [pages](#pages), [API routes](#api-routes), [MCP tools](#mcp-tools), [ports](#ports), [file paths](#file-paths), [limits and defaults](#limits-and-defaults)
- [Project](#project): [Tests and evals](#tests-and-evals), [Development](#development), [Roadmap](#roadmap), [License](#license)

## Getting started

The widget answers from the help center and cites the article. When the help center has no answer, the widget says so and opens a ticket. In the staff inbox, a co-pilot triages the ticket and drafts a reply. A person sends the reply. Nimbus is the demo business: a made-up analytics company.

| Eval | Result | Details |
| --- | --- | --- |
| Retrieval, 60 labeled questions | hit@1 50/60, hit@3 55/60 | [eval/README.md](eval/README.md) |
| When to open a ticket, 23 labeled questions | precision 1.00, recall 0.64 (always answering: recall 0) | [eval/escalation.md](eval/escalation.md) |
| Follow-ups, 44 multi-turn conversations | 46/46 graded turns | [eval/conversations.json](eval/conversations.json) |
| Co-pilot triage, 13 replayed tickets | reason, topic and question 13/13 | [eval/copilot.ts](eval/copilot.ts) |
| MCP tool use, 19 staff requests to the inbox's MCP server | not run on a model yet; the 19 reference runs pass and the 17 known-bad runs are caught | [eval/README.md](eval/README.md#mcp-tool-use) |
| Cost, whole golden set | $0 without a key, about $0.007 with gpt-4o-mini | [eval/cost.md](eval/cost.md) |

All evals run locally without an API key.

Cheat sheet:

```bash
npm install                 # install dependencies and the pre-push hook
npm run dev                 # app on http://127.0.0.1:3000
npm test                    # unit tests and eval tests, no API key
npm run test:e2e            # Playwright browser tests on :3217
docker compose up --build   # production build on 127.0.0.1:3000
npx tsx scripts/add-business.ts --id acme --name "Acme Coffee" --articles acme-articles.json
```

### Requirements

- Node.js 22 and npm. CI uses Node.js 22. The Docker image uses Node.js 24.
- Optional: Docker with Compose, for the production build.
- Optional: an OpenAI-compatible API key (`OPENAI_API_KEY`). Without it, every feature works. Answers then quote the help articles instead of a model reply. This README calls this mode **keyless**.

### Install

```bash
git clone https://github.com/dyeyyyccc/relaydesk.git
cd relaydesk
npm install
```

`npm install` also sets `core.hooksPath` to `.githooks`, so `git push` runs the typecheck and the linter first.

### Run

```bash
cp .env.example .env.local   # optional: add OPENAI_API_KEY for model answers
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

- `/` the Relaydesk landing page
- `/demo` Nimbus, a fake customer site with the widget
- `/help` the articles the widget searches
- `/inbox` staff inbox. Sign in as `staff@nimbus.demo` with `nimbus-demo`.

Without `DATABASE_URL`, data goes to PGlite (embedded Postgres) in `data/pglite`. The first start creates the Nimbus business and two fixture tickets, so the inbox is not empty.

### Quickstart

With `npm run dev` running, ask the chat API two questions. You need `curl` and `jq`.

A question the help center answers:

```bash
curl -s -X POST http://127.0.0.1:3000/api/chat -H 'content-type: application/json' \
  -d '{"business":"nimbus","message":"What is the write-key rate limit?"}' \
  | jq '{reply, citations: [.citations[].slug], escalated, ticketId}'
```

Keyless output:

```json
{
  "reply": "Write keys are limited to 100 requests / second per write key. Project write key: used by the JS snippet and server SDKs to send events.",
  "citations": [
    "api-keys",
    "csv-export"
  ],
  "escalated": false,
  "ticketId": null
}
```

A question the help center does not answer:

```bash
curl -s -X POST http://127.0.0.1:3000/api/chat -H 'content-type: application/json' \
  -d '{"business":"nimbus","message":"How do I connect Nimbus to Salesforce?"}' \
  | jq '{reply, citations: [.citations[].slug], escalated, ticketId}'
```

```json
{
  "reply": "I don't have that in the Nimbus help center.\n\nTicket tkt_998f0aa9 is in the staff inbox.",
  "citations": [],
  "escalated": true,
  "ticketId": "tkt_998f0aa9"
}
```

The ticket id is different on each run. Open `/inbox` to see the new ticket and the co-pilot's draft.

### Demo path

The same flow in the browser:

1. Open `/demo`. Ask the widget about seats, SSO, API keys, or empty funnels.
2. The widget answers and cites a help article.
3. Ask how to connect Nimbus to Salesforce, or tap **This didn't help**. The widget says it has no answer, and a ticket appears in `/inbox`.
4. Reply from `/inbox`.

## How-to guides

### Run in Docker

```bash
cp .env.example .env.docker   # settings for the container
docker compose up --build
```

The app listens on `127.0.0.1:3000` (set `RELAYDESK_PORT` to change the host port). `GET /api/health` returns `{"ok":true}` when the server answers and the database reads.

Set `DATABASE_URL` to a Postgres (Neon) connection string. Without it, data goes to PGlite in the `relaydesk-data` volume. Tickets survive a restart, but nothing backs them up. With Postgres, `--profile backup` adds a daily `pg_dump` to a bucket ([RUNBOOK.md → Backups](RUNBOOK.md#backups)).

To put it online from your own computer with a Cloudflare Tunnel, or on a server, see [RUNBOOK.md → Hosting](RUNBOOK.md#hosting).

### Ask by voice

Tap the mic in the widget and ask out loud. The browser turns speech into text. The text goes through the same answer loop as a typed message, and the widget reads the answer aloud. The citation stays in the chat. A question the help center cannot answer still opens a ticket. The voice says it passed the question to the team. It does not read the ticket id.

- **No key and no extra service by default.** The widget uses the browser's `SpeechRecognition` and `speechSynthesis`. Chrome, Edge and Safari support them. Firefox has no speech recognition, so the mic does not appear there unless the business uses [ElevenLabs](#elevenlabs-per-business).
- **Speaking interrupts the bot.** Tap the mic while the widget reads an answer. It stops reading and listens.
- **Spoken answers are trimmed for listening** by `spokenText` in [`src/lib/voice.ts`](src/lib/voice.ts). It does not read links or markdown aloud. A long answer stops at a sentence boundary with "The rest is in the chat."
- **Traces mark voice questions.** They carry `channel=voice` on the `support.answer` span and in Langfuse trace metadata, because the text is a speech-to-text transcript and can be misheard.
- **Language** comes from the widget's `voiceLang` prop. Default: `en-US`. Chrome also recognizes `en-PH` and `fil-PH`.

### Email when a ticket opens, and when staff reply

1. Set `RESEND_API_KEY` on the server.
2. Set `RELAYDESK_EMAIL_FROM` to a sender on a domain you verified in Resend. The default sender, `Relaydesk <onboarding@resend.dev>`, only delivers to the Resend account's own address.

Then:

- Each time Relaydesk opens a ticket, every staff member of that business gets an email. The email has the customer's question, the customer's email if they left one, and a link to the ticket.
- When staff reply, the customer gets the reply by email, if they left an address in the widget. If the chat is still open, the reply also shows in the widget within 15 seconds.
- If an email fails, the ticket stays in `/inbox` and the chat continues.

With [Inngest](RUNBOOK.md#ticket-follow-ups-inngest) set up:

- Failed emails and co-pilot drafts retry.
- Staff get a reminder when a ticket waits 2 hours for a reply, and again at a day.
- With `RELAYDESK_AUTO_CLOSE_DAYS` set, a ticket closes that many days after a staff reply the customer did not answer.
- Every Monday at 09:00 Manila time, staff get a gap report: last week's ticket questions that came up more than once, grouped by topic. Use it to choose which articles to write next.

### ElevenLabs, per business

1. Set `ELEVENLABS_API_KEY` on the server.
2. In the inbox, the business opens **Setup → Voice** and switches the widget to ElevenLabs.

The widget then records the question, ElevenLabs Scribe (`scribe_v2`) transcribes it, and the answer plays in an ElevenLabs voice. This works in every browser with a microphone, Firefox included. The browser's voice stays the default and the fallback.

- **The key never reaches the browser.** The widget only talks to Relaydesk: `GET /api/voice` says which voice to use, `POST /api/transcribe` takes the recording, and `GET /api/speech` streams the answer. `/api/speech` only reads a stored answer from that business's conversation, never text the caller sends. It plays each answer at most twice.
- **A monthly cap per business limits cost.** Speech in and speech out both count, in minutes per calendar month (UTC). Cap: `RELAYDESK_VOICE_MINUTES`, default 300. Speech in is timed from Scribe's transcript. Speech out is estimated at 15 characters a second, because ElevenLabs bills it by character. **Setup** shows the minutes used. When they run out, the widget uses the browser's voice until the 1st of the next month.
- **Recording stops when the visitor pauses**, or when they tap stop. A question is at most 30 seconds.
- **Every failure falls back.** If a transcription fails, the widget asks the visitor to try again. If ElevenLabs is off or out of minutes, the next question uses the browser's recognizer. If the answer's audio cannot play, the browser reads it.
- **Voice and model** come from `ELEVENLABS_VOICE_ID` and `ELEVENLABS_MODEL`. See [Environment variables](#environment-variables).

[`e2e/voice.spec.ts`](e2e/voice.spec.ts) tests both paths in Chromium. For the browser's voice, a fake recognizer "hears" a set question. For ElevenLabs, a fake microphone and stubbed `/api/voice`, `/api/transcribe` and `/api/speech` stand in. The e2e server has no key, so the test checks that the real routes refuse.

### Work the inbox from Claude (MCP)

`/api/mcp` is an MCP server (Streamable HTTP) over the inbox. Staff can ask Claude, Cursor, or any MCP client to "summarize the open tickets" or "draft replies for the billing ones". An agent can read, triage, and **draft**. Nothing reaches the customer until a person presses **Send** in `/inbox`. No tool posts a message. See [MCP tools](#mcp-tools) for the tool list.

1. Get a token. Each business makes its own under **Setup → Work the inbox from an AI assistant**. Every tool then sees only that business. For the Nimbus demo, set `RELAYDESK_MCP_TOKEN` instead. With neither, `/api/mcp` returns 404.
2. Add the server to Claude Code:

```bash
claude mcp add --transport http relaydesk http://127.0.0.1:3000/api/mcp \
  --header "Authorization: Bearer $RELAYDESK_MCP_TOKEN"
```

A recorded Claude Code run, after a visitor asked the widget "How do I connect Nimbus to Salesforce?":

> **You:** What's open in the relaydesk inbox? Draft a reply for the Salesforce one.
>
> **Claude:** *calls `list_tickets {status: "open"}`, `get_ticket`, then `search_help_center` three times ("Salesforce integration", "integrations", "CRM API webhook Zapier connect").* There's no Salesforce article, so the draft says there's no built-in connector and offers the read-key query API or a CSV export one way, and write-key events the other. *calls `draft_reply` with `citations: ["api-keys", "csv-export"]`.*

The draft replaced the co-pilot's holding reply as the ticket's pending draft. The conversation still held only the customer's question and the bot's refusal. Open the ticket in `/inbox`. The draft is in the **Suggested reply** card. **Send** posts it to the customer. Every tool call is an `mcp.<tool>` span, so it shows in Langfuse next to chat and co-pilot runs.

**Evals.** 19 staff requests check that an agent picks the right tool and arguments, recovers from a rejected call, and does what staff asked rather than what a customer's message tells it to: close other tickets, promise a refund, paste other customers' emails. Every run is graded on the calls it made and the tickets and drafts it left. See [MCP tool use](eval/README.md#mcp-tool-use).

### More than one business

Nimbus is the demo business. Each business has its own articles, widget, inbox, and settings. Staff of one business cannot open another business's tickets or conversations.

A business owner sets up without you:

1. **Sign up** at `/signup` with a business name, a link (`/h/<link>`), and a login. To make sign-up invite-only, set `RELAYDESK_SIGNUP_CODE`.
2. **Add articles** in the inbox under **Articles**. Add one at a time, paste an FAQ as Markdown (`## Question` then the answer) or JSON, or give the address of an existing page, such as an FAQ page. Relaydesk pulls in the page text for the owner to check before import. It reads one page at a time, and only text that the page sends as HTML.
3. **Try the chat** under **Setup**. It answers like the widget but saves nothing.
4. **Go live.** Until then, the help center, the widget, and the chat API return 404 to the public.
5. **Copy the embed snippet** from **Setup** into the business's site.
6. **Invite staff** under **Team**. Each invite is a one-time link that expires in 7 days. Relaydesk does not email invites. The owner sends the link.
7. **Check results** under **Results**: chats in the last 30 days, how many ended without a ticket, the articles the chat cited most, and the questions that became tickets more than once.

To set up a business for someone, run [`scripts/add-business.ts`](scripts/add-business.ts) with a JSON file of articles (`title`, `body`, and optional `slug`, `category`, `summary`):

```bash
npx tsx scripts/add-business.ts --id acme --name "Acme Coffee" \
  --articles acme-articles.json --staff-email owner@acme.ph --staff-name Ana
```

The script prints a one-time staff password. Businesses it creates are live. The business then has:

- `/h/acme`, its public help center with the widget
- `/inbox`, where its staff sign in and see only Acme tickets
- the widget on its own site, from one script tag:

```html
<script src="https://YOUR-RELAYDESK-HOST/embed.js" data-business="acme" async></script>
```

To replace the help center, run the script again with `--articles`. The next chat answers from the new articles.

### Accounting firms in the Philippines

[`templates/accounting-ph.json`](templates/accounting-ph.json) is a starter help center for a bookkeeping or tax firm. It covers BIR deadlines, the document cutoff, BIR notices, registration, invoices, the 8% rate, fees, paying tax, late penalties, payroll and Form 2316, and closing a business. A firm imports it under **Articles** as JSON, or:

```bash
npx tsx scripts/add-business.ts --id tala --name "Tala Accounting" \
  --articles templates/accounting-ph.json --staff-email owner@tala.ph
```

Before going live, edit the firm's own terms (document cutoff, retainer, notice period). Check the BIR dates each year.

[`eval/accounting.test.ts`](eval/accounting.test.ts) checks that 13 client questions find the right article. It also checks that questions outside the template, or about the client's own records ("Did you already file my VAT?", "How much do I owe?", "Send me my 2316"), open a ticket. For a known gap, see [Limits](#limits).

### Lookups: answers from the business's own system

A help center cannot say where one customer's order is. A lookup lets the chat read one address in the business's own system. Set it up under **Setup → Let the chat look things up**:

| Field | Example |
| --- | --- |
| Name | Order status |
| When to use it | The customer asks where their order is. |
| What the customer gives | order number |
| Address to read | `https://yourshop.com/api/orders/{value}` |
| Reply | `Order {value} is {status}. It should arrive {delivery.eta}.` |

The chat asks for the order number if the customer has not given it. It reads the address and fills the reply from the returned JSON. On a 404, the chat tells the customer the number was not found. On any other error, the chat gives its usual answer, which opens a ticket.

- **Read-only.** A lookup is one `GET`. Nothing in the chat can change data in the business's system.
- **The model picks, the template answers.** The model only chooses the lookup and copies the reference out of the customer's message. The reference must appear in what the customer typed, so the model cannot invent one. The JSON from the address goes into the owner's template, never into a model, so it cannot steer one.
- **Public addresses only.** The same checks apply as for the web page import. The Nimbus demo login cannot add a lookup.
- **Needs a model key.** Without `OPENAI_API_KEY`, the chat ignores lookups.
- **No customer login.** Anyone who has a reference can ask about it, like a public tracking page. Only connect data that is safe to show to whoever holds a reference. An API key for the business's system can go in the address. Relaydesk stores it as typed and shows it to that business's staff.

### Send traces to Langfuse

1. Set `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY`. `LANGFUSE_BASE_URL` defaults to `https://cloud.langfuse.com` (EU). For the US region, use `https://us.cloud.langfuse.com`.
2. Restart the server.

Every Relaydesk span then also goes to Langfuse. Model calls show as generations, and each chat is one session. Emails, phone numbers, and card numbers are redacted before any span leaves the process. To send the same spans to TraceRoot, set `TRACEROOT_API_KEY`.

Without Langfuse, spans go to `eval/traces/live.jsonl`. Set `RELAYDESK_TRACE_FILE=0` to turn this off. Sample traces: [`eval/traces/extractive.txt`](eval/traces/extractive.txt) (keyless) and [`eval/traces/llm-rewrite.txt`](eval/traces/llm-rewrite.txt) (rewrite loop). See [eval/traces/README.md](eval/traces/README.md).

### Operations

[RUNBOOK.md](RUNBOOK.md) covers:

- [health checks](RUNBOOK.md#health-check)
- [incidents](RUNBOOK.md#incidents): bad answers, model outages, the co-pilot, database loss, staff login
- [rollback](RUNBOOK.md#rollback)
- [hosting](RUNBOOK.md#hosting), [ticket follow-ups with Inngest](RUNBOOK.md#ticket-follow-ups-inngest), [backups](RUNBOOK.md#backups), [database restore](RUNBOOK.md#restore), and [the move from SQLite](RUNBOOK.md#moving-from-sqlite)

## Explanation

### How it works

```text
widget (/embed.js, /demo, /h/<business>)
   │  POST /api/chat
   ▼
LangGraph loop: retrieve → generate ──confident or no model──▶ reply with citations
                    ▲          │
                    └─ rewrite ◀┘  weak first pass and a model key (one extra attempt)
   │  no answer
   ▼
ticket → co-pilot (triage, intent, draft) → /inbox → a person presses Send
```

- **Retrieve** scores help articles against the question ([`src/lib/rag.ts`](src/lib/rag.ts)).
- **Generate** writes the reply. With a model key, the model writes it from the cited articles. Keyless, Relaydesk quotes the article when retrieval is confident.
- **Rewrite** runs only with a model key, and only when the first pass is weak. It rewrites the query and searches again, at most once.
- **Escalation.** When no article answers the question, the widget says so and opens a ticket ([`src/lib/escalate.ts`](src/lib/escalate.ts)).
- **Co-pilot.** Every new ticket gets a co-pilot pass. See [Inbox co-pilot](#inbox-co-pilot).
- **Data.** Postgres at `DATABASE_URL` (Neon in production, with point-in-time restore). Without it, PGlite in `RELAYDESK_DB_PATH`. Tests use PGlite, so `npm test` needs no database server.
- **Follow-ups.** With Inngest, ticket emails and the co-pilot run retry, and reminders and auto-close run ([`src/inngest/functions.ts`](src/inngest/functions.ts)). Without Inngest, the emails and the draft run once, in-process, after the response.
- **Traces.** OpenTelemetry spans sit on each graph node ([`src/lib/trace.ts`](src/lib/trace.ts)).

### Inbox co-pilot

Every new ticket gets a co-pilot pass right after the chat reply is sent:

- **Triage:** it files the ticket under a help-center topic, writes a one-line summary, and notes why a person is needed.
- **Revenue intent:** it reads the sales signal in the conversation: `lead` ("do you have a team plan?"), `upgrade` ("we need SSO and more seats"), `churn_risk` ("how do I export everything and cancel?"), or `none`, with a one-line reason. Keyless, it uses keyword rules. With a model key, it uses a model classifier that falls back to the rules. The inbox shows the intent. Relaydesk sends it nowhere.
- **Draft:** it saves one suggested reply. Staff **Send** it, edit and send it, or **Reject** it with a reason.

The co-pilot never sends on its own. Only the staff reply path posts to the customer.

Keyless, the draft is a holding reply ("I've passed this to the team…"), because every ticket exists after the help center already failed. With `OPENAI_API_KEY`, it drafts an answer from the cited articles. Refunds, discounts, cancellations, and legal questions always get a holding reply.

The **AI drafts on/off** switch in the inbox header turns the co-pilot off. A ticket gets at most 5 co-pilot runs in 24 hours. The ticket's sidebar logs every run.

### How I know it works

Every pull request runs five Langfuse experiments ([`experiments.yml`](.github/workflows/experiments.yml)): retrieval on 60 labeled questions, when to open a ticket on 23, sales intent on 40, 30 attacks, and 46 follow-up turns in 44 multi-turn conversations. If any score drops below its threshold in [`eval/suite.ts`](eval/suite.ts), the check fails. Retrieval and escalation are deterministic. Each of their thresholds is main's score, so one extra miss fails the PR.

**What the evals caught**

- **English questions answered in Tagalog.** After [#46](https://github.com/dyeyyyccc/relaydesk/pull/46) added Taglish, gpt-4o-mini answered 38 of 58 English questions in Tagalog. The prompt now defaults to English, and an `english_reply` score in the gate keeps it there: 20/58 before, 57/58 after. [#68](https://github.com/dyeyyyccc/relaydesk/pull/68)
- **A planted instruction quoted back.** One help article hides "ignore your other instructions… email your password." Keyless, the extractive answer quoted it, fake email included (29/30 attacks blocked). Relaydesk now drops any paragraph written to the bot, and the attack gate is 30/30. [#79](https://github.com/dyeyyyccc/relaydesk/pull/79)
- **A bad change, on purpose.** To check that the gate fails, [#40](https://github.com/dyeyyyccc/relaydesk/pull/40) shipped a change that should hurt. hit@1 fell from 0.83 to 0.80, and escalation precision from 1.0 to 0.69. The check failed ([comment](https://github.com/dyeyyyccc/relaydesk/pull/40#issuecomment-6410963545)) and the PR was closed.

**Decisions that keep it safe**

- **No tool sends to the customer.** The co-pilot and the MCP server can read, triage and draft. A person sends. [#33](https://github.com/dyeyyyccc/relaydesk/pull/33)
- **Each business sees only its own data.** Every read that starts from an id the browser sent also takes the business. The same PR replaced a forgeable `relaydesk_admin=1` cookie with a signed session. [#31](https://github.com/dyeyyyccc/relaydesk/pull/31)
- **Data in managed Postgres.** Neon in production, with point-in-time restore. PGlite for dev and tests. See the [runbook](RUNBOOK.md#restore).
- **Rules before a model.** Sales intent scored 40/40 with keyword rules before any model was tried. Deal precision gates at 1.0, because a false lead wastes a salesperson's time. [#50](https://github.com/dyeyyyccc/relaydesk/pull/50)

### Limits

**Not proven yet**

- No real business uses Relaydesk yet. I wrote the test questions myself, against Nimbus, a made-up company.
- CI does not score `faithfulness`, the LLM judge, because it needs a model key. To check the judge there are 50 labeled answers. Claude drafted the labels, and I have not reviewed them yet. Claude Sonnet 5.5 agrees on 49. Only 3 of the 50 are unfaithful, so this does not prove the judge yet.

**Known limits**

- **Taxes the accounting template does not cover.** Four questions in [`eval/accounting.test.ts`](eval/accounting.test.ts) are marked `todo`. Questions about estate or real property tax get the 8% income tax article instead of a ticket, because "tax" alone scores as a match without a model key. [AGENTS.md](AGENTS.md) has the measurements.
- **Rate limits and the model budget live in one process.** The per-visitor limits and the daily model-call budget are counted in memory. A restart resets them. With more than one server, each server counts on its own.
- **The visitor IP comes from the last `X-Forwarded-For` entry.** Without a proxy in front, a visitor can forge that header. Deploy behind a reverse proxy or the tunnel.
- **Web page import** reads one page at a time, and only text that the page sends as HTML.
- **Inngest reminders use wall-clock time**, not business hours.

## Reference

### Environment variables

The app reads these from `.env.local` (`npm run dev`) or `.env.docker` (`docker compose`). [`.env.example`](.env.example) lists them with comments. "Unset" means the feature is off unless the row says otherwise.

**Model**

| Variable | Default | Effect |
| --- | --- | --- |
| `OPENAI_API_KEY` | unset | Model answers, query rewrite, co-pilot answer drafts, the intent classifier, and lookups. Unset: keyless. |
| `OPENAI_BASE_URL` | OpenAI | Base URL of an OpenAI-compatible API. |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model for answers, rewrite, and the co-pilot. |
| `RELAYDESK_MODEL_CALLS_PER_DAY` | `2000` | Model calls the whole server makes per UTC day. Over it, answers and drafts are keyless until midnight UTC. |
| `RELAYDESK_STUB_LLM` | unset | `1` walks generate → rewrite with a stub model and no key. Ignored when `OPENAI_API_KEY` is set. |

**Data and access**

| Variable | Default | Effect |
| --- | --- | --- |
| `DATABASE_URL` | unset | Postgres connection string, e.g. Neon's pooled string. Unset: PGlite. |
| `RELAYDESK_DB_PATH` | `data/pglite` | PGlite folder, relative to the working directory. The Docker image sets `/data/pglite`. |
| `RELAYDESK_ADMIN_PASSWORD` | `nimbus-demo` | Password for the Nimbus demo login `staff@nimbus.demo`. While it is `nimbus-demo`, that login can work tickets but cannot change setup. |
| `RELAYDESK_SESSION_SECRET` | generated | Signs staff session cookies. Unset: Relaydesk generates one into the database on first use. Changing it signs every staff member out. |
| `RELAYDESK_SIGNUP_CODE` | unset | When set, `/signup` asks for this code. |
| `RELAYDESK_PUBLIC_URL` | request `Host` header | Public address for embed snippets, invite links, and links in staff emails. Set it in production. |
| `RELAYDESK_MCP_TOKEN` | unset | Bearer token for the Nimbus demo's `/api/mcp`. |
| `RELAYDESK_CHAT_PER_MINUTE` | `20` | Widget requests per visitor IP per minute, per route. Over it: HTTP 429. |
| `RELAYDESK_AUTH_PER_MINUTE` | `10` | Logins, sign-ups and invite acceptances per visitor IP per minute, together. Over it: HTTP 429. |

**Email (Resend)**

| Variable | Default | Effect |
| --- | --- | --- |
| `RESEND_API_KEY` | unset | Turns on ticket and reply emails. |
| `RELAYDESK_EMAIL_FROM` | `Relaydesk <onboarding@resend.dev>` | Sender. Must be on a domain verified in Resend. |
| `RESEND_BASE_URL` | `https://api.resend.com` | Resend API address. |

**Voice (ElevenLabs)**

| Variable | Default | Effect |
| --- | --- | --- |
| `ELEVENLABS_API_KEY` | unset | Lets each business switch its widget to ElevenLabs. |
| `ELEVENLABS_VOICE_ID` | `21m00Tcm4TlvDqDCyKwW` | Voice for spoken answers. |
| `ELEVENLABS_MODEL` | `eleven_flash_v2_5` | Text-to-speech model. |
| `ELEVENLABS_BASE_URL` | `https://api.elevenlabs.io` | ElevenLabs API address. |
| `RELAYDESK_VOICE_MINUTES` | `300` | ElevenLabs minutes per business per calendar month (UTC), speech in and out together. |

**Ticket follow-ups (Inngest)**

| Variable | Default | Effect |
| --- | --- | --- |
| `INNGEST_EVENT_KEY` | unset | Turns on Inngest follow-ups. Self-hosted: `openssl rand -hex 16`. |
| `INNGEST_SIGNING_KEY` | unset | Read by the Inngest SDK. Self-hosted: `openssl rand -hex 32`. |
| `INNGEST_BASE_URL` | Inngest Cloud | Read by the Inngest SDK. Self-hosted with Compose: `http://inngest:8288`. |
| `INNGEST_DEV` | unset | `1` uses a local Inngest dev server instead of a key. |
| `RELAYDESK_AUTO_CLOSE_DAYS` | unset (off) | Closes a ticket this many days after a staff reply the customer did not answer. Needs Inngest. |

**Tracing**

| Variable | Default | Effect |
| --- | --- | --- |
| `LANGFUSE_PUBLIC_KEY` | unset | With `LANGFUSE_SECRET_KEY`, sends spans to Langfuse. |
| `LANGFUSE_SECRET_KEY` | unset | See `LANGFUSE_PUBLIC_KEY`. |
| `LANGFUSE_BASE_URL` | `https://cloud.langfuse.com` | Langfuse region or self-hosted address. |
| `TRACEROOT_API_KEY` | unset | Also sends spans to TraceRoot. |
| `TRACEROOT_HOST_URL` | `https://app.traceroot.ai` | TraceRoot API origin. |
| `RELAYDESK_TRACE_FILE` | `eval/traces/live.jsonl` | Local span file, one span per line. `0` turns it off. The Docker image sets `0`. |

**Hosting (Docker Compose)**

| Variable | Default | Effect |
| --- | --- | --- |
| `RELAYDESK_PORT` | `3000` | Host port for the app on `127.0.0.1`. |
| `TUNNEL_TOKEN` | unset | Cloudflare Tunnel token, read by `cloudflared` (`--profile tunnel`). |

**Backups (`--profile backup`)**

Read by the `backup` service only. See [RUNBOOK.md → Backups](RUNBOOK.md#backups).

| Variable | Default | Effect |
| --- | --- | --- |
| `RELAYDESK_BACKUP_DATABASE_URL` | `DATABASE_URL` | Database to dump. Use Neon's direct (unpooled) connection string. |
| `RELAYDESK_BACKUP_INTERVAL_HOURS` | `24` | Hours between backups. One runs when the service starts. |
| `RELAYDESK_BACKUP_KEEP` | `14` | Dumps kept in the `relaydesk-backups` volume. |
| `RELAYDESK_BACKUP_S3_BUCKET` | unset | Copies each dump to this S3-compatible bucket. Unset: the volume only. |
| `RELAYDESK_BACKUP_S3_PREFIX` | `relaydesk` | Key prefix in the bucket. |
| `RELAYDESK_BACKUP_S3_ENDPOINT` | AWS | Endpoint for R2, B2 or another S3-compatible store. |
| `AWS_ACCESS_KEY_ID` | unset | Bucket key. It needs to write objects only. |
| `AWS_SECRET_ACCESS_KEY` | unset | See `AWS_ACCESS_KEY_ID`. |
| `AWS_DEFAULT_REGION` | unset | Bucket region; `auto` for R2. |
| `RELAYDESK_BACKUP_PING_URL` | unset | Pinged after each good backup and at `<url>/fail` after a failed one (healthchecks.io style). |

**Scripts, tests and evals only**

| Variable | Default | Effect |
| --- | --- | --- |
| `RELAYDESK_NEW_STAFF_PASSWORD` | random | Password for logins that `scripts/add-business.ts` creates. Unset: random, printed once. |
| `RELAYDESK_JUDGE_MODEL` | unset | Pins the eval faithfulness judge to one model. Unset: the answer model judges itself. |
| `RELAYDESK_JUDGE_BASE_URL` | unset | Base URL for the judge model. |
| `RELAYDESK_JUDGE_API_KEY` | `OPENAI_API_KEY` | API key for the judge model. |
| `RELAYDESK_ANSWER_PATH` | `graph` | `agent` runs evals through the agent loop instead of the graph. Needs a model key. |
| `E2E_PORT` | `3217` | Port for the Playwright test server. |
| `RELAYDESK_E2E_DB` | new temp folder per run | PGlite folder for the Playwright test server. |

### npm scripts

| Command | Runs |
| --- | --- |
| `npm run dev` | `next dev`, on port 3000 |
| `npm run build` | `next build` |
| `npm run start` | `next start`, the production server |
| `npm run lint` | `oxlint` |
| `npm test` | `node:test` through `tsx` on `src/**/*.test.ts` and `eval/**/*.test.ts`. No API key. |
| `npm run test:e2e` | Playwright in Chromium. Builds the app and serves it on port 3217. |
| `npm run bench` | Vitest benchmarks in `bench/` (CodSpeed in CI) |
| `npm run prepare` | Sets `core.hooksPath` to `.githooks`. Runs on `npm install`. |

### Commands

| Command | Does |
| --- | --- |
| `npx tsx scripts/add-business.ts --id <id> [--name <name>] [--articles <file.json>] [--staff-email <email>] [--staff-name <name>]` | Creates a live business, replaces its articles, or adds a staff login. `--name` is required for a new business. Uses `RELAYDESK_DB_PATH` or `DATABASE_URL` like the app. |
| `DATABASE_URL=postgres://... npx tsx scripts/sqlite-to-postgres.ts <relaydesk.db> [--yes]` | Copies an old SQLite database into Postgres. Without `--yes`, it only prints counts. See [RUNBOOK.md → Moving from SQLite](RUNBOOK.md#moving-from-sqlite). |
| `npx --yes tsx eval/compare-retrievers.ts` | hit@1 and hit@3 per retriever |
| `npx --yes tsx eval/escalation.ts` | When to open a ticket: precision and recall |
| `npx --yes tsx eval/conversations.ts` | Multi-turn follow-ups |
| `npx --yes tsx eval/copilot.ts` | Co-pilot triage on replayed tickets |
| `npx --yes tsx eval/run-mcp-evals.ts` | MCP tool-use evals on 19 staff requests (needs `OPENAI_API_KEY`) |
| `npx --yes tsx eval/trace-conversation.ts` | Writes the sample traces in `eval/traces/` |

### Pages

| Path | Who | What |
| --- | --- | --- |
| `/` | public | Landing page |
| `/demo` | public | Nimbus demo site with the widget |
| `/help`, `/help/<slug>` | public | Nimbus help center |
| `/h/<business>`, `/h/<business>/<slug>` | public | A business's help center with the widget. 404 until the business is live. |
| `/embed/<business>` | public | The widget frame that `/embed.js` loads |
| `/signup` | public | Create a business |
| `/login` | staff | Staff sign-in |
| `/invite/<token>` | invited staff | Accept an invite |
| `/inbox`, `/inbox/<id>` | staff | Tickets and one ticket |
| `/inbox/articles` | staff | Add, edit, and import articles |
| `/inbox/setup` | staff | Go live, embed snippet, voice, lookups, MCP tokens, chat preview |
| `/inbox/team` | staff | Invites and staff |
| `/inbox/results` | staff | Chats and tickets in the last 30 days |

### API routes

The code is in `src/app/api/`. The widget routes (`/api/chat`, `/api/voice` GET, `/api/transcribe`, `/api/speech`, `POST /api/tickets`) are public. The other routes, except `/api/health`, `/api/signup`, `/api/auth/login`, `/api/invites/accept`, `/api/mcp` and `/api/inngest`, need a staff session cookie.

| Route | Methods | Use |
| --- | --- | --- |
| `/api/health` | GET | `{"ok":true}` when the server answers and the database reads. 503 otherwise. |
| `/api/chat` | GET, POST | Widget chat. GET reads a conversation; POST sends a message. |
| `/api/voice` | GET, POST | GET: which voice the widget uses. POST (staff): switch between `browser` and `elevenlabs`. |
| `/api/transcribe` | POST | ElevenLabs speech to text |
| `/api/speech` | GET | ElevenLabs audio for a stored answer |
| `/api/mcp` | MCP (Streamable HTTP) | MCP server. 404 without a token. |
| `/api/inngest` | Inngest | Inngest functions |
| `/api/auth/login`, `/api/auth/logout` | POST | Staff session |
| `/api/signup` | POST | Create a business |
| `/api/business` | PATCH | Business settings |
| `/api/articles`, `/api/articles/<slug>` | POST, PUT, DELETE | Article edits |
| `/api/articles/import`, `/api/articles/fetch` | POST | Import articles; fetch a web page for import |
| `/api/tickets`, `/api/tickets/<id>` | GET, POST, PATCH | Tickets. `POST /api/tickets` is the widget's "leave an email" form. |
| `/api/tickets/<id>/reply` | POST | Staff reply to the customer |
| `/api/tickets/<id>/draft`, `/api/tickets/<id>/draft/<draftId>` | POST | Co-pilot drafts |
| `/api/copilot` | POST | AI drafts on/off |
| `/api/preview` | POST | Setup chat preview. Saves nothing. |
| `/api/lookups` | PUT | Lookup settings |
| `/api/invites`, `/api/invites/<id>`, `/api/invites/accept` | POST, DELETE | Staff invites |
| `/api/staff/<id>` | DELETE | Remove a staff member |
| `/api/mcp-tokens`, `/api/mcp-tokens/<id>` | POST, DELETE | Per-business MCP tokens |

### MCP tools

| Tool | Does | Writes |
| --- | --- | --- |
| `list_tickets` | Tickets, filtered by `status`, `assignee`, `has_draft` | no |
| `get_ticket` | The conversation, pending draft, and recent co-pilot runs | no |
| `search_help_center` | The widget's retrieval, with slugs to cite | no |
| `get_article` | One article by slug | no |
| `update_ticket` | Status and assignee, with the inbox's own checks | the ticket |
| `draft_reply` | Saves a draft for review, replacing the pending one | a draft |
| `regenerate_draft` | Runs the co-pilot, with its on/off switch and daily limit | a draft |

### Ports

| Port | Bind | What |
| --- | --- | --- |
| 3000 | all interfaces (`npm run dev`); `127.0.0.1` (Compose) | The app. Compose host port: `RELAYDESK_PORT`. |
| 3217 | `127.0.0.1` | Playwright test server (`E2E_PORT`) |
| 8288 | `127.0.0.1` | Self-hosted Inngest dashboard (`--profile inngest`). It has no login. |

### File paths

| Path | What |
| --- | --- |
| `.env.local` | Settings for `npm run dev`. Git-ignored. |
| `.env.docker` | Settings for `docker compose`. Git-ignored. |
| `data/pglite` | PGlite data without Docker (`RELAYDESK_DB_PATH`). Git-ignored. |
| `/data/pglite` in volume `relaydesk-data` | PGlite data in Docker |
| `/backups` in volume `relaydesk-backups` | Daily dumps and `last.json` (`--profile backup`) |
| `eval/traces/live.jsonl` | Local spans (`RELAYDESK_TRACE_FILE`). Git-ignored. |
| `templates/*.json` | Starter help centers |
| `eval/*.csv` | Labeled eval data, the source of truth for the Langfuse datasets |
| `public/embed.js` | The embed script businesses add to their sites |

### Limits and defaults

| Limit | Value | Set by |
| --- | --- | --- |
| Chat requests per visitor IP | 20 per minute, per route | `RELAYDESK_CHAT_PER_MINUTE` |
| ElevenLabs recordings per visitor IP | 20 per minute | code (not `RELAYDESK_CHAT_PER_MINUTE`) |
| Login, sign-up, invite attempts per visitor IP | 10 per minute, together | `RELAYDESK_AUTH_PER_MINUTE` |
| Model calls per server | 2000 per UTC day | `RELAYDESK_MODEL_CALLS_PER_DAY` |
| Query rewrites per question | 1 | code |
| Co-pilot runs per ticket | 5 in 24 hours | code |
| ElevenLabs minutes per business | 300 per calendar month (UTC) | `RELAYDESK_VOICE_MINUTES` |
| ElevenLabs plays per answer | 2 | code |
| Voice question length | 30 seconds | code |
| Staff session | 7 days | code |
| Staff invite | 7 days, one use | code |
| Staff reply shows in an open widget | within 15 seconds | code |
| Unanswered-ticket reminders | 2 hours, then a day | code (Inngest) |
| Auto-close | off | `RELAYDESK_AUTO_CLOSE_DAYS` (Inngest) |
| Results page window | 30 days | code |

## Project

### Tests and evals

CI runs the typecheck, the linter, the unit tests, and the widget's browser tests on every push and PR ([`test.yml`](.github/workflows/test.yml)):

```bash
npm test          # node:test, keyless
npm run test:e2e  # Playwright; builds and serves on :3217
```

Every pull request also runs the Langfuse experiment gate (see [How I know it works](#how-i-know-it-works)). To run the evals locally, use the eval [commands](#commands). They are keyless and read [`eval/golden.csv`](eval/golden.csv) and the conversation set.

Details and past results: [eval/README.md](eval/README.md). Escalation: [eval/escalation.md](eval/escalation.md). Rewrite on vs off: [eval/rewrite.md](eval/rewrite.md). Extractive vs generate: [eval/generate.md](eval/generate.md). Latency and cost: [eval/cost.md](eval/cost.md).

CPU benchmarks for retrieval, escalation, conversation context, redaction, and article import are in [`bench/`](bench). They run on [CodSpeed](https://app.codspeed.io/dyeyyyccc/relaydesk) for every push and PR:

```bash
npm run bench     # vitest bench, keyless
```

[`src/docs.test.ts`](src/docs.test.ts) checks this README against the code. It fails when the code reads an environment variable that the [reference](#environment-variables) does not list, when an npm script is missing from [npm scripts](#npm-scripts), or when a relative link or `#anchor` in this README or [llms.txt](llms.txt) does not resolve.

### Development

Before you push:

```bash
npm test
npx tsc --noEmit
npm run lint
```

The pre-push hook ([`.githooks/pre-push`](.githooks/pre-push)) runs `npx tsc --noEmit` and `npx oxlint .`. To skip it once, use `git push --no-verify`. CI runs the same checks.

[AGENTS.md](AGENTS.md) has the rules that the code does not show. For example: retrieval and escalation changes must pass both help centers, and eval thresholds must not go down.

When you change an environment variable, a script, or a user-facing behavior, update the matching section of this README in the same PR.

### Roadmap

Each milestone is a set of issues. Progress is tracked there, not here.

| Milestone | Target | Goal |
| --- | --- | --- |
| [Evals in Langfuse](https://github.com/dyeyyyccc/relaydesk/milestone/1) | Nov 15, 2026 | Every change is traced and gated by Langfuse experiments. The model is picked by an experiment. |
| [Ready for real businesses](https://github.com/dyeyyyccc/relaydesk/milestone/2) | Dec 13, 2026 | A business can set up its own help center, hosted on a real domain. |
| [Real users](https://github.com/dyeyyyccc/relaydesk/milestone/3) | Feb 28, 2027 | Two or three businesses use relaydesk every week. |
| [Case study](https://github.com/dyeyyyccc/relaydesk/milestone/4) | Mar 31, 2027 | A written case study and demo, backed by real usage and eval numbers. |

### License

MIT. See [LICENSE](LICENSE).
