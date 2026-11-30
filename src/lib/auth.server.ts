// Server-only helpers for auth/role management. Service-role privileges.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { addMember, findAuthUserByEmail, type OrgDb } from "./tenant.server";

// Machines and technicians sign in with a PIN. Behind the scenes each one has
// an auth user with a synthetic email built from its id (ids are unique across
// organizations, so the emails are too).
export const MACHINE_EMAIL_DOMAIN = "andon.local";
export function machineEmail(machineId: number) {
  return `machine-${machineId}@${MACHINE_EMAIL_DOMAIN}`;
}
export function technicianEmail(technicianId: string) {
  return `tech-${technicianId}@${MACHINE_EMAIL_DOMAIN}`;
}

export function generatePin(): string {
  // 6 digits, leading zeros allowed, from a CSPRNG
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return n.toString().padStart(6, "0");
}

/** Creates the auth user, or resets its password if it exists. Returns its id. */
async function createOrResetUser(
  existingId: string | null,
  email: string,
  password: string,
  metadata: Record<string, unknown>,
): Promise<string> {
  if (existingId) {
    const upd = await supabaseAdmin.auth.admin.updateUserById(existingId, { password });
    if (upd.error) throw new Error(upd.error.message);
    return existingId;
  }
  const created = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (!created.error) return created.data.user!.id;
  // Orphan user with the same synthetic email: reuse it.
  const existing = await findAuthUserByEmail(email);
  if (!existing) throw new Error(created.error.message);
  const upd = await supabaseAdmin.auth.admin.updateUserById(existing.id, { password });
  if (upd.error) throw new Error(upd.error.message);
  return existing.id;
}

/** Ensure technician has an auth user, membership, technician role, and set its PIN. */
export async function ensureTechnicianAuthUser(db: OrgDb, technicianId: string, pin: string): Promise<string> {
  const { data: tech, error: tErr } = await db
    .from("technicians")
    .select("id, auth_user_id")
    .eq("id", technicianId)
    .maybeSingle();
  if (tErr) throw new Error(tErr.message);
  if (!tech) throw new Error(`Technician ${technicianId} not found`);

  const authUserId = await createOrResetUser(
    (tech as { auth_user_id: string | null }).auth_user_id,
    technicianEmail(technicianId),
    pin,
    { kind: "technician", technician_id: technicianId },
  );
  await addMember(authUserId, db.orgId);

  const { error: roleErr } = await db
    .from("user_roles")
    .upsert(
      { user_id: authUserId, role: "technician", technician_id: technicianId, machine_id: null },
      { onConflict: "user_id,role" },
    );
  if (roleErr) throw new Error(roleErr.message);

  const { error: linkErr } = await db
    .from("technicians")
    .update({ auth_user_id: authUserId })
    .eq("id", technicianId);
  if (linkErr) throw new Error(linkErr.message);

  return authUserId;
}

/** Ensure machine has an auth user, membership and 'machine' role, and set its PIN. */
export async function ensureMachineAuthUser(db: OrgDb, machineId: number, pin: string): Promise<string> {
  const { data: machine, error: mErr } = await db
    .from("machines")
    .select("id, auth_user_id")
    .eq("id", machineId)
    .maybeSingle();
  if (mErr) throw new Error(mErr.message);
  if (!machine) throw new Error(`Machine ${machineId} not found`);

  const authUserId = await createOrResetUser(
    machine.auth_user_id as string | null,
    machineEmail(machineId),
    pin,
    { kind: "machine", machine_id: machineId },
  );
  await addMember(authUserId, db.orgId);

  const { error: roleErr } = await db
    .from("user_roles")
    .upsert({ user_id: authUserId, role: "machine", machine_id: machineId }, { onConflict: "user_id,role" });
  if (roleErr) throw new Error(roleErr.message);

  const { error: linkErr } = await db
    .from("machines")
    .update({ auth_user_id: authUserId, pin })
    .eq("id", machineId);
  if (linkErr) throw new Error(linkErr.message);

  return authUserId;
}

/**
 * Creates (or reuses) an email/password user, makes it a member of the
 * organization and gives it a role. Refuses users of another organization.
 */
export async function ensureEmailUserWithRole(
  db: OrgDb,
  email: string,
  password: string | null,
  role: "admin" | "executive",
  metadata: Record<string, unknown> = {},
): Promise<string> {
  const existing = await findAuthUserByEmail(email);
  let userId: string;
  if (existing) {
    userId = existing.id;
    await addMember(userId, db.orgId); // throws if the user belongs to another organization
    if (password) {
      const upd = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
      if (upd.error) throw new Error(upd.error.message);
    }
  } else {
    if (!password) throw new Error(`No user found with email ${email}`);
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { kind: role, ...metadata },
    });
    if (created.error) throw new Error(created.error.message);
    userId = created.data.user!.id;
    await addMember(userId, db.orgId);
  }
  const { error } = await db
    .from("user_roles")
    .upsert({ user_id: userId, role, machine_id: null, technician_id: null }, { onConflict: "user_id,role" });
  if (error) throw new Error(error.message);
  return userId;
}
