import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Signed-in caller + their organization. Adds to the server-function context:
 *   orgId  - the caller's organization
 *   db     - service-role client limited to that organization (see tenant.server)
 *   roles  - the caller's role rows in that organization
 * Throws "Forbidden" for a user that belongs to no organization.
 */
export const requireOrgAuth = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { getUserOrgId, getUserRoles, orgDb } = await import("./tenant.server");
    const orgId = await getUserOrgId(context.userId);
    if (!orgId) throw new Error("Forbidden: this account is not attached to an organization");
    const roles = await getUserRoles(context.userId, orgId);
    return next({ context: { orgId, db: orgDb(orgId), roles } });
  });

type RoleCtx = { roles: { role: string; machine_id: number | null; technician_id: string | null }[] };

export function isAdmin(ctx: RoleCtx): boolean {
  return ctx.roles.some((r) => r.role === "admin");
}

export function assertAdmin(ctx: RoleCtx): void {
  if (!isAdmin(ctx)) throw new Error("Forbidden");
}

export function technicianIdOf(ctx: RoleCtx): string | null {
  return ctx.roles.find((r) => r.role === "technician")?.technician_id ?? null;
}

export function machineIdOf(ctx: RoleCtx): number | null {
  return ctx.roles.find((r) => r.role === "machine")?.machine_id ?? null;
}
