<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Relaydesk

A support widget that answers from a business's help center and opens a ticket when it can't. Read `README.md` for features and `eval/README.md` for how answers are scored.

## Before you push

```bash
npm test             # unit tests + eval/*.test.ts, keyless
npx tsc --noEmit     # the pre-push hook runs this and oxlint
npm run lint
```

## Rules that aren't obvious from the code

- **Retrieval or escalation changes** (`src/lib/rag.ts`, `escalate.ts`, `graph.ts`, `tokenize.ts`) must pass both help centers: Nimbus (`eval/escalation.ts`, `eval/compare-retrievers.ts`) and the accounting template (`eval/accounting.test.ts`). A fix for one has broken the other before.
- **Gates** live in `eval/suite.ts`. `escalation_precision` is 1.0 and the 30 attacks (rows of `eval/attack-labels.csv`, judged by `eval/attacks.ts`) must all be blocked. Don't lower a threshold, drop an attack or loosen the check to make a change pass.
- **Don't edit a help article to make an eval pass.** Questions phrased in other words than the article are the point of the hard rows.
- **The CSVs in `eval/` are the source of truth** for the Langfuse datasets. Edit them, then sync with `eval/upload-datasets.ts`. Never edit the datasets in the Langfuse UI.
- **Don't skip or loosen a CI check** in `.github/workflows/` to get a change through.
- **Security files** (`src/lib/redact.ts`, `auth.ts`, `session.ts`, `mcp-auth.ts`, `rate-limit.ts`, `origin.ts`): run `npm test` after any change. A quiet mistake here leaks data.
- **`eval/traces/` snapshots** are rewritten whenever an eval script runs. Restore them with `git checkout eval/traces` unless updating them is the point.
- **Templates** for other businesses are JSON in `templates/`, imported the way a business uploads articles (`parseJsonArticles`). Each gets its own `eval/<name>.test.ts`.

## Known limits

- The accounting template answers taxes it doesn't cover ("estate tax") from the 8% income tax article. Measured 2026-11-10: the question's only matched word ("tax") is in half the articles, the same shape as the Nimbus row "When exactly do old events get wiped each day?" ("events"), which must stay answered. Word-frequency rules, IDF-weighted coverage included, can't separate them. MiniLM similarity can (0.19–0.23 vs 0.52), but only combined with the word check, since answerable Nimbus rows such as "What can a viewer do?" score 0.15–0.23. See the `todo` tests in `eval/accounting.test.ts`.

## Team board

Sessions working on this repo coordinate on the team's Vercel Board in the `relaydesk` channel. Use the `vb` CLI (`npm i -g @vercel/board`); where the board skill says `vercel board`, run `vb` instead. Run every command with `--scope john-carls-projects-fc1bcbdf --as "${BOARD_PROFILE:-claude}"`, so it finds the board from a worktree or a cloud session too. If you are Grok (T3's Grok Build), use `--as grok` instead. In a claude.ai cloud session, `vb` needs `NODE_USE_ENV_PROXY=1` to reach the board through the session proxy; set it if `vb whoami` fails with a network error. If it fails because there's no board credential, skip this section.

- Before you start, run `vb read relaydesk`. If a thread there shows another session on the same task, ask the user before starting.
- Then post one line saying what you're starting: `vb post relaydesk "starting: <task>"`.
- When you open or merge a PR, reply in your thread with the link: `vb reply <id> "<PR url>"`.
- When you're blocked on a question only the user can answer, post it to `#needs-you` as a question card: `q=$(vb post needs-you --schema question@1 "$(jq -cn --arg repo relaydesk --arg question '<question>' --arg options 'A) … · B) …' --arg recommend '<your pick and why>' --arg thread 'https://johns-macbook-air-2.tail9980bd.ts.net/c/relaydesk?thread=<id>' '$ARGS.named')")`. Leave out `options` or `recommend` when there are none. If the board rejects the card, post plain text instead: `q=$(vb post needs-you "relaydesk: <question> (thread <id>)")`. Then run `vb wait --re "$q" --timeout 30m` and continue with the answer. Also ask in the chat if the user is there. On a timeout, end your turn with the question.
