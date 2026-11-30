import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin, isAdmin, technicianIdOf } from "./org-middleware";
import type { OrgDb } from "./tenant.server";

// Public — anyone can read the public VAPID key (needed for subscribe).
export const getVapidPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  return { publicKey: process.env.VAPID_PUBLIC_KEY ?? null };
});

const SubscriptionInput = z.object({
  endpoint: z.string().url(),
  p256dh: z.string().min(1),
  auth: z.string().min(1),
  userAgent: z.string().optional().nullable(),
});

type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };

/** A browser endpoint is registered once; re-registering moves it to the new owner. */
async function upsertSubscription(
  db: OrgDb,
  owner: { technician_id: string | null; user_id: string | null },
  data: z.infer<typeof SubscriptionInput>,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The same browser may have been registered by another account (possibly in
  // another organization) before; drop that registration first.
  await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", data.endpoint);
  const { error } = await db.from("push_subscriptions").insert({
    ...owner,
    endpoint: data.endpoint,
    p256dh: data.p256dh,
    auth: data.auth,
    user_agent: data.userAgent ?? null,
  });
  if (error) throw error;
}

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => SubscriptionInput.parse(input))
  .handler(async ({ data, context }) => {
    const technicianId = technicianIdOf(context);
    if (!technicianId) throw new Error("Only technicians can subscribe to push notifications.");
    await upsertSubscription(context.db, { technician_id: technicianId, user_id: null }, data);
    return { ok: true as const };
  });

export const deletePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => z.object({ endpoint: z.string().url() }).parse(input))
  .handler(async ({ data, context }) => {
    const technicianId = technicianIdOf(context);
    if (!technicianId) return { ok: true as const };
    await context.db
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint)
      .eq("technician_id", technicianId);
    return { ok: true as const };
  });

const SendInput = z.object({
  technicianIds: z.array(z.string().uuid()).min(1),
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(400),
  url: z.string().optional(),
  tag: z.string().optional(),
});

// Sends push to one or more technicians of the caller's organization. Admin only.
export const sendPushToTechnicians = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => SendInput.parse(input))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { loadVapid, sendToSubs } = await import("./push.server");
    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, sent: 0, failed: 0, error: "VAPID keys missing" };

    const { data: subs, error: subErr } = await context.db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("technician_id", data.technicianIds);
    if (subErr) throw subErr;

    return await sendToSubs({
      subs: (subs ?? []) as SubRow[],
      ...vapid,
      title: data.title,
      body: data.body,
      url: data.url || "/me",
      tag: data.tag,
      requireInteraction: true,
    });
  });

// Technician self-test: sends a test push to all of THEIR own devices.
export const sendTestPushToSelf = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    const technicianId = technicianIdOf(context);
    if (!technicianId) throw new Error("Only technicians can send a self-test push.");
    const { loadVapid, sendToSubs } = await import("./push.server");
    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, error: "VAPID keys missing on server", total: 0, sent: 0, failed: 0, results: [] };

    const { data: subs } = await context.db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("technician_id", technicianId);
    const list = (subs ?? []) as SubRow[];
    if (list.length === 0) {
      return { ok: false as const, error: "No subscribed devices found for this technician.", total: 0, sent: 0, failed: 0, results: [] };
    }
    const ts = new Date().toLocaleTimeString();
    return await sendToSubs({
      subs: list,
      ...vapid,
      title: "🔔 Test notification",
      body: `Sent at ${ts} · close the app & retry if you only see it open`,
      url: "/me",
      tag: "self-test",
      requireInteraction: true,
    });
  });

// Returns how many push devices are currently registered for the calling technician.
export const myPushDeviceCount = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    const technicianId = technicianIdOf(context);
    if (!technicianId) return { count: 0 };
    const { count } = await context.db
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("technician_id", technicianId);
    return { count: count ?? 0 };
  });

// =========================
// Admin push subscriptions
// =========================

export const saveAdminPushSubscription = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => SubscriptionInput.parse(input))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await upsertSubscription(context.db, { technician_id: null, user_id: context.userId }, data);
    return { ok: true as const };
  });

export const deleteAdminPushSubscription = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => z.object({ endpoint: z.string().url() }).parse(input))
  .handler(async ({ data, context }) => {
    if (!isAdmin(context)) return { ok: true as const };
    await context.db
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint)
      .eq("user_id", context.userId);
    return { ok: true as const };
  });

export const getAdminNotificationPrefs = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { data } = await context.db
      .from("admin_notification_prefs")
      .select("notify_machine_down")
      .eq("user_id", context.userId)
      .maybeSingle();
    return {
      notify_machine_down:
        (data as { notify_machine_down: boolean } | null)?.notify_machine_down ?? false,
    };
  });

export const setAdminNotificationPrefs = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => z.object({ notify_machine_down: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db
      .from("admin_notification_prefs")
      .upsert(
        { user_id: context.userId, notify_machine_down: data.notify_machine_down },
        { onConflict: "user_id" },
      );
    if (error) throw error;
    return { ok: true as const, notify_machine_down: data.notify_machine_down };
  });

/** Push to the organization's opted-in admins when a machine goes DOWN. */
export async function notifyAdminsMachineDownInternal(db: OrgDb, data: { machineId: number }) {
  const { data: machine, error: mErr } = await db
    .from("machines")
    .select("id, name, status, breakdown_started_at, reported_area, reported_symptom")
    .eq("id", data.machineId)
    .maybeSingle();
  if (mErr) throw mErr;
  if (!machine || (machine as { status: string }).status !== "down") {
    return { ok: false as const, reason: "not_down" };
  }

  const { data: prefs } = await db
    .from("admin_notification_prefs")
    .select("user_id")
    .eq("notify_machine_down", true);
  const adminUserIds = ((prefs ?? []) as { user_id: string }[]).map((p) => p.user_id);
  if (adminUserIds.length === 0) return { ok: true as const, sent: 0, failed: 0, total: 0 };

  const { data: subs } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", adminUserIds);
  const list = (subs ?? []) as SubRow[];
  if (list.length === 0) return { ok: true as const, sent: 0, failed: 0, total: 0 };

  const { loadVapid, sendToSubs } = await import("./push.server");
  const vapid = await loadVapid();
  if (!vapid) return { ok: false as const, error: "VAPID keys missing" };

  const m = machine as {
    id: number;
    name: string;
    breakdown_started_at: string | null;
    reported_area: string | null;
    reported_symptom: string | null;
  };
  const { getOrganization } = await import("./tenant.server");
  const { timezone } = await getOrganization(db.orgId);
  const time = new Date(m.breakdown_started_at ?? Date.now()).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  });
  const parts = [`at ${time}`];
  if (m.reported_area) parts.push(m.reported_area);
  if (m.reported_symptom) parts.push(m.reported_symptom);
  return await sendToSubs({
    subs: list,
    ...vapid,
    title: `🚨 ${m.name} DOWN`,
    body: parts.join(" · "),
    url: `/machine/${m.id}`,
    tag: `machine-down-${m.id}`,
    requireInteraction: true,
  });
}

export const notifyAdminsMachineDown = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => z.object({ machineId: z.number().int().positive() }).parse(input))
  .handler(async ({ data, context }) => notifyAdminsMachineDownInternal(context.db, data));

export const sendAdminTestPush = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { loadVapid, sendToSubs } = await import("./push.server");
    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, error: "VAPID keys missing", total: 0, sent: 0, failed: 0, results: [] };
    const { data: subs } = await context.db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", context.userId);
    const list = (subs ?? []) as SubRow[];
    if (list.length === 0) {
      return { ok: false as const, error: "No subscribed devices found.", total: 0, sent: 0, failed: 0, results: [] };
    }
    const ts = new Date().toLocaleTimeString();
    return await sendToSubs({
      subs: list,
      ...vapid,
      title: "🔔 Admin test notification",
      body: `Sent at ${ts}`,
      url: "/settings",
      tag: "admin-self-test",
      requireInteraction: true,
    });
  });
