import { supabase } from "@/integrations/supabase/client";
import type { Machine } from "@/lib/andon";

import { tx } from "@/lib/i18n";
export interface Technician {
  id: string;
  name: string;
  initials: string;
  color: string;
  active: boolean;
  shift_start: string; // "HH:MM:SS" or "HH:MM"
  shift_end: string;
  works_sun: boolean;
  works_mon: boolean;
  works_tue: boolean;
  works_wed: boolean;
  works_thu: boolean;
  works_fri: boolean;
  works_sat: boolean;
  // Profile (added with technician accounts)
  phone?: string | null;
  email?: string | null;
  hire_date?: string | null; // YYYY-MM-DD
  specialty?: "electrician" | "mechanic" | null;
  employee_id?: string | null;
  photo_url?: string | null;
  auth_user_id?: string | null;
}

export interface TechnicianBreak {
  id: string;
  technician_id: string;
  label: string;
  start_time: string;
  end_time: string;
}

export type TechnicianStatus = "available" | "busy" | "on_break" | "off_shift";

export interface TechnicianStatusInfo {
  status: TechnicianStatus;
  /** Machines this tech is currently repairing (busy only). */
  machines: { id: number; name: string; sinceMinutes: number }[];
  /** Active break (on_break only). */
  activeBreak?: TechnicianBreak;
  /** Next shift start description (off_shift only). */
  nextShiftLabel?: string;
}

export const PALETTE = [
  "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6",
  "#ec4899", "#ef4444", "#14b8a6", "#f97316",
  "#06b6d4", "#84cc16", "#a855f7", "#eab308",
];

export const DAY_KEYS = ["works_sun","works_mon","works_tue","works_wed","works_thu","works_fri","works_sat"] as const;
export const DAY_SHORT = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d) => tx(d));

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** "HH:MM:SS" or "HH:MM" -> minutes since 00:00 */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function formatHm(t: string): string {
  return t.slice(0, 5);
}

export function worksOnDay(tech: Technician, dayIdx: number): boolean {
  return Boolean(tech[DAY_KEYS[dayIdx]]);
}

/** Returns true if `now` is within the (possibly overnight) shift window. */
export function isWithinShift(tech: Technician, now: Date): boolean {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = timeToMinutes(tech.shift_start);
  const end = timeToMinutes(tech.shift_end);
  const dow = now.getDay(); // 0 = Sun

  if (end > start) {
    // Same-day shift
    return worksOnDay(tech, dow) && nowMin >= start && nowMin < end;
  }
  // Overnight: today's shift covers [start, 24h) and tomorrow's covers [0, end)
  if (nowMin >= start && worksOnDay(tech, dow)) return true;
  const yesterdayDow = (dow + 6) % 7;
  if (nowMin < end && worksOnDay(tech, yesterdayDow)) return true;
  return false;
}

export function activeBreakNow(breaks: TechnicianBreak[], now: Date): TechnicianBreak | undefined {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return breaks.find((b) => {
    const s = timeToMinutes(b.start_time);
    const e = timeToMinutes(b.end_time);
    return nowMin >= s && nowMin < e;
  });
}

export function computeStatus(
  tech: Technician,
  breaks: TechnicianBreak[],
  machines: Machine[],
  now: Date,
): TechnicianStatusInfo {
  // Busy beats everything (visibility of in-progress work matters most)
  const busyMachines = machines
    .filter((m) => m.status === "under_repair" && (m.technician_names ?? []).includes(tech.name))
    .map((m) => ({
      id: m.id,
      name: m.name,
      sinceMinutes: m.acknowledged_at
        ? Math.max(0, Math.round((now.getTime() - new Date(m.acknowledged_at).getTime()) / 60000))
        : 0,
    }));
  if (busyMachines.length > 0) return { status: "busy", machines: busyMachines };

  if (!isWithinShift(tech, now)) {
    return { status: "off_shift", machines: [], nextShiftLabel: nextShiftLabel(tech, now) };
  }

  const br = activeBreakNow(breaks, now);
  if (br) return { status: "on_break", machines: [], activeBreak: br };

  return { status: "available", machines: [] };
}

function nextShiftLabel(tech: Technician, now: Date): string {
  // Find the next day (incl. today if shift hasn't started yet) on which they work
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = timeToMinutes(tech.shift_start);
  const dow = now.getDay();
  for (let offset = 0; offset < 8; offset++) {
    const d = (dow + offset) % 7;
    if (!worksOnDay(tech, d)) continue;
    if (offset === 0 && nowMin >= start) continue;
    const day = offset === 0 ? tx("today") : offset === 1 ? tx("tomorrow") : DAY_SHORT[d];
    return `${formatHm(tech.shift_start)} ${day}`;
  }
  return "—";
}

// ---------- CRUD ----------

export async function fetchTechnicians(): Promise<Technician[]> {
  const { data, error } = await supabase.from("technicians").select("*").order("name");
  if (error) throw error;
  return (data ?? []) as unknown as Technician[];
}

export async function fetchBreaks(): Promise<TechnicianBreak[]> {
  const { data, error } = await supabase.from("technician_breaks").select("*").order("start_time");
  if (error) throw error;
  return (data ?? []) as unknown as TechnicianBreak[];
}

export async function fetchActiveTechnicianNames(): Promise<string[]> {
  const { data, error } = await supabase
    .from("technicians")
    .select("name")
    .eq("active", true)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((r: { name: string }) => r.name);
}

export interface TechnicianInput {
  name: string;
  initials: string;
  color: string;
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
}

export async function createTechnician(input: TechnicianInput): Promise<Technician> {
  const { data, error } = await supabase
    .from("technicians")
    .insert(input as never)
    .select()
    .single();
  if (error) throw error;
  return data as unknown as Technician;
}

export async function updateTechnician(id: string, input: Partial<TechnicianInput>): Promise<void> {
  const { error } = await supabase.from("technicians").update(input as never).eq("id", id);
  if (error) throw error;
}

export async function deleteTechnician(id: string): Promise<void> {
  const { error } = await supabase.from("technicians").delete().eq("id", id);
  if (error) throw error;
}

export interface BreakInput {
  technician_id: string;
  label: string;
  start_time: string;
  end_time: string;
}

export async function createBreak(input: BreakInput): Promise<void> {
  const { error } = await supabase.from("technician_breaks").insert(input as never);
  if (error) throw error;
}

export async function deleteBreak(id: string): Promise<void> {
  const { error } = await supabase.from("technician_breaks").delete().eq("id", id);
  if (error) throw error;
}

export async function replaceBreaksForTech(
  techId: string,
  breaks: Omit<BreakInput, "technician_id">[],
): Promise<void> {
  const { error: delErr } = await supabase.from("technician_breaks").delete().eq("technician_id", techId);
  if (delErr) throw delErr;
  if (breaks.length === 0) return;
  const rows = breaks.map((b) => ({ ...b, technician_id: techId }));
  const { error } = await supabase.from("technician_breaks").insert(rows as never);
  if (error) throw error;
}

// ---------- Exceptions ----------

export type ExceptionKind = "add_work_day" | "absence" | "override_hours" | "override_breaks";

export interface TechnicianException {
  id: string;
  technician_id: string;
  date: string; // "YYYY-MM-DD"
  kind: ExceptionKind;
  shift_start: string | null;
  shift_end: string | null;
  reason: string | null;
}

export interface ExceptionBreak {
  id: string;
  exception_id: string;
  label: string;
  start_time: string;
  end_time: string;
}

export interface ExceptionWithBreaks extends TechnicianException {
  breaks: ExceptionBreak[];
}

/** YYYY-MM-DD in local time */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function fetchExceptions(fromDate?: string, toDate?: string): Promise<TechnicianException[]> {
  let q = supabase.from("technician_exceptions").select("*").order("date");
  if (fromDate) q = q.gte("date", fromDate);
  if (toDate) q = q.lte("date", toDate);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as TechnicianException[];
}

export async function fetchExceptionBreaks(exceptionIds: string[]): Promise<ExceptionBreak[]> {
  if (exceptionIds.length === 0) return [];
  const { data, error } = await supabase
    .from("technician_exception_breaks")
    .select("*")
    .in("exception_id", exceptionIds)
    .order("start_time");
  if (error) throw error;
  return (data ?? []) as unknown as ExceptionBreak[];
}

export interface ExceptionInput {
  technician_id: string;
  date: string;
  kind: ExceptionKind;
  shift_start: string | null;
  shift_end: string | null;
  reason: string | null;
  breaks: { label: string; start_time: string; end_time: string }[];
}

/** Upsert exception (one row per tech+date) and replace its breaks atomically-ish. */
export async function saveException(input: ExceptionInput): Promise<void> {
  // Try to find existing for (tech, date)
  const { data: existing, error: findErr } = await supabase
    .from("technician_exceptions")
    .select("id")
    .eq("technician_id", input.technician_id)
    .eq("date", input.date)
    .maybeSingle();
  if (findErr) throw findErr;

  let exceptionId: string;
  const row = {
    technician_id: input.technician_id,
    date: input.date,
    kind: input.kind,
    shift_start: input.shift_start,
    shift_end: input.shift_end,
    reason: input.reason,
  };
  if (existing?.id) {
    const { error } = await supabase.from("technician_exceptions").update(row as never).eq("id", existing.id);
    if (error) throw error;
    exceptionId = existing.id;
    const { error: delErr } = await supabase
      .from("technician_exception_breaks")
      .delete()
      .eq("exception_id", existing.id);
    if (delErr) throw delErr;
  } else {
    const { data, error } = await supabase
      .from("technician_exceptions")
      .insert(row as never)
      .select("id")
      .single();
    if (error) throw error;
    exceptionId = (data as { id: string }).id;
  }

  if (input.breaks.length > 0) {
    const rows = input.breaks.map((b) => ({
      exception_id: exceptionId,
      label: b.label || tx("Break"),
      start_time: b.start_time,
      end_time: b.end_time,
    }));
    const { error } = await supabase.from("technician_exception_breaks").insert(rows as never);
    if (error) throw error;
  }
}

/** An absence with a time window (only part of the day). */
export function isPartialAbsence(e: Pick<TechnicianException, "kind" | "shift_start" | "shift_end"> | undefined): boolean {
  return !!e && e.kind === "absence" && !!e.shift_start && !!e.shift_end;
}

export function isInAbsenceWindow(e: Pick<TechnicianException, "shift_start" | "shift_end">, nowMin: number): boolean {
  if (!e.shift_start || !e.shift_end) return true;
  const s = timeToMinutes(e.shift_start);
  const en = timeToMinutes(e.shift_end);
  return en > s ? nowMin >= s && nowMin < en : nowMin >= s || nowMin < en;
}

/** List YYYY-MM-DD keys between two dates inclusive, optionally skipping the tech's days off. */
export function datesInRange(from: Date, to: Date, tech?: Technician, skipOff = false): string[] {
  const out: string[] = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  let guard = 0;
  while (d <= end && guard++ < 400) {
    if (!(skipOff && tech && !worksOnDay(tech, d.getDay()))) out.push(toDateKey(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export async function saveExceptionRange(dates: string[], input: Omit<ExceptionInput, "date">): Promise<void> {
  for (const date of dates) await saveException({ ...input, date });
}

export async function deleteException(id: string): Promise<void> {
  const { error } = await supabase.from("technician_exceptions").delete().eq("id", id);
  if (error) throw error;
}

/** Pick the exception for a given (tech, date), if any. */
export function findException(
  exceptions: TechnicianException[],
  techId: string,
  dateKey: string,
): TechnicianException | undefined {
  return exceptions.find((e) => e.technician_id === techId && e.date === dateKey);
}

/**
 * Resolve the effective shift window + breaks for a tech on a given day.
 * Returns null if the tech is absent or not scheduled at all that day.
 */
export function resolveEffectiveDay(
  tech: Technician,
  recurringBreaks: TechnicianBreak[],
  exception: TechnicianException | undefined,
  exceptionBreaks: ExceptionBreak[],
  date: Date,
): {
  shift_start: string;
  shift_end: string;
  breaks: { start_time: string; end_time: string; label: string }[];
  isException: boolean;
  absence?: { reason: string | null };
} | null {
  if (exception?.kind === "absence" && !isPartialAbsence(exception)) {
    return null;
  }
  if (exception?.kind === "absence") {
    // Partial absence: normal schedule, absence window shown separately.
    exception = undefined;
  }
  const dow = date.getDay();
  const worksToday = worksOnDay(tech, dow);

  if (exception?.kind === "add_work_day" || exception?.kind === "override_hours") {
    const start = exception.shift_start ?? tech.shift_start;
    const end = exception.shift_end ?? tech.shift_end;
    const breaks =
      exceptionBreaks.length > 0
        ? exceptionBreaks.map((b) => ({ start_time: b.start_time, end_time: b.end_time, label: b.label }))
        : recurringBreaks.map((b) => ({ start_time: b.start_time, end_time: b.end_time, label: b.label }));
    return { shift_start: start, shift_end: end, breaks, isException: true };
  }

  if (exception?.kind === "override_breaks") {
    if (!worksToday) return null;
    return {
      shift_start: tech.shift_start,
      shift_end: tech.shift_end,
      breaks: exceptionBreaks.map((b) => ({ start_time: b.start_time, end_time: b.end_time, label: b.label })),
      isException: true,
    };
  }

  if (!worksToday) return null;
  return {
    shift_start: tech.shift_start,
    shift_end: tech.shift_end,
    breaks: recurringBreaks.map((b) => ({ start_time: b.start_time, end_time: b.end_time, label: b.label })),
    isException: false,
  };
}

/** Status with exceptions taken into account. */
export function computeStatusWithExceptions(
  tech: Technician,
  recurringBreaks: TechnicianBreak[],
  exception: TechnicianException | undefined,
  exceptionBreaks: ExceptionBreak[],
  machines: Machine[],
  now: Date,
): TechnicianStatusInfo & { isException: boolean; absenceReason?: string | null } {
  const busyMachines = machines
    .filter((m) => m.status === "under_repair" && (m.technician_names ?? []).includes(tech.name))
    .map((m) => ({
      id: m.id,
      name: m.name,
      sinceMinutes: m.acknowledged_at
        ? Math.max(0, Math.round((now.getTime() - new Date(m.acknowledged_at).getTime()) / 60000))
        : 0,
    }));
  if (busyMachines.length > 0) {
    return { status: "busy", machines: busyMachines, isException: !!exception };
  }

  if (exception?.kind === "absence") {
    const partial = isPartialAbsence(exception);
    const nowM = now.getHours() * 60 + now.getMinutes();
    if (!partial || isInAbsenceWindow(exception, nowM)) {
      const win = partial ? `${formatHm(exception.shift_start!)}–${formatHm(exception.shift_end!)}` : "";
      return {
        status: "off_shift",
        machines: [],
        nextShiftLabel: partial
          ? `Absent ${win}${exception.reason ? ` · ${exception.reason}` : ""}`
          : exception.reason ? `Absent · ${exception.reason}` : tx("Absent today"),
        isException: true,
        absenceReason: exception.reason,
      };
    }
  }

  const day = resolveEffectiveDay(tech, recurringBreaks, exception, exceptionBreaks, now);
  if (!day) {
    return {
      status: "off_shift",
      machines: [],
      nextShiftLabel: nextShiftLabel(tech, now),
      isException: !!exception,
    };
  }
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = timeToMinutes(day.shift_start);
  const end = timeToMinutes(day.shift_end);
  const inShift = end > start ? nowMin >= start && nowMin < end : nowMin >= start || nowMin < end;
  if (!inShift) {
    return {
      status: "off_shift",
      machines: [],
      nextShiftLabel: `${formatHm(day.shift_start)} ${tx("today")}`,
      isException: !!exception,
    };
  }
  const br = day.breaks.find((b) => {
    const s = timeToMinutes(b.start_time);
    const e = timeToMinutes(b.end_time);
    return nowMin >= s && nowMin < e;
  });
  if (br) {
    return {
      status: "on_break",
      machines: [],
      activeBreak: { id: "", technician_id: tech.id, label: br.label, start_time: br.start_time, end_time: br.end_time },
      isException: !!exception,
    };
  }
  return { status: "available", machines: [], isException: !!exception };
}
