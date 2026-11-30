import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { DocsLayout } from "@/components/site/DocsLayout";
import { DOCS, getDoc } from "@/content/docs";

export const Route = createFileRoute("/docs/$slug")({
  loader: ({ params }) => {
    const doc = getDoc(params.slug);
    if (!doc) throw notFound();
    return { slug: doc.slug };
  },
  head: ({ params }) => {
    const d = getDoc(params.slug);
    return {
      meta: [{ title: `${d?.title ?? "Docs"} — Karios docs` }, { name: "description", content: d?.summary ?? "" }],
      links: [{ rel: "canonical", href: `https://karios.ca/docs/${params.slug}` }],
    };
  },
  component: DocPage,
});

function DocPage() {
  const { slug } = Route.useLoaderData();
  const doc = getDoc(slug)!;
  const i = DOCS.findIndex((d) => d.slug === slug);
  const prev = DOCS[i - 1];
  const next = DOCS[i + 1];
  return (
    <DocsLayout active={slug}>
      <div className="text-xs font-semibold uppercase tracking-wider text-primary">{doc.group}</div>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{doc.title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{doc.summary}</p>
      <article className="site-prose mt-8 max-w-3xl" dangerouslySetInnerHTML={{ __html: doc.html }} />
      <div className="mt-14 flex max-w-3xl justify-between gap-4 border-t border-border pt-6 text-sm">
        {prev ? (
          <Link to="/docs/$slug" params={{ slug: prev.slug }} className="text-primary hover:underline">← {prev.title}</Link>
        ) : <span />}
        {next && (
          <Link to="/docs/$slug" params={{ slug: next.slug }} className="text-primary hover:underline">{next.title} →</Link>
        )}
      </div>
    </DocsLayout>
  );
}
