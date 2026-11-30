import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bell, BellOff, CheckCircle2, XCircle, Circle, Coffee, Wrench, Activity,
  Trophy, Timer, Zap, TrendingUp, RefreshCw, Users,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Legend,
} from "recharts";
import {
  getTechnicianLiveStatus, getTechnicianKpis, getNotificationKpis,
  type LiveTechRow, type KpiResult, type TechKpi,
  type NotifKpiResult, type NotifTechKpi,
} from "@/lib/admin-dashboard.functions";
import { orgTz } from "@/lib/current-org";

export const Route = createFileRoute("/admin/technicians-dashboard")({
  head: () => ({ meta: [{ title: "Technicians dashboard — Karios" }] }),
  component: Page,
});

type RangeKey = "24h" | "7d" | "30d" | "90d";
const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "24h", label: "24h", days: 1 },
  { key: "7d", label: "7d", days: 7 },
  { key: "30d", label: "30d", days: 30 },
  { key: "90d", label: "90d", days: 90 },
];

function fmtDuration(sec: number | null): string {
  if (sec == null) return "—";
  if (sec < 60) return `${Math.round(sec)}s`;
  const min = sec / 60;
  if (min < 60) return `${min.toFixed(1)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min - h * 60);
  return `${h}h${String(m).padStart(2, "0")}`;
}
function fmtPct(n: number | null): string {
  if (n == null) return "—";
  return `${(n * 100).toFixed(0)}%`;
}
function fmtAbs(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: orgTz(),
    year: "numeric", month: "short", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
}
function relative(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function Page() {
  const [range, setRange] = useState<RangeKey>("7d");
  const days = RANGES.find((r) => r.key === range)?.days ?? 7;
  const { fromIso, toIso } = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 3600 * 1000);
    return { fromIso: from.toISOString(), toIso: to.toISOString() };
  }, [days]);

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-[1600px] p-4 sm:p-6 space-y-6">
        <header className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-wider flex items-center gap-2">
              <Users className="h-6 w-6" /> Technicians dashboard
            </h1>
            <p className="text-sm text-muted-foreground">Live status & performance KPIs</p>
          </div>
          <div className="flex gap-1 rounded-md border border-border p-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded ${
                  range === r.key ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </header>

        <LiveSection />
        <KpiSection fromIso={fromIso} toIso={toIso} rangeLabel={RANGES.find((r) => r.key === range)?.label ?? ""} />
      </main>
    </div>
  );
}

// ---------- Live section ----------
function LiveSection() {
  const fetcher = useServerFn(getTechnicianLiveStatus);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["admin-live-techs"],
    queryFn: () => fetcher(),
    refetchInterval: 15_000,
  });

  return (
    <section className="rounded-xl border-2 border-border bg-card">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div>
          <h2 className="font-black uppercase tracking-wider text-sm flex items-center gap-2">
            <Activity className="h-4 w-4" /> Live status
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Auto-refresh every 15s{data?.generatedAt ? ` — last updated ${relative(data.generatedAt)} (${fmtAbs(data.generatedAt)})` : ""}
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>
      {error ? (
        <div className="p-4 text-sm text-destructive">
          {error instanceof Error && error.message === "Forbidden"
            ? "Admin access required to view this dashboard."
            : "Loading error."}
        </div>
      ) : isLoading ? (
        <div className="p-6 text-sm text-muted-foreground">Loading…</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="text-left p-3">Technician</th>
                <th className="text-left p-3">Online</th>
                <th className="text-left p-3">Push</th>
                <th className="text-left p-3">On duty</th>
                <th className="text-left p-3">Busy</th>
                <th className="text-left p-3">Eligible</th>
                <th className="text-right p-3">Notifs (24h / 7d)</th>
                <th className="text-left p-3">Last notif</th>
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((r) => (
                <LiveRow key={r.id} row={r} />
              ))}
              {data?.rows.length === 0 && (
                <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">No active technicians</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function LiveRow({ row }: { row: LiveTechRow }) {
  const online = row.lastSignInAt
    ? Date.now() - new Date(row.lastSignInAt).getTime() < 24 * 3600 * 1000
    : false;
  return (
    <tr className="border-t border-border hover:bg-accent/30">
      <td className="p-3">
        <div className="flex items-center gap-2">
          <div
            className="grid h-8 w-8 place-items-center rounded-full text-[10px] font-bold text-white shrink-0"
            style={{ backgroundColor: row.color }}
          >
            {row.initials}
          </div>
          <div>
            <div className="font-semibold">{row.name}</div>
            {!row.hasAuthAccount && (
              <div className="text-[10px] text-muted-foreground">no account</div>
            )}
          </div>
        </div>
      </td>
      <td className="p-3">
        <span title={row.lastSignInAt ? fmtAbs(row.lastSignInAt) : "Never signed in"}><StatusPill on={online} onLabel={`Signed in ${relative(row.lastSignInAt)}`} offLabel={row.lastSignInAt ? `Signed in ${relative(row.lastSignInAt)}` : "Never signed in"} /></span>
      </td>
      <td className="p-3">
        {row.pushSubscriptions > 0 ? (
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <Bell className="h-3.5 w-3.5" /> {row.pushSubscriptions}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
            <BellOff className="h-3.5 w-3.5" /> 0
          </span>
        )}
      </td>
      <td className="p-3">
        {row.inShift ? (
          row.onBreak ? (
            <span className="inline-flex items-center gap-1 text-amber-600 text-xs font-semibold">
              <Coffee className="h-3.5 w-3.5" /> Break
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" /> On duty
            </span>
          )
        ) : (
          <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
            <Circle className="h-3.5 w-3.5" /> Off shift
          </span>
        )}
      </td>
      <td className="p-3">
        {row.busyOnMachines.length > 0 ? (
          <span className="inline-flex items-center gap-1 text-orange-600 text-xs font-semibold" title={row.busyOnMachines.join(", ")}>
            <Wrench className="h-3.5 w-3.5" /> {row.busyOnMachines[0]}
            {row.busyOnMachines.length > 1 && ` +${row.busyOnMachines.length - 1}`}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td className="p-3">
        {row.eligibleNow ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-bold">
            <CheckCircle2 className="h-3 w-3" /> OUI
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted text-muted-foreground px-2 py-0.5 text-[11px] font-semibold">
            <XCircle className="h-3 w-3" /> non
          </span>
        )}
      </td>
      <td className="p-3 text-right tabular-nums">
        <span className="font-semibold">{row.notifsToday}</span>
        <span className="text-muted-foreground"> / {row.notifsLast7d}</span>
      </td>
      <td className="p-3 text-xs">
        {row.lastNotifAt ? (
          <div>
            <div title={fmtAbs(row.lastNotifAt)}>{relative(row.lastNotifAt)}</div>
            {row.lastNotifMachine && <div className="text-muted-foreground">{row.lastNotifMachine}</div>}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}

function StatusPill({ on, onLabel, offLabel }: { on: boolean; onLabel: string; offLabel: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className={`h-2 w-2 rounded-full ${on ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/40"}`} />
      <span className={on ? "font-semibold" : "text-muted-foreground"}>{on ? onLabel : offLabel}</span>
    </span>
  );
}

// ---------- KPI section ----------
function KpiSection({ fromIso, toIso, rangeLabel }: { fromIso: string; toIso: string; rangeLabel: string }) {
  const fetcher = useServerFn(getTechnicianKpis);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-kpis", fromIso, toIso],
    queryFn: () => fetcher({ data: { fromIso, toIso } }),
    refetchInterval: 60_000,
  });

  if (error) {
    return (
      <section className="rounded-xl border-2 border-border bg-card p-6 text-sm text-destructive">
        {error instanceof Error && error.message === "Forbidden"
          ? "Admin access required."
          : "Failed to load KPIs."}
      </section>
    );
  }
  if (isLoading || !data) {
    return (
      <section className="rounded-xl border-2 border-border bg-card p-6 text-sm text-muted-foreground">
        Loading KPIs…
      </section>
    );
  }

  return (
    <>
      <SummaryCards data={data} rangeLabel={rangeLabel} />
      <NotifSection fromIso={fromIso} toIso={toIso} />
      <Podiums perTech={data.perTech} />
      <ChartsRow data={data} />
      <KpiTable perTech={data.perTech} />
    </>
  );
}

function SummaryCards({ data, rangeLabel }: { data: KpiResult; rangeLabel: string }) {
  const cards = [
    { label: "Interventions", value: data.summary.interventions.toString(), icon: <Wrench className="h-4 w-4" /> },
    { label: "Median MTTA", value: fmtDuration(data.summary.mttaSeconds), icon: <Zap className="h-4 w-4" />, hint: "Breakdown → pickup" },
    { label: "Median MTTR", value: fmtDuration(data.summary.mttrSeconds), icon: <Timer className="h-4 w-4" />, hint: "Repair duration" },
    { label: "Escalation rate", value: fmtPct(data.summary.escalationRate), icon: <TrendingUp className="h-4 w-4" />, hint: "% initial notifs escalated" },
    { label: "Notifs sent", value: data.summary.notificationsSent.toString(), icon: <Bell className="h-4 w-4" /> },
  ];
  return (
    <section>
      <h2 className="font-black uppercase tracking-wider text-sm mb-3">KPIs — {rangeLabel}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border-2 border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground">
              <span>{c.label}</span>
              {c.icon}
            </div>
            <div className="mt-1 text-2xl font-black tabular-nums">{c.value}</div>
            {c.hint && <div className="text-[10px] text-muted-foreground mt-0.5">{c.hint}</div>}
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------- Initial notification response ----------
function NotifSection({ fromIso, toIso }: { fromIso: string; toIso: string }) {
  const fetcher = useServerFn(getNotificationKpis);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-notif-kpis", fromIso, toIso],
    queryFn: () => fetcher({ data: { fromIso, toIso } }),
    refetchInterval: 60_000,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
  });
  if (error) return <section className="rounded-xl border-2 border-border bg-card p-6 text-sm text-destructive">Failed to load notification KPIs.</section>;
  if (isLoading || !data) return <section className="rounded-xl border-2 border-border bg-card p-6 text-sm text-muted-foreground">Loading notification KPIs…</section>;
  const s = data.summary;
  const cards = [
    { label: "Initial response rate", value: fmtPct(s.responseRate), icon: <CheckCircle2 className="h-4 w-4" />, hint: `${s.initialResponded}/${s.initialCounted} answered within 10 min` },
    { label: "Missed initial notifs", value: s.initialMissed.toString(), icon: <BellOff className="h-4 w-4" />, hint: "Not answered by the notified tech" },
    { label: "Escalation rate", value: fmtPct(s.escalationRate), icon: <TrendingUp className="h-4 w-4" />, hint: `${s.escalatedInterventions}/${s.interventions} interventions` },
  ];
  return (
    <>
      <section>
        <h2 className="font-black uppercase tracking-wider text-sm mb-3 flex items-center gap-2">
          <Bell className="h-4 w-4" /> Initial notification response
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {cards.map((c) => (
            <div key={c.label} className="rounded-xl border-2 border-border bg-card p-4">
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground"><span>{c.label}</span>{c.icon}</div>
              <div className="mt-1 text-2xl font-black tabular-nums">{c.value}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{c.hint}</div>
            </div>
          ))}
        </div>
      </section>
      <NotifKpiTable perTech={data.perTech} />
    </>
  );
}

function NotifKpiTable({ perTech }: { perTech: NotifTechKpi[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const fmtT = (iso: string) => new Date(iso).toLocaleString("en-CA", { timeZone: orgTz(), month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  return (
    <section className="rounded-xl border-2 border-border bg-card">
      <div className="p-4 border-b border-border">
        <h2 className="font-black uppercase tracking-wider text-sm">Who misses initial notifications</h2>
        <p className="text-xs text-muted-foreground mt-1">Escalations excluded. Click a technician to see missed interventions.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="text-left p-3">Technician</th>
              <th className="text-right p-3">Initial received</th>
              <th className="text-right p-3">Responded &lt;10 min</th>
              <th className="text-right p-3">Missed</th>
              <th className="text-right p-3">Miss rate</th>
              <th className="text-right p-3">Median response</th>
            </tr>
          </thead>
          <tbody>
            {perTech.map((t) => (
              <Fragment key={t.technicianId}>
                <tr key={t.technicianId} className="border-t border-border hover:bg-accent/30 cursor-pointer" onClick={() => setOpen(open === t.technicianId ? null : t.technicianId)}>
                  <td className="p-3 font-semibold">{t.technicianName}</td>
                  <td className="p-3 text-right tabular-nums">{t.initialReceived}</td>
                  <td className="p-3 text-right tabular-nums">{t.responded}</td>
                  <td className={`p-3 text-right tabular-nums font-bold ${t.missed > 0 ? "text-destructive" : ""}`}>{t.missed}</td>
                  <td className={`p-3 text-right tabular-nums font-bold ${(t.missRate ?? 0) >= 0.2 ? "text-destructive" : ""}`}>{fmtPct(t.missRate)}</td>
                  <td className="p-3 text-right tabular-nums">{t.medianResponseMin != null ? `${t.medianResponseMin} min` : "—"}</td>
                </tr>
                {open === t.technicianId && (
                  <tr key={t.technicianId + "-d"} className="bg-muted/20">
                    <td colSpan={6} className="p-3">
                      {t.missedList.length === 0 ? <div className="text-xs text-muted-foreground">No missed interventions.</div> : (
                        <table className="w-full text-xs">
                          <thead className="text-muted-foreground uppercase"><tr><th className="text-left p-1">Intervention</th><th className="text-left p-1">Machine</th><th className="text-left p-1">Notified at</th><th className="text-left p-1">Result</th></tr></thead>
                          <tbody>{t.missedList.map((m) => (
                            <tr key={m.interventionId + m.sentAt}><td className="p-1 font-mono">{m.interventionId}</td><td className="p-1">{m.machine}</td><td className="p-1">{fmtT(m.sentAt)}</td><td className="p-1 text-destructive">{m.result}</td></tr>
                          ))}</tbody>
                        </table>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {perTech.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No initial notifications for this period</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Podiums({ perTech }: { perTech: TechKpi[] }) {
  const mostActive = [...perTech].sort((a, b) => b.interventions - a.interventions).slice(0, 3);
  const bestMtta = [...perTech].filter((t) => t.mttaSeconds != null).sort((a, b) => (a.mttaSeconds ?? 0) - (b.mttaSeconds ?? 0)).slice(0, 3);
  const bestMttr = [...perTech].filter((t) => t.mttrSeconds != null).sort((a, b) => (a.mttrSeconds ?? 0) - (b.mttrSeconds ?? 0)).slice(0, 3);

  return (
    <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <PodiumCard title="Most active" icon={<Wrench className="h-4 w-4" />} items={mostActive.map((t) => ({ name: t.technicianName, value: `${t.interventions} repairs` }))} />
      <PodiumCard title="Fastest to respond (MTTA)" icon={<Zap className="h-4 w-4" />} items={bestMtta.map((t) => ({ name: t.technicianName, value: fmtDuration(t.mttaSeconds) }))} />
      <PodiumCard title="Best MTTR" icon={<Timer className="h-4 w-4" />} items={bestMttr.map((t) => ({ name: t.technicianName, value: fmtDuration(t.mttrSeconds) }))} />
    </section>
  );
}

function PodiumCard({ title, icon, items }: { title: string; icon: React.ReactNode; items: { name: string; value: string }[] }) {
  const medals = ["🥇", "🥈", "🥉"];
  return (
    <div className="rounded-xl border-2 border-border bg-card p-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground mb-3">
        <Trophy className="h-4 w-4" /> {title} {icon}
      </div>
      {items.length === 0 ? (
        <div className="text-sm text-muted-foreground">Not enough data</div>
      ) : (
        <ol className="space-y-1.5">
          {items.map((it, i) => (
            <li key={i} className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="text-lg">{medals[i]}</span>
                <span className="font-semibold">{it.name}</span>
              </span>
              <span className="tabular-nums text-muted-foreground">{it.value}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ChartsRow({ data }: { data: KpiResult }) {
  const byTech = data.perTech.slice(0, 12).map((t) => ({
    name: t.technicianName.split(" ")[0],
    interventions: t.interventions,
    mttrMin: t.mttrSeconds != null ? Math.round(t.mttrSeconds / 60) : 0,
  }));
  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <div className="rounded-xl border-2 border-border bg-card p-4">
        <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">Interventions per technician</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={byTech}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="name" fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
            <Bar dataKey="interventions" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="rounded-xl border-2 border-border bg-card p-4">
        <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">Median MTTR per technician (min)</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={byTech}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="name" fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
            <Bar dataKey="mttrMin" fill="hsl(var(--chart-2, 200 80% 50%))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="rounded-xl border-2 border-border bg-card p-4 lg:col-span-2">
        <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">Interventions per day</h3>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data.interventionsByDay}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="date" fontSize={11} />
            <YAxis fontSize={11} />
            <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} />
            <Legend />
            <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="rounded-xl border-2 border-border bg-card p-4 lg:col-span-2">
        <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-3">Hourly distribution (local time)</h3>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data.interventionsByHour}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="hour" fontSize={11} tickFormatter={(h) => `${h}h`} />
            <YAxis fontSize={11} />
            <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }} labelFormatter={(h) => `${h}h`} />
            <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function KpiTable({ perTech }: { perTech: TechKpi[] }) {
  const [sortKey, setSortKey] = useState<keyof TechKpi>("interventions");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const sorted = useMemo(() => {
    const s = [...perTech].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const an = typeof av === "number" ? av : av == null ? -Infinity : 0;
      const bn = typeof bv === "number" ? bv : bv == null ? -Infinity : 0;
      return dir === "asc" ? an - bn : bn - an;
    });
    return s;
  }, [perTech, sortKey, dir]);
  const setSort = (k: keyof TechKpi) => {
    if (k === sortKey) setDir(dir === "asc" ? "desc" : "asc");
    else { setSortKey(k); setDir("desc"); }
  };
  const Th = ({ k, label, align = "left" }: { k: keyof TechKpi; label: string; align?: "left" | "right" }) => (
    <th className={`p-3 ${align === "right" ? "text-right" : "text-left"} cursor-pointer select-none`} onClick={() => setSort(k)}>
      <span className="inline-flex items-center gap-1">
        {label}
        {sortKey === k && <span className="opacity-60">{dir === "asc" ? "▲" : "▼"}</span>}
      </span>
    </th>
  );

  return (
    <section className="rounded-xl border-2 border-border bg-card">
      <div className="p-4 border-b border-border">
        <h2 className="font-black uppercase tracking-wider text-sm">Detailed comparison</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="text-left p-3">Technician</th>
              <Th k="interventions" label="Repairs" align="right" />
              <Th k="mttaSeconds" label="Med MTTA" align="right" />
              <Th k="mttrSeconds" label="Med MTTR" align="right" />
              <Th k="totalRepairMinutes" label="Repair time" align="right" />
              <Th k="soloShare" label="% solo" align="right" />
              <Th k="notificationsReceived" label="Notifs received" align="right" />
              <Th k="escalationsReceived" label="Escalations" align="right" />
              <Th k="ackRate" label="Pickup rate" align="right" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((t) => (
              <tr key={t.technicianName} className="border-t border-border hover:bg-accent/30">
                <td className="p-3 font-semibold">{t.technicianName}</td>
                <td className="p-3 text-right tabular-nums">{t.interventions}</td>
                <td className="p-3 text-right tabular-nums">{fmtDuration(t.mttaSeconds)}</td>
                <td className="p-3 text-right tabular-nums">{fmtDuration(t.mttrSeconds)}</td>
                <td className="p-3 text-right tabular-nums">{fmtDuration(t.totalRepairMinutes * 60)}</td>
                <td className="p-3 text-right tabular-nums">{fmtPct(t.soloShare)}</td>
                <td className="p-3 text-right tabular-nums">{t.notificationsReceived}</td>
                <td className="p-3 text-right tabular-nums">{t.escalationsReceived}</td>
                <td className="p-3 text-right tabular-nums">{fmtPct(t.ackRate)}</td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">No data for this period</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
