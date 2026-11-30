import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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

const TZ = "America/Toronto";
const DAY_KEYS = [
  "works_sun", "works_mon", "works_tue", "works_wed",
  "works_thu", "works_fri", "works_sat",
] as const;

function nowInTZ(): { min: number; dow: number; dateKey: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = parseInt(get("hour"), 10);
  const minute = parseInt(get("minute"), 10);
  const dowMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    min: (hour % 24) * 60 + minute,
    dow: dowMap[get("weekday")] ?? new Date().getDay(),
    dateKey: `${get("year")}-${get("month")}-${get("day")}`,
  };
}
function timeToMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export type LiveTechRow = {
  id: string;
  name: string;
  initials: string;
  color: string;
  hasAuthAccount: boolean;
  lastSignInAt: string | null;
  pushSubscriptions: number;
  inShift: boolean;
  onBreak: boolean;
  busyOnMachines: string[]; // machine names
  eligibleNow: boolean;
  notifsToday: number;
  notifsLast7d: number;
  lastNotifAt: string | null;
  lastNotifMachine: string | null;
};

export const getTechnicianLiveStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { min: nowMin, dow, dateKey } = nowInTZ();
    const startOfDayIso = (() => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d.toISOString();
    })();
    const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();

    const [
      { data: techs },
      { data: breaks },
      { data: exceptions },
      { data: busy },
      { data: subs },
      { data: notifsToday },
      { data: notifs7d },
      { data: lastNotifs },
      { data: machines },
    ] = await Promise.all([
      supabaseAdmin.from("technicians").select("*").eq("active", true).order("name"),
      supabaseAdmin.from("technician_breaks").select("technician_id, start_time, end_time"),
      supabaseAdmin
        .from("technician_exceptions")
        .select("id, technician_id, date, kind, shift_start, shift_end")
        .eq("date", dateKey),
      supabaseAdmin
        .from("machines")
        .select("id, name, technician_names, assigned_technician_ids")
        .eq("status", "under_repair"),
      supabaseAdmin.from("push_subscriptions").select("technician_id"),
      supabaseAdmin
        .from("technician_notifications")
        .select("technician_id")
        .gte("sent_at", startOfDayIso),
      supabaseAdmin
        .from("technician_notifications")
        .select("technician_id")
        .gte("sent_at", sevenDaysAgoIso),
      supabaseAdmin
        .from("technician_notifications")
        .select("technician_id, machine_id, sent_at")
        .gte("sent_at", sevenDaysAgoIso)
        .order("sent_at", { ascending: false }),
      supabaseAdmin.from("machines").select("id, name"),
    ]);

    const techList = ((techs ?? []) as unknown) as Array<{
      id: string; name: string; initials: string; color: string; auth_user_id: string | null;
      shift_start: string; shift_end: string;
    } & Record<string, boolean>>;

    // Auth users last sign-in
    const authIds = techList.map((t) => t.auth_user_id).filter((x): x is string => !!x);
    const lastSignIn = new Map<string, string>();
    if (authIds.length > 0) {
      // Use admin auth API — page through and pick these
      try {
        const { data: userList } = await (supabaseAdmin as unknown as {
          auth: { admin: { listUsers: (opts: { page: number; perPage: number }) => Promise<{ data: { users: Array<{ id: string; last_sign_in_at: string | null }> } }> } };
        }).auth.admin.listUsers({ page: 1, perPage: 1000 });
        for (const u of userList?.users ?? []) {
          if (u.last_sign_in_at) lastSignIn.set(u.id, u.last_sign_in_at);
        }
      } catch { /* ignore */ }
    }

    const machineNameById = new Map<number, string>();
    for (const m of (machines ?? []) as { id: number; name: string }[]) machineNameById.set(m.id, m.name);

    const subCount = new Map<string, number>();
    for (const s of (subs ?? []) as { technician_id: string | null }[]) {
      if (s.technician_id) subCount.set(s.technician_id, (subCount.get(s.technician_id) ?? 0) + 1);
    }

    const today = new Map<string, number>();
    for (const r of (notifsToday ?? []) as { technician_id: string }[]) {
      today.set(r.technician_id, (today.get(r.technician_id) ?? 0) + 1);
    }
    const week = new Map<string, number>();
    for (const r of (notifs7d ?? []) as { technician_id: string }[]) {
      week.set(r.technician_id, (week.get(r.technician_id) ?? 0) + 1);
    }
    const lastByTech = new Map<string, { sent_at: string; machine_id: number }>();
    for (const r of (lastNotifs ?? []) as { technician_id: string; machine_id: number; sent_at: string }[]) {
      if (!lastByTech.has(r.technician_id)) lastByTech.set(r.technician_id, { sent_at: r.sent_at, machine_id: r.machine_id });
    }

    const busyForTech = new Map<string, string[]>();
    for (const m of (busy ?? []) as { id: number; name: string; technician_names: string[] | null; assigned_technician_ids: string[] | null }[]) {
      for (const tid of m.assigned_technician_ids ?? []) {
        busyForTech.set(tid, [...(busyForTech.get(tid) ?? []), m.name]);
      }
    }
    // also match by name for legacy
    const busyByName = new Map<string, string[]>();
    for (const m of (busy ?? []) as { name: string; technician_names: string[] | null }[]) {
      for (const nm of m.technician_names ?? []) {
        busyByName.set(nm, [...(busyByName.get(nm) ?? []), m.name]);
      }
    }

    const excList = (exceptions ?? []) as Array<{
      id: string; technician_id: string; kind: string; shift_start: string | null; shift_end: string | null;
    }>;

    const rows: LiveTechRow[] = techList.map((t) => {
      const exc = excList.find((e) => e.technician_id === t.id);
      let hasShift = Boolean(t[DAY_KEYS[dow]]);
      let start = t.shift_start;
      let end = t.shift_end;
      if (exc?.kind === "absence" && !(exc.shift_start && exc.shift_end)) hasShift = false;
      else if (exc?.kind === "add_work_day" || exc?.kind === "override_hours") {
        hasShift = true;
        start = exc.shift_start ?? start;
        end = exc.shift_end ?? end;
      }
      let inShift = false;
      if (hasShift) {
        const sMin = timeToMin(start);
        const eMin = timeToMin(end);
        inShift = eMin > sMin ? nowMin >= sMin && nowMin < eMin : nowMin >= sMin || nowMin < eMin;
      }
      const techBreaks = (breaks ?? []).filter((b: { technician_id: string }) => b.technician_id === t.id);
      const onBreak = inShift && techBreaks.some((b: { start_time: string; end_time: string }) => {
        const bs = timeToMin(b.start_time);
        const be = timeToMin(b.end_time);
        return nowMin >= bs && nowMin < be;
      });
      const busyList = [
        ...(busyForTech.get(t.id) ?? []),
        ...(busyByName.get(t.name) ?? []),
      ];
      const busyUnique = Array.from(new Set(busyList));
      const nSubs = subCount.get(t.id) ?? 0;
      const last = lastByTech.get(t.id) ?? null;
      return {
        id: t.id,
        name: t.name,
        initials: t.initials,
        color: t.color,
        hasAuthAccount: !!t.auth_user_id,
        lastSignInAt: t.auth_user_id ? lastSignIn.get(t.auth_user_id) ?? null : null,
        pushSubscriptions: nSubs,
        inShift,
        onBreak,
        busyOnMachines: busyUnique,
        eligibleNow: inShift && !onBreak && busyUnique.length === 0 && nSubs > 0,
        notifsToday: today.get(t.id) ?? 0,
        notifsLast7d: week.get(t.id) ?? 0,
        lastNotifAt: last?.sent_at ?? null,
        lastNotifMachine: last ? machineNameById.get(last.machine_id) ?? null : null,
      };
    });

    return { rows, generatedAt: new Date().toISOString() };
  });

// -----------------------------------------------------------------------------
// KPIs
// -----------------------------------------------------------------------------

export type TechKpi = {
  technicianId: string | null;
  technicianName: string;
  interventions: number;
  mttaSeconds: number | null;   // median acknowledge - breakdown
  mttrSeconds: number | null;   // median closed - acknowledged
  soloShare: number;            // fraction where they were the only tech named
  totalRepairMinutes: number;
  notificationsReceived: number;
  escalationsReceived: number;
  ackRate: number | null;       // interventions_after_notif / notificationsReceived  (approx)
};

export type KpiResult = {
  from: string;
  to: string;
  summary: {
    interventions: number;
    mttaSeconds: number | null;
    mttrSeconds: number | null;
    escalationRate: number | null;
    notificationsSent: number;
  };
  perTech: TechKpi[];
  interventionsByDay: Array<{ date: string; count: number }>;
  interventionsByHour: Array<{ hour: number; count: number }>;
};

function median(arr: number[]): number | null {
  if (arr.length === 0) return null;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export const getTechnicianKpis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      fromIso: z.string(),
      toIso: z.string(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const from = data.fromIso;
    const to = data.toIso;

    const [{ data: reps }, { data: techs }, { data: notifs }] = await Promise.all([
      supabaseAdmin
        .from("repair_history")
        .select("id, breakdown_at, acknowledged_at, closed_at, technician_names, total_downtime_minutes, cancelled")
        .gte("closed_at", from)
        .lte("closed_at", to)
        .eq("cancelled", false),
      supabaseAdmin.from("technicians").select("id, name, active"),
      supabaseAdmin
        .from("technician_notifications")
        .select("technician_id, kind, sent_at")
        .gte("sent_at", from)
        .lte("sent_at", to),
    ]);

    const repairs = (reps ?? []) as Array<{
      id: string; breakdown_at: string; acknowledged_at: string; closed_at: string;
      technician_names: string[]; total_downtime_minutes: number;
    }>;
    const techList = (techs ?? []) as Array<{ id: string; name: string; active: boolean }>;
    const techByName = new Map(techList.map((t) => [t.name, t]));

    // Global summary
    const mttas: number[] = [];
    const mttrs: number[] = [];
    for (const r of repairs) {
      const bd = new Date(r.breakdown_at).getTime();
      const ack = new Date(r.acknowledged_at).getTime();
      const cl = new Date(r.closed_at).getTime();
      if (ack > bd) mttas.push((ack - bd) / 1000);
      if (cl > ack) mttrs.push((cl - ack) / 1000);
    }

    const notifList = (notifs ?? []) as Array<{ technician_id: string; kind: string; sent_at: string }>;
    const escalations = notifList.filter((n) => n.kind === "escalation").length;
    const initials = notifList.filter((n) => n.kind === "initial").length;

    // Per-tech aggregates
    const perTechMap = new Map<string, {
      name: string; id: string | null;
      mtta: number[]; mttr: number[];
      count: number; solo: number; totalMin: number;
      notifs: number; escalations: number;
    }>();
    const ensure = (name: string) => {
      let e = perTechMap.get(name);
      if (!e) {
        const t = techByName.get(name);
        e = { name, id: t?.id ?? null, mtta: [], mttr: [], count: 0, solo: 0, totalMin: 0, notifs: 0, escalations: 0 };
        perTechMap.set(name, e);
      }
      return e;
    };

    for (const r of repairs) {
      const names = r.technician_names ?? [];
      const shareMin = names.length > 0 ? r.total_downtime_minutes / names.length : 0;
      for (const nm of names) {
        const e = ensure(nm);
        e.count++;
        if (names.length === 1) e.solo++;
        const bd = new Date(r.breakdown_at).getTime();
        const ack = new Date(r.acknowledged_at).getTime();
        const cl = new Date(r.closed_at).getTime();
        if (ack > bd) e.mtta.push((ack - bd) / 1000);
        if (cl > ack) e.mttr.push((cl - ack) / 1000);
        e.totalMin += shareMin;
      }
    }
    // Attach notifications by technician id
    const notifByTech = new Map<string, { total: number; escalations: number }>();
    for (const n of notifList) {
      const cur = notifByTech.get(n.technician_id) ?? { total: 0, escalations: 0 };
      cur.total++;
      if (n.kind === "escalation") cur.escalations++;
      notifByTech.set(n.technician_id, cur);
    }
    // Also add rows for techs with notifs but no repairs
    for (const t of techList) {
      const nb = notifByTech.get(t.id);
      if (nb && !perTechMap.has(t.name)) {
        perTechMap.set(t.name, { name: t.name, id: t.id, mtta: [], mttr: [], count: 0, solo: 0, totalMin: 0, notifs: nb.total, escalations: nb.escalations });
      } else if (nb && perTechMap.has(t.name)) {
        const e = perTechMap.get(t.name)!;
        e.notifs = nb.total;
        e.escalations = nb.escalations;
      }
    }

    const perTech: TechKpi[] = Array.from(perTechMap.values()).map((e) => ({
      technicianId: e.id,
      technicianName: e.name,
      interventions: e.count,
      mttaSeconds: median(e.mtta),
      mttrSeconds: median(e.mttr),
      soloShare: e.count > 0 ? e.solo / e.count : 0,
      totalRepairMinutes: Math.round(e.totalMin),
      notificationsReceived: e.notifs,
      escalationsReceived: e.escalations,
      ackRate: e.notifs > 0 ? Math.min(1, e.count / e.notifs) : null,
    }));
    perTech.sort((a, b) => b.interventions - a.interventions);

    // Time series
    const byDay = new Map<string, number>();
    const byHour = new Map<number, number>();
    for (const r of repairs) {
      const d = new Date(r.closed_at);
      const dateKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      }).format(d);
      byDay.set(dateKey, (byDay.get(dateKey) ?? 0) + 1);
      const hourStr = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d);
      const h = parseInt(hourStr, 10) % 24;
      byHour.set(h, (byHour.get(h) ?? 0) + 1);
    }
    const interventionsByDay = Array.from(byDay.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const interventionsByHour = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: byHour.get(h) ?? 0 }));

    const result: KpiResult = {
      from, to,
      summary: {
        interventions: repairs.length,
        mttaSeconds: median(mttas),
        mttrSeconds: median(mttrs),
        escalationRate: initials > 0 ? escalations / initials : null,
        notificationsSent: notifList.length,
      },
      perTech,
      interventionsByDay,
      interventionsByHour,
    };
    return result;
  });

// -----------------------------------------------------------------------------
// Notification KPIs
// -----------------------------------------------------------------------------

export type NotifTechKpi = {
  technicianId: string;
  technicianName: string;
  initialReceived: number;
  responded: number;
  missed: number;
  missRate: number | null;
  medianResponseMin: number | null;
  missedList: Array<{ interventionId: string; machine: string; sentAt: string; result: string }>;
};

export type NotifKpiResult = {
  from: string;
  to: string;
  summary: {
    interventions: number;
    escalatedInterventions: number;
    escalationRate: number | null;
    initialCounted: number;
    initialResponded: number;
    initialMissed: number;
    responseRate: number | null;
  };
  perTech: NotifTechKpi[];
};

export const getNotificationKpis = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ fromIso: z.string(), toIso: z.string() }).parse(input))
  .handler(async ({ data, context }): Promise<NotifKpiResult> => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { analyzeInitialNotifications, isMissed } = await import("./intervention");
    const historySince = new Date(new Date(data.fromIso).getTime() - 30 * 86400000).toISOString();
    const [{ data: notifs }, { data: history }, { data: machines }, { data: techs }] = await Promise.all([
      supabaseAdmin.from("technician_notifications").select("id, technician_id, machine_id, kind, sent_at")
        .gte("sent_at", data.fromIso).lte("sent_at", data.toIso).order("sent_at", { ascending: false }),
      supabaseAdmin.from("repair_history").select("id, machine_id, breakdown_at, acknowledged_at, closed_at, technician_names, cancelled")
        .gte("breakdown_at", historySince),
      supabaseAdmin.from("machines").select("id, name, breakdown_started_at, acknowledged_at, technician_names, escalated_at"),
      supabaseAdmin.from("technicians").select("id, name"),
    ]);
    const techName = new Map((techs ?? []).map((t) => [t.id as string, t.name as string]));
    const machineName = new Map((machines ?? []).map((m) => [m.id as number, m.name as string]));
    const records = analyzeInitialNotifications(
      (notifs ?? []) as never, (history ?? []) as never, (machines ?? []) as never, techName,
    ).filter((r) => r.result !== "Cancelled" && r.result !== "Pending" && r.result !== "Unknown");

    const per = new Map<string, NotifTechKpi & { mins: number[] }>();
    const intv = new Map<string, boolean>();
    for (const r of records) {
      intv.set(r.interventionId, (intv.get(r.interventionId) ?? false) || r.result === "Missed – Escalated");
      let e = per.get(r.technicianId);
      if (!e) {
        e = { technicianId: r.technicianId, technicianName: r.technicianName, initialReceived: 0, responded: 0, missed: 0, missRate: null, medianResponseMin: null, missedList: [], mins: [] };
        per.set(r.technicianId, e);
      }
      e.initialReceived++;
      if (r.result === "Responded") { e.responded++; if (r.responseMin != null) e.mins.push(r.responseMin); }
      else if (isMissed(r.result)) {
        e.missed++;
        e.missedList.push({ interventionId: r.interventionId, machine: machineName.get(r.machineId) ?? `Machine ${r.machineId}`, sentAt: r.sentAt, result: r.result });
      }
    }
    const perTech: NotifTechKpi[] = [...per.values()].map(({ mins, ...e }) => ({
      ...e,
      missRate: e.initialReceived ? e.missed / e.initialReceived : null,
      medianResponseMin: median(mins),
    })).sort((a, b) => (b.missRate ?? 0) - (a.missRate ?? 0) || b.missed - a.missed);

    const interventions = intv.size;
    const escalatedInterventions = [...intv.values()].filter(Boolean).length;
    const initialResponded = records.filter((r) => r.result === "Responded").length;
    return {
      from: data.fromIso, to: data.toIso,
      summary: {
        interventions, escalatedInterventions,
        escalationRate: interventions ? escalatedInterventions / interventions : null,
        initialCounted: records.length, initialResponded,
        initialMissed: records.length - initialResponded,
        responseRate: records.length ? initialResponded / records.length : null,
      },
      perTech,
    };
  });
