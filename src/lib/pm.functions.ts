import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface PmWorkOrder {
  id: string;
  wo_id: number;
  title: string;
  description: string | null;
}
export interface PmSchedule {
  id: string;
  machine_id: number;
  planned_start: string;
  status: "planned" | "in_progress" | "done" | "cancelled";
  started_at: string | null;
  closed_at: string | null;
  technician_names: string[];
  notes: string | null;
  closure_notes: string | null;
  created_at: string;
  pm_work_orders: PmWorkOrder[];
  machines?: { name: string } | null;
}

const PM_SELECT = "*, pm_work_orders(id, wo_id, title, description), machines(name)";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getRoles(context: any): Promise<{ role: string; machine_id: number | null }[]> {
  const { data } = await context.supabase
    .from("user_roles")
    .select("role, machine_id")
    .eq("user_id", context.userId);
  return (data ?? []) as { role: string; machine_id: number | null }[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertAdmin(context: any) {
  const roles = await getRoles(context);
  if (!roles.some((r) => r.role === "admin")) throw new Error("Forbidden");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertCanOperate(context: any, machineId: number) {
  const roles = await getRoles(context);
  const ok = roles.some(
    (r) => r.role === "admin" || r.role === "technician" || (r.role === "machine" && r.machine_id === machineId),
  );
  if (!ok) throw new Error("Forbidden");
}

async function verifyStationMachine(stationId: string, pin: string, machineId: number) {
  const sb = await admin();
  const { data } = await sb.from("stations").select("pin").eq("id", stationId).maybeSingle();
  const stored = (data as { pin: string } | null)?.pin ?? "";
  if (!stored || stored.length !== pin.length) throw new Error("Wrong PIN");
  let m = 0;
  for (let i = 0; i < stored.length; i++) m |= stored.charCodeAt(i) ^ pin.charCodeAt(i);
  if (m !== 0) throw new Error("Wrong PIN");
  const { data: mach } = await sb.from("machines").select("station_id").eq("id", machineId).maybeSingle();
  if ((mach as { station_id: string | null } | null)?.station_id !== stationId) throw new Error("Forbidden");
}

/** The PM to show on a machine: in progress, or planned and already due. */
async function loadActivePm(machineId: number): Promise<PmSchedule | null> {
  const sb = await admin();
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

async function doStart(pmId: string, machineId: number, technicianNames: string[]) {
  const names = Array.from(new Set(technicianNames.map((n) => n.trim()).filter(Boolean))).slice(0, 3);
  if (names.length === 0) throw new Error("Select at least one technician.");
  const sb = await admin();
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
  return { ok: true as const };
}

async function doClose(pmId: string, machineId: number, closureNotes: string | null | undefined) {
  const sb = await admin();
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
  return { ok: true as const };
}

// ---------- Admin ----------

export const listPmsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { data, error } = await sb
      .from("pm_schedules")
      .select(PM_SELECT)
      .order("planned_start", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as PmSchedule[];
  });

export const lookupMaintainxWo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ woId: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    try {
      const { fetchMaintainxWorkOrder } = await import("./maintainx.server");
      const r = await fetchMaintainxWorkOrder(data.woId);
      if (!r.ok) return { ok: false as const, error: r.error };
      return { ok: true as const, title: r.wo.title, description: r.wo.description };
    } catch {
      return { ok: false as const, error: "MaintainX unreachable." };
    }
  });

const woSchema = z.object({
  wo_id: z.number().int().positive(),
  title: z.string().trim().max(300),
  description: z.string().max(5000).nullable().optional(),
});
const pmInput = z.object({
  id: z.string().uuid().optional(),
  machineId: z.number().int().positive(),
  plannedStart: z.string().min(1),
  notes: z.string().max(2000).nullable().optional(),
  workOrders: z.array(woSchema).min(1).max(30),
});

export const savePm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => pmInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const row = {
      machine_id: data.machineId,
      planned_start: new Date(data.plannedStart).toISOString(),
      notes: data.notes?.trim() || null,
    };
    let pmId = data.id;
    if (pmId) {
      const { data: cur } = await sb.from("pm_schedules").select("status").eq("id", pmId).maybeSingle();
      if ((cur as { status: string } | null)?.status !== "planned") throw new Error("Only planned PMs can be edited.");
      const { error } = await sb.from("pm_schedules").update(row as never).eq("id", pmId);
      if (error) throw new Error(error.message);
      await sb.from("pm_work_orders").delete().eq("pm_id", pmId);
    } else {
      const { data: ins, error } = await sb
        .from("pm_schedules")
        .insert({ ...row, created_by: context.userId } as never)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      pmId = (ins as { id: string }).id;
    }
    const { error: we } = await sb.from("pm_work_orders").insert(
      data.workOrders.map((w) => ({
        pm_id: pmId,
        wo_id: w.wo_id,
        title: w.title || `WO #${w.wo_id}`,
        description: w.description?.trim() || null,
      })) as never,
    );
    if (we) throw new Error(we.message);
    return { ok: true as const, id: pmId };
  });

export const cancelPm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { data: cur } = await sb.from("pm_schedules").select("status, machine_id").eq("id", data.id).maybeSingle();
    const c = cur as { status: string; machine_id: number } | null;
    if (!c || (c.status !== "planned" && c.status !== "in_progress")) throw new Error("PM cannot be cancelled.");
    await sb.from("pm_schedules").update({ status: "cancelled" } as never).eq("id", data.id);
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
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data }) => loadActivePm(data.machineId));

export const getMachinePmHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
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
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => startInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertCanOperate(context, data.machineId);
    return doStart(data.pmId, data.machineId, data.technicianNames);
  });

export const closePm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => closeInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertCanOperate(context, data.machineId);
    return doClose(data.pmId, data.machineId, data.closureNotes);
  });

// ---------- Station (PIN) ----------

const stationAuth = z.object({ stationId: z.string().uuid(), pin: z.string().min(1).max(20) });

export const stationGetMachinePm = createServerFn({ method: "POST" })
  .inputValidator((d) => stationAuth.extend({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data }) => {
    await verifyStationMachine(data.stationId, data.pin, data.machineId);
    return loadActivePm(data.machineId);
  });

export const stationStartPm = createServerFn({ method: "POST" })
  .inputValidator((d) => stationAuth.merge(startInput).parse(d))
  .handler(async ({ data }) => {
    await verifyStationMachine(data.stationId, data.pin, data.machineId);
    return doStart(data.pmId, data.machineId, data.technicianNames);
  });

export const stationClosePm = createServerFn({ method: "POST" })
  .inputValidator((d) => stationAuth.merge(closeInput).parse(d))
  .handler(async ({ data }) => {
    await verifyStationMachine(data.stationId, data.pin, data.machineId);
    return doClose(data.pmId, data.machineId, data.closureNotes);
  });
