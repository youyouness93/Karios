import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Globe, Menu, X } from "lucide-react";
import { KariosWordmark } from "@/components/brand/KariosLogo";
import { useSession } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { alternatePath, LangProvider, useLang, type Lang } from "./i18n";

const NAV = [
  { to: "/#product", en: "Product", fr: "Produit" },
  { to: "/#how-it-works", en: "How it works", fr: "Fonctionnement" },
  { to: "/pricing", en: "Pricing", fr: "Tarifs" },
  { to: "/docs", en: "Docs", fr: "Documentation" },
] as const;

function SiteLink({ href, className, onClick, children }: { href: string; className?: string; onClick?: () => void; children: ReactNode }) {
  if (href.includes("#") || href.startsWith("mailto:")) {
    return (
      <a href={href} className={className} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link to={href as never} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

function LangSwitch({ dark, className }: { dark?: boolean; className?: string }) {
  const { lang } = useLang();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const alt = alternatePath(path);
  const other: Lang = lang === "fr" ? "en" : "fr";
  const target = alt ? alt[other] : other === "fr" ? "/fr" : "/";
  return (
    <a
      href={target}
      hrefLang={other}
      onClick={() => {
        try {
          localStorage.setItem("karios_site_lang", other);
        } catch {
          /* private mode */
        }
      }}
      className={cn("inline-flex items-center gap-1.5 text-sm font-medium", dark ? "text-white/80 hover:text-white" : "text-muted-foreground hover:text-foreground", className)}
      aria-label={other === "fr" ? "Voir le site en français" : "View the site in English"}
    >
      <Globe className="size-4" />
      {other === "fr" ? "FR" : "EN"}
    </a>
  );
}

export function SiteHeader({ dark = false }: { dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const session = useSession();
  const { t, href } = useLang();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const fg = dark ? "text-white/80 hover:text-white" : "text-muted-foreground hover:text-foreground";
  const isActive = (to: string) => !to.includes("#") && to !== "/" && (path === href(to) || path.startsWith(`${href(to)}/`));
  return (
    <header className={cn("sticky top-0 z-40 border-b backdrop-blur", dark ? "border-white/10 bg-bar/90" : "border-border bg-white/90")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <SiteLink href={href("/")} className="shrink-0">
          <span className="sr-only">{t("Karios home", "Accueil Karios")}</span>
          <KariosWordmark tone={dark ? "light" : "dark"} size={28} />
        </SiteLink>
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          {NAV.map((n) => (
            <SiteLink key={n.to} href={href(n.to)} className={cn(fg, isActive(n.to) && (dark ? "text-white" : "text-foreground"))}>
              {t(n.en, n.fr)}
            </SiteLink>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-4 md:flex">
          <LangSwitch dark={dark} />
          <a href={session ? "/app" : "/auth"} className={cn("text-sm font-medium", fg)}>
            {session ? t("Open the app", "Ouvrir l'appli") : t("Sign in", "Connexion")}
          </a>
          <SiteLink href={href("/demo")} className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-110">
            {t("Book a demo", "Demander une démo")}
          </SiteLink>
        </div>
        <div className="ml-auto flex items-center gap-4 md:hidden">
          <LangSwitch dark={dark} />
          <button className={dark ? "text-white" : "text-foreground"} onClick={() => setOpen((o) => !o)} aria-label="Menu">
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>
      {open && (
        <div className={cn("border-t px-5 pb-5 pt-2 md:hidden", dark ? "border-white/10 bg-bar" : "border-border bg-white")}>
          {NAV.map((n) => (
            <SiteLink key={n.to} href={href(n.to)} onClick={() => setOpen(false)} className={cn("block py-2.5 text-base font-medium", dark ? "text-white" : "text-foreground")}>
              {t(n.en, n.fr)}
            </SiteLink>
          ))}
          <a href={session ? "/app" : "/auth"} className={cn("block py-2.5 text-base font-medium", dark ? "text-white" : "text-foreground")}>
            {session ? t("Open the app", "Ouvrir l'appli") : t("Sign in", "Connexion")}
          </a>
          <SiteLink href={href("/demo")} onClick={() => setOpen(false)} className="mt-2 flex h-11 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
            {t("Book a demo", "Demander une démo")}
          </SiteLink>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  const { t, href, lang } = useLang();
  const en = lang === "fr" ? " (EN)" : "";
  return (
    <footer className="border-t border-white/10 bg-bar text-bar-muted">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <KariosWordmark tone="light" size={28} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            {t(
              "Breakdown response and maintenance platform for manufacturing plants. Made in Canada.",
              "Plateforme de réponse aux pannes et de maintenance pour les usines. Fabriqué au Canada.",
            )}
          </p>
          <a href="mailto:contact@karios.ca" className="mt-4 inline-block text-sm text-white hover:underline">contact@karios.ca</a>
        </div>
        <FooterCol
          title={t("Product", "Produit")}
          links={[
            [t("How it works", "Fonctionnement"), href("/#how-it-works")],
            [t("Pricing", "Tarifs"), href("/pricing")],
            [t("Book a demo", "Demander une démo"), href("/demo")],
            [t("Sign in", "Connexion"), "/auth"],
          ]}
        />
        <FooterCol
          title={t("Resources", "Ressources")}
          links={[
            [t("Documentation", "Documentation") + en, "/docs"],
            [t("Getting started", "Premiers pas") + en, "/docs/getting-started"],
            [t("KPI definitions", "Définition des KPI") + en, "/docs/kpis"],
            [t("Security", "Sécurité") + en, "/docs/security"],
          ]}
        />
        <FooterCol
          title={t("Company", "Entreprise")}
          links={[
            [t("Privacy policy", "Politique de confidentialité"), href("/legal/privacy")],
            [t("Terms of service", "Conditions d'utilisation"), href("/legal/terms")],
            [t("Contact us", "Nous écrire"), "mailto:contact@karios.ca"],
          ]}
        />
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs">
          <span>
            © {new Date().getFullYear()} Karios. {t("All rights reserved.", "Tous droits réservés.")}
          </span>
          <span>karios.ca</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wider text-white">{title}</h4>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([label, href]) => (
          <li key={label}>
            <SiteLink href={href} className="transition hover:text-white">
              {label}
            </SiteLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Offers the French site to visitors whose browser is in French (no automatic redirect). */
function FrenchSuggestion() {
  const { lang } = useLang();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (lang !== "en") return;
    try {
      if (localStorage.getItem("karios_site_lang")) return;
    } catch {
      return;
    }
    if ((navigator.languages ?? [navigator.language]).some((l) => l?.toLowerCase().startsWith("fr"))) setShow(true);
  }, [lang]);
  if (!show) return null;
  const target = alternatePath(path)?.fr ?? "/fr";
  const dismiss = (choice: Lang) => {
    try {
      localStorage.setItem("karios_site_lang", choice);
    } catch {
      /* private mode */
    }
    setShow(false);
  };
  return (
    <div className="flex items-center justify-center gap-4 bg-primary px-5 py-2 text-sm text-white">
      <span>Ce site est aussi disponible en français.</span>
      <a href={target} hrefLang="fr" onClick={() => dismiss("fr")} className="font-semibold underline">
        Voir en français
      </a>
      <button onClick={() => dismiss("en")} className="text-white/70 hover:text-white" aria-label="Close">
        <X className="size-4" />
      </button>
    </div>
  );
}

export function SitePage({ children, darkHeader, lang = "en" }: { children: ReactNode; darkHeader?: boolean; lang?: Lang }) {
  return (
    <LangProvider lang={lang}>
      <div lang={lang} className="min-h-screen bg-white text-foreground [font-size:15px]">
        <FrenchSuggestion />
        <SiteHeader dark={darkHeader} />
        <main>{children}</main>
        <SiteFooter />
      </div>
    </LangProvider>
  );
}

export function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <div className={cn("inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]", light ? "text-[#7cc7db]" : "text-primary")}>
      <span className="inline-flex gap-0.5">
        <span className="h-2.5 w-2 rounded-[2px] bg-[#E13B2D]" />
        <span className="h-2.5 w-2 rounded-[2px] bg-[#F5A623]" />
        <span className="h-2.5 w-2 rounded-[2px] bg-[#2BB673]" />
      </span>
      {children}
    </div>
  );
}
