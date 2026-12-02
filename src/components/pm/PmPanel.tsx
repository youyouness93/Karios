import { useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ClipboardList, ChevronDown } from "lucide-react";
import type { Machine } from "@/lib/andon";
import type { PmSchedule } from "@/lib/pm.functions";
import { woNumber } from "@/lib/work-orders.functions";
import { orgTz } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
export function formatPmDate(iso: string | null | undefined) {
  return iso
    ? new Intl.DateTimeFormat(appLocale(), {
        month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: orgTz(),
      }).format(new Date(iso))
    : "—";
}

export interface PmApi {
  key: unknown[];
  get: () => Promise<PmSchedule | null>;
  start: (pmId: string, technicianNames: string[]) => Promise<unknown>;
  close: (pmId: string, closureNotes: string | null) => Promise<unknown>;
}

export function WoList({ pm }: { pm: PmSchedule }) {
  return (
    <ul className="space-y-2">
      {pm.work_orders.map((w) => (
        <li key={w.id} className="rounded-lg border-2 border-border bg-background p-3 text-left">
          <div className="font-mono text-sm font-bold text-status-pm">{woNumber(w.number)}</div>
          <div className="font-bold">{w.title}</div>
          {w.description && <div className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{w.description}</div>}
          {w.checklist?.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">
              {w.checklist.map((c, i) => <li key={i}>{c.label}</li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function Shell({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-3" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="my-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-status-pm bg-card p-5 text-card-foreground shadow-2xl sm:p-8">
        {children}
      </div>
    </div>,
    document.body,
  );
}

const BTN = "w-full rounded-xl py-4 text-lg font-bold uppercase tracking-wider disabled:opacity-50";

/** PM banner + Start/Close flow for one machine. Renders nothing when no PM is due. */
export function PmPanel({ machine, api, techNames, compact, onChanged }: {
  machine: Machine;
  api: PmApi;
  techNames: string[];
  compact?: boolean;
  onChanged?: () => void;
}) {
  const { data: pm, refetch } = useQuery({ queryKey: api.key, queryFn: api.get, refetchInterval: 30_000 });
  const [mode, setMode] = useState<null | "start" | "close" | "list">(null);
  const [slots, setSlots] = useState(["", "", ""]);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!pm) return null;
  if (machine.status !== "running" && machine.status !== "pm") return null;
  const inProgress = pm.status === "in_progress";
  const allChecked = pm.work_orders.every((w) => checks[w.id]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setErr(null);
    try {
      await fn();
      setMode(null); setSlots(["", "", ""]); setChecks({}); setNotes("");
      await refetch();
      onChanged?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : tx("Failed"));
    } finally { setBusy(false); }
  }

  return (
    <div className={`w-full ${compact ? "" : "max-w-md"} space-y-2 rounded-xl border-2 border-status-pm bg-status-pm/10 p-3 text-center`}>
      <div className="flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-wider text-status-pm">
        <CalendarClock className="size-4" />
        {inProgress ? tx("PM in progress since {0}", [formatPmDate(pm.started_at)]) : tx("PM scheduled · {0}", [formatPmDate(pm.planned_start)])}
      </div>
      <div className="text-xs text-muted-foreground">
        {pm.title ? `${pm.title} · ` : ""}{pm.work_orders.length}{" "}{tx("task")}{pm.work_orders.length > 1 ? "s" : ""}
        {inProgress && pm.technician_names.length > 0 && ` · ${pm.technician_names.join(", ")}`}
      </div>
      {pm.notes && <div className="text-xs italic text-muted-foreground">{pm.notes}</div>}
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={() => setMode("list")} className="inline-flex items-center gap-1 rounded-md border-2 border-status-pm px-3 py-2 text-sm font-bold">
          <ClipboardList className="size-4" />{" "}{tx("Tasks")}
        </button>
        {!inProgress && machine.status === "running" && (
          <button onClick={() => setMode("start")} className="rounded-md bg-status-pm px-4 py-2 text-sm font-bold text-status-pm-foreground">{tx("Start PM")}</button>
        )}
        {inProgress && (
          <button onClick={() => setMode("close")} className="rounded-md bg-status-running px-4 py-2 text-sm font-bold text-status-running-foreground">{tx("Close PM")}</button>
        )}
      </div>

      {mode === "list" && (
        <Shell onClose={() => setMode(null)}>
          <h2 className="mb-1 text-center text-2xl font-bold uppercase">{machine.name}</h2>
          <div className="mb-4 text-center text-sm text-muted-foreground">{tx("Preventive maintenance tasks")}</div>
          <WoList pm={pm} />
          <button onClick={() => setMode(null)} className={`${BTN} mt-4 bg-secondary`}>{tx("Close")}</button>
        </Shell>
      )}

      {mode === "start" && (
        <Shell onClose={() => setMode(null)}>
          <h2 className="text-center text-2xl font-bold uppercase">{tx("Start PM")}</h2>
          <div className="mb-4 text-center text-muted-foreground">{machine.name}</div>
          <div className="space-y-3">
            {slots.map((v, i) => (
              <div key={i} className="relative">
                <select value={v} onChange={(e) => setSlots((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
                  className="w-full appearance-none rounded-xl bg-secondary px-4 py-3 pr-10 text-lg outline-none focus:ring-2 focus:ring-status-pm">
                  <option value="">{tx("Technician")}{" "}{i + 1}{i === 0 ? "" : tx(" (optional)")}</option>
                  {techNames.filter((n) => n === v || !slots.includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
              </div>
            ))}
          </div>
          <div className="mt-4"><WoList pm={pm} /></div>
          {err && <div className="mt-3 text-sm text-destructive">{err}</div>}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button onClick={() => setMode(null)} className={`${BTN} bg-secondary`}>{tx("Cancel")}</button>
            <button disabled={busy || !slots.some(Boolean)} onClick={() => run(() => api.start(pm.id, slots.filter(Boolean)))}
              className={`${BTN} bg-status-pm text-status-pm-foreground`}>{busy ? "…" : tx("Start")}</button>
          </div>
        </Shell>
      )}

      {mode === "close" && (
        <Shell onClose={() => setMode(null)}>
          <h2 className="text-center text-2xl font-bold uppercase">{tx("Close PM")}</h2>
          <div className="mb-3 text-center text-muted-foreground">{machine.name}</div>
          <div className="mb-4 rounded-lg border-2 border-status-pm bg-status-pm/10 p-3 text-sm font-semibold">
            {tx("Confirm each task is done. Their work orders are closed with the PM.")}
          </div>
          <div className="space-y-2">
            {pm.work_orders.map((w) => (
              <label key={w.id} className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-border bg-background p-3 text-left">
                <input type="checkbox" checked={!!checks[w.id]} onChange={(e) => setChecks((c) => ({ ...c, [w.id]: e.target.checked }))}
                  className="mt-1 size-5 shrink-0" />
                <span>
                  <span className="font-mono text-sm font-bold">{woNumber(w.number)}</span> — {w.title}
                  {w.checklist?.length > 0 && (
                    <span className="block text-xs text-muted-foreground">{w.checklist.map((c) => c.label).join(" · ")}</span>
                  )}
                </span>
              </label>
            ))}
          </div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder={tx("Notes (optional)")}
            className="mt-3 w-full resize-none rounded-xl bg-secondary px-4 py-3 outline-none focus:ring-2 focus:ring-status-pm" />
          {err && <div className="mt-3 text-sm text-destructive">{err}</div>}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button onClick={() => setMode(null)} className={`${BTN} bg-secondary`}>{tx("Cancel")}</button>
            <button disabled={busy || !allChecked} onClick={() => run(() => api.close(pm.id, notes || null))}
              className={`${BTN} bg-status-running text-status-running-foreground`}>{busy ? "…" : tx("Close PM")}</button>
          </div>
        </Shell>
      )}
    </div>
  );
}
