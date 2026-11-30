import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Search, Siren } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { categoryMeta, PROBLEM_TYPES, symptomLabel } from "@/lib/andon";
import { useMachines } from "@/hooks/use-machines";
import { AssignTechniciansButton } from "@/components/admin/AssignTechniciansButton";
import { CancelDownButton } from "@/components/admin/CancelDownButton";
import { DeclareBreakdownDialog } from "@/components/erp/DeclareBreakdownDialog";
import { fmtDateTime } from "@/components/wo/WorkOrderForms";
import {
  Btn,
  EmptyState,
  Kpi,
  KpiStrip,
  MachineStatusPill,
  PageBody,
  PageHeader,
  PageTab,
  Panel,
  PanelHeader,
  StatusPill,
  fmtClock,
  fmtDuration,
} from "@/components/erp/erp";
import { currentOrg } from "@/lib/current-org";

type Search = { view?: string };

export const Route = createFileRoute("/breakdowns")({
  validateSearch: (s: Record<string, unknown>): Search => ({ view: typeof s.view === "string" ? s.view : undefined }),
  head: () => ({ meta: [{ title: "Breakdowns — Karios" }] }),
  component: BreakdownsPage,
});

type Row = {
  id: string;
  machine_id: number;
  breakdown_at: string;
  acknowledged_at: string;
  closed_at: string;
  total_downtime_minutes: number;
  problem_type: string | null;
  reported_symptom: string | null;
  machine_area: string | null;
  technician_names: string[] | null;
  repair_description: string;
  cancelled: boolean;
  cancelled_by: string | null;
};

function BreakdownsPage() {
  const search = Route.useSearch();
  const view = search.view === "history" ? "history" : "open";
  const navigate = useNavigate();
  const { data: machines } = useMachines();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const [declare, setDeclare] = useState(false);
  const [days, setDays] = useState(30);
  const [machineId, setMachineId] = useState("all");
  const [ptype, setPtype] = useState("all");
  const [q, setQ] = useState("");

  const { data: history, isLoading } = useQuery({
    queryKey: ["breakdown-history", days],
    enabled: view === "history",
    queryFn: async () => {
      const from = new Date(Date.now() - days * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("repair_history")
        .select("id, machine_id, breakdown_at, acknowledged_at, closed_at, total_downtime_minutes, problem_type, reported_symptom, machine_area, technician_names, repair_description, cancelled, cancelled_by")
        .gte("breakdown_at", from)
        .order("breakdown_at", { ascending: false })
        .limit(5000);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const mlist = machines ?? [];
  const nameById = useMemo(() => new Map(mlist.map((m) => [m.id, m.name])), [mlist]);
  const open = mlist
    .filter((m) => m.status === "down" || m.status === "under_repair")
    .sort((a, b) => (a.status === b.status ? (a.breakdown_started_at ?? "").localeCompare(b.breakdown_started_at ?? "") : a.status === "down" ? -1 : 1));

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (history ?? [])
      .filter((r) => machineId === "all" || r.machine_id === Number(machineId))
      .filter((r) => ptype === "all" || (ptype === "none" ? !r.problem_type : r.problem_type === ptype))
      .filter(
        (r) =>
          !n ||
          (nameById.get(r.machine_id) ?? "").toLowerCase().includes(n) ||
          r.repair_description.toLowerCase().includes(n) ||
          (r.technician_names ?? []).join(" ").toLowerCase().includes(n),
      );
  }, [history, machineId, ptype, q, nameById]);

  const real = rows.filter((r) => !r.cancelled);
  const downtime = real.reduce((s, r) => s + r.total_downtime_minutes, 0);
  const median = (xs: number[]) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  const mtta = median(real.map((r) => (new Date(r.acknowledged_at).getTime() - new Date(r.breakdown_at).getTime()) / 60000));
  const mttr = median(real.map((r) => (new Date(r.closed_at).getTime() - new Date(r.acknowledged_at).getTime()) / 60000));

  function exportCsv() {
    const head = ["Declared", "Machine", "Acknowledged", "Closed", "Downtime (min)", "Problem type", "Symptom", "Area", "Technicians", "Repair", "Cancelled"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((r) =>
      [r.breakdown_at, nameById.get(r.machine_id), r.acknowledged_at, r.closed_at, r.total_downtime_minutes, r.problem_type, symptomLabel(r.reported_symptom), r.machine_area, (r.technician_names ?? []).join(" / "), r.repair_description, r.cancelled ? "yes" : ""]
        .map(esc)
        .join(","),
    );
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `breakdowns-${days}d.csv`;
    a.click();
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? "Karios" }, { label: "Supervision" }, { label: "Breakdowns" }]}
        title="Breakdowns"
        sub={view === "open" ? `${open.length} open` : `Last ${days} days`}
        toolbar={
          <>
            {view === "history" && (
              <Btn onClick={exportCsv} disabled={!rows.length}>
                <Download /> Export
              </Btn>
            )}
            <Btn variant="danger" onClick={() => setDeclare(true)}>
              <Siren /> Declare breakdown
            </Btn>
          </>
        }
        tabs={
          <>
            <PageTab active={view === "open"} to="/breakdowns" search={{}}>
              Open{open.length ? ` (${open.length})` : ""}
            </PageTab>
            <PageTab active={view === "history"} to="/breakdowns" search={{ view: "history" }}>
              History
            </PageTab>
          </>
        }
      />

      {view === "open" && (
        <PageBody>
          <KpiStrip>
            <Kpi label="Down" value={open.filter((m) => m.status === "down").length} tone={open.some((m) => m.status === "down") ? "down" : undefined} />
            <Kpi label="Under repair" value={open.filter((m) => m.status === "under_repair").length} tone={open.some((m) => m.status === "under_repair") ? "repair" : undefined} />
            <Kpi label="Escalated" value={open.filter((m) => m.escalated_at).length} />
            <Kpi label="Running" value={mlist.filter((m) => m.status === "running").length} />
          </KpiStrip>
          <Panel accent={open.length ? "down" : "running"}>
            <PanelHeader title="Open breakdowns" meta="Live" />
            {open.length === 0 ? (
              <EmptyState icon={<Siren />} title="No open breakdowns">All machines are running or in planned maintenance.</EmptyState>
            ) : (
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Machine</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Declared</th>
                      <th className="r">Elapsed</th>
                      <th>Reported issue</th>
                      <th>Technicians</th>
                      <th>Escalation</th>
                      <th className="r">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {open.map((m) => {
                      const started = m.breakdown_started_at ? new Date(m.breakdown_started_at).getTime() : now;
                      const escIn = started + 10 * 60_000 - now;
                      return (
                        <tr key={m.id}>
                          <td className="font-semibold">
                            <Link to="/machine/$id" params={{ id: m.id } as never} className="hover:underline">
                              {m.name}
                            </Link>
                          </td>
                          <td className="text-muted-foreground">{categoryMeta(m.category).label}</td>
                          <td>
                            <MachineStatusPill status={m.status} />
                          </td>
                          <td className="num text-xs">{fmtDateTime(m.breakdown_started_at)}</td>
                          <td className={`num r font-semibold ${m.status === "down" ? "text-status-down" : "text-status-repair"}`}>{fmtClock(now - started)}</td>
                          <td className="max-w-[220px] truncate text-muted-foreground">{[symptomLabel(m.reported_symptom), m.reported_area].filter(Boolean).join(" · ") || "—"}</td>
                          <td>{(m.technician_names ?? []).join(", ") || <span className="text-muted-foreground">—</span>}</td>
                          <td className="text-xs">
                            {m.status !== "down" ? (
                              <span className="text-muted-foreground">Acknowledged</span>
                            ) : m.escalated_at ? (
                              <StatusPill tone="down" plain>Escalated</StatusPill>
                            ) : escIn > 0 ? (
                              <span className="num text-status-repair">in {fmtClock(escIn)}</span>
                            ) : (
                              <span className="text-muted-foreground">Pending</span>
                            )}
                          </td>
                          <td className="r">
                            <div className="flex justify-end gap-1.5">
                              {m.status === "down" && <AssignTechniciansButton machine={m} />}
                              <Btn size="sm" variant="primary" onClick={() => navigate({ to: "/machine/$id", params: { id: m.id } as never })}>
                                Open
                              </Btn>
                              <CancelDownButton machine={m} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </PageBody>
      )}

      {view === "history" && (
        <PageBody>
          <KpiStrip>
            <Kpi label="Breakdowns" value={real.length} hint={`${rows.length - real.length} cancelled`} />
            <Kpi label="Total downtime" value={(downtime / 60).toFixed(1)} unit="h" />
            <Kpi label="MTTA median" value={mtta != null ? Math.round(mtta) : "—"} unit="min" />
            <Kpi label="MTTR median" value={mttr != null ? Math.round(mttr) : "—"} unit="min" />
          </KpiStrip>
          <Panel>
            <PanelHeader
              title="Breakdown history"
              meta={`${rows.length} records`}
              right={
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input className="erp-input h-7 w-48 pl-7 text-xs" placeholder="Machine, repair, technician" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <select className="erp-select h-7 w-auto text-xs" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
                    <option value={7}>Last 7 days</option>
                    <option value={30}>Last 30 days</option>
                    <option value={90}>Last 90 days</option>
                    <option value={365}>Last 12 months</option>
                  </select>
                  <select className="erp-select h-7 w-auto text-xs" value={machineId} onChange={(e) => setMachineId(e.target.value)} aria-label="Machine">
                    <option value="all">All machines</option>
                    {mlist
                      .slice()
                      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                  <select className="erp-select h-7 w-auto text-xs" value={ptype} onChange={(e) => setPtype(e.target.value)} aria-label="Problem type">
                    <option value="all">All problem types</option>
                    {PROBLEM_TYPES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="none">Unspecified</option>
                  </select>
                </>
              }
            />
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Declared</th>
                    <th>Machine</th>
                    <th className="r">Ack (min)</th>
                    <th className="r">Downtime</th>
                    <th>Problem type</th>
                    <th>Symptom</th>
                    <th>Area</th>
                    <th>Technicians</th>
                    <th>Repair</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 500).map((r) => (
                    <tr key={r.id} className="is-link" onClick={() => navigate({ to: "/machine/$id", params: { id: r.machine_id } as never })}>
                      <td className="num text-xs">{fmtDateTime(r.breakdown_at)}</td>
                      <td className="font-semibold">{nameById.get(r.machine_id) ?? `#${r.machine_id}`}</td>
                      <td className="num r">{r.cancelled ? "—" : Math.round((new Date(r.acknowledged_at).getTime() - new Date(r.breakdown_at).getTime()) / 60000)}</td>
                      <td className="num r font-semibold">{r.cancelled ? "—" : fmtDuration(r.total_downtime_minutes * 60000)}</td>
                      <td>{r.cancelled ? <StatusPill tone="neutral">Cancelled</StatusPill> : r.problem_type || <span className="text-muted-foreground">—</span>}</td>
                      <td className="text-muted-foreground">{symptomLabel(r.reported_symptom) ?? "—"}</td>
                      <td className="text-muted-foreground">{r.machine_area ?? "—"}</td>
                      <td className="max-w-[160px] truncate">{(r.technician_names ?? []).join(", ") || "—"}</td>
                      <td className="max-w-[300px] truncate text-muted-foreground">{r.repair_description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {isLoading && <div className="p-6 text-center text-muted-foreground">Loading…</div>}
              {!isLoading && rows.length === 0 && <EmptyState title="No breakdowns in this period" />}
              {rows.length > 500 && <div className="p-3 text-center text-xs text-muted-foreground">Showing the 500 most recent. Export to see all {rows.length}.</div>}
            </div>
          </Panel>
        </PageBody>
      )}
      {declare && <DeclareBreakdownDialog machines={mlist} onClose={() => setDeclare(false)} />}
    </>
  );
}
