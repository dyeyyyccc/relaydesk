import { redirect } from "next/navigation";
import { PageHeader, Section } from "@/components/admin";
import { pageClass } from "@/components/admin-styles";
import { currentStaff } from "@/lib/auth";
import { getBusiness, listPendingInvites, listStaff } from "@/lib/db";
import { InviteForm, PendingInvites, StaffList } from "./team-forms";

export default async function TeamPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  const business = await getBusiness(staff.business_id);
  if (!business) redirect("/login");
  const members = await listStaff(staff.business_id);
  const invites = await listPendingInvites(staff.business_id);

  return (
    <main className={pageClass}>
      <PageHeader
        eyebrow={`${business.name} · Team`}
        title="Team"
        intro="Everyone here can answer tickets, edit articles, and invite others."
      />
      <Section
        flush
        title="People"
        description={`${members.length} ${members.length === 1 ? "person" : "people"}. Tickets can be given to any of them from the inbox.`}
      >
        <StaffList members={members} meId={staff.id} />
      </Section>
      <Section
        title="Invite someone"
        description="You get a link to send them yourself, by chat or email. It works once and expires in 7 days."
      >
        <InviteForm />
      </Section>
      {invites.length > 0 ? (
        <Section flush title="Waiting to join" description="Invites that haven't been used yet.">
          <PendingInvites invites={invites} />
        </Section>
      ) : null}
    </main>
  );
}
