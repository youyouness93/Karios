import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { analyzeInitialNotifications, interventionId, type HistLike, type MachineLike, type NotifLike, type InitialRecord } from "./intervention";
import { requireOrgAuth, assertAdmin } from "./org-middleware";
import type { OrgDb } from "./tenant.server";

// Google Sheets export goes through Lovable's connector gateway, which only
// works when LOVABLE_API_KEY and GOOGLE_SHEETS_API_KEY are set. Without them
// the sync is a no-op. Each organization chooses its own sheet (app_settings
// "sheet_id").
const GATEWAY = "https://connector-gateway.lovable.dev/google_sheets/v4";

function sheetsConfigured(): boolean {
  return Boolean(process.env.LOVABLE_API_KEY && process.env.GOOGLE_SHEETS_API_KEY);
}

export const getSheetId = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { data, error } = await context.db
      .from("app_settings")
      .select("value")
      .eq("key", "sheet_id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { sheetId: data?.value ?? "", configured: sheetsConfigured() };
  });

export const saveSheetId = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data: unknown) =>
    z.object({ sheetId: z.string().trim().max(200) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db
      .from("app_settings")
      .upsert(
        { key: "sheet_id", value: data.sheetId, updated_at: new Date().toISOString() },
        { onConflict: "organization_id,key" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

function makeFmt(tz: string) {
  const fmtParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
  return (iso: string | null | undefined): string => {
  if (!iso) return "";
  const p = Object.fromEntries(
    fmtParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  ) as Record<string, string>;
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
  };
}

async function fetchAll(db: OrgDb) {

  const [settings, machines, history] = await Promise.all([
    db.from("app_settings").select("value").eq("key", "sheet_id").maybeSingle(),
    db.from("machines").select("*").order("id"),
    db.from("repair_history").select("*").order("created_at", { ascending: false }),
  ]);

  if (settings.error) throw new Error(settings.error.message);
  if (machines.error) throw new Error(machines.error.message);
  if (history.error) throw new Error(history.error.message);

  const sheetId = (settings.data?.value ?? "").trim();
  return { sheetId, machines: machines.data ?? [], history: history.data ?? [] };
}

async function writeRange(sheetId: string, range: string, values: (string | number)[][]) {
  const url = `${GATEWAY}/spreadsheets/${sheetId}/values/${range}?valueInputOption=USER_ENTERED`;
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": process.env.GOOGLE_SHEETS_API_KEY ?? "",
    },
    body: JSON.stringify({ values }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Sheets ${range} ${res.status}: ${body.slice(0, 300)}`);
  }
}

async function clearRange(sheetId: string, range: string) {
  const url = `${GATEWAY}/spreadsheets/${sheetId}/values/${range}:clear`;
  await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": process.env.GOOGLE_SHEETS_API_KEY ?? "",
    },
  });
}

function gwHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.LOVABLE_API_KEY}`,
    "X-Connection-Api-Key": process.env.GOOGLE_SHEETS_API_KEY ?? "",
  };
}

async function ensureSheet(sheetId: string, title: string) {
  const meta = await fetch(`${GATEWAY}/spreadsheets/${sheetId}?fields=sheets.properties.title`, { headers: gwHeaders() });
  if (!meta.ok) throw new Error(`Sheets meta ${meta.status}: ${(await meta.text()).slice(0, 300)}`);
  const j = (await meta.json()) as { sheets?: { properties?: { title?: string } }[] };
  if (j.sheets?.some((s) => s.properties?.title === title)) return;
  const res = await fetch(`${GATEWAY}/spreadsheets/${sheetId}:batchUpdate`, {
    method: "POST",
    headers: gwHeaders(),
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
  });
  if (!res.ok) throw new Error(`Sheets addSheet ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

async function buildNotificationRows(
  db: OrgDb,
  timeZone: string,
  fmt: (iso: string | null | undefined) => string,
  machines: Array<Record<string, unknown>>,
  history: Array<Record<string, unknown>>,
  machineNameById: Map<number, string>,
) {
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const [notifs, techs] = await Promise.all([
    db.from("technician_notifications").select("id,technician_id,machine_id,kind,sent_at").gte("sent_at", since).order("sent_at", { ascending: false }).limit(20000),
    db.from("technicians").select("id,name"),
  ]);
  if (notifs.error) throw new Error(notifs.error.message);
  const techName = new Map((techs.data ?? []).map((t) => [t.id, t.name]));
  const records = analyzeInitialNotifications(
    (notifs.data ?? []) as NotifLike[],
    history as unknown as HistLike[],
    machines as unknown as MachineLike[],
    techName,
    timeZone,
  );
  const rows: (string | number)[][] = [[
    "Intervention ID", "Machine", "Breakdown At", "Notified Tech", "Notified At",
    "Acknowledged At", "Acknowledged By", "Response (min)", "Result",
  ]];
  for (const r of records) {
    rows.push([
      r.interventionId, machineNameById.get(r.machineId) ?? `Machine ${r.machineId}`,
      fmt(r.breakdownAt), r.technicianName, fmt(r.sentAt), fmt(r.ackAt), r.ackBy.join(", "),
      r.responseMin ?? "", r.result,
    ]);
  }
  return { rows, records };
}

function buildKpiRows(records: InitialRecord[]): (string | number)[][] {
  const counted = records.filter((r) => r.result !== "Cancelled" && r.result !== "Pending" && r.result !== "Unknown");
  const per = new Map<string, { recv: number; ok: number; missed: number; mins: number[] }>();
  for (const r of counted) {
    const e = per.get(r.technicianName) ?? { recv: 0, ok: 0, missed: 0, mins: [] };
    e.recv++;
    if (r.result === "Responded") { e.ok++; if (r.responseMin != null) e.mins.push(r.responseMin); }
    else e.missed++;
    per.set(r.technicianName, e);
  }
  const med = (a: number[]) => { if (!a.length) return ""; const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 10) / 10; };
  const interventions = new Map<string, boolean>();
  for (const r of counted) interventions.set(r.interventionId, (interventions.get(r.interventionId) ?? false) || r.result === "Missed – Escalated");
  const total = interventions.size;
  const escalated = [...interventions.values()].filter(Boolean).length;
  const rows: (string | number)[][] = [];
  rows.push(["Initial notification response (10 min window)"]);
  rows.push(["Metric", "Value"]);
  rows.push(["Interventions", total]);
  rows.push(["Resolved without escalation", total - escalated]);
  rows.push(["Escalated", escalated]);
  rows.push(["% without escalation", total ? `${Math.round(((total - escalated) / total) * 100)}%` : ""]);
  rows.push(["Initial notifs (counted)", counted.length]);
  rows.push(["Missed initial notifs", counted.filter((r) => r.result !== "Responded").length]);
  rows.push([]);
  rows.push(["Who misses initial notifications (worst first)"]);
  rows.push(["Technician", "Initial Received", "Responded <10 min", "Missed", "Miss Rate %", "Median Response (min)"]);
  const list = [...per.entries()].map(([name, e]) => ({ name, ...e, rate: e.recv ? e.missed / e.recv : 0 }))
    .sort((a, b) => b.rate - a.rate || b.missed - a.missed);
  for (const t of list) rows.push([t.name, t.recv, t.ok, t.missed, `${Math.round(t.rate * 100)}%`, med(t.mins)]);
  return rows;
}

async function highlightMissed(sheetId: string, title: string) {
  const meta = await fetch(`${GATEWAY}/spreadsheets/${sheetId}?fields=sheets(properties(sheetId,title),conditionalFormats)`, { headers: gwHeaders() });
  if (!meta.ok) return;
  const j = (await meta.json()) as { sheets?: { properties?: { sheetId?: number; title?: string }; conditionalFormats?: unknown[] }[] };
  const sh = j.sheets?.find((s) => s.properties?.title === title);
  if (!sh?.properties) return;
  const gid = sh.properties.sheetId ?? 0;
  const requests: unknown[] = [];
  for (let i = (sh.conditionalFormats?.length ?? 0) - 1; i >= 0; i--) requests.push({ deleteConditionalFormatRule: { sheetId: gid, index: i } });
  requests.push({
    addConditionalFormatRule: {
      index: 0,
      rule: {
        ranges: [{ sheetId: gid, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 9 }],
        booleanRule: {
          condition: { type: "CUSTOM_FORMULA", values: [{ userEnteredValue: '=LEFT($I2,6)="Missed"' }] },
          format: { backgroundColor: { red: 0.99, green: 0.85, blue: 0.85 }, textFormat: { foregroundColor: { red: 0.6, green: 0, blue: 0 } } },
        },
      },
    },
  });
  await fetch(`${GATEWAY}/spreadsheets/${sheetId}:batchUpdate`, { method: "POST", headers: gwHeaders(), body: JSON.stringify({ requests }) });
}

/** Signed-in callers: sync their organization's sheet. */
export const syncToSheet = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => syncOrgToSheet(context.db));

/** Exports one organization's machines, history and notification KPIs. */
export async function syncOrgToSheet(db: OrgDb): Promise<{ ok: boolean; error?: string; syncedAt?: string; machines?: number; history?: number }> {
  if (!sheetsConfigured()) {
    return { ok: false, error: "Google Sheets connector not configured." };
  }

  const { getOrganization } = await import("./tenant.server");
  const { timezone } = await getOrganization(db.orgId);
  const fmt = makeFmt(timezone);
  const { sheetId, machines, history } = await fetchAll(db);
  if (!sheetId) {
    return { ok: false, error: "No Sheet ID configured. Go to /settings to set it." };
  }

  const statusLabel: Record<string, string> = {
    running: "Running",
    down: "Down",
    under_repair: "Under Repair",
    pm: "Preventive Maintenance",
  };

  const categoryLabel: Record<string, string> = {};

  const machineNameById = new Map<number, string>();
  for (const m of machines as Array<Record<string, unknown>>) {
    machineNameById.set(m.id as number, (m.name as string) ?? `Machine ${m.id}`);
  }

  const machinesRows: (string | number)[][] = [
    ["Name", "Category", "Status", "Breakdown At", "Acknowledged At", "Technician", "Updated At", "Downtime min"],
  ];
  for (const m of machines as Array<Record<string, unknown>>) {
    const breakdown = (m.breakdown_started_at as string | null) ?? null;
    const downtime = breakdown
      ? Math.round((Date.now() - new Date(breakdown).getTime()) / 60000)
      : "";
    machinesRows.push([
      (m.name as string) ?? "",
      categoryLabel[m.category as string] ?? ((m.category as string) ?? ""),
      statusLabel[m.status as string] ?? (m.status as string),
      fmt(breakdown),
      fmt(m.acknowledged_at as string | null),
      ((m.technician_names as string[] | null) ?? []).join(", "),
      fmt(m.updated_at as string | null),
      downtime,
    ]);
  }

  const historyRows: (string | number)[][] = [
    ["Intervention ID", "Machine", "Breakdown At", "Acknowledged At", "Closed At", "Technician", "Machine Area", "Problem Type", "Description", "Closure Notes", "Downtime min", "Created At", "WO #"],
  ];
  for (const h of history as Array<Record<string, unknown>>) {
    const mid = h.machine_id as number;
    historyRows.push([
      interventionId(h.breakdown_at as string, mid, timezone),
      machineNameById.get(mid) ?? `Machine ${mid}`,
      fmt(h.breakdown_at as string),
      fmt(h.acknowledged_at as string),
      fmt(h.closed_at as string),
      ((h.technician_names as string[] | null) ?? []).join(", "),
      (h.machine_area as string) ?? "",
      (h.problem_type as string) ?? "",
      (h.repair_description as string) ?? "",
      (h.closure_notes as string) ?? "",
      (h.total_downtime_minutes as number) ?? 0,
      fmt(h.created_at as string),
      (h.maintainx_work_order_id as number | null) ?? "",
    ]);
  }


  const { rows: notifRows, records } = await buildNotificationRows(db, timezone, fmt, machines as Array<Record<string, unknown>>, history as Array<Record<string, unknown>>, machineNameById);

  try {
    await clearRange(sheetId, "Machines!A1:Z1000");
    await clearRange(sheetId, "History!A1:Z10000");
    await writeRange(sheetId, `Machines!A1:H${machinesRows.length}`, machinesRows);
    await writeRange(sheetId, `History!A1:M${historyRows.length}`, historyRows);
    await ensureSheet(sheetId, "Notifications");
    await clearRange(sheetId, "Notifications!A1:Z20000");
    await writeRange(sheetId, `Notifications!A1:I${notifRows.length}`, notifRows);
    await highlightMissed(sheetId, "Notifications");
    const kpiRows = buildKpiRows(records);
    await ensureSheet(sheetId, "KPIs");
    await clearRange(sheetId, "KPIs!A1:Z500");
    await writeRange(sheetId, `KPIs!A1:F${kpiRows.length}`, kpiRows);
    return { ok: true, syncedAt: new Date().toISOString(), machines: machines.length, history: history.length };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
