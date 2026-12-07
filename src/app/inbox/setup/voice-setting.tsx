"use client";

import { ErrorLine, useApi } from "@/components/admin";
import { badgeClass, primaryButton, secondaryButton } from "@/components/admin-styles";
import type { VoiceStatus } from "@/lib/server-voice";

function minutes(seconds: number): string {
  const m = Math.ceil(seconds / 60);
  return `${m} ${m === 1 ? "minute" : "minutes"}`;
}

export function VoiceSetting({ status }: { status: VoiceStatus }) {
  const { call, pending, error } = useApi();
  const outOfMinutes = status.enabled && status.usedSeconds >= status.capSeconds;
  const usedShare = status.capSeconds > 0 ? Math.min(1, status.usedSeconds / status.capSeconds) : 0;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className={badgeClass(status.provider === "elevenlabs")}>
            {status.provider === "elevenlabs" ? "ElevenLabs" : "Browser voice"}
          </span>
          {status.enabled ? <span className="text-muted">The browser&apos;s voice is free</span> : null}
        </div>
        <button
          type="button"
          disabled={pending || (!status.enabled && !status.configured)}
          onClick={() => void call("/api/voice", "POST", { provider: status.enabled ? "browser" : "elevenlabs" })}
          className={status.enabled ? secondaryButton : primaryButton}
        >
          {status.enabled ? "Use the browser's voice" : "Use ElevenLabs"}
        </button>
      </div>
      {!status.configured ? (
        <p className="mt-3 text-xs text-muted">
          Needs <span className="font-mono">ELEVENLABS_API_KEY</span> on the server.
        </p>
      ) : status.enabled ? (
        <div className="mt-5">
          <p className="text-xs text-muted">
            {minutes(status.usedSeconds)} of {minutes(status.capSeconds)} used this month.
            {outOfMinutes ? " Out of minutes, so the widget is using the browser's voice until the 1st." : null}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel" aria-hidden>
            <div
              className={outOfMinutes ? "h-full bg-muted" : "h-full bg-forest"}
              style={{ width: `${Math.round(usedShare * 100)}%` }}
            />
          </div>
        </div>
      ) : null}
      <ErrorLine error={error} />
    </div>
  );
}
