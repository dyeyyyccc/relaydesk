"use client";

import { useState } from "react";
import { ErrorLine, useApi } from "@/components/admin";
import { cardPadClass, inputClass, labelClass, primaryButton, rowClass, secondaryButton } from "@/components/admin-styles";
import { IconSearch } from "@/components/ui";
import type { Article } from "@/lib/articles";

/** `uses` counts the chat answers that cited each article lately, keyed by title. */
export function ArticleList({ articles, uses }: { articles: Article[]; uses: Record<string, number> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const { call, pending, error } = useApi();
  if (articles.length === 0) {
    return <p className={`${cardPadClass} text-muted`}>No articles yet. Write one below or import an FAQ.</p>;
  }
  const q = query.trim().toLowerCase();
  const shown = q
    ? articles.filter((a) => `${a.title} ${a.category} ${a.summary}`.toLowerCase().includes(q))
    : articles;
  // Grouped by category in the order each first appears, as the help center shows them.
  const groups = new Map<string, Article[]>();
  for (const article of shown) groups.set(article.category, [...(groups.get(article.category) ?? []), article]);
  return (
    <>
      <label className="flex items-center gap-2 px-5 py-3 text-muted">
        <IconSearch className="h-3.5 w-3.5 shrink-0" />
        <span className="sr-only">Search articles</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search articles"
          className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
        />
      </label>
      {shown.length === 0 ? (
        <p className={`${cardPadClass} border-t border-line text-muted`}>No articles match &ldquo;{query}&rdquo;.</p>
      ) : null}
      {[...groups.entries()].map(([category, list]) => (
        <div key={category} className="border-t border-line">
          <p className="border-b border-line bg-paper px-5 pb-1.5 pt-3.5 text-xs font-medium text-muted">
            {category} · {list.length}
          </p>
          <ul className="divide-y divide-line">
            {list.map((article) => (
              <li key={article.slug} className={editing === article.slug ? cardPadClass : rowClass}>
                {editing === article.slug ? (
                  <ArticleEditor article={article} onDone={() => setEditing(null)} />
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{article.title}</p>
                      <p className="mt-0.5 truncate text-xs text-muted">{article.summary}</p>
                      {/* On a phone the count sits under the summary; there's no room beside the buttons. */}
                      <AnswerCount n={uses[article.title] ?? 0} className="mt-1 block sm:hidden" />
                    </div>
                    <AnswerCount n={uses[article.title] ?? 0} className="hidden shrink-0 sm:block" />
                    <div className="flex shrink-0 gap-2">
                      <button type="button" className={secondaryButton} onClick={() => setEditing(article.slug)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={`Delete ${article.title}`}
                        className={secondaryButton}
                        onClick={() => void call(`/api/articles/${article.slug}`, "DELETE")}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="px-5 empty:hidden">
        <ErrorLine error={error} />
      </div>
    </>
  );
}

function AnswerCount({ n, className }: { n: number; className: string }) {
  return (
    <span className={`${className} text-xs tabular-nums text-muted`}>
      {n === 0 ? "No answers" : `${n} ${n === 1 ? "answer" : "answers"}`}
    </span>
  );
}

/** New article, or edits to `article` when given. */
export function ArticleEditor({ article, onDone }: { article?: Article; onDone?: () => void }) {
  const [title, setTitle] = useState(article?.title ?? "");
  const [category, setCategory] = useState(article?.category ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const { call, pending, error } = useApi();

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const payload = { title, category, body, ...(article ? { slug: article.slug } : {}) };
    const saved = article
      ? await call(`/api/articles/${article.slug}`, "PUT", payload)
      : await call("/api/articles", "POST", payload);
    if (!saved) return;
    if (!article) {
      setTitle("");
      setCategory("");
      setBody("");
    }
    onDone?.();
  }

  return (
    <form onSubmit={save} className="space-y-3.5">
      <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_13.75rem]">
        <label className="block">
          <span className={labelClass}>Question or title</span>
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Where do you deliver?" className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Category (optional)</span>
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Orders" className={inputClass} />
        </label>
      </div>
      <label className="block">
        <span className={labelClass}>Answer</span>
        <textarea required rows={6} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputClass} leading-6`} />
      </label>
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={pending} className={primaryButton}>
          {article ? "Save" : "Add article"}
        </button>
        {onDone ? (
          <button type="button" className={secondaryButton} onClick={onDone}>
            Cancel
          </button>
        ) : null}
      </div>
      <ErrorLine error={error} />
    </form>
  );
}

const EXAMPLE = `# Orders
## Where do you deliver?
We deliver within Metro Manila in 1 to 2 days.

## Can I change my order?
Message us within an hour of ordering.`;

export function ImportArticles() {
  const [format, setFormat] = useState<"markdown" | "json">("markdown");
  const [mode, setMode] = useState<"add" | "replace">("add");
  const [text, setText] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const { call, pending, error } = useApi();

  /** Puts a web page's text in the box as Markdown, for the owner to check before importing. */
  async function fetchPage() {
    setDone(null);
    const result = await call<{ text: string }>("/api/articles/fetch", "POST", { url: address });
    if (!result) return;
    setFormat("markdown");
    setText(result.text);
    setDone("Check the text below, then press Import.");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setDone(null);
    const result = await call<{ imported: number }>("/api/articles/import", "POST", { format, mode, text });
    if (result) {
      setDone(`Imported ${result.imported} ${result.imported === 1 ? "article" : "articles"}.`);
      setText("");
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3.5">
      <div className="flex flex-wrap gap-2">
        <input
          inputMode="url"
          aria-label="Web page address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => {
            // Enter here fetches the page; it must not submit the import below.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (address.trim() && !pending) void fetchPage();
          }}
          placeholder="https://yourshop.com/faq"
          className={`${inputClass} min-w-0 flex-1 font-mono text-xs`}
        />
        <button type="button" disabled={pending || !address.trim()} className={secondaryButton} onClick={() => void fetchPage()}>
          Get text from page
        </button>
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Format</span>
          <select value={format} onChange={(e) => setFormat(e.target.value as "markdown" | "json")} className={inputClass}>
            <option value="markdown">Markdown</option>
            <option value="json">JSON</option>
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Existing articles</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as "add" | "replace")} className={inputClass}>
            <option value="add">Keep, update matching titles</option>
            <option value="replace">Replace all</option>
          </select>
        </label>
      </div>
      <textarea
        aria-label="Articles to import"
        rows={10}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={format === "markdown" ? EXAMPLE : '[{ "title": "Where do you deliver?", "body": "..." }]'}
        className={`${inputClass} font-mono text-xs`}
      />
      <button type="submit" disabled={pending || !text.trim()} className={primaryButton}>
        Import
      </button>
      {done ? <p role="status" className="text-sm text-forest">{done}</p> : null}
      <ErrorLine error={error} />
    </form>
  );
}
