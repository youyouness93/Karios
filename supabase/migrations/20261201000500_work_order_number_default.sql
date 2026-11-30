-- Let clients omit work_orders.number: 0 means "assign the next number".
ALTER TABLE public.work_orders ALTER COLUMN number SET DEFAULT 0;

CREATE OR REPLACE FUNCTION public.work_orders_assign_number() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.number IS NULL OR NEW.number <= 0 THEN
    PERFORM pg_advisory_xact_lock(hashtext('work_orders:' || NEW.organization_id::text));
    SELECT coalesce(max(number), 0) + 1 INTO NEW.number
    FROM public.work_orders WHERE organization_id = NEW.organization_id;
  END IF;
  RETURN NEW;
END $$;
