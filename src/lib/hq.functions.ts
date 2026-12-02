import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Karios HQ server functions. Every call is limited to the emails in PLATFORM_ADMIN_EMAILS.

const requirePlatformAdmin = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { isPlatformAdminEmail } = await import("./hq.server");
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    if (!isPlatformAdminEmail(email)) throw new Error("Not allowed");
    return next({ context: { hqEmail: email } });
  });

/** Safe for any signed-in user: tells the UI whether to show the HQ link. */
export const hqWhoAmI = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { isPlatformAdminEmail } = await import("./hq.server");
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    return { isPlatformAdmin: isPlatformAdminEmail(email), email };
  });

const LEAD_COLS =
  "id, created_at, updated_at, name, company, email, role, machines, country, message, status, notes, next_follow_up, lost_reason, organization_id, language";

// ---------------------------------------------------------------- overview

export const hqOverview = createServerFn({ method: "GET" })
  .middleware([requirePlatformAdmin])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadOrgs, summarizeOrg } = await import("./hq.server");
    const { monthlyPrice } = await import("./pricing");
    const [{ orgs, accounts }, leadsRes] = await Promise.all([
      loadOrgs(),
      supabaseAdmin.from("demo_requests").select(LEAD_COLS).order("created_at", { ascending: false }).limit(1000),
    ]);
    if (leadsRes.error) throw leadsRes.error;
    const customers = await Promise.all(orgs.map((o) => summarizeOrg(o, accounts.get(o.id))));
    const leads = leadsRes.data ?? [];
    const open = leads.filter((l) => !["won", "lost"].includes(l.status));
    const today = new Date().toISOString().slice(0, 10);
    const real = customers.filter((c) => c.status !== "internal");
    return {
      mrr: real.reduce((s, c) => s + c.mrr, 0),
      pilotsValue: real.filter((c) => c.status === "pilot").reduce((s, c) => s + c.listPrice, 0),
      pipelineValue: open.reduce((s, l) => s + (l.machines ? monthlyPrice(l.machines) : 0), 0),
      counts: {
        newLeads: leads.filter((l) => l.status === "new").length,
        openLeads: open.length,
        followUpsDue: open.filter((l) => l.next_follow_up && l.next_follow_up <= today).length,
        pilots: real.filter((c) => c.status === "pilot").length,
        active: real.filter((c) => c.status === "active").length,
        pastDue: real.filter((c) => c.status === "past_due").length,
        cancelled: real.filter((c) => c.status === "cancelled").length,
        leadsByStatus: Object.fromEntries(
          ["new", "contacted", "demo_done", "pilot", "won", "lost"].map((s) => [s, leads.filter((l) => l.status === s).length]),
        ) as Record<string, number>,
      },
      recentLeads: leads.slice(0, 6),
      followUps: open
        .filter((l) => l.next_follow_up)
        .sort((a, b) => (a.next_follow_up! < b.next_follow_up! ? -1 : 1))
        .slice(0, 6),
      atRisk: real.filter((c) => (c.status === "active" || c.status === "pilot") && c.health < 40),
      pilotsEnding: real
        .filter((c) => c.status === "pilot" && c.pilotEndsAt)
        .sort((a, b) => (a.pilotEndsAt! < b.pilotEndsAt! ? -1 : 1)),
      leadsPerWeek: Array.from({ length: 12 }, (_, i) => {
        const end = Date.now() - (11 - i) * 7 * 864e5;
        const start = end - 7 * 864e5;
        return leads.filter((l) => {
          const t = new Date(l.created_at).getTime();
          return t >= start && t < end;
        }).length;
      }),
    };
  });

// ---------------------------------------------------------------- leads

export const hqListLeads = createServerFn({ method: "GET" })
  .middleware([requirePlatformAdmin])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("demo_requests").select(LEAD_COLS).order("created_at", { ascending: false }).limit(1000);
    if (error) throw error;
    return data ?? [];
  });

export const hqGetLead = createServerFn({ method: "GET" })
  .middleware([requirePlatformAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: lead, error } = await supabaseAdmin.from("demo_requests").select(LEAD_COLS).eq("id", data.id).maybeSingle();
    if (error) throw error;
    if (!lead) throw new Error("Request not found");
    const { data: org } = lead.organization_id
      ? await supabaseAdmin.from("organizations").select("id, name, slug").eq("id", lead.organization_id).maybeSingle()
      : { data: null };
    return { lead, org };
  });

export const LEAD_STATUSES = ["new", "contacted", "demo_done", "pilot", "won", "lost"] as const;

export const hqUpdateLead = createServerFn({ method: "POST" })
  .middleware([requirePlatformAdmin])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(LEAD_STATUSES).optional(),
        notes: z.string().max(10000).nullable().optional(),
        next_follow_up: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        lost_reason: z.string().max(300).nullable().optional(),
        machines: z.number().int().min(1).max(100000).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit } = await import("./hq.server");
    const { id, ...patch } = data;
    const { error } = await supabaseAdmin
      .from("demo_requests")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
    await audit(context.hqEmail, "lead.update", id, patch);
    return { ok: true as const };
  });

function tempPassword() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

/** Creates the customer organization for a pilot, with its first admin account. */
export const hqConvertLead = createServerFn({ method: "POST" })
  .middleware([requirePlatformAdmin])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        companyName: z.string().trim().min(2).max(120),
        slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,62}$/, "Use lowercase letters, digits and dashes"),
        timezone: z.string().min(1).max(64),
        adminEmail: z.string().trim().toLowerCase().email(),
        pilotDays: z.number().int().min(7).max(120).default(30),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { orgDb } = await import("./tenant.server");
    const { ensureEmailUserWithRole, generatePin } = await import("./auth.server");
    const { audit } = await import("./hq.server");

    const { data: lead } = await supabaseAdmin.from("demo_requests").select("id, organization_id").eq("id", data.id).maybeSingle();
    if (!lead) throw new Error("Request not found");
    if (lead.organization_id) throw new Error("This request already has a customer account.");

    const { data: org, error } = await supabaseAdmin
      .from("organizations")
      .insert({ name: data.companyName, slug: data.slug, timezone: data.timezone })
      .select("id, slug")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error("This company code is already taken.");
      if (error.code === "23514") throw new Error("Invalid company code or time zone.");
      throw new Error(error.message);
    }
    const password = tempPassword();
    try {
      const db = orgDb(org.id);
      await ensureEmailUserWithRole(db, data.adminEmail, password, "admin");
      await db.from("app_settings").insert({ key: "kiosk_pin", value: generatePin().slice(0, 4) });
      const pilotEnds = new Date(Date.now() + data.pilotDays * 864e5).toISOString().slice(0, 10);
      const acct = await supabaseAdmin
        .from("hq_accounts")
        .insert({ organization_id: org.id, account_status: "pilot", pilot_ends_at: pilotEnds });
      if (acct.error) throw new Error(acct.error.message);
    } catch (e) {
      await supabaseAdmin.from("organizations").delete().eq("id", org.id);
      throw e;
    }
    await supabaseAdmin
      .from("demo_requests")
      .update({ status: "pilot", organization_id: org.id, updated_at: new Date().toISOString() })
      .eq("id", data.id);
    await audit(context.hqEmail, "lead.convert", data.id, { organization: org.slug, adminEmail: data.adminEmail });
    return { ok: true as const, orgId: org.id, slug: org.slug, adminEmail: data.adminEmail, password };
  });

// ---------------------------------------------------------------- customers

export const hqListCustomers = createServerFn({ method: "GET" })
  .middleware([requirePlatformAdmin])
  .handler(async () => {
    const { loadOrgs, summarizeOrg } = await import("./hq.server");
    const { orgs, accounts } = await loadOrgs();
    return Promise.all(orgs.map((o) => summarizeOrg(o, accounts.get(o.id))));
  });

export const hqGetCustomer = createServerFn({ method: "GET" })
  .middleware([requirePlatformAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { summarizeOrg } = await import("./hq.server");
    const [o, a, l, log] = await Promise.all([
      supabaseAdmin.from("organizations").select("id, name, slug, timezone, created_at").eq("id", data.id).maybeSingle(),
      supabaseAdmin.from("hq_accounts").select("organization_id, account_status, pilot_ends_at, billing_cycle, notes").eq("organization_id", data.id).maybeSingle(),
      supabaseAdmin.from("demo_requests").select("id, name, email, role, created_at").eq("organization_id", data.id),
      supabaseAdmin.from("hq_audit_log").select("at, actor_email, action, details").eq("target", data.id).order("at", { ascending: false }).limit(30),
    ]);
    if (!o.data) throw new Error("Customer not found");
    const summary = await summarizeOrg(o.data, a.data ?? undefined);
    const { data: members } = await supabaseAdmin.from("organization_members").select("user_id, created_at").eq("organization_id", data.id);
    const admins = await Promise.all(
      (members ?? []).slice(0, 50).map(async (m) => {
        const u = await supabaseAdmin.auth.admin.getUserById(m.user_id);
        const email = u.data.user?.email ?? "";
        return { email, lastSignIn: u.data.user?.last_sign_in_at ?? null };
      }),
    );
    // Real people only (machine and technician PIN accounts use internal addresses).
    const people = admins.filter((p) => p.email && !p.email.endsWith(".local"));
    return { summary, leads: l.data ?? [], people, log: log.data ?? [] };
  });

export const hqUpdateCustomer = createServerFn({ method: "POST" })
  .middleware([requirePlatformAdmin])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        account_status: z.enum(["internal", "pilot", "active", "past_due", "cancelled"]),
        pilot_ends_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
        billing_cycle: z.enum(["annual", "monthly"]),
        notes: z.string().max(10000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { audit } = await import("./hq.server");
    const { id, ...patch } = data;
    const { error } = await supabaseAdmin
      .from("hq_accounts")
      .upsert({ organization_id: id, ...patch, updated_at: new Date().toISOString() }, { onConflict: "organization_id" });
    if (error) throw error;
    await audit(context.hqEmail, "customer.update", id, { status: patch.account_status, pilot_ends_at: patch.pilot_ends_at, billing_cycle: patch.billing_cycle });
    return { ok: true as const };
  });

// ---------------------------------------------------------------- activity, push

export const hqActivity = createServerFn({ method: "GET" })
  .middleware([requirePlatformAdmin])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("hq_audit_log").select("*").order("at", { ascending: false }).limit(300);
    if (error) throw error;
    return data ?? [];
  });

export const hqSavePush = createServerFn({ method: "POST" })
  .middleware([requirePlatformAdmin])
  .inputValidator((d) =>
    z.object({ endpoint: z.string().url(), p256dh: z.string().min(1), auth: z.string().min(1), userAgent: z.string().max(400).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("hq_push_subscriptions").upsert(
      { user_id: context.userId, endpoint: data.endpoint, p256dh: data.p256dh, auth: data.auth, user_agent: data.userAgent ?? null },
      { onConflict: "endpoint" },
    );
    if (error) throw error;
    return { ok: true as const };
  });

export const hqTestNotification = createServerFn({ method: "POST" })
  .middleware([requirePlatformAdmin])
  .handler(async () => {
    const { notifyNewDemoRequest } = await import("./hq.server");
    await notifyNewDemoRequest({
      id: "00000000-0000-0000-0000-000000000000",
      name: "Test notification",
      company: "Karios HQ",
      email: "test@example.com",
      role: "This is a test",
      machines: 50,
      country: null,
      message: "If you can read this, notifications work.",
    });
    return { ok: true as const, email: !!process.env.RESEND_API_KEY };
  });
