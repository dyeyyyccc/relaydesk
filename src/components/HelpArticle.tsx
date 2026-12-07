import Link from "next/link";
import { OpenChatButton } from "@/components/OpenChatButton";
import { IconChevron } from "@/components/ui";
import type { Article } from "@/lib/articles";

/** One help article with its section's other articles. Shared by the Nimbus site and hosted help centers. */
export function HelpArticle({
  article,
  articles,
  base,
}: {
  article: Article;
  articles: Article[];
  /** Path the article links hang off, e.g. "/help" or "/h/acme". */
  base: string;
}) {
  const inSection = articles.filter((a) => a.category === article.category);
  const position = inSection.findIndex((a) => a.slug === article.slug);
  const previous = inSection[position - 1];
  const next = inSection[position + 1];

  return (
    <main className="mx-auto max-w-[70rem] px-6 pb-24 pt-10">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href={base} className="hover:text-ink">
          Help
        </Link>
        <span aria-hidden>/</span>
        <span>{article.category}</span>
      </nav>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[16.25rem_minmax(0,1fr)] lg:gap-16">
        <aside className="order-last rounded-xl border border-line bg-card px-3 pb-3 pt-4 lg:sticky lg:top-20 lg:order-none">
          <p className="px-3 pb-2 text-xs font-medium text-muted">
            {article.category} · {inSection.length} {inSection.length === 1 ? "article" : "articles"}
          </p>
          <ul className="space-y-0.5">
            {inSection.map((item) => (
              <li key={item.slug}>
                <Link
                  href={`${base}/${item.slug}`}
                  aria-current={item.slug === article.slug ? "page" : undefined}
                  className={
                    item.slug === article.slug
                      ? "block rounded-lg bg-forest-soft px-3 py-2 text-sm font-medium text-ink"
                      : "block rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-paper hover:text-ink"
                  }
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>

        <article className="max-w-[41.25rem]">
          <p className="text-xs font-medium text-muted">{article.category}</p>
          <h1 className="mt-2.5 font-display text-[2.75rem] leading-[1.04] sm:text-[3.5rem]">{article.title}</h1>
          <p className="mt-4 text-lg leading-[1.5] text-muted">{article.summary}</p>
          <div className="mt-8 space-y-[1.125rem] border-t border-line pt-8 text-[1.0625rem] leading-[1.7] text-ink">
            {article.body.split("\n\n").map((para) => (
              <p key={para.slice(0, 40)}>{para}</p>
            ))}
          </div>

          <section className="mt-12 flex flex-col gap-4 rounded-xl bg-panel px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg">Still stuck?</h2>
              <p className="mt-1 text-sm text-muted">
                The chat answers from these articles and opens a ticket when it can&apos;t.
              </p>
            </div>
            <OpenChatButton className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-forest px-4 py-2.5 text-sm font-medium text-paper transition hover:bg-forest-2 active:scale-[0.98]">
              Chat with support
              <IconChevron className="h-3.5 w-3.5" />
            </OpenChatButton>
          </section>

          {previous || next ? (
            <nav aria-label="More in this section" className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              {previous ? (
                <Link
                  href={`${base}/${previous.slug}`}
                  className="rounded-xl border border-line bg-card px-5 py-4 transition-colors hover:border-ink"
                >
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <IconChevron className="h-3 w-3 rotate-180" /> Previous
                  </span>
                  <span className="mt-1 block font-medium">{previous.title}</span>
                </Link>
              ) : (
                <span className="hidden sm:block" />
              )}
              {next ? (
                <Link
                  href={`${base}/${next.slug}`}
                  className="rounded-xl border border-line bg-card px-5 py-4 text-right transition-colors hover:border-ink"
                >
                  <span className="flex items-center justify-end gap-1 text-xs text-muted">
                    Next <IconChevron className="h-3 w-3" />
                  </span>
                  <span className="mt-1 block font-medium">{next.title}</span>
                </Link>
              ) : null}
            </nav>
          ) : null}
        </article>
      </div>
    </main>
  );
}
