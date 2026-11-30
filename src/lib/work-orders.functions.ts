import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin, isAdmin, technicianIdOf } from "./org-middleware";
import type { OrgDb } from "./tenant.server";

export const WO_TYPES = ["corrective", "preventive", "inspection", "improvement", "safety"] as const;
export const WO_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const WO_STATUSES = ["open", "in_progress", "on_hold", "done", "cancelled"] as const;

export type WoType = (typeof WO_TYPES)[number];
export type WoPriority = (typeof WO_PRIORITIES)[number];
export type WoStatus = (typeof WO_STATUSES)[number];
export type ChecklistItem = { label: string; done: boolean };

export interface WorkOrder {
  id: string;
  number: number;
  title: string;
  description: string | null;
  type: WoType;
  priority: WoPriority;
  status: WoStatus;
  machine_id: number | null;
  assigned_technician_id: string | null;
  pm_schedule_id: string | null;
  repair_history_id: string | null;
  due_at: string | null;
  checklist: ChecklistItem[];
  completion_notes: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  machines?: { name: string } | null;
  technicians?: { name: string; initials: string; color: string } | null;
}

export const WO_SELECT = "*, machines(name), technicians(name, initials, color)";

export function woNumber(n: number): string {
  return `WO-${String(n).padStart(6, "0")}`;
}

const checklistSchema = z
  .array(z.object({ label: z.string().trim().min(1).max(200), done: z.boolean() }))
  .max(50);

type Ctx = { db: OrgDb; roles: { role: string; machine_id: number | null; technician_id: string | null }[]; userId: string };

/** Loads a work order the caller may act on: admins any, technicians their own. */
async function loadForCaller(ctx: Ctx, id: string): Promise<WorkOrder> {
  const { data, error } = await ctx.db.from("work_orders").select(WO_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  const wo = data as unknown as WorkOrder | null;
  if (!wo) throw new Error("Work order not found");
  if (!isAdmin(ctx) && wo.assigned_technician_id !== technicianIdOf(ctx)) throw new Error("Forbidden");
  return wo;
}

/** Push the assigned technician (best effort). */
export async function notifyAssignee(db: OrgDb, wo: { number: number; title: string; assigned_technician_id: string | null; priority?: string }) {
  if (!wo.assigned_technician_id) return;
  try {
    const { loadVapid, sendToSubs } = await import("./push.server");
    const vapid = await loadVapid();
    if (!vapid) return;
    const { data: subs } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("technician_id", wo.assigned_technician_id);
    if (!subs?.length) return;
    await sendToSubs({
      subs: subs as { id: string; endpoint: string; p256dh: string; auth: string }[],
      ...vapid,
      title: `${wo.priority === "urgent" ? "🔴 " : "🛠️ "}${woNumber(wo.number)} assigned to you`,
      body: wo.title.slice(0, 180),
      url: "/me?tab=work-orders",
      tag: `wo-${wo.number}`,
      requireInteraction: wo.priority === "urgent",
    });
  } catch (e) {
    console.warn("[work order push]", e);
  }
}

// ---------------------------------------------------------------- read

const listInput = z
  .object({
    status: z.enum(["active", "all", ...WO_STATUSES]).default("active"),
    machineId: z.number().int().positive().optional(),
    technicianId: z.string().uuid().optional(),
    type: z.enum(WO_TYPES).optional(),
    limit: z.number().int().min(1).max(1000).default(300),
  })
  .default({});

/** Admins: the organization's work orders. Technicians: their own. */
export const listWorkOrders = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => listInput.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    let q = context.db.from("work_orders").select(WO_SELECT);
    if (!isAdmin(context)) {
      const tid = technicianIdOf(context);
      if (!tid) throw new Error("Forbidden");
      q = q.eq("assigned_technician_id", tid);
    } else if (data.technicianId) {
      q = q.eq("assigned_technician_id", data.technicianId);
    }
    if (data.status === "active") q = q.in("status", ["open", "in_progress", "on_hold"]);
    else if (data.status !== "all") q = q.eq("status", data.status);
    if (data.machineId) q = q.eq("machine_id", data.machineId);
    if (data.type) q = q.eq("type", data.type);
    const { data: rows, error } = await q.order("number", { ascending: false }).limit(data.limit);
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as WorkOrder[];
  });

export const getWorkOrder = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => loadForCaller(context, data.id));

// ---------------------------------------------------------------- write (admin)

const saveInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable().optional(),
  type: z.enum(WO_TYPES).default("corrective"),
  priority: z.enum(WO_PRIORITIES).default("medium"),
  machineId: z.number().int().positive().nullable().optional(),
  assignedTechnicianId: z.string().uuid().nullable().optional(),
  dueAt: z.string().nullable().optional(),
  checklist: checklistSchema.default([]),
  repairHistoryId: z.string().uuid().nullable().optional(),
});

export const saveWorkOrder = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => saveInput.parse(d))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const row = {
      title: data.title,
      description: data.description?.trim() || null,
      type: data.type,
      priority: data.priority,
      machine_id: data.machineId ?? null,
      assigned_technician_id: data.assignedTechnicianId ?? null,
      due_at: data.dueAt ? new Date(data.dueAt).toISOString() : null,
      checklist: data.checklist,
    };
    if (data.id) {
      const before = await loadForCaller(context, data.id);
      if (before.status === "done" || before.status === "cancelled") throw new Error("Closed work orders cannot be edited.");
      const { data: upd, error } = await context.db
        .from("work_orders")
        .update(row)
        .eq("id", data.id)
        .select("number, title, priority, assigned_technician_id")
        .single();
      if (error) throw new Error(error.message);
      if (upd.assigned_technician_id && upd.assigned_technician_id !== before.assigned_technician_id) {
        await notifyAssignee(context.db, upd);
      }
      return { ok: true as const, id: data.id, number: upd.number };
    }
    const { data: ins, error } = await context.db
      .from("work_orders")
      .insert({ ...row, created_by: context.userId, repair_history_id: data.repairHistoryId ?? null })
      .select("id, number, title, priority, assigned_technician_id")
      .single();
    if (error) throw new Error(error.message);
    await notifyAssignee(context.db, ins);
    return { ok: true as const, id: ins.id as string, number: ins.number as number };
  });

// ---------------------------------------------------------------- status changes

const statusInput = z.object({
  id: z.string().uuid(),
  status: z.enum(WO_STATUSES),
  notes: z.string().trim().max(2000).optional(),
});

/**
 * open -> in_progress -> (on_hold <-> in_progress) -> done.
 * Technicians move their own work orders; only admins cancel or reopen.
 */
export const setWorkOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => statusInput.parse(d))
  .handler(async ({ data, context }) => {
    const wo = await loadForCaller(context, data.id);
    const admin = isAdmin(context);
    const from = wo.status;
    const to = data.status;
    const allowed: Record<WoStatus, WoStatus[]> = {
      open: ["in_progress", "on_hold", "done", "cancelled"],
      in_progress: ["on_hold", "done", "cancelled"],
      on_hold: ["in_progress", "done", "cancelled"],
      done: admin ? ["open"] : [],
      cancelled: admin ? ["open"] : [],
    };
    if (!allowed[from].includes(to)) throw new Error(`Cannot move a work order from ${from} to ${to}.`);
    if ((to === "cancelled" || from === "done" || from === "cancelled") && !admin) throw new Error("Forbidden");
    if (to === "done" && wo.checklist.some((c) => !c.done)) throw new Error("Complete every checklist item first.");

    const now = new Date().toISOString();
    const patch: { status: WoStatus; started_at?: string; completed_at?: string | null; completion_notes?: string | null } = { status: to };
    if (to === "in_progress" && !wo.started_at) patch.started_at = now;
    if (to === "done") {
      patch.completed_at = now;
      patch.completion_notes = data.notes || null;
      if (!wo.started_at) patch.started_at = now;
    }
    if (to === "open") {
      patch.completed_at = null;
    }
    const { error } = await context.db.from("work_orders").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const updateWorkOrderChecklist = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), checklist: checklistSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const wo = await loadForCaller(context, data.id);
    if (wo.status === "done" || wo.status === "cancelled") throw new Error("Work order is closed.");
    // Technicians may only tick items, not rename/add/remove them.
    if (!isAdmin(context)) {
      const same =
        data.checklist.length === wo.checklist.length &&
        data.checklist.every((c, i) => c.label === wo.checklist[i].label);
      if (!same) throw new Error("Forbidden");
    }
    const { error } = await context.db.from("work_orders").update({ checklist: data.checklist }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Admin: delete a work order that was created by mistake (not PM ones). */
export const deleteWorkOrder = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db.from("work_orders").delete().eq("id", data.id).is("pm_schedule_id", null);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Counts for badges and dashboards. */
export const workOrderCounts = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    let q = context.db.from("work_orders").select("status, due_at, priority").in("status", ["open", "in_progress", "on_hold"]);
    if (!isAdmin(context)) q = q.eq("assigned_technician_id", technicianIdOf(context) ?? "00000000-0000-0000-0000-000000000000");
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const now = Date.now();
    const rows = data ?? [];
    return {
      open: rows.length,
      overdue: rows.filter((r) => r.due_at && new Date(r.due_at).getTime() < now).length,
      urgent: rows.filter((r) => r.priority === "urgent").length,
    };
  });
