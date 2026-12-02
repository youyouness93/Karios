import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Gauge,
  LogOut,
  Printer,
  ShieldCheck,
  Timer,
  TrendingUp,
  Minus,
  Trash2,
  Sun,
  Moon,

} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  getExecutiveOverview,
  getExecutiveMachineIncidents,
  listExecutiveNotes,
  saveExecutiveNote,
  deleteExecutiveNote,
} from "@/lib/executive.functions";
import { supabase } from "@/integrations/supabase/client";
import { orgTz } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
export const Route = createFileRoute("/executive")({
  head: () => ({
    meta: [
      { title: tx("Executive Portal — Karios") },
      {
        name: "description",
        content: "Plant-wide reliability KPIs, live machine status and section performance for executives.",
      },
      { property: "og:title", content: "Executive Portal — Karios" },
      {
        property: "og:description",
        content: "Plant-wide reliability KPIs, live machine status and section performance for executives.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExecutivePortal,
});

const PRESETS = [
  { key: "24h", label: "24 h", hours: 24 },
  { key: "7d", label: tx("7 days"), hours: 24 * 7 },
  { key: "30d", label: tx("30 days"), hours: 24 * 30 },
  { key: "90d", label: tx("90 days"), hours: 24 * 90 },
] as const;
type PresetKey = (typeof PRESETS)[number]["key"] | "custom";

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(appLocale(), {
    timeZone: orgTz(),
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}
function fmtDate(iso: string) {
  return new Intl.DateTimeFormat(appLocale(), { timeZone: orgTz(), month: "short", day: "2-digit" }).format(new Date(iso));
}
function dateInputValue(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: orgTz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function fmtMin(v: number | null | undefined) {
  if (v == null) return "—";
  if (v < 60) return `${Math.round(v)} min`;
  return `${(v / 60).toFixed(1)} h`;
}
function fmtHours(v: number | null | undefined) {
  if (v == null) return "—";
  return `${v.toFixed(1)} h`;
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function ExecutivePortal() {
  const overviewFn = useServerFn(getExecutiveOverview);
  const now = useClock();

  const [bright, setBright] = useState(true);
  useEffect(() => {
    const saved = window.localStorage.getItem("karios-exec-theme");
    if (saved) setBright(saved === "light");
  }, []);
  useEffect(() => {
    window.localStorage.setItem("karios-exec-theme", bright ? "light" : "dark");
  }, [bright]);

  const [preset, setPreset] = useState<PresetKey>("7d");
  const [drill, setDrill] = useState<MachineSummary | null>(null);

  const [customFrom, setCustomFrom] = useState(() => dateInputValue(new Date(Date.now() - 7 * 86400000)));
  const [customTo, setCustomTo] = useState(() => dateInputValue(new Date()));


  const range = useMemo(() => {
    if (preset === "custom") {
      return {
        from: new Date(`${customFrom}T00:00:00`).toISOString(),
        to: new Date(`${customTo}T23:59:59`).toISOString(),
      };
    }
    const hours = PRESETS.find((p) => p.key === preset)!.hours;
    const to = new Date();
    return { from: new Date(to.getTime() - hours * 3600000).toISOString(), to: to.toISOString() };
  }, [preset, customFrom, customTo]);

  const rangeKey = `${preset}:${preset === "custom" ? `${customFrom}:${customTo}` : ""}`;

  const { data, isLoading, error } = useQuery({
    queryKey: ["executive-overview", rangeKey],
    queryFn: () => overviewFn({ data: range }),
    refetchInterval: 30_000,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });


  const periodLabel =
    preset === "custom"
      ? `${customFrom} → ${customTo}`
      : tx("Last {0}", [PRESETS.find((p) => p.key === preset)!.label]);

  return (
    <div className={`${bright ? "exec-light" : ""} min-h-screen bg-background text-foreground`}>

      {/* Print cover */}
      <div className="print-only print-cover">
        <div className="print-cover-band">
          <div className="print-cover-eyebrow">{tx("Karios · Executive Reliability Review")}</div>
          <h1 className="print-cover-title">
            {tx("Plant Performance")}
            <br />
            {tx("Executive Report")}
          </h1>
          <p className="print-cover-sub">{periodLabel}</p>
        </div>
        <div className="print-cover-footer">
          <img src={"/brand/karios-mark-dark.svg"} alt={tx("Karios")} className="print-logo" />
          <span>{tx("Generated {0} ({1})", [fmtDateTime(new Date().toISOString()), orgTz()])}</span>
        </div>
      </div>

      <header className="sticky top-0 z-20 border-b border-border bg-card/95 no-print">
        <div className="mx-auto flex max-w-[1700px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <img src={"/brand/karios-mark-dark.svg"} alt={tx("Karios")} className="h-10 w-10 object-contain" />
          <div className="mr-auto">
            <h1 className="text-lg font-black uppercase tracking-[0.2em]">{tx("Executive Portal")}</h1>
            <p className="text-[11px] text-muted-foreground">
              {tx("Read-only · {0} {1}", [fmtDateTime(now.toISOString()), orgTz()])}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-running/50 bg-status-running/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
            <span className="h-2 w-2 rounded-full bg-status-running animate-[andon-pulse_1.6s_ease-in-out_infinite]" />
            {tx("Live")}
          </span>
          <button
            onClick={() => setBright((v) => !v)}
            title={bright ? tx("Switch to dark mode") : tx("Switch to bright mode")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-accent"
          >
            {bright ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {bright ? tx("Dark") : tx("Bright")}
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-accent"
          >
            <Printer className="h-4 w-4" />{" "}{tx("PDF")}
          </button>

          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.replace("/auth");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-bold uppercase tracking-wider hover:bg-accent"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto flex max-w-[1700px] flex-wrap items-center gap-2 px-4 pb-3 sm:px-6">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPreset(p.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                preset === p.key ? "bg-primary text-primary-foreground" : "border border-border hover:bg-accent"
              }`}
            >
              {p.label}
            </button>
          ))}
          <div className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => {
                setCustomFrom(e.target.value);
                setPreset("custom");
              }}
              className="bg-transparent text-xs"
            />
            <span className="text-muted-foreground">→</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => {
                setCustomTo(e.target.value);
                setPreset("custom");
              }}
              className="bg-transparent text-xs"
            />
          </div>
          <span className="ml-auto text-[11px] text-muted-foreground">{periodLabel}</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1700px] space-y-6 p-4 sm:p-6">
        {error && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error instanceof Error ? error.message : tx("Unable to load data")}
          </div>
        )}
        {isLoading && !data && <div className="p-10 text-center text-sm text-muted-foreground">{tx("Loading plant data…")}</div>}

        {data && (
          <>
            <KpiBand data={data} />
            <OpenIncidents incidents={data.openIncidents} />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
              <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-[0.18em]">{tx("Plant status")}</h2>
                  <div className="flex gap-3 text-[11px] font-bold uppercase tracking-wider">
                    <span className="text-status-down">{data.live.down}{" "}{tx("down")}</span>
                    <span className="text-status-repair">{data.live.underRepair}{" "}{tx("repair")}</span>
                    <span className="text-status-running">{data.live.running}{" "}{tx("running")}</span>
                  </div>
                </div>
                <MachineCards sections={data.sections} onSelect={setDrill} />
              </section>

              <div className="space-y-6">
                <TrendCard trend={data.trend} />
              </div>
            </div>

            {drill && <MachineDrilldownModal machine={drill} range={range} onClose={() => setDrill(null)} />}



            <SectionsTable sections={data.sections} range={range} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <ParetoCard problemTypes={data.problemTypes} />
              <AckCard buckets={data.ackBuckets} />
              <TopListCard
                title={tx("Top 5 machines by downtime")}
                rows={data.topDowntime.map((r) => ({ name: r.name, value: fmtMin(r.downtimeMin) }))}
              />
              <TopListCard
                title={tx("Top 5 machines by incidents")}
                rows={data.topIncidents.map((r) => ({ name: r.name, value: `${r.incidents}` }))}
              />
            </div>

            <NotesCard periodStart={range.from.slice(0, 10)} periodEnd={range.to.slice(0, 10)} />
          </>
        )}
      </main>
    </div>
  );
}

type Overview = Awaited<ReturnType<typeof getExecutiveOverview>>;

function delta(current: number | null, previous: number | null, lowerIsBetter: boolean) {
  if (current == null || previous == null || previous === 0) return null;
  const pct = ((current - previous) / previous) * 100;
  const good = lowerIsBetter ? pct < 0 : pct > 0;
  return { pct, good };
}

function KpiBand({ data }: { data: Overview }) {
  const k = data.kpis;
  const p = data.previousKpis;
  const spark = data.trend.map((t) => ({ date: t.date, v: t.downtimeMin }));
  const cards = [
    {
      label: tx("Availability"),
      value: `${k.availability.toFixed(2)}%`,
      icon: <Gauge className="h-4 w-4" />,
      d: delta(k.availability, p.availability, false),
    },
    { label: tx("MTTA (median)"), value: fmtMin(k.mttaMin), icon: <Clock className="h-4 w-4" />, d: delta(k.mttaMin, p.mttaMin, true) },
    { label: tx("MTTR (median)"), value: fmtMin(k.mttrMin), icon: <Timer className="h-4 w-4" />, d: delta(k.mttrMin, p.mttrMin, true) },
    { label: "MTBF", value: fmtHours(k.mtbfHours), icon: <ShieldCheck className="h-4 w-4" />, d: delta(k.mtbfHours, p.mtbfHours, false) },
    { label: tx("Breakdowns"), value: `${k.incidents}`, icon: <Activity className="h-4 w-4" />, d: delta(k.incidents, p.incidents, true) },
    { label: tx("Downtime"), value: fmtHours(k.downtimeHours), icon: <TrendingUp className="h-4 w-4" />, d: delta(k.downtimeHours, p.downtimeHours, true) },
  ];
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 print-card">
      {cards.map((c) => (
        <div key={c.label} className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-[10px] font-black uppercase tracking-[0.14em]">{c.label}</span>
            {c.icon}
          </div>
          <div className="mt-1 text-2xl font-black tabular-nums">{c.value}</div>
          <div className="mt-1 flex items-center gap-1 text-[11px]">
            {c.d ? (
              <span className={c.d.good ? "text-status-running" : "text-status-down"}>
                {c.d.good ? <ArrowUpRight className="inline h-3 w-3" /> : <ArrowDownRight className="inline h-3 w-3" />}
                {Math.abs(c.d.pct).toFixed(1)}%
              </span>
            ) : (
              <span className="text-muted-foreground">
                <Minus className="inline h-3 w-3" /> n/a
              </span>
            )}
            <span className="text-muted-foreground">{tx("vs previous period")}</span>
          </div>
          <div className="mt-2 h-8">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spark}>
                <Area type="monotone" dataKey="v" stroke="var(--primary)" fill="var(--accent)" strokeWidth={1.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      ))}
    </section>
  );
}

function statusMeta(status: string) {
  if (status === "down")
    return { label: tx("Down"), dot: "bg-status-down", chip: "bg-status-down text-status-down-foreground" };
  if (status === "under_repair")
    return { label: tx("Under repair"), dot: "bg-status-repair", chip: "bg-status-repair text-status-repair-foreground" };
  return { label: tx("Running"), dot: "bg-status-running", chip: "bg-status-running text-status-running-foreground" };
}

export type MachineSummary = Overview["sections"][number]["machines"][number];

/** Red/orange tint only for live incidents (down / under repair); running machines keep the default card style. */
function incidentTint(m: MachineSummary) {
  if (m.status === "down") return "border-status-down/60 bg-status-down/15";
  if (m.status === "under_repair") return "border-status-repair/60 bg-status-repair/15";
  return "border-border bg-background";
}

function MachineCards({
  sections,
  onSelect,
}: {
  sections: Overview["sections"];
  onSelect: (m: MachineSummary) => void;
}) {
  return (
    <div className="space-y-6">
      {sections.map((s) => (
        <div key={s.key}>
          <div className="mb-2 flex items-baseline justify-between border-b border-border pb-1.5">
            <h3 className="text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">{s.label}</h3>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {tx("{0} machines · {1}% availability", [s.machines.length, s.availability.toFixed(1)])}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
            {s.machines.map((m) => {
              const st = statusMeta(m.status);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelect(m)}
                  className={`rounded-xl border p-3 text-left transition hover:border-ring hover:shadow-sm ${incidentTint(m)}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-sm font-black uppercase tracking-wide">{m.name}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${st.chip}`}>
                      {st.label}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1 text-[11px] text-muted-foreground">
                    <div>
                      <div className="tabular-nums text-base font-bold text-foreground">
                        {m.availability.toFixed(1)}%
                      </div>
                      {tx("Avail.")}
                    </div>
                    <div>
                      <div className="tabular-nums text-base font-bold text-foreground">{fmtMin(m.downtimeMin)}</div>
                      {tx("Downtime")}
                    </div>
                    <div>
                      <div className="tabular-nums text-base font-bold text-foreground">{m.incidents}</div>
                      {tx("Events")}
                    </div>
                  </div>
                  {m.technicianNames.length > 0 && (
                    <div className="mt-2 truncate text-[11px] text-muted-foreground">
                      {tx("On site: {0}", [m.technicianNames.join(", ")])}
                    </div>
                  )}
                  <div className="mt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tx("View details →")}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

}


function OpenIncidents({ incidents }: { incidents: Overview["openIncidents"] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{tx("Open incidents")}</h2>
      {incidents.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tx("Every machine is running.")}</p>
      ) : (
        <ul className="space-y-2">
          {incidents.map((i) => (
            <li key={i.machineId} className="rounded-lg border border-border p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{i.machineName}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-black uppercase ${
                    i.status === "down"
                      ? "bg-status-down text-status-down-foreground"
                      : "bg-status-repair text-status-repair-foreground"
                  }`}
                >
                  {i.status === "down" ? (i.acknowledged ? tx("Acknowledged") : tx("Waiting")) : tx("Under repair")}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                {tx("Since {0}", [fmtDateTime(i.since)])}
                {i.technicianNames.length > 0 && ` · ${i.technicianNames.join(", ")}`}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TrendCard({ trend }: { trend: Overview["trend"] }) {
  const rows = trend.map((t) => ({ ...t, label: fmtDate(`${t.date}T12:00:00`), hours: +(t.downtimeMin / 60).toFixed(2) }));
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{tx("Downtime & incidents")}</h2>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <YAxis yAxisId="l" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
            <Bar yAxisId="l" dataKey="hours" name="Downtime (h)" fill="var(--status-repair)" radius={[3, 3, 0, 0]} />
            <Line yAxisId="r" type="monotone" dataKey="incidents" name="Incidents" stroke="var(--status-down)" strokeWidth={2} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function ParetoCard({ problemTypes }: { problemTypes: Overview["problemTypes"] }) {
  const total = problemTypes.reduce((a, p) => a + p.count, 0) || 1;
  let cum = 0;
  const rows = problemTypes.slice(0, 8).map((p) => {
    cum += p.count;
    return { name: p.type.replace(/_/g, " "), count: p.count, cumulative: +((cum / total) * 100).toFixed(1) };
  });
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{tx("Failure types (Pareto)")}</h2>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <YAxis yAxisId="l" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
            <Bar yAxisId="l" dataKey="count" name="Incidents" fill="var(--status-down)" radius={[3, 3, 0, 0]} />
            <Line yAxisId="r" type="monotone" dataKey="cumulative" name="Cumulative %" stroke="var(--status-running)" strokeWidth={2} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function AckCard({ buckets }: { buckets: Overview["ackBuckets"] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{tx("Response time distribution")}</h2>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={buckets}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="bucket" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <YAxis tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
            <Bar dataKey="count" name="Breakdowns" radius={[3, 3, 0, 0]}>
              {buckets.map((b, i) => (
                <Cell key={b.bucket} fill={i < 2 ? "var(--status-running)" : i < 4 ? "var(--status-repair)" : "var(--status-down)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function TopListCard({ title, rows }: { title: string; rows: { name: string; value: string }[] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tx("No breakdowns in this period.")}</p>
      ) : (
        <ol className="space-y-1.5 text-sm">
          {rows.map((r, i) => (
            <li key={r.name} className="flex items-center gap-3">
              <span className="w-5 text-xs font-black text-muted-foreground">{i + 1}</span>
              <span className="flex-1 truncate font-semibold">{r.name}</span>
              <span className="tabular-nums text-muted-foreground">{r.value}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function SectionsTable({ sections, range }: { sections: Overview["sections"]; range: { from: string; to: string } }) {
  const [open, setOpen] = useState<string | null>(sections[0]?.key ?? null);
  const [machine, setMachine] = useState<{ id: number; name: string } | null>(null);

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{tx("Performance by section")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="py-2">{tx("Section")}</th>
              <th className="py-2 text-right">{tx("Availability")}</th>
              <th className="py-2 text-right">{tx("Breakdowns")}</th>
              <th className="py-2 text-right">{tx("Downtime")}</th>
              <th className="py-2 text-right">{tx("MTTR")}</th>
              <th className="py-2 text-right">{tx("Live")}</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => (
              <Fragment key={s.key}>
                <tr
                  onClick={() => setOpen(open === s.key ? null : s.key)}
                  className="cursor-pointer border-t border-border hover:bg-accent/40"
                >
                  <td className="py-2 font-bold">
                    <span className="inline-flex items-center gap-1">
                      {open === s.key ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      {s.label}
                    </span>
                  </td>
                  <td className="py-2 text-right tabular-nums">{s.availability.toFixed(2)}%</td>
                  <td className="py-2 text-right tabular-nums">{s.incidents}</td>
                  <td className="py-2 text-right tabular-nums">{fmtMin(s.downtimeMin)}</td>
                  <td className="py-2 text-right tabular-nums">{fmtMin(s.mttrMin)}</td>
                  <td className="py-2 text-right text-[11px]">
                    <span className="text-status-down">{s.down}</span> /{" "}
                    <span className="text-status-repair">{s.underRepair}</span> /{" "}
                    <span className="text-status-running">{s.running}</span>
                  </td>
                </tr>
                {open === s.key &&
                  s.machines.map((m) => (
                    <tr
                      key={`${s.key}-${m.id}`}
                      onClick={() => setMachine({ id: m.id, name: m.name })}
                      className="cursor-pointer border-t border-border/50 bg-background/40 text-[13px] hover:bg-accent/30"
                    >
                      <td className="py-1.5 pl-6 text-muted-foreground">{m.name}</td>
                      <td className="py-1.5 text-right tabular-nums">{m.availability.toFixed(2)}%</td>
                      <td className="py-1.5 text-right tabular-nums">{m.incidents}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtMin(m.downtimeMin)}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtMin(m.mttrMin)}</td>
                      <td className="py-1.5 text-right text-[11px] uppercase text-muted-foreground">
                        {m.status === "down" ? tx("Down") : m.status === "under_repair" ? tx("Repair") : tx("Running")}
                      </td>
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {machine && <IncidentDrilldown machine={machine} range={range} onClose={() => setMachine(null)} />}
    </section>
  );
}

function IncidentDrilldown({
  machine,
  range,
  onClose,
}: {
  machine: { id: number; name: string };
  range: { from: string; to: string };
  onClose: () => void;
}) {
  const fn = useServerFn(getExecutiveMachineIncidents);
  const { data } = useQuery({
    queryKey: ["executive-incidents", machine.id, range.from, range.to],
    queryFn: () => fn({ data: { ...range, machineId: machine.id } }),
  });

  return (
    <div className="mt-4 rounded-xl border border-primary/30 bg-background p-4 no-print">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-black uppercase tracking-wider">{machine.name}{" "}{tx("— incidents")}</h3>
        <button onClick={onClose} className="text-xs font-semibold text-muted-foreground hover:underline">
          {tx("Close")}
        </button>
      </div>
      {!data ? (
        <p className="text-sm text-muted-foreground">{tx("Loading…")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tx("No breakdowns in this period.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="py-1.5">{tx("Started")}</th>
                <th className="py-1.5">{tx("Acknowledged")}</th>
                <th className="py-1.5">{tx("Closed")}</th>
                <th className="py-1.5 text-right">{tx("MTTA")}</th>
                <th className="py-1.5 text-right">{tx("MTTR")}</th>
                <th className="py-1.5">{tx("Type")}</th>
                <th className="py-1.5">{tx("Technicians")}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((i) => (
                <tr key={i.id} className="border-t border-border/60">
                  <td className="py-1.5">{fmtDateTime(i.breakdownAt)}</td>
                  <td className="py-1.5">{fmtDateTime(i.acknowledgedAt)}</td>
                  <td className="py-1.5">{fmtDateTime(i.closedAt)}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtMin(i.mttaMin)}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtMin(i.mttrMin)}</td>
                  <td className="py-1.5 capitalize">{(i.problemType ?? "—").replace(/_/g, " ")}</td>
                  <td className="py-1.5 text-muted-foreground">{i.technicianNames.join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function NotesCard({ periodStart, periodEnd }: { periodStart: string; periodEnd: string }) {
  const listFn = useServerFn(listExecutiveNotes);
  const saveFn = useServerFn(saveExecutiveNote);
  const delFn = useServerFn(deleteExecutiveNote);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ["executive-notes", periodStart, periodEnd],
    queryFn: () => listFn({ data: { periodStart, periodEnd } }),
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
  });


  async function submit() {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await saveFn({ data: { periodStart, periodEnd, scope: "plant", body } });
      setBody("");
      await refetch();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 print-card">
      <h2 className="mb-3 text-sm font-black uppercase tracking-[0.18em]">{tx("Executive notes")}</h2>
      <div className="no-print mb-4 space-y-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder={tx("What happened this period, decisions taken, follow-ups…")}
          className="w-full rounded-lg border border-border bg-background p-3 text-sm"
        />
        <button
          onClick={submit}
          disabled={busy || !body.trim()}
          className="rounded-lg bg-primary px-4 py-2 text-xs font-bold uppercase tracking-wider text-primary-foreground disabled:opacity-50"
        >
          {busy ? tx("Saving…") : tx("Add note")}
        </button>
      </div>
      {(data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">{tx("No notes for this period.")}</p>
      ) : (
        <ul className="space-y-2">
          {(data ?? []).map((n) => (
            <li key={n.id} className="rounded-lg border border-border p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                <button
                  onClick={async () => {
                    await delFn({ data: { id: n.id } });
                    await refetch();
                  }}
                  className="no-print text-muted-foreground hover:text-destructive"
                  aria-label={tx("Delete note")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {n.period_start} → {n.period_end} · {fmtDateTime(n.created_at)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MachineDrilldownModal({
  machine,
  range,
  onClose,
}: {
  machine: MachineSummary;
  range: { from: string; to: string };
  onClose: () => void;
}) {
  const fn = useServerFn(getExecutiveMachineIncidents);
  const { data, isLoading } = useQuery({
    queryKey: ["executive-incidents", machine.id, range.from, range.to],
    queryFn: () => fn({ data: { ...range, machineId: machine.id } }),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const st = statusMeta(machine.status);
  const incidents = data ?? [];
  const longest = incidents.reduce((a, i) => Math.max(a, i.downtimeMin), 0);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-foreground/40 p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border border-border bg-card p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-black uppercase tracking-wider">{machine.name}</h3>
            <p className="text-[11px] text-muted-foreground">
              {fmtDate(range.from)} → {fmtDate(range.to)} · {orgTz()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded px-2 py-1 text-[10px] font-black uppercase ${st.chip}`}>{st.label}</span>
            <button
              onClick={onClose}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold uppercase tracking-wider hover:bg-accent"
            >
              {tx("Close")}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: tx("Availability"), value: `${machine.availability.toFixed(2)}%` },
            { label: tx("Total downtime"), value: fmtMin(machine.downtimeMin) },
            { label: tx("Breakdowns"), value: `${machine.incidents}` },
            { label: tx("MTTR (median)"), value: fmtMin(machine.mttrMin) },
            { label: tx("MTTA (median)"), value: fmtMin(machine.mttaMin) },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-border bg-background p-3">
              <div className="text-[10px] font-black uppercase tracking-[0.14em] text-muted-foreground">{c.label}</div>
              <div className="mt-1 text-xl font-black tabular-nums">{c.value}</div>
            </div>
          ))}
        </div>

        <h4 className="mt-5 mb-2 text-[11px] font-black uppercase tracking-[0.18em] text-muted-foreground">
          {tx("Downtime breakdown")}
        </h4>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{tx("Loading…")}</p>
        ) : incidents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx("No breakdowns in this period.")}</p>
        ) : (
          <>
            <ul className="mb-4 space-y-1.5">
              {incidents.map((i) => (
                <li key={`bar-${i.id}`} className="flex items-center gap-2 text-[11px]">
                  <span className="w-28 shrink-0 text-muted-foreground">{fmtDateTime(i.breakdownAt)}</span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-status-down"
                      style={{ width: `${longest ? Math.max(3, (i.downtimeMin / longest) * 100) : 0}%` }}
                    />
                  </span>
                  <span className="w-16 shrink-0 text-right tabular-nums font-bold">{fmtMin(i.downtimeMin)}</span>
                </li>
              ))}
            </ul>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-1.5">{tx("Started")}</th>
                    <th className="py-1.5">{tx("Acknowledged")}</th>
                    <th className="py-1.5">{tx("Closed")}</th>
                    <th className="py-1.5 text-right">{tx("Downtime")}</th>
                    <th className="py-1.5 text-right">{tx("MTTA")}</th>
                    <th className="py-1.5 text-right">{tx("MTTR")}</th>
                    <th className="py-1.5">{tx("Type")}</th>
                    <th className="py-1.5">{tx("Technicians")}</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((i) => (
                    <tr key={i.id} className="border-t border-border/60">
                      <td className="py-1.5">{fmtDateTime(i.breakdownAt)}</td>
                      <td className="py-1.5">{fmtDateTime(i.acknowledgedAt)}</td>
                      <td className="py-1.5">{fmtDateTime(i.closedAt)}</td>
                      <td className="py-1.5 text-right tabular-nums font-bold">{fmtMin(i.downtimeMin)}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtMin(i.mttaMin)}</td>
                      <td className="py-1.5 text-right tabular-nums">{fmtMin(i.mttrMin)}</td>
                      <td className="py-1.5 capitalize">{(i.problemType ?? "—").replace(/_/g, " ")}</td>
                      <td className="py-1.5 text-muted-foreground">{i.technicianNames.join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
