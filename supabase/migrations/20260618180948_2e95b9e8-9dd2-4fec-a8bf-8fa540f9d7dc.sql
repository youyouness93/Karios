ALTER TABLE public.machines ADD COLUMN technician_names text[] NOT NULL DEFAULT '{}';
UPDATE public.machines SET technician_names = CASE WHEN technician_name IS NULL OR technician_name = '' THEN '{}'::text[] ELSE ARRAY[technician_name] END;
ALTER TABLE public.machines DROP COLUMN technician_name;

ALTER TABLE public.repair_history ADD COLUMN technician_names text[] NOT NULL DEFAULT '{}';
UPDATE public.repair_history SET technician_names = CASE WHEN technician_name IS NULL OR technician_name = '' THEN '{}'::text[] ELSE ARRAY[technician_name] END;
ALTER TABLE public.repair_history DROP COLUMN technician_name;