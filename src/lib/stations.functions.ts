import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertAdmin(context: any) {
  const { data } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .eq("role", "admin");
  if (!data || data.length === 0) throw new Error("Forbidden");
}

async function verifyStationPin(stationId: string, pin: string): Promise<void> {
  const sb = await admin();
  const { data, error } = await sb.from("stations").select("pin").eq("id", stationId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Station not found");
  const stored = (data as { pin: string }).pin ?? "";
  if (stored.length !== pin.length) throw new Error("Wrong PIN");
  let m = 0;
  for (let i = 0; i < stored.length; i++) m |= stored.charCodeAt(i) ^ pin.charCodeAt(i);
  if (m !== 0) throw new Error("Wrong PIN");
}

// ---------- Public ----------

export const listStationsPublic = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await admin();
  const { data, error } = await sb.from("stations").select("id, code, name").order("code");
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; code: string; name: string }[];
});

export const getStationByCode = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ code: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await admin();
    const { data: row, error } = await sb
      .from("stations")
      .select("id, code, name")
      .eq("code", data.code)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return row as { id: string; code: string; name: string } | null;
  });

export const verifyStationPinFn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ stationId: z.string().uuid(), pin: z.string().min(1).max(20) }).parse(d))
  .handler(async ({ data }) => {
    try {
      await verifyStationPin(data.stationId, data.pin);
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  });

export const listStationMachines = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ stationId: z.string().uuid(), pin: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    await verifyStationPin(data.stationId, data.pin);
    const sb = await admin();
    const { data: rows, error } = await sb
      .from("machines")
      .select("*")
      .eq("station_id", data.stationId)
      .order("name");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listStationTechnicians = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ stationId: z.string().uuid(), pin: z.string().min(1) }).parse(d))
  .handler(async ({ data }) => {
    await verifyStationPin(data.stationId, data.pin);
    const sb = await admin();
    const { data: rows, error } = await sb
      .from("technicians")
      .select("id, name, initials, color")
      .eq("active", true)
      .order("name");
    if (error) throw new Error(error.message);
    return (rows ?? []) as { id: string; name: string; initials: string; color: string }[];
  });

// ---------- Station-scoped mutations (PIN-authenticated) ----------

export const stationDeclareBreakdown = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      stationId: z.string().uuid(),
      pin: z.string().min(1),
      machineId: z.number().int(),
      area: z.string().max(200).nullable().optional(),
      symptom: z.string().max(200).nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    await verifyStationPin(data.stationId, data.pin);
    const sb = await admin();
    const now = new Date().toISOString();
    const { data: updated, error } = await sb
      .from("machines")
      .update({
        status: "down",
        breakdown_started_at: now,
        acknowledged_at: null,
        technician_names: [],
        reported_area: data.area ?? null,
        reported_symptom: data.symptom ?? null,
        updated_at: now,
      })
      .eq("id", data.machineId)
      .eq("station_id", data.stationId)
      .eq("status", "running")
      .select();
    if (error) throw new Error(error.message);
    if (!updated || updated.length === 0) throw new Error("Machine is not running or does not belong to this station.");
    const { notifyTechnicianMachineDownInternal } = await import("./tech-notify.functions");
    const { notifyAdminsMachineDownInternal } = await import("./push.functions");
    const results = await Promise.allSettled([
      notifyTechnicianMachineDownInternal({ machineId: data.machineId }),
      notifyAdminsMachineDownInternal({ machineId: data.machineId }),
    ]);
    results.forEach((r) => { if (r.status === "rejected") console.warn("Station push failed", r.reason); });
    return { ok: true };
  });

export const stationAcknowledge = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      stationId: z.string().uuid(),
      pin: z.string().min(1),
      machineId: z.number().int(),
      technicianNames: z.array(z.string().min(1)).min(1).max(3),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    await verifyStationPin(data.stationId, data.pin);
    const sb = await admin();
    const now = new Date().toISOString();
    const names = Array.from(new Set(data.technicianNames.map((n) => n.trim()).filter(Boolean))).slice(0, 3);
    const { data: updated, error } = await sb
      .from("machines")
      .update({ status: "under_repair", acknowledged_at: now, technician_names: names, updated_at: now })
      .eq("id", data.machineId)
      .eq("station_id", data.stationId)
      .eq("status", "down")
      .select();
    if (error) throw new Error(error.message);
    if (!updated || updated.length === 0) throw new Error("Machine is not down.");
    return { ok: true };
  });

export const stationCloseRepair = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({
      stationId: z.string().uuid(),
      pin: z.string().min(1),
      machineId: z.number().int(),
      description: z.string().min(1).max(500),
      machineArea: z.string().max(200).nullable().optional(),
      problemType: z.string().max(200).nullable().optional(),
      closureNotes: z.string().max(500).nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data }) => {
    await verifyStationPin(data.stationId, data.pin);
    const sb = await admin();
    const { data: current, error: fetchErr } = await sb
      .from("machines")
      .select("*")
      .eq("id", data.machineId)
      .eq("station_id", data.stationId)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!current || (current as { status: string }).status !== "under_repair") {
      throw new Error("Machine is not under repair.");
    }
    const c = current as {
      breakdown_started_at: string | null;
      acknowledged_at: string | null;
      technician_names: string[];
      reported_area: string | null;
      reported_symptom: string | null;
    };
    if (!c.breakdown_started_at || !c.acknowledged_at || !c.technician_names?.length) {
      throw new Error("Repair data incomplete.");
    }
    const now = new Date().toISOString();
    const downtime = Math.max(0, Math.round((new Date(now).getTime() - new Date(c.breakdown_started_at).getTime()) / 60000));
    const { data: hist, error: histErr } = await sb.from("repair_history").insert({
      machine_id: data.machineId,
      breakdown_at: c.breakdown_started_at,
      acknowledged_at: c.acknowledged_at,
      closed_at: now,
      technician_names: c.technician_names,
      repair_description: data.description.trim().slice(0, 500),
      total_downtime_minutes: downtime,
      machine_area: data.machineArea?.trim() || null,
      problem_type: data.problemType?.trim() || null,
      closure_notes: data.closureNotes?.trim() || null,
      reported_area: c.reported_area,
      reported_symptom: c.reported_symptom,
    }).select("id").single();
    if (histErr) throw new Error(histErr.message);
    const { error: updErr } = await sb
      .from("machines")
      .update({
        status: "running",
        breakdown_started_at: null,
        acknowledged_at: null,
        technician_names: [],
        reported_area: null,
        reported_symptom: null,
        assigned_technician_ids: [],
        assigned_at: null,
        updated_at: now,
      })
      .eq("id", data.machineId);
    if (updErr) throw new Error(updErr.message);

    // MaintainX work order (same as machine close flow) — best effort.
    let workOrderId: number | null = null;
    let maintainxError: string | null = null;
    try {
      const { data: mrow } = await sb.from("machines").select("name").eq("id", data.machineId).maybeSingle();
      const bits: string[] = [];
      if (c.reported_area) bits.push(`area "${c.reported_area}"`);
      if (c.reported_symptom) bits.push(`symptom "${c.reported_symptom}"`);
      const desc = (bits.length ? `Operator reported: ${bits.join(", ")}.\n\n` : "") + data.description.trim();
      const { createAndCloseMaintainxWorkOrder } = await import("./maintainx.server");
      const res = await createAndCloseMaintainxWorkOrder({
        machineId: data.machineId,
        machineName: (mrow as { name: string } | null)?.name ?? `Machine ${data.machineId}`,
        problemType: data.problemType?.trim() || undefined,
        machineArea: data.machineArea?.trim() || undefined,
        technicians: c.technician_names,
        repairDescription: desc,
        closureNotes: data.closureNotes?.trim() || undefined,
        breakdownAt: c.breakdown_started_at,
        acknowledgedAt: c.acknowledged_at,
        closedAt: now,
        downtimeMinutes: downtime,
      });
      if (res.ok) {
        workOrderId = res.workOrderId;
        await sb.from("repair_history").update({ maintainx_work_order_id: workOrderId }).eq("id", (hist as { id: string }).id);
      } else maintainxError = res.error;
    } catch (e) {
      maintainxError = e instanceof Error ? e.message : String(e);
    }
    if (maintainxError) console.error("[station maintainx]", maintainxError);
    return { ok: true, workOrderId, maintainxError };
  });

// ---------- Admin ----------

export const listStationsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { data, error } = await sb
      .from("stations")
      .select("id, code, name, pin, created_at")
      .order("code");
    if (error) throw new Error(error.message);
    return (data ?? []) as { id: string; code: string; name: string; pin: string; created_at: string }[];
  });

export const createStation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      code: z.string().min(1).max(50),
      name: z.string().min(1).max(200),
      pin: z.string().regex(/^[0-9]{4,6}$/, "PIN must be 4-6 digits"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { data: row, error } = await sb
      .from("stations")
      .insert({ code: data.code.trim(), name: data.name.trim(), pin: data.pin })
      .select("id, code, name, pin")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateStation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      id: z.string().uuid(),
      code: z.string().min(1).max(50).optional(),
      name: z.string().min(1).max(200).optional(),
      pin: z.string().regex(/^[0-9]{4,6}$/).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const patch: { code?: string; name?: string; pin?: string } = {};
    if (data.code) patch.code = data.code.trim();
    if (data.name) patch.name = data.name.trim();
    if (data.pin) patch.pin = data.pin;
    const { error } = await sb.from("stations").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteStation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { error } = await sb.from("stations").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const createMachineAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      name: z.string().min(1).max(200),
      category: z.string().min(1).max(50),
      machineType: z.string().max(100).nullable().optional(),
      stationId: z.string().uuid().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { data: row, error } = await sb
      .from("machines")
      .insert({
        name: data.name.trim(),
        category: data.category,
        machine_type: data.machineType?.trim() || null,
        station_id: data.stationId ?? null,
        status: "running",
      })
      .select("id, name, category, station_id, machine_type")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const assignMachineStation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      machineId: z.number().int(),
      stationId: z.string().uuid().nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { error } = await sb.from("machines").update({ station_id: data.stationId }).eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMachineAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ machineId: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { error } = await sb.from("machines").delete().eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listAllMachinesAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const sb = await admin();
    const { data, error } = await sb
      .from("machines")
      .select("id, name, category, station_id, machine_type, status")
      .order("name");
    if (error) throw new Error(error.message);
    return (data ?? []) as {
      id: number;
      name: string;
      category: string;
      station_id: string | null;
      machine_type: string | null;
      status: string;
    }[];
  });
