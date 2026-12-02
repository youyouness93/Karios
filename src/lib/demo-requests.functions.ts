import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// demo_requests is a platform table (no organization): the public form inserts through
// the service role and the founder is notified; leads are managed in Karios HQ (/hq).

const DemoInput = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(200),
  role: z.string().trim().max(120).optional().default(""),
  machines: z.coerce.number().int().min(1).max(100000).optional(),
  country: z.string().trim().max(80).optional().default(""),
  message: z.string().trim().max(2000).optional().default(""),
  website: z.string().optional().default(""), // honeypot: must stay empty
  language: z.enum(["en", "fr"]).optional().default("en"),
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
    const { data: lead, error } = await supabaseAdmin.from("demo_requests").insert({
      name: data.name,
      company: data.company,
      email: data.email.toLowerCase(),
      role: data.role || null,
      machines: data.machines ?? null,
      country: data.country || null,
      message: data.message || null,
      language: data.language,
    }).select("id, name, company, email, role, machines, country, message, language").single();
    if (error) throw new Error("Could not save your request. Please try again.");
    const { notifyNewDemoRequest } = await import("./hq.server");
    await notifyNewDemoRequest(lead);
    return { ok: true };
  });
