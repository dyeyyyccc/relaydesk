"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Article } from "@/lib/articles";
import { OpenChatButton } from "@/components/OpenChatButton";
import { IconChevron, IconSearch } from "@/components/ui";

export function HelpIndex({
  articles,
  base,
  intro,
  categoryBlurbs = {},
}: {
  articles: Article[];
  /** Path the article links hang off, e.g. "/help" or "/h/acme". */
  base: string;
  intro: string;
  categoryBlurbs?: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const groups = useMemo(() => {
    const filtered = q
      ? articles.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.summary.toLowerCase().includes(q) ||
            a.body.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q),
        )
      : articles;
    const map = new Map<string, Article[]>();
    for (const article of filtered) {
      const list = map.get(article.category) ?? [];
      list.push(article);
      map.set(article.category, list);
    }
    return [...map.entries()];
  }, [articles, q]);

  return (
    <main className="mx-auto max-w-[70rem] px-6 pb-24 pt-20">
      <h1 className="text-center font-display text-5xl leading-[1.02] sm:text-[4.75rem]">
        How can we help?
      </h1>
      <p className="mx-auto mt-3.5 max-w-lg text-center text-base text-muted">{intro}</p>
      <label className="relative mx-auto mt-8 block max-w-[35rem]">
        <span className="sr-only">Search articles</span>
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted">
          <IconSearch className="h-[18px] w-[18px]" />
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Describe your issue"
          className="w-full rounded-xl border border-line bg-card py-4 pl-11 pr-5 text-base outline-none transition-[border-color,box-shadow] focus:border-forest focus:ring-[3px] focus:ring-forest/10"
        />
      </label>

      {groups.length === 0 ? (
        <p className="mt-12 text-center text-sm text-muted">
          No articles match &ldquo;{query}&rdquo;.
        </p>
      ) : q ? (
        <ul className="mx-auto mt-10 max-w-xl divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
          {groups.flatMap(([, list]) => list).map((article) => (
            <li key={article.slug}>
              <Link href={`${base}/${article.slug}`} className="block px-5 py-4 transition-colors hover:bg-paper">
                <p className="text-xs font-medium text-muted">
                  {article.category}
                </p>
                <p className="mt-1 font-medium">{article.title}</p>
                <p className="mt-0.5 text-sm text-muted">{article.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map(([category, list]) => (
            <section
              key={category}
              aria-label={category}
              className="rounded-xl border border-line bg-card px-6 py-5"
            >
              <h2 className="font-display text-lg">{category}</h2>
              {categoryBlurbs[category] ? (
                <p className="mt-1 text-sm text-muted">{categoryBlurbs[category]}</p>
              ) : null}
              <p className="mt-0.5 text-xs tabular-nums text-muted">
                {list.length} {list.length === 1 ? "article" : "articles"}
              </p>
              <ul className="mt-3 divide-y divide-line">
                {list.map((article) => (
                  <li key={article.slug}>
                    <Link
                      href={`${base}/${article.slug}`}
                      className="group flex items-start justify-between gap-3 py-2.5 text-sm transition-colors hover:text-forest-2"
                    >
                      <span>{article.title}</span>
                      <IconChevron className="mt-0.5 h-4 w-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-forest" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section aria-label="Can't find it?" className="flex flex-col justify-between gap-4 rounded-xl bg-panel px-6 py-5">
            <div>
              <h2 className="font-display text-lg">Can&apos;t find it?</h2>
              <p className="mt-1.5 text-sm leading-[1.55] text-muted">
                Ask the chat. If it doesn&apos;t know, it passes your question to the team and they reply by email.
              </p>
            </div>
            <div>
              <OpenChatButton className="inline-flex items-center gap-1.5 rounded-lg bg-forest px-3.5 py-2 text-sm font-medium text-paper transition hover:bg-forest-2 active:scale-[0.98]">
                Ask a question
                <IconChevron className="h-3.5 w-3.5" />
              </OpenChatButton>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
