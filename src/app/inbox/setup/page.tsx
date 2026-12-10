import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyField, PageHeader, Section } from "@/components/admin";
import { badgeClass, pageClass, secondaryButton } from "@/components/admin-styles";
import { IconChevron } from "@/components/ui";
import { currentStaff } from "@/lib/auth";
import { helpCenterPath } from "@/lib/business";
import { getBusiness, listArticles, listMcpTokens, listStaff } from "@/lib/db";
import { embedSnippet, publicOrigin } from "@/lib/origin";
import { voiceStatus } from "@/lib/server-voice";
import { getLookups, MAX_LOOKUPS } from "@/lib/lookups";
import { GoLive } from "./go-live";
import { LookupSettings } from "./lookups";
import { McpTokens } from "./mcp-tokens";
import { PreviewChat } from "./preview-chat";
import { VoiceSetting } from "./voice-setting";

export default async function SetupPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  const business = await getBusiness(staff.business_id);
  if (!business) redirect("/login");
  const articles = (await listArticles(business.id)).length;
  const team = (await listStaff(business.id)).length;
  const origin = await publicOrigin();
  const live = Boolean(business.live);

  const steps = [
    {
      done: articles > 0,
      text: articles > 0 ? `${articles} help ${articles === 1 ? "article" : "articles"}` : "Add help articles",
      action: articles > 0 ? "Edit" : "Add",
      href: "/inbox/articles",
    },
    { done: live, text: live ? "Live" : "Go live", action: live ? "Manage" : "Go live", href: "#go-live" },
    {
      done: team > 1,
      text: team > 1 ? `${team} people on the team` : "Invite your team",
      action: team > 1 ? "Manage" : "Invite",
      href: "/inbox/team",
    },
  ];

  return (
    <main className={pageClass}>
      <PageHeader
        eyebrow={`${business.name} · Setup`}
        title={`Set up ${business.name}`}
        intro="Add articles, try the chat, then go live and paste the widget into your site."
      >
        {live ? (
          <>
            <span className={badgeClass(true)}>Live</span>
            <Link href={helpCenterPath(business.id)} className={secondaryButton}>
              Open help center
              <IconChevron className="h-3.5 w-3.5" />
            </Link>
          </>
        ) : null}
      </PageHeader>

      <ol className="mb-10 grid gap-3 sm:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.text}>
            <Link
              href={step.href}
              className={
                step.done
                  ? "flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3.5 text-sm transition-colors hover:border-ink"
                  : "flex items-center gap-3 rounded-xl border border-ink bg-card px-4 py-3.5 text-sm font-medium"
              }
            >
              {step.done ? (
                <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-label="Done">
                  <circle cx="12" cy="12" r="12" className="fill-forest" />
                  <path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-xs text-paper" aria-hidden>
                  {i + 1}
                </span>
              )}
              <span className="flex-1">{step.text}</span>
              <span className={step.done ? "text-xs text-muted" : "text-xs"}>{step.action}</span>
            </Link>
          </li>
        ))}
      </ol>

      <Section
        flush
        title="Try the chat"
        description="Ask what your customers ask. It answers from your articles exactly like the widget will, but nothing is saved and no ticket is opened."
      >
        <PreviewChat businessName={business.name} disabled={articles === 0} />
      </Section>

      <Section
        id="go-live"
        title="Go live"
        description={
          live
            ? "Your help center is public, and the widget answers on any site with the snippet below."
            : "Until you go live, your help center and widget show nothing to the public. Only your team can see this page."
        }
      >
        <GoLive
          live={live}
          canGoLive={articles > 0}
          address={
            live ? (
              <>
                Public at{" "}
                <Link href={helpCenterPath(business.id)} className="underline underline-offset-[3px]">
                  {origin.replace(/^https?:\/\//, "")}
                  {helpCenterPath(business.id)}
                </Link>
              </>
            ) : null
          }
        />
      </Section>

      <Section
        title="Put the widget on your site"
        description="Paste this before </body> on every page that should have the chat. It works on any site builder that lets you add custom code."
      >
        <CopyField label="Embed snippet" value={embedSnippet(origin, business.id)} />
        <p className="mt-2.5 text-xs text-muted">
          Or link customers straight to your help center:{" "}
          <span className="font-mono text-ink">
            {origin}
            {helpCenterPath(business.id)}
          </span>
        </p>
      </Section>

      <Section
        title="Voice"
        description="Visitors can tap the mic and ask out loud. The browser's own voice is free. ElevenLabs sounds more natural and works in every browser, Firefox included, but it is paid by the minute, so there is a monthly cap. When the minutes run out, the widget switches back to the browser's voice."
      >
        <VoiceSetting status={await voiceStatus(business.id)} />
      </Section>

      <Section
        flush
        title="Let the chat look things up"
        description="Connect an address in your own system, such as order status, and the chat can answer from it. It only reads: it sends what the customer gave, and replies with your wording. Anyone who has a reference can ask about it, so only connect things that are safe to show to whoever holds one."
      >
        <LookupSettings
          lookups={await getLookups(business.id)}
          hasModel={Boolean(process.env.ANTHROPIC_API_KEY)}
          max={MAX_LOOKUPS}
        />
      </Section>

      <Section
        flush
        title="Work the inbox from an AI assistant"
        description="Connect Claude, Cursor, or any MCP client. It can read tickets, search your articles, assign tickets, and save reply drafts. It can't message customers: drafts wait in this inbox for someone to send them."
      >
        <McpTokens tokens={await listMcpTokens(business.id)} />
      </Section>
    </main>
  );
}
