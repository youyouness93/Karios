// Server-only helpers for MaintainX integration.
// Mapping of local machine ID -> MaintainX asset ID.
// Fill these in with real MaintainX asset IDs to link work orders to assets.
// Leave as null to create the work order without an asset (machine name still in title).
export const MAINTAINX_ASSET_MAP: Record<number, number | null> = {
  1: 3421185,  // Shear 1 - 105 Industrial Plant
  2: 3421190,  // Shear 2 - 105 Industrial Plant
  3: 3421192,  // Shear 3 - 105 Industrial Plant
  4: 3421193,  // Shear 4 - 105 Industrial Plant
  5: 3421194,  // Shear 5 - 105 Industrial Plant
  6: 3421195,  // Shear 6 - 105 Industrial Plant
  7: 3421196,  // Shear 7 - 105 Industrial Plant
  8: 3421197,  // Shear 8 - 105 Industrial Plant
  9: 3421198,  // Shear 9 - 105 Industrial Plant
  10: 3421187, // Shear 10 - 105 Industrial Plant
  11: 3421188, // Shear 11 - 305 Enford Plant
  12: 3421189, // Shear 12 - 305 Enford Plant
  13: 3421250, // Twin Master 1 - 305 Enford Plant
  14: 3421251, // Twin Master 2 - 105 Industrial Plant
  15: 3421252, // Twin Master 3 - 105 Industrial Plant
  16: 3421050, // Barwiser 1 - 105 Industrial Plant
  17: 3421051, // Barwiser 2 - 105 Industrial Plant
  18: 3421049, // Barwiser 3 - 305 Enford Plant
};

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
const seqCache = new Map<number, number>();

async function resolveSequentialId(apiKey: string, seq: number): Promise<number | null> {
  const cached = seqCache.get(seq);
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
        seqCache.set(seq, w.id);
        return w.id;
      }
    }
    if (!json.nextCursor) return null;
    cursor = json.nextCursor;
  }
  return null;
}

export async function fetchMaintainxWorkOrder(
  woId: number,
): Promise<{ ok: true; wo: MaintainxWO } | { ok: false; error: string }> {
  const apiKey = process.env.MAINTAINX_API_KEY;
  if (!apiKey) return { ok: false, error: "MAINTAINX_API_KEY not configured" };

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
  woId: number,
  status: "OPEN" | "IN_PROGRESS" | "ON_HOLD" | "DONE",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env.MAINTAINX_API_KEY;
  if (!apiKey) return { ok: false, error: "MAINTAINX_API_KEY not configured" };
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
  payload: CreatePayload,
): Promise<{ ok: true; workOrderId: number } | { ok: false; error: string }> {
  const apiKey = process.env.MAINTAINX_API_KEY;
  if (!apiKey) return { ok: false, error: "MAINTAINX_API_KEY not configured" };

  const assetId = MAINTAINX_ASSET_MAP[payload.machineId] ?? null;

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
