import { redirect } from "next/navigation";
import { PageHeader, Section } from "@/components/admin";
import { pageClass, primaryButton, secondaryButton } from "@/components/admin-styles";
import { currentStaff } from "@/lib/auth";
import { articleCitations, getBusiness, listArticles } from "@/lib/db";
import { ArticleEditor, ArticleList, ImportArticles } from "./article-forms";

/** The window for each article's answer count, the same as the Results page's. */
const DAYS = 30;

export default async function ArticlesPage() {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  const business = await getBusiness(staff.business_id);
  if (!business) redirect("/login");
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const [articles, citations] = await Promise.all([listArticles(business.id), articleCitations(business.id, since)]);
  const uses = Object.fromEntries(citations.map((c) => [c.title, c.uses]));

  return (
    <main className={pageClass}>
      <PageHeader
        eyebrow={`${business.name} · Articles`}
        title="Help articles"
        intro="The chat answers only from these. One question per article works best: a title the way a customer would ask it, and the answer underneath."
      >
        <a href="#import" className={secondaryButton}>
          Import
        </a>
        <a href="#new-article" className={primaryButton}>
          New article
        </a>
      </PageHeader>
      <Section
        flush
        title={`${articles.length} ${articles.length === 1 ? "article" : "articles"}`}
        description={`Grouped by category, the way they appear in your public help center. Next to each, how many chat answers used it in the last ${DAYS} days.`}
      >
        <ArticleList articles={articles} uses={uses} />
      </Section>
      <Section
        id="new-article"
        title="New article"
        description="Write the title the way a customer would type the question. The answer can be as short as one paragraph."
      >
        <ArticleEditor />
      </Section>
      <Section
        id="import"
        title="Import"
        description="Paste an FAQ you already have, or get its text from a web page. In Markdown, each “## ” line starts an article and a “# ” line sets the category for the ones below it."
      >
        <ImportArticles />
      </Section>
    </main>
  );
}
