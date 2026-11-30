import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarClock, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import { fetchMachines } from "@/lib/andon";
import { listPmsAdmin, lookupMaintainxWo, savePm, cancelPm, type PmSchedule } from "@/lib/pm.functions";
import { formatPmDate } from "@/components/pm/PmPanel";
import { orgTz } from "@/lib/current-org";

export const Route = createFileRoute("/pm")({
  head: () => ({
    meta: [
      { title: "Preventive maintenance planning — Karios" },
      { name: "description", content: "Plan preventive maintenance on machines with MaintainX work orders." },
      { property: "og:title", content: "Preventive maintenance planning — Karios" },
      { property: "og:description", content: "Plan preventive maintenance on machines with MaintainX work orders." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PmPage,
});

type DraftWo = { wo_id: number; title: string; description: string | null };

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const STATUS_CLS: Record<PmSchedule["status"], string> = {
  planned: "bg-status-pm text-status-pm-foreground",
  in_progress: "bg-status-repair text-status-repair-foreground",
  done: "bg-status-running text-status-running-foreground",
  cancelled: "bg-muted text-muted-foreground",
};
const STATUS_LABEL: Record<PmSchedule["status"], string> = {
  planned: "Planned", in_progress: "In progress", done: "Done", cancelled: "Cancelled",
};

function PmPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listPmsAdmin);
  const cancelFn = useServerFn(cancelPm);
  const { data: pms, isLoading } = useQuery({ queryKey: ["pm-admin"], queryFn: () => listFn(), refetchInterval: 30_000 });
  const [editing, setEditing] = useState<PmSchedule | "new" | null>(null);

  const upcoming = (pms ?? []).filter((p) => p.status === "planned" || p.status === "in_progress")
    .sort((a, b) => a.planned_start.localeCompare(b.planned_start));
  const history = (pms ?? []).filter((p) => p.status === "done" || p.status === "cancelled");

  async function onCancel(pm: PmSchedule) {
    if (!confirm(`Cancel PM on ${pm.machines?.name ?? "machine"}?`)) return;
    try {
      await cancelFn({ data: { id: pm.id } });
      toast.success("PM cancelled");
      qc.invalidateQueries({ queryKey: ["pm-admin"] });
      qc.invalidateQueries({ queryKey: ["machines"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold uppercase tracking-wide"><CalendarClock className="size-6 text-status-pm" /> Preventive maintenance</h1>
            <p className="text-sm text-muted-foreground">Plan a PM on a machine with its MaintainX work orders. Times in {orgTz()}.</p>
          </div>
          <button onClick={() => setEditing("new")} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 font-bold text-primary-foreground">
            <Plus className="size-4" /> Plan a PM
          </button>
        </div>

        <section className="rounded-xl border-2 border-border bg-card p-4">
          <h2 className="mb-3 font-bold uppercase tracking-wide">Upcoming & in progress</h2>
          {isLoading && <div className="text-muted-foreground">Loading…</div>}
          {!isLoading && upcoming.length === 0 && <div className="text-sm text-muted-foreground">No PM planned.</div>}
          <div className="space-y-2">
            {upcoming.map((pm) => (
              <PmRow key={pm.id} pm={pm} actions={
                <>
                  {pm.status === "planned" && <button onClick={() => setEditing(pm)} className="rounded-md border-2 border-border px-3 py-1 text-sm font-bold">Edit</button>}
                  <button onClick={() => onCancel(pm)} className="rounded-md border-2 border-destructive px-3 py-1 text-sm font-bold text-destructive">Cancel</button>
                </>
              } />
            ))}
          </div>
        </section>

        <section className="rounded-xl border-2 border-border bg-card p-4">
          <h2 className="mb-3 font-bold uppercase tracking-wide">PM history</h2>
          {history.length === 0 && <div className="text-sm text-muted-foreground">No completed PM yet.</div>}
          <div className="space-y-2">
            {history.map((pm) => <PmRow key={pm.id} pm={pm} />)}
          </div>
        </section>
      </main>
      {editing && <PmEditor pm={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PmRow({ pm, actions }: { pm: PmSchedule; actions?: React.ReactNode }) {
  return (
    <div className="rounded-lg border-2 border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${STATUS_CLS[pm.status]}`}>{STATUS_LABEL[pm.status]}</span>
          <span className="font-bold">{pm.machines?.name ?? `Machine ${pm.machine_id}`}</span>
        </div>
        <div className="flex gap-2">{actions}</div>
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        Planned {formatPmDate(pm.planned_start)}
        {pm.started_at && ` · Started ${formatPmDate(pm.started_at)}`}
        {pm.closed_at && ` · Closed ${formatPmDate(pm.closed_at)}`}
        {pm.technician_names.length > 0 && ` · ${pm.technician_names.join(", ")}`}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {pm.pm_work_orders.map((w) => (
          <span key={w.id} title={w.description ?? ""} className="rounded border border-status-pm px-2 py-0.5 text-xs">
            <span className="font-mono font-bold">#{w.wo_id}</span> {w.title}
          </span>
        ))}
      </div>
      {pm.notes && <div className="mt-1 text-xs italic text-muted-foreground">Plan: {pm.notes}</div>}
      {pm.closure_notes && <div className="mt-1 text-xs italic text-muted-foreground">Closure: {pm.closure_notes}</div>}
    </div>
  );
}

function PmEditor({ pm, onClose }: { pm: PmSchedule | null; onClose: () => void }) {
  const qc = useQueryClient();
  const saveFn = useServerFn(savePm);
  const lookupFn = useServerFn(lookupMaintainxWo);
  const { data: machines } = useQuery({ queryKey: ["machines"], queryFn: fetchMachines });
  const sorted = useMemo(() => [...(machines ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [machines]);

  const [machineId, setMachineId] = useState<number | "">(pm?.machine_id ?? "");
  const [start, setStart] = useState(pm ? toLocalInput(pm.planned_start) : "");
  const [notes, setNotes] = useState(pm?.notes ?? "");
  const [wos, setWos] = useState<DraftWo[]>(pm?.pm_work_orders.map((w) => ({ wo_id: w.wo_id, title: w.title, description: w.description })) ?? []);
  const [woInput, setWoInput] = useState("");
  const [looking, setLooking] = useState(false);
  const [manual, setManual] = useState<DraftWo | null>(null);
  const [saving, setSaving] = useState(false);

  async function addWo() {
    // The WO number is the MaintainX work order ID. If a full URL is pasted,
    // take the trailing digits (…/workorders/12345).
    const groups = woInput.match(/\d+/g);
    const id = groups ? parseInt(groups[groups.length - 1], 10) : NaN;
    if (!id) return;
    if (wos.some((w) => w.wo_id === id)) { toast.error("Already added"); return; }
    setLooking(true);
    try {
      const r = await lookupFn({ data: { woId: id } });
      if (r.ok) {
        setWos((l) => [...l, { wo_id: id, title: r.title, description: r.description }]);
        setWoInput("");
      } else {
        toast.error(`${r.error} Enter the description manually.`);
        setManual({ wo_id: id, title: "", description: "" });
      }
    } catch {
      setManual({ wo_id: id, title: "", description: "" });
    } finally { setLooking(false); }
  }

  async function save() {
    if (!machineId || !start || wos.length === 0) return;
    setSaving(true);
    try {
      await saveFn({ data: { id: pm?.id, machineId: Number(machineId), plannedStart: new Date(start).toISOString(), notes: notes || null, workOrders: wos } });
      toast.success("PM saved");
      qc.invalidateQueries({ queryKey: ["pm-admin"] });
      qc.invalidateQueries({ queryKey: ["pm"] });
      onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    finally { setSaving(false); }
  }

  const input = "w-full rounded-md border-2 border-border bg-background px-3 py-2";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-3" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="my-auto w-full max-w-xl space-y-4 rounded-xl border-2 border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold uppercase">{pm ? "Edit PM" : "Plan a PM"}</h2>
          <button onClick={onClose}><X className="size-5" /></button>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-bold">Machine</span>
          <select value={machineId} onChange={(e) => setMachineId(e.target.value ? Number(e.target.value) : "")} className={input}>
            <option value="">Select a machine</option>
            {sorted.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-bold">Start date & time</span>
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={input} />
        </label>
        <div className="space-y-2">
          <span className="text-sm font-bold">MaintainX work orders</span>
          <div className="flex gap-2">
            <input value={woInput} onChange={(e) => setWoInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWo(); } }}
              placeholder="WO ID (the number on the work order), e.g. 12345" inputMode="numeric" className={input} />
            <button onClick={addWo} disabled={looking || !woInput.trim()} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 font-bold text-primary-foreground disabled:opacity-50">
              {looking ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Add
            </button>
          </div>
          {manual && (
            <div className="space-y-2 rounded-md border-2 border-status-repair p-3">
              <div className="text-sm font-bold">WO #{manual.wo_id} — enter details</div>
              <input value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} placeholder="Title" className={input} />
              <textarea value={manual.description ?? ""} onChange={(e) => setManual({ ...manual, description: e.target.value })} placeholder="Description" rows={2} className={input} />
              <div className="flex justify-end gap-2">
                <button onClick={() => setManual(null)} className="rounded-md border-2 border-border px-3 py-1 text-sm">Cancel</button>
                <button onClick={() => { setWos((l) => [...l, manual]); setManual(null); setWoInput(""); }} className="rounded-md bg-primary px-3 py-1 text-sm font-bold text-primary-foreground">Add</button>
              </div>
            </div>
          )}
          <ul className="space-y-2">
            {wos.map((w) => (
              <li key={w.wo_id} className="flex items-start justify-between gap-2 rounded-md border-2 border-border p-2">
                <div className="min-w-0">
                  <div className="text-sm"><span className="font-mono font-bold">#{w.wo_id}</span> {w.title}</div>
                  {w.description && <div className="line-clamp-2 text-xs text-muted-foreground">{w.description}</div>}
                </div>
                <button onClick={() => setWos((l) => l.filter((x) => x.wo_id !== w.wo_id))} className="text-destructive"><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-bold">Notes (optional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={input} />
        </label>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border-2 border-border px-4 py-2 font-bold">Cancel</button>
          <button onClick={save} disabled={saving || !machineId || !start || wos.length === 0} className="rounded-md bg-primary px-4 py-2 font-bold text-primary-foreground disabled:opacity-50">
            {saving ? "Saving…" : "Save PM"}
          </button>
        </div>
      </div>
    </div>
  );
}
