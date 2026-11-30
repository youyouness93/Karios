import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Public — anyone can read the public VAPID key (needed for subscribe).
export const getVapidPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "vapid_public_key")
    .maybeSingle();
  if (error) throw error;
  return { publicKey: (data?.value as string) ?? null };
});

const SubscriptionInput = z.object({
  endpoint: z.string().url(),
  p256dh: z.string().min(1),
  auth: z.string().min(1),
  userAgent: z.string().optional().nullable(),
});

type MinimalSupabase = {
  rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" | "moderator" | "user" | "machine" | "technician" }) => Promise<{ data: boolean | null; error: unknown }>;
};

async function isAdmin(supabase: unknown, userId: string): Promise<boolean> {
  const s = supabase as MinimalSupabase;
  const { data, error } = await s.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw error;
  return !!data;
}

export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => SubscriptionInput.parse(input))
  .handler(async ({ data, context }) => {
    // Resolve current technician id via security-definer fn for the user.
    const { data: techRow, error: tErr } = await context.supabase
      .from("user_roles")
      .select("technician_id")
      .eq("user_id", context.userId)
      .eq("role", "technician")
      .maybeSingle();
    if (tErr) throw tErr;
    const technicianId = (techRow as { technician_id: string } | null)?.technician_id;
    if (!technicianId) throw new Error("Only technicians can subscribe to push notifications.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .upsert(
        {
          technician_id: technicianId,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          auth: data.auth,
          user_agent: data.userAgent ?? null,
        },
        { onConflict: "endpoint" },
      );
    if (error) throw error;
    return { ok: true as const };
  });

export const deletePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ endpoint: z.string().url() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Only allow deleting your own
    const { data: techRow } = await context.supabase
      .from("user_roles")
      .select("technician_id")
      .eq("user_id", context.userId)
      .eq("role", "technician")
      .maybeSingle();
    const technicianId = (techRow as { technician_id: string } | null)?.technician_id;
    if (!technicianId) return { ok: true as const };
    await supabaseAdmin
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint)
      .eq("technician_id", technicianId);
    return { ok: true as const };
  });

type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };
type SendResult = {
  ok: true;
  sent: number;
  failed: number;
  total: number;
  results: { endpointHost: string; status: number | "error"; statusText?: string }[];
};

function normalizeSubject(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (v.startsWith("mailto:") || v.startsWith("https://")) return v;
  if (v.includes("@")) return `mailto:${v}`;
  return "mailto:admin@msrb.app";
}

async function sendToSubs(args: {
  subs: SubRow[];
  publicKey: string;
  privateKey: string;
  subject: string;
  title: string;
  body: string;
  url: string;
  tag?: string;
  requireInteraction?: boolean;
}): Promise<SendResult> {
  const { buildPushPayload } = await import("@block65/webcrypto-web-push");
  const message = {
    data: {
      title: args.title,
      body: args.body,
      url: args.url,
      tag: args.tag ?? null,
      requireInteraction: args.requireInteraction === true,
    },
    options: { ttl: 60 * 60 * 24, urgency: "high" as const },
  };
  let sent = 0;
  let failed = 0;
  const results: SendResult["results"] = [];
  const toDelete: string[] = [];
  await Promise.all(
    args.subs.map(async (s) => {
      const host = (() => {
        try { return new URL(s.endpoint).host; } catch { return "?"; }
      })();
      try {
        const payload = await buildPushPayload(
          message,
          { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } },
          { subject: args.subject, publicKey: args.publicKey, privateKey: args.privateKey },
        );
        const res = await fetch(s.endpoint, {
          method: payload.method,
          headers: payload.headers,
          body: payload.body as unknown as BodyInit,
        });
        const ok = res.status >= 200 && res.status < 300;
        results.push({ endpointHost: host, status: res.status, statusText: res.statusText });
        if (ok) {
          sent++;
        } else {
          failed++;
          const errText = await res.text().catch(() => "");
          console.error(`[push] ${host} → ${res.status} ${res.statusText} ${errText.slice(0, 200)}`);
          if (res.status === 404 || res.status === 410) toDelete.push(s.id);
        }
      } catch (err: unknown) {
        failed++;
        results.push({ endpointHost: host, status: "error", statusText: String((err as Error)?.message ?? err) });
        console.error(`[push] ${host} → exception`, err);
      }
    }),
  );
  if (toDelete.length > 0) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("push_subscriptions").delete().in("id", toDelete);
  }
  console.log(`[push] sent=${sent} failed=${failed} total=${args.subs.length}`);
  return { ok: true, sent, failed, total: args.subs.length, results };
}

async function loadVapid(): Promise<{ publicKey: string; privateKey: string; subject: string } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: settings } = await supabaseAdmin
    .from("app_settings")
    .select("key, value")
    .in("key", ["vapid_public_key", "vapid_private_key", "vapid_subject"]);
  const map = new Map<string, string>();
  for (const r of (settings ?? []) as { key: string; value: string | null }[]) {
    if (r.value) map.set(r.key, r.value);
  }
  const publicKey = map.get("vapid_public_key");
  const privateKey = map.get("vapid_private_key");
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: normalizeSubject(map.get("vapid_subject")) };
}

const SendInput = z.object({
  technicianIds: z.array(z.string().uuid()).min(1),
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(400),
  url: z.string().optional(),
  tag: z.string().optional(),
});

// Sends push to one or more technicians. Admin only.
export const sendPushToTechnicians = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => SendInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleErr } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleErr) throw roleErr;
    if (!isAdmin) throw new Error("Forbidden");

    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, sent: 0, failed: 0, error: "VAPID keys missing" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: subs, error: subErr } = await supabaseAdmin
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
// Returns detailed diagnostics so they can see whether push actually leaves the server.
export const sendTestPushToSelf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: techRow } = await context.supabase
      .from("user_roles")
      .select("technician_id")
      .eq("user_id", context.userId)
      .eq("role", "technician")
      .maybeSingle();
    const technicianId = (techRow as { technician_id: string } | null)?.technician_id;
    if (!technicianId) throw new Error("Only technicians can send a self-test push.");

    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, error: "VAPID keys missing on server", total: 0, sent: 0, failed: 0, results: [] };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: subs } = await supabaseAdmin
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
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: techRow } = await context.supabase
      .from("user_roles")
      .select("technician_id")
      .eq("user_id", context.userId)
      .eq("role", "technician")
      .maybeSingle();
    const technicianId = (techRow as { technician_id: string } | null)?.technician_id;
    if (!technicianId) return { count: 0 };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("technician_id", technicianId);
    return { count: count ?? 0 };
  });

// =========================
// Admin push subscriptions
// =========================

export const saveAdminPushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => SubscriptionInput.parse(input))
  .handler(async ({ data, context }) => {
    if (!(await isAdmin(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("push_subscriptions")
      .upsert(
        {
          user_id: context.userId,
          technician_id: null,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          auth: data.auth,
          user_agent: data.userAgent ?? null,
        },
        { onConflict: "endpoint" },
      );
    if (error) throw error;
    return { ok: true as const };
  });

export const deleteAdminPushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ endpoint: z.string().url() }).parse(input))
  .handler(async ({ data, context }) => {
    if (!(await isAdmin(context.supabase, context.userId))) return { ok: true as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", data.endpoint)
      .eq("user_id", context.userId);
    return { ok: true as const };
  });

export const getAdminNotificationPrefs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await isAdmin(context.supabase, context.userId))) throw new Error("Forbidden");
    const { data } = await context.supabase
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
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ notify_machine_down: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    if (!(await isAdmin(context.supabase, context.userId))) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("admin_notification_prefs")
      .upsert(
        { user_id: context.userId, notify_machine_down: data.notify_machine_down },
        { onConflict: "user_id" },
      );
    if (error) throw error;
    return { ok: true as const, notify_machine_down: data.notify_machine_down };
  });

// Any signed-in user (incl. machine PIN account) can trigger push to opted-in admins
// when a machine transitions to DOWN. Verifies actual DOWN state to avoid spam.
export async function notifyAdminsMachineDownInternal(data: { machineId: number }) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: machine, error: mErr } = await supabaseAdmin
      .from("machines")
      .select("id, name, status, breakdown_started_at, reported_area, reported_symptom")
      .eq("id", data.machineId)
      .maybeSingle();
    if (mErr) throw mErr;
    if (!machine || (machine as { status: string }).status !== "down") {
      return { ok: false as const, reason: "not_down" };
    }

    const { data: prefs } = await supabaseAdmin
      .from("admin_notification_prefs")
      .select("user_id")
      .eq("notify_machine_down", true);
    const adminUserIds = ((prefs ?? []) as { user_id: string }[]).map((p) => p.user_id);
    if (adminUserIds.length === 0) return { ok: true as const, sent: 0, failed: 0, total: 0 };

    const { data: subs } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", adminUserIds);
    const list = (subs ?? []) as SubRow[];
    if (list.length === 0) return { ok: true as const, sent: 0, failed: 0, total: 0 };

    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, error: "VAPID keys missing" };

    const m = machine as {
      id: number;
      name: string;
      breakdown_started_at: string | null;
      reported_area: string | null;
      reported_symptom: string | null;
    };
    const time = m.breakdown_started_at
      ? new Date(m.breakdown_started_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
      : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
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
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ machineId: z.number().int().positive() }).parse(input))
  .handler(async ({ data }) => notifyAdminsMachineDownInternal(data));

export const sendAdminTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await isAdmin(context.supabase, context.userId))) throw new Error("Forbidden");
    const vapid = await loadVapid();
    if (!vapid) return { ok: false as const, error: "VAPID keys missing", total: 0, sent: 0, failed: 0, results: [] };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: subs } = await supabaseAdmin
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


