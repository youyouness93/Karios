import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { KariosWordmark } from "@/components/brand/KariosLogo";
import { useSession } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Product", hash: "product" },
  { to: "/", label: "How it works", hash: "how-it-works" },
  { to: "/pricing", label: "Pricing" },
  { to: "/docs", label: "Docs" },
] as const;

export function SiteHeader({ dark = false }: { dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const session = useSession();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const fg = dark ? "text-white/80 hover:text-white" : "text-muted-foreground hover:text-foreground";
  return (
    <header className={cn("sticky top-0 z-40 border-b backdrop-blur", dark ? "border-white/10 bg-bar/90" : "border-border bg-white/90")}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link to="/" aria-label="Karios home" className="shrink-0">
          <KariosWordmark tone={dark ? "light" : "dark"} size={28} />
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
          {NAV.map((n) => (
            <Link
              key={n.label}
              to={n.to}
              hash={"hash" in n ? n.hash : undefined}
              className={cn(fg, path !== "/" && path.startsWith(n.to) && n.to !== "/" && (dark ? "text-white" : "text-foreground"))}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-3 md:flex">
          {session ? (
            <a href="/app" className={cn("text-sm font-medium", fg)}>
              Open the app
            </a>
          ) : (
            <a href="/auth" className={cn("text-sm font-medium", fg)}>
              Sign in
            </a>
          )}
          <Link to="/demo" className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-110">
            Book a demo
          </Link>
        </div>
        <button className={cn("ml-auto md:hidden", dark ? "text-white" : "text-foreground")} onClick={() => setOpen((o) => !o)} aria-label="Menu">
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      {open && (
        <div className={cn("border-t px-5 pb-5 pt-2 md:hidden", dark ? "border-white/10 bg-bar" : "border-border bg-white")}>
          {NAV.map((n) => (
            <Link key={n.label} to={n.to} hash={"hash" in n ? n.hash : undefined} onClick={() => setOpen(false)} className={cn("block py-2.5 text-base font-medium", dark ? "text-white" : "text-foreground")}>
              {n.label}
            </Link>
          ))}
          <a href={session ? "/app" : "/auth"} className={cn("block py-2.5 text-base font-medium", dark ? "text-white" : "text-foreground")}>
            {session ? "Open the app" : "Sign in"}
          </a>
          <Link to="/demo" onClick={() => setOpen(false)} className="mt-2 flex h-11 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
            Book a demo
          </Link>
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-bar text-bar-muted">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <KariosWordmark tone="light" size={28} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            Breakdown response and maintenance platform for manufacturing plants. Made in Canada.
          </p>
          <a href="mailto:contact@karios.ca" className="mt-4 inline-block text-sm text-white hover:underline">contact@karios.ca</a>
        </div>
        <FooterCol
          title="Product"
          links={[
            ["How it works", "/#how-it-works"],
            ["Pricing", "/pricing"],
            ["Book a demo", "/demo"],
            ["Sign in", "/auth"],
          ]}
        />
        <FooterCol
          title="Resources"
          links={[
            ["Documentation", "/docs"],
            ["Getting started", "/docs/getting-started"],
            ["KPI definitions", "/docs/kpis"],
            ["Security", "/docs/security"],
          ]}
        />
        <FooterCol
          title="Company"
          links={[
            ["Privacy policy", "/legal/privacy"],
            ["Terms of service", "/legal/terms"],
            ["Contact us", "mailto:contact@karios.ca"],
          ]}
        />
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs">
          <span>© {new Date().getFullYear()} Karios. All rights reserved.</span>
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
            <a href={href} className="transition hover:text-white">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SitePage({ children, darkHeader }: { children: ReactNode; darkHeader?: boolean }) {
  return (
    <div className="min-h-screen bg-white text-foreground [font-size:15px]">
      <SiteHeader dark={darkHeader} />
      <main>{children}</main>
      <SiteFooter />
    </div>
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
