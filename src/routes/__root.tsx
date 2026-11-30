import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useMyRole } from "@/hooks/use-auth";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import { Toaster } from "@/components/ui/sonner";
import { getRememberedStationCode } from "@/lib/station-memory";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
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
      { name: "theme-color", content: "#0b0f14" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "MSRB" },
      { title: "Mansteel Rebar — Andon" },
      { name: "description", content: "Mansteel Rebar Andon system for managing machine breakdowns with operator and technician interfaces." },
      { name: "author", content: "Mansteel Rebar" },
      { property: "og:title", content: "Mansteel Rebar — Andon" },
      { property: "og:description", content: "Mansteel Rebar Andon system for managing machine breakdowns with operator and technician interfaces." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Mansteel Rebar — Andon" },
      { name: "twitter:description", content: "Mansteel Rebar Andon system for managing machine breakdowns with operator and technician interfaces." },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", type: "image/png", href: "/icon-512.png" },
      { rel: "apple-touch-icon", href: "/icon-512.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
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
  const isPublicScreen = pathname === "/auth" || pathname === "/kiosk" || pathname.startsWith("/station/");
  const showTopbar = !!session && roleData?.role === "admin" && !isPublicScreen;
  return (
    <>
      {showTopbar && <AdminTopbar />}
      {children}
    </>
  );
}

function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = router.state.location.pathname;
  const session = useSession();
  const { data: roleData } = useMyRole(session ?? null);

  const isAuthRoute = pathname === "/auth";
  const isKioskRoute = pathname === "/kiosk";
  const isStationRoute = pathname.startsWith("/station/");

  // Kiosk & station boards are public (PIN-gated) — bypass auth checks
  if (isKioskRoute || isStationRoute) return <>{children}</>;

  // Loading session
  if (session === undefined) {
    return <FullscreenMessage>Loading…</FullscreenMessage>;
  }

  // Not signed in
  if (!session) {
    if (typeof window !== "undefined") {
      const stationCode = getRememberedStationCode();
      if (stationCode) {
        window.location.replace(`/station/${encodeURIComponent(stationCode)}`);
        return <FullscreenMessage>Redirecting…</FullscreenMessage>;
      }
    }
    if (isAuthRoute) return <>{children}</>;
    if (typeof window !== "undefined") window.location.replace("/auth");
    return <FullscreenMessage>Redirecting…</FullscreenMessage>;
  }


  // Signed in but on /auth → redirect by role
  if (isAuthRoute) {
    if (roleData?.role === "machine" && roleData.machineId != null) {
      if (typeof window !== "undefined") window.location.replace(`/machine/${roleData.machineId}`);
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
    if (roleData?.role === "technician") {
      if (typeof window !== "undefined") window.location.replace("/me");
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
    if (roleData?.role === "executive") {
      if (typeof window !== "undefined") window.location.replace("/executive");
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
    if (roleData?.role === "admin") {
      if (typeof window !== "undefined") window.location.replace("/");
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
    return <>{children}</>;
  }

  // Role-based routing: machine users can only access their own /machine/:id
  if (roleData?.role === "machine" && roleData.machineId != null) {
    const allowed = pathname === `/machine/${roleData.machineId}`;
    if (!allowed) {
      if (typeof window !== "undefined") window.location.replace(`/machine/${roleData.machineId}`);
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
  }

  // Technicians can only access /me
  if (roleData?.role === "technician") {
    const allowed = pathname === "/me" || pathname.startsWith("/me/");
    if (!allowed) {
      if (typeof window !== "undefined") window.location.replace("/me");
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
  }

  // Executives can only access the executive portal
  if (roleData?.role === "executive") {
    const allowed = pathname === "/executive" || pathname.startsWith("/executive/");
    if (!allowed) {
      if (typeof window !== "undefined") window.location.replace("/executive");
      return <FullscreenMessage>Redirecting…</FullscreenMessage>;
    }
  }

  // Role not yet loaded → show neutral loader instead of flashing wrong content
  if (roleData === undefined) {
    return <FullscreenMessage>Loading…</FullscreenMessage>;
  }

  // Signed in but no role assigned at all
  if (roleData && roleData.role === null) {
    return (
      <FullscreenMessage>
        <div className="space-y-3 text-center">
          <p>This account has no role assigned. Contact your administrator.</p>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.replace("/auth");
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Sign out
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
