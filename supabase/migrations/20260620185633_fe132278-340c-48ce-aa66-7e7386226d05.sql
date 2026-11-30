
-- 1) Extend technicians with profile fields
ALTER TABLE public.technicians
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS hire_date date,
  ADD COLUMN IF NOT EXISTS specialty text,
  ADD COLUMN IF NOT EXISTS employee_id text,
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'technicians_specialty_check') THEN
    ALTER TABLE public.technicians
      ADD CONSTRAINT technicians_specialty_check
      CHECK (specialty IS NULL OR specialty IN ('electrician', 'mechanic'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS technicians_employee_id_key
  ON public.technicians (employee_id) WHERE employee_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS technicians_auth_user_id_key
  ON public.technicians (auth_user_id) WHERE auth_user_id IS NOT NULL;

-- 2) user_roles: add technician_id and rebuild check constraint to cover all 3 roles
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS technician_id uuid REFERENCES public.technicians(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS user_roles_technician_id_idx ON public.user_roles(technician_id);

ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_check;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_check CHECK (
  (role = 'machine'    AND machine_id IS NOT NULL AND technician_id IS NULL) OR
  (role = 'technician' AND technician_id IS NOT NULL AND machine_id IS NULL) OR
  (role = 'admin'      AND machine_id IS NULL AND technician_id IS NULL)
);

-- 3) current_technician_id() helper
CREATE OR REPLACE FUNCTION public.current_technician_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT technician_id FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'technician'
  LIMIT 1
$$;

-- 4) Locked-fields trigger on technicians
CREATE OR REPLACE FUNCTION public.technicians_lock_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.name IS DISTINCT FROM OLD.name
     OR NEW.employee_id IS DISTINCT FROM OLD.employee_id
     OR NEW.specialty IS DISTINCT FROM OLD.specialty
     OR NEW.hire_date IS DISTINCT FROM OLD.hire_date
     OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.initials IS DISTINCT FROM OLD.initials
     OR NEW.color IS DISTINCT FROM OLD.color
     OR NEW.active IS DISTINCT FROM OLD.active
     OR NEW.shift_start IS DISTINCT FROM OLD.shift_start
     OR NEW.shift_end IS DISTINCT FROM OLD.shift_end
     OR NEW.works_sun IS DISTINCT FROM OLD.works_sun
     OR NEW.works_mon IS DISTINCT FROM OLD.works_mon
     OR NEW.works_tue IS DISTINCT FROM OLD.works_tue
     OR NEW.works_wed IS DISTINCT FROM OLD.works_wed
     OR NEW.works_thu IS DISTINCT FROM OLD.works_thu
     OR NEW.works_fri IS DISTINCT FROM OLD.works_fri
     OR NEW.works_sat IS DISTINCT FROM OLD.works_sat
  THEN
    RAISE EXCEPTION 'Only admins can modify protected technician fields';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS technicians_lock_admin_fields_trg ON public.technicians;
CREATE TRIGGER technicians_lock_admin_fields_trg
BEFORE UPDATE ON public.technicians
FOR EACH ROW EXECUTE FUNCTION public.technicians_lock_admin_fields();

-- 5) Technicians: add self read/update policies (admin policy already exists)
DROP POLICY IF EXISTS "Technician reads own row" ON public.technicians;
CREATE POLICY "Technician reads own row" ON public.technicians
  FOR SELECT TO authenticated
  USING (id = public.current_technician_id());

DROP POLICY IF EXISTS "Technician updates own row" ON public.technicians;
CREATE POLICY "Technician updates own row" ON public.technicians
  FOR UPDATE TO authenticated
  USING (id = public.current_technician_id())
  WITH CHECK (id = public.current_technician_id());

-- 6) license_types
CREATE TABLE IF NOT EXISTS public.license_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.license_types TO authenticated;
GRANT ALL ON public.license_types TO service_role;

ALTER TABLE public.license_types ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated read license types" ON public.license_types;
CREATE POLICY "Authenticated read license types" ON public.license_types
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage license types" ON public.license_types;
CREATE POLICY "Admins manage license types" ON public.license_types
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS license_types_updated_at ON public.license_types;
CREATE TRIGGER license_types_updated_at
BEFORE UPDATE ON public.license_types
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.license_types (name, sort_order) VALUES
  ('Forklift', 10),
  ('Genie', 20),
  ('Work at Height', 30)
ON CONFLICT (name) DO NOTHING;

-- 7) technician_licenses
CREATE TABLE IF NOT EXISTS public.technician_licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  license_type_id uuid NOT NULL REFERENCES public.license_types(id) ON DELETE CASCADE,
  license_number text,
  issued_on date,
  expires_on date,
  document_url text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (technician_id, license_type_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_licenses TO authenticated;
GRANT ALL ON public.technician_licenses TO service_role;

ALTER TABLE public.technician_licenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage all licenses" ON public.technician_licenses;
CREATE POLICY "Admins manage all licenses" ON public.technician_licenses
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Technician reads own licenses" ON public.technician_licenses;
CREATE POLICY "Technician reads own licenses" ON public.technician_licenses
  FOR SELECT TO authenticated
  USING (technician_id = public.current_technician_id());

DROP POLICY IF EXISTS "Technician inserts own licenses" ON public.technician_licenses;
CREATE POLICY "Technician inserts own licenses" ON public.technician_licenses
  FOR INSERT TO authenticated
  WITH CHECK (technician_id = public.current_technician_id());

DROP POLICY IF EXISTS "Technician updates own licenses" ON public.technician_licenses;
CREATE POLICY "Technician updates own licenses" ON public.technician_licenses
  FOR UPDATE TO authenticated
  USING (technician_id = public.current_technician_id())
  WITH CHECK (technician_id = public.current_technician_id());

DROP TRIGGER IF EXISTS technician_licenses_updated_at ON public.technician_licenses;
CREATE TRIGGER technician_licenses_updated_at
BEFORE UPDATE ON public.technician_licenses
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 8) Update getMyRole-style read: allow authenticated to also read their technician_id binding
-- (existing 'Users can read own roles' policy already allows reading own roles)
