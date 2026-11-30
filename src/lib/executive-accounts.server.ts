// Server-only helpers to manage executive (CEO) accounts. Service-role privileges.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type ExecutiveAccount = {
  userId: string;
  email: string | null;
  fullName: string | null;
  lastSignInAt: string | null;
  createdAt: string | null;
};

export async function listExecutives(): Promise<ExecutiveAccount[]> {
  const { data: roles, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id, role")
    .eq("role", "executive" as never);
  if (error) throw new Error(error.message);
  const ids = new Set((roles ?? []).map((r) => (r as { user_id: string }).user_id));
  if (!ids.size) return [];
  const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (list.error) throw new Error(list.error.message);
  return list.data.users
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
  email: string,
  password: string,
  fullName: string | null,
): Promise<{ userId: string; created: boolean }> {
  const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (list.error) throw new Error(list.error.message);
  const existing = list.data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  let userId: string;
  let created = false;
  if (existing) {
    userId = existing.id;
    const upd = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password,
      user_metadata: { ...(existing.user_metadata ?? {}), kind: "executive", full_name: fullName },
    });
    if (upd.error) throw new Error(upd.error.message);
  } else {
    const res = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { kind: "executive", full_name: fullName },
    });
    if (res.error) throw new Error(res.error.message);
    userId = res.data.user!.id;
    created = true;
  }

  const { error: roleErr } = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: userId, role: "executive", machine_id: null } as never, { onConflict: "user_id,role" });
  if (roleErr) throw new Error(roleErr.message);

  return { userId, created };
}

export async function revokeExecutive(userId: string): Promise<{ ok: true }> {
  const { error } = await supabaseAdmin
    .from("user_roles")
    .delete()
    .eq("user_id", userId)
    .eq("role", "executive" as never);
  if (error) throw new Error(error.message);
  return { ok: true };
}
