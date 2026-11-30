import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Public: bootstrap initial admin from env vars. Idempotent.
export const bootstrapAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const { ensureSeedAdmin } = await import("./auth.server");
  return ensureSeedAdmin();
});

// Public: returns the synthetic email for a machine, so client can sign in with pin.
export const getMachineLoginEmail = createServerFn({ method: "POST" })
  .inputValidator((data) => z.object({ machineId: z.number().int().positive() }).parse(data))
  .handler(async ({ data }) => {
    const { machineEmail } = await import("./auth.server");
    return { email: machineEmail(data.machineId) };
  });

// Public: list machines available to log in as (id + name + has_pin). No PIN exposed.
export const listLoginMachines = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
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

// Returns the caller's role (admin | machine | technician | null) and bound machine_id/technician_id.
export const getMyRole = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_roles")
      .select("role, machine_id, technician_id")
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as { role: string; machine_id: number | null; technician_id: string | null }[];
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
    };
  });

// Admin-only: list machines with current PIN visible (admin can see PINs they manage).
export const listMachinesAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // verify admin
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin");
    if (!roles?.length) throw new Error("Forbidden");
    const { data, error } = await context.supabase
      .from("machines")
      .select("id, name, category, pin, areas")
      .order("category")
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const pinSchema = z.string().regex(/^[0-9]{6}$/, "PIN must be 6 digits");

// Admin-only: set or regenerate machine PIN.
export const setMachinePin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        machineId: z.number().int().positive(),
        pin: pinSchema.optional(), // when omitted -> regenerate random
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    // require admin role
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin");
    if (!roles?.length) throw new Error("Forbidden");

    const { ensureMachineAuthUser, generatePin } = await import("./auth.server");
    const pin = data.pin ?? generatePin();
    await ensureMachineAuthUser(data.machineId, pin);
    return { pin };
  });

// Admin-only: rename machine.
export const renameMachine = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ machineId: z.number().int().positive(), name: z.string().trim().min(1).max(120) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin");
    if (!roles?.length) throw new Error("Forbidden");
    const { error } = await context.supabase.from("machines").update({ name: data.name }).eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin-only: set the machine's area list (empty list clears it -> falls back to defaults).
export const setMachineAreas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        machineId: z.number().int().positive(),
        areas: z.array(z.string().trim().min(1).max(80)).max(40),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin");
    if (!roles?.length) throw new Error("Forbidden");
    const areas = data.areas.map((a) => a.trim()).filter(Boolean);
    const { error } = await context.supabase
      .from("machines")
      .update({ areas: areas.length ? areas : null })
      .eq("id", data.machineId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------- Technician accounts ----------------

interface AuthCtx {
  supabase: { from: (t: string) => { select: (s: string) => { eq: (c: string, v: unknown) => { eq: (c: string, v: unknown) => Promise<{ data: unknown[] | null }> } } } };
  userId: string;
}
async function assertAdmin(ctx: AuthCtx) {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId).eq("role", "admin");
  if (!data?.length) throw new Error("Forbidden");
}

// Public: list technicians that can sign in (id + name + hasAccount).
export const listLoginTechnicians = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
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

// Admin-only: list technicians with account status.
export const listTechniciansAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("technicians")
      .select("id, name, employee_id, specialty, email, phone, hire_date, auth_user_id, active")
      .order("name");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// Admin-only: set or regenerate a technician PIN. Creates the auth user if missing.
export const setTechnicianPin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z
      .object({
        technicianId: z.string().uuid(),
        pin: pinSchema.optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { ensureTechnicianAuthUser, generatePin } = await import("./auth.server");
    const pin = data.pin ?? generatePin();
    await ensureTechnicianAuthUser(data.technicianId, pin);
    return { pin };
  });

// Admin-only: ensure auth accounts for every active technician without one. Returns new PINs.
export const ensureAllTechnicianAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ensureTechnicianAuthUser, generatePin } = await import("./auth.server");
    const { data, error } = await supabaseAdmin
      .from("technicians")
      .select("id, name, auth_user_id, active")
      .eq("active", true)
      .is("auth_user_id", null);
    if (error) throw new Error(error.message);
    const created: { technicianId: string; name: string; pin: string }[] = [];
    for (const t of data ?? []) {
      const pin = generatePin();
      await ensureTechnicianAuthUser(t.id as string, pin);
      created.push({ technicianId: t.id as string, name: t.name as string, pin });
    }
    return { created };
  });

// Admin-only: update protected technician fields (name, employee_id, specialty, hire_date, etc.).
export const adminUpdateTechnician = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("technicians")
      .update(data.patch as never)
      .eq("id", data.technicianId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


// ---------------- Admin accounts ----------------

const passwordSchema = z.string().min(8).max(200);
const emailSchema = z.string().trim().toLowerCase().email().max(255);

// Admin-only: list all admins with email & created date.
export const listAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles, error } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    if (error) throw new Error(error.message);
    const ids = new Set((roles ?? []).map((r) => r.user_id as string));
    const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (list.error) throw new Error(list.error.message);
    return list.data.users
      .filter((u) => ids.has(u.id))
      .map((u) => ({
        userId: u.id,
        email: u.email ?? "",
        createdAt: u.created_at,
        isSelf: u.id === context.userId,
      }));
  });

// Admin-only: create a new admin (auth user + admin role).
export const createAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ email: emailSchema, password: passwordSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let userId: string | undefined;
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { kind: "admin" },
    });
    if (created.error) {
      const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (list.error) throw new Error(created.error.message);
      const existing = list.data.users.find((u) => u.email?.toLowerCase() === data.email);
      if (!existing) throw new Error(created.error.message);
      userId = existing.id;
      const upd = await supabaseAdmin.auth.admin.updateUserById(userId, { password: data.password });
      if (upd.error) throw new Error(upd.error.message);
    } else {
      userId = created.data.user!.id;
    }
    const { error: rErr } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: userId, role: "admin", machine_id: null } as never, { onConflict: "user_id,role" });
    if (rErr) throw new Error(rErr.message);
    return { ok: true, userId };
  });

// Admin-only: grant admin role to an existing user by email.
export const promoteToAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ email: emailSchema }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const list = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (list.error) throw new Error(list.error.message);
    const user = list.data.users.find((u) => u.email?.toLowerCase() === data.email);
    if (!user) throw new Error(`No user found with email ${data.email}`);
    const { error: rErr } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: user.id, role: "admin", machine_id: null } as never, { onConflict: "user_id,role" });
    if (rErr) throw new Error(rErr.message);
    return { ok: true, userId: user.id };
  });

// Admin-only: revoke admin role. Cannot revoke self or last admin.
export const revokeAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ userId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    if (data.userId === context.userId) throw new Error("You cannot revoke your own admin access");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error: cErr } = await supabaseAdmin
      .from("user_roles")
      .select("user_id", { count: "exact", head: true })
      .eq("role", "admin");
    if (cErr) throw new Error(cErr.message);
    if ((count ?? 0) <= 1) throw new Error("Cannot remove the last admin");
    const { error } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.userId)
      .eq("role", "admin");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Admin-only: reset another admin's password.
export const resetAdminPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) =>
    z.object({ userId: z.string().uuid(), password: passwordSchema }).parse(data),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const upd = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (upd.error) throw new Error(upd.error.message);
    return { ok: true };
  });
