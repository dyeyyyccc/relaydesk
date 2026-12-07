"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DashboardPreview } from "@/components/DashboardPreview";
import { Logo } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      setError("Wrong email or password.");
      return;
    }
    router.push("/inbox");
    router.refresh();
  }

  return (
    <main className="grid min-h-dvh bg-paper lg:grid-cols-2">
      <section className="flex flex-col border-line bg-card px-6 py-8 lg:border-r lg:px-12">
        <Link href="/" className="text-sm">
          <Logo />
        </Link>
        <form onSubmit={onSubmit} className="m-auto w-full max-w-[23.75rem] py-16">
          <h1 className="font-display text-[2.75rem] leading-[1.05]">Staff inbox</h1>
          <p className="mt-3 text-sm leading-[1.6] text-muted">
            Nimbus demo: <code className="whitespace-nowrap font-mono text-xs text-ink">staff@nimbus.demo</code> with password{" "}
            <code className="whitespace-nowrap font-mono text-xs text-ink">nimbus-demo</code>.
          </p>
          <label className="mt-8 block text-sm">
            <span className="text-muted">Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line bg-card px-3.5 py-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-forest focus:ring-[3px] focus:ring-forest/10"
              autoFocus
            />
          </label>
          <label className="mt-4 block text-sm">
            <span className="text-muted">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="mt-1.5 w-full rounded-lg border border-line bg-card px-3.5 py-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-forest focus:ring-[3px] focus:ring-forest/10"
            />
          </label>
          {error ? <p className="mt-2 text-sm text-copper">{error}</p> : null}
          <button
            type="submit"
            className="mt-6 w-full rounded-lg bg-forest py-3.5 text-sm font-medium text-paper transition hover:bg-forest-2 active:scale-[0.98]"
          >
            Sign in
          </button>
          <p className="mt-6 text-center text-sm text-muted">
            New business?{" "}
            <Link href="/signup" className="text-ink underline underline-offset-[3px]">
              Set up your help center
            </Link>
          </p>
          <Link href="/demo" className="mt-3 block text-center text-sm text-muted hover:text-ink">
            Back to Nimbus
          </Link>
        </form>
        <p className="text-xs text-muted">Nimbus · Relaydesk demo</p>
      </section>
      <section className="relative hidden flex-col justify-end overflow-hidden pl-14 pt-14 lg:flex">
        <p className="text-xs font-medium text-muted">From the Nimbus help center</p>
        <p className="mt-3.5 max-w-lg font-display text-[2rem] leading-[1.2]">
          <span className="text-muted">&ldquo;Seat count on the invoice is a snapshot.</span> If someone left on day 28
          they still appear.&rdquo;
        </p>
        <p className="mt-3 text-sm text-muted">How billing works: seats and the invoice</p>
        <div className="mt-10 rounded-tl-xl border-l border-t border-line bg-panel pl-3.5 pt-3.5">
          <div className="-mb-6 -mr-24">
            <DashboardPreview />
          </div>
        </div>
      </section>
    </main>
  );
}
