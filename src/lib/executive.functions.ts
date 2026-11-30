import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrgAuth, assertAdmin } from "./org-middleware";

/** Executive portal is readable by executives and admins of the organization. */
function assertExecutiveViewer(context: { roles: { role: string }[] }): void {
  if (context.roles.some((r) => r.role === "executive" || r.role === "admin")) return;
  throw new Error("Forbidden");
}

const rangeSchema = z.object({
  from: z.string().min(4),
  to: z.string().min(4),
});

export const getExecutiveOverview = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => rangeSchema.parse(d))
  .handler(async ({ data, context }) => {
    assertExecutiveViewer(context);
    const { buildOverview } = await import("./executive.server");
    const { getOrganization } = await import("./tenant.server");
    const { timezone } = await getOrganization(context.orgId);
    return buildOverview(context.db, timezone, { from: data.from, to: data.to });
  });

export const getExecutiveMachineIncidents = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => rangeSchema.extend({ machineId: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    assertExecutiveViewer(context);
    const { buildMachineIncidents } = await import("./executive.server");
    return buildMachineIncidents(context.db, { from: data.from, to: data.to }, data.machineId);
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
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ periodStart: z.string(), periodEnd: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    assertExecutiveViewer(context);
    const { data: rows, error } = await context.db
      .from("executive_notes")
      .select("*")
      .lte("period_start", data.periodEnd)
      .gte("period_end", data.periodStart)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as ExecutiveNote[];
  });

export const saveExecutiveNote = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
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
    assertExecutiveViewer(context);
    if (data.id) {
      const { error } = await context.db
        .from("executive_notes")
        .update({ body: data.body } as never)
        .eq("id", data.id)
        .eq("author_id", context.userId);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await context.db.from("executive_notes").insert({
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
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    assertExecutiveViewer(context);
    const { error } = await context.db
      .from("executive_notes")
      .delete()
      .eq("id", data.id)
      .eq("author_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Admin: executive accounts ----------------

export const listExecutiveAccounts = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { listExecutives } = await import("./executive-accounts.server");
    return listExecutives(context.db);
  });

export const createExecutiveAccount = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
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
    assertAdmin(context);
    const { upsertExecutive } = await import("./executive-accounts.server");
    return upsertExecutive(context.db, data.email, data.password, data.fullName ?? null);
  });

export const revokeExecutiveAccount = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { revokeExecutive } = await import("./executive-accounts.server");
    return revokeExecutive(context.db, data.userId);
  });
