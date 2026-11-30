// Server-only helpers for auth/role management. Service-role privileges.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const MACHINE_EMAIL_DOMAIN = "andon.local";
export function machineEmail(machineId: number) {
  return `machine-${machineId}@${MACHINE_EMAIL_DOMAIN}`;
}
export function technicianEmail(technicianId: string) {
  return `tech-${technicianId}@${MACHINE_EMAIL_DOMAIN}`;
}

export function generatePin(): string {
  // 6 digits, leading zeros allowed
  const n = Math.floor(Math.random() * 1_000_000);
  return n.toString().padStart(6, "0");
}

/** Ensure technician has an auth user, technician role row, and (optionally) reset password. */
export async function ensureTechnicianAuthUser(technicianId: string, pin: string): Promise<string> {
  const { data: tech, error: tErr } = await supabaseAdmin
    .from("technicians")
    .select("id, auth_user_id")
    .eq("id", technicianId)
    .maybeSingle();
  if (tErr) throw new Error(tErr.message);
  if (!tech) throw new Error(`Technician ${technicianId} not found`);

  const email = technicianEmail(technicianId);
  let authUserId = (tech as { auth_user_id: string | null }).auth_user_id;

  if (!authUserId) {
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      password: pin,
      email_confirm: true,
      user_metadata: { kind: "technician", technician_id: technicianId },
    });
    if (created.error) {
      const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (list.error) throw new Error(created.error.message);
      const existing = list.data.users.find((u) => u.email === email);
      if (!existing) throw new Error(created.error.message);
      authUserId = existing.id;
      const upd = await supabaseAdmin.auth.admin.updateUserById(authUserId, { password: pin });
      if (upd.error) throw new Error(upd.error.message);
    } else {
      authUserId = created.data.user!.id;
    }
  } else {
    const upd = await supabaseAdmin.auth.admin.updateUserById(authUserId, { password: pin });
    if (upd.error) throw new Error(upd.error.message);
  }

  const { error: roleErr } = await supabaseAdmin
    .from("user_roles")
    .upsert(
      { user_id: authUserId, role: "technician", technician_id: technicianId, machine_id: null } as never,
      { onConflict: "user_id,role" },
    );
  if (roleErr) throw new Error(roleErr.message);

  const { error: linkErr } = await supabaseAdmin
    .from("technicians")
    .update({ auth_user_id: authUserId } as never)
    .eq("id", technicianId);
  if (linkErr) throw new Error(linkErr.message);

  return authUserId;
}


/** Ensure machine has an auth user and 'machine' role row. Returns the auth user id. */
export async function ensureMachineAuthUser(machineId: number, pin: string): Promise<string> {
  // fetch current machine row
  const { data: machine, error: mErr } = await supabaseAdmin
    .from("machines")
    .select("id, auth_user_id")
    .eq("id", machineId)
    .maybeSingle();
  if (mErr) throw new Error(mErr.message);
  if (!machine) throw new Error(`Machine ${machineId} not found`);

  const email = machineEmail(machineId);
  let authUserId = machine.auth_user_id as string | null;

  if (!authUserId) {
    // Try to create; if email already exists (orphan), look it up and reuse.
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      password: pin,
      email_confirm: true,
      user_metadata: { kind: "machine", machine_id: machineId },
    });
    if (created.error) {
      // Try to find existing user by email
      const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (list.error) throw new Error(created.error.message);
      const existing = list.data.users.find((u) => u.email === email);
      if (!existing) throw new Error(created.error.message);
      authUserId = existing.id;
      const upd = await supabaseAdmin.auth.admin.updateUserById(authUserId, { password: pin });
      if (upd.error) throw new Error(upd.error.message);
    } else {
      authUserId = created.data.user!.id;
    }
  } else {
    const upd = await supabaseAdmin.auth.admin.updateUserById(authUserId, { password: pin });
    if (upd.error) throw new Error(upd.error.message);
  }

  // upsert user_roles row
  const { error: roleErr } = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: authUserId, role: "machine", machine_id: machineId }, { onConflict: "user_id,role" });
  if (roleErr) throw new Error(roleErr.message);

  // store on machines
  const { error: linkErr } = await supabaseAdmin
    .from("machines")
    .update({ auth_user_id: authUserId, pin })
    .eq("id", machineId);
  if (linkErr) throw new Error(linkErr.message);

  return authUserId;
}

/** Ensure admin user exists for ADMIN_SEED_EMAIL/ADMIN_SEED_PASSWORD. Idempotent. */
export async function ensureSeedAdmin(): Promise<{ ok: boolean; created: boolean; message?: string }> {
  const email = process.env.ADMIN_SEED_EMAIL;
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (!email || !password) {
    return { ok: false, created: false, message: "ADMIN_SEED_EMAIL/ADMIN_SEED_PASSWORD not set" };
  }

  // Already at least one admin?
  const { count, error: cErr } = await supabaseAdmin
    .from("user_roles")
    .select("user_id", { count: "exact", head: true })
    .eq("role", "admin");
  if (cErr) throw new Error(cErr.message);
  if ((count ?? 0) > 0) return { ok: true, created: false };

  // find or create the auth user
  const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (list.error) throw new Error(list.error.message);
  let userId = list.data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!userId) {
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { kind: "admin" },
    });
    if (created.error) throw new Error(created.error.message);
    userId = created.data.user!.id;
  } else {
    // reset password to the configured one
    const upd = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
    if (upd.error) throw new Error(upd.error.message);
  }

  const { error: rErr } = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: userId, role: "admin", machine_id: null }, { onConflict: "user_id,role" });
  if (rErr) throw new Error(rErr.message);

  return { ok: true, created: true };
}
