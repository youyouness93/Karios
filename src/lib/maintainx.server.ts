// Server-only helpers for MaintainX integration.
// Each organization stores its own MaintainX API key in app_settings
// ("maintainx_api_key"), and each machine may carry its MaintainX asset id
// (machines.maintainx_asset_id) so work orders are linked to the asset.
import type { OrgDb } from "./tenant.server";

export const MAINTAINX_API_KEY_SETTING = "maintainx_api_key";

async function getApiKey(db: OrgDb): Promise<string | null> {
  const { data } = await db
    .from("app_settings")
    .select("value")
    .eq("key", MAINTAINX_API_KEY_SETTING)
    .maybeSingle();
  const v = (data?.value ?? "").trim();
  return v || null;
}

const NOT_CONFIGURED = "MaintainX is not connected for this organization (Settings → Integrations).";

const MAINTAINX_BASE = "https://api.getmaintainx.com/v1";

export type MaintainxWO = {
  id: number;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  assetName: string | null;
  categories: string[];
  webUrl: string;
  images: { id: number | string; url: string; name?: string }[];
};

function mapWorkOrder(wo: Record<string, unknown>): MaintainxWO {
  const id = Number(wo.id);
  const asset = wo.asset as { name?: string } | undefined;
  const cats = (wo.categories as unknown[] | undefined) ?? [];
  const rawImgs = (wo.images as unknown[] | undefined) ?? [];
  const images = rawImgs
    .map((raw) => {
      const r = raw as Record<string, unknown>;
      const url = (r.url ?? r.downloadUrl ?? r.publicUrl) as string | undefined;
      if (!url) return null;
      return {
        id: (r.id ?? url) as number | string,
        url,
        name: (r.name ?? r.fileName) as string | undefined,
      };
    })
    .filter((x): x is { id: number | string; url: string; name: string | undefined } => x !== null);
  return {
    id,
    title: String(wo.title ?? `WO #${wo.sequentialId ?? id}`),
    description: (wo.description as string | null) ?? null,
    status: String(wo.status ?? "OPEN"),
    priority: (wo.priority as string | null) ?? null,
    assetName: asset?.name ?? null,
    categories: cats.map((c) => (typeof c === "string" ? c : ((c as { name?: string }).name ?? ""))).filter(Boolean),
    webUrl: `https://app.getmaintainx.com/workorders/${id}`,
    images,
  };
}

async function getWorkOrderByApiId(apiKey: string, apiId: number): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${MAINTAINX_BASE}/workorders/${apiId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as Record<string, unknown>;
  return (json.workOrder ?? json) as Record<string, unknown>;
}

/**
 * MaintainX shows a small "WO #<sequentialId>" on each work order, but its API
 * only accepts the large internal id. If the direct GET fails, resolve the
 * visible number by paging through the work order list. Results are cached in
 * memory so repeated lookups are instant.
 */
// Keyed by API key + number: visible numbers are per MaintainX account.
const seqCache = new Map<string, number>();

async function resolveSequentialId(apiKey: string, seq: number): Promise<number | null> {
  const cached = seqCache.get(`${apiKey}:${seq}`);
  if (cached) return cached;
  let cursor: string | null = null;
  for (let pages = 0; pages < 50; pages++) {
    const url = `${MAINTAINX_BASE}/workorders?limit=100${cursor ? `&cursor=${cursor}` : ""}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!res.ok) return null;
    const json = (await res.json()) as { workOrders?: { id: number; sequentialId: number }[]; nextCursor?: string };
    const list = json.workOrders ?? [];
    if (!list.length) return null;
    for (const w of list) {
      if (w.sequentialId === seq) {
        seqCache.set(`${apiKey}:${seq}`, w.id);
        return w.id;
      }
    }
    if (!json.nextCursor) return null;
    cursor = json.nextCursor;
  }
  return null;
}

export async function fetchMaintainxWorkOrder(
  db: OrgDb,
  woId: number,
): Promise<{ ok: true; wo: MaintainxWO } | { ok: false; error: string }> {
  const apiKey = await getApiKey(db);
  if (!apiKey) return { ok: false, error: NOT_CONFIGURED };

  // Direct GET by API id; on miss, treat the input as the visible WO number.
  let raw = await getWorkOrderByApiId(apiKey, woId);
  if (!raw) {
    const apiId = await resolveSequentialId(apiKey, woId);
    if (!apiId) return { ok: false, error: `Work order #${woId} not found in MaintainX.` };
    raw = await getWorkOrderByApiId(apiKey, apiId);
    if (!raw) return { ok: false, error: `Work order #${woId} not found in MaintainX.` };
  }
  return { ok: true, wo: mapWorkOrder(raw) };
}

export async function setMaintainxWorkOrderStatus(
  db: OrgDb,
  woId: number,
  status: "OPEN" | "IN_PROGRESS" | "ON_HOLD" | "DONE",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = await getApiKey(db);
  if (!apiKey) return { ok: false, error: NOT_CONFIGURED };
  const res = await fetch(`${MAINTAINX_BASE}/workorders/${woId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    return { ok: false, error: `MaintainX status ${res.status}: ${body.slice(0, 300)}` };
  }
  return { ok: true };
}

type CreatePayload = {
  machineId: number;
  machineName: string;
  problemType?: string;
  machineArea?: string;
  technicians: string[];
  repairDescription: string;
  closureNotes?: string;
  breakdownAt: string;       // ISO
  acknowledgedAt: string;    // ISO
  closedAt: string;          // ISO
  downtimeMinutes: number;
};

export async function createAndCloseMaintainxWorkOrder(
  db: OrgDb,
  payload: CreatePayload,
): Promise<{ ok: true; workOrderId: number } | { ok: false; error: string }> {
  const apiKey = await getApiKey(db);
  if (!apiKey) return { ok: false, error: NOT_CONFIGURED };

  const { data: machineRow } = await db
    .from("machines")
    .select("maintainx_asset_id")
    .eq("id", payload.machineId)
    .maybeSingle();
  if (!machineRow) return { ok: false, error: "Machine not found" };
  const assetId = (machineRow as { maintainx_asset_id: number | null }).maintainx_asset_id ?? null;

  const titleParts = [payload.machineName];
  if (payload.problemType) titleParts.push(payload.problemType);
  const title = titleParts.join(" – ");

  const descLines: string[] = [];
  if (payload.machineArea) descLines.push(`Machine area: ${payload.machineArea}`);
  if (payload.problemType) descLines.push(`Problem type: ${payload.problemType}`);
  if (payload.technicians.length) {
    const label = payload.technicians.length > 1 ? "Technicians" : "Technician";
    descLines.push(`${label}: ${payload.technicians.join(", ")}`);
  }
  descLines.push(`Breakdown: ${payload.breakdownAt}`);
  descLines.push(`Acknowledged: ${payload.acknowledgedAt}`);
  descLines.push(`Closed: ${payload.closedAt}`);
  descLines.push(`Total downtime: ${payload.downtimeMinutes} min`);
  descLines.push("");
  descLines.push("Work done:");
  descLines.push(payload.repairDescription);
  if (payload.closureNotes) {
    descLines.push("");
    descLines.push("Notes:");
    descLines.push(payload.closureNotes);
  }
  const description = descLines.join("\n");

  const createBody: Record<string, unknown> = {
    title,
    description,
    priority: "HIGH",
    assignees: [{ type: "USER", id: 452731 }],
  };
  if (assetId) createBody.assetId = assetId;

  // Map first technician to a MaintainX category (categories must pre-exist in MaintainX).
  const CANONICAL_CATEGORIES = [
    "Ananth Krishnasamy",
    "Andrew Stoddard",
    "Leon",
    "Parkash Jangu",
    "Peter Yang",
    "Gopal Ghelani",
    "Efren Meneses",
  ];
  const normalize = (s: string) =>
    s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const firstTech = payload.technicians[0];
  if (firstTech) {
    const target = normalize(firstTech);
    const match = CANONICAL_CATEGORIES.find((c) => {
      const n = normalize(c);
      return n === target || n.includes(target) || target.includes(n);
    });
    if (match) createBody.categories = [match];
  }

  // 1. Create work order (OPEN by default)
  const createRes = await fetch(`${MAINTAINX_BASE}/workorders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(createBody),
  });
  if (!createRes.ok) {
    const body = await createRes.text();
    return { ok: false, error: `MaintainX create ${createRes.status}: ${body.slice(0, 300)}` };
  }
  const created = (await createRes.json()) as { workOrder?: { id: number }; id?: number };
  const workOrderId = created.workOrder?.id ?? created.id;
  if (!workOrderId) {
    return { ok: false, error: "MaintainX create: missing work order id in response" };
  }

  // 2. Close it (DONE)
  const closeRes = await fetch(`${MAINTAINX_BASE}/workorders/${workOrderId}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ status: "DONE" }),
  });
  if (!closeRes.ok) {
    const body = await closeRes.text();
    return { ok: false, error: `MaintainX close ${closeRes.status}: ${body.slice(0, 300)} (wo ${workOrderId})` };
  }

  return { ok: true, workOrderId };
}
