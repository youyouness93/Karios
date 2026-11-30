import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireOrgAuth, assertAdmin } from "./org-middleware";

const orgSlug = z.string().trim().toLowerCase().min(2).max(63);
const pinSchema = z.string().regex(/^[0-9]{6}$/, "PIN must be 6 digits");
const passwordSchema = z.string().min(8).max(200);
const emailSchema = z.string().trim().toLowerCase().email().max(255);

async function orgBySlug(slug: string) {
  const { getOrganizationBySlug, orgDb } = await import("./tenant.server");
  const org = await getOrganizationBySlug(slug);
  if (!org) throw new Error("Unknown company code");
  return orgDb(org.id);
}

// ---------------- Public ----------------

/** Public: name of the organization behind a company code (null if unknown). */
export const getPublicOrganization = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ orgSlug }).parse(d))
  .handler(async ({ data }) => {
    const { getOrganizationBySlug } = await import("./tenant.server");
    const org = await getOrganizationBySlug(data.orgSlug);
    return org ? { name: org.name, slug: org.slug } : null;
  });

/** Public: is self-service sign-up of new companies enabled? */
export const isSignupEnabled = createServerFn({ method: "GET" }).handler(async () => ({
  enabled: process.env.ALLOW_SIGNUP !== "false",
}));

const SignupInput = z.object({
  companyName: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,62}$/, "Use lowercase letters, digits and dashes"),
  timezone: z.string().min(1).max(64),
  email: emailSchema,
  password: passwordSchema,
});

/**
 * Public: create a new organization with its first admin. The caller then
 * signs in with the email and password.
 */
export const signupOrganization = createServerFn({ method: "POST" })
  .inputValidator((d) => SignupInput.parse(d))
  .handler(async ({ data }) => {
    if (process.env.ALLOW_SIGNUP === "false") throw new Error("Sign-up is closed. Contact us to get an account.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { findAuthUserByEmail, orgDb } = await import("./tenant.server");
    const { ensureEmailUserWithRole, generatePin } = await import("./auth.server");

    if (await findAuthUserByEmail(data.email)) {
      throw new Error("An account already exists with this email. Sign in instead.");
    }
    const { data: org, error } = await supabaseAdmin
      .from("organizations")
      .insert({ name: data.companyName, slug: data.slug, timezone: data.timezone })
      .select("id, slug")
      .single();
    if (error) {
      if (error.code === "23505") throw new Error("This company code is already taken. Pick another one.");
      if (error.code === "23514") throw new Error("Invalid company code or time zone.");
      throw new Error(error.message);
    }
    try {
      const db = orgDb(org.id);
      await ensureEmailUserWithRole(db, data.email, data.password, "admin");
      await db.from("app_settings").insert({ key: "kiosk_pin", value: generatePin().slice(0, 4) });
    } catch (e) {
      // Do not leave a half-created organization behind.
      await supabaseAdmin.from("organizations").delete().eq("id", org.id);
      throw e;
    }
    return { ok: true as const, slug: org.slug };
  });

// Public: returns the synthetic email for a machine, so client can sign in with pin.
export const getMachineLoginEmail = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ machineId: z.number().int().positive() }).parse(data))
  .handler(async ({ data }) => {
    const { machineEmail } = await import("./auth.server");
    return { email: machineEmail(data.machineId) };
  });

// Public: machines of a company that can sign in (id + name + has_pin). No PIN exposed.
export const listLoginMachines = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ orgSlug }).parse(d))
  .handler(async ({ data: input }) => {
    const db = await orgBySlug(input.orgSlug);
    const { data, error } = await db
      .from("machines")
      .select("id, name, category, pin")
      .order("category")
      .order("name");
    if (error) throw new Error(error.message);
    return (data ?? []).map((m) => ({
      id: m.id as number,
      name: m.name as string,
      category: m.category as string,
      hasPin: Boolean(m.pin),
    }));
  });

// Public: technicians of a company that can sign in (id + name + hasAccount).
export const listLoginTechnicians = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ orgSlug }).parse(d))
  .handler(async ({ data: input }) => {
    const db = await orgBySlug(input.orgSlug);
    const { data, error } = await db
      .from("technicians")
      .select("id, name, employee_id, auth_user_id, active")
      .eq("active", true)
      .order("name");
    if (error) throw new Error(error.message);
    return (data ?? []).map((t) => ({
      id: t.id as string,
      name: t.name as string,
      employeeId: (t.employee_id ?? null) as string | null,
      hasAccount: Boolean(t.auth_user_id),
    }));
  });

// Public: returns synthetic auth email for a technician (used by sign-in form).
export const getTechnicianLoginEmail = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ technicianId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const { technicianEmail } = await import("./auth.server");
    return { email: technicianEmail(data.technicianId) };
  });

// ---------------- Signed in ----------------

export type MyOrganization = { id: string; name: string; slug: string; timezone: string };

// Returns the caller's role, bound machine/technician and organization.
export const getMyRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getUserOrgId, getUserRoles, getOrganization } = await import("./tenant.server");
    const orgId = await getUserOrgId(context.userId);
    const rows = orgId ? await getUserRoles(context.userId, orgId) : [];
    const org: MyOrganization | null = orgId ? await getOrganization(orgId) : null;
    const isAdmin = rows.some((r) => r.role === "admin");
    const isExecutive = rows.some((r) => r.role === "executive");
    const machineRow = rows.find((r) => r.role === "machine");
    const techRow = rows.find((r) => r.role === "technician");
    return {
      role: (isAdmin
        ? "admin"
        : isExecutive
          ? "executive"
          : machineRow
            ? "machine"
            : techRow
              ? "technician"
              : null) as "admin" | "executive" | "machine" | "technician" | null,
      machineId: (machineRow?.machine_id ?? null) as number | null,
      technicianId: (techRow?.technician_id ?? null) as string | null,
      organization: org,
    };
  });

// Admin-only: update the organization's name and time zone.
export const updateMyOrganization = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((d) =>
    z.object({ name: z.string().trim().min(2).max(120), timezone: z.string().min(1).max(64) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("organizations")
      .update({ name: data.name, timezone: data.timezone })
      .eq("id", context.orgId);
    if (error) {
      if (error.code === "23514") throw new Error("Unknown time zone");
      throw new Error(error.message);
    }
    return { ok: true as const };
  });

// Admin-only: list machines with current PIN visible (admin can see PINs they manage).
export const listMachinesAdmin = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { data, error } = await context.db
      .from("machines")
      .select("id, name, category, pin, areas, maintainx_asset_id")
      .order("category")
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// Admin-only: set or regenerate machine PIN.
export const setMachinePin = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z
      .object({
        machineId: z.number().int().positive(),
        pin: pinSchema.optional(), // when omitted -> regenerate random
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { ensureMachineAuthUser, generatePin } = await import("./auth.server");
    const pin = data.pin ?? generatePin();
    await ensureMachineAuthUser(context.db, data.machineId, pin);
    return { pin };
  });

// Admin-only: rename machine.
export const renameMachine = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z.object({ machineId: z.number().int().positive(), name: z.string().trim().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db.from("machines").update({ name: data.name }).eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin-only: link a machine to its MaintainX asset (null to unlink).
export const setMachineMaintainxAsset = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z.object({ machineId: z.number().int().positive(), assetId: z.number().int().positive().nullable() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db
      .from("machines")
      .update({ maintainx_asset_id: data.assetId })
      .eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin-only: set the machine's area list (empty list clears it -> falls back to defaults).
export const setMachineAreas = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z
      .object({
        machineId: z.number().int().positive(),
        areas: z.array(z.string().trim().min(1).max(80)).max(40),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const areas = data.areas.map((a) => a.trim()).filter(Boolean);
    const { error } = await context.db
      .from("machines")
      .update({ areas: areas.length ? areas : null })
      .eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Technician accounts ----------------

// Admin-only: list technicians with account status.
export const listTechniciansAdmin = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { data, error } = await context.db
      .from("technicians")
      .select("id, name, employee_id, specialty, email, phone, hire_date, auth_user_id, active")
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// Admin-only: set or regenerate a technician PIN. Creates the auth user if missing.
export const setTechnicianPin = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z
      .object({
        technicianId: z.string().uuid(),
        pin: pinSchema.optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { ensureTechnicianAuthUser, generatePin } = await import("./auth.server");
    const pin = data.pin ?? generatePin();
    await ensureTechnicianAuthUser(context.db, data.technicianId, pin);
    return { pin };
  });

// Admin-only: ensure auth accounts for every active technician without one. Returns new PINs.
export const ensureAllTechnicianAccounts = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { ensureTechnicianAuthUser, generatePin } = await import("./auth.server");
    const { data, error } = await context.db
      .from("technicians")
      .select("id, name, auth_user_id, active")
      .eq("active", true)
      .is("auth_user_id", null);
    if (error) throw new Error(error.message);
    const created: { technicianId: string; name: string; pin: string }[] = [];
    for (const t of data ?? []) {
      const pin = generatePin();
      await ensureTechnicianAuthUser(context.db, t.id as string, pin);
      created.push({ technicianId: t.id as string, name: t.name as string, pin });
    }
    return { created };
  });

// Admin-only: update protected technician fields (name, employee_id, specialty, hire_date, etc.).
export const adminUpdateTechnician = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) =>
    z
      .object({
        technicianId: z.string().uuid(),
        patch: z.object({
          name: z.string().trim().min(1).max(120).optional(),
          employee_id: z.string().trim().max(60).nullable().optional(),
          specialty: z.enum(["electrician", "mechanic"]).nullable().optional(),
          hire_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
          phone: z.string().trim().max(40).nullable().optional(),
          email: z.string().trim().email().max(255).nullable().optional(),
          active: z.boolean().optional(),
        }),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { error } = await context.db
      .from("technicians")
      .update(data.patch)
      .eq("id", data.technicianId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Admin accounts ----------------

async function orgAdminIds(context: { db: import("./tenant.server").OrgDb }): Promise<Set<string>> {
  const { data, error } = await context.db.from("user_roles").select("user_id").eq("role", "admin");
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.user_id as string));
}

// Admin-only: list the organization's admins with email & created date.
export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireOrgAuth])
  .handler(async ({ context }) => {
    assertAdmin(context);
    const { listOrgUsers } = await import("./tenant.server");
    const ids = await orgAdminIds(context);
    const users = await listOrgUsers(context.orgId);
    return users
      .filter((u) => ids.has(u.id))
      .map((u) => ({
        userId: u.id,
        email: u.email ?? "",
        createdAt: u.created_at,
        isSelf: u.id === context.userId,
      }));
  });

// Admin-only: create a new admin of the organization (auth user + admin role).
export const createAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) => z.object({ email: emailSchema, password: passwordSchema }).parse(data))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { ensureEmailUserWithRole } = await import("./auth.server");
    const userId = await ensureEmailUserWithRole(context.db, data.email, data.password, "admin");
    return { ok: true, userId };
  });

// Admin-only: grant admin role to an existing member of the organization by email.
export const promoteToAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) => z.object({ email: emailSchema }).parse(data))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const { findAuthUserByEmail, assertUserInOrg } = await import("./tenant.server");
    const user = await findAuthUserByEmail(data.email);
    if (!user) throw new Error(`No user found with email ${data.email}`);
    await assertUserInOrg(user.id, context.orgId).catch(() => {
      throw new Error(`No user found with email ${data.email}`);
    });
    const { error: rErr } = await context.db
      .from("user_roles")
      .upsert({ user_id: user.id, role: "admin", machine_id: null }, { onConflict: "user_id,role" });
    if (rErr) throw new Error(rErr.message);
    return { ok: true, userId: user.id };
  });

// Admin-only: revoke admin role. Cannot revoke self or last admin.
export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) => z.object({ userId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    if (data.userId === context.userId) throw new Error("You cannot revoke your own admin access");
    const ids = await orgAdminIds(context);
    if (!ids.has(data.userId)) throw new Error("Not an admin of this organization");
    if (ids.size <= 1) throw new Error("Cannot remove the last admin");
    const { error } = await context.db
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .eq("role", "admin");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin-only: reset another admin's password (admins of the same organization only).
export const resetAdminPassword = createServerFn({ method: "POST" })
  .middleware([requireOrgAuth])
  .inputValidator((data) => z.object({ userId: z.string().uuid(), password: passwordSchema }).parse(data))
  .handler(async ({ data, context }) => {
    assertAdmin(context);
    const ids = await orgAdminIds(context);
    if (!ids.has(data.userId)) throw new Error("Not an admin of this organization");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const upd = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (upd.error) throw new Error(upd.error.message);
    return { ok: true };
  });
