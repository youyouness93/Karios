-- Tenant isolation tests. Run on a throwaway database after the stub and all
-- migrations (see supabase/tests/run.sh). Any failure raises an exception and
-- psql (ON_ERROR_STOP) exits non-zero.
--
-- Two organizations, A and B, each get one row in every business table.
-- Then each kind of user is impersonated through RLS (role "authenticated"
-- or "anon" plus a JWT "sub"), exactly as PostgREST / Realtime do.

\set ON_ERROR_STOP on
SET client_min_messages = warning;

BEGIN;

-- ---------------------------------------------------------------- fixtures
INSERT INTO auth.users (id, email) VALUES
  ('a0000000-0000-0000-0000-00000000000a', 'admin-a@test'),
  ('a0000000-0000-0000-0000-0000000000a1', 'tech-a@test'),
  ('a0000000-0000-0000-0000-0000000000a2', 'machine-a@test'),
  ('a0000000-0000-0000-0000-0000000000a3', 'exec-a@test'),
  ('b0000000-0000-0000-0000-00000000000b', 'admin-b@test'),
  ('c0000000-0000-0000-0000-00000000000c', 'nobody@test');

INSERT INTO organizations (id, name, slug) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000000', 'Plant A', 'plant-a'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'Plant B', 'plant-b');

INSERT INTO organization_members (user_id, organization_id) VALUES
  ('a0000000-0000-0000-0000-00000000000a', 'aaaaaaaa-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-0000000000a1', 'aaaaaaaa-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-0000000000a2', 'aaaaaaaa-0000-0000-0000-000000000000'),
  ('a0000000-0000-0000-0000-0000000000a3', 'aaaaaaaa-0000-0000-0000-000000000000'),
  ('b0000000-0000-0000-0000-00000000000b', 'bbbbbbbb-0000-0000-0000-000000000000');

-- One row of everything per organization. Ids are chosen so A and B rows can
-- be told apart: machines 1 (A) / 2 (B), etc.
DO $$
DECLARE
  o record;
BEGIN
  FOR o IN
    SELECT * FROM (VALUES
      ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 1, 'a0000000-0000-0000-0000-00000000000a'::uuid, 'a'),
      ('bbbbbbbb-0000-0000-0000-000000000000'::uuid, 2, 'b0000000-0000-0000-0000-00000000000b'::uuid, 'b')
    ) v(org, n, admin_id, tag)
  LOOP
    INSERT INTO stations (id, organization_id, code, name, pin)
      VALUES (('5' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, o.org, 'S1', 'Station', '1234');
    INSERT INTO technicians (id, organization_id, name, initials)
      VALUES (('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, o.org, 'Same Name', 'SN');
    INSERT INTO machines (id, organization_id, name, status, station_id, assigned_technician_ids)
      VALUES (o.n, o.org, 'Shear ' || o.tag, 'down',
              ('5' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid,
              ARRAY[('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid]);
    INSERT INTO user_roles (organization_id, user_id, role) VALUES (o.org, o.admin_id, 'admin');
    INSERT INTO app_settings (organization_id, key, value) VALUES (o.org, 'kiosk_pin', '1234');
    INSERT INTO admin_notification_prefs (organization_id, user_id) VALUES (o.org, o.admin_id);
    INSERT INTO executive_notes (organization_id, author_id, period_start, period_end, body)
      VALUES (o.org, o.admin_id, '2026-01-01', '2026-01-31', 'note');
    INSERT INTO license_types (id, organization_id, name)
      VALUES (('2' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, o.org, 'Forklift');
    INSERT INTO machine_technician_preferences (organization_id, machine_id, technician_id)
      VALUES (o.org, o.n, ('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid);
    INSERT INTO pm_schedules (id, organization_id, machine_id, planned_start)
      VALUES (('3' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, o.org, o.n, now());
    INSERT INTO work_orders (organization_id, title, type, machine_id, assigned_technician_id, pm_schedule_id)
      VALUES (o.org, 'Lubrication', 'preventive', o.n,
              ('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid,
              ('3' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid);
    INSERT INTO push_subscriptions (organization_id, user_id, endpoint, p256dh, auth)
      VALUES (o.org, o.admin_id, 'https://push/' || o.tag, 'k', 'a');
    INSERT INTO repair_history (organization_id, machine_id, breakdown_at, acknowledged_at, repair_description, total_downtime_minutes)
      VALUES (o.org, o.n, now() - interval '1 hour', now() - interval '50 minutes', 'fixed', 60);
    INSERT INTO technician_breaks (organization_id, technician_id, start_time, end_time)
      VALUES (o.org, ('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, '10:00', '10:15');
    INSERT INTO technician_exceptions (id, organization_id, technician_id, date, kind)
      VALUES (('4' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, o.org,
              ('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, '2026-12-01', 'absence');
    INSERT INTO technician_exception_breaks (organization_id, exception_id, start_time, end_time)
      VALUES (o.org, ('4' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, '10:00', '10:15');
    INSERT INTO technician_licenses (organization_id, technician_id, license_type_id)
      VALUES (o.org, ('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid,
              ('2' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid);
    INSERT INTO technician_notifications (organization_id, technician_id, machine_id, kind)
      VALUES (o.org, ('7' || repeat(o.n::text, 7) || '-0000-0000-0000-000000000000')::uuid, o.n, 'initial');
  END LOOP;
END $$;

-- Org A also has a technician user, a machine user and an executive.
UPDATE technicians SET auth_user_id = 'a0000000-0000-0000-0000-0000000000a1'
  WHERE id = '71111111-0000-0000-0000-000000000000';
INSERT INTO user_roles (organization_id, user_id, role, technician_id) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000a1', 'technician', '71111111-0000-0000-0000-000000000000');
INSERT INTO user_roles (organization_id, user_id, role, machine_id) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000a2', 'machine', 1);
INSERT INTO user_roles (organization_id, user_id, role) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000a3', 'executive');

-- ---------------------------------------------------------------- helpers
CREATE FUNCTION pg_temp.act_as(uid uuid, r text DEFAULT 'authenticated') RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  EXECUTE format('SET LOCAL ROLE %I', r);
END $$;

-- For the impersonated user: every business table must show zero rows of
-- any other organization.
CREATE FUNCTION pg_temp.assert_no_foreign_rows(own_org uuid, who text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  t text; n bigint;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.column_name = 'organization_id'
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE organization_id IS DISTINCT FROM %L', t, own_org) INTO n;
    IF n <> 0 THEN
      RAISE EXCEPTION 'FAIL [%]: sees % foreign row(s) in %', who, n, t;
    END IF;
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION pg_temp.act_as(uuid, text), pg_temp.assert_no_foreign_rows(uuid, text) TO PUBLIC;

-- ---------------------------------------------------------------- tests

-- 1. Admin A sees all of A (one row in every table) and nothing of B.
SELECT pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
SELECT pg_temp.assert_no_foreign_rows('aaaaaaaa-0000-0000-0000-000000000000', 'admin A');
DO $$
DECLARE t text; n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['machines','technicians','repair_history','technician_notifications',
                           'pm_schedules','work_orders','technician_exceptions','technician_breaks',
                           'technician_licenses','license_types',
                           'machine_technician_preferences',
                           'app_settings','admin_notification_prefs','push_subscriptions','user_roles']
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    IF n = 0 THEN RAISE EXCEPTION 'FAIL [admin A]: cannot see own rows in %', t; END IF;
  END LOOP;
  ASSERT (SELECT count(*) FROM organizations) = 1, 'admin A should see only its organization';
  ASSERT (SELECT name FROM organizations) = 'Plant A', 'admin A sees wrong organization';
  ASSERT (SELECT count(*) FROM organization_members WHERE organization_id <> 'aaaaaaaa-0000-0000-0000-000000000000') = 0,
    'admin A sees members of another organization';
END $$;
RESET ROLE;

-- 2. Technician A: tables whose role policy is USING (true) must still hide B.
SELECT pg_temp.act_as('a0000000-0000-0000-0000-0000000000a1');
SELECT pg_temp.assert_no_foreign_rows('aaaaaaaa-0000-0000-0000-000000000000', 'technician A');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM technicians) = 1, 'technician A should see exactly its plant''s technician';
  ASSERT (SELECT count(*) FROM repair_history) = 1, 'technician A should see only plant A history';
END $$;
RESET ROLE;

-- 3. Machine user and executive of A.
SELECT pg_temp.act_as('a0000000-0000-0000-0000-0000000000a2');
SELECT pg_temp.assert_no_foreign_rows('aaaaaaaa-0000-0000-0000-000000000000', 'machine A');
RESET ROLE;
SELECT pg_temp.act_as('a0000000-0000-0000-0000-0000000000a3');
SELECT pg_temp.assert_no_foreign_rows('aaaaaaaa-0000-0000-0000-000000000000', 'executive A');
RESET ROLE;

-- 4. Admin B mirrors admin A.
SELECT pg_temp.act_as('b0000000-0000-0000-0000-00000000000b');
SELECT pg_temp.assert_no_foreign_rows('bbbbbbbb-0000-0000-0000-000000000000', 'admin B');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM machines) = 1, 'admin B should see its own machine';
END $$;
RESET ROLE;

-- 5. A signed-in user with no organization, and an anonymous caller, see nothing.
SELECT pg_temp.act_as('c0000000-0000-0000-0000-00000000000c');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM machines) = 0, 'user without organization sees machines';
  ASSERT (SELECT count(*) FROM technicians) = 0, 'user without organization sees technicians';
  ASSERT (SELECT count(*) FROM organizations) = 0, 'user without organization sees organizations';
END $$;
RESET ROLE;
SELECT pg_temp.act_as(NULL, 'anon');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM machines) = 0, 'anonymous caller sees machines (kiosk policy must be gone)';
END $$;
RESET ROLE;

-- 6. Writes by admin A.
SELECT pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
DO $$
DECLARE n int; new_org uuid;
BEGIN
  -- insert without organization_id is stamped with A
  INSERT INTO technicians (name, initials) VALUES ('New Tech', 'NT') RETURNING organization_id INTO new_org;
  ASSERT new_org = 'aaaaaaaa-0000-0000-0000-000000000000', 'default organization_id should be the caller''s';

  -- insert into B is refused
  BEGIN
    INSERT INTO technicians (organization_id, name, initials) VALUES ('bbbbbbbb-0000-0000-0000-000000000000', 'Spy', 'SP');
    RAISE EXCEPTION 'FAIL: admin A inserted a row into organization B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- moving an A row to B is refused
  BEGIN
    UPDATE machines SET organization_id = 'bbbbbbbb-0000-0000-0000-000000000000' WHERE id = 1;
    RAISE EXCEPTION 'FAIL: admin A moved a machine to organization B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- updates and deletes aimed at B rows touch nothing
  UPDATE machines SET status = 'running' WHERE id = 2;
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'admin A updated a machine of organization B';
  DELETE FROM repair_history WHERE machine_id = 2;
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 0, 'admin A deleted history of organization B';

  -- writing settings for B is refused
  BEGIN
    INSERT INTO app_settings (organization_id, key, value) VALUES ('bbbbbbbb-0000-0000-0000-000000000000', 'kiosk_pin', '0000');
    RAISE EXCEPTION 'FAIL: admin A wrote settings of organization B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

-- 6a. Work orders: technician A sees the ones assigned to them; numbering is per organization.
SELECT pg_temp.act_as('a0000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM work_orders) = 1, 'technician A should see its assigned work order';
END $$;
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT array_agg(number ORDER BY organization_id) FROM work_orders) = ARRAY[1, 1],
    'each organization should start its work order numbers at 1';
  INSERT INTO work_orders (organization_id, title) VALUES ('aaaaaaaa-0000-0000-0000-000000000000', 'Second');
  ASSERT (SELECT max(number) FROM work_orders WHERE organization_id = 'aaaaaaaa-0000-0000-0000-000000000000') = 2,
    'next work order of A should be number 2';
  BEGIN
    INSERT INTO work_orders (organization_id, title, machine_id) VALUES ('aaaaaaaa-0000-0000-0000-000000000000', 'x', 2);
    RAISE EXCEPTION 'FAIL: work order of A linked to a machine of B';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END $$;

-- 6b. Storage: each organization only reaches its own folder.
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('technician-files', 'aaaaaaaa-0000-0000-0000-000000000000/technicians/71111111-0000-0000-0000-000000000000/photo.jpg'),
  ('technician-files', 'bbbbbbbb-0000-0000-0000-000000000000/technicians/72222222-0000-0000-0000-000000000000/photo.jpg');
SELECT pg_temp.act_as('a0000000-0000-0000-0000-00000000000a');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM storage.objects) = 1, 'admin A should see exactly its organization''s file';
  ASSERT (SELECT bool_and(name LIKE 'aaaaaaaa-%') FROM storage.objects), 'admin A sees a file of organization B';
  BEGIN
    INSERT INTO storage.objects (bucket_id, name)
    VALUES ('technician-files', 'bbbbbbbb-0000-0000-0000-000000000000/technicians/x/evil.jpg');
    RAISE EXCEPTION 'FAIL: admin A uploaded into organization B';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
SELECT pg_temp.act_as('a0000000-0000-0000-0000-0000000000a1');
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM storage.objects) = 1, 'technician A should see its own file only';
END $$;
RESET ROLE;

-- 7. Service role bypasses RLS, so integrity must come from constraints.
--    A service-role request carries no user, so no "sub" claim.
SELECT set_config('request.jwt.claim.sub', '', true);
DO $$ BEGIN
  -- organization_id is mandatory when there is no session
  BEGIN
    INSERT INTO machines (name) VALUES ('orphan');
    RAISE EXCEPTION 'FAIL: row inserted without organization_id';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;

  -- a history row of A cannot point at B's machine
  BEGIN
    INSERT INTO repair_history (organization_id, machine_id, breakdown_at, acknowledged_at, repair_description, total_downtime_minutes)
    VALUES ('aaaaaaaa-0000-0000-0000-000000000000', 2, now(), now(), 'x', 1);
    RAISE EXCEPTION 'FAIL: cross-organization machine reference accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  -- a role of A cannot be given to a user who is a member of B
  BEGIN
    INSERT INTO user_roles (organization_id, user_id, role)
    VALUES ('aaaaaaaa-0000-0000-0000-000000000000', 'b0000000-0000-0000-0000-00000000000b', 'executive');
    RAISE EXCEPTION 'FAIL: user of B given a role in A';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  -- a machine of A cannot be attached to B's station
  BEGIN
    UPDATE machines SET station_id = '52222222-0000-0000-0000-000000000000' WHERE id = 1;
    RAISE EXCEPTION 'FAIL: cross-organization station reference accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  -- one organization per user
  BEGIN
    INSERT INTO organization_members (user_id, organization_id)
    VALUES ('a0000000-0000-0000-0000-00000000000a', 'bbbbbbbb-0000-0000-0000-000000000000');
    RAISE EXCEPTION 'FAIL: a user joined a second organization';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  -- deleting a station keeps the machine (and its organization), only unlinks it
  DELETE FROM stations WHERE id = '51111111-0000-0000-0000-000000000000';
  ASSERT (SELECT station_id IS NULL AND organization_id = 'aaaaaaaa-0000-0000-0000-000000000000'
          FROM machines WHERE id = 1), 'station delete should only clear machines.station_id';

  ASSERT NOT public.is_valid_timezone('Mars/Olympus'), 'invalid time zone accepted';
END $$;

ROLLBACK;

\echo 'tenant isolation: all tests passed'
