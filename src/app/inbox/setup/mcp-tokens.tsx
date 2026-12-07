"use client";

import { useState } from "react";
import { CopyField, ErrorLine, useApi } from "@/components/admin";
import { cardPadClass, inputClass, primaryButton, rowClass, secondaryButton } from "@/components/admin-styles";
import type { McpToken } from "@/lib/models";

export function McpTokens({ tokens }: { tokens: McpToken[] }) {
  const [name, setName] = useState("");
  const [created, setCreated] = useState<{ token: string; url: string } | null>(null);
  const { call, pending, error } = useApi();

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const result = await call<{ token: string; url: string }>("/api/mcp-tokens", "POST", { name });
    if (result) {
      setCreated(result);
      setName("");
    }
  }

  return (
    <div>
      {tokens.length > 0 ? (
        <ul className="divide-y divide-line border-b border-line">
          {tokens.map((token) => (
            <li key={token.id} className={rowClass}>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{token.name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {token.last_used_at
                    ? `Last used ${new Date(token.last_used_at).toLocaleString()}`
                    : "Not used yet"}
                </p>
              </div>
              <button
                type="button"
                disabled={pending}
                aria-label={`Revoke ${token.name}`}
                className={`${secondaryButton} shrink-0`}
                onClick={() => void call(`/api/mcp-tokens/${token.id}`, "DELETE")}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={cardPadClass}>
        <form onSubmit={create} className="flex gap-2">
          <input
            required
            aria-label="Token name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Claude on my laptop"
            className={inputClass}
          />
          <button type="submit" disabled={pending} className={`${primaryButton} shrink-0`}>
            Create token
          </button>
        </form>
        <ErrorLine error={error} />
        {created ? (
          <div className="mt-4 space-y-2 rounded-lg bg-forest-soft p-4">
            <p className="text-sm">Copy it now; it&apos;s shown only once. For Claude Code, run:</p>
            <CopyField
              label="Claude Code command"
              value={`claude mcp add --transport http relaydesk ${created.url} --header "Authorization: Bearer ${created.token}"`}
            />
            <p className="text-xs text-muted">Other clients: URL {created.url}, header Authorization: Bearer &lt;token&gt;.</p>
            <CopyField label="MCP token" value={created.token} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
