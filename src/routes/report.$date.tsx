import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer, CalendarIcon, Download, X, Filter } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, Line, ComposedChart, CartesianGrid,
} from "recharts";
import {
  fetchRepairHistoryRange,
  formatDuration,
  formatTime,
  parseDateParam,
  toDateParam,
  type RepairRecord,
} from "@/lib/andon";
import { useMachines } from "@/hooks/use-machines";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { currentOrg } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
type Preset = "24h" | "7d" | "30d" | "90d" | "custom";
type Filters = { machineId?: number; problemType?: string; area?: string; technician?: string };
type DrillKey = "availability" | "breakdowns" | "downtime" | "mttr" | "mtta" | "mtbf" | "top" | "quality";


const searchSchema = z.object({
  range: fallback(z.string(), "24h").default("24h"),
  from: fallback(z.string().optional(), undefined),
});

export const Route = createFileRoute("/report/$date")({
  validateSearch: zodValidator(searchSchema),
  beforeLoad: ({ params }) => {
    if (!parseDateParam(params.date)) {
      throw redirect({ to: "/report/$date", params: { date: toDateParam(new Date()) } });
    }
  },
  head: () => ({
    meta: [
      { title: tx("Maintenance Report — Karios") },
      { name: "robots", content: "noindex,nofollow" },
      { name: "description", content: "Internal maintenance performance report." },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const { date } = Route.useParams();
  const search = Route.useSearch();
  const to = parseDateParam(date)!;
  const preset = (["24h","7d","30d","90d","custom"].includes(search.range) ? search.range : "24h") as Preset;
  const fromDate = preset === "custom" && search.from ? (parseDateParam(search.from) ?? to) : null;
  return <ReportView anchor={to} preset={preset} customFrom={fromDate} />;
}

const PROBLEM_COLORS: Record<string, string> = {
  Mechanical: "#60a5fa",
  Electrical: "#fbbf24",
  Hydraulic: "#34d399",
  Pneumatic: "#a78bfa",
  Automation: "#f87171",
  Misuse: "#f472b6",
  "False Alarm": "#94a3b8",
  Other: "#9ca3af",
};

function computeWindow(anchor: Date, preset: Preset, customFrom: Date | null): { start: Date; end: Date; label: string } {
  // `anchor` is the "to" day (inclusive). end = anchor + 1 day at 00:00.
  const end = new Date(anchor); end.setHours(0,0,0,0); end.setDate(end.getDate() + 1);
  if (preset === "24h") {
    // Rolling last 24 hours ending now if anchor is today, else the 24h before end
    const isToday = toDateParam(anchor) === toDateParam(new Date());
    const trueEnd = isToday ? new Date() : end;
    const start = new Date(trueEnd.getTime() - 24 * 3600 * 1000);
    return { start, end: trueEnd, label: tx("Last 24 hours") };
  }
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : preset === "90d" ? 90 : 0;
  if (preset === "custom" && customFrom) {
    const start = new Date(customFrom); start.setHours(0,0,0,0);
    return { start, end, label: `${toDateParam(start)} → ${toDateParam(anchor)}` };
  }
  const start = new Date(end); start.setDate(start.getDate() - days);
  return { start, end, label: tx("Last {0} days", [days]) };
}

function ReportView({ anchor, preset, customFrom }: { anchor: Date; preset: Preset; customFrom: Date | null }) {
  const navigate = useNavigate({ from: "/report/$date" });
  const { data: machines = [] } = useMachines();
  const { start, end, label } = useMemo(() => computeWindow(anchor, preset, customFrom), [anchor, preset, customFrom]);
  const periodMinutes = Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000));

  const { data: repairsRaw = [], isLoading } = useQuery({
    queryKey: ["repairs-range", start.toISOString(), end.toISOString()],
    queryFn: async () => {
      // fetch inclusive by day, then filter precise
      const s = new Date(start); s.setHours(0,0,0,0);
      const e = new Date(end); e.setHours(0,0,0,0);
      // fetchRepairHistoryRange treats `to` as inclusive day; use previous day when end is exactly at 00:00
      const eDay = new Date(e); eDay.setDate(eDay.getDate() - 1);
      return fetchRepairHistoryRange(s, eDay < s ? s : eDay);
    },
    refetchInterval: 60_000,
  });

  const repairs = useMemo(() => {
    return (repairsRaw as RepairRecord[]).filter((r) => {
      const t = new Date(r.closed_at).getTime();
      return t >= start.getTime() && t < end.getTime();
    });
  }, [repairsRaw, start, end]);

  const machineNameById = useMemo(() => {
    const m = new Map<number, string>();
    for (const x of machines) m.set(x.id, x.name);
    return m;
  }, [machines]);

  const [filters, setFilters] = useState<Filters>({});
  const [drill, setDrill] = useState<DrillKey | null>(null);
  const updateFilter = (patch: Filters) => setFilters((f) => ({ ...f, ...patch }));
  const clearFilters = () => setFilters({});
  const activeFilterCount = Object.values(filters).filter((v) => v != null && v !== "").length;

  const realRepairs = useMemo(() => {
    return repairs.filter((r) => {
      if (r.cancelled) return false;
      if (filters.machineId != null && r.machine_id !== filters.machineId) return false;
      if (filters.problemType && (r.problem_type || "Other") !== filters.problemType) return false;
      if (filters.area && (r.machine_area || "Unspecified") !== filters.area) return false;
      if (filters.technician && !(r.technician_names ?? []).includes(filters.technician)) return false;
      return true;
    });
  }, [repairs, filters]);
  const cancelledCount = repairs.filter((r) => r.cancelled).length;
  const totalBreakdowns = realRepairs.length;
  const totalDowntime = realRepairs.reduce((s, r) => s + (r.total_downtime_minutes ?? 0), 0);
  const mttr = totalBreakdowns ? Math.round(totalDowntime / totalBreakdowns) : 0;

  // MTTA (acknowledge delay) in minutes
  const ackDelays = realRepairs
    .map((r) => (new Date(r.acknowledged_at).getTime() - new Date(r.breakdown_at).getTime()) / 60000)
    .filter((n) => Number.isFinite(n) && n >= 0);
  const mtta = ackDelays.length ? Math.round(ackDelays.reduce((a,b)=>a+b,0) / ackDelays.length) : 0;

  // Availability %: fleet uptime over the window (respects machine filter)
  const machineCount = filters.machineId != null ? 1 : Math.max(1, machines.length);
  const fleetMinutes = machineCount * periodMinutes;
  const availability = Math.max(0, Math.min(100, (1 - totalDowntime / fleetMinutes) * 100));

  // MTBF (fleet, in hours) — proxy: uptime minutes / breakdowns
  const uptimeMinutes = Math.max(0, fleetMinutes - totalDowntime);
  const mtbfHours = totalBreakdowns > 0 ? uptimeMinutes / totalBreakdowns / 60 : null;

  const uniqueMachinesImpacted = new Set(realRepairs.map((r) => r.machine_id)).size;

  // Pareto: downtime by machine
  const downtimeByMachine = useMemo(() => {
    const map = new Map<number, { machineId: number; name: string; minutes: number; count: number }>();
    for (const r of realRepairs) {
      const name = machineNameById.get(r.machine_id) ?? `Machine ${r.machine_id}`;
      const cur = map.get(r.machine_id) ?? { machineId: r.machine_id, name, minutes: 0, count: 0 };
      cur.minutes += r.total_downtime_minutes;
      cur.count += 1;
      map.set(r.machine_id, cur);
    }
    const arr = Array.from(map.values()).sort((a,b) => b.minutes - a.minutes);
    let cum = 0;
    const totalMin = arr.reduce((s,x)=>s+x.minutes,0) || 1;
    return arr.map((x) => {
      cum += x.minutes;
      return { ...x, cumulative: Math.round((cum / totalMin) * 100) };
    });
  }, [realRepairs, machineNameById]);

  const topMachine = downtimeByMachine[0];

  // Problem type
  const byProblemType = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of realRepairs) {
      const k = r.problem_type || "Other";
      map.set(k, (map.get(k) ?? 0) + 1);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [realRepairs]);

  // Downtime by area
  const byArea = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of realRepairs) {
      const k = r.machine_area || "Unspecified";
      map.set(k, (map.get(k) ?? 0) + r.total_downtime_minutes);
    }
    return Array.from(map.entries())
      .map(([name, minutes]) => ({ name, minutes }))
      .sort((a,b) => b.minutes - a.minutes)
      .slice(0, 10);
  }, [realRepairs]);

  // Trend: by day (or by hour if 24h)
  const trend = useMemo(() => {
    const buckets = new Map<string, { key: string; breakdowns: number; downtime: number }>();
    const asHour = preset === "24h";
    for (const r of realRepairs) {
      const d = new Date(r.closed_at);
      const key = asHour
        ? `${String(d.getHours()).padStart(2,"0")}:00`
        : toDateParam(d);
      const cur = buckets.get(key) ?? { key, breakdowns: 0, downtime: 0 };
      cur.breakdowns += 1;
      cur.downtime += r.total_downtime_minutes;
      buckets.set(key, cur);
    }
    // Fill missing buckets for a nice continuous chart
    const out: { key: string; breakdowns: number; downtime: number }[] = [];
    if (asHour) {
      const cur = new Date(start); cur.setMinutes(0,0,0);
      while (cur < end) {
        const key = `${String(cur.getHours()).padStart(2,"0")}:00`;
        out.push(buckets.get(key) ?? { key, breakdowns: 0, downtime: 0 });
        cur.setHours(cur.getHours() + 1);
      }
    } else {
      const cur = new Date(start); cur.setHours(0,0,0,0);
      const stop = new Date(end); stop.setHours(0,0,0,0);
      while (cur < stop) {
        const key = toDateParam(cur);
        out.push(buckets.get(key) ?? { key, breakdowns: 0, downtime: 0 });
        cur.setDate(cur.getDate() + 1);
      }
    }
    return out;
  }, [realRepairs, preset, start, end]);

  // Technicians
  const byTech = useMemo(() => {
    const map = new Map<string, { name: string; repairs: number; downtime: number }>();
    for (const r of realRepairs) {
      for (const n of r.technician_names ?? []) {
        const cur = map.get(n) ?? { name: n, repairs: 0, downtime: 0 };
        cur.repairs += 1;
        cur.downtime += r.total_downtime_minutes / Math.max(1, r.technician_names.length);
        map.set(n, cur);
      }
    }
    return Array.from(map.values()).sort((a,b) => b.repairs - a.repairs);
  }, [realRepairs]);

  // Current fleet state
  const running = machines.filter((m) => m.status === "running").length;
  const down = machines.filter((m) => m.status === "down").length;
  const underRepair = machines.filter((m) => m.status === "under_repair").length;
  const nonRunning = machines.filter((m) => m.status !== "running");

  const generatedAt = new Date().toLocaleString(appLocale(), {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });

  const changePreset = (p: Preset) => {
    if (p === "custom") {
      const from = toDateParam(new Date(anchor.getTime() - 30 * 86400 * 1000));
      navigate({ search: { range: "custom", from }, params: { date: toDateParam(anchor) } });
    } else {
      navigate({ search: { range: p, from: undefined }, params: { date: toDateParam(anchor) } });
    }
  };

  const setAnchor = (d: Date) => {
    navigate({ params: { date: toDateParam(d) }, search: (prev: { range: string; from?: string }) => prev });
  };
  const setCustomFrom = (d: Date) => {
    navigate({ params: { date: toDateParam(anchor) }, search: { range: "custom", from: toDateParam(d) } });
  };

  const exportCsv = () => {
    const header = ["closed_at","machine","technicians","area","problem_type","downtime_minutes","description","closure_notes","cancelled"];
    const rows = repairs.map((r) => [
      r.closed_at,
      machineNameById.get(r.machine_id) ?? String(r.machine_id),
      (r.technician_names ?? []).join("|"),
      r.machine_area ?? "",
      r.problem_type ?? "",
      String(r.total_downtime_minutes ?? 0),
      (r.repair_description ?? "").replace(/[\r\n,]/g, " "),
      (r.closure_notes ?? "").replace(/[\r\n,]/g, " "),
      r.cancelled ? "yes" : "no",
    ]);
    const csv = [header, ...rows].map((row) => row.map((c) => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `maintenance-report_${toDateParam(start)}_to_${toDateParam(anchor)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ---------- Insight bullets (print + on-screen executive summary) ----------
  const insights = useMemo(() => {
    const out: string[] = [];
    const totalMin = realRepairs.reduce((s, r) => s + (r.total_downtime_minutes ?? 0), 0);
    if (topMachine && totalMin > 0) {
      const share = Math.round((topMachine.minutes / totalMin) * 100);
      out.push(tx("**{0}** accounts for {1}% of downtime ({2} across {3} event(s)).", [topMachine.name, share, formatDuration(topMachine.minutes), topMachine.count]));
    }
    const problems = byProblemType.slice().sort((a, b) => b.value - a.value);
    if (problems.length && totalBreakdowns > 0) {
      const top = problems[0];
      const share = Math.round((top.value / totalBreakdowns) * 100);
      out.push(tx("**{0}** failures dominate the mix ({1}% of {2} breakdown(s)).", [top.name, share, totalBreakdowns]));
    }
    if (mtta > 0) out.push(tx("Average acknowledgement delay is **{0}**; average repair duration **{1}**.", [formatDuration(mtta), formatDuration(mttr)]));
    const noise = cancelledCount + realRepairs.filter((r) => r.problem_type === "False Alarm").length;
    if (noise > 0 && repairs.length > 0) {
      const pct = Math.round((noise / repairs.length) * 100);
      out.push(tx("Data quality: {0} false-alarm/cancelled ticket(s) ({1}% of activity).", [noise, pct]));
    }
    if (availability < 95) out.push(tx("Fleet availability at **{0}%** is below the 95% target — review the top offender and dominant problem type.", [availability.toFixed(1)]));
    return out.slice(0, 5);
  }, [topMachine, byProblemType, totalBreakdowns, realRepairs, mtta, mttr, cancelledCount, repairs.length, availability]);

  return (
    <div className="min-h-screen bg-background text-foreground p-3 sm:p-6 lg:p-10 max-w-7xl mx-auto print:p-0 print:max-w-none">
      {/* ============= PRINT-ONLY COVER PAGE ============= */}
      <div className="print-only print-cover">
        <div>
          <div className="print-cover-band">
            <div className="print-cover-eyebrow">{currentOrg()?.name ?? tx("Karios")}{" "}{tx("· Maintenance Analytics")}</div>
            <h1 className="print-cover-title">{tx("Maintenance")}<br />{tx("Performance Report")}</h1>
            <p className="print-cover-sub">{label}</p>
            <dl className="print-cover-meta">
              <div>
                <dt>{tx("Period")}</dt>
                <dd>
                  {start.toLocaleString(appLocale(), { month: "short", day: "numeric", year: "numeric" })}
                  {" → "}
                  {new Date(end.getTime() - 1).toLocaleString(appLocale(), { month: "short", day: "numeric", year: "numeric" })}
                </dd>
              </div>
              <div>
                <dt>{tx("Fleet")}</dt>
                <dd>{machines.length}{" "}{tx("machines · {0}h window", [(periodMinutes / 60).toFixed(0)])}</dd>
              </div>
              <div>
                <dt>{tx("Generated")}</dt>
                <dd>{generatedAt}</dd>
              </div>
            </dl>
          </div>

          <div className="print-cover-body">
            <div className="print-cover-section-label">{tx("Executive summary")}</div>
            <div className="grid grid-cols-3 gap-6" style={{ marginBottom: "8mm" }}>
              <CoverStat label={tx("Availability")} value={`${availability.toFixed(2)}%`} tone={availability >= 95 ? "good" : availability >= 85 ? "warn" : "bad"} />
              <CoverStat label={tx("Breakdowns")} value={String(totalBreakdowns)} />
              <CoverStat label={tx("Total downtime")} value={formatDuration(totalDowntime)} />
              <CoverStat label={tx("MTTR (avg)")} value={formatDuration(mttr)} />
              <CoverStat label={tx("MTTA (avg)")} value={formatDuration(mtta)} />
              <CoverStat label={tx("Top offender")} value={topMachine ? topMachine.name : "—"} sub={topMachine ? formatDuration(topMachine.minutes) : undefined} />
            </div>
            {insights.length > 0 && (
              <div className="print-insights">
                <h3>{tx("Key insights")}</h3>
                <ul>
                  {insights.map((s, i) => (
                    <li key={i} dangerouslySetInnerHTML={{ __html: s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>") }} />
                  ))}
                </ul>
              </div>
            )}
            {activeFilterCount > 0 && (
              <div style={{ fontSize: "8.5pt", color: "#64748b", marginTop: "5mm" }}>
                <strong style={{ letterSpacing: "0.15em", textTransform: "uppercase", fontSize: "7pt" }}>{tx("Filters applied ·")}{" "}</strong>
                {filters.machineId != null && `Machine: ${machineNameById.get(filters.machineId) ?? filters.machineId}  `}
                {filters.problemType && `Type: ${filters.problemType}  `}
                {filters.area && `Area: ${filters.area}  `}
                {filters.technician && `Tech: ${filters.technician}`}
              </div>
            )}
          </div>
        </div>

        <div className="print-cover-footer">
          <img src={"/brand/karios-mark-dark.svg"} alt={tx("Karios")} className="print-logo" />
          <div>{tx("Confidential · For internal distribution only")}</div>
        </div>
      </div>

      {/* Header (screen) */}
      <header className="no-print space-y-4 mb-6 sm:mb-8">

        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-muted-foreground print-muted">{tx("Maintenance Performance Report")}</p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight">{label}</h1>
            <p className="text-xs sm:text-sm text-muted-foreground print-muted mt-1">
              {tx("{0} → {1} · Generated {2}", [start.toLocaleString(appLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }), end.toLocaleString(appLocale(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }), generatedAt])}
            </p>
          </div>
          <div className="no-print flex gap-2">
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-secondary text-secondary-foreground text-sm font-semibold hover:bg-accent transition"
            >
              <Download className="size-4" /> <span className="hidden sm:inline">{tx("Export CSV")}</span>
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3 py-2 sm:px-4 rounded-xl bg-primary text-primary-foreground text-sm sm:text-base font-semibold hover:opacity-90 active:scale-95 transition"
              title={tx("Uses your browser's Save as PDF dialog")}
            >
              <Printer className="size-4" /> <span className="hidden sm:inline">{tx("Export PDF")}</span>
            </button>

          </div>
        </div>

        {/* Range presets */}
        <div className="no-print flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg bg-secondary p-1">
            {(["24h","7d","30d","90d","custom"] as Preset[]).map((p) => (
              <button
                key={p}
                onClick={() => changePreset(p)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-sm font-semibold transition",
                  preset === p ? "bg-primary text-primary-foreground" : "text-secondary-foreground hover:bg-accent",
                )}
              >
                {p === "24h" ? "24h" : p === "custom" ? tx("Custom") : p.replace("d"," days")}
              </button>
            ))}
          </div>
          {preset === "custom" && (
            <Popover>
              <PopoverTrigger asChild>
                <button className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground hover:bg-accent text-sm">
                  <CalendarIcon className="size-4" />
                  <span>{tx("From:")}{" "}{customFrom ? toDateParam(customFrom) : "—"}</span>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
                <Calendar
                  mode="single"
                  selected={customFrom ?? undefined}
                  onSelect={(d) => d && setCustomFrom(d)}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
              </PopoverContent>
            </Popover>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <button className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-secondary text-secondary-foreground hover:bg-accent text-sm">
                <CalendarIcon className="size-4" />
                <span>{tx("To:")}{" "}{toDateParam(anchor)}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 pointer-events-auto" align="start">
              <Calendar
                mode="single"
                selected={anchor}
                onSelect={(d) => d && setAnchor(d)}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
          {toDateParam(anchor) !== toDateParam(new Date()) && (
            <Link
              to="/report/$date"
              params={{ date: toDateParam(new Date()) }}
              search={(prev) => prev}
              className="px-3 py-2 rounded-lg bg-status-running text-status-running-foreground font-semibold text-sm"
            >
              {tx("Now")}
            </Link>
          )}
        </div>
      </header>

      {/* Active filters */}
      {activeFilterCount > 0 && (
        <div className="no-print mb-4 flex items-center gap-2 flex-wrap rounded-xl border border-primary/30 bg-primary/5 p-3">
          <Filter className="size-4 text-primary shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-primary">{tx("Drill-down:")}</span>
          {filters.machineId != null && (
            <FilterChip label={tx("Machine: {0}", [machineNameById.get(filters.machineId) ?? filters.machineId])} onClear={() => updateFilter({ machineId: undefined })} />
          )}
          {filters.problemType && (
            <FilterChip label={tx("Type: {0}", [filters.problemType])} onClear={() => updateFilter({ problemType: undefined })} />
          )}
          {filters.area && (
            <FilterChip label={tx("Area: {0}", [filters.area])} onClear={() => updateFilter({ area: undefined })} />
          )}
          {filters.technician && (
            <FilterChip label={tx("Tech: {0}", [filters.technician])} onClear={() => updateFilter({ technician: undefined })} />
          )}
          <button onClick={clearFilters} className="ml-auto text-xs font-semibold text-muted-foreground hover:text-foreground underline">{tx("Clear all")}</button>
        </div>
      )}

      {/* Executive KPIs — click any card to drill down (hidden in print: cover holds the exec summary) */}
      <section className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">

        <Kpi label={tx("Availability")} value={`${availability.toFixed(2)}%`} sub={tx("{0} machine{1} · {2}h window", [machineCount, machineCount===1?"":"s", (periodMinutes/60).toFixed(0)])} tone={availability >= 95 ? "good" : availability >= 85 ? "warn" : "bad"} onClick={() => setDrill("availability")} />
        <Kpi label={tx("Breakdowns")} value={String(totalBreakdowns)} sub={cancelledCount > 0 ? tx("+{0} cancelled", [cancelledCount]) : tx("{0} machines impacted", [uniqueMachinesImpacted])} onClick={() => setDrill("breakdowns")} />
        <Kpi label={tx("Total downtime")} value={formatDuration(totalDowntime)} sub={tx("{0}h across fleet", [(totalDowntime/60).toFixed(1)])} onClick={() => setDrill("downtime")} />
        <Kpi label={tx("MTTR (avg)")} value={formatDuration(mttr)} sub={tx("Mean time to repair")} onClick={() => setDrill("mttr")} />
        <Kpi label={tx("MTTA (avg)")} value={formatDuration(mtta)} sub={tx("Acknowledge delay")} onClick={() => setDrill("mtta")} />
        <Kpi label={tx("MTBF (fleet)")} value={mtbfHours ? `${mtbfHours.toFixed(1)}h` : "—"} sub={tx("Mean time between failures")} onClick={() => setDrill("mtbf")} />
        <Kpi label={tx("Top offender")} value={topMachine ? topMachine.name : "—"} sub={topMachine ? tx("{0} · {1} events", [formatDuration(topMachine.minutes), topMachine.count]) : undefined} onClick={() => topMachine && updateFilter({ machineId: topMachine.machineId })} />
        <Kpi label={tx("False alarms / cancels")} value={String(cancelledCount + realRepairs.filter(r => r.problem_type === "False Alarm").length)} sub={tx("Data quality signal")} onClick={() => setDrill("quality")} />
      </section>


      {/* Live snapshot */}
      <section className="rounded-2xl bg-card border border-border p-4 sm:p-5 mb-6 sm:mb-8 print-card">
        <h2 className="text-lg sm:text-xl font-bold mb-3 sm:mb-4">{tx("Current fleet state")}</h2>
        <div className="flex items-center gap-4 sm:gap-6 flex-wrap mb-4">
          <Pill color="bg-status-running" label={tx("Running")} value={running} />
          <Pill color="bg-status-down" label={tx("Down")} value={down} />
          <Pill color="bg-status-repair" label={tx("Under repair")} value={underRepair} />
        </div>
        {nonRunning.length === 0 ? (
          <p className="text-sm text-muted-foreground print-muted">{tx("All machines are running ✅")}</p>
        ) : (
          <ul className="text-sm space-y-1">
            {nonRunning.map((m) => (
              <li key={m.id} className="flex items-center gap-2 flex-wrap">
                <span className={`inline-block size-2 rounded-full shrink-0 ${m.status === "down" ? "bg-status-down" : "bg-status-repair"}`} />
                <span className="font-semibold">{m.name}</span>
                <span className="text-muted-foreground print-muted">— {m.status === "down" ? tx("Down") : tx("Under repair")}</span>
                {m.technician_names?.length > 0 && (
                  <span className="text-muted-foreground print-muted">· {m.technician_names.join(", ")}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Trend */}
      {trend.length > 0 && (
        <section className="rounded-2xl bg-card border border-border p-4 sm:p-5 mb-6 print-card">
          <div className="flex items-baseline justify-between flex-wrap gap-2 mb-3">
            <h2 className="text-lg sm:text-xl font-bold">{tx("Downtime & breakdowns trend")}</h2>
            <p className="text-xs text-muted-foreground print-muted">{preset === "24h" ? tx("Per hour") : tx("Per day")}</p>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={trend} margin={{ left: 4, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="key" stroke="currentColor" fontSize={11} />
              <YAxis yAxisId="left" stroke="currentColor" fontSize={11} label={{ value: "min", angle: -90, position: "insideLeft", fill: "currentColor", fontSize: 10 }} />
              <YAxis yAxisId="right" orientation="right" stroke="currentColor" fontSize={11} label={{ value: "count", angle: 90, position: "insideRight", fill: "currentColor", fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "#222", border: "none", borderRadius: 8 }} />
              <Legend />
              <Bar yAxisId="left" dataKey="downtime" name="Downtime (min)" fill="#60a5fa" radius={[6,6,0,0]} />
              <Line yAxisId="right" type="monotone" dataKey="breakdowns" name="Breakdowns" stroke="#f87171" strokeWidth={2} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </section>
      )}

      {/* Pareto + Problem type */}
      {totalBreakdowns > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <ChartCard title={tx("Downtime by machine (Pareto)")}>
            <ResponsiveContainer width="100%" height={Math.max(220, downtimeByMachine.length * 34)}>
              <ComposedChart data={downtimeByMachine} layout="vertical" margin={{ left: 4, right: 24 }}
                onClick={(e) => {
                  const p = e?.activePayload?.[0]?.payload as { machineId?: number } | undefined;
                  if (p?.machineId != null) updateFilter({ machineId: p.machineId });
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis type="number" stroke="currentColor" fontSize={11} />
                <YAxis dataKey="name" type="category" width={110} stroke="currentColor" fontSize={11} />
                <Tooltip contentStyle={{ background: "#222", border: "none", borderRadius: 8 }} formatter={(v: number, k: string) => k === "cumulative" ? `${v}%` : `${v} min`} />
                <Bar dataKey="minutes" name="Downtime (min)" fill="#60a5fa" radius={[0,6,6,0]} style={{ cursor: "pointer" }} />
                <Line dataKey="cumulative" name="Cumulative %" stroke="#fbbf24" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title={tx("Failures by problem type")}>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={byProblemType} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="70%" label
                  onClick={(d: { name?: string }) => d?.name && updateFilter({ problemType: d.name })}
                  style={{ cursor: "pointer" }}
                >
                  {byProblemType.map((e) => (
                    <Cell key={e.name} fill={PROBLEM_COLORS[e.name] ?? "#9ca3af"} />
                  ))}
                </Pie>
                <Legend />
                <Tooltip contentStyle={{ background: "#222", border: "none", borderRadius: 8 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        </section>
      )}

      {/* Area + Technicians */}
      {totalBreakdowns > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <ChartCard title={tx("Downtime by area (top 10)")}>
            <ResponsiveContainer width="100%" height={Math.max(220, byArea.length * 30)}>
              <BarChart data={byArea} layout="vertical" margin={{ left: 4, right: 12 }}
                onClick={(e) => {
                  const p = e?.activePayload?.[0]?.payload as { name?: string } | undefined;
                  if (p?.name) updateFilter({ area: p.name });
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis type="number" stroke="currentColor" fontSize={11} />
                <YAxis dataKey="name" type="category" width={120} stroke="currentColor" fontSize={11} />
                <Tooltip contentStyle={{ background: "#222", border: "none", borderRadius: 8 }} formatter={(v: number) => `${v} min`} />
                <Bar dataKey="minutes" fill="#34d399" radius={[0,6,6,0]} style={{ cursor: "pointer" }} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title={tx("Repairs by technician")}>
            <ResponsiveContainer width="100%" height={Math.max(220, byTech.length * 30)}>
              <BarChart data={byTech} layout="vertical" margin={{ left: 4, right: 12 }}
                onClick={(e) => {
                  const p = e?.activePayload?.[0]?.payload as { name?: string } | undefined;
                  if (p?.name) updateFilter({ technician: p.name });
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis type="number" stroke="currentColor" fontSize={11} />
                <YAxis dataKey="name" type="category" width={120} stroke="currentColor" fontSize={11} />
                <Tooltip contentStyle={{ background: "#222", border: "none", borderRadius: 8 }} formatter={(v: number, k: string) => k === "downtime" ? `${Math.round(v as number)} min` : v} />
                <Legend />
                <Bar dataKey="repairs" name="Repairs" fill="#a78bfa" radius={[0,6,6,0]} style={{ cursor: "pointer" }} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </section>
      )}

      {/* Repairs table (respects filters) */}
      {(() => {
        const tableRepairs = activeFilterCount > 0 ? realRepairs : repairs;
        return (
          <section className="rounded-2xl bg-card border border-border p-4 sm:p-5 print-card">
            <div className="flex items-baseline justify-between gap-2 mb-3 sm:mb-4 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold">{tx("Repairs in this window")}</h2>
              <p className="text-xs text-muted-foreground print-muted">
                {tx("{0} record", [tableRepairs.length])}{tableRepairs.length===1?"":"s"}
                {activeFilterCount > 0 && ` (filtered from ${repairs.length})`}
              </p>
            </div>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">{tx("Loading…")}</p>
            ) : tableRepairs.length === 0 ? (
              <p className="text-sm text-muted-foreground print-muted">{tx("No repairs match the current filters.")}</p>
            ) : (
              <>
                <div className="space-y-3 sm:hidden print:hidden">
                  {tableRepairs.map((r) => (
                    <RepairCard key={r.id} r={r} machineName={machineNameById.get(r.machine_id) ?? `Machine ${r.machine_id}`} />
                  ))}
                </div>
                <div className="hidden sm:block print:block overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="text-left border-b border-border">
                        <Th>{tx("Closed")}</Th><Th>{tx("Machine")}</Th><Th>{tx("Technician(s)")}</Th><Th>{tx("Area")}</Th><Th>{tx("Type")}</Th><Th>{tx("Downtime")}</Th><Th>{tx("Description")}</Th><Th>{tx("Notes")}</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableRepairs.map((r) => (
                        <RepairRow key={r.id} r={r} machineName={machineNameById.get(r.machine_id) ?? `Machine ${r.machine_id}`} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        );
      })()}

      <footer className="mt-8 text-center text-xs text-muted-foreground print-muted">
        {tx("Availability = 1 − (fleet downtime / (machines × window)). MTTR = downtime ÷ breakdowns. MTTA = acknowledge − breakdown. MTBF = uptime ÷ breakdowns.")}
      </footer>

      <DrillSheet
        drill={drill}
        onClose={() => setDrill(null)}
        repairs={realRepairs}
        allRepairs={repairs}
        machineNameById={machineNameById}
        applyMachine={(id) => { updateFilter({ machineId: id }); setDrill(null); }}
        applyProblem={(p) => { updateFilter({ problemType: p }); setDrill(null); }}
      />
    </div>
  );
}


function Kpi({ label, value, sub, tone, onClick }: { label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad"; onClick?: () => void }) {
  const toneClass =
    tone === "good" ? "text-status-running" :
    tone === "warn" ? "text-status-repair" :
    tone === "bad"  ? "text-status-down" : "";
  const clickable = !!onClick;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!clickable}
      className={cn(
        "text-left w-full rounded-2xl bg-card border border-border p-4 print-card transition",
        clickable && "hover:border-primary/60 hover:shadow-md cursor-pointer",
      )}
    >
      <div className="text-xs uppercase tracking-wider text-muted-foreground print-muted flex items-center justify-between">
        <span>{label}</span>
        {clickable && <span className="text-[10px] font-normal opacity-60 no-print">{tx("Drill →")}</span>}
      </div>
      <div className={cn("text-2xl sm:text-3xl font-black mt-1 truncate", toneClass)}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground print-muted mt-1">{sub}</div>}
    </button>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-2.5 py-1 text-xs font-semibold">
      {label}
      <button onClick={onClear} className="rounded-full hover:bg-primary-foreground/20 p-0.5" aria-label={tx("Remove filter")}>
        <X className="size-3" />
      </button>
    </span>
  );
}

function Pill({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-block size-3 rounded-full ${color}`} />
      <span className="text-sm text-muted-foreground print-muted">{label}</span>
      <span className="text-xl font-bold">{value}</span>
    </div>
  );
}

function ChartCard({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-card border border-border p-5 print-card", className)}>
      <h3 className="font-bold mb-3">{title}</h3>
      {children}
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="py-2 pr-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">{children}</th>;
}



function RepairRow({ r, machineName }: { r: RepairRecord; machineName: string }) {
  return (
    <tr className={cn("border-b border-border/50 hover:bg-secondary/30 align-top", r.cancelled && "opacity-70")}>
      <td className="py-2 pr-3 whitespace-nowrap">
        <div>{formatTime(r.closed_at)}</div>
        <div className="text-[10px] text-muted-foreground">{new Date(r.closed_at).toLocaleDateString()}</div>
      </td>
      <td className="py-2 pr-3 font-semibold">
        <div className="flex items-center gap-2">
          <span>{machineName}</span>
          {r.cancelled && (
            <span className="rounded bg-destructive/15 text-destructive text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5">
              {tx("Cancelled")}
            </span>
          )}
        </div>
      </td>
      <td className="py-2 pr-3">{r.cancelled ? (r.cancelled_by ?? "admin") : r.technician_names?.join(", ") || "—"}</td>
      <td className="py-2 pr-3">{r.machine_area || "—"}</td>
      <td className="py-2 pr-3">{r.problem_type || "—"}</td>
      <td className="py-2 pr-3 whitespace-nowrap">{r.cancelled ? "—" : formatDuration(r.total_downtime_minutes)}</td>
      <td className="py-2 pr-3 max-w-[260px]">{r.repair_description}</td>
      <td className="py-2 pr-3 max-w-[200px] text-muted-foreground print-muted">{r.closure_notes || ""}</td>
    </tr>
  );
}

function RepairCard({ r, machineName }: { r: RepairRecord; machineName: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-secondary/30 p-3 space-y-2 text-sm", r.cancelled && "opacity-70")}>
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-base truncate flex items-center gap-2">
          <span className="truncate">{machineName}</span>
          {r.cancelled && (
            <span className="rounded bg-destructive/15 text-destructive text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5">
              {tx("Cancelled")}
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground shrink-0">{new Date(r.closed_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {r.problem_type && <span className="rounded bg-background px-2 py-0.5">{r.problem_type}</span>}
        {r.machine_area && <span className="rounded bg-background px-2 py-0.5">{r.machine_area}</span>}
        {!r.cancelled && (
          <span className="rounded bg-background px-2 py-0.5 font-semibold">{formatDuration(r.total_downtime_minutes)}</span>
        )}
      </div>
      {r.cancelled ? (
        <div className="text-xs text-muted-foreground">{tx("Cancelled by")}{" "}{r.cancelled_by ?? "admin"}</div>
      ) : (
        r.technician_names?.length > 0 && (
          <div className="text-xs text-muted-foreground">👤 {r.technician_names.join(", ")}</div>
        )
      )}
      <div className="text-sm">{r.repair_description}</div>
      {r.closure_notes && (
        <div className="text-xs text-muted-foreground italic">{r.closure_notes}</div>
      )}
    </div>
  );
}

const DRILL_META: Record<DrillKey, { title: string; description: string }> = {
  availability: { title: tx("Availability drill-down"), description: tx("Machines contributing most to downtime and lost availability") },
  breakdowns:   { title: tx("Breakdowns drill-down"), description: tx("Distribution of breakdowns by machine and problem type") },
  downtime:     { title: tx("Total downtime drill-down"), description: tx("Where the minutes were lost — by machine and by problem type") },
  mttr:         { title: tx("MTTR drill-down"), description: tx("Repair-duration outliers by machine and by problem type") },
  mtta:         { title: tx("MTTA drill-down"), description: tx("Acknowledgement delay by machine and by problem type") },
  mtbf:         { title: tx("MTBF drill-down"), description: tx("Failure frequency by machine and by problem type") },
  top:          { title: tx("Top offender drill-down"), description: tx("Deepest look at the worst-performing machine") },
  quality:      { title: tx("Data quality drill-down"), description: tx("False alarms and cancelled tickets — signal vs. noise") },
};

function DrillSheet({
  drill, onClose, repairs, allRepairs, machineNameById, applyMachine, applyProblem,
}: {
  drill: DrillKey | null;
  onClose: () => void;
  repairs: RepairRecord[];
  allRepairs: RepairRecord[];
  machineNameById: Map<number, string>;
  applyMachine: (id: number) => void;
  applyProblem: (p: string) => void;
}) {
  const open = drill != null;
  const meta = drill ? DRILL_META[drill] : null;

  const source = useMemo(() => {
    if (drill === "quality") return allRepairs.filter((r) => r.cancelled || r.problem_type === "False Alarm");
    return repairs;
  }, [drill, repairs, allRepairs]);

  const byMachine = useMemo(() => {
    const map = new Map<number, { machineId: number; name: string; count: number; downtime: number; mttrSum: number; mttaSum: number; mttaN: number }>();
    for (const r of source) {
      const cur = map.get(r.machine_id) ?? { machineId: r.machine_id, name: machineNameById.get(r.machine_id) ?? `Machine ${r.machine_id}`, count: 0, downtime: 0, mttrSum: 0, mttaSum: 0, mttaN: 0 };
      cur.count += 1;
      cur.downtime += r.total_downtime_minutes ?? 0;
      cur.mttrSum += r.total_downtime_minutes ?? 0;
      const ack = (new Date(r.acknowledged_at).getTime() - new Date(r.breakdown_at).getTime()) / 60000;
      if (Number.isFinite(ack) && ack >= 0) { cur.mttaSum += ack; cur.mttaN += 1; }
      map.set(r.machine_id, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.downtime - a.downtime);
  }, [source, machineNameById]);

  const byProblem = useMemo(() => {
    const map = new Map<string, { name: string; count: number; downtime: number }>();
    for (const r of source) {
      const k = r.problem_type || "Other";
      const cur = map.get(k) ?? { name: k, count: 0, downtime: 0 };
      cur.count += 1;
      cur.downtime += r.total_downtime_minutes ?? 0;
      map.set(k, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.downtime - a.downtime);
  }, [source]);

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{meta?.title}</SheetTitle>
          <SheetDescription>{meta?.description}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">{tx("By machine")}</h3>
            {byMachine.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx("No data.")}</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="text-left p-2">{tx("Machine")}</th>
                      <th className="text-right p-2">{tx("Events")}</th>
                      <th className="text-right p-2">{tx("Downtime")}</th>
                      <th className="text-right p-2">{tx("MTTR")}</th>
                      <th className="text-right p-2">{tx("MTTA")}</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {byMachine.map((m) => (
                      <tr key={m.machineId} className="border-t border-border hover:bg-secondary/30">
                        <td className="p-2 font-semibold">{m.name}</td>
                        <td className="p-2 text-right tabular-nums">{m.count}</td>
                        <td className="p-2 text-right tabular-nums">{formatDuration(m.downtime)}</td>
                        <td className="p-2 text-right tabular-nums">{m.count ? formatDuration(Math.round(m.mttrSum / m.count)) : "—"}</td>
                        <td className="p-2 text-right tabular-nums">{m.mttaN ? formatDuration(Math.round(m.mttaSum / m.mttaN)) : "—"}</td>
                        <td className="p-2 text-right">
                          <button onClick={() => applyMachine(m.machineId)} className="text-xs font-semibold text-primary hover:underline">
                            {tx("Filter →")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">{tx("By problem type")}</h3>
            {byProblem.length === 0 ? (
              <p className="text-sm text-muted-foreground">{tx("No data.")}</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="text-left p-2">{tx("Type")}</th>
                      <th className="text-right p-2">{tx("Events")}</th>
                      <th className="text-right p-2">{tx("Downtime")}</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {byProblem.map((p) => (
                      <tr key={p.name} className="border-t border-border hover:bg-secondary/30">
                        <td className="p-2 font-semibold">
                          <span className="inline-block size-2 rounded-full mr-2 align-middle" style={{ background: PROBLEM_COLORS[p.name] ?? "#9ca3af" }} />
                          {p.name}
                        </td>
                        <td className="p-2 text-right tabular-nums">{p.count}</td>
                        <td className="p-2 text-right tabular-nums">{formatDuration(p.downtime)}</td>
                        <td className="p-2 text-right">
                          <button onClick={() => applyProblem(p.name)} className="text-xs font-semibold text-primary hover:underline">
                            {tx("Filter →")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">{tx("Records ({0})", [source.length])}</h3>
            <div className="space-y-2 max-h-[40vh] overflow-y-auto">
              {source.slice(0, 100).map((r) => (
                <div key={r.id} className="rounded-lg border border-border bg-secondary/20 p-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{machineNameById.get(r.machine_id) ?? tx("Machine {0}", [r.machine_id])}</span>
                    <span className="text-muted-foreground">{formatTime(r.closed_at)} · {new Date(r.closed_at).toLocaleDateString()}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                    {r.problem_type && <span>{r.problem_type}</span>}
                    {r.machine_area && <span>· {r.machine_area}</span>}
                    {!r.cancelled && <span>· {formatDuration(r.total_downtime_minutes)}</span>}
                    {r.cancelled && <span className="text-destructive">{tx("· Cancelled")}</span>}
                  </div>
                  {r.repair_description && <div className="mt-1">{r.repair_description}</div>}
                </div>
              ))}
              {source.length > 100 && <p className="text-xs text-muted-foreground text-center">{tx("Showing 100 of")}{" "}{source.length}</p>}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CoverStat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "warn" | "bad" }) {
  const toneClass = tone === "good" ? "tone-good" : tone === "warn" ? "tone-warn" : tone === "bad" ? "tone-bad" : "";
  return (
    <div>
      <div className="kpi-label" style={{ fontSize: "7pt", letterSpacing: "0.2em", textTransform: "uppercase", color: "#64748b" }}>{label}</div>
      <div className={cn("kpi-value", toneClass)} style={{ fontFamily: '"Fraunces", "Times New Roman", serif', fontWeight: 600, fontSize: "24pt", lineHeight: 1.05, marginTop: "2mm", letterSpacing: "-0.02em" }}>{value}</div>
      {sub && <div className="kpi-sub" style={{ fontSize: "7.5pt", color: "#6b7280", marginTop: "1mm" }}>{sub}</div>}
    </div>
  );
}
