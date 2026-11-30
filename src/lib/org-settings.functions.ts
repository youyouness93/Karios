import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin } from "./org-middleware";

const MAINTAINX_KEY = "maintainx_api_key";

/** Admin-only: which integrations are connected for the organization (no secrets returned). */
export const getIntegrationsAdmin = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { data } = await context.db.from("app_settings").select("value").eq("key", MAINTAINX_KEY).maybeSingle();
    const key = (data?.value ?? "").trim();
    return {
      maintainx: { connected: key.length > 0, hint: key ? `••••${key.slice(-4)}` : null },
      googleSheets: { available: Boolean(process.env.LOVABLE_API_KEY && process.env.GOOGLE_SHEETS_API_KEY) },
    };
  });

/** Admin-only: save (or clear with null) the organization's MaintainX API key. */
export const setMaintainxApiKey = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ apiKey: z.string().trim().min(10).max(500).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    if (data.apiKey === null) {
      await context.db.from("app_settings").delete().eq("key", MAINTAINX_KEY);
      return { ok: true as const, connected: false };
    }
    // Validate the key against MaintainX before saving it.
    const res = await fetch("https://api.getmaintainx.com/v1/workorders?limit=1", {
      headers: { Authorization: `Bearer ${data.apiKey}` },
    }).catch(() => null);
    if (!res || res.status === 401 || res.status === 403) {
      throw new Error("MaintainX rejected this API key.");
    }
    const { error } = await context.db
      .from("app_settings")
      .upsert(
        { key: MAINTAINX_KEY, value: data.apiKey, updated_at: new Date().toISOString() },
        { onConflict: "organization_id,key" },
      );
    if (error) throw new Error(error.message);
    return { ok: true as const, connected: true };
  });
