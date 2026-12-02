import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KioskHeatmap } from "@/components/kiosk/KioskHeatmap";
import { KioskLock, clearKioskSession, readKioskSession, type KioskSession } from "@/components/kiosk/KioskLock";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KariosLogo } from "@/components/brand/KariosLogo";
import { setCurrentOrg } from "@/lib/current-org";

import { tx } from "@/lib/i18n";
import { useCompanyLanguage } from "@/lib/i18n/sync";
export const Route = createFileRoute("/kiosk")({
  head: () => ({ meta: [
    { title: tx("Live Machine Heatmap — Karios") },
    { name: "description", content: "Live status and downtime of every machine on the kiosk display." },
    { property: "og:title", content: "Live Machine Heatmap — Karios" },
    { property: "og:description", content: "Live status and downtime of every machine on the kiosk display." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: KioskPage,
});

function KioskPage() {
  // undefined = loading, null = locked
  const [session, setSession] = useState<KioskSession | null | undefined>(undefined);
  const unlocked = session === undefined ? null : session !== null;
  const [clock, setClock] = useState(() => new Date());
  useCompanyLanguage(session?.org);

  useEffect(() => {
    setSession(readKioskSession());
  }, []);

  useEffect(() => {
    if (session) setCurrentOrg({ id: null, name: session.name, slug: session.org, timezone: session.timezone });
  }, [session]);

  useEffect(() => {
    if (!unlocked) return;
    const t = setInterval(() => setClock(new Date()), 1000);
    // soft auto-reload every 30 min to avoid drift on a wall display
    const reload = setTimeout(() => window.location.reload(), 30 * 60 * 1000);
    return () => {
      clearInterval(t);
      clearTimeout(reload);
    };
  }, [unlocked]);

  if (unlocked === null) return <div className="theme-dark min-h-screen bg-background" />;
  if (!session) return <div className="theme-dark"><KioskLock onUnlock={setSession} /></div>;

  function lock() {
    clearKioskSession();
    setSession(null);
  }

  return (
    <div className="theme-dark flex h-screen h-[100dvh] min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <header className="shrink-0 border-b border-border bg-background">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <KariosLogo tone="light" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            <h1 className="truncate text-sm font-black uppercase sm:text-xl">
              {tx("{0} · Live", [session.name])}
            </h1>
          </div>
           <div className="flex shrink-0 items-center gap-1 sm:gap-3">
             <span className="font-mono text-sm font-bold tabular-nums sm:text-xl">
              {clock.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: session.timezone })}
            </span>
             <Button
               variant="ghost"
               size="icon"
              onClick={lock}
               className="text-muted-foreground hover:text-foreground"
              title={tx("Lock kiosk")}
              aria-label={tx("Lock kiosk")}
            >
              <Lock className="w-4 h-4" />
             </Button>
          </div>
        </div>
      </header>
       <main className="flex min-h-0 flex-1 flex-col p-2 sm:p-3">
         <KioskHeatmap now={clock} session={session} />
      </main>
    </div>
  );
}
