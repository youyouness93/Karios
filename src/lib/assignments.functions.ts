import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AssignInput = z.object({
  machineId: z.number().int(),
  technicianIds: z.array(z.string().uuid()),
});

/** Admin assigns (or re-assigns / clears) technicians to a breakdown. Pushes a notification. */
export const assignTechniciansToMachine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => AssignInput.parse(input))
  .handler(async ({ data, context }) => {
    // Verify admin
    const { data: isAdmin, error: roleErr } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleErr) throw roleErr;
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Load machine
    const { data: machine, error: mErr } = await supabaseAdmin
      .from("machines")
      .select("id, name, status, reported_area, reported_symptom")
      .eq("id", data.machineId)
      .maybeSingle();
    if (mErr) throw mErr;
    if (!machine) throw new Error("Machine not found");

    const { error: updErr } = await supabaseAdmin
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
      const { data: subs } = await supabaseAdmin
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth, technician_id")
        .in("technician_id", data.technicianIds);

      if (subs && subs.length > 0) {
        const { data: settings } = await supabaseAdmin
          .from("app_settings")
          .select("key, value")
          .in("key", ["vapid_public_key", "vapid_private_key", "vapid_subject"]);
        const settingsMap = new Map<string, string>();
        for (const r of (settings ?? []) as { key: string; value: string | null }[]) {
          if (r.value) settingsMap.set(r.key, r.value);
        }
        const publicKey = settingsMap.get("vapid_public_key");
        const privateKey = settingsMap.get("vapid_private_key");
        const rawSubject = settingsMap.get("vapid_subject") ?? "";
        const subject =
          rawSubject.startsWith("mailto:") || rawSubject.startsWith("https://")
            ? rawSubject
            : rawSubject.includes("@")
              ? `mailto:${rawSubject}`
              : "mailto:admin@msrb.app";

        if (publicKey && privateKey) {
          const { buildPushPayload } = await import("@block65/webcrypto-web-push");

          const m = machine as { name: string; reported_area: string | null; reported_symptom: string | null };
          const bodyParts: string[] = [];
          if (m.reported_area) bodyParts.push(m.reported_area);
          if (m.reported_symptom) bodyParts.push(m.reported_symptom);
          const message = {
            data: {
              title: `🔧 Assigned: ${m.name}`,
              body: bodyParts.length ? bodyParts.join(" · ") : "New breakdown assigned to you. Tap to acknowledge.",
              url: "/me",
              tag: `assign-${data.machineId}`,
              requireInteraction: true,
            },
            options: { ttl: 60 * 60 * 24, urgency: "high" as const },
          };

          const toDelete: string[] = [];
          let sent = 0;
          let failed = 0;
          await Promise.all(
            subs.map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
              const host = (() => {
                try { return new URL(s.endpoint).host; } catch { return "?"; }
              })();
              try {
                const payload = await buildPushPayload(
                  message,
                  { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } },
                  { subject, publicKey, privateKey },
                );
                const res = await fetch(s.endpoint, {
                  method: payload.method,
                  headers: payload.headers,
                  body: payload.body as unknown as BodyInit,
                });
                if (res.status >= 200 && res.status < 300) {
                  sent++;
                } else {
                  failed++;
                  const txt = await res.text().catch(() => "");
                  console.error(`[push/assign] ${host} → ${res.status} ${res.statusText} ${txt.slice(0, 200)}`);
                  if (res.status === 404 || res.status === 410) toDelete.push(s.endpoint);
                }
              } catch (err: unknown) {
                failed++;
                console.error(`[push/assign] ${host} → exception`, err);
              }
            }),
          );
          console.log(`[push/assign] machine=${data.machineId} sent=${sent} failed=${failed} total=${subs.length}`);
          if (toDelete.length > 0) {
            await supabaseAdmin.from("push_subscriptions").delete().in("endpoint", toDelete);
          }
        } else {
          console.error("[push/assign] VAPID keys missing in app_settings");
        }


      }
    }

    return { ok: true as const, notified: data.technicianIds.length };
  });
