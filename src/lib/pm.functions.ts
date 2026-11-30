import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin } from "./org-middleware";
import type { OrgDb } from "./tenant.server";

export interface PmWorkOrder {
  id: string;
  number: number;
  title: string;
  description: string | null;
  status: string;
  checklist: { label: string; done: boolean }[];
}
export interface PmSchedule {
  id: string;
  machine_id: number;
  planned_start: string;
  status: "planned" | "in_progress" | "done" | "cancelled";
  started_at: string | null;
  closed_at: string | null;
  technician_names: string[];
  title: string | null;
  repeat_every_days: number | null;
  notes: string | null;
  closure_notes: string | null;
  created_at: string;
  work_orders: PmWorkOrder[];
  machines?: { name: string } | null;
}

const PM_SELECT = "*, work_orders(id, number, title, description, status, checklist), machines(name)";

type RoleCtx = { roles: { role: string; machine_id: number | null }[] };

function assertCanOperate(context: RoleCtx, machineId: number) {
  const ok = context.roles.some(
    (r) => r.role === "admin" || r.role === "technician" || (r.role === "machine" && r.machine_id === machineId),
  );
  if (!ok) throw new Error("Forbidden");
}

/** Station PIN check + the machine must be attached to that station. */
async function verifyStationMachine(stationId: string, pin: string, machineId: number): Promise<OrgDb> {
  const { stationScope } = await import("./tenant.server");
  const sb = await stationScope(stationId, pin);
  const { data: mach } = await sb.from("machines").select("station_id").eq("id", machineId).maybeSingle();
  if ((mach as { station_id: string | null } | null)?.station_id !== stationId) throw new Error("Forbidden");
  return sb;
}

/** The PM to show on a machine: in progress, or planned and already due. */
async function loadActivePm(sb: OrgDb, machineId: number): Promise<PmSchedule | null> {
  const { data, error } = await sb
    .from("pm_schedules")
    .select(PM_SELECT)
    .eq("machine_id", machineId)
    .in("status", ["planned", "in_progress"])
    .lte("planned_start", new Date().toISOString())
    .order("planned_start", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as PmSchedule[];
  return rows.find((r) => r.status === "in_progress") ?? rows[0] ?? null;
}

async function doStart(sb: OrgDb, pmId: string, machineId: number, technicianNames: string[]) {
  const names = Array.from(new Set(technicianNames.map((n) => n.trim()).filter(Boolean))).slice(0, 3);
  if (names.length === 0) throw new Error("Select at least one technician.");
  const { data: pm } = await sb.from("pm_schedules").select("machine_id, status").eq("id", pmId).maybeSingle();
  const p = pm as { machine_id: number; status: string } | null;
  if (!p || p.machine_id !== machineId || p.status !== "planned") throw new Error("PM is not ready to start.");
  const now = new Date().toISOString();
  const { data: upd, error } = await sb
    .from("machines")
    .update({ status: "pm", technician_names: names, updated_at: now } as never)
    .eq("id", machineId)
    .eq("status", "running")
    .select("id");
  if (error) throw new Error(error.message);
  if (!upd?.length) throw new Error("Machine must be Running to start a PM.");
  const { error: e2 } = await sb
    .from("pm_schedules")
    .update({ status: "in_progress", started_at: now, technician_names: names } as never)
    .eq("id", pmId);
  if (e2) throw new Error(e2.message);
  await sb
    .from("work_orders")
    .update({ status: "in_progress", started_at: now })
    .eq("pm_schedule_id", pmId)
    .eq("status", "open");
  return { ok: true as const };
}

async function doClose(sb: OrgDb, pmId: string, machineId: number, closureNotes: string | null | undefined) {
  const { data: pm } = await sb.from("pm_schedules").select("machine_id, status").eq("id", pmId).maybeSingle();
  const p = pm as { machine_id: number; status: string } | null;
  if (!p || p.machine_id !== machineId || p.status !== "in_progress") throw new Error("PM is not in progress.");
  const now = new Date().toISOString();
  const { error } = await sb
    .from("pm_schedules")
    .update({ status: "done", closed_at: now, closure_notes: closureNotes?.trim() || null } as never)
    .eq("id", pmId);
  if (error) throw new Error(error.message);
  await sb
    .from("machines")
    .update({ status: "running", technician_names: [], updated_at: now } as never)
    .eq("id", machineId)
    .eq("status", "pm");
  // Its work orders are done with it (checklists are ticked on the PM screen).
  const { data: wos } = await sb
    .from("work_orders")
    .select("id, checklist")
    .eq("pm_schedule_id", pmId)
    .in("status", ["open", "in_progress", "on_hold"]);
  for (const w of (wos ?? []) as { id: string; checklist: { label: string; done: boolean }[] }[]) {
    await sb
      .from("work_orders")
      .update({
        status: "done",
        completed_at: now,
        completion_notes: closureNotes?.trim() || null,
        checklist: (w.checklist ?? []).map((c) => ({ ...c, done: true })),
      })
      .eq("id", w.id);
  }
  await scheduleNextOccurrence(sb, pmId);
  return { ok: true as const };
}

/** Recurring PM: plan the next occurrence with the same tasks. */
async function scheduleNextOccurrence(sb: OrgDb, pmId: string) {
  const { data } = await sb.from("pm_schedules").select(PM_SELECT).eq("id", pmId).maybeSingle();
  const pm = data as unknown as PmSchedule | null;
  if (!pm?.repeat_every_days) return;
  const next = new Date(new Date(pm.planned_start).getTime() + pm.repeat_every_days * 86_400_000);
  // Do not stack occurrences if one is already planned after this one.
  const { data: later } = await sb
    .from("pm_schedules")
    .select("id")
    .eq("machine_id", pm.machine_id)
    .eq("title", pm.title ?? "")
    .eq("status", "planned")
    .gt("planned_start", pm.planned_start)
    .limit(1);
  if (later?.length) return;
  await createPm(sb, {
    machineId: pm.machine_id,
    plannedStart: next.toISOString(),
    title: pm.title ?? "Preventive maintenance",
    notes: pm.notes,
    repeatEveryDays: pm.repeat_every_days,
    tasks: pm.work_orders.map((w) => ({
      title: w.title,
      description: w.description,
      checklist: (w.checklist ?? []).map((c) => ({ label: c.label, done: false })),
    })),
    createdBy: null,
  });
}

type PmTask = { title: string; description?: string | null; checklist: { label: string; done: boolean }[] };

async function insertTasks(sb: OrgDb, pmId: string, machineId: number, dueAt: string, tasks: PmTask[], createdBy: string | null) {
  if (!tasks.length) return;
  const { error } = await sb.from("work_orders").insert(
    tasks.map((t) => ({
      title: t.title.trim(),
      description: t.description?.trim() || null,
      checklist: t.checklist,
      type: "preventive",
      priority: "medium",
      status: "open",
      machine_id: machineId,
      pm_schedule_id: pmId,
      due_at: dueAt,
      created_by: createdBy,
    })),
  );
  if (error) throw new Error(error.message);
}

async function createPm(
  sb: OrgDb,
  p: { machineId: number; plannedStart: string; title: string; notes: string | null; repeatEveryDays: number | null; tasks: PmTask[]; createdBy: string | null },
): Promise<string> {
  const { data: ins, error } = await sb
    .from("pm_schedules")
    .insert({
      machine_id: p.machineId,
      planned_start: p.plannedStart,
      title: p.title,
      notes: p.notes,
      repeat_every_days: p.repeatEveryDays,
      created_by: p.createdBy,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await insertTasks(sb, ins.id as string, p.machineId, p.plannedStart, p.tasks, p.createdBy);
  return ins.id as string;
}

// ---------- Admin ----------

export const listPmsAdmin = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const sb = context.db;
    const { data, error } = await sb
      .from("pm_schedules")
      .select(PM_SELECT)
      .order("planned_start", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as PmSchedule[];
  });

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable().optional(),
  checklist: z.array(z.object({ label: z.string().trim().min(1).max(200), done: z.boolean() })).max(50).default([]),
});

const pmInput = z.object({
  id: z.string().uuid().optional(),
  machineId: z.number().int().positive(),
  plannedStart: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  notes: z.string().max(2000).nullable().optional(),
  repeatEveryDays: z.number().int().min(1).max(730).nullable().optional(),
  tasks: z.array(taskSchema).min(1).max(30),
});

export const savePm = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => pmInput.parse(d))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const sb = context.db;
    const plannedStart = new Date(data.plannedStart).toISOString();
    if (data.id) {
      const { data: cur } = await sb.from("pm_schedules").select("status").eq("id", data.id).maybeSingle();
      if ((cur as { status: string } | null)?.status !== "planned") throw new Error("Only planned PMs can be edited.");
      const { error } = await sb
        .from("pm_schedules")
        .update({
          machine_id: data.machineId,
          planned_start: plannedStart,
          title: data.title,
          notes: data.notes?.trim() || null,
          repeat_every_days: data.repeatEveryDays ?? null,
        })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      // Replace the (not yet started) tasks.
      await sb.from("work_orders").delete().eq("pm_schedule_id", data.id);
      await insertTasks(sb, data.id, data.machineId, plannedStart, data.tasks, context.userId);
      return { ok: true as const, id: data.id };
    }
    const id = await createPm(sb, {
      machineId: data.machineId,
      plannedStart,
      title: data.title,
      notes: data.notes?.trim() || null,
      repeatEveryDays: data.repeatEveryDays ?? null,
      tasks: data.tasks,
      createdBy: context.userId,
    });
    return { ok: true as const, id };
  });

export const cancelPm = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const sb = context.db;
    const { data: cur } = await sb.from("pm_schedules").select("status, machine_id").eq("id", data.id).maybeSingle();
    const c = cur as { status: string; machine_id: number } | null;
    if (!c || (c.status !== "planned" && c.status !== "in_progress")) throw new Error("PM cannot be cancelled.");
    await sb.from("pm_schedules").update({ status: "cancelled" } as never).eq("id", data.id);
    await sb
      .from("work_orders")
      .update({ status: "cancelled" })
      .eq("pm_schedule_id", data.id)
      .in("status", ["open", "in_progress", "on_hold"]);
    if (c.status === "in_progress") {
      await sb
        .from("machines")
        .update({ status: "running", technician_names: [], updated_at: new Date().toISOString() } as never)
        .eq("id", c.machine_id)
        .eq("status", "pm");
    }
    return { ok: true as const };
  });

// ---------- Machine screen (signed in) ----------

export const getMachinePm = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => loadActivePm(context.db, data.machineId));

export const getMachinePmHistory = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.db;
    const { data: rows, error } = await sb
      .from("pm_schedules")
      .select(PM_SELECT)
      .eq("machine_id", data.machineId)
      .eq("status", "done")
      .order("closed_at", { ascending: false })
      .limit(10);
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as PmSchedule[];
  });

const startInput = z.object({
  pmId: z.string().uuid(),
  machineId: z.number().int(),
  technicianNames: z.array(z.string().max(200)).max(3),
});
const closeInput = z.object({
  pmId: z.string().uuid(),
  machineId: z.number().int(),
  closureNotes: z.string().max(2000).nullable().optional(),
});

export const startPm = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => startInput.parse(d))
  .handler(async ({ data, context }) => {
    assertCanOperate(context, data.machineId);
    return doStart(context.db, data.pmId, data.machineId, data.technicianNames);
  });

export const closePm = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => closeInput.parse(d))
  .handler(async ({ data, context }) => {
    assertCanOperate(context, data.machineId);
    return doClose(context.db, data.pmId, data.machineId, data.closureNotes);
  });

// ---------- Station (PIN) ----------

const stationAuth = z.object({ stationId: z.string().uuid(), pin: z.string().min(1).max(20) });

export const stationGetMachinePm = createServerFn({ method: "POST" })
  .inputValidator((d) => stationAuth.extend({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await verifyStationMachine(data.stationId, data.pin, data.machineId);
    return loadActivePm(sb, data.machineId);
  });

export const stationStartPm = createServerFn({ method: "POST" })
  .inputValidator((d) => stationAuth.merge(startInput).parse(d))
  .handler(async ({ data }) => {
    const sb = await verifyStationMachine(data.stationId, data.pin, data.machineId);
    return doStart(sb, data.pmId, data.machineId, data.technicianNames);
  });

export const stationClosePm = createServerFn({ method: "POST" })
  .inputValidator((d) => stationAuth.merge(closeInput).parse(d))
  .handler(async ({ data }) => {
    const sb = await verifyStationMachine(data.stationId, data.pin, data.machineId);
    return doClose(sb, data.pmId, data.machineId, data.closureNotes);
  });
