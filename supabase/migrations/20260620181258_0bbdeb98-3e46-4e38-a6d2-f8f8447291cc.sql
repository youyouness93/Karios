
-- Roles enum
CREATE TYPE public.app_role AS ENUM ('admin', 'machine');

-- user_roles table
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  machine_id integer REFERENCES public.machines(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role),
  CHECK ((role = 'machine' AND machine_id IS NOT NULL) OR (role <> 'machine' AND machine_id IS NULL))
);
CREATE INDEX user_roles_machine_id_idx ON public.user_roles(machine_id);

GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- has_role helper (security definer, breaks RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- machine id for current auth user (used by RLS on machine-owned tables)
CREATE OR REPLACE FUNCTION public.current_machine_id()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT machine_id FROM public.user_roles
  WHERE user_id = auth.uid() AND role = 'machine'
  LIMIT 1
$$;

-- user_roles policies
CREATE POLICY "Users can read own roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- PIN + auth_user_id columns on machines
ALTER TABLE public.machines
  ADD COLUMN pin text,
  ADD COLUMN auth_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD CONSTRAINT machines_pin_format CHECK (pin IS NULL OR pin ~ '^[0-9]{6}$');

-- Replace permissive policies on machines
DROP POLICY IF EXISTS "Anyone can view machines" ON public.machines;
DROP POLICY IF EXISTS "Anyone can update machines" ON public.machines;

CREATE POLICY "Admins view all machines" ON public.machines
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Machine views own row" ON public.machines
  FOR SELECT TO authenticated
  USING (id = public.current_machine_id());
CREATE POLICY "Admins update all machines" ON public.machines
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Machine updates own row" ON public.machines
  FOR UPDATE TO authenticated
  USING (id = public.current_machine_id())
  WITH CHECK (id = public.current_machine_id());
CREATE POLICY "Admins insert machines" ON public.machines
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete machines" ON public.machines
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- repair_history
DROP POLICY IF EXISTS "Anyone can view repair history" ON public.repair_history;
DROP POLICY IF EXISTS "Anyone can insert repair history" ON public.repair_history;

CREATE POLICY "Admins view repair history" ON public.repair_history
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Machine views own repair history" ON public.repair_history
  FOR SELECT TO authenticated
  USING (machine_id = public.current_machine_id());
CREATE POLICY "Admins insert repair history" ON public.repair_history
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Machine inserts own repair history" ON public.repair_history
  FOR INSERT TO authenticated
  WITH CHECK (machine_id = public.current_machine_id());

-- technicians, breaks, exceptions: admin only
DROP POLICY IF EXISTS "Anyone can view technicians" ON public.technicians;
DROP POLICY IF EXISTS "Anyone can insert technicians" ON public.technicians;
DROP POLICY IF EXISTS "Anyone can update technicians" ON public.technicians;
DROP POLICY IF EXISTS "Anyone can delete technicians" ON public.technicians;
CREATE POLICY "Admins manage technicians" ON public.technicians
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
-- machines need to see active technician names to display them
CREATE POLICY "Authenticated read technicians" ON public.technicians
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view breaks" ON public.technician_breaks;
DROP POLICY IF EXISTS "Anyone can insert breaks" ON public.technician_breaks;
DROP POLICY IF EXISTS "Anyone can update breaks" ON public.technician_breaks;
DROP POLICY IF EXISTS "Anyone can delete breaks" ON public.technician_breaks;
CREATE POLICY "Admins manage breaks" ON public.technician_breaks
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Anyone can view exceptions" ON public.technician_exceptions;
DROP POLICY IF EXISTS "Anyone can insert exceptions" ON public.technician_exceptions;
DROP POLICY IF EXISTS "Anyone can update exceptions" ON public.technician_exceptions;
DROP POLICY IF EXISTS "Anyone can delete exceptions" ON public.technician_exceptions;
CREATE POLICY "Admins manage exceptions" ON public.technician_exceptions
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Anyone can view exception breaks" ON public.technician_exception_breaks;
DROP POLICY IF EXISTS "Anyone can insert exception breaks" ON public.technician_exception_breaks;
DROP POLICY IF EXISTS "Anyone can update exception breaks" ON public.technician_exception_breaks;
DROP POLICY IF EXISTS "Anyone can delete exception breaks" ON public.technician_exception_breaks;
CREATE POLICY "Admins manage exception breaks" ON public.technician_exception_breaks
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- app_settings: admin only
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage app_settings" ON public.app_settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
