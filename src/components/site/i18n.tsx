import { createContext, useContext, type ReactNode } from "react";

// Public website languages. English pages live at /, French pages under /fr with French slugs.
export type Lang = "en" | "fr";

/** English path → French path. Pages missing here exist in English only (docs for now). */
const FR_PATHS: Record<string, string> = {
  "/": "/fr",
  "/pricing": "/fr/tarifs",
  "/demo": "/fr/demo",
  "/legal/privacy": "/fr/legal/confidentialite",
  "/legal/terms": "/fr/legal/conditions",
};
const EN_PATHS = Object.fromEntries(Object.entries(FR_PATHS).map(([en, fr]) => [fr, en]));

export function langOfPath(pathname: string): Lang {
  return pathname === "/fr" || pathname.startsWith("/fr/") ? "fr" : "en";
}

export function isFrenchSitePath(p: string) {
  return p in EN_PATHS;
}

/** Localized href for an English site path (keeps #hash). */
export function localize(path: string, lang: Lang): string {
  if (lang === "en") return path;
  const [base, hash] = path.split("#");
  const fr = FR_PATHS[base || "/"];
  if (!fr) return path;
  return hash ? `${fr}#${hash}` : fr;
}

/** Same page in the other language (for the language switch and hreflang). */
export function alternatePath(pathname: string): { en: string; fr: string } | null {
  const clean = pathname !== "/" ? pathname.replace(/\/$/, "") : pathname;
  if (FR_PATHS[clean]) return { en: clean, fr: FR_PATHS[clean] };
  if (EN_PATHS[clean]) return { en: EN_PATHS[clean], fr: clean };
  return null;
}

const Ctx = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang() {
  const lang = useContext(Ctx);
  return {
    lang,
    /** Pick the text for the current language. */
    t: <T,>(en: T, fr: T): T => (lang === "fr" ? fr : en),
    href: (path: string) => localize(path, lang),
    money: (n: number, digits = 0) => money(n, lang, digits),
    compact: (n: number) => compactMoney(n, lang),
    num: (n: number) => n.toLocaleString(lang === "fr" ? "fr-CA" : "en-US"),
  };
}

export function money(n: number, lang: Lang, digits = 0): string {
  const s = n.toLocaleString(lang === "fr" ? "fr-CA" : "en-US", {
    style: "currency",
    currency: "USD",
    currencyDisplay: lang === "fr" ? "narrowSymbol" : "symbol",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
  return s.replace(/ | /g, " ");
}

/** $1.15M / 1,15 M$ ; $230k / 230 k$ */
export function compactMoney(n: number, lang: Lang): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) {
    const v = (n / 1_000_000).toFixed(2).replace(/\.?0+$/, "");
    return lang === "fr" ? `${v.replace(".", ",")} M$` : `$${v}M`;
  }
  if (a >= 100_000) return lang === "fr" ? `${Math.round(n / 1000)} k$` : `$${Math.round(n / 1000)}k`;
  return money(n, lang);
}

/** Head tags shared by every page of the public site: canonical + hreflang alternates. */
export function siteHead(opts: { path: string; title: string; description: string; lang: Lang; image?: boolean }) {
  const url = `https://karios.ca${opts.path === "/" ? "/" : opts.path}`;
  const alt = alternatePath(opts.path);
  const meta = [
    { title: opts.title },
    { name: "description", content: opts.description },
    { property: "og:title", content: opts.title },
    { property: "og:description", content: opts.description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: url },
    { property: "og:locale", content: opts.lang === "fr" ? "fr_CA" : "en_CA" },
    ...(opts.image === false
      ? []
      : [
          { property: "og:image", content: "https://karios.ca/og.png" },
          { name: "twitter:card", content: "summary_large_image" },
          { name: "twitter:image", content: "https://karios.ca/og.png" },
        ]),
  ];
  const links = [
    { rel: "canonical", href: url },
    ...(alt
      ? [
          { rel: "alternate", hrefLang: "en", href: `https://karios.ca${alt.en}` },
          { rel: "alternate", hrefLang: "fr", href: `https://karios.ca${alt.fr}` },
          { rel: "alternate", hrefLang: "x-default", href: `https://karios.ca${alt.en}` },
        ]
      : []),
  ];
  return { meta, links };
}

