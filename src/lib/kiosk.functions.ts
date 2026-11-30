import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const KIOSK_PIN_KEY = "kiosk_pin";

// Public: does a kiosk PIN exist?
export const hasKioskPin = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", KIOSK_PIN_KEY)
    .maybeSingle();
  return { hasPin: Boolean(data?.value && String(data.value).length > 0) };
});

// Public: verify PIN. Returns { ok }.
export const verifyKioskPin = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ pin: z.string().min(1).max(20) }).parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", KIOSK_PIN_KEY)
      .maybeSingle();
    const stored = (row?.value ?? "") as string;
    if (!stored) return { ok: false, reason: "no_pin" as const };
    // constant-time-ish compare
    if (stored.length !== data.pin.length) return { ok: false, reason: "bad_pin" as const };
    let mismatch = 0;
    for (let i = 0; i < stored.length; i++) mismatch |= stored.charCodeAt(i) ^ data.pin.charCodeAt(i);
    return mismatch === 0 ? { ok: true as const } : { ok: false as const, reason: "bad_pin" as const };
  });

// Admin-only: read current PIN (for display in settings).
export const getKioskPinAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin");
    if (!roles?.length) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", KIOSK_PIN_KEY)
      .maybeSingle();
    return { pin: (data?.value ?? "") as string };
  });

// Admin-only: set PIN (4–6 digits).
export const setKioskPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ pin: z.string().regex(/^[0-9]{4,6}$/, "PIN must be 4–6 digits") }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin");
    if (!roles?.length) throw new Error("Forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("app_settings")
      .upsert({ key: KIOSK_PIN_KEY, value: data.pin } as never, { onConflict: "key" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
