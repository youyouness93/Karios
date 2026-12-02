import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { X, UserPlus, Check } from "lucide-react";
import { toast } from "sonner";
import { fetchTechnicians, computeStatusWithExceptions, toDateKey, findException, type Technician, type ExceptionBreak } from "@/lib/technicians";
import { useTechnicianBreaks, useTechnicianExceptions, useExceptionBreaks } from "@/hooks/use-technicians";
import { useMachines } from "@/hooks/use-machines";
import { assignTechniciansToMachine } from "@/lib/assignments.functions";
import type { Machine } from "@/lib/andon";

import { tx } from "@/lib/i18n";
export function AssignTechniciansButton({ machine, label = tx("Assign") }: { machine: Machine; label?: string }) {
  const [open, setOpen] = useState(false);
  const count = machine.assigned_technician_ids?.length ?? 0;
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); setOpen(true); }}
        className="inline-flex h-7 items-center gap-1.5 rounded border border-primary bg-primary px-2.5 text-xs font-medium text-primary-foreground transition hover:brightness-110"
      >
        <UserPlus className="size-3.5" />
        {count > 0 ? tx("Assigned · {0}", [count]) : label}
      </button>
      {open && <AssignModal machine={machine} onClose={() => setOpen(false)} />}
    </>
  );
}

function AssignModal({ machine, onClose }: { machine: Machine; onClose: () => void }) {
  const { data: techs } = useQuery({ queryKey: ["assign-techs"], queryFn: fetchTechnicians });
  const { data: machines } = useMachines();
  const { data: breaks } = useTechnicianBreaks();
  const { data: exceptionsAll } = useTechnicianExceptions();
  const todayKey = toDateKey(new Date());
  const exIds = useMemo(
    () => (exceptionsAll ?? []).filter((e) => e.date === todayKey).map((e) => e.id),
    [exceptionsAll, todayKey],
  );
  const { data: exBreaks } = useExceptionBreaks(exIds);

  const [selected, setSelected] = useState<string[]>(machine.assigned_technician_ids ?? []);
  const [submitting, setSubmitting] = useState(false);
  const assignFn = useServerFn(assignTechniciansToMachine);

  const active = useMemo(() => (techs ?? []).filter((t) => t.active), [techs]);
  const now = new Date();

  function statusOf(t: Technician): { label: string; tone: string } {
    const ex = findException(exceptionsAll ?? [], t.id, todayKey);
    const myExBreaks: ExceptionBreak[] = (exBreaks ?? []).filter((b) => ex && b.exception_id === ex.id);
    const myBreaks = (breaks ?? []).filter((b) => b.technician_id === t.id);
    const info = computeStatusWithExceptions(t, myBreaks, ex, myExBreaks, machines ?? [], now);
    switch (info.status) {
      case "available": return { label: tx("Available"), tone: "text-status-running" };
      case "busy": return { label: tx("On repair"), tone: "text-status-down" };
      case "on_break": return { label: info.activeBreak?.label ?? tx("On break"), tone: "text-amber-500" };
      case "off_shift": return { label: tx("Off shift"), tone: "text-muted-foreground" };
    }
  }

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function save() {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await assignFn({ data: { machineId: machine.id, technicianIds: selected } });
      toast.success(
        selected.length === 0
          ? tx("Assignment cleared")
          : tx("Assigned {0} technician{1}{2}", [selected.length, selected.length > 1 ? "s" : "", res.notified ? tx(" · push sent") : ""]),
      );
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("Failed to assign"));
    } finally {
      setSubmitting(false);
    }
  }

  // Lock body scroll
  useEffect(() => {
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = o; };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-card border border-border rounded w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{tx("Assign technicians")}</div>
            <div className="text-lg font-black">{machine.name}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-secondary"><X className="size-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {active.length === 0 && (
            <div className="text-sm text-muted-foreground italic p-4 text-center">{tx("No active technicians.")}</div>
          )}
          {active.map((t) => {
            const isSel = selected.includes(t.id);
            const s = statusOf(t);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => toggle(t.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition text-left ${
                  isSel ? "bg-primary/15 ring-2 ring-primary" : "hover:bg-secondary"
                }`}
              >
                <div
                  className="size-9 rounded-full flex items-center justify-center text-white font-black text-xs shrink-0"
                  style={{ backgroundColor: t.color }}
                >
                  {t.initials}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{t.name}</div>
                  <div className={`text-xs ${s.tone}`}>{s.label}</div>
                </div>
                {isSel && <Check className="size-5 text-primary shrink-0" />}
              </button>
            );
          })}
        </div>
        <div className="border-t border-border px-5 py-3 flex items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            {selected.length === 0 ? tx("No one selected — saving will clear assignment.") : tx("{0} selected", [selected.length])}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-md bg-secondary text-secondary-foreground text-sm font-semibold"
            >
              {tx("Cancel")}
            </button>
            <button
              type="button"
              onClick={save}
              disabled={submitting}
              className="px-3 py-2 rounded-md bg-primary text-primary-foreground text-sm font-bold disabled:opacity-60"
            >
              {submitting ? tx("Saving…") : tx("Save & notify")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
