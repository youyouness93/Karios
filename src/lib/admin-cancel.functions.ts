import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const CancelInput = z.object({
  machineId: z.number().int(),
  comment: z.string().trim().min(3).max(300),
});

/** Admin cancels a DOWN alert (false alarm / testing) without going through ack/repair.
 * Writes a dedicated cancelled row in repair_history for audit, and resets the machine to RUNNING.
 */
export const cancelBreakdown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => CancelInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleErr } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleErr) throw roleErr;
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: machine, error: mErr } = await supabaseAdmin
      .from("machines")
      .select("id, status, breakdown_started_at, reported_area, reported_symptom")
      .eq("id", data.machineId)
      .maybeSingle();
    if (mErr) throw mErr;
    if (!machine) throw new Error("Machine not found");
    if (machine.status !== "down") throw new Error("Machine is not in DOWN state.");

    // Resolve admin display label
    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const adminLabel =
      (userRes?.user?.user_metadata as { name?: string } | null)?.name ??
      userRes?.user?.email ??
      context.userId;

    const now = new Date().toISOString();
    const startedAt = machine.breakdown_started_at ?? now;

    const { error: histErr } = await supabaseAdmin
      .from("repair_history")
      .insert({
        machine_id: data.machineId,
        breakdown_at: startedAt,
        acknowledged_at: now,
        closed_at: now,
        technician_names: [],
        repair_description: `[CANCELLED BY ADMIN] ${data.comment}`.slice(0, 500),
        total_downtime_minutes: 0,
        machine_area: null,
        problem_type: "False Alarm",
        closure_notes: null,
        reported_area: machine.reported_area ?? null,
        reported_symptom: machine.reported_symptom ?? null,
        cancelled: true,
        cancelled_by: adminLabel,
      } as never);
    if (histErr) throw histErr;

    const { error: updErr, data: updated } = await supabaseAdmin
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
      .eq("id", data.machineId)
      .eq("status", "down")
      .select();
    if (updErr) throw updErr;
    if (!updated || updated.length === 0) throw new Error("Machine state changed during cancel.");

    return { ok: true as const, cancelledBy: adminLabel };
  });
