CREATE OR REPLACE FUNCTION public.technicians_lock_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Service role (admin server functions) bypasses the lock
  IF auth.uid() IS NULL OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;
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
$function$;