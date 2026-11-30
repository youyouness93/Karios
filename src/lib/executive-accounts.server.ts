// Server-only helpers to manage executive (CEO) accounts. Service-role privileges.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { findAuthUserByEmail, listOrgUsers, type OrgDb } from "./tenant.server";
import { ensureEmailUserWithRole } from "./auth.server";

export type ExecutiveAccount = {
  userId: string;
  email: string | null;
  fullName: string | null;
  lastSignInAt: string | null;
  createdAt: string | null;
};

export async function listExecutives(db: OrgDb): Promise<ExecutiveAccount[]> {
  const { data: roles, error } = await db.from("user_roles").select("user_id").eq("role", "executive");
  if (error) throw new Error(error.message);
  const ids = new Set((roles ?? []).map((r) => (r as { user_id: string }).user_id));
  if (!ids.size) return [];
  const users = await listOrgUsers(db.orgId);
  return users
    .filter((u) => ids.has(u.id))
    .map((u) => ({
      userId: u.id,
      email: u.email ?? null,
      fullName: ((u.user_metadata ?? {}) as { full_name?: string }).full_name ?? null,
      lastSignInAt: u.last_sign_in_at ?? null,
      createdAt: u.created_at ?? null,
    }));
}

export async function upsertExecutive(
  db: OrgDb,
  email: string,
  password: string,
  fullName: string | null,
): Promise<{ userId: string; created: boolean }> {
  const existing = await findAuthUserByEmail(email);
  // Refuses an email that belongs to another organization.
  const userId = await ensureEmailUserWithRole(db, email, password, "executive", { full_name: fullName });
  const upd = await supabaseAdmin.auth.admin.updateUserById(userId, {
    user_metadata: { ...(existing?.user_metadata ?? {}), kind: "executive", full_name: fullName },
  });
  if (upd.error) throw new Error(upd.error.message);
  return { userId, created: !existing };
}

export async function revokeExecutive(db: OrgDb, userId: string): Promise<{ ok: true }> {
  const { error } = await db.from("user_roles").delete().eq("user_id", userId).eq("role", "executive");
  if (error) throw new Error(error.message);
  return { ok: true };
}
