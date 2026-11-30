# Karios

Karios gets broken-down machines running again fast: operators declare a
breakdown from the machine or a shop-floor station, the right available
technician is notified (electrical faults go to electricians), the alert
escalates to everyone after 10 minutes, and every repair feeds MTTA / MTTR /
MTBF / availability dashboards, a daily report and an executive portal.

Maintenance work is managed in Karios itself, without a third-party CMMS:
work orders (corrective, preventive, inspection, improvement, safety) with
priority, due date, assignee and checklist, and preventive maintenance plans
that repeat and generate their work orders.

Karios is multi-company: each customer is an **organization** with its own
machines, stations, technicians, settings and history. A user belongs to one
organization.

## Stack

TanStack Start (React 19, server functions), Tailwind, shadcn/ui, Supabase
(Postgres, Auth, Storage, Realtime). Builds with Vite; the default Nitro
target is Cloudflare.

## Run locally

```bash
bun install
cp .env.example .env   # fill in Supabase keys, VAPID keys, CRON_SECRET
bun run dev
```

Behind an HTTP proxy, start Node with `NODE_USE_ENV_PROXY=1`.

## Database

Migrations live in `supabase/migrations` (apply them in order to a new
Supabase project). Tenant isolation:

- `organizations` and `organization_members` (one organization per user)
- `organization_id` on every business table, defaulting to the caller's
  organization
- a restrictive `tenant_isolation` row-level-security policy on every table
- composite foreign keys so rows cannot reference another organization
- server code uses `orgDb(orgId)` (`src/lib/tenant.server.ts`), a
  service-role client that filters and stamps every query

Isolation tests run on a throwaway local PostgreSQL 17:

```bash
PGHOST=... PGUSER=postgres supabase/tests/run.sh
```

## Companies

- Self-service: `/signup` (disable with `ALLOW_SIGNUP=false`).
- Command line:

```bash
node --env-file=.env scripts/create-organization.mjs --name "Acme Steel" --slug acme-steel --timezone America/Toronto --email admin@acme.com --password '...'
```

Shop-floor devices ask once for the **company code** (the organization slug,
shown in Settings → Company): machines and technicians sign in with a PIN,
stations live at `/station/<company>/<code>`, the wall display at
`/kiosk?org=<company>`.

## Escalation scheduler

Escalation runs when something POSTs to `/api/public/hooks/escalate-down`
with the header `x-cron-secret: $CRON_SECRET`, ideally every minute
(for example with Supabase `pg_cron` + `pg_net`, or any external cron).

## Integrations

- **Google Sheets export** (optional): only through Lovable's connector
  gateway (`LOVABLE_API_KEY`, `GOOGLE_SHEETS_API_KEY`); otherwise disabled.
