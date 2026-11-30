import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarCheck, Plus, Repeat, Trash2 } from "lucide-react";
import { fetchMachines } from "@/lib/andon";
import { listPmsAdmin, savePm, cancelPm, type PmSchedule } from "@/lib/pm.functions";
import { woNumber, type ChecklistItem } from "@/lib/work-orders.functions";
import { formatPmDate } from "@/components/pm/PmPanel";
import { ChecklistEditor } from "@/components/wo/WorkOrderForms";
import {
  Btn,
  EmptyState,
  Kpi,
  KpiStrip,
  Modal,
  PageBody,
  PageHeader,
  PageTab,
  Panel,
  PanelHeader,
  StatusPill,
  type StatusTone,
} from "@/components/erp/erp";
import { currentOrg, orgTz } from "@/lib/current-org";

type Search = { new?: string; view?: string };

export const Route = createFileRoute("/pm")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    new: typeof s.new === "string" ? s.new : undefined,
    view: typeof s.view === "string" ? s.view : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Preventive maintenance — Karios" },
      { name: "description", content: "Plan recurring preventive maintenance with tasks and checklists." },
    ],
  }),
  component: PmPage,
});

const STATUS: Record<PmSchedule["status"], { tone: StatusTone; label: string }> = {
  planned: { tone: "pm", label: "Planned" },
  in_progress: { tone: "repair", label: "In progress" },
  done: { tone: "running", label: "Done" },
  cancelled: { tone: "neutral", label: "Cancelled" },
};

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function repeatLabel(days: number | null) {
  if (!days) return "Once";
  if (days === 7) return "Weekly";
  if (days === 14) return "Every 2 weeks";
  if (days === 30) return "Monthly";
  if (days === 90) return "Quarterly";
  if (days === 182) return "Every 6 months";
  if (days === 365) return "Yearly";
  return `Every ${days} days`;
}

function PmPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const listFn = useServerFn(listPmsAdmin);
  const cancelFn = useServerFn(cancelPm);
  const { data: pms, isLoading } = useQuery({ queryKey: ["pm-admin"], queryFn: () => listFn(), refetchInterval: 30_000 });
  const [editing, setEditing] = useState<PmSchedule | "new" | null>(null);
  const view = search.view === "history" ? "history" : "upcoming";

  useEffect(() => {
    if (search.new) {
      setEditing("new");
      navigate({ to: "/pm", search: { view: search.view }, replace: true });
    }
  }, [search.new, search.view, navigate]);

  const upcoming = useMemo(
    () => (pms ?? []).filter((p) => p.status === "planned" || p.status === "in_progress").sort((a, b) => a.planned_start.localeCompare(b.planned_start)),
    [pms],
  );
  const history = useMemo(
    () => (pms ?? []).filter((p) => p.status === "done" || p.status === "cancelled").sort((a, b) => b.planned_start.localeCompare(a.planned_start)),
    [pms],
  );
  const now = Date.now();
  const overdue = upcoming.filter((p) => p.status === "planned" && new Date(p.planned_start).getTime() < now).length;
  const next7 = upcoming.filter((p) => new Date(p.planned_start).getTime() < now + 7 * 86_400_000).length;
  const rows = view === "history" ? history : upcoming;

  async function onCancel(pm: PmSchedule) {
    if (!confirm(`Cancel the PM on ${pm.machines?.name ?? "this machine"}?`)) return;
    try {
      await cancelFn({ data: { id: pm.id } });
      toast.success("PM cancelled");
      qc.invalidateQueries({ queryKey: ["pm-admin"] });
      qc.invalidateQueries({ queryKey: ["machines"] });
      qc.invalidateQueries({ queryKey: ["work-orders"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: currentOrg()?.name ?? "Karios" }, { label: "Maintenance" }, { label: "Preventive (PM)" }]}
        title="Preventive maintenance"
        sub={`Times in ${orgTz()}`}
        toolbar={
          <Btn variant="primary" onClick={() => setEditing("new")}>
            <Plus /> Plan a PM
          </Btn>
        }
        tabs={
          <>
            <PageTab active={view === "upcoming"} to="/pm" search={{}}>
              Upcoming & in progress
            </PageTab>
            <PageTab active={view === "history"} to="/pm" search={{ view: "history" }}>
              History
            </PageTab>
          </>
        }
      />
      <PageBody>
        <KpiStrip>
          <Kpi label="Planned" value={upcoming.filter((p) => p.status === "planned").length} />
          <Kpi label="In progress" value={upcoming.filter((p) => p.status === "in_progress").length} />
          <Kpi label="Due in 7 days" value={next7} />
          <Kpi label="Overdue" value={overdue} tone={overdue ? "down" : undefined} />
          <Kpi label="Recurring plans" value={upcoming.filter((p) => p.repeat_every_days).length} />
        </KpiStrip>
        <Panel>
          <PanelHeader title={view === "history" ? "PM history" : "Planned preventive maintenance"} meta={`${rows.length} PM`} />
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Planned start</th>
                  <th>Machine</th>
                  <th>Plan</th>
                  <th>Tasks</th>
                  <th>Recurrence</th>
                  <th>Technicians</th>
                  <th>Status</th>
                  <th className="r"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((pm) => {
                  const late = pm.status === "planned" && new Date(pm.planned_start).getTime() < now;
                  return (
                    <tr key={pm.id}>
                      <td className={`num text-xs ${late ? "font-semibold text-status-down" : ""}`}>{formatPmDate(pm.planned_start)}</td>
                      <td className="font-semibold">{pm.machines?.name ?? "—"}</td>
                      <td className="max-w-[260px]">
                        <div className="truncate font-medium">{pm.title ?? "Preventive maintenance"}</div>
                        {pm.notes && <div className="truncate text-xs text-muted-foreground">{pm.notes}</div>}
                      </td>
                      <td className="text-xs">
                        {pm.work_orders.map((w) => (
                          <div key={w.id} className="truncate">
                            <span className="num text-primary">{woNumber(w.number)}</span> {w.title}
                          </div>
                        ))}
                      </td>
                      <td className="text-xs">
                        {pm.repeat_every_days ? (
                          <span className="inline-flex items-center gap-1">
                            <Repeat className="size-3.5 text-status-pm" />
                            {repeatLabel(pm.repeat_every_days)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Once</span>
                        )}
                      </td>
                      <td className="text-xs">{pm.technician_names.join(", ") || <span className="text-muted-foreground">—</span>}</td>
                      <td>
                        <StatusPill tone={late ? "down" : STATUS[pm.status].tone}>{late ? "Overdue" : STATUS[pm.status].label}</StatusPill>
                      </td>
                      <td className="r whitespace-nowrap">
                        {pm.status === "planned" && (
                          <Btn size="sm" variant="ghost" onClick={() => setEditing(pm)}>
                            Edit
                          </Btn>
                        )}
                        {(pm.status === "planned" || pm.status === "in_progress") && (
                          <Btn size="sm" variant="ghost" onClick={() => onCancel(pm)}>
                            Cancel
                          </Btn>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!isLoading && rows.length === 0 && (
              <EmptyState icon={<CalendarCheck />} title={view === "history" ? "No PM history yet" : "Nothing planned"}>
                Plan a PM on a machine with its tasks. On the day, it shows on the machine, station and boards; technicians start and close it there.
              </EmptyState>
            )}
          </div>
        </Panel>
      </PageBody>
      {editing && <PmEditor pm={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

type DraftTask = { title: string; description: string; checklist: ChecklistItem[] };

function PmEditor({ pm, onClose }: { pm: PmSchedule | null; onClose: () => void }) {
  const qc = useQueryClient();
  const saveFn = useServerFn(savePm);
  const { data: machines } = useQuery({ queryKey: ["machines"], queryFn: fetchMachines });
  const [machineId, setMachineId] = useState<string>(pm ? String(pm.machine_id) : "");
  const [start, setStart] = useState(pm ? toLocalInput(pm.planned_start) : "");
  const [title, setTitle] = useState(pm?.title ?? "");
  const [notes, setNotes] = useState(pm?.notes ?? "");
  const [repeat, setRepeat] = useState<string>(pm?.repeat_every_days ? String(pm.repeat_every_days) : "");
  const [tasks, setTasks] = useState<DraftTask[]>(
    pm?.work_orders.map((w) => ({ title: w.title, description: w.description ?? "", checklist: w.checklist ?? [] })) ?? [
      { title: "", description: "", checklist: [] },
    ],
  );
  const [busy, setBusy] = useState(false);
  const valid = machineId && start && title.trim() && tasks.length > 0 && tasks.every((t) => t.title.trim());

  async function submit() {
    setBusy(true);
    try {
      await saveFn({
        data: {
          id: pm?.id,
          machineId: Number(machineId),
          plannedStart: new Date(start).toISOString(),
          title: title.trim(),
          notes: notes.trim() || null,
          repeatEveryDays: repeat ? Number(repeat) : null,
          tasks: tasks.map((t) => ({ title: t.title.trim(), description: t.description.trim() || null, checklist: t.checklist })),
        },
      });
      toast.success(pm ? "PM updated" : "PM planned");
      qc.invalidateQueries({ queryKey: ["pm-admin"] });
      qc.invalidateQueries({ queryKey: ["work-orders"] });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      wide
      title={pm ? "Edit preventive maintenance" : "Plan preventive maintenance"}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={submit} busy={busy} disabled={!valid}>
            {pm ? "Save" : "Plan PM"}
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <span className="erp-label">Machine *</span>
          <select className="erp-select" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            <option value="">Select…</option>
            {(machines ?? [])
              .slice()
              .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span className="erp-label">Planned start *</span>
          <input type="datetime-local" className="erp-input" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          <span className="erp-label">Plan name *</span>
          <input className="erp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Monthly lubrication" />
        </label>
        <label>
          <span className="erp-label">Repeat</span>
          <select className="erp-select" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
            <option value="">Does not repeat</option>
            <option value="7">Weekly</option>
            <option value="14">Every 2 weeks</option>
            <option value="30">Monthly (every 30 days)</option>
            <option value="90">Quarterly (every 90 days)</option>
            <option value="182">Every 6 months</option>
            <option value="365">Yearly</option>
          </select>
        </label>
        <label className="sm:col-span-2">
          <span className="erp-label">Notes</span>
          <input className="erp-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Shown to technicians on the machine screen" />
        </label>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-center">
          <span className="text-sm font-semibold">Tasks</span>
          <span className="ml-2 text-xs text-muted-foreground">Each task becomes a preventive work order</span>
          <Btn size="sm" className="ml-auto" onClick={() => setTasks((t) => [...t, { title: "", description: "", checklist: [] }])}>
            <Plus /> Add task
          </Btn>
        </div>
        <div className="grid gap-3">
          {tasks.map((t, i) => (
            <div key={i} className="rounded border border-border bg-secondary/50 p-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="num text-xs font-semibold text-muted-foreground">Task {i + 1}</span>
                {tasks.length > 1 && (
                  <button className="ml-auto text-muted-foreground hover:text-destructive" onClick={() => setTasks((x) => x.filter((_, j) => j !== i))} aria-label="Remove task">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
              <div className="grid gap-2">
                <input
                  className="erp-input"
                  placeholder="Task title, e.g. Lubricate infeed chain"
                  value={t.title}
                  onChange={(e) => setTasks((x) => x.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)))}
                />
                <textarea
                  className="erp-textarea"
                  rows={2}
                  placeholder="Instructions (optional)"
                  value={t.description}
                  onChange={(e) => setTasks((x) => x.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)))}
                />
                <ChecklistEditor items={t.checklist} onChange={(c) => setTasks((x) => x.map((y, j) => (j === i ? { ...y, checklist: c } : y)))} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
