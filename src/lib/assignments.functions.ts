import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin } from "./org-middleware";

const AssignInput = z.object({
  machineId: z.number().int(),
  technicianIds: z.array(z.string().uuid()),
});

/** Admin assigns (or re-assigns / clears) technicians to a breakdown. Pushes a notification. */
export const assignTechniciansToMachine = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => AssignInput.parse(input))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const db = context.db;

    // Load machine
    const { data: machine, error: mErr } = await db
      .from("machines")
      .select("id, name, status, reported_area, reported_symptom")
      .eq("id", data.machineId)
      .maybeSingle();
    if (mErr) throw mErr;
    if (!machine) throw new Error("Machine not found");

    // assigned_technician_ids is an array, so no foreign key protects it:
    // only accept technicians of this organization.
    if (data.technicianIds.length > 0) {
      const { data: techs } = await db.from("technicians").select("id").in("id", data.technicianIds);
      if ((techs ?? []).length !== new Set(data.technicianIds).size) throw new Error("Unknown technician");
    }

    const { error: updErr } = await db
      .from("machines")
      .update({
        assigned_technician_ids: data.technicianIds,
        assigned_at: data.technicianIds.length > 0 ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.machineId);
    if (updErr) throw updErr;

    // Push notify each assigned technician (skip when clearing)
    if (data.technicianIds.length > 0) {
      const { loadVapid, sendToSubs } = await import("./push.server");
      const vapid = await loadVapid();
      const { data: subs } = await db
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .in("technician_id", data.technicianIds);
      if (!vapid) {
        console.error("[push/assign] VAPID keys missing");
      } else if (subs && subs.length > 0) {
        const m = machine as { name: string; reported_area: string | null; reported_symptom: string | null };
        const bodyParts: string[] = [];
        if (m.reported_area) bodyParts.push(m.reported_area);
        if (m.reported_symptom) bodyParts.push(m.reported_symptom);
        await sendToSubs({
          subs: subs as { id: string; endpoint: string; p256dh: string; auth: string }[],
          ...vapid,
          title: `🔧 Assigned: ${m.name}`,
          body: bodyParts.length ? bodyParts.join(" · ") : "New breakdown assigned to you. Tap to acknowledge.",
          url: "/me",
          tag: `assign-${data.machineId}`,
          requireInteraction: true,
        });
      }
    }

    return { ok: true as const, notified: data.technicianIds.length };
  });
