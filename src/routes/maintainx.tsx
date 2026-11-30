import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink, Loader2, Search, Send, X, Wrench } from "lucide-react";
import { fetchTechnicians } from "@/lib/technicians";
import {
  fetchMaintainxWO,
  assignMaintainxWO,
  recentMaintainxAssignments,
  cancelMaintainxAssignment,
  type MaintainxAssignmentRow,
} from "@/lib/maintainx-assignments.functions";
import type { MaintainxWO } from "@/lib/maintainx.server";
import { AdminTopbar } from "@/components/admin/AdminTopbar";

export const Route = createFileRoute("/maintainx")({
  head: () => ({ meta: [{ title: "MaintainX dispatch — Karios" }] }),
  component: MaintainxDispatchPage,
});

type WO = MaintainxWO;

function MaintainxDispatchPage() {
  const qc = useQueryClient();
  const fetchWO = useServerFn(fetchMaintainxWO);
  const assignWO = useServerFn(assignMaintainxWO);
  const recent = useServerFn(recentMaintainxAssignments);
  const cancel = useServerFn(cancelMaintainxAssignment);

  const { data: techs } = useQuery({ queryKey: ["mx-techs"], queryFn: fetchTechnicians });
  const { data: recentData } = useQuery({
    queryKey: ["mx-assignments-recent"],
    queryFn: () => recent(),
    refetchInterval: 15_000,
  });

  const [woInput, setWoInput] = useState("");
  const [loadingWO, setLoadingWO] = useState(false);
  const [wo, setWo] = useState<WO | null>(null);
  const [woError, setWoError] = useState<string | null>(null);
  const [techId, setTechId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const activeTechs = (techs ?? []).filter((t) => t.active);

  async function loadWO() {
    const n = Number(woInput.trim());
    if (!Number.isInteger(n) || n <= 0) {
      setWoError("Enter a valid WO number");
      return;
    }
    setLoadingWO(true);
    setWoError(null);
    setWo(null);
    try {
      const res = await fetchWO({ data: { woId: n } });
      if (!res.ok) setWoError(res.error);
      else setWo(res.wo);
    } catch (e) {
      setWoError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoadingWO(false);
    }
  }

  async function submit() {
    if (!wo || !techId || submitting) return;
    setSubmitting(true);
    try {
      const res = await assignWO({
        data: { woId: wo.id, woTitle: wo.title, technicianId: techId },
      });
      if (!res.ok) {
        toast.error(res.error);
      } else {
        toast.success(res.pushed ? "Assigned · push sent" : "Assigned · push not delivered");
        setWo(null);
        setWoInput("");
        setTechId("");
        qc.invalidateQueries({ queryKey: ["mx-assignments-recent"] });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function onCancel(id: string) {
    if (!confirm("Cancel this assignment? MaintainX work order is not modified.")) return;
    try {
      await cancel({ data: { assignmentId: id } });
      toast.success("Cancelled");
      qc.invalidateQueries({ queryKey: ["mx-assignments-recent"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div className="min-h-screen">
      <AdminTopbar />
      <div className="mx-auto max-w-5xl p-3 sm:p-6 flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <Link to="/" className="p-2 rounded-md hover:bg-secondary"><ArrowLeft className="size-5" /></Link>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-wide">MaintainX dispatch</h1>
            <p className="text-sm text-muted-foreground">Assign existing MaintainX work orders to a technician.</p>
          </div>
        </div>

        {/* Assign form */}
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Assign a work order</h2>
          <div className="flex gap-2">
            <input
              value={woInput}
              onChange={(e) => setWoInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") loadWO(); }}
              placeholder="MaintainX WO number (e.g. 12345)"
              inputMode="numeric"
              className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={loadWO}
              disabled={loadingWO}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm font-bold disabled:opacity-60"
            >
              {loadingWO ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              Load
            </button>
          </div>
          {woError && <div className="text-sm text-destructive">{woError}</div>}

          {wo && (
            <div className="rounded-lg border border-border bg-background p-3 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-muted-foreground">WO #{wo.id} · {wo.status}{wo.priority ? ` · ${wo.priority}` : ""}</div>
                  <div className="font-bold text-base">{wo.title}</div>
                  {wo.assetName && <div className="text-xs text-muted-foreground">Asset: {wo.assetName}</div>}
                  {wo.categories.length > 0 && (
                    <div className="text-xs text-muted-foreground">Categories: {wo.categories.join(", ")}</div>
                  )}
                </div>
                <a
                  href={wo.webUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline shrink-0"
                >
                  Open <ExternalLink className="size-3" />
                </a>
              </div>
              {wo.description && (
                <p className="text-sm whitespace-pre-wrap text-muted-foreground line-clamp-6">{wo.description}</p>
              )}
              {wo.images.length > 0 && (
                <div className="flex gap-2 overflow-x-auto">
                  {wo.images.slice(0, 6).map((img) => (
                    <img
                      key={String(img.id)}
                      src={img.url}
                      alt={img.name ?? "WO image"}
                      className="size-20 rounded object-cover border border-border shrink-0"
                    />
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-border">
                <select
                  value={techId}
                  onChange={(e) => setTechId(e.target.value)}
                  className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="">Choose technician…</option>
                  {activeTechs.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={submit}
                  disabled={!techId || submitting}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-bold disabled:opacity-60"
                >
                  {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  Assign & notify
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Recent */}
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Recent assignments</h2>
          {(!recentData || recentData.items.length === 0) ? (
            <div className="text-sm text-muted-foreground italic">No assignments yet.</div>
          ) : (
            <ul className="space-y-1.5">
              {recentData.items.map((a) => (
                <RecentRow
                  key={a.id}
                  row={a}
                  techName={(techs ?? []).find((t) => t.id === a.technician_id)?.name ?? "—"}
                  onCancel={onCancel}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function RecentRow({ row, techName, onCancel }: { row: MaintainxAssignmentRow; techName: string; onCancel: (id: string) => void }) {
  const tone =
    row.status === "done" ? "text-status-running"
    : row.status === "in_progress" ? "text-amber-500"
    : row.status === "cancelled" ? "text-muted-foreground line-through"
    : "text-status-down";
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Wrench className="size-3.5 text-muted-foreground" />
          <a
            href={`https://app.getmaintainx.com/workorders/${row.wo_id}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-bold hover:underline"
          >
            WO #{row.wo_id}
          </a>
          <span className={`text-[11px] font-bold uppercase tracking-wider ${tone}`}>{row.status.replace("_", " ")}</span>
        </div>
        <div className="text-xs text-muted-foreground truncate">{row.wo_title_snapshot || "—"} · {techName}</div>
      </div>
      {(row.status === "assigned" || row.status === "in_progress") && (
        <button
          type="button"
          onClick={() => onCancel(row.id)}
          className="p-1.5 rounded hover:bg-secondary text-muted-foreground"
          title="Cancel assignment"
        >
          <X className="size-4" />
        </button>
      )}
    </li>
  );
}
