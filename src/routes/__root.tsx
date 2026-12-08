import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useRouterState,
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useMyRole } from "@/hooks/use-auth";
import { AppShell } from "@/components/shell/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { getRememberedStation } from "@/lib/station-memory";
import { setCurrentOrg } from "@/lib/current-org";
import { langOfPath } from "@/components/site/i18n";

import { tx } from "@/lib/i18n";
import { useSignedInLanguage } from "@/lib/i18n/sync";
/** Public marketing site: karios.ca, /pricing, /docs, /demo, /legal. */
export function isMarketingPath(p: string) {
  return p === "/" || p === "/fr" || p.startsWith("/fr/") || p === "/pricing" || p === "/demo" || p === "/docs" || p.startsWith("/docs/") || p.startsWith("/legal/");
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{tx("Page not found")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {tx("The page you're looking for doesn't exist or has been moved.")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tx("Go home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {tx("This page didn't load")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {tx("Something went wrong on our end. You can try refreshing or head back home.")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tx("Try again")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {tx("Go home")}
          </a>
        </div>
      </div>
    </div>
  );
}



export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#1c2733" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Karios" },
      { title: tx("Karios — Andon & maintenance response") },
      { name: "description", content: "Karios gets broken-down machines running again fast: operator alerts, technician dispatch and escalation, downtime KPIs." },
      { property: "og:title", content: "Karios — Andon & maintenance response" },
      { property: "og:description", content: "Karios gets broken-down machines running again fast: operator alerts, technician dispatch and escalation, downtime KPIs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Karios — Andon & maintenance response" },
      { name: "twitter:description", content: "Karios gets broken-down machines running again fast: operator alerts, technician dispatch and escalation, downtime KPIs." },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/svg+xml", href: "/karios-logo.svg" },
      { rel: "icon", type: "image/png", href: "/icon-512.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <html lang={langOfPath(pathname)}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // App screens render on the client only: their language comes from this device
  // (localStorage), which the server cannot see. The public site stays server-rendered.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted && !isMarketingPath(pathname)) return <div className="min-h-screen bg-background" />;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <AdminChrome>
          <Outlet />
        </AdminChrome>
      </AuthGate>
      <Toaster position="top-center" richColors closeButton duration={15000} />
    </QueryClientProvider>
  );
}

function AdminChrome({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = router.state.location.pathname;
  const session = useSession();
  const { data: roleData } = useMyRole(session ?? null);
  const isPublicScreen =
    isMarketingPath(pathname) ||
    pathname.startsWith("/hq") ||
    pathname === "/auth" || pathname === "/signup" || pathname === "/kiosk" || pathname.startsWith("/station/");
  const showShell = !!session && roleData?.role === "admin" && !isPublicScreen;
  return showShell ? <AppShell>{children}</AppShell> : <>{children}</>;
}

function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = router.state.location.pathname;
  const session = useSession();
  const { data: roleData } = useMyRole(session ?? null);

  const isAuthRoute = pathname === "/auth";
  const isSignupRoute = pathname === "/signup";
  const isKioskRoute = pathname === "/kiosk";
  const isStationRoute = pathname.startsWith("/station/");

  // Make the organization (name, time zone) available to the whole client.
  useEffect(() => {
    if (roleData?.organization) setCurrentOrg(roleData.organization);
  }, [roleData?.organization]);

  // Interface language: the user's own choice, else the company's (not on the public site, HQ or sign-up).
  useSignedInLanguage(
    session?.user.user_metadata?.lang,
    roleData?.organization?.language,
    // Kiosk and station screens follow the language of the company they show, not the signed-in user.
    !!roleData?.organization &&
      !isMarketingPath(pathname) &&
      !pathname.startsWith("/hq") &&
      !isSignupRoute &&
      !isKioskRoute &&
      !isStationRoute,
  );

  // Kiosk & station boards are public (PIN-gated) — bypass auth checks
  if (isKioskRoute || isStationRoute) return <>{children}</>;

  // Marketing pages are public for everyone, signed in or not.
  if (isMarketingPath(pathname)) return <>{children}</>;

  // Loading session
  if (session === undefined) {
    return <FullscreenMessage>{tx("Loading…")}</FullscreenMessage>;
  }

  // Not signed in
  if (!session) {
    if (isSignupRoute) return <>{children}</>;
    if (typeof window !== "undefined") {
      const station = getRememberedStation();
      if (station) {
        window.location.replace(
          `/station/${encodeURIComponent(station.org)}/${encodeURIComponent(station.code)}`,
        );
        return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
      }
    }
    if (isAuthRoute) return <>{children}</>;
    if (typeof window !== "undefined") {
      // Come back to Karios HQ after signing in.
      if (pathname.startsWith("/hq")) {
        try {
          sessionStorage.setItem("karios_after_auth", pathname);
        } catch {
          /* private mode */
        }
      }
      window.location.replace("/auth");
    }
    return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
  }


  // Karios HQ: any signed-in account may open it; the server checks PLATFORM_ADMIN_EMAILS.
  if (pathname.startsWith("/hq")) return <>{children}</>;

  // Signed in but on /auth or /signup → redirect by role
  if (isAuthRoute || isSignupRoute) {
    let back: string | null = null;
    try {
      back = typeof window !== "undefined" ? sessionStorage.getItem("karios_after_auth") : null;
      if (back) sessionStorage.removeItem("karios_after_auth");
    } catch {
      /* private mode */
    }
    if (back && back.startsWith("/hq")) {
      window.location.replace(back);
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
    if (roleData?.role === "machine" && roleData.machineId != null) {
      if (typeof window !== "undefined") window.location.replace(`/machine/${roleData.machineId}`);
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
    if (roleData?.role === "technician") {
      if (typeof window !== "undefined") window.location.replace("/me");
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
    if (roleData?.role === "executive") {
      if (typeof window !== "undefined") window.location.replace("/executive");
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
    if (roleData?.role === "admin") {
      if (typeof window !== "undefined") window.location.replace("/app");
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
    return <>{children}</>;
  }

  // Role-based routing: machine users can only access their own /machine/:id
  if (roleData?.role === "machine" && roleData.machineId != null) {
    const allowed = pathname === `/machine/${roleData.machineId}`;
    if (!allowed) {
      if (typeof window !== "undefined") window.location.replace(`/machine/${roleData.machineId}`);
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
  }

  // Technicians can only access /me
  if (roleData?.role === "technician") {
    const allowed = pathname === "/me" || pathname.startsWith("/me/");
    if (!allowed) {
      if (typeof window !== "undefined") window.location.replace("/me");
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
  }

  // Executives can only access the executive portal
  if (roleData?.role === "executive") {
    const allowed = pathname === "/executive" || pathname.startsWith("/executive/");
    if (!allowed) {
      if (typeof window !== "undefined") window.location.replace("/executive");
      return <FullscreenMessage>{tx("Redirecting…")}</FullscreenMessage>;
    }
  }

  // Role not yet loaded → show neutral loader instead of flashing wrong content
  if (roleData === undefined) {
    return <FullscreenMessage>{tx("Loading…")}</FullscreenMessage>;
  }

  // Signed in but no role assigned at all
  if (roleData && roleData.role === null) {
    return (
      <FullscreenMessage>
        <div className="space-y-3 text-center">
          <p>
            {roleData.organization
              ? tx("This account has no role assigned. Contact your administrator.")
              : tx("This account is not attached to a company. Contact your administrator.")}
          </p>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.replace("/auth");
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            {tx("Sign out")}
          </button>
        </div>
      </FullscreenMessage>
    );
  }

  return <>{children}</>;
}

function FullscreenMessage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-8 text-sm text-muted-foreground">
      {children}
    </div>
  );
}
