import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// demo_requests is a platform table (no organization): the public form inserts through
// the service role, and only emails listed in PLATFORM_ADMIN_EMAILS can read the leads.

const DemoInput = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(200),
  role: z.string().trim().max(120).optional().default(""),
  machines: z.coerce.number().int().min(1).max(100000).optional(),
  country: z.string().trim().max(80).optional().default(""),
  message: z.string().trim().max(2000).optional().default(""),
  website: z.string().optional().default(""), // honeypot: must stay empty
});

export const submitDemoRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => DemoInput.parse(input))
  .handler(async ({ data }) => {
    if (data.website) return { ok: true }; // bot: pretend success, store nothing
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabaseAdmin
      .from("demo_requests")
      .select("id", { count: "exact", head: true })
      .eq("email", data.email.toLowerCase())
      .gte("created_at", since);
    if ((count ?? 0) >= 3) return { ok: true };
    const { error } = await supabaseAdmin.from("demo_requests").insert({
      name: data.name,
      company: data.company,
      email: data.email.toLowerCase(),
      role: data.role || null,
      machines: data.machines ?? null,
      country: data.country || null,
      message: data.message || null,
    });
    if (error) throw new Error("Could not save your request. Please try again.");
    return { ok: true };
  });

function platformAdmins(): string[] {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export const listDemoRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const email = String((context.claims as { email?: string }).email ?? "").toLowerCase();
    if (!email || !platformAdmins().includes(email)) throw new Error("Not allowed");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("demo_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    return data;
  });
