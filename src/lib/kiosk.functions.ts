import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin } from "./org-middleware";

// The kiosk is a wall display without a user session. It is unlocked with the
// organization's code (slug) and kiosk PIN, and reads the machines through
// kioskMachines() with those same credentials.

const KIOSK_PIN_KEY = "kiosk_pin";
const orgSlug = z.string().trim().toLowerCase().min(2).max(63);

// Public: does this organization exist and have a kiosk PIN?
export const hasKioskPin = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ orgSlug }).parse(d))
  .handler(async ({ data }) => {
    const { getOrganizationBySlug, orgDb } = await import("./tenant.server");
    const org = await getOrganizationBySlug(data.orgSlug);
    if (!org) return { exists: false, hasPin: false, name: null as string | null };
    const { data: row } = await orgDb(org.id)
      .from("app_settings")
      .select("value")
      .eq("key", KIOSK_PIN_KEY)
      .maybeSingle();
    return { exists: true, hasPin: Boolean(row?.value && String(row.value).length > 0), name: org.name };
  });

// Public: verify an organization's kiosk PIN.
export const verifyKioskPin = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ orgSlug, pin: z.string().min(1).max(20) }).parse(d))
  .handler(async ({ data }) => {
    const { getOrganizationBySlug, kioskScope } = await import("./tenant.server");
    const org = await getOrganizationBySlug(data.orgSlug);
    if (!org) return { ok: false as const, reason: "no_org" as const };
    try {
      await kioskScope(data.orgSlug, data.pin);
      return { ok: true as const, name: org.name, timezone: org.timezone, language: org.language };
    } catch {
      return { ok: false as const, reason: "bad_pin" as const };
    }
  });

// Public (PIN-checked): live machine list for the kiosk heatmap.
export const kioskMachines = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ orgSlug, pin: z.string().min(1).max(20) }).parse(d))
  .handler(async ({ data }) => {
    const { kioskScope } = await import("./tenant.server");
    const db = await kioskScope(data.orgSlug, data.pin);
    const { data: rows, error } = await db.from("machines").select("*").order("name");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

// Admin-only: read current PIN (for display in settings).
export const getKioskPinAdmin = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { data } = await context.db
      .from("app_settings")
      .select("value")
      .eq("key", KIOSK_PIN_KEY)
      .maybeSingle();
    return { pin: (data?.value ?? "") as string };
  });

// Admin-only: set PIN (4–6 digits).
export const setKioskPin = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z.object({ pin: z.string().regex(/^[0-9]{4,6}$/, "PIN must be 4–6 digits") }).parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db
      .from("app_settings")
      .upsert({ key: KIOSK_PIN_KEY, value: data.pin }, { onConflict: "organization_id,key" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
