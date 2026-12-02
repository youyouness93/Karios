// Karios HQ (founder back-office) — server-only helpers. Do NOT import from client bundles.
// HQ reads platform tables (demo_requests, hq_*) and organizations with the service role,
// and reads each customer's business tables only through orgDb(orgId).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { orgDb } from "./tenant.server";
import { monthlyPrice, MONTHLY_BILLING_UPLIFT } from "./pricing";

export function platformAdminEmails(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  const e = String(email ?? "").toLowerCase();
  return !!e && platformAdminEmails().includes(e);
}

export async function audit(actorEmail: string, action: string, target?: string, details?: Record<string, unknown>) {
  await supabaseAdmin.from("hq_audit_log").insert({
    actor_email: actorEmail,
    action,
    target: target ?? null,
    details: (details ?? null) as never,
  });
}

// ---------------------------------------------------------------- notifications

async function sendEmail(subject: string, text: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const to = (process.env.HQ_NOTIFY_EMAIL || "contact@karios.ca").split(",").map((s) => s.trim()).filter(Boolean);
  const from = process.env.HQ_FROM_EMAIL || "Karios HQ <notifications@karios.ca>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text, html }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) console.error("[hq] email failed", res.status, (await res.text().catch(() => "")).slice(0, 200));
}

async function sendHqPush(title: string, body: string, url: string) {
  const { loadVapid, sendToSubs } = await import("./push.server");
  const vapid = await loadVapid();
  if (!vapid) return;
  const { data: subs } = await supabaseAdmin.from("hq_push_subscriptions").select("id, endpoint, p256dh, auth");
  if (!subs?.length) return;
  await sendToSubs({ ...vapid, subs, title, body, url, tag: "hq", staleTable: "hq_push_subscriptions" });
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Never throws: a failed notification must not fail the visitor's form. */
export async function notifyNewDemoRequest(lead: {
  id: string;
  name: string;
  company: string;
  email: string;
  role: string | null;
  machines: number | null;
  country: string | null;
  message: string | null;
  language?: string | null;
}) {
  const base = process.env.PUBLIC_SITE_URL || "https://karios.ca";
  const url = `${base}/hq/leads/${lead.id}`;
  const size = lead.machines ? `${lead.machines} machines` : "size unknown";
  const est = lead.machines ? ` · ~$${monthlyPrice(lead.machines).toLocaleString("en-US")}/mo` : "";
  const title = `New demo request: ${lead.company}`;
  const body = `${lead.name}${lead.role ? `, ${lead.role}` : ""} · ${size}${est}`;
  const rows: [string, string | null][] = [
    ["Name", lead.name],
    ["Company", lead.company],
    ["Email", lead.email],
    ["Role", lead.role],
    ["Machines", lead.machines ? String(lead.machines) : null],
    ["Country", lead.country],
    ["Language", lead.language === "fr" ? "French" : "English"],
    ["Message", lead.message],
  ];
  const text = `${title}\n\n${rows.filter((r) => r[1]).map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nOpen in Karios HQ: ${url}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1c2733">
<h2 style="margin:0 0 12px">${esc(title)}</h2>
<table cellpadding="6" style="border-collapse:collapse">${rows
    .filter((r) => r[1])
    .map(([k, v]) => `<tr><td style="color:#667;vertical-align:top">${k}</td><td style="white-space:pre-wrap">${esc(v!)}</td></tr>`)
    .join("")}</table>
<p style="margin-top:18px"><a href="${url}" style="background:#0b6e8a;color:#fff;padding:10px 16px;border-radius:4px;text-decoration:none">Open in Karios HQ</a></p></div>`;
  await Promise.allSettled([sendEmail(title, text, html), sendHqPush(title, body, `/hq/leads/${lead.id}`)]).then((r) =>
    r.forEach((x) => x.status === "rejected" && console.error("[hq] notify failed", x.reason)),
  );
}

// ---------------------------------------------------------------- customer stats

export type AccountStatus = "internal" | "pilot" | "active" | "past_due" | "cancelled";

export type OrgSummary = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  createdAt: string;
  status: AccountStatus;
  pilotEndsAt: string | null;
  billingCycle: "annual" | "monthly";
  notes: string | null;
  machines: number;
  users: number;
  technicians: number;
  breakdowns7d: number;
  breakdowns30d: number;
  lastBreakdownAt: string | null;
  medianMttaMin30d: number | null;
  medianMttaMinFirst30d: number | null;
  ackRate30d: number | null;
  openWorkOrders: number;
  workOrdersTouched14d: number;
  health: number;
  mrr: number; // what this account bills per month (0 unless active / past due)
  listPrice: number; // monthly price at their machine count
};

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function mttaMinutes(rows: { breakdown_at: string; acknowledged_at: string | null }[]) {
  return median(
    rows
      .filter((r) => r.acknowledged_at)
      .map((r) => (new Date(r.acknowledged_at!).getTime() - new Date(r.breakdown_at).getTime()) / 60000)
      .filter((m) => m >= 0 && m < 24 * 60),
  );
}

export function healthScore(s: Pick<OrgSummary, "machines" | "users" | "breakdowns7d" | "ackRate30d" | "workOrdersTouched14d" | "technicians">) {
  let h = 0;
  if (s.machines > 0) h += 15;
  if (s.technicians > 0) h += 15;
  if (s.users >= 3) h += 10;
  if (s.breakdowns7d > 0) h += 30;
  if (s.ackRate30d != null && s.ackRate30d >= 0.8) h += 15;
  if (s.workOrdersTouched14d > 0) h += 15;
  return h;
}

type OrgRow = { id: string; name: string; slug: string; timezone: string; created_at: string };
type AccountRow = { organization_id: string; account_status: string; pilot_ends_at: string | null; billing_cycle: string; notes: string | null };

export async function summarizeOrg(org: OrgRow, acct: AccountRow | undefined): Promise<OrgSummary> {
  const db = orgDb(org.id);
  const now = Date.now();
  const d7 = new Date(now - 7 * 864e5).toISOString();
  const d14 = new Date(now - 14 * 864e5).toISOString();
  const d30 = new Date(now - 30 * 864e5).toISOString();
  const count = (r: { count: number | null }) => r.count ?? 0;

  const [machines, techs, members, recent, first, last, openWo, touchedWo] = await Promise.all([
    db.from("machines").select("id", { count: "exact", head: true }),
    db.from("technicians").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("organization_members").select("user_id", { count: "exact", head: true }).eq("organization_id", org.id),
    db.from("repair_history").select("breakdown_at, acknowledged_at, cancelled").gte("breakdown_at", d30).limit(5000),
    db.from("repair_history").select("breakdown_at, acknowledged_at, cancelled").order("breakdown_at", { ascending: true }).limit(400),
    db.from("repair_history").select("breakdown_at").order("breakdown_at", { ascending: false }).limit(1),
    db.from("work_orders").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress", "on_hold"]),
    db.from("work_orders").select("id", { count: "exact", head: true }).gte("updated_at", d14),
  ]);

  const rec = ((recent.data ?? []) as { breakdown_at: string; acknowledged_at: string | null; cancelled: boolean | null }[]).filter((r) => !r.cancelled);
  const firstRows = ((first.data ?? []) as typeof rec).filter((r) => !r.cancelled);
  const firstStart = firstRows[0] ? new Date(firstRows[0].breakdown_at).getTime() : null;
  const firstWindow = firstStart ? firstRows.filter((r) => new Date(r.breakdown_at).getTime() < firstStart + 30 * 864e5) : [];

  const status = (acct?.account_status ?? "pilot") as AccountStatus;
  const billingCycle = (acct?.billing_cycle ?? "annual") as "annual" | "monthly";
  const machineCount = count(machines);
  const listPrice = Math.round(monthlyPrice(machineCount) * (billingCycle === "monthly" ? 1 + MONTHLY_BILLING_UPLIFT : 1));
  const s: OrgSummary = {
    id: org.id,
    name: org.name,
    slug: org.slug,
    timezone: org.timezone,
    createdAt: org.created_at,
    status,
    pilotEndsAt: acct ? acct.pilot_ends_at : new Date(new Date(org.created_at).getTime() + 30 * 864e5).toISOString().slice(0, 10),
    billingCycle,
    notes: acct?.notes ?? null,
    machines: machineCount,
    users: count(members),
    technicians: count(techs),
    breakdowns7d: rec.filter((r) => r.breakdown_at >= d7).length,
    breakdowns30d: rec.length,
    lastBreakdownAt: (last.data?.[0] as { breakdown_at: string } | undefined)?.breakdown_at ?? null,
    medianMttaMin30d: mttaMinutes(rec),
    medianMttaMinFirst30d: mttaMinutes(firstWindow),
    ackRate30d: rec.length ? rec.filter((r) => r.acknowledged_at).length / rec.length : null,
    openWorkOrders: count(openWo),
    workOrdersTouched14d: count(touchedWo),
    health: 0,
    mrr: status === "active" || status === "past_due" ? listPrice : 0,
    listPrice,
  };
  s.health = healthScore(s);
  return s;
}

export async function loadOrgs(): Promise<{ orgs: OrgRow[]; accounts: Map<string, AccountRow> }> {
  const [o, a] = await Promise.all([
    supabaseAdmin.from("organizations").select("id, name, slug, timezone, created_at").order("created_at", { ascending: false }),
    supabaseAdmin.from("hq_accounts").select("organization_id, account_status, pilot_ends_at, billing_cycle, notes"),
  ]);
  if (o.error) throw o.error;
  if (a.error) throw a.error;
  return { orgs: o.data ?? [], accounts: new Map((a.data ?? []).map((r) => [r.organization_id, r])) };
}
