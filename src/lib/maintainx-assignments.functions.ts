import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type MaintainxAssignmentStatus = "assigned" | "in_progress" | "done" | "cancelled";

export type MaintainxAssignmentRow = {
  id: string;
  wo_id: number;
  wo_title_snapshot: string;
  technician_id: string;
  assigned_by: string | null;
  assigned_at: string;
  status: MaintainxAssignmentStatus;
  acknowledged_at: string | null;
  done_at: string | null;
  closure_notes: string | null;
  created_at: string;
  updated_at: string;
};

async function assertAdmin(context: { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw error;
  if (!data) throw new Error("Forbidden");
}

async function getMyTechnicianId(context: { supabase: import("@supabase/supabase-js").SupabaseClient; userId: string }) {
  const { data } = await context.supabase
    .from("user_roles")
    .select("technician_id")
    .eq("user_id", context.userId)
    .eq("role", "technician")
    .maybeSingle();
  return (data as { technician_id: string } | null)?.technician_id ?? null;
}

// ---------- Admin: lookup a WO on MaintainX (no DB write) ----------

export const fetchMaintainxWO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ woId: z.number().int().positive() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { fetchMaintainxWorkOrder } = await import("./maintainx.server");
    return await fetchMaintainxWorkOrder(data.woId);
  });

// ---------- Admin: assign a WO to a single technician + push ----------

const AssignInput = z.object({
  woId: z.number().int().positive(),
  woTitle: z.string().max(300).default(""),
  technicianId: z.string().uuid(),
});

export const assignMaintainxWO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => AssignInput.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Block duplicates: same WO + same tech, not done/cancelled
    const { data: existing } = await supabaseAdmin
      .from("maintainx_assignments")
      .select("id, status")
      .eq("wo_id", data.woId)
      .eq("technician_id", data.technicianId)
      .in("status", ["assigned", "in_progress"])
      .maybeSingle();
    if (existing) {
      return { ok: false as const, error: "Already assigned to this technician and still open." };
    }

    const { data: inserted, error } = await supabaseAdmin
      .from("maintainx_assignments")
      .insert({
        wo_id: data.woId,
        wo_title_snapshot: data.woTitle,
        technician_id: data.technicianId,
        assigned_by: context.userId,
      })
      .select("id")
      .single();
    if (error) throw error;

    // Best-effort push
    let pushed = false;
    let pushError: string | null = null;
    try {
      const { sendPushToTechnicians } = await import("./push.functions");
      const res = await sendPushToTechnicians({
        data: {
          technicianIds: [data.technicianId],
          title: `🛠️ New MaintainX WO #${data.woId}`,
          body: data.woTitle ? data.woTitle.slice(0, 180) : "Tap to view details and acknowledge.",
          url: "/me",
          tag: `mx-wo-${data.woId}`,
        },
      });
      pushed = res.ok && res.sent > 0;
      if (!pushed && "error" in res && res.error) pushError = res.error;
    } catch (e) {
      pushError = e instanceof Error ? e.message : String(e);
    }

    return { ok: true as const, id: (inserted as { id: string }).id, pushed, pushError };
  });

// ---------- Tech: list my open MaintainX assignments ----------

export const myMaintainxAssignments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const technicianId = await getMyTechnicianId(context);
    if (!technicianId) return { items: [] as MaintainxAssignmentRow[] };
    const { data, error } = await context.supabase
      .from("maintainx_assignments")
      .select("*")
      .eq("technician_id", technicianId)
      .in("status", ["assigned", "in_progress"])
      .order("assigned_at", { ascending: false });
    if (error) throw error;
    return { items: (data ?? []) as MaintainxAssignmentRow[] };
  });

// ---------- Admin: list recent assignments (for admin page) ----------

export const recentMaintainxAssignments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("maintainx_assignments")
      .select("*")
      .order("assigned_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return { items: (data ?? []) as MaintainxAssignmentRow[] };
  });

// ---------- Tech: acknowledge (assigned -> in_progress) + MaintainX IN_PROGRESS ----------

export const ackMaintainxWO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assignmentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const technicianId = await getMyTechnicianId(context);
    if (!technicianId) throw new Error("Not a technician.");

    const { data: row, error: rErr } = await context.supabase
      .from("maintainx_assignments")
      .select("id, wo_id, status, technician_id")
      .eq("id", data.assignmentId)
      .maybeSingle();
    if (rErr) throw rErr;
    const a = row as { id: string; wo_id: number; status: MaintainxAssignmentStatus; technician_id: string } | null;
    if (!a || a.technician_id !== technicianId) throw new Error("Not found.");
    if (a.status !== "assigned") return { ok: true as const, alreadyAcked: true };

    const { setMaintainxWorkOrderStatus } = await import("./maintainx.server");
    const mx = await setMaintainxWorkOrderStatus(a.wo_id, "IN_PROGRESS");
    if (!mx.ok) {
      return { ok: false as const, error: mx.error };
    }

    const { error: uErr } = await context.supabase
      .from("maintainx_assignments")
      .update({ status: "in_progress", acknowledged_at: new Date().toISOString() })
      .eq("id", a.id);
    if (uErr) throw uErr;
    return { ok: true as const, alreadyAcked: false };
  });

// ---------- Tech: close (in_progress -> done) + MaintainX DONE ----------

const CloseInput = z.object({
  assignmentId: z.string().uuid(),
  notes: z.string().trim().min(3, "Add a short closure note.").max(2000),
});

export const closeMaintainxWO = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => CloseInput.parse(input))
  .handler(async ({ data, context }) => {
    const technicianId = await getMyTechnicianId(context);
    if (!technicianId) throw new Error("Not a technician.");

    const { data: row, error: rErr } = await context.supabase
      .from("maintainx_assignments")
      .select("id, wo_id, status, technician_id")
      .eq("id", data.assignmentId)
      .maybeSingle();
    if (rErr) throw rErr;
    const a = row as { id: string; wo_id: number; status: MaintainxAssignmentStatus; technician_id: string } | null;
    if (!a || a.technician_id !== technicianId) throw new Error("Not found.");
    if (a.status === "done") return { ok: true as const, alreadyDone: true };

    const { setMaintainxWorkOrderStatus } = await import("./maintainx.server");
    const mx = await setMaintainxWorkOrderStatus(a.wo_id, "DONE");
    if (!mx.ok) {
      return { ok: false as const, error: mx.error };
    }

    const { error: uErr } = await context.supabase
      .from("maintainx_assignments")
      .update({ status: "done", done_at: new Date().toISOString(), closure_notes: data.notes })
      .eq("id", a.id);
    if (uErr) throw uErr;
    return { ok: true as const, alreadyDone: false };
  });

// ---------- Admin: cancel (no MaintainX side effect) ----------

export const cancelMaintainxAssignment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assignmentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("maintainx_assignments")
      .update({ status: "cancelled" })
      .eq("id", data.assignmentId);
    if (error) throw error;
    return { ok: true as const };
  });

// ---------- Tech: fetch live WO details (proxy, no DB write) ----------

export const fetchMaintainxWODetailsForTech = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ assignmentId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const technicianId = await getMyTechnicianId(context);
    if (!technicianId) throw new Error("Not a technician.");
    const { data: row } = await context.supabase
      .from("maintainx_assignments")
      .select("wo_id, technician_id")
      .eq("id", data.assignmentId)
      .maybeSingle();
    const a = row as { wo_id: number; technician_id: string } | null;
    if (!a || a.technician_id !== technicianId) throw new Error("Not found.");
    const { fetchMaintainxWorkOrder } = await import("./maintainx.server");
    return await fetchMaintainxWorkOrder(a.wo_id);
  });
