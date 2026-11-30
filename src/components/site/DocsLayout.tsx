import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { SitePage } from "./SiteLayout";
import { DOCS, DOC_GROUPS } from "@/content/docs";
import { cn } from "@/lib/utils";

export function DocsLayout({ active, children }: { active?: string; children: ReactNode }) {
  return (
    <SitePage>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[220px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Link to="/docs" className="text-sm font-semibold">Documentation</Link>
          <nav className="mt-4 hidden space-y-6 lg:block">
            {DOC_GROUPS.map((g) => (
              <div key={g}>
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g}</div>
                <ul className="mt-2 space-y-1">
                  {DOCS.filter((d) => d.group === g).map((d) => (
                    <li key={d.slug}>
                      <Link
                        to="/docs/$slug"
                        params={{ slug: d.slug }}
                        className={cn(
                          "block rounded px-2 py-1 text-sm transition hover:bg-secondary",
                          active === d.slug ? "bg-accent font-semibold text-primary" : "text-foreground/80",
                        )}
                      >
                        {d.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </SitePage>
  );
}
