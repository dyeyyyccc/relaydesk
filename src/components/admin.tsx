"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputClass, secondaryButton } from "./admin-styles";

/** Shared pieces for the inbox's Setup, Articles, Results, and Team pages. */

export function PageHeader({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro?: React.ReactNode;
  /** Actions on the right, such as a button to the help center. */
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-8">
      <div className="max-w-xl">
        <p className="text-xs font-medium text-muted">{eyebrow}</p>
        <h1 className="mt-2 font-display text-[2.75rem] leading-[1.05]">{title}</h1>
        {intro ? <p className="mt-2.5 text-base leading-[1.55] text-muted">{intro}</p> : null}
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

/**
 * A settings block: title and description on the left, the controls in one card on the right.
 * `flush` drops the card's padding for a body that is a list of rows (`rowClass`).
 */
export function Section({
  id,
  title,
  description,
  flush = false,
  children,
}: {
  id?: string;
  title: string;
  description?: React.ReactNode;
  flush?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-label={title}
      className="grid scroll-mt-6 gap-4 border-t border-line py-7 lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:gap-10"
    >
      <div>
        <h2 className="font-display text-base">{title}</h2>
        {description ? <p className="mt-1.5 text-sm leading-[1.55] text-muted">{description}</p> : null}
      </div>
      <div className={`min-w-0 self-start rounded-xl border border-line bg-card text-sm ${flush ? "overflow-hidden" : "p-5"}`}>
        {children}
      </div>
    </section>
  );
}

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-stretch gap-2">
      <input
        readOnly
        aria-label={label}
        value={value}
        className={`${inputClass} bg-paper font-mono text-xs`}
        onFocus={(e) => e.target.select()}
      />
      <button
        type="button"
        className={`${secondaryButton} shrink-0`}
        onClick={async () => {
          await navigator.clipboard?.writeText(value).catch(() => undefined);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/**
 * fetch + JSON for the admin forms. Returns the parsed body, or throws the
 * server's error message, and refreshes server components after a success.
 */
export function useApi() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function call<T>(url: string, method: string, body?: unknown): Promise<T | null> {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
        return null;
      }
      router.refresh();
      return data;
    } finally {
      setPending(false);
    }
  }
  return { call, pending, error, setError };
}

export function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-2 text-sm text-copper">
      {error}
    </p>
  ) : null;
}
