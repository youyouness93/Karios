import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardList } from "lucide-react";
import { listWorkOrders, woNumber, type WorkOrder } from "@/lib/work-orders.functions";
import { EmptyState, StatusPill, WO_PRIORITY, WO_STATUS, WO_TYPE_LABEL } from "@/components/erp/erp";
import { WorkOrderDetail, fmtDateTime, isOverdue } from "./WorkOrderForms";

import { tx } from "@/lib/i18n";
export function useMyWorkOrders(status: "active" | "done" = "active") {
  const fn = useServerFn(listWorkOrders);
  return useQuery({
    queryKey: ["my-work-orders", status],
    queryFn: () => fn({ data: { status, limit: 200 } }),
    refetchInterval: 30_000,
  });
}

/** Technician: work orders assigned to me (mobile-first cards). */
export function MyWorkOrders({ compact }: { compact?: boolean }) {
  const [view, setView] = useState<"active" | "done">("active");
  const { data, isLoading } = useMyWorkOrders(view);
  const [selected, setSelected] = useState<WorkOrder | null>(null);
  const rows = (data ?? []).slice().sort((a, b) => {
    const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
    return view === "done" ? b.number - a.number : rank[a.priority] - rank[b.priority] || (a.due_at ?? "9").localeCompare(b.due_at ?? "9");
  });
  const shown = compact ? rows.slice(0, 3) : rows;

  return (
    <div className="grid gap-2.5">
      {!compact && (
        <div className="flex rounded border border-border bg-card text-sm font-semibold">
          {(["active", "done"] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`flex-1 py-2 ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
              {v === "active" ? tx("To do") : tx("Completed")}
            </button>
          ))}
        </div>
      )}
      {isLoading && <div className="p-4 text-center text-sm text-muted-foreground">{tx("Loading…")}</div>}
      {!isLoading && shown.length === 0 && !compact && (
        <div className="rounded border border-border bg-card">
          <EmptyState icon={<ClipboardList />} title={view === "active" ? tx("No work order assigned to you") : tx("Nothing completed yet")} />
        </div>
      )}
      {shown.map((w) => {
        const done = w.checklist.filter((c) => c.done).length;
        const accent = w.priority === "urgent" ? "border-l-status-down" : w.status === "in_progress" ? "border-l-status-repair" : "border-l-primary";
        return (
          <button
            key={w.id}
            onClick={() => setSelected(w)}
            className={`w-full rounded border border-l-4 border-border ${accent} bg-card text-left transition hover:bg-secondary`}
          >
            <div className="flex items-center gap-2 border-b border-line-soft px-3.5 py-2.5">
              <span className="num text-xs font-semibold text-primary">{woNumber(w.number)}</span>
              <StatusPill tone={WO_STATUS[w.status].tone}>{WO_STATUS[w.status].label}</StatusPill>
              <span className={`ml-auto text-xs ${WO_PRIORITY[w.priority].cls}`}>{WO_PRIORITY[w.priority].label}</span>
            </div>
            <div className="px-3.5 py-2.5">
              <div className="font-semibold">{w.title}</div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                <span>{WO_TYPE_LABEL[w.type]}</span>
                {w.machines?.name && <span>{w.machines.name}</span>}
                {w.checklist.length > 0 && (
                  <span className="num">
                    {tx("{0}/{1} steps", [done, w.checklist.length])}
                  </span>
                )}
                {w.due_at && <span className={isOverdue(w) ? "font-semibold text-status-down" : ""}>{tx("Due")}{" "}{fmtDateTime(w.due_at)}</span>}
              </div>
            </div>
          </button>
        );
      })}
      {selected && <WorkOrderDetail wo={selected} canManage={false} onClose={() => setSelected(null)} />}
    </div>
  );
}
