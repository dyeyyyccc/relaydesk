"use client";

import { ErrorLine, useApi } from "@/components/admin";
import { badgeClass, primaryButton, secondaryButton } from "@/components/admin-styles";

export function GoLive({
  live,
  canGoLive,
  address,
}: {
  live: boolean;
  canGoLive: boolean;
  /** Where the help center is public, shown beside the badge once live. */
  address?: React.ReactNode;
}) {
  const { call, pending, error } = useApi();
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <span className={badgeClass(live)}>{live ? "Live" : "Not live"}</span>
          {live && address ? <span className="min-w-0 truncate">{address}</span> : null}
          {!live && !canGoLive ? <span className="text-xs text-muted">Add an article first.</span> : null}
        </div>
        <button
          type="button"
          disabled={pending || (!live && !canGoLive)}
          onClick={() => void call("/api/business", "PATCH", { live: !live })}
          className={live ? secondaryButton : primaryButton}
        >
          {live ? "Hide from the public" : "Go live"}
        </button>
      </div>
      <ErrorLine error={error} />
    </div>
  );
}
