import { createFileRoute, Link } from "@tanstack/react-router";
import { DocsLayout } from "@/components/site/DocsLayout";
import { DOCS, DOC_GROUPS } from "@/content/docs";

export const Route = createFileRoute("/docs/")({
  head: () => ({
    meta: [
      { title: "Documentation — Karios" },
      { name: "description", content: "Guides for operators, technicians, supervisors and administrators using Karios." },
    ],
    links: [{ rel: "canonical", href: "https://karios.ca/docs" }],
  }),
  component: DocsHome,
});

function DocsHome() {
  return (
    <DocsLayout>
      <h1 className="text-4xl font-semibold tracking-tight">Documentation</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
        Everything you need to set up Karios and use it every day, by role.
      </p>
      {DOC_GROUPS.map((g) => (
        <section key={g} className="mt-10">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g}</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {DOCS.filter((d) => d.group === g).map((d) => (
              <Link key={d.slug} to="/docs/$slug" params={{ slug: d.slug }} className="rounded-lg border border-border p-5 transition hover:border-primary hover:shadow-sm">
                <div className="font-semibold">{d.title}</div>
                <div className="mt-1 text-sm text-muted-foreground">{d.summary}</div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </DocsLayout>
  );
}
