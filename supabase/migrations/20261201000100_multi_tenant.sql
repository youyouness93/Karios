-- Multi-tenancy: every business row belongs to exactly one organization
-- (a customer plant), and every user belongs to exactly one organization.
--
-- How isolation works
--   * organization_members maps a user to their single organization
--     (user_id is the primary key, so one organization per account).
--   * public.current_org_id() returns the caller's organization.
--   * Every business table gets organization_id NOT NULL. Its default is
--     current_org_id(), so inserts from a signed-in client are stamped
--     automatically; service-role code has no session and MUST pass it.
--   * Every business table gets one RESTRICTIVE policy "tenant_isolation".
--     Restrictive policies are AND-ed with the existing permissive ones, so
--     the 53 role policies from the baseline keep working unchanged but can
--     never reach another organization's rows, even the ones that say
--     USING (true).
--   * Foreign keys between business tables become composite
--     (organization_id, x_id), so even service-role code cannot link a row
--     to a parent that belongs to another organization.

SET search_path = public;

-- ---------------------------------------------------------------------------
-- Organizations and membership
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.is_valid_timezone(tz text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = tz)
$$;

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  timezone text NOT NULL DEFAULT 'America/Toronto'
    CHECK (public.is_valid_timezone(timezone)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER organizations_updated_at BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.organization_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE FUNCTION public.current_org_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT organization_id FROM public.organization_members WHERE user_id = auth.uid()
$$;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

-- Clients may read their own organization and its member list; all writes go
-- through service-role server functions.
CREATE POLICY "Members read own organization" ON public.organizations
  FOR SELECT TO authenticated USING (id = (SELECT public.current_org_id()));
CREATE POLICY "Members read own organization members" ON public.organization_members
  FOR SELECT TO authenticated USING (organization_id = (SELECT public.current_org_id()));

GRANT SELECT ON public.organizations, public.organization_members TO authenticated;
GRANT ALL ON public.organizations, public.organization_members TO service_role;

-- ---------------------------------------------------------------------------
-- organization_id on every business table + tenant_isolation policy
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'admin_notification_prefs', 'app_settings', 'executive_notes',
    'inspection_tour_items', 'inspection_tours', 'license_types',
    'machine_technician_preferences', 'machines', 'maintainx_assignments',
    'pm_schedules', 'pm_work_orders', 'push_subscriptions', 'repair_history',
    'stations', 'technician_breaks', 'technician_exception_breaks',
    'technician_exceptions', 'technician_licenses', 'technician_notifications',
    'technicians', 'user_roles'
  ] LOOP
    EXECUTE format(
      'ALTER TABLE public.%I ADD COLUMN organization_id uuid NOT NULL '
      'DEFAULT public.current_org_id() '
      'REFERENCES public.organizations(id) ON DELETE CASCADE', t);
    EXECUTE format(
      'CREATE INDEX %I ON public.%I (organization_id)', t || '_organization_id_idx', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON public.%I AS RESTRICTIVE FOR ALL TO public '
      'USING (organization_id = (SELECT public.current_org_id())) '
      'WITH CHECK (organization_id = (SELECT public.current_org_id()))', t);
  END LOOP;
END $$;

-- The kiosk read every machine anonymously. With several customers an
-- anonymous caller has no organization, so this policy is removed; the kiosk
-- will read through a PIN-checked server function instead.
DROP POLICY "Anon can view machines for kiosk" ON public.machines;

-- ---------------------------------------------------------------------------
-- Uniqueness is now per organization
-- ---------------------------------------------------------------------------

ALTER TABLE public.app_settings DROP CONSTRAINT app_settings_pkey;
ALTER TABLE public.app_settings ADD PRIMARY KEY (organization_id, key);

ALTER TABLE public.stations DROP CONSTRAINT stations_code_key;
ALTER TABLE public.stations ADD CONSTRAINT stations_org_code_key UNIQUE (organization_id, code);

ALTER TABLE public.license_types DROP CONSTRAINT license_types_name_key;
ALTER TABLE public.license_types ADD CONSTRAINT license_types_org_name_key UNIQUE (organization_id, name);

ALTER TABLE public.technicians DROP CONSTRAINT technicians_name_key;
ALTER TABLE public.technicians ADD CONSTRAINT technicians_org_name_key UNIQUE (organization_id, name);

DROP INDEX public.technicians_employee_id_key;
CREATE UNIQUE INDEX technicians_org_employee_id_key ON public.technicians (organization_id, employee_id)
  WHERE employee_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Composite keys so references cannot cross organizations
-- ---------------------------------------------------------------------------

ALTER TABLE public.machines ADD CONSTRAINT machines_org_id_key UNIQUE (organization_id, id);
ALTER TABLE public.technicians ADD CONSTRAINT technicians_org_id_key UNIQUE (organization_id, id);
ALTER TABLE public.stations ADD CONSTRAINT stations_org_id_key UNIQUE (organization_id, id);
ALTER TABLE public.pm_schedules ADD CONSTRAINT pm_schedules_org_id_key UNIQUE (organization_id, id);
ALTER TABLE public.technician_exceptions ADD CONSTRAINT technician_exceptions_org_id_key UNIQUE (organization_id, id);
ALTER TABLE public.inspection_tours ADD CONSTRAINT inspection_tours_org_id_key UNIQUE (organization_id, id);
ALTER TABLE public.license_types ADD CONSTRAINT license_types_org_id_key UNIQUE (organization_id, id);

-- Replace a single-column FK by a composite one. on_delete may name the
-- column to null (PostgreSQL 15+ "SET NULL (col)") so organization_id is kept.
CREATE FUNCTION pg_temp.scope_fk(
  tbl text, old_fk text, col text, parent text, parent_col text, on_delete text
) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF old_fk IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', tbl, old_fk);
  END IF;
  EXECUTE format(
    'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (organization_id, %I) '
    'REFERENCES public.%I (organization_id, %I) ON DELETE %s',
    tbl, tbl || '_' || col || '_org_fkey', col, parent, parent_col, on_delete);
END $$;

SELECT pg_temp.scope_fk('inspection_tour_items', 'inspection_tour_items_machine_id_fkey', 'machine_id', 'machines', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('inspection_tour_items', 'inspection_tour_items_tour_id_fkey', 'tour_id', 'inspection_tours', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('machine_technician_preferences', 'machine_technician_preferences_machine_id_fkey', 'machine_id', 'machines', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('machine_technician_preferences', 'machine_technician_preferences_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('machines', 'machines_station_id_fkey', 'station_id', 'stations', 'id', 'SET NULL (station_id)');
SELECT pg_temp.scope_fk('maintainx_assignments', 'maintainx_assignments_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('pm_schedules', 'pm_schedules_machine_id_fkey', 'machine_id', 'machines', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('pm_work_orders', 'pm_work_orders_pm_id_fkey', 'pm_id', 'pm_schedules', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('push_subscriptions', 'push_subscriptions_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('repair_history', 'repair_history_machine_id_fkey', 'machine_id', 'machines', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_breaks', 'technician_breaks_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_exception_breaks', 'technician_exception_breaks_exception_id_fkey', 'exception_id', 'technician_exceptions', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_exceptions', 'technician_exceptions_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_licenses', 'technician_licenses_license_type_id_fkey', 'license_type_id', 'license_types', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_licenses', 'technician_licenses_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_notifications', 'technician_notifications_machine_id_fkey', 'machine_id', 'machines', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('technician_notifications', 'technician_notifications_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('user_roles', 'user_roles_machine_id_fkey', 'machine_id', 'machines', 'id', 'CASCADE');
SELECT pg_temp.scope_fk('user_roles', 'user_roles_technician_id_fkey', 'technician_id', 'technicians', 'id', 'CASCADE');

-- Users referenced by business rows must be members of the same organization.
-- The original FKs to auth.users stay in place; these are added on top.
SELECT pg_temp.scope_fk('user_roles', NULL, 'user_id', 'organization_members', 'user_id', 'CASCADE');
SELECT pg_temp.scope_fk('admin_notification_prefs', NULL, 'user_id', 'organization_members', 'user_id', 'CASCADE');
SELECT pg_temp.scope_fk('executive_notes', NULL, 'author_id', 'organization_members', 'user_id', 'CASCADE');
SELECT pg_temp.scope_fk('push_subscriptions', NULL, 'user_id', 'organization_members', 'user_id', 'CASCADE');
SELECT pg_temp.scope_fk('technicians', NULL, 'auth_user_id', 'organization_members', 'user_id', 'SET NULL (auth_user_id)');
SELECT pg_temp.scope_fk('machines', NULL, 'auth_user_id', 'organization_members', 'user_id', 'SET NULL (auth_user_id)');
