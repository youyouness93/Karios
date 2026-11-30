import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Clock, Users, ShieldAlert, Settings, CalendarDays, BarChart3, RefreshCcw, ArrowRight } from "lucide-react";
import { categoriesOf, fetchMachines, type Machine, type MachineCategory } from "@/lib/andon";
import { listStationsPublic } from "@/lib/stations.functions";
import { fetchTechnicians, fetchBreaks, computeStatus } from "@/lib/technicians";
import { fetchLicenseTypes } from "@/lib/licenses";
import { supabase } from "@/integrations/supabase/client";
import { syncToSheet } from "@/lib/sheets-sync.functions";
import { AssignTechniciansButton } from "@/components/admin/AssignTechniciansButton";
import { currentOrg } from "@/lib/current-org";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cockpit — Karios" },
      { name: "description", content: "Admin control station: live machine status, technicians and quick actions." },
    ],
  }),
  component: Cockpit,
});

function Cockpit() {
  const { data: machines } = useQuery({ queryKey: ["machines"], queryFn: fetchMachines, refetchInterval: 15_000 });
  const { data: technicians } = useQuery({ queryKey: ["technicians"], queryFn: fetchTechnicians, refetchInterval: 30_000 });
  const { data: breaks } = useQuery({ queryKey: ["technician-breaks"], queryFn: fetchBreaks, refetchInterval: 60_000 });
  const { data: licenseTypes } = useQuery({ queryKey: ["license-types-active"], queryFn: () => fetchLicenseTypes(true) });
  const { data: techLicenses } = useQuery({
    queryKey: ["all-technician-licenses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("technician_licenses").select("*");
      if (error) throw error;
      return data as unknown as { expires_on: string | null; technician_id: string; license_type_id: string }[];
    },
    refetchInterval: 5 * 60_000,
  });

  const now = useMemo(() => new Date(), [machines, breaks, technicians]);

  const mlist = machines ?? [];
  const down = mlist.filter((m) => m.status === "down");
  const repairing = mlist.filter((m) => m.status === "under_repair");
  const running = mlist.filter((m) => m.status === "running");

  const techStats = useMemo(() => {
    if (!technicians) return { available: 0, busy: 0, onBreak: 0, off: 0, total: 0 };
    const active = technicians.filter((t) => t.active);
    let available = 0, busy = 0, onBreak = 0, off = 0;
    for (const t of active) {
      const s = computeStatus(t, (breaks ?? []).filter((b) => b.technician_id === t.id), mlist, now);
      if (s.status === "available") available++;
      else if (s.status === "busy") busy++;
      else if (s.status === "on_break") onBreak++;
      else off++;
    }
    return { available, busy, onBreak, off, total: active.length };
  }, [technicians, breaks, mlist, now]);

  const licenseAlerts = useMemo(() => {
    if (!techLicenses || !technicians) return { expired: 0, soon: 0, missing: 0 };
    const activeTechs = technicians.filter((t) => t.active);
    const activeTypeIds = new Set((licenseTypes ?? []).map((l) => l.id));
    let expired = 0, soon = 0, missing = 0;
    const byKey = new Map<string, string | null>();
    for (const r of techLicenses) byKey.set(`${r.technician_id}:${r.license_type_id}`, r.expires_on);
    for (const t of activeTechs) {
      for (const ltId of activeTypeIds) {
        const k = `${t.id}:${ltId}`;
        if (!byKey.has(k)) { missing++; continue; }
        const exp = byKey.get(k);
        if (!exp) continue;
        const days = Math.ceil((new Date(exp + "T00:00:00").getTime() - now.getTime()) / 86400000);
        if (days < 0) expired++;
        else if (days <= 30) soon++;
      }
    }
    return { expired, soon, missing };
  }, [techLicenses, technicians, licenseTypes, now]);

  return (
    <div className="mx-auto max-w-[1600px] p-4 sm:p-6 space-y-6">
      <div className="flex items-center gap-4">
        <img
          src={"/karios-logo.svg"}
          alt="Karios"
          className="h-14 w-14 rounded-lg object-contain shadow-sm"
        />
        <div>
          <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-wider">Cockpit</h1>
          <p className="text-sm text-muted-foreground">{currentOrg()?.name ?? "Karios"} · Live overview · auto-refresh every 15 s</p>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Machines down"
          value={down.length}
          sub={`${repairing.length} under repair · ${running.length} running`}
          tone={down.length > 0 ? "danger" : "ok"}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <KpiCard
          label="Awaiting ack"
          value={down.filter((m) => !m.acknowledged_at).length}
          sub="breakdowns not acknowledged"
          tone={down.filter((m) => !m.acknowledged_at).length > 0 ? "warn" : "ok"}
          icon={<Clock className="h-5 w-5" />}
        />
        <KpiCard
          label="Technicians"
          value={`${techStats.available}/${techStats.total}`}
          sub={`${techStats.busy} busy · ${techStats.onBreak} break · ${techStats.off} off`}
          tone="info"
          icon={<Users className="h-5 w-5" />}
          to="/technicians"
        />
        <KpiCard
          label="License alerts"
          value={licenseAlerts.expired + licenseAlerts.soon}
          sub={`${licenseAlerts.expired} expired · ${licenseAlerts.soon} <30d · ${licenseAlerts.missing} missing`}
          tone={licenseAlerts.expired > 0 ? "danger" : licenseAlerts.soon > 0 ? "warn" : "ok"}
          icon={<ShieldAlert className="h-5 w-5" />}
          to="/technicians"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6">
        {/* Live grid */}
        <div className="space-y-6">
          {categoriesOf(mlist).map((c) => {
            const list = mlist.filter((m) => m.category === c.key);
            if (!list.length) return null;
            return (
              <section key={c.key} className="rounded-xl border-2 border-border bg-card p-4 sm:p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider">{c.label}</h2>
                  <Link
                    to="/board/$category"
                    params={{ category: c.key }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Open board <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {list.map((m) => <MachineTile key={m.id} m={m} />)}
                </div>
              </section>
            );
          })}
          <StationsRail />
        </div>


        {/* Quick actions */}
        <aside className="space-y-3 lg:sticky lg:top-20 self-start">
          <div className="rounded-xl border-2 border-border bg-card p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Quick actions</h3>
            <QuickLink to="/settings" icon={<Settings className="h-4 w-4" />} label="Settings" />
            <QuickLink to="/technicians" icon={<Users className="h-4 w-4" />} label="Technicians" />
            <QuickLink to="/technicians/planning" icon={<CalendarDays className="h-4 w-4" />} label="Planning" />
            <QuickLink
              to="/report/$date"
              params={{ date: todayStr() }}
              icon={<BarChart3 className="h-4 w-4" />}
              label="Today's report"
            />
            <SyncSheetsButton />
          </div>

          {down.length > 0 && (
            <div className="rounded-xl border-2 border-destructive/40 bg-destructive/5 p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-destructive">Active breakdowns</h3>
              {down.map((m) => {
                const assignedCount = m.assigned_technician_ids?.length ?? 0;
                return (
                  <div key={m.id} className="rounded-md bg-background p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to="/machine/$id"
                        params={{ id: Number(m.id) }}
                        className="font-semibold truncate text-sm hover:underline"
                      >
                        {m.name}
                      </Link>
                      <span className="text-[10px] uppercase font-bold text-destructive shrink-0">
                        {m.acknowledged_at ? "ack" : assignedCount > 0 ? "assigned" : "wait"}
                      </span>
                    </div>
                    {!m.acknowledged_at && (
                      <AssignTechniciansButton machine={m} label="Assign technicians" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function KpiCard({
  label, value, sub, tone, icon, to,
}: {
  label: string;
  value: number | string;
  sub: string;
  tone: "ok" | "warn" | "danger" | "info";
  icon: React.ReactNode;
  to?: string;
}) {
  const toneCls =
    tone === "danger" ? "border-destructive/40 bg-destructive/5" :
    tone === "warn" ? "border-amber-500/40 bg-amber-500/5" :
    tone === "info" ? "border-primary/30 bg-primary/5" :
    "border-border bg-card";
  const iconTone =
    tone === "danger" ? "text-destructive" :
    tone === "warn" ? "text-amber-600 dark:text-amber-400" :
    tone === "info" ? "text-primary" :
    "text-muted-foreground";

  const body = (
    <div className={`rounded-xl border-2 ${toneCls} p-4 h-full flex flex-col gap-1 transition hover:shadow-md`}>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</span>
        <span className={iconTone}>{icon}</span>
      </div>
      <div className="text-3xl font-black tabular-nums">{value}</div>
      <div className="text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
  if (to) return <Link to={to}>{body}</Link>;
  return body;
}

function MachineTile({ m }: { m: Machine }) {
  const tone =
    m.status === "down" ? "border-destructive bg-destructive/10 text-destructive" :
    m.status === "under_repair" ? "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300" :
    m.status === "pm" ? "border-status-pm bg-status-pm/10 text-foreground" :
    "border-emerald-600/30 bg-emerald-500/5 text-foreground";
  const label =
    m.status === "down" ? (m.acknowledged_at ? "ACK" : "DOWN") :
    m.status === "under_repair" ? "REPAIR" : m.status === "pm" ? "PM" : "OK";

  return (
    <Link
      to="/machine/$id"
      params={{ id: Number(m.id) }}
      className={`group relative rounded-lg border-2 p-3 text-left transition hover:shadow-md ${tone}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-bold text-sm truncate text-foreground">{m.name}</div>
        <span
          className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
            m.status === "down" ? "bg-destructive text-destructive-foreground animate-pulse" :
            m.status === "under_repair" ? "bg-amber-500 text-white" :
            m.status === "pm" ? "bg-status-pm text-status-pm-foreground" :
            "bg-emerald-600 text-white"
          }`}
        >
          {label}
        </span>
      </div>
      {m.status !== "running" && m.technician_names?.length > 0 && (
        <div className="text-[10px] text-muted-foreground mt-1 truncate">
          {m.technician_names.join(", ")}
        </div>
      )}
    </Link>
  );
}

function QuickLink({
  to, params, icon, label,
}: {
  to: string;
  params?: Record<string, string>;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      to={to as never}
      params={params as never}
      className="flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-semibold hover:bg-accent transition"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span>{label}</span>
      <ArrowRight className="h-3.5 w-3.5 ml-auto opacity-50" />
    </Link>
  );
}

function SyncSheetsButton() {
  const sync = useServerFn(syncToSheet);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function onClick() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await sync();
      if (res.ok) setMsg({ kind: "ok", text: `Synced ${res.machines} machines, ${res.history} rows.` });
      else setMsg({ kind: "err", text: res.error ?? "Sync failed" });
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 4000);
    }
  }
  return (
    <>
      <button
        onClick={onClick}
        disabled={busy}
        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm font-semibold hover:bg-accent transition disabled:opacity-50"
      >
        <RefreshCcw className={`h-4 w-4 text-muted-foreground ${busy ? "animate-spin" : ""}`} />
        <span>{busy ? "Syncing…" : "Sync Sheets"}</span>
      </button>
      {msg && (
        <p className={`text-[11px] px-2.5 ${msg.kind === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
          {msg.text}
        </p>
      )}
    </>
  );
}

function StationsRail() {
  const list = useServerFn(listStationsPublic);
  const org = currentOrg()?.slug ?? "";
  const { data } = useQuery({
    queryKey: ["stations-public", org],
    queryFn: () => list({ data: { orgSlug: org } }),
    enabled: !!org,
    refetchInterval: 60_000,
  });
  if (!data || data.length === 0) return null;
  return (
    <section className="rounded-xl border-2 border-border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-bold uppercase tracking-wider">Stations</h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {data.map((s) => (
          <Link
            key={s.id}
            to="/station/$org/$code"
            params={{ org, code: s.code }}
            className="rounded-lg border-2 border-border bg-background p-3 hover:border-primary transition"
          >
            <div className="text-xl font-black uppercase tracking-widest">{s.code}</div>
            <div className="text-xs text-muted-foreground truncate">{s.name}</div>
          </Link>
        ))}
      </div>
    </section>
  );
}
