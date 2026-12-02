import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, ClipboardList, Siren } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { categoryMeta, symptomLabel, type Machine } from "@/lib/andon";
import { useMachines } from "@/hooks/use-machines";
import { useOverview } from "@/hooks/use-overview";
import { listWorkOrders, woNumber, type WorkOrder } from "@/lib/work-orders.functions";
import { getMachinePmHistory, getMachinePm } from "@/lib/pm.functions";
import { listStationsAdmin } from "@/lib/stations.functions";
import { AssignTechniciansButton } from "@/components/admin/AssignTechniciansButton";
import { CancelDownButton } from "@/components/admin/CancelDownButton";
import { MachinePreferredTechs } from "@/components/admin/MachinePreferredTechs";
import { DeclareBreakdownDialog } from "@/components/erp/DeclareBreakdownDialog";
import { WorkOrderDetail, WorkOrderEditor, fmtDateTime, isOverdue } from "@/components/wo/WorkOrderForms";
import { formatPmDate } from "@/components/pm/PmPanel";
import {
  Btn,
  EmptyState,
  Field,
  Fields,
  Kpi,
  KpiStrip,
  MachineStatusPill,
  PageBody,
  PageHeader,
  PageTab,
  Panel,
  PanelHeader,
  StatusPill,
  ToolbarSep,
  WO_PRIORITY,
  WO_STATUS,
  WO_TYPE_LABEL,
  fmtDuration,
} from "@/components/erp/erp";
import { currentOrg } from "@/lib/current-org";

import { tx } from "@/lib/i18n";
type Tab = "overview" | "operator" | "history" | "work-orders";

type HistoryRow = {
  id: string;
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
};

export function MachineRecord({ machine, operatorPanel }: { machine: Machine; operatorPanel: ReactNode }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(machine.status === "down" || machine.status === "under_repair" ? "operator" : "overview");
  const [declare, setDeclare] = useState(false);
  const [newWo, setNewWo] = useState(false);
  const [selectedWo, setSelectedWo] = useState<WorkOrder | null>(null);
  const [editWo, setEditWo] = useState<WorkOrder | null>(null);
  const { data: machines } = useMachines();
  const { data: overview } = useOverview(30);
  const stationsFn = useServerFn(listStationsAdmin);
  const { data: stations } = useQuery({ queryKey: ["admin-stations"], queryFn: () => stationsFn() });
  const pmFn = useServerFn(getMachinePm);
  const { data: activePm } = useQuery({ queryKey: ["pm", "machine", machine.id], queryFn: () => pmFn({ data: { machineId: machine.id } }) });
  const pmHistFn = useServerFn(getMachinePmHistory);
  const { data: pmHistory } = useQuery({ queryKey: ["pm-history", machine.id], queryFn: () => pmHistFn({ data: { machineId: machine.id } }) });
  const woFn = useServerFn(listWorkOrders);
  const { data: wos } = useQuery({
    queryKey: ["work-orders", "machine", machine.id],
    queryFn: () => woFn({ data: { machineId: machine.id, status: "all", limit: 200 } }),
  });
  const { data: history } = useQuery({
    queryKey: ["machine-history", machine.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("repair_history")
        .select("id, breakdown_at, acknowledged_at, closed_at, total_downtime_minutes, problem_type, reported_symptom, machine_area, technician_names, repair_description, cancelled")
        .eq("machine_id", machine.id)
        .order("breakdown_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as HistoryRow[];
    },
  });

  const sorted = useMemo(
    () => (machines ?? []).slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    [machines],
  );
  const idx = sorted.findIndex((m) => m.id === machine.id);
  const prev = idx > 0 ? sorted[idx - 1] : null;
  const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;
  const stats = overview?.sections.flatMap((s) => s.machines).find((m) => m.id === machine.id);
  const station = (stations ?? []).find((s) => s.id === machine.station_id);
  const openWos = (wos ?? []).filter((w) => ["open", "in_progress", "on_hold"].includes(w.status));
  const cat = categoryMeta(machine.category);
  const since = machine.breakdown_started_at ? Date.now() - new Date(machine.breakdown_started_at).getTime() : null;
  const goTo = (m: Machine | null) => m && navigate({ to: "/machine/$id", params: { id: m.id } as never });

  return (
    <>
      <PageHeader
        crumbs={[
          { label: currentOrg()?.name ?? tx("Karios") },
          { label: tx("Maintenance") },
          { label: tx("Equipment"), to: "/equipment" },
          { label: cat.label },
          { label: machine.name },
        ]}
        title={machine.name}
        badge={<MachineStatusPill status={machine.status} />}
        sub={since != null && machine.status !== "running" ? <span className="num font-semibold text-status-down">{fmtDuration(since)}</span> : undefined}
        toolbar={
          <>
            <Btn onClick={() => goTo(prev)} disabled={!prev} title={prev?.name} aria-label={tx("Previous machine")}>
              <ChevronLeft />
            </Btn>
            <Btn onClick={() => goTo(next)} disabled={!next} title={next?.name} aria-label={tx("Next machine")}>
              <ChevronRight />
            </Btn>
            <ToolbarSep />
            {machine.status === "down" && (
              <>
                <AssignTechniciansButton machine={machine} />
                <CancelDownButton machine={machine} />
              </>
            )}
            <Btn onClick={() => setNewWo(true)}>
              <ClipboardList />{" "}{tx("New work order")}
            </Btn>
            {machine.status === "running" && (
              <Btn variant="danger" onClick={() => setDeclare(true)}>
                <Siren />{" "}{tx("Declare breakdown")}
              </Btn>
            )}
          </>
        }
        tabs={
          <>
            <PageTab active={tab === "overview"} onClick={() => setTab("overview")}>{tx("Overview")}</PageTab>
            <PageTab active={tab === "operator"} onClick={() => setTab("operator")}>
              {tx("Operator panel")}{machine.status === "down" || machine.status === "under_repair" ? " •" : ""}
            </PageTab>
            <PageTab active={tab === "history"} onClick={() => setTab("history")}>{tx("Breakdown history")}</PageTab>
            <PageTab active={tab === "work-orders"} onClick={() => setTab("work-orders")}>
              {tx("Work orders")}{openWos.length ? ` (${openWos.length})` : ""}
            </PageTab>
          </>
        }
      />

      {tab === "operator" && (
        <div className="theme-dark relative m-4 overflow-hidden rounded border border-border bg-background text-foreground sm:mx-5 [&>div]:min-h-[70vh] [&_.machine-signout]:hidden">
          {operatorPanel}
        </div>
      )}

      {tab === "overview" && (
        <PageBody>
          <Panel>
            <Fields cols={3}>
              <Field label={tx("Machine")}>{machine.name}</Field>
              <Field label={tx("Category")}>{cat.label}</Field>
              <Field label={tx("Station")}>{station ? `${station.code} · ${station.name}` : "—"}</Field>
              <Field label={tx("Current status")}>
                <span className="inline-flex items-center gap-2">
                  <MachineStatusPill status={machine.status} />
                  {since != null && machine.status !== "running" && <span className="num text-status-down">{fmtDuration(since)}</span>}
                </span>
              </Field>
              <Field label={tx("Reported issue")}>
                {[symptomLabel(machine.reported_symptom), machine.reported_area].filter(Boolean).join(" · ") || "—"}
              </Field>
              <Field label={tx("Technicians on it")}>{(machine.technician_names ?? []).join(", ") || "—"}</Field>
              <Field label={tx("Type")}>{machine.machine_type || "—"}</Field>
              <Field label={tx("Open work orders")}>{openWos.length}</Field>
              <Field label={tx("Preventive maintenance")}>
                {activePm ? `${activePm.title ?? "PM"} · ${formatPmDate(activePm.planned_start)}` : tx("Nothing due")}
              </Field>
            </Fields>
          </Panel>

          <KpiStrip>
            <Kpi label={tx("Availability · 30 d")} value={stats ? stats.availability.toFixed(1) : "—"} unit="%" />
            <Kpi label={tx("Breakdowns · 30 d")} value={stats?.incidents ?? "—"} />
            <Kpi label={tx("Downtime · 30 d")} value={stats ? (stats.downtimeMin / 60).toFixed(1) : "—"} unit="h" />
            <Kpi label="MTTA" value={stats?.mttaMin != null ? Math.round(stats.mttaMin) : "—"} unit="min" />
            <Kpi label="MTTR" value={stats?.mttrMin != null ? Math.round(stats.mttrMin) : "—"} unit="min" />
          </KpiStrip>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel>
              <PanelHeader title={tx("Recent breakdowns")} right={<Btn size="sm" variant="ghost" onClick={() => setTab("history")}>{tx("View all")}</Btn>} />
              <HistoryTable rows={(history ?? []).slice(0, 6)} compact />
            </Panel>
            <Panel>
              <PanelHeader title={tx("Preferred technicians")} meta={tx("Notified first for this machine")} />
              <div className="p-3.5">
                <MachinePreferredTechs machineId={machine.id} />
              </div>
            </Panel>
          </div>

          {(pmHistory ?? []).length > 0 && (
            <Panel>
              <PanelHeader title={tx("Preventive maintenance history")} />
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{tx("Closed")}</th>
                    <th>{tx("Plan")}</th>
                    <th>{tx("Tasks")}</th>
                    <th>{tx("Technicians")}</th>
                  </tr>
                </thead>
                <tbody>
                  {(pmHistory ?? []).map((p) => (
                    <tr key={p.id}>
                      <td className="num text-xs">{formatPmDate(p.closed_at)}</td>
                      <td className="font-medium">{p.title ?? "PM"}</td>
                      <td className="text-xs">{p.work_orders.map((w) => woNumber(w.number)).join(", ")}</td>
                      <td>{p.technician_names.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </PageBody>
      )}

      {tab === "history" && (
        <PageBody>
          <Panel>
            <PanelHeader title={tx("Breakdown history")} meta={tx("{0} interventions", [(history ?? []).length])} />
            <HistoryTable rows={history ?? []} />
          </Panel>
        </PageBody>
      )}

      {tab === "work-orders" && (
        <PageBody>
          <Panel>
            <PanelHeader
              title={tx("Work orders")}
              meta={tx("{0} total · {1} open", [(wos ?? []).length, openWos.length])}
              right={
                <Btn size="sm" variant="primary" onClick={() => setNewWo(true)}>
                  <ClipboardList />{" "}{tx("New work order")}
                </Btn>
              }
            />
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{tx("Number")}</th>
                  <th>{tx("Title")}</th>
                  <th>{tx("Type")}</th>
                  <th>{tx("Priority")}</th>
                  <th>{tx("Assigned to")}</th>
                  <th>{tx("Due")}</th>
                  <th>{tx("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {(wos ?? []).map((w) => (
                  <tr key={w.id} className="is-link" onClick={() => setSelectedWo(w)}>
                    <td className="num font-medium text-primary">{woNumber(w.number)}</td>
                    <td className="max-w-[300px] truncate font-medium">{w.title}</td>
                    <td className="text-muted-foreground">{WO_TYPE_LABEL[w.type]}</td>
                    <td className={WO_PRIORITY[w.priority].cls}>{WO_PRIORITY[w.priority].label}</td>
                    <td>{w.technicians?.name ?? <span className="text-muted-foreground">{tx("Unassigned")}</span>}</td>
                    <td className={`num text-xs ${isOverdue(w) ? "font-semibold text-status-down" : ""}`}>{w.due_at ? fmtDateTime(w.due_at) : "—"}</td>
                    <td>
                      <StatusPill tone={WO_STATUS[w.status].tone}>{WO_STATUS[w.status].label}</StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(wos ?? []).length === 0 && <EmptyState icon={<ClipboardList />} title={tx("No work orders for this machine")} />}
          </Panel>
        </PageBody>
      )}

      {declare && <DeclareBreakdownDialog machines={machines ?? [machine]} initialMachineId={machine.id} onClose={() => setDeclare(false)} />}
      {newWo && <WorkOrderEditor defaults={{ machineId: machine.id }} onClose={() => setNewWo(false)} />}
      {selectedWo && (
        <WorkOrderDetail
          wo={selectedWo}
          canManage
          onClose={() => setSelectedWo(null)}
          onEdit={() => {
            setEditWo(selectedWo);
            setSelectedWo(null);
          }}
        />
      )}
      {editWo && <WorkOrderEditor wo={editWo} onClose={() => setEditWo(null)} />}
    </>
  );
}

function HistoryTable({ rows, compact }: { rows: HistoryRow[]; compact?: boolean }) {
  if (!rows.length) return <EmptyState title={tx("No breakdowns recorded")} />;
  return (
    <div className="overflow-x-auto">
      <table className="erp-table">
        <thead>
          <tr>
            <th>{tx("Declared")}</th>
            <th className="r">{tx("Ack (min)")}</th>
            <th className="r">{tx("Downtime")}</th>
            <th>{tx("Problem type")}</th>
            {!compact && <th>{tx("Symptom")}</th>}
            {!compact && <th>{tx("Area")}</th>}
            <th>{tx("Technicians")}</th>
            {!compact && <th>{tx("Repair")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const ack = Math.max(0, Math.round((new Date(r.acknowledged_at).getTime() - new Date(r.breakdown_at).getTime()) / 60000));
            return (
              <tr key={r.id}>
                <td className="num text-xs">{fmtDateTime(r.breakdown_at)}</td>
                <td className="num r">{r.cancelled ? "—" : ack}</td>
                <td className="num r font-semibold">{r.cancelled ? "—" : fmtDuration(r.total_downtime_minutes * 60000)}</td>
                <td>{r.cancelled ? <StatusPill tone="neutral">{tx("Cancelled")}</StatusPill> : r.problem_type || <span className="text-muted-foreground">—</span>}</td>
                {!compact && <td className="text-muted-foreground">{symptomLabel(r.reported_symptom) ?? "—"}</td>}
                {!compact && <td className="text-muted-foreground">{r.machine_area ?? "—"}</td>}
                <td className="max-w-[180px] truncate">{(r.technician_names ?? []).join(", ") || "—"}</td>
                {!compact && <td className="max-w-[320px] truncate text-muted-foreground">{r.repair_description}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
