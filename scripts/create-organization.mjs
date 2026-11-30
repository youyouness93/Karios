// Create a company (organization) and its first admin from the command line.
//
//   node --env-file=.env scripts/create-organization.mjs \
//     --name "Acme Steel" --slug acme-steel --timezone America/Toronto \
//     --email admin@acme.com --password 'a-strong-password'
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Prints the organization id.
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    name: { type: "string" },
    slug: { type: "string" },
    timezone: { type: "string", default: "UTC" },
    email: { type: "string" },
    password: { type: "string" },
    "kiosk-pin": { type: "string" },
  },
});
for (const k of ["name", "slug", "email", "password"]) {
  if (!args[k]) {
    console.error(`Missing --${k}`);
    process.exit(1);
  }
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (use --env-file=.env)");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserByEmail(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
}

const { data: org, error: orgErr } = await sb
  .from("organizations")
  .insert({ name: args.name, slug: args.slug, timezone: args.timezone })
  .select("id, slug")
  .single();
if (orgErr) throw orgErr;

let user = await findUserByEmail(args.email);
if (!user) {
  const { data, error } = await sb.auth.admin.createUser({
    email: args.email,
    password: args.password,
    email_confirm: true,
    user_metadata: { kind: "admin" },
  });
  if (error) throw error;
  user = data.user;
}

const { error: memErr } = await sb.from("organization_members").insert({ user_id: user.id, organization_id: org.id });
if (memErr) throw memErr;
const { error: roleErr } = await sb
  .from("user_roles")
  .insert({ organization_id: org.id, user_id: user.id, role: "admin" });
if (roleErr) throw roleErr;
const kioskPin = args["kiosk-pin"] ?? String(1000 + Math.floor(Math.random() * 9000));
await sb.from("app_settings").insert({ organization_id: org.id, key: "kiosk_pin", value: kioskPin });

console.log(JSON.stringify({ organizationId: org.id, slug: org.slug, adminUserId: user.id, kioskPin }, null, 2));
