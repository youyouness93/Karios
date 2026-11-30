import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin } from "./org-middleware";
import type { OrgDb } from "./tenant.server";

// ---- Types mirrored from src/lib/technicians.ts (server-side, no client import) ----
type Technician = {
  id: string;
  name: string;
  active: boolean;
  shift_start: string;
  shift_end: string;
  works_sun: boolean;
  works_mon: boolean;
  works_tue: boolean;
  works_wed: boolean;
  works_thu: boolean;
  works_fri: boolean;
  works_sat: boolean;
};
type TechBreak = { technician_id: string; start_time: string; end_time: string };
type TechException = {
  technician_id: string;
  date: string;
  kind: "add_work_day" | "absence" | "override_hours" | "override_breaks";
  shift_start: string | null;
  shift_end: string | null;
};
type ExceptionBreak = { exception_id: string; start_time: string; end_time: string };

const DAY_KEYS = [
  "works_sun",
  "works_mon",
  "works_tue",
  "works_wed",
  "works_thu",
  "works_fri",
  "works_sat",
] as const;

function nowInTZ(tz: string): { min: number; dow: number; dateKey: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = parseInt(get("hour"), 10);
  const minute = parseInt(get("minute"), 10);
  const dateKey = `${get("year")}-${get("month")}-${get("day")}`;
  const dowMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dow = dowMap[get("weekday")] ?? new Date().getDay();
  return { min: (hour % 24) * 60 + minute, dow, dateKey };
}

function timeToMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}
function worksDay(t: Technician, dow: number): boolean {
  return Boolean(t[DAY_KEYS[dow]]);
}


/**
 * Returns technicians currently "available":
 * - within shift (recurring + exceptions), not on a break
 * - NOT busy (no under_repair machine with them assigned)
 * - has at least one active push subscription
 */
async function getAvailableTechnicians(db: OrgDb, tz: string): Promise<Technician[]> {
  const { min: nowMin, dow, dateKey } = nowInTZ(tz);


  const [{ data: techs }, { data: breaks }, { data: exceptions }, { data: busyMachines }, { data: subs }] =
    await Promise.all([
      db.from("technicians").select("*").eq("active", true),
      db.from("technician_breaks").select("technician_id, start_time, end_time"),
      db
        .from("technician_exceptions")
        .select("id, technician_id, date, kind, shift_start, shift_end")
        .eq("date", dateKey),
      db
        .from("machines")
        .select("technician_names")
        .eq("status", "under_repair"),
      db.from("push_subscriptions").select("technician_id").not("technician_id", "is", null),
    ]);

  const techList = (techs ?? []) as Technician[];
  const breakList = (breaks ?? []) as TechBreak[];
  const excList = (exceptions ?? []) as (TechException & { id: string })[];

  // Load exception breaks if any exceptions of relevant kinds exist
  const excIds = excList.map((e) => e.id);
  let excBreaks: ExceptionBreak[] = [];
  if (excIds.length > 0) {
    const { data } = await db
      .from("technician_exception_breaks")
      .select("exception_id, start_time, end_time")
      .in("exception_id", excIds);
    excBreaks = (data ?? []) as ExceptionBreak[];
  }

  // Busy names set
  const busyNames = new Set<string>();
  for (const m of (busyMachines ?? []) as { technician_names: string[] }[]) {
    (m.technician_names ?? []).forEach((n) => busyNames.add(n));
  }

  // Subscribed technician ids
  const subscribed = new Set<string>();
  for (const s of (subs ?? []) as { technician_id: string | null }[]) {
    if (s.technician_id) subscribed.add(s.technician_id);
  }

  return techList.filter((t) => {
    if (!subscribed.has(t.id)) return false;
    if (busyNames.has(t.name)) return false;

    const exc = excList.find((e) => e.technician_id === t.id);
    if (exc?.kind === "absence") {
      if (!exc.shift_start || !exc.shift_end) return false;
      const nowAbs = nowMin;
      const as = hm(exc.shift_start), ae = hm(exc.shift_end);
      const inAbs = ae > as ? nowAbs >= as && nowAbs < ae : nowAbs >= as || nowAbs < ae;
      if (inAbs) return false;
    }

    // Determine effective shift
    let start = t.shift_start;
    let end = t.shift_end;
    let effectiveBreaks: { start_time: string; end_time: string }[] = breakList.filter(
      (b) => b.technician_id === t.id,
    );

    let hasEffectiveShift = worksDay(t, dow);
    if (exc?.kind === "add_work_day" || exc?.kind === "override_hours") {
      start = exc.shift_start ?? start;
      end = exc.shift_end ?? end;
      hasEffectiveShift = true;
      const eb = excBreaks.filter((b) => b.exception_id === exc.id);
      if (eb.length > 0) effectiveBreaks = eb;
    } else if (exc?.kind === "override_breaks") {
      const eb = excBreaks.filter((b) => b.exception_id === exc.id);
      effectiveBreaks = eb;
    }

    if (!hasEffectiveShift) return false;

    const sMin = timeToMin(start);
    const eMin = timeToMin(end);
    const inShift = eMin > sMin ? nowMin >= sMin && nowMin < eMin : nowMin >= sMin || nowMin < eMin;
    if (!inShift) return false;

    const onBreak = effectiveBreaks.some((b) => {
      const bs = timeToMin(b.start_time);
      const be = timeToMin(b.end_time);
      return nowMin >= bs && nowMin < be;
    });
    if (onBreak) return false;

    return true;
  });
}

// Symptoms classified as Electrical (mirrors OPERATOR_SYMPTOMS in src/lib/andon.ts)
const ELECTRICAL_SYMPTOMS = new Set(["wont_start", "smoke"]);
function isElectrical(symptom: string | null | undefined): boolean {
  return !!symptom && ELECTRICAL_SYMPTOMS.has(symptom);
}
function isElectrician(t: Technician): boolean {
  return (t as Technician & { specialty?: string | null }).specialty === "electrician";
}
/** For electrical breakdowns keep only electricians; fallback to everyone if none. */
function restrictForSymptom(list: Technician[], symptom: string | null | undefined): Technician[] {
  if (!isElectrical(symptom)) return list;
  const elec = list.filter(isElectrician);
  return elec.length > 0 ? elec : list;
}

async function pickOneTechnician(
  db: OrgDb,
  tz: string,
  machineId: number,
  symptom: string | null,
): Promise<Technician | null> {
  const available = restrictForSymptom(await getAvailableTechnicians(db, tz), symptom);
  if (available.length === 0) return null;

  // Preferred pool for this machine (optional)
  const { data: prefs } = await db
    .from("machine_technician_preferences")
    .select("technician_id")
    .eq("machine_id", machineId);
  const preferred = new Set(((prefs ?? []) as { technician_id: string }[]).map((p) => p.technician_id));
  let pool = available;
  if (preferred.size > 0) {
    const filtered = available.filter((t) => preferred.has(t.id));
    if (filtered.length > 0) pool = filtered;
  }

  // Fair rotation score: fewer notifs today first, then longer since last notif, then random
  const startOfToday = startOfTodayInTz(tz);
  const ids = pool.map((t) => t.id);
  const { data: notifs } = await db
    .from("technician_notifications")
    .select("technician_id, sent_at")
    .in("technician_id", ids)
    .gte("sent_at", startOfToday.toISOString());

  const todayCount = new Map<string, number>();
  const lastSent = new Map<string, number>();
  for (const n of (notifs ?? []) as { technician_id: string; sent_at: string }[]) {
    todayCount.set(n.technician_id, (todayCount.get(n.technician_id) ?? 0) + 1);
    const t = new Date(n.sent_at).getTime();
    if (!lastSent.has(n.technician_id) || t > (lastSent.get(n.technician_id) ?? 0)) {
      lastSent.set(n.technician_id, t);
    }
  }

  const scored = pool.map((t) => ({
    tech: t,
    count: todayCount.get(t.id) ?? 0,
    last: lastSent.get(t.id) ?? 0, // 0 = never
    rand: Math.random(),
  }));
  scored.sort((a, b) => {
    if (a.count !== b.count) return a.count - b.count;
    if (a.last !== b.last) return a.last - b.last; // older last first
    return a.rand - b.rand;
  });
  return scored[0]?.tech ?? null;
}

async function sendDownPush(db: OrgDb, tz: string, args: {
  technicianIds: string[];
  machineId: number;
  machineName: string;
  breakdownAt: string | null;
  area: string | null;
  symptom: string | null;
  kind: "initial" | "escalation";
}) {
  const { loadVapid, sendToSubs } = await import("@/lib/push.server");
  const vapid = await loadVapid();
  if (!vapid) return { ok: false as const, error: "VAPID missing" };

  const { data: subs } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("technician_id", args.technicianIds);
  const list = (subs ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[];
  if (list.length === 0) return { ok: true as const, sent: 0, failed: 0, total: 0 };

  const time = new Date(args.breakdownAt ?? Date.now()).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: tz,
  });
  const parts = [`at ${time}`];
  if (args.area) parts.push(args.area);
  if (args.symptom) parts.push(args.symptom);

  const prefix =
    (args.kind === "escalation" ? "⚠️ ESCALATION — " : "🚨 ") + (isElectrical(args.symptom) ? "⚡ Electrical — " : "");
  const result = await sendToSubs({
    subs: list,
    ...vapid,
    title: `${prefix}${args.machineName} DOWN`,
    body: parts.join(" · "),
    url: `/me?tab=board`,
    tag: `machine-down-${args.machineId}`,
    requireInteraction: true,
  });

  // Log per-tech (one row per notified tech, regardless of device count)
  const rows = args.technicianIds.map((tid) => ({
    technician_id: tid,
    machine_id: args.machineId,
    kind: args.kind,
  }));
  if (rows.length > 0) {
    await db.from("technician_notifications").insert(rows);
  }
  return result;
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/** Called after declareBreakdown. Picks one available technician and pushes. */
export async function notifyTechnicianMachineDownInternal(db: OrgDb, data: { machineId: number }) {
    const { getOrganization } = await import("./tenant.server");
    const { timezone: tz } = await getOrganization(db.orgId);
    const { data: m } = await db
      .from("machines")
      .select("id, name, status, breakdown_started_at, reported_area, reported_symptom")
      .eq("id", data.machineId)
      .maybeSingle();
    if (!m || (m as { status: string }).status !== "down") {
      return { ok: false as const, reason: "not_down" };
    }
    // Reset escalation marker for this new DOWN episode
    await db.from("machines").update({ escalated_at: null }).eq("id", data.machineId);

    const picked = await pickOneTechnician(
      db,
      tz,
      data.machineId,
      (m as { reported_symptom: string | null }).reported_symptom,
    );
    if (!picked) return { ok: true as const, sent: 0, failed: 0, total: 0, reason: "no_available" };

    const machine = m as {
      id: number;
      name: string;
      breakdown_started_at: string | null;
      reported_area: string | null;
      reported_symptom: string | null;
    };
    return await sendDownPush(db, tz, {
      technicianIds: [picked.id],
      machineId: machine.id,
      machineName: machine.name,
      breakdownAt: machine.breakdown_started_at,
      area: machine.reported_area,
      symptom: machine.reported_symptom,
      kind: "initial",
    });
}

export const notifyTechnicianMachineDown = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => z.object({ machineId: z.number().int().positive() }).parse(input))
  .handler(async ({ data, context }) => notifyTechnicianMachineDownInternal(context.db, data));

/**
 * Cron entry — escalate any machine DOWN for > 10 min without escalation sent.
 * Runs for every organization; each one only notifies its own technicians.
 */
export async function escalateStaleDowns(): Promise<{ processed: number; broadcasted: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { orgDb } = await import("./tenant.server");
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  // Cross-organization read on purpose: find which organizations have stale downs.
  const { data: stale } = await supabaseAdmin
    .from("machines")
    .select("organization_id")
    .eq("status", "down")
    .is("escalated_at", null)
    .lte("breakdown_started_at", tenMinAgo);
  const orgIds = Array.from(new Set((stale ?? []).map((r) => r.organization_id)));

  let processed = 0;
  let broadcasted = 0;
  for (const orgId of orgIds) {
    try {
      const r = await escalateStaleDownsForOrg(orgDb(orgId), tenMinAgo);
      processed += r.processed;
      broadcasted += r.broadcasted;
    } catch (e) {
      console.error(`[escalate] organization ${orgId} failed`, e);
    }
  }
  return { processed, broadcasted };
}

async function escalateStaleDownsForOrg(
  db: OrgDb,
  tenMinAgo: string,
): Promise<{ processed: number; broadcasted: number }> {
  const { getOrganization } = await import("./tenant.server");
  const { timezone: tz } = await getOrganization(db.orgId);
  const { data: machines } = await db
    .from("machines")
    .select("id, name, breakdown_started_at, reported_area, reported_symptom")
    .eq("status", "down")
    .is("escalated_at", null)
    .lte("breakdown_started_at", tenMinAgo);

  const list = (machines ?? []) as {
    id: number;
    name: string;
    breakdown_started_at: string | null;
    reported_area: string | null;
    reported_symptom: string | null;
  }[];
  if (list.length === 0) return { processed: 0, broadcasted: 0 };

  let broadcasted = 0;
  for (const m of list) {
    // Already-notified tech ids for THIS DOWN episode (since breakdown_started_at)
    const sinceIso = m.breakdown_started_at ?? new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data: already } = await db
      .from("technician_notifications")
      .select("technician_id")
      .eq("machine_id", m.id)
      .gte("sent_at", sinceIso);
    const alreadySet = new Set(
      ((already ?? []) as { technician_id: string }[]).map((r) => r.technician_id),
    );

    const available = restrictForSymptom(await getAvailableTechnicians(db, tz), m.reported_symptom);
    const targets = available.filter((t) => !alreadySet.has(t.id)).map((t) => t.id);

    // Mark escalated regardless of target count (avoid retry loops)
    await db
      .from("machines")
      .update({ escalated_at: new Date().toISOString() })
      .eq("id", m.id);

    if (targets.length === 0) continue;
    await sendDownPush(db, tz, {
      technicianIds: targets,
      machineId: m.id,
      machineName: m.name,
      breakdownAt: m.breakdown_started_at,
      area: m.reported_area,
      symptom: m.reported_symptom,
      kind: "escalation",
    });
    broadcasted++;
  }
  return { processed: list.length, broadcasted };
}

// -----------------------------------------------------------------------------
// Admin UI: preferred technicians per machine
// -----------------------------------------------------------------------------

export const getMachinePreferences = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .inputValidator((input) => z.object({ machineId: z.number().int().positive() }).parse(input))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { data: rows } = await context.db
      .from("machine_technician_preferences")
      .select("technician_id")
      .eq("machine_id", data.machineId);
    return {
      technicianIds: ((rows ?? []) as { technician_id: string }[]).map((r) => r.technician_id),
    };
  });

export const setMachinePreferences = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((input) =>
    z
      .object({
        machineId: z.number().int().positive(),
        technicianIds: z.array(z.string().uuid()),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    await context.db
      .from("machine_technician_preferences")
      .delete()
      .eq("machine_id", data.machineId);
    if (data.technicianIds.length > 0) {
      const rows = data.technicianIds.map((tid) => ({
        machine_id: data.machineId,
        technician_id: tid,
      }));
      const { error } = await context.db.from("machine_technician_preferences").insert(rows);
      if (error) throw error;
    }
    return { ok: true as const };
  });

function hm(t: string): number { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); }

/** UTC instant of today's local midnight in the given time zone. */
function startOfTodayInTz(tz: string): Date {
  const { dateKey } = nowInTZ(tz);
  const guess = new Date(`${dateKey}T00:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, hour12: false, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}
