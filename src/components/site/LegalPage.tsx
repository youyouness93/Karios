import type { ReactNode } from "react";
import { SitePage } from "./SiteLayout";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <SitePage>
      <div className="mx-auto max-w-3xl px-5 py-16">
        <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: {updated}</p>
        <div className="site-prose mt-8">{children}</div>
      </div>
    </SitePage>
  );
}
