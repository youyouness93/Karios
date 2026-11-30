import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardList, Download, Plus, Search } from "lucide-react";
import { listWorkOrders, woNumber, type WorkOrder } from "@/lib/work-orders.functions";
import {
  Btn,
  EmptyState,
  Kpi,
  KpiStrip,
  PageBody,
  PageHeader,
  PageTab,
  Panel,
  PanelHeader,
  StatusPill,
  WO_PRIORITY,
  WO_STATUS,
  WO_TYPE_LABEL,
} from "@/components/erp/erp";
import { WorkOrderDetail, WorkOrderEditor, fmtDateTime, isOverdue } from "@/components/wo/WorkOrderForms";
import { currentOrg } from "@/lib/current-org";

type Search = { new?: string; status?: string };

export const Route = createFileRoute("/work-orders")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    new: typeof s.new === "string" ? s.new : undefined,
    status: typeof s.status === "string" ? s.status : undefined,
  }),
  head: () => ({ meta: [{ title: "Work orders — Karios" }] }),
  component: WorkOrdersPage,
});

const TABS = [
  { key: "active", label: "Active" },
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "on_hold", label: "On hold" },
  { key: "done", label: "Done" },
  { key: "all", label: "All" },
] as const;

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

function exportCsv(rows: WorkOrder[]) {
  const head = ["Number", "Title", "Type", "Priority", "Status", "Machine", "Assigned to", "Due", "Created", "Completed"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((w) =>
    [woNumber(w.number), w.title, w.type, w.priority, w.status, w.machines?.name, w.technicians?.name, w.due_at, w.created_at, w.completed_at]
      .map(esc)
      .join(","),
  );
  const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `work-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

function WorkOrdersPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const tab = (TABS.find((t) => t.key === search.status)?.key ?? "active") as (typeof TABS)[number]["key"];
  const listFn = useServerFn(listWorkOrders);
  const { data, isLoading } = useQuery({
    queryKey: ["work-orders", tab],
    queryFn: () => listFn({ data: { status: tab, limit: 1000 } }),
    refetchInterval: 30_000,
  });
  const { data: active } = useQuery({
    queryKey: ["work-orders", "active"],
    queryFn: () => listFn({ data: { status: "active", limit: 1000 } }),
    refetchInterval: 30_000,
  });
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [selected, setSelected] = useState<WorkOrder | null>(null);
  const [editing, setEditing] = useState<WorkOrder | "new" | null>(null);

  useEffect(() => {
    if (search.new) {
      setEditing("new");
      navigate({ to: "/work-orders", search: { status: search.status }, replace: true });
    }
  }, [search.new, search.status, navigate]);

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (data ?? [])
      .filter((w) => type === "all" || w.type === type)
      .filter(
        (w) =>
          !n ||
          woNumber(w.number).toLowerCase().includes(n) ||
          w.title.toLowerCase().includes(n) ||
          (w.machines?.name ?? "").toLowerCase().includes(n) ||
          (w.technicians?.name ?? "").toLowerCase().includes(n),
      )
      .sort((a, b) =>
        tab === "done" || tab === "all"
          ? b.number - a.number
          : PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.due_at ?? "9").localeCompare(b.due_at ?? "9") || b.number - a.number,
      );
  }, [data, q, type, tab]);

  const act = active ?? [];
  const overdue = act.filter(isOverdue).length;

  return (
    <>
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? "Karios" }, { label: "Maintenance" }, { label: "Work orders" }]}
        title="Work orders"
        sub="Corrective, preventive and improvement jobs"
        toolbar={
          <>
            <Btn onClick={() => exportCsv(rows)} disabled={!rows.length}>
              <Download /> Export
            </Btn>
            <Btn variant="primary" onClick={() => setEditing("new")}>
              <Plus /> New work order
            </Btn>
          </>
        }
        tabs={TABS.map((t) => (
          <PageTab key={t.key} active={tab === t.key} to="/work-orders" search={{ status: t.key === "active" ? undefined : t.key }}>
            {t.label}
          </PageTab>
        ))}
      />
      <PageBody>
        <KpiStrip>
          <Kpi label="Active" value={act.length} />
          <Kpi label="In progress" value={act.filter((w) => w.status === "in_progress").length} />
          <Kpi label="Overdue" value={overdue} tone={overdue ? "down" : undefined} />
          <Kpi label="Urgent" value={act.filter((w) => w.priority === "urgent").length} tone={act.some((w) => w.priority === "urgent") ? "repair" : undefined} />
          <Kpi label="Unassigned" value={act.filter((w) => !w.assigned_technician_id).length} />
        </KpiStrip>

        <Panel>
          <PanelHeader
            title="Work order list"
            meta={`${rows.length} work order${rows.length === 1 ? "" : "s"}`}
            right={
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input className="erp-input h-7 w-52 pl-7 text-xs" placeholder="Number, title, machine, technician" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <select className="erp-select h-7 w-auto text-xs" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
                  <option value="all">All types</option>
                  {Object.entries(WO_TYPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </>
            }
          />
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Priority</th>
                  <th>Machine</th>
                  <th>Assigned to</th>
                  <th>Due</th>
                  <th>Checklist</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => {
                  const done = w.checklist.filter((c) => c.done).length;
                  return (
                    <tr key={w.id} className="is-link" onClick={() => setSelected(w)}>
                      <td className="num font-medium text-primary">{woNumber(w.number)}</td>
                      <td className="max-w-[320px] truncate font-medium">{w.title}</td>
                      <td className="text-muted-foreground">{WO_TYPE_LABEL[w.type]}</td>
                      <td className={WO_PRIORITY[w.priority].cls}>{WO_PRIORITY[w.priority].label}</td>
                      <td>{w.machines?.name ?? <span className="text-muted-foreground">—</span>}</td>
                      <td>{w.technicians?.name ?? <span className="text-muted-foreground">Unassigned</span>}</td>
                      <td className={`num text-xs ${isOverdue(w) ? "font-semibold text-status-down" : ""}`}>{w.due_at ? fmtDateTime(w.due_at) : "—"}</td>
                      <td className="num text-xs text-muted-foreground">{w.checklist.length ? `${done}/${w.checklist.length}` : "—"}</td>
                      <td>
                        <StatusPill tone={WO_STATUS[w.status].tone}>{WO_STATUS[w.status].label}</StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!isLoading && rows.length === 0 && (
              <EmptyState icon={<ClipboardList />} title="No work orders here">
                Create a work order for a repair, an improvement or an inspection, and assign it to a technician.
              </EmptyState>
            )}
            {isLoading && <div className="p-6 text-center text-muted-foreground">Loading…</div>}
          </div>
        </Panel>
      </PageBody>

      {selected && (
        <WorkOrderDetail
          wo={selected}
          canManage
          onClose={() => setSelected(null)}
          onEdit={() => {
            setEditing(selected);
            setSelected(null);
          }}
        />
      )}
      {editing && <WorkOrderEditor wo={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
