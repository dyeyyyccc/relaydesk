"use client";

import { useState } from "react";
import { CopyField, ErrorLine, useApi } from "@/components/admin";
import { inputClass, labelClass, primaryButton, rowClass, secondaryButton } from "@/components/admin-styles";
import type { Invite, Staff } from "@/lib/models";

const joined = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

export function StaffList({ members, meId }: { members: Staff[]; meId: string }) {
  const { call, pending, error } = useApi();
  return (
    <>
      <ul className="divide-y divide-line">
        {members.map((member) => (
          <li key={member.id} className={rowClass}>
            <span
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-forest text-sm font-medium text-paper"
              aria-hidden
            >
              {(member.name.trim()[0] ?? member.email[0] ?? "?").toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{member.name}</p>
              <p className="mt-0.5 truncate text-xs text-muted">
                {member.email}
                {member.id === meId ? " · you" : null}
              </p>
            </div>
            <span className="hidden shrink-0 text-xs text-muted sm:inline">Joined {joined.format(new Date(member.created_at))}</span>
            {member.id === meId ? null : (
              <button
                type="button"
                disabled={pending}
                aria-label={`Remove ${member.name}`}
                className={`${secondaryButton} shrink-0`}
                onClick={() => void call(`/api/staff/${member.id}`, "DELETE")}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="px-5 empty:hidden">
        <ErrorLine error={error} />
      </div>
    </>
  );
}

export function InviteForm() {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  const { call, pending, error } = useApi();

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    const result = await call<{ link: string }>("/api/invites", "POST", { email });
    if (result) {
      setLink({ email, url: result.link });
      setEmail("");
    }
  }

  return (
    <div>
      <form onSubmit={invite} className="flex items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className={labelClass}>Email to invite</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@example.com"
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={pending} className={`${primaryButton} shrink-0`}>
          Create invite
        </button>
      </form>
      <ErrorLine error={error} />
      {link ? (
        <div className="mt-4 rounded-lg bg-forest-soft p-4">
          <p className="mb-2 text-sm">
            Send this link to <span className="font-medium">{link.email}</span>. It&apos;s shown only now.
          </p>
          <CopyField label="Invite link" value={link.url} />
        </div>
      ) : null}
    </div>
  );
}

export function PendingInvites({ invites }: { invites: Invite[] }) {
  const { call, pending, error } = useApi();
  return (
    <>
      <ul className="divide-y divide-line">
        {invites.map((invite) => (
          <li key={invite.id} className={rowClass}>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{invite.email}</p>
              <p className="mt-0.5 text-xs text-muted">Expires {new Date(invite.expires_at).toLocaleDateString()}</p>
            </div>
            <button
              type="button"
              disabled={pending}
              aria-label={`Cancel invite for ${invite.email}`}
              className={`${secondaryButton} shrink-0`}
              onClick={() => void call(`/api/invites/${invite.id}`, "DELETE")}
            >
              Cancel
            </button>
          </li>
        ))}
      </ul>
      <div className="px-5 empty:hidden">
        <ErrorLine error={error} />
      </div>
    </>
  );
}
