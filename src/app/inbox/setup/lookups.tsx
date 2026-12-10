"use client";

import { useState } from "react";
import { ErrorLine, useApi } from "@/components/admin";
import { cardPadClass, inputClass, labelClass, primaryButton, rowClass, secondaryButton } from "@/components/admin-styles";
import type { Lookup } from "@/lib/lookups";

const EMPTY: Lookup = { name: "", when: "", asks: "", url: "", reply: "" };

const FIELDS: { key: keyof Lookup; label: string; placeholder: string }[] = [
  { key: "name", label: "Name", placeholder: "Order status" },
  { key: "asks", label: "What the customer gives", placeholder: "order number" },
  { key: "when", label: "When to use it", placeholder: "The customer asks where their order is." },
  { key: "url", label: "Address to read, with {value} for what they give", placeholder: "https://yourshop.com/api/orders/{value}" },
  { key: "reply", label: "Reply, with {field} for each value the address returns", placeholder: "Order {value} is {status}. It should arrive {eta}." },
];

export function LookupSettings({ lookups, hasModel, max }: { lookups: Lookup[]; hasModel: boolean; max: number }) {
  const [draft, setDraft] = useState(EMPTY);
  const { call, pending, error } = useApi();
  const save = (next: Lookup[]) => call("/api/lookups", "PUT", { lookups: next });

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (await save([...lookups, draft])) setDraft(EMPTY);
  }

  return (
    <div>
      {!hasModel ? (
        <p className="border-b border-line bg-paper px-5 py-3 text-xs text-muted">
          Lookups need a model key on the server (<span className="font-mono">ANTHROPIC_API_KEY</span>). Until then the chat ignores them.
        </p>
      ) : null}
      {lookups.length ? (
        <ul className="divide-y divide-line border-b border-line">
          {lookups.map((lookup) => (
            <li key={lookup.name} className={rowClass}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{lookup.name}</p>
                <p className="mt-0.5 text-xs text-muted">{lookup.when}</p>
                <p className="mt-0.5 truncate font-mono text-xs text-muted">{lookup.url}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                aria-label={`Remove ${lookup.name}`}
                className={`${secondaryButton} shrink-0`}
                onClick={() => void save(lookups.filter((l) => l.name !== lookup.name))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={cardPadClass}>
        {lookups.length < max ? (
          <form onSubmit={add} className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map(({ key, label, placeholder }) => (
              <label key={key} className={key === "url" || key === "reply" || key === "when" ? "block sm:col-span-2" : "block"}>
                <span className={labelClass}>{label}</span>
                <input
                  required
                  value={draft[key]}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                  placeholder={placeholder}
                  className={key === "url" ? `${inputClass} font-mono text-xs` : inputClass}
                />
              </label>
            ))}
            <div className="flex items-center justify-between gap-3 sm:col-span-2">
              <span className="text-xs text-muted">
                {lookups.length} of {max} lookups
              </span>
              <button type="submit" disabled={pending} className={primaryButton}>
                Add lookup
              </button>
            </div>
          </form>
        ) : (
          <p className="text-xs text-muted">
            {max} of {max} lookups. Remove one to add another.
          </p>
        )}
        <ErrorLine error={error} />
      </div>
    </div>
  );
}
