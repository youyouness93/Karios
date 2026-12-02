// Organization (tenant) scoping for server code. Server-only: never import
// from a route or *.functions.ts at the top level (use a dynamic import).
//
// The service-role client bypasses row-level security, so every server-side
// query must be limited to one organization by hand. orgDb() does it for us:
//
//   const db = orgDb(orgId);
//   db.from("machines").select("*")            -> ... AND organization_id = orgId
//   db.from("machines").update(v).eq("id", 1)  -> ... AND organization_id = orgId
//   db.from("machines").delete().eq("id", 1)   -> ... AND organization_id = orgId
//   db.from("machines").insert({ name })       -> { name, organization_id: orgId }
//
// The database adds a second line of defence: composite foreign keys make it
// impossible to link a row to another organization's parent row.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type AdminClient = typeof supabaseAdmin;
type PublicTable = keyof Database["public"]["Tables"];

/** Tables without organization_id; they are read through dedicated helpers. */
const UNSCOPED_TABLES = new Set<string>([
  "organizations",
  "organization_members",
  // Platform tables (Karios HQ), no organization_id: only src/lib/hq.server.ts uses them.
  "demo_requests",
  "hq_accounts",
  "hq_push_subscriptions",
  "hq_audit_log",
]);

export type AppRole = Database["public"]["Enums"]["app_role"];
export type RoleRow = { role: AppRole; machine_id: number | null; technician_id: string | null };

function stamp<T>(values: T, orgId: string): T {
  const one = (v: Record<string, unknown>) => {
    if (v.organization_id != null && v.organization_id !== orgId) {
      throw new Error("Refusing to write a row for another organization");
    }
    return { ...v, organization_id: orgId };
  };
  return (Array.isArray(values) ? values.map(one) : one(values as Record<string, unknown>)) as T;
}

/**
 * A service-role client whose table queries are limited to one organization.
 * Only `.from()` is exposed: auth admin calls must go through the helpers
 * below so they can be checked against the organization too.
 */
export function orgDb(orgId: string) {
  if (!orgId) throw new Error("Missing organization");
  const from = ((table: PublicTable) => {
    if (UNSCOPED_TABLES.has(table)) throw new Error(`orgDb cannot query ${table}`);
    const qb = supabaseAdmin.from(table) as unknown as {
      select: (...a: unknown[]) => { eq: (c: string, v: unknown) => unknown };
      update: (...a: unknown[]) => { eq: (c: string, v: unknown) => unknown };
      delete: (...a: unknown[]) => { eq: (c: string, v: unknown) => unknown };
      insert: (v: unknown, o?: unknown) => unknown;
      upsert: (v: unknown, o?: unknown) => unknown;
    };
    return {
      select: (...a: unknown[]) => qb.select(...a).eq("organization_id", orgId),
      update: (...a: unknown[]) => qb.update(...a).eq("organization_id", orgId),
      delete: (...a: unknown[]) => qb.delete(...a).eq("organization_id", orgId),
      insert: (v: unknown, o?: unknown) => qb.insert(stamp(v, orgId), o),
      upsert: (v: unknown, o?: unknown) => qb.upsert(stamp(v, orgId), o),
    };
  }) as unknown as AdminClient["from"];
  return { orgId, from };
}

export type OrgDb = ReturnType<typeof orgDb>;

// ---------------------------------------------------------------------------
// Resolving the organization of a caller
// ---------------------------------------------------------------------------

export type Organization = { id: string; name: string; slug: string; timezone: string; language: "en" | "fr" };

export async function getOrganization(orgId: string): Promise<Organization> {
  const { data, error } = await supabaseAdmin
    .from("organizations")
    .select("id, name, slug, timezone, language")
    .eq("id", orgId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Organization not found");
  return data as Organization;
}

export async function getOrganizationBySlug(slug: string): Promise<Organization | null> {
  const { data, error } = await supabaseAdmin
    .from("organizations")
    .select("id, name, slug, timezone, language")
    .eq("slug", slug.trim().toLowerCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Organization | null;
}

export async function getUserOrgId(userId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.organization_id ?? null;
}

export async function getUserRoles(userId: string, orgId: string): Promise<RoleRow[]> {
  const { data, error } = await orgDb(orgId)
    .from("user_roles")
    .select("role, machine_id, technician_id")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return (data ?? []) as RoleRow[];
}

/** Throws unless the user is a member of the organization. */
export async function assertUserInOrg(userId: string, orgId: string): Promise<void> {
  const owner = await getUserOrgId(userId);
  if (owner !== orgId) throw new Error("Forbidden");
}

/** Adds a user to an organization. A user can belong to one organization only. */
export async function addMember(userId: string, orgId: string): Promise<void> {
  const current = await getUserOrgId(userId);
  if (current === orgId) return;
  if (current) throw new Error("This account already belongs to another organization");
  const { error } = await supabaseAdmin
    .from("organization_members")
    .insert({ user_id: userId, organization_id: orgId });
  if (error) throw new Error(error.message);
}

/** Auth users that are members of the organization (for admin screens). */
export async function listOrgUsers(orgId: string) {
  const { data: members, error } = await supabaseAdmin
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", orgId);
  if (error) throw new Error(error.message);
  const ids = new Set((members ?? []).map((m) => m.user_id));
  type AuthUser = Extract<
    Awaited<ReturnType<AdminClient["auth"]["admin"]["listUsers"]>>["data"],
    { users: unknown[] }
  >["users"][number];
  const users: AuthUser[] = [];
  for (let page = 1; ; page++) {
    const res = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (res.error) throw new Error(res.error.message);
    users.push(...res.data.users.filter((u) => ids.has(u.id)));
    if (res.data.users.length < 1000) break;
  }
  return users;
}

/** Finds an auth user by email across the whole project (emails are global). */
export async function findAuthUserByEmail(email: string) {
  const target = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const res = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (res.error) throw new Error(res.error.message);
    const hit = res.data.users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (res.data.users.length < 1000) return null;
  }
}

// ---------------------------------------------------------------------------
// Station / kiosk scopes (devices without a user session)
// ---------------------------------------------------------------------------

function samePin(stored: string, given: string): boolean {
  if (!stored || stored.length !== given.length) return false;
  let m = 0;
  for (let i = 0; i < stored.length; i++) m |= stored.charCodeAt(i) ^ given.charCodeAt(i);
  return m === 0;
}

/** Verifies a station PIN and returns the station's organization scope. */
export async function stationScope(stationId: string, pin: string): Promise<OrgDb> {
  const { data, error } = await supabaseAdmin
    .from("stations")
    .select("pin, organization_id")
    .eq("id", stationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Station not found");
  if (!samePin(data.pin ?? "", pin)) throw new Error("Wrong PIN");
  return orgDb(data.organization_id);
}

/** Verifies an organization's kiosk PIN and returns its scope. */
export async function kioskScope(orgSlug: string, pin: string): Promise<OrgDb> {
  const org = await getOrganizationBySlug(orgSlug);
  if (!org) throw new Error("Unknown organization");
  const db = orgDb(org.id);
  const { data } = await db.from("app_settings").select("value").eq("key", "kiosk_pin").maybeSingle();
  if (!samePin((data?.value ?? "") as string, pin)) throw new Error("Wrong PIN");
  return db;
}
