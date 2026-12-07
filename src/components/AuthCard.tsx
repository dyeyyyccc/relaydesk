import Link from "next/link";
import { Brand } from "@/components/Brand";

/** The frame around sign-up and invite forms. */
export function AuthCard({ title, intro, children }: { title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-card px-6 py-8">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium tracking-tight">
        <Brand />
      </Link>
      <div className="m-auto w-full max-w-[23.75rem] py-12">
        <h1 className="font-display text-[2.75rem] leading-[1.05]">{title}</h1>
        <p className="mt-3 text-sm leading-[1.6] text-muted">{intro}</p>
        {children}
      </div>
    </main>
  );
}

export function Field({
  label,
  hint,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="mt-4 block text-sm">
      <span className="text-muted">{label}</span>
      <input
        {...input}
        className="mt-1.5 w-full rounded-lg border border-line bg-card px-3.5 py-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-forest focus:ring-[3px] focus:ring-forest/10"
      />
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}
