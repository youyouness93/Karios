import { marked } from "marked";

export type DocMeta = { slug: string; title: string; summary: string; group: string; order: number };
export type Doc = DocMeta & { html: string };

const files = import.meta.glob("./*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

function parse(path: string, raw: string): Doc {
  const slug = path.replace("./", "").replace(".md", "");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  const fm: Record<string, string> = {};
  if (m) for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const body = m ? raw.slice(m[0].length) : raw;
  return {
    slug,
    title: fm.title ?? slug,
    summary: fm.summary ?? "",
    group: fm.group ?? "Other",
    order: Number(fm.order ?? 99),
    html: marked.parse(body, { async: false }) as string,
  };
}

export const DOCS: Doc[] = Object.entries(files)
  .map(([p, raw]) => parse(p, raw))
  .sort((a, b) => a.order - b.order);

export const DOC_GROUPS = ["Start here", "Using Karios", "Configuration", "Maintenance", "Reports"];

export function getDoc(slug: string): Doc | undefined {
  return DOCS.find((d) => d.slug === slug);
}
