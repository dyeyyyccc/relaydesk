import Link from "next/link";
import { redirect } from "next/navigation";
import { cardPadClass, PageHeader, pageClass, rowClass, secondaryButton, Section } from "@/components/admin";
import { currentStaff } from "@/lib/auth";
import { chatResults, getBusiness } from "@/lib/db";
import { gapGroups } from "@/lib/gap-report";
import { tokenize } from "@/lib/tokenize";

const DAYS = 30;

export default async function ResultsPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  const business = await getBusiness(staff.business_id);
  if (!business) redirect("/login");
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const results = await chatResults(business.id, since);
  const gaps = gapGroups(results.missed, tokenize(business.name));
  const answered = results.chats - results.ticketed;

  const answeredShare = results.chats ? answered / results.chats : 0;

  return (
    <main className={pageClass}>
      <PageHeader
        eyebrow={`${business.name} · Results`}
        title="Results"
        intro={`What the chat did for ${business.name} in the last ${DAYS} days.`}
      >
        <span className="rounded-lg border border-line bg-card px-3 py-2 text-sm font-medium">Last {DAYS} days</span>
      </PageHeader>

      <div className="mb-10 overflow-hidden rounded-xl border border-line bg-card">
        <dl className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            { label: "Chats", value: results.chats },
            {
              label: "Answered without a ticket",
              value: answered,
              note: results.chats ? `${Math.round(answeredShare * 100)}% of chats` : undefined,
            },
            { label: "Became tickets", value: results.ticketed, handedOn: true },
          ].map((stat) => (
            <div key={stat.label} className="px-6 py-6 sm:px-7">
              <dt className={stat.handedOn ? "text-sm text-copper" : "text-sm text-muted"}>{stat.label}</dt>
              <dd className="mt-1.5 font-display text-[3.5rem] leading-none tabular-nums tracking-[-0.04em]">{stat.value}</dd>
              {stat.note ? <dd className="mt-2.5 text-xs text-muted">{stat.note}</dd> : null}
            </div>
          ))}
        </dl>
        <div className="px-6 pb-5 sm:px-7">
          {results.chats ? (
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
              <span className="bg-forest" style={{ width: `${answeredShare * 100}%` }} />
              <span className="flex-1 bg-copper" />
            </div>
          ) : null}
          <p className="mt-3 text-xs leading-[1.6] text-muted">
            A chat counts as answered when it never became a ticket. That includes visitors who left without saying whether the answer helped.
          </p>
        </div>
      </div>

      <Section flush title="Articles the chat used most" description="The articles it cited in its answers.">
        {results.cited.length ? (
          <ol className="divide-y divide-line">
            {results.cited.map(({ title, uses }, i) => (
              <li key={title} className={rowClass}>
                <span className="w-5 shrink-0 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
                <span className="shrink-0 text-xs text-muted">
                  {uses} {uses === 1 ? "answer" : "answers"}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className={`${cardPadClass} text-muted`}>No cited answers yet.</p>
        )}
      </Section>

      <Section
        flush
        title="Questions it couldn't answer"
        description="Questions that became tickets more than once, grouped by the word they share. Each group is an article worth writing."
      >
        {gaps.length ? (
          <ul className="divide-y divide-line">
            {gaps.map((gap) => (
              <li key={gap.term} className="px-5 py-4">
                <div className="flex items-center justify-between gap-4">
                  <p className="font-medium">
                    {gap.term} <span className="font-normal text-muted">· {gap.questions.length} questions</span>
                  </p>
                  <Link href="/inbox/articles#new-article" className={`${secondaryButton} shrink-0`}>
                    Write an article
                  </Link>
                </div>
                <ul className="mt-2 space-y-1 text-muted">
                  {gap.questions.map((question, i) => (
                    // The same question can be asked twice, so the text alone is no key.
                    <li key={`${i}-${question}`}>{question}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <div className={cardPadClass}>
            <p className="text-muted">
              {results.ticketed
                ? "No question came up twice. The tickets are in the inbox."
                : "Nothing became a ticket."}
            </p>
            <p className="mt-3">
              <Link href="/inbox/articles#new-article" className="underline underline-offset-[3px]">
                Write an article
              </Link>
            </p>
          </div>
        )}
      </Section>
    </main>
  );
}
