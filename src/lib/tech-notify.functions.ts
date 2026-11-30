import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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

const TZ = "America/Toronto";

function nowInTZ(): { min: number; dow: number; dateKey: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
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
async function getAvailableTechnicians(): Promise<Technician[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { min: nowMin, dow, dateKey } = nowInTZ();


  const [{ data: techs }, { data: breaks }, { data: exceptions }, { data: busyMachines }, { data: subs }] =
    await Promise.all([
      supabaseAdmin.from("technicians").select("*").eq("active", true),
      supabaseAdmin.from("technician_breaks").select("technician_id, start_time, end_time"),
      supabaseAdmin
        .from("technician_exceptions")
        .select("id, technician_id, date, kind, shift_start, shift_end")
        .eq("date", dateKey),
      supabaseAdmin
        .from("machines")
        .select("technician_names")
        .eq("status", "under_repair"),
      supabaseAdmin.from("push_subscriptions").select("technician_id").not("technician_id", "is", null),
    ]);

  const techList = (techs ?? []) as Technician[];
  const breakList = (breaks ?? []) as TechBreak[];
  const excList = (exceptions ?? []) as (TechException & { id: string })[];

  // Load exception breaks if any exceptions of relevant kinds exist
  const excIds = excList.map((e) => e.id);
  let excBreaks: ExceptionBreak[] = [];
  if (excIds.length > 0) {
    const { data } = await supabaseAdmin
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
      const nowAbs = nowMinToronto();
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

async function pickOneTechnician(machineId: number, symptom: string | null): Promise<Technician | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const available = restrictForSymptom(await getAvailableTechnicians(), symptom);
  if (available.length === 0) return null;

  // Preferred pool for this machine (optional)
  const { data: prefs } = await supabaseAdmin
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
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const ids = pool.map((t) => t.id);
  const { data: notifs } = await supabaseAdmin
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

async function sendDownPush(args: {
  technicianIds: string[];
  machineId: number;
  machineName: string;
  breakdownAt: string | null;
  area: string | null;
  symptom: string | null;
  kind: "initial" | "escalation";
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { loadVapid, sendToSubs } = await import("@/lib/push.server");
  const vapid = await loadVapid();
  if (!vapid) return { ok: false as const, error: "VAPID missing" };

  const { data: subs } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("technician_id", args.technicianIds);
  const list = (subs ?? []) as { id: string; endpoint: string; p256dh: string; auth: string }[];
  if (list.length === 0) return { ok: true as const, sent: 0, failed: 0, total: 0 };

  const time = args.breakdownAt
    ? new Date(args.breakdownAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })
    : new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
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
    await supabaseAdmin.from("technician_notifications").insert(rows);
  }
  return result;
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/** Called after declareBreakdown. Picks one available technician and pushes. */
export async function notifyTechnicianMachineDownInternal(data: { machineId: number }) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: m } = await supabaseAdmin
      .from("machines")
      .select("id, name, status, breakdown_started_at, reported_area, reported_symptom")
      .eq("id", data.machineId)
      .maybeSingle();
    if (!m || (m as { status: string }).status !== "down") {
      return { ok: false as const, reason: "not_down" };
    }
    // Reset escalation marker for this new DOWN episode
    await supabaseAdmin.from("machines").update({ escalated_at: null }).eq("id", data.machineId);

    const picked = await pickOneTechnician(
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
    return await sendDownPush({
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
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ machineId: z.number().int().positive() }).parse(input))
  .handler(async ({ data }) => notifyTechnicianMachineDownInternal(data));

/** Cron entry — escalate any machine DOWN for > 10 min without escalation sent. */
export async function escalateStaleDowns(): Promise<{ processed: number; broadcasted: number }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();

  const { data: machines } = await supabaseAdmin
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
    const { data: already } = await supabaseAdmin
      .from("technician_notifications")
      .select("technician_id")
      .eq("machine_id", m.id)
      .gte("sent_at", sinceIso);
    const alreadySet = new Set(
      ((already ?? []) as { technician_id: string }[]).map((r) => r.technician_id),
    );

    const available = restrictForSymptom(await getAvailableTechnicians(), m.reported_symptom);
    const targets = available.filter((t) => !alreadySet.has(t.id)).map((t) => t.id);

    // Mark escalated regardless of target count (avoid retry loops)
    await supabaseAdmin
      .from("machines")
      .update({ escalated_at: new Date().toISOString() })
      .eq("id", m.id);

    if (targets.length === 0) continue;
    await sendDownPush({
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

async function assertAdmin(context: { supabase: unknown; userId: string }): Promise<void> {
  const s = context.supabase as {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "admin" | "moderator" | "user" | "machine" | "technician" },
    ) => Promise<{ data: boolean | null; error: unknown }>;
  };
  const { data, error } = await s.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error) throw error;
  if (!data) throw new Error("Forbidden");
}

export const getMachinePreferences = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ machineId: z.number().int().positive() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows } = await supabaseAdmin
      .from("machine_technician_preferences")
      .select("technician_id")
      .eq("machine_id", data.machineId);
    return {
      technicianIds: ((rows ?? []) as { technician_id: string }[]).map((r) => r.technician_id),
    };
  });

export const setMachinePreferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        machineId: z.number().int().positive(),
        technicianIds: z.array(z.string().uuid()),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("machine_technician_preferences")
      .delete()
      .eq("machine_id", data.machineId);
    if (data.technicianIds.length > 0) {
      const rows = data.technicianIds.map((tid) => ({
        machine_id: data.machineId,
        technician_id: tid,
      }));
      const { error } = await supabaseAdmin.from("machine_technician_preferences").insert(rows);
      if (error) throw error;
    }
    return { ok: true as const };
  });

function hm(t: string): number { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); }
function nowMinToronto(): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}
