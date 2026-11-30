import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Wrench, ExternalLink, Loader2, ChevronDown, X, Camera, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  myMaintainxAssignments,
  ackMaintainxWO,
  closeMaintainxWO,
  fetchMaintainxWODetailsForTech,
  type MaintainxAssignmentRow,
} from "@/lib/maintainx-assignments.functions";
import type { MaintainxWO } from "@/lib/maintainx.server";

export function MaintainxTasksSection({ technicianId }: { technicianId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(myMaintainxAssignments);
  const { data, isLoading } = useQuery({
    queryKey: ["mx-my-assignments", technicianId],
    queryFn: () => list(),
    refetchInterval: 30_000,
  });

  // Realtime: invalidate when a new row appears or status changes
  useEffect(() => {
    const ch = supabase
      .channel(`mx-assignments-${technicianId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "maintainx_assignments", filter: `technician_id=eq.${technicianId}` },
        () => qc.invalidateQueries({ queryKey: ["mx-my-assignments", technicianId] }),
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc, technicianId]);

  const [openId, setOpenId] = useState<string | null>(null);
  const items = data?.items ?? [];

  if (isLoading || items.length === 0) return null;

  return (
    <section className="rounded-xl border-2 border-primary/40 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Wrench className="size-5 text-primary" />
        <h2 className="text-lg font-black uppercase tracking-wider">MaintainX tasks</h2>
        <span className="ml-auto text-xs font-bold bg-primary text-primary-foreground rounded-full px-2 py-0.5">
          {items.length}
        </span>
      </div>
      <ul className="space-y-2">
        {items.map((row) => (
          <TaskCard key={row.id} row={row} open={openId === row.id} onToggle={() => setOpenId((s) => (s === row.id ? null : row.id))} />
        ))}
      </ul>
    </section>
  );
}

function TaskCard({ row, open, onToggle }: { row: MaintainxAssignmentRow; open: boolean; onToggle: () => void }) {
  const qc = useQueryClient();
  const ack = useServerFn(ackMaintainxWO);
  const close = useServerFn(closeMaintainxWO);
  const details = useServerFn(fetchMaintainxWODetailsForTech);

  const [busy, setBusy] = useState(false);
  const [wo, setWo] = useState<MaintainxWO | null>(null);
  const [woError, setWoError] = useState<string | null>(null);
  const [loadingWO, setLoadingWO] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open || wo || loadingWO) return;
    setLoadingWO(true);
    details({ data: { assignmentId: row.id } })
      .then((res) => {
        if (!res.ok) setWoError(res.error);
        else setWo(res.wo);
      })
      .catch((e) => setWoError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoadingWO(false));
  }, [open, wo, loadingWO, details, row.id]);

  const statusBadge = useMemo(() => {
    if (row.status === "in_progress") return { label: "In progress", cls: "bg-amber-500/20 text-amber-600 dark:text-amber-400" };
    return { label: "New", cls: "bg-status-down/20 text-status-down" };
  }, [row.status]);

  async function onAck() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await ack({ data: { assignmentId: row.id } });
      if (!res.ok) toast.error(res.error);
      else toast.success("Acknowledged · marked IN_PROGRESS on MaintainX");
      qc.invalidateQueries({ queryKey: ["mx-my-assignments"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function onClose() {
    if (busy) return;
    if (notes.trim().length < 3) {
      toast.error("Add a short closure note (min 3 characters)");
      return;
    }
    setBusy(true);
    try {
      const res = await close({ data: { assignmentId: row.id, notes: notes.trim() } });
      if (!res.ok) toast.error(res.error);
      else toast.success("Closed · marked DONE on MaintainX");
      qc.invalidateQueries({ queryKey: ["mx-my-assignments"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-lg bg-background border border-border overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-secondary/50"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-black text-sm">WO #{row.wo_id}</span>
            <span className={`text-[10px] font-bold uppercase tracking-wider rounded-full px-1.5 py-0.5 ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>
          <div className="text-xs text-muted-foreground truncate">{row.wo_title_snapshot || "Tap to see details"}</div>
        </div>
        <ChevronDown className={`size-4 text-muted-foreground transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-3 border-t border-border">
          {loadingWO && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground pt-3">
              <Loader2 className="size-4 animate-spin" /> Loading MaintainX details…
            </div>
          )}
          {woError && <div className="text-sm text-destructive pt-3">{woError}</div>}
          {wo && (
            <div className="pt-3 space-y-3">
              <div className="text-xs text-muted-foreground">
                Status on MaintainX: <span className="font-bold text-foreground">{wo.status}</span>
                {wo.priority && <> · Priority: <span className="font-bold text-foreground">{wo.priority}</span></>}
                {wo.assetName && <> · Asset: <span className="font-bold text-foreground">{wo.assetName}</span></>}
              </div>
              {wo.description && (
                <p className="text-sm whitespace-pre-wrap">{wo.description}</p>
              )}
              {wo.images.length > 0 && (
                <div className="flex gap-2 overflow-x-auto">
                  {wo.images.slice(0, 8).map((img) => (
                    <a key={String(img.id)} href={img.url} target="_blank" rel="noreferrer" className="shrink-0">
                      <img src={img.url} alt={img.name ?? "WO image"} className="size-24 rounded object-cover border border-border" />
                    </a>
                  ))}
                </div>
              )}
              <a
                href={wo.webUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
              >
                <Camera className="size-4" /> Add photos on MaintainX <ExternalLink className="size-3" />
              </a>
            </div>
          )}

          {row.status === "assigned" && (
            <button
              type="button"
              onClick={onAck}
              disabled={busy}
              className="w-full px-4 py-3 rounded-lg bg-status-repair text-status-repair-foreground font-black uppercase tracking-wider text-sm hover:opacity-90 active:scale-95 disabled:opacity-60"
            >
              {busy ? "Working…" : "Acknowledge & start"}
            </button>
          )}

          {row.status === "in_progress" && (
            <div className="space-y-2 pt-2 border-t border-border">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Closure notes (required)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="What was done…"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={onClose}
                disabled={busy || notes.trim().length < 3}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-status-running text-status-running-foreground font-black uppercase tracking-wider text-sm hover:opacity-90 active:scale-95 disabled:opacity-60"
              >
                <CheckCircle2 className="size-4" /> {busy ? "Closing…" : "Done · close on MaintainX"}
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
