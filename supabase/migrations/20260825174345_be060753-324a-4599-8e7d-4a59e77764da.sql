ALTER TABLE public.user_roles
  DROP CONSTRAINT IF EXISTS user_roles_check;

ALTER TABLE public.user_roles
  ADD CONSTRAINT user_roles_check CHECK (
    (role = 'machine'::public.app_role AND machine_id IS NOT NULL AND technician_id IS NULL)
    OR (role = 'technician'::public.app_role AND technician_id IS NOT NULL AND machine_id IS NULL)
    OR (role IN ('admin'::public.app_role, 'executive'::public.app_role) AND machine_id IS NULL AND technician_id IS NULL)
  );