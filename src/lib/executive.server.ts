// Server-only aggregation helpers for the executive (CEO) portal. Read-only.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const TZ = "America/Toronto";

export type Range = { from: string; to: string }; // ISO datetimes

export interface ExecMachine {
  id: number;
  name: string;
  category: string;
  status: string;
  breakdownStartedAt: string | null;
  acknowledgedAt: string | null;
  technicianNames: string[];
  downtimeMin: number;
  incidents: number;
  mttrMin: number | null;
  mttaMin: number | null;
  availability: number; // 0..100
}

export interface ExecSection {
  key: string;
  label: string;
  machines: ExecMachine[];
  downtimeMin: number;
  incidents: number;
  mttrMin: number | null;
  availability: number;
  down: number;
  underRepair: number;
  running: number;
}

export interface ExecIncident {
  id: string;
  machineId: number;
  machineName: string;
  breakdownAt: string;
  acknowledgedAt: string;
  closedAt: string;
  downtimeMin: number;
  mttaMin: number;
  mttrMin: number;
  problemType: string | null;
  technicianNames: string[];
}

export interface ExecKpis {
  availability: number;
  mttaMin: number | null;
  mttrMin: number | null;
  mtbfHours: number | null;
  incidents: number;
  downtimeHours: number;
}

const LABELS: Record<string, string> = {
  shears: "Shears",
  stirrups: "Stirrups",
  benders: "Benders",
  double_benders: "Double Benders",
  cranes: "Cranes",
};

export function sectionLabel(key: string): string {
  return (
    LABELS[key] ??
    key
      .split(/[_\s-]+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ")
  );
}

function minutes(a: string, b: string): number {
  return Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function dayKey(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

type HistoryRow = {
  id: string;
  machine_id: number;
  breakdown_at: string;
  acknowledged_at: string;
  closed_at: string;
  total_downtime_minutes: number;
  problem_type: string | null;
  technician_names: string[] | null;
  cancelled: boolean | null;
};

async function loadHistory(range: Range): Promise<HistoryRow[]> {
  const { data, error } = await supabaseAdmin
    .from("repair_history")
    .select(
      "id, machine_id, breakdown_at, acknowledged_at, closed_at, total_downtime_minutes, problem_type, technician_names, cancelled",
    )
    .gte("breakdown_at", range.from)
    .lte("breakdown_at", range.to)
    .order("breakdown_at", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as HistoryRow[]).filter((r) => !r.cancelled);
}

function kpisFrom(rows: HistoryRow[], machineCount: number, periodMin: number): ExecKpis {
  const downtime = rows.reduce((a, r) => a + (r.total_downtime_minutes || 0), 0);
  const mttas = rows.map((r) => minutes(r.breakdown_at, r.acknowledged_at));
  const mttrs = rows.map((r) => minutes(r.acknowledged_at, r.closed_at));
  const capacity = Math.max(1, machineCount * periodMin);
  const uptime = Math.max(0, capacity - downtime);
  return {
    availability: Math.min(100, (uptime / capacity) * 100),
    mttaMin: median(mttas),
    mttrMin: median(mttrs),
    mtbfHours: rows.length ? uptime / rows.length / 60 : null,
    incidents: rows.length,
    downtimeHours: downtime / 60,
  };
}

export interface ExecOverview {
  range: Range;
  periodMinutes: number;
  kpis: ExecKpis;
  previousKpis: ExecKpis;
  sections: ExecSection[];
  trend: { date: string; downtimeMin: number; incidents: number }[];
  problemTypes: { type: string; count: number; downtimeMin: number }[];
  topDowntime: { name: string; downtimeMin: number }[];
  topIncidents: { name: string; incidents: number }[];
  ackBuckets: { bucket: string; count: number }[];
  live: { down: number; underRepair: number; running: number; total: number };
  openIncidents: {
    machineId: number;
    machineName: string;
    status: string;
    since: string | null;
    acknowledged: boolean;
    technicianNames: string[];
  }[];
  generatedAt: string;
}

export async function buildOverview(range: Range): Promise<ExecOverview> {
  const { data: machineRows, error: mErr } = await supabaseAdmin
    .from("machines")
    .select("id, name, category, status, breakdown_started_at, acknowledged_at, technician_names")
    .order("category")
    .order("name");
  if (mErr) throw new Error(mErr.message);
  const machines = (machineRows ?? []) as unknown as {
    id: number;
    name: string;
    category: string;
    status: string;
    breakdown_started_at: string | null;
    acknowledged_at: string | null;
    technician_names: string[] | null;
  }[];

  const rows = await loadHistory(range);

  const periodMin = Math.max(1, minutes(range.from, range.to));
  const spanMs = new Date(range.to).getTime() - new Date(range.from).getTime();
  const prevRange: Range = {
    from: new Date(new Date(range.from).getTime() - spanMs).toISOString(),
    to: range.from,
  };
  const prevRows = await loadHistory(prevRange);

  const byMachine = new Map<number, HistoryRow[]>();
  for (const r of rows) {
    const list = byMachine.get(r.machine_id) ?? [];
    list.push(r);
    byMachine.set(r.machine_id, list);
  }

  const execMachines: ExecMachine[] = machines.map((m) => {
    const list = byMachine.get(m.id) ?? [];
    const downtimeMin = list.reduce((a, r) => a + (r.total_downtime_minutes || 0), 0);
    return {
      id: m.id,
      name: m.name,
      category: m.category,
      status: m.status,
      breakdownStartedAt: m.breakdown_started_at,
      acknowledgedAt: m.acknowledged_at,
      technicianNames: m.technician_names ?? [],
      downtimeMin,
      incidents: list.length,
      mttrMin: median(list.map((r) => minutes(r.acknowledged_at, r.closed_at))),
      mttaMin: median(list.map((r) => minutes(r.breakdown_at, r.acknowledged_at))),
      availability: Math.max(0, Math.min(100, ((periodMin - downtimeMin) / periodMin) * 100)),
    };
  });

  const sectionKeys = Array.from(new Set(execMachines.map((m) => m.category)));
  const sections: ExecSection[] = sectionKeys.map((key) => {
    const list = execMachines.filter((m) => m.category === key);
    const downtimeMin = list.reduce((a, m) => a + m.downtimeMin, 0);
    const incidents = list.reduce((a, m) => a + m.incidents, 0);
    const ids = new Set(list.map((m) => m.id));
    const secRows = rows.filter((r) => ids.has(r.machine_id));
    const capacity = Math.max(1, list.length * periodMin);
    return {
      key,
      label: sectionLabel(key),
      machines: list.sort((a, b) => b.downtimeMin - a.downtimeMin),
      downtimeMin,
      incidents,
      mttrMin: median(secRows.map((r) => minutes(r.acknowledged_at, r.closed_at))),
      availability: Math.max(0, Math.min(100, ((capacity - downtimeMin) / capacity) * 100)),
      down: list.filter((m) => m.status === "down").length,
      underRepair: list.filter((m) => m.status === "under_repair").length,
      running: list.filter((m) => m.status === "running").length,
    };
  });
  sections.sort((a, b) => b.downtimeMin - a.downtimeMin);

  // trend buckets
  const trendMap = new Map<string, { downtimeMin: number; incidents: number }>();
  for (const r of rows) {
    const k = dayKey(r.breakdown_at);
    const cur = trendMap.get(k) ?? { downtimeMin: 0, incidents: 0 };
    cur.downtimeMin += r.total_downtime_minutes || 0;
    cur.incidents += 1;
    trendMap.set(k, cur);
  }
  const trend = Array.from(trendMap.entries())
    .map(([date, v]) => ({ date, ...v }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const ptMap = new Map<string, { count: number; downtimeMin: number }>();
  for (const r of rows) {
    const k = r.problem_type ?? "unspecified";
    const cur = ptMap.get(k) ?? { count: 0, downtimeMin: 0 };
    cur.count += 1;
    cur.downtimeMin += r.total_downtime_minutes || 0;
    ptMap.set(k, cur);
  }
  const problemTypes = Array.from(ptMap.entries())
    .map(([type, v]) => ({ type, ...v }))
    .sort((a, b) => b.count - a.count);

  const buckets = [
    { bucket: "< 5 min", test: (v: number) => v < 5 },
    { bucket: "5–15 min", test: (v: number) => v >= 5 && v < 15 },
    { bucket: "15–30 min", test: (v: number) => v >= 15 && v < 30 },
    { bucket: "30–60 min", test: (v: number) => v >= 30 && v < 60 },
    { bucket: "> 60 min", test: (v: number) => v >= 60 },
  ];
  const ackValues = rows.map((r) => minutes(r.breakdown_at, r.acknowledged_at));
  const ackBuckets = buckets.map((b) => ({ bucket: b.bucket, count: ackValues.filter(b.test).length }));

  return {
    range,
    periodMinutes: periodMin,
    kpis: kpisFrom(rows, machines.length, periodMin),
    previousKpis: kpisFrom(prevRows, machines.length, periodMin),
    sections,
    trend,
    problemTypes,
    topDowntime: [...execMachines]
      .filter((m) => m.downtimeMin > 0)
      .sort((a, b) => b.downtimeMin - a.downtimeMin)
      .slice(0, 5)
      .map((m) => ({ name: m.name, downtimeMin: m.downtimeMin })),
    topIncidents: [...execMachines]
      .filter((m) => m.incidents > 0)
      .sort((a, b) => b.incidents - a.incidents)
      .slice(0, 5)
      .map((m) => ({ name: m.name, incidents: m.incidents })),
    ackBuckets,
    live: {
      down: machines.filter((m) => m.status === "down").length,
      underRepair: machines.filter((m) => m.status === "under_repair").length,
      running: machines.filter((m) => m.status === "running").length,
      total: machines.length,
    },
    openIncidents: machines
      .filter((m) => m.status !== "running")
      .map((m) => ({
        machineId: m.id,
        machineName: m.name,
        status: m.status,
        since: m.breakdown_started_at,
        acknowledged: Boolean(m.acknowledged_at),
        technicianNames: m.technician_names ?? [],
      }))
      .sort((a, b) => (a.since ?? "").localeCompare(b.since ?? "")),
    generatedAt: new Date().toISOString(),
  };
}

export async function buildMachineIncidents(range: Range, machineId: number): Promise<ExecIncident[]> {
  const rows = (await loadHistory(range)).filter((r) => r.machine_id === machineId);
  const { data } = await supabaseAdmin.from("machines").select("id, name").eq("id", machineId).maybeSingle();
  const name = ((data ?? {}) as { name?: string }).name ?? `#${machineId}`;
  return rows.map((r) => ({
    id: r.id,
    machineId: r.machine_id,
    machineName: name,
    breakdownAt: r.breakdown_at,
    acknowledgedAt: r.acknowledged_at,
    closedAt: r.closed_at,
    downtimeMin: r.total_downtime_minutes || 0,
    mttaMin: minutes(r.breakdown_at, r.acknowledged_at),
    mttrMin: minutes(r.acknowledged_at, r.closed_at),
    problemType: r.problem_type,
    technicianNames: r.technician_names ?? [],
  }));
}

export { mean, median };
