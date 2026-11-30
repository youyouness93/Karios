import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = {
  supabase: {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  };
  userId: string;
};

async function hasRole(context: Ctx, role: string): Promise<boolean> {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: role });
  if (error) throw error;
  return Boolean(data);
}

/** Executive portal is readable by executives and admins. */
async function assertExecutiveViewer(context: Ctx): Promise<void> {
  if (await hasRole(context, "executive")) return;
  if (await hasRole(context, "admin")) return;
  throw new Error("Forbidden");
}

async function assertAdmin(context: Ctx): Promise<void> {
  if (!(await hasRole(context, "admin"))) throw new Error("Forbidden");
}

const rangeSchema = z.object({
  from: z.string().min(4),
  to: z.string().min(4),
});

export const getExecutiveOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => rangeSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertExecutiveViewer(context as unknown as Ctx);
    const { buildOverview } = await import("./executive.server");
    return buildOverview({ from: data.from, to: data.to });
  });

export const getExecutiveMachineIncidents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => rangeSchema.extend({ machineId: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertExecutiveViewer(context as unknown as Ctx);
    const { buildMachineIncidents } = await import("./executive.server");
    return buildMachineIncidents({ from: data.from, to: data.to }, data.machineId);
  });

// ---------------- Executive notes ----------------

export type ExecutiveNote = {
  id: string;
  author_id: string;
  period_start: string;
  period_end: string;
  scope: string;
  body: string;
  created_at: string;
  updated_at: string;
};

export const listExecutiveNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ periodStart: z.string(), periodEnd: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertExecutiveViewer(context as unknown as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("executive_notes")
      .select("*")
      .lte("period_start", data.periodEnd)
      .gte("period_end", data.periodStart)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as ExecutiveNote[];
  });

export const saveExecutiveNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        periodStart: z.string(),
        periodEnd: z.string(),
        scope: z.string().max(60).default("plant"),
        body: z.string().trim().min(1).max(4000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertExecutiveViewer(context as unknown as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.id) {
      const { error } = await supabaseAdmin
        .from("executive_notes")
        .update({ body: data.body } as never)
        .eq("id", data.id)
        .eq("author_id", context.userId);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await supabaseAdmin.from("executive_notes").insert({
      author_id: context.userId,
      period_start: data.periodStart,
      period_end: data.periodEnd,
      scope: data.scope,
      body: data.body,
    } as never);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteExecutiveNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertExecutiveViewer(context as unknown as Ctx);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("executive_notes")
      .delete()
      .eq("id", data.id)
      .eq("author_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Admin: executive accounts ----------------

export const listExecutiveAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as unknown as Ctx);
    const { listExecutives } = await import("./executive-accounts.server");
    return listExecutives();
  });

export const createExecutiveAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        email: z.string().trim().email().max(255),
        password: z.string().min(8).max(72),
        fullName: z.string().trim().max(120).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as unknown as Ctx);
    const { upsertExecutive } = await import("./executive-accounts.server");
    return upsertExecutive(data.email, data.password, data.fullName ?? null);
  });

export const revokeExecutiveAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as unknown as Ctx);
    const { revokeExecutive } = await import("./executive-accounts.server");
    return revokeExecutive(data.userId);
  });
