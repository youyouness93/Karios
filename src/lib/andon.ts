import { supabase } from "@/integrations/supabase/client";

export type MachineStatus = "running" | "down" | "under_repair" | "pm";
/**
 * Free-form per organization (e.g. "shears", "packaging_line"). A few common
 * keys have nicer labels in KNOWN_CATEGORIES; anything else is humanized.
 */
export type MachineCategory = string;

export const MAX_TECHNICIANS = 3;

export const MACHINE_AREAS_SHEARS = [
  "Dumping Arms",
  "Electrical System",
  "Hydraulic System",
  "Infeed Chain Conveyor",
  "Intermediate rollers",
  "Loading Racks",
  "Lubrication System",
  "Outfeed Conveyor",
  "Pneumatic System",
  "Pockets",
  "PLC & Controls",
  "Scanner",
  "Shear",
  "Stoppers",
];

export const MACHINE_AREAS_TWIN_MASTER = [
  "Bending Device",
  "Cutter",
  "Electrical System",
  "Feeding Unit",
  "Hydraulic system",
  "PC control",
  "Pneumatic system",
  "Pre feeding system",
  "Scanner",
  "Straightening device 1",
  "Straightening device 2",
];

export const MACHINE_AREAS_BARWISER = [
  "Bending group",
  "Electrical system",
  "Feed unit",
  "Infeed Rack",
  "PLC & Controls",
  "Pneumatic system",
  "Primary pulling unit",
  "Scanner",
  "Secondary pulling unit",
];

/** @deprecated use getMachineAreas(machine) */
export const MACHINE_AREAS = MACHINE_AREAS_SHEARS;

export function getMachineAreas(machine: {
  name: string;
  category: MachineCategory;
  areas?: string[] | null;
}): string[] | null {
  if (Array.isArray(machine.areas) && machine.areas.length > 0) return machine.areas;
  if (machine.category === "shears") return MACHINE_AREAS_SHEARS;
  if (/twin\s*master/i.test(machine.name)) return MACHINE_AREAS_TWIN_MASTER;
  if (/barwiser/i.test(machine.name)) return MACHINE_AREAS_BARWISER;
  return null;
}

export const CLOSURE_CHECKLIST = [
  "Work area cleaned",
  "Used parts discarded",
  "Machine tested with operator",
  "Tools & equipment put away",
] as const;

export const PROBLEM_TYPES = [
  "Mechanical",
  "Electrical",
  "Hydraulic",
  "Pneumatic",
  "Automation",
  "Misuse",
  "False Alarm",
];

export const TECHNICIANS = [
  "Andrew Stoddard",
  "Ananth",
  "Efren Meneses",
  "Gopal Ghelani",
  "Leon",
  "Parkash Jungu",
  "Peter",
];

export interface Machine {
  id: number;
  name: string;
  status: MachineStatus;
  category: MachineCategory;
  breakdown_started_at: string | null;
  acknowledged_at: string | null;
  technician_names: string[];
  reported_area: string | null;
  reported_symptom: string | null;
  assigned_technician_ids: string[];
  assigned_at: string | null;
  escalated_at?: string | null;
  updated_at: string;
  station_id?: string | null;
  machine_type?: string | null;
  areas?: string[] | null;
}

export interface OperatorSymptom {
  code: string;
  label: string;
  suggestedProblemType: string | null;
}

export const OPERATOR_SYMPTOMS: OperatorSymptom[] = [
  { code: "wont_start", label: "Won't start", suggestedProblemType: "Electrical" },
  { code: "noise", label: "Strange noise", suggestedProblemType: "Mechanical" },
  { code: "leak", label: "Leak", suggestedProblemType: "Hydraulic" },
  { code: "smoke", label: "Smoke / burning", suggestedProblemType: "Electrical" },
  { code: "alarm", label: "Alarm / error", suggestedProblemType: "Automation" },
  { code: "jammed", label: "Stuck / jammed", suggestedProblemType: "Mechanical" },
  { code: "other", label: "Other", suggestedProblemType: null },
];

export function symptomLabel(code: string | null | undefined): string | null {
  if (!code) return null;
  return OPERATOR_SYMPTOMS.find((s) => s.code === code)?.label ?? null;
}

export function symptomToProblemType(code: string | null | undefined): string | null {
  if (!code) return null;
  return OPERATOR_SYMPTOMS.find((s) => s.code === code)?.suggestedProblemType ?? null;
}

export type CategoryMeta = { key: MachineCategory; label: string; boardTitle: string };

export const KNOWN_CATEGORIES: CategoryMeta[] = [
  { key: "shears", label: "Shears", boardTitle: "Shears Andon Board" },
  { key: "stirrups", label: "Stirrups", boardTitle: "Stirrups Andon Board" },
  { key: "benders", label: "Benders", boardTitle: "Benders Andon Board" },
  { key: "double_benders", label: "Double Benders", boardTitle: "Double Benders Andon Board" },
  { key: "crane", label: "Cranes", boardTitle: "Cranes Andon Board" },
  { key: "other", label: "Other Equipment", boardTitle: "Other Equipment Board" },
];

/** Normalizes what an admin types into a category key: "Packaging Line" -> "packaging_line". */
export function categoryKey(input: string): string {
  return input.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50) || "other";
}

export function categoryMeta(cat: string): CategoryMeta {
  const known = KNOWN_CATEGORIES.find((c) => c.key === cat);
  if (known) return known;
  const words = cat.replace(/_/g, " ").trim();
  const label = words ? words.charAt(0).toUpperCase() + words.slice(1) : "Other";
  return { key: cat, label, boardTitle: `${label} Board` };
}

/** Categories actually used by these machines, known ones first (in their usual order). */
export function categoriesOf(machines: { category: string }[] | null | undefined): CategoryMeta[] {
  const used = Array.from(new Set((machines ?? []).map((m) => m.category || "other")));
  const order = (k: string) => {
    const i = KNOWN_CATEGORIES.findIndex((c) => c.key === k);
    return i === -1 ? KNOWN_CATEGORIES.length : i;
  };
  used.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  return used.map(categoryMeta);
}

export const MACHINE_IDS = Array.from({ length: 12 }, (_, i) => i + 1);

export function formatTime(iso: string | null): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function minutesBetween(a: string, b: string): number {
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
}

export function formatTechnicians(names: string[] | null | undefined): string {
  if (!names || names.length === 0) return "";
  return names.join(", ");
}

function sanitizeTechnicians(names: string[]): string[] {
  const cleaned = names.map((n) => n.trim()).filter((n) => n.length > 0);
  const unique: string[] = [];
  for (const n of cleaned) if (!unique.includes(n)) unique.push(n);
  return unique.slice(0, MAX_TECHNICIANS);
}

export async function fetchMachines(): Promise<Machine[]> {
  const { data, error } = await supabase.from("machines").select("*").order("id");
  if (error) throw error;
  return (data ?? []) as unknown as Machine[];
}

export async function fetchMachinesByCategory(category: MachineCategory): Promise<Machine[]> {
  const { data, error } = await supabase.from("machines").select("*").eq("category", category).order("id");
  if (error) throw error;
  return (data ?? []) as unknown as Machine[];
}

export async function fetchMachine(id: number): Promise<Machine | null> {
  const { data, error } = await supabase.from("machines").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as unknown as Machine) ?? null;
}

export async function declareBreakdown(
  id: number,
  payload?: { area?: string | null; symptom?: string | null } | null,
): Promise<void> {
  const now = new Date().toISOString();
  const { error, data } = await supabase
    .from("machines")
    .update({
      status: "down",
      breakdown_started_at: now,
      acknowledged_at: null,
      technician_names: [],
      reported_area: payload?.area?.trim() || null,
      reported_symptom: payload?.symptom?.trim() || null,
      updated_at: now,
    } as never)
    .eq("id", id)
    .eq("status", "running")
    .select();
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Machine is not in RUNNING state.");
}

export async function acknowledgeBreakdown(id: number, technicianNames: string[]): Promise<void> {
  const names = sanitizeTechnicians(technicianNames);
  if (names.length === 0) throw new Error("At least one technician is required.");
  const now = new Date().toISOString();
  const { error, data } = await supabase
    .from("machines")
    .update({
      status: "under_repair",
      acknowledged_at: now,
      technician_names: names,
      updated_at: now,
    } as never)
    .eq("id", id)
    .eq("status", "down")
    .select();
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Machine is not in DOWN state.");
}

export async function updateTechnicians(id: number, technicianNames: string[]): Promise<void> {
  const names = sanitizeTechnicians(technicianNames);
  if (names.length === 0) throw new Error("At least one technician is required.");
  const now = new Date().toISOString();
  const { error, data } = await supabase
    .from("machines")
    .update({ technician_names: names, updated_at: now } as never)
    .eq("id", id)
    .eq("status", "under_repair")
    .select();
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Machine is not under repair.");
}

export async function closeRepair(
  id: number,
  description: string,
  extras?: { machineArea?: string | null; problemType?: string | null; closureNotes?: string | null },
): Promise<string> {
  const trimmed = description.trim();
  if (!trimmed) throw new Error("Repair description is required.");

  const current = await fetchMachine(id);
  if (!current || current.status !== "under_repair") {
    throw new Error("Machine is not under repair.");
  }
  if (!current.breakdown_started_at || !current.acknowledged_at || !current.technician_names?.length) {
    throw new Error("Machine repair data is incomplete.");
  }

  const now = new Date().toISOString();
  const downtime = minutesBetween(current.breakdown_started_at, now);

  const { data: histRow, error: histErr } = await supabase
    .from("repair_history")
    .insert({
      machine_id: id,
      breakdown_at: current.breakdown_started_at,
      acknowledged_at: current.acknowledged_at,
      closed_at: now,
      technician_names: current.technician_names,
      repair_description: trimmed.slice(0, 500),
      total_downtime_minutes: downtime,
      machine_area: extras?.machineArea?.trim() || null,
      problem_type: extras?.problemType?.trim() || null,
      closure_notes: extras?.closureNotes?.trim() || null,
      reported_area: current.reported_area ?? null,
      reported_symptom: current.reported_symptom ?? null,
    } as never)
    .select("id")
    .single();
  if (histErr) throw histErr;

  const { error, data } = await supabase
    .from("machines")
    .update({
      status: "running",
      breakdown_started_at: null,
      acknowledged_at: null,
      technician_names: [],
      reported_area: null,
      reported_symptom: null,
      assigned_technician_ids: [],
      assigned_at: null,
      updated_at: now,
    } as never)
    .eq("id", id)
    .eq("status", "under_repair")
    .select();
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Machine state changed during close.");

  return (histRow as { id: string }).id;
}

export async function attachMaintainxWorkOrder(repairId: string, workOrderId: number): Promise<void> {
  const { error } = await supabase
    .from("repair_history")
    .update({ maintainx_work_order_id: workOrderId } as never)
    .eq("id", repairId);
  if (error) throw error;
}

export interface RepairRecord {
  id: string;
  machine_id: number;
  breakdown_at: string;
  acknowledged_at: string;
  closed_at: string;
  technician_names: string[];
  machine_area: string | null;
  problem_type: string | null;
  repair_description: string;
  closure_notes: string | null;
  total_downtime_minutes: number;
  maintainx_work_order_id: number | null;
  cancelled: boolean;
  cancelled_by: string | null;
}

export async function fetchRepairsForDay(date: Date): Promise<RepairRecord[]> {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const { data, error } = await supabase
    .from("repair_history")
    .select("*")
    .gte("closed_at", start.toISOString())
    .lt("closed_at", end.toISOString())
    .order("closed_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as RepairRecord[];
}

/** All repair_history rows whose [acknowledged_at, closed_at] interval intersects the given local day. */
export async function fetchRepairHistoryIntersectingDay(date: Date): Promise<RepairRecord[]> {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const { data, error } = await supabase
    .from("repair_history")
    .select("*")
    .lt("acknowledged_at", end.toISOString())
    .gte("closed_at", start.toISOString())
    .order("acknowledged_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as RepairRecord[];
}

/** Repairs closed within [from, to] (inclusive days) where the tech name appears in technician_names. */
export async function fetchRepairHistoryForTechnician(
  technicianName: string,
  from: Date,
  to: Date,
): Promise<RepairRecord[]> {
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);
  const { data, error } = await supabase
    .from("repair_history")
    .select("*")
    .gte("closed_at", start.toISOString())
    .lt("closed_at", end.toISOString())
    .contains("technician_names", [technicianName])
    .order("closed_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as RepairRecord[];
}

/** All repairs closed within [from, to] (inclusive days), across every machine and technician. */
export async function fetchRepairHistoryRange(from: Date, to: Date): Promise<RepairRecord[]> {
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 1);
  const { data, error } = await supabase
    .from("repair_history")
    .select("*")
    .gte("closed_at", start.toISOString())
    .lt("closed_at", end.toISOString())
    .order("closed_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as RepairRecord[];
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

export function toDateParam(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseDateParam(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}
