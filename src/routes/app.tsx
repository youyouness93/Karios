import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarCheck, ClipboardList, RefreshCw, Search, Siren, Timer } from "lucide-react";
import { categoriesOf, categoryMeta, symptomLabel, type Machine } from "@/lib/andon";
import { fetchTechnicians, fetchBreaks, computeStatus } from "@/lib/technicians";
import { useMachines } from "@/hooks/use-machines";
import { useOverview, pctDelta } from "@/hooks/use-overview";
import { workOrderCounts } from "@/lib/work-orders.functions";
import { listPmsAdmin } from "@/lib/pm.functions";
import { AssignTechniciansButton } from "@/components/admin/AssignTechniciansButton";
import { CancelDownButton } from "@/components/admin/CancelDownButton";
import { DeclareBreakdownDialog } from "@/components/erp/DeclareBreakdownDialog";
import {
  Btn,
  EmptyState,
  Kpi,
  KpiStrip,
  MachineStatusPill,
  PageBody,
  PageHeader,
  Panel,
  PanelHeader,
  StatusPill,
  ToolbarSep,
  fmtClock,
  fmtDuration,
} from "@/components/erp/erp";
import { formatPmDate } from "@/components/pm/PmPanel";
import { currentOrg, orgTz } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: tx("Cockpit — Karios") },
      { name: "description", content: "Live equipment status, open breakdowns, technicians and plant KPIs." },
    ],
  }),
  component: Cockpit,
});

const SEVERITY: Record<string, number> = { down: 0, under_repair: 1, pm: 2, running: 3 };
const ESCALATION_MS = 10 * 60_000;

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function sinceLabel(iso: string | null | undefined, now: number) {
  if (!iso) return "—";
  const d = new Date(iso);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return d.toLocaleString(appLocale(), {
    ...(sameDay ? {} : { day: "2-digit", month: "short" }),
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: orgTz(),
  });
}

function Cockpit() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const now = useNow();
  const { data: machines, dataUpdatedAt } = useMachines();
  const { data: overview } = useOverview(7);
  const { data: technicians } = useQuery({ queryKey: ["technicians"], queryFn: fetchTechnicians, refetchInterval: 30_000 });
  const { data: breaks } = useQuery({ queryKey: ["technician-breaks"], queryFn: fetchBreaks, refetchInterval: 60_000 });
  const woCountsFn = useServerFn(workOrderCounts);
  const { data: wo } = useQuery({ queryKey: ["wo-counts"], queryFn: () => woCountsFn(), refetchInterval: 60_000 });
  const pmFn = useServerFn(listPmsAdmin);
  const { data: pms } = useQuery({ queryKey: ["pm-admin"], queryFn: () => pmFn(), refetchInterval: 60_000 });

  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [declare, setDeclare] = useState(false);

  const mlist = machines ?? [];
  const down = mlist.filter((m) => m.status === "down");
  const repairing = mlist.filter((m) => m.status === "under_repair");
  const inPm = mlist.filter((m) => m.status === "pm");
  const running = mlist.filter((m) => m.status === "running");
  const open = [...down, ...repairing].sort(
    (a, b) => (SEVERITY[a.status] - SEVERITY[b.status]) || (a.breakdown_started_at ?? "").localeCompare(b.breakdown_started_at ?? ""),
  );

  const availability = useMemo(() => {
    const map = new Map<number, number>();
    for (const s of overview?.sections ?? []) for (const m of s.machines) map.set(m.id, m.availability);
    return map;
  }, [overview]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return mlist
      .filter((m) => category === "all" || m.category === category)
      .filter((m) => status === "all" || m.status === status)
      .filter((m) => !needle || m.name.toLowerCase().includes(needle))
      .sort((a, b) => SEVERITY[a.status] - SEVERITY[b.status] || a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [mlist, category, status, q]);

  const techRows = useMemo(() => {
    const date = new Date(now);
    return (technicians ?? [])
      .filter((t) => t.active)
      .map((t) => ({ t, s: computeStatus(t, (breaks ?? []).filter((b) => b.technician_id === t.id), mlist, date) }))
      .sort((a, b) => ORDER[a.s.status] - ORDER[b.s.status] || a.t.name.localeCompare(b.t.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [technicians, breaks, mlist, Math.floor(now / 30_000)]);
  const onShift = techRows.filter((r) => r.s.status !== "off_shift");

  const k = overview?.kpis;
  const p = overview?.previousKpis;
  const trend = overview?.trend ?? [];
  const upcomingPm = (pms ?? [])
    .filter((x) => x.status === "planned" || x.status === "in_progress")
    .sort((a, b) => a.planned_start.localeCompare(b.planned_start))
    .slice(0, 4);

  const delta = (cur?: number | null, prev?: number | null, lowerIsBetter = false, unit = "%") => {
    const d = pctDelta(cur, prev);
    if (d == null) return { text: undefined, good: undefined };
    return { text: tx("{0} {1} {2} vs prev. 7 d", [d >= 0 ? "▲" : "▼", Math.abs(d).toFixed(1), unit]), good: lowerIsBetter ? d <= 0 : d >= 0 };
  };
  const mtta = delta(k?.mttaMin, p?.mttaMin, true);
  const mttr = delta(k?.mttrMin, p?.mttrMin, true);
  const mtbf = delta(k?.mtbfHours, p?.mtbfHours);
  const availDelta = k && p ? k.availability - p.availability : null;

  return (
    <>
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? tx("Karios") }, { label: tx("Supervision") }, { label: tx("Cockpit") }]}
        title={tx("Cockpit")}
        sub={tx("Live overview · refreshed {0}", [dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString("en-GB", { hour12: false, timeZone: orgTz() }) : "—"])}
        toolbar={
          <>
            <Btn onClick={() => qc.invalidateQueries()}>
              <RefreshCw />{" "}{tx("Refresh")}
            </Btn>
            <ToolbarSep />
            <Btn variant="danger" onClick={() => setDeclare(true)}>
              <Siren />{" "}{tx("Declare breakdown")}
            </Btn>
          </>
        }
      />
      <PageBody>
        <KpiStrip cols={6}>
          <Kpi
            label={tx("Machines down")}
            value={down.length}
            tone={down.length ? "down" : undefined}
            hint={tx("{0} under repair · {1} PM · {2} running", [repairing.length, inPm.length, running.length])}
          />
          <Kpi
            label={tx("Availability · 7 d")}
            value={k ? k.availability.toFixed(1) : "—"}
            unit="%"
            delta={availDelta == null ? undefined : tx("{0} {1} pt vs prev.", [availDelta >= 0 ? "▲" : "▼", Math.abs(availDelta).toFixed(1)])}
            deltaGood={availDelta == null ? undefined : availDelta >= 0}
            spark={trend.map((t) => -t.downtimeMin)}
          />
          <Kpi label={tx("MTTA median")} value={k?.mttaMin != null ? Math.round(k.mttaMin) : "—"} unit="min" delta={mtta.text} deltaGood={mtta.good} />
          <Kpi label={tx("MTTR median")} value={k?.mttrMin != null ? Math.round(k.mttrMin) : "—"} unit="min" delta={mttr.text} deltaGood={mttr.good} />
          <Kpi label="MTBF" value={k?.mtbfHours != null ? k.mtbfHours.toFixed(1) : "—"} unit="h" delta={mtbf.text} deltaGood={mtbf.good} spark={trend.map((t) => t.incidents)} />
          <Kpi
            label={tx("Technicians on shift")}
            value={onShift.length}
            unit={`/ ${techRows.length}`}
            hint={tx("{0} busy · {1} on break", [techRows.filter((r) => r.s.status === "busy").length, techRows.filter((r) => r.s.status === "on_break").length])}
          />
        </KpiStrip>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Panel>
            <PanelHeader
              title={tx("Equipment status")}
              meta={tx("{0} of {1} machines · live", [rows.length, mlist.length])}
              right={
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input className="erp-input h-7 w-40 pl-7 text-xs" placeholder={tx("Find a machine")} value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <select className="erp-select h-7 w-auto text-xs" value={category} onChange={(e) => setCategory(e.target.value)} aria-label={tx("Category")}>
                    <option value="all">{tx("All categories")}</option>
                    {categoriesOf(mlist).map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <select className="erp-select h-7 w-auto text-xs" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={tx("Status")}>
                    <option value="all">{tx("All statuses")}</option>
                    <option value="down">{tx("Down")}</option>
                    <option value="under_repair">{tx("Under repair")}</option>
                    <option value="pm">{tx("In PM")}</option>
                    <option value="running">{tx("Running")}</option>
                  </select>
                </>
              }
            />
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{tx("Machine")}</th>
                    <th>{tx("Category")}</th>
                    <th>{tx("Status")}</th>
                    <th>{tx("Since")}</th>
                    <th className="r">{tx("Duration")}</th>
                    <th>{tx("Technicians")}</th>
                    <th>{tx("Reported issue")}</th>
                    <th className="r">{tx("Avail. 7 d")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => {
                    const since = m.status === "running" ? m.updated_at : m.breakdown_started_at ?? m.updated_at;
                    const active = m.status !== "running";
                    const avail = availability.get(m.id);
                    return (
                      <tr key={m.id} className="is-link" onClick={() => navigate({ to: "/machine/$id", params: { id: m.id } as never })}>
                        <td className="font-semibold">{m.name}</td>
                        <td className="text-muted-foreground">{categoryMeta(m.category).label}</td>
                        <td>
                          <MachineStatusPill status={m.status} />
                        </td>
                        <td className="num text-xs whitespace-nowrap">{sinceLabel(since, now)}</td>
                        <td className={`num r font-semibold whitespace-nowrap ${m.status === "down" ? "text-status-down" : m.status === "under_repair" ? "text-status-repair" : ""}`}>
                          {active && since ? fmtDuration(now - new Date(since).getTime()) : ""}
                        </td>
                        <td className="max-w-[160px] truncate">{(m.technician_names ?? []).join(", ")}</td>
                        <td className="max-w-[240px] truncate text-muted-foreground">
                          {[symptomLabel(m.reported_symptom), m.reported_area].filter(Boolean).join(" · ")}
                        </td>
                        <td className="num r text-muted-foreground">{avail != null ? `${avail.toFixed(1)} %` : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.length === 0 && <EmptyState title={tx("No machine matches these filters")} />}
            </div>
          </Panel>

          <div className="grid gap-4">
            <Panel accent={open.length ? "down" : "running"}>
              <PanelHeader title={tx("Open breakdowns")} meta={open.length} right={<Link to="/breakdowns" className="text-xs font-medium text-primary hover:underline">{tx("View all")}</Link>} />
              {open.length === 0 && <EmptyState title={tx("All machines are running")} />}
              {open.map((m) => (
                <OpenBreakdown key={m.id} m={m} now={now} />
              ))}
            </Panel>

            <Panel>
              <PanelHeader title={tx("Technicians")} meta={tx("{0} on shift", [onShift.length])} right={<Link to="/technicians" className="text-xs font-medium text-primary hover:underline">{tx("Planning")}</Link>} />
              <table className="erp-table">
                <tbody>
                  {techRows.slice(0, 10).map(({ t, s }) => (
                    <tr key={t.id}>
                      <td className="font-semibold">{t.name}</td>
                      <td className="r">
                        <TechStatus s={s} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {techRows.length === 0 && <EmptyState title={tx("No technicians yet")} />}
            </Panel>

            <Panel>
              <PanelHeader title={tx("Maintenance backlog")} />
              <div className="grid grid-cols-3 divide-x divide-line-soft border-b border-line-soft text-center">
                <Link to="/work-orders" className="py-2.5 hover:bg-secondary">
                  <div className="num text-lg font-semibold">{wo?.open ?? "—"}</div>
                  <div className="text-[11px] text-muted-foreground">{tx("Open WOs")}</div>
                </Link>
                <Link to="/work-orders" className="py-2.5 hover:bg-secondary">
                  <div className={`num text-lg font-semibold ${wo?.overdue ? "text-status-down" : ""}`}>{wo?.overdue ?? "—"}</div>
                  <div className="text-[11px] text-muted-foreground">{tx("Overdue")}</div>
                </Link>
                <Link to="/work-orders" className="py-2.5 hover:bg-secondary">
                  <div className={`num text-lg font-semibold ${wo?.urgent ? "text-status-repair" : ""}`}>{wo?.urgent ?? "—"}</div>
                  <div className="text-[11px] text-muted-foreground">{tx("Urgent")}</div>
                </Link>
              </div>
              {upcomingPm.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-muted-foreground">{tx("No preventive maintenance planned.")}</div>
              ) : (
                upcomingPm.map((pm) => (
                  <Link key={pm.id} to="/pm" className="flex items-center gap-2 border-b border-line-soft px-3.5 py-2 last:border-0 hover:bg-secondary">
                    <CalendarCheck className="size-4 text-status-pm" />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{pm.machines?.name ?? tx("Machine")} · {pm.title ?? "PM"}</div>
                      <div className="num text-[11px] text-muted-foreground">{formatPmDate(pm.planned_start)}</div>
                    </div>
                    {pm.status === "in_progress" && <StatusPill tone="pm" className="ml-auto">{tx("In progress")}</StatusPill>}
                  </Link>
                ))
              )}
              <div className="flex gap-2 border-t border-line-soft px-3.5 py-2.5">
                <Btn size="sm" onClick={() => navigate({ to: "/work-orders", search: { new: "1" } as never })}>
                  <ClipboardList />{" "}{tx("New work order")}
                </Btn>
                <Btn size="sm" onClick={() => navigate({ to: "/pm", search: { new: "1" } as never })}>
                  <CalendarCheck />{" "}{tx("Plan PM")}
                </Btn>
              </div>
            </Panel>
          </div>
        </div>
      </PageBody>
      {declare && <DeclareBreakdownDialog machines={mlist} onClose={() => setDeclare(false)} />}
    </>
  );
}

const ORDER: Record<string, number> = { busy: 0, available: 1, on_break: 2, off_shift: 3 };

function TechStatus({ s }: { s: ReturnType<typeof computeStatus> }) {
  if (s.status === "busy") return <StatusPill tone="repair" plain>{tx("Busy ·")}{" "}{s.machines.map((m) => m.name).join(", ")}</StatusPill>;
  if (s.status === "available") return <StatusPill tone="running" plain>{tx("Available")}</StatusPill>;
  if (s.status === "on_break")
    return (
      <StatusPill tone="neutral" plain>
        {tx("Break")}{s.activeBreak ? tx(" until {0}", [s.activeBreak.end_time.slice(0, 5)]) : ""}
      </StatusPill>
    );
  return <StatusPill tone="neutral" plain>{tx("Off shift")}</StatusPill>;
}

function OpenBreakdown({ m, now }: { m: Machine; now: number }) {
  const navigate = useNavigate();
  const started = m.breakdown_started_at ? new Date(m.breakdown_started_at).getTime() : now;
  const elapsed = now - started;
  const escalateIn = started + ESCALATION_MS - now;
  const isDown = m.status === "down";
  return (
    <div className="border-b border-line-soft px-3.5 py-3 last:border-0">
      <div className="flex items-center gap-2">
        <Link to="/machine/$id" params={{ id: m.id } as never} className="font-semibold hover:underline">
          {m.name}
        </Link>
        <MachineStatusPill status={m.status} />
        <span className={`num ml-auto font-semibold ${isDown ? "text-status-down" : "text-status-repair"}`}>{fmtClock(elapsed)}</span>
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {[symptomLabel(m.reported_symptom), m.reported_area].filter(Boolean).join(" · ") || tx("No details reported")}
        {!isDown && m.technician_names?.length ? ` · ${m.technician_names.join(", ")}` : ""}
      </div>
      {isDown && (
        <>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <AssignTechniciansButton machine={m} />
            <Btn size="sm" variant="primary" onClick={() => navigate({ to: "/machine/$id", params: { id: m.id } as never })}>
              {tx("View")}
            </Btn>
            <CancelDownButton machine={m} />
          </div>
          {!m.escalated_at && escalateIn > 0 && (
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-status-repair">
              <Timer className="size-3.5" />{" "}{tx("Escalation to all technicians in {0}", [fmtClock(escalateIn)])}
            </div>
          )}
          {m.escalated_at && <div className="mt-2 text-[11px] font-semibold text-status-down">{tx("Escalated to all technicians")}</div>}
        </>
      )}
    </div>
  );
}
