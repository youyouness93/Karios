import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Activity, ArrowLeft, Bell, BellRing, Building2, Inbox, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { toast } from "sonner";
import { KariosWordmark } from "@/components/brand/KariosLogo";
import { hqSavePush, hqTestNotification, hqWhoAmI } from "@/lib/hq.functions";
import { getVapidPublicKey } from "@/lib/push.functions";
import { ensureServiceWorker, isPushSupported } from "@/lib/push-browser";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/hq")({
  head: () => ({ meta: [{ title: "Karios HQ" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: HqLayout,
});

const NAV = [
  { to: "/hq", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/hq/leads", label: "Demo requests", icon: Inbox },
  { to: "/hq/customers", label: "Customers", icon: Building2 },
  { to: "/hq/activity", label: "Activity log", icon: Activity },
] as const;

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function HqLayout() {
  const who = useServerFn(hqWhoAmI);
  const q = useQuery({ queryKey: ["hq-whoami"], queryFn: () => who(), retry: false });
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);

  if (q.isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>;
  if (!q.data?.isPlatformAdmin) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6 text-center">
        <div>
          <KariosWordmark tone="dark" size={28} />
          <h1 className="mt-6 text-lg font-semibold">Karios HQ is restricted</h1>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            This account is not a platform administrator. Add its email to PLATFORM_ADMIN_EMAILS to give it access.
          </p>
          <a href="/app" className="mt-5 inline-block text-sm font-semibold text-primary hover:underline">Back to the app</a>
        </div>
      </div>
    );
  }

  const nav = (
    <nav className="flex flex-col gap-0.5 p-2">
      {NAV.map((n) => {
        const active = "exact" in n ? path === n.to || path === `${n.to}/` : path.startsWith(n.to);
        const Icon = n.icon;
        return (
          <Link
            key={n.to}
            to={n.to}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded px-3 py-2 text-[13px] font-medium transition",
              active ? "bg-white/12 text-white" : "text-bar-muted hover:bg-white/6 hover:text-white",
            )}
          >
            <Icon className="size-4" />
            {n.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-background text-[13px] text-foreground">
      <header className="sticky top-0 z-30 flex h-12 items-center gap-3 bg-bar px-4 text-white">
        <button className="lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <Link to="/hq" className="flex items-center gap-2.5">
          <KariosWordmark tone="light" size={22} />
          <span className="rounded-sm bg-[#E13B2D] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">HQ</span>
        </Link>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs text-bar-muted sm:inline">{q.data.email}</span>
          <NotifyButton />
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.replace("/auth");
            }}
            className="text-bar-muted hover:text-white"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>
      <div className="flex">
        <aside className={cn("fixed inset-y-12 left-0 z-20 w-56 shrink-0 bg-bar lg:sticky lg:top-12 lg:block lg:h-[calc(100vh-3rem)]", open ? "block" : "hidden")}>
          {nav}
          <a href="/app" className="mx-2 mt-4 flex items-center gap-2 px-3 py-2 text-xs text-bar-muted hover:text-white">
            <ArrowLeft className="size-3.5" /> Back to the app
          </a>
        </aside>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function NotifyButton() {
  const save = useServerFn(hqSavePush);
  const test = useServerFn(hqTestNotification);
  const [busy, setBusy] = useState(false);
  async function enable() {
    setBusy(true);
    try {
      if (!isPushSupported()) throw new Error("This browser does not support notifications. On iPhone, add Karios to the home screen first.");
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications were not allowed.");
      const reg = await ensureServiceWorker();
      if (!reg) throw new Error("Could not register the notification service.");
      const { publicKey } = await getVapidPublicKey();
      if (!publicKey) throw new Error("Push keys are not configured on the server.");
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) as unknown as BufferSource }));
      const j = sub.toJSON();
      await save({ data: { endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "", userAgent: navigator.userAgent } });
      const r = await test();
      toast.success(`Notifications on for this device. Test sent${r.email ? " (push + email)" : " (push only: email is not configured)"}.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const granted = typeof Notification !== "undefined" && Notification.permission === "granted";
  return (
    <button onClick={enable} disabled={busy} className="flex items-center gap-1.5 rounded border border-white/20 px-2 py-1 text-xs text-white/85 hover:bg-white/10" title="Get a notification on this device for every new demo request">
      {granted ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
      <span className="hidden sm:inline">{busy ? "…" : granted ? "Test notifications" : "Notify this device"}</span>
    </button>
  );
}
