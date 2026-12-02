import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckSquare, Pause, Play, Plus, RotateCcw, Square, Trash2, X } from "lucide-react";
import { fetchMachines } from "@/lib/andon";
import { fetchTechnicians } from "@/lib/technicians";
import {
  saveWorkOrder,
  setWorkOrderStatus,
  updateWorkOrderChecklist,
  deleteWorkOrder,
  woNumber,
  WO_PRIORITIES,
  WO_TYPES,
  type ChecklistItem,
  type WorkOrder,
  type WoStatus,
} from "@/lib/work-orders.functions";
import { Btn, Field, Fields, Modal, StatusPill, WO_PRIORITY, WO_STATUS, WO_TYPE_LABEL } from "@/components/erp/erp";
import { orgTz } from "@/lib/current-org";

import { tx, appLocale } from "@/lib/i18n";
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(appLocale(), {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: orgTz(),
  });
}

export function isOverdue(wo: Pick<WorkOrder, "due_at" | "status">) {
  return !!wo.due_at && !["done", "cancelled"].includes(wo.status) && new Date(wo.due_at).getTime() < Date.now();
}

function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["work-orders"] });
  qc.invalidateQueries({ queryKey: ["wo-counts"] });
  qc.invalidateQueries({ queryKey: ["work-order"] });
  qc.invalidateQueries({ queryKey: ["my-work-orders"] });
}

// ---------------------------------------------------------------- checklist editor

export function ChecklistEditor({ items, onChange }: { items: ChecklistItem[]; onChange: (v: ChecklistItem[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const label = draft.trim();
    if (!label) return;
    onChange([...items, { label, done: false }]);
    setDraft("");
  };
  return (
    <div className="grid gap-1.5">
      {items.map((c, i) => (
        <div key={i} className="flex items-center gap-2 rounded border border-border bg-secondary px-2 py-1">
          <Square className="size-3.5 text-muted-foreground" />
          <input
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            value={c.label}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
          />
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive" aria-label={tx("Remove item")}>
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      <div className="flex gap-1.5">
        <input
          className="erp-input"
          placeholder={tx("Add a checklist step and press Enter")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Btn onClick={add} disabled={!draft.trim()}>
          <Plus />{" "}{tx("Add")}
        </Btn>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- create / edit

export function WorkOrderEditor({
  wo,
  defaults,
  onClose,
  onSaved,
}: {
  wo?: WorkOrder | null;
  defaults?: { machineId?: number; type?: string; title?: string; description?: string; repairHistoryId?: string };
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const qc = useQueryClient();
  const save = useServerFn(saveWorkOrder);
  const { data: machines } = useQuery({ queryKey: ["machines"], queryFn: fetchMachines });
  const { data: techs } = useQuery({ queryKey: ["technicians"], queryFn: fetchTechnicians });
  const [title, setTitle] = useState(wo?.title ?? defaults?.title ?? "");
  const [description, setDescription] = useState(wo?.description ?? defaults?.description ?? "");
  const [type, setType] = useState<string>(wo?.type ?? defaults?.type ?? "corrective");
  const [priority, setPriority] = useState<string>(wo?.priority ?? "medium");
  const [machineId, setMachineId] = useState<string>(String(wo?.machine_id ?? defaults?.machineId ?? ""));
  const [assignee, setAssignee] = useState<string>(wo?.assigned_technician_id ?? "");
  const [due, setDue] = useState(toLocalInput(wo?.due_at));
  const [checklist, setChecklist] = useState<ChecklistItem[]>(wo?.checklist ?? []);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      const r = await save({
        data: {
          id: wo?.id,
          title: title.trim(),
          description: description.trim() || null,
          type: type as (typeof WO_TYPES)[number],
          priority: priority as (typeof WO_PRIORITIES)[number],
          machineId: machineId ? Number(machineId) : null,
          assignedTechnicianId: assignee || null,
          dueAt: due ? new Date(due).toISOString() : null,
          checklist,
          repairHistoryId: defaults?.repairHistoryId ?? null,
        },
      });
      toast.success(wo ? tx("{0} updated", [woNumber(r.number)]) : tx("{0} created", [woNumber(r.number)]));
      invalidate(qc);
      onSaved?.(r.id);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? tx(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      wide
      title={wo ? tx("Edit {0}", [woNumber(wo.number)]) : tx("New work order")}
      onClose={onClose}
      footer={
        <>
          <Btn onClick={onClose}>{tx("Cancel")}</Btn>
          <Btn variant="primary" onClick={submit} busy={busy} disabled={!title.trim()}>
            {wo ? tx("Save") : tx("Create work order")}
          </Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="erp-label">{tx("Title *")}</span>
          <input className="erp-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tx("e.g. Replace infeed conveyor chain")} autoFocus />
        </label>
        <label>
          <span className="erp-label">{tx("Type")}</span>
          <select className="erp-select" value={type} onChange={(e) => setType(e.target.value)}>
            {WO_TYPES.map((t) => (
              <option key={t} value={t}>
                {WO_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="erp-label">{tx("Priority")}</span>
          <select className="erp-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
            {WO_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {WO_PRIORITY[p].label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="erp-label">{tx("Machine")}</span>
          <select className="erp-select" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            <option value="">{tx("— None —")}</option>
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
          <span className="erp-label">{tx("Assigned technician")}</span>
          <select className="erp-select" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">{tx("— Unassigned —")}</option>
            {(techs ?? [])
              .filter((t) => t.active || t.id === assignee)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span className="erp-label">{tx("Due")}</span>
          <input type="datetime-local" className="erp-input" value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="erp-label">{tx("Description")}</span>
          <textarea className="erp-textarea" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tx("What needs to be done, parts, safety notes…")} />
        </label>
        <div className="sm:col-span-2">
          <span className="erp-label">{tx("Checklist")}</span>
          <ChecklistEditor items={checklist} onChange={setChecklist} />
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- detail

export function WorkOrderDetail({
  wo,
  canManage,
  onClose,
  onEdit,
}: {
  wo: WorkOrder;
  canManage: boolean;
  onClose: () => void;
  onEdit?: () => void;
}) {
  const qc = useQueryClient();
  const setStatus = useServerFn(setWorkOrderStatus);
  const setChecklistFn = useServerFn(updateWorkOrderChecklist);
  const del = useServerFn(deleteWorkOrder);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(wo.checklist ?? []);
  const [notes, setNotes] = useState("");
  const [completing, setCompleting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const closed = wo.status === "done" || wo.status === "cancelled";

  async function move(status: WoStatus, extra?: { notes?: string }) {
    setBusy(status);
    try {
      await setStatus({ data: { id: wo.id, status, ...extra } });
      toast.success(`${woNumber(wo.number)} · ${WO_STATUS[status].label}`);
      invalidate(qc);
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? tx(e.message) : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function toggle(i: number) {
    if (closed) return;
    const next = checklist.map((c, j) => (j === i ? { ...c, done: !c.done } : c));
    setChecklist(next);
    try {
      await setChecklistFn({ data: { id: wo.id, checklist: next } });
      invalidate(qc);
    } catch (e) {
      setChecklist(checklist);
      toast.error(e instanceof Error ? tx(e.message) : String(e));
    }
  }

  const doneCount = checklist.filter((c) => c.done).length;
  const allDone = doneCount === checklist.length;

  return (
    <Modal
      wide
      title={
        <span className="flex items-center gap-2">
          <span className="num text-primary">{woNumber(wo.number)}</span>
          <StatusPill tone={WO_STATUS[wo.status].tone}>{WO_STATUS[wo.status].label}</StatusPill>
        </span>
      }
      onClose={onClose}
      footer={
        completing ? (
          <>
            <Btn onClick={() => setCompleting(false)}>{tx("Back")}</Btn>
            <Btn variant="primary" busy={busy === "done"} onClick={() => move("done", { notes: notes.trim() || undefined })}>
              <CheckSquare />{" "}{tx("Confirm completion")}
            </Btn>
          </>
        ) : (
          <div className="flex w-full flex-wrap items-center gap-2">
            {canManage && !closed && onEdit && (
              <Btn onClick={onEdit}>{tx("Edit")}</Btn>
            )}
            {canManage && wo.status === "open" && !wo.pm_schedule_id && (
              <Btn
                variant="ghost"
                onClick={async () => {
                  if (!confirm(tx("Delete {0}?", [woNumber(wo.number)]))) return;
                  await del({ data: { id: wo.id } });
                  invalidate(qc);
                  onClose();
                }}
              >
                <Trash2 />{" "}{tx("Delete")}
              </Btn>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              {canManage && !closed && (
                <Btn busy={busy === "cancelled"} onClick={() => move("cancelled")}>
                  {tx("Cancel WO")}
                </Btn>
              )}
              {canManage && closed && (
                <Btn busy={busy === "open"} onClick={() => move("open")}>
                  <RotateCcw />{" "}{tx("Reopen")}
                </Btn>
              )}
              {(wo.status === "open" || wo.status === "on_hold") && (
                <Btn variant="primary" busy={busy === "in_progress"} onClick={() => move("in_progress")}>
                  <Play /> {wo.status === "on_hold" ? tx("Resume") : tx("Start")}
                </Btn>
              )}
              {wo.status === "in_progress" && (
                <Btn busy={busy === "on_hold"} onClick={() => move("on_hold")}>
                  <Pause />{" "}{tx("Put on hold")}
                </Btn>
              )}
              {!closed && (
                <Btn variant="primary" disabled={!allDone} title={allDone ? undefined : tx("Complete every checklist step first")} onClick={() => setCompleting(true)}>
                  <CheckSquare />{" "}{tx("Complete")}
                </Btn>
              )}
            </div>
          </div>
        )
      }
    >
      {completing ? (
        <label className="grid gap-1">
          <span className="erp-label">{tx("Completion notes (what was done, parts used)")}</span>
          <textarea className="erp-textarea" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} autoFocus />
        </label>
      ) : (
        <div className="grid gap-4">
          <div>
            <h3 className="text-base font-semibold">{wo.title}</h3>
            {wo.description && <p className="mt-1 whitespace-pre-wrap text-[13px] text-muted-foreground">{wo.description}</p>}
          </div>
          <div className="overflow-hidden rounded border border-border">
            <Fields cols={3}>
              <Field label={tx("Type")}>{WO_TYPE_LABEL[wo.type]}</Field>
              <Field label={tx("Priority")}>
                <span className={WO_PRIORITY[wo.priority].cls}>{WO_PRIORITY[wo.priority].label}</span>
              </Field>
              <Field label={tx("Machine")}>{wo.machines?.name ?? "—"}</Field>
              <Field label={tx("Assigned to")}>{wo.technicians?.name ?? tx("Unassigned")}</Field>
              <Field label={tx("Due")}>
                <span className={isOverdue(wo) ? "font-semibold text-status-down" : ""}>{fmtDateTime(wo.due_at)}</span>
              </Field>
              <Field label={tx("Created")}>{fmtDateTime(wo.created_at)}</Field>
              {wo.started_at && <Field label={tx("Started")}>{fmtDateTime(wo.started_at)}</Field>}
              {wo.completed_at && <Field label={tx("Completed")}>{fmtDateTime(wo.completed_at)}</Field>}
              {wo.pm_schedule_id && <Field label={tx("Source")}>{tx("Preventive maintenance plan")}</Field>}
            </Fields>
          </div>
          {checklist.length > 0 && (
            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <span className="erp-label mb-0">{tx("Checklist")}</span>
                <span className="num text-xs text-muted-foreground">
                  {doneCount}/{checklist.length}
                </span>
              </div>
              <div className="grid gap-1">
                {checklist.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={closed}
                    onClick={() => toggle(i)}
                    className="flex items-center gap-2.5 rounded border border-border bg-card px-3 py-2 text-left text-[13px] hover:bg-secondary disabled:cursor-default"
                  >
                    {c.done ? <CheckSquare className="size-4 text-status-running" /> : <Square className="size-4 text-muted-foreground" />}
                    <span className={c.done ? "text-muted-foreground line-through" : ""}>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {wo.completion_notes && (
            <div>
              <span className="erp-label">{tx("Completion notes")}</span>
              <p className="whitespace-pre-wrap rounded border border-border bg-secondary p-2.5 text-[13px]">{wo.completion_notes}</p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
