ALTER TABLE public.machines
  ADD COLUMN IF NOT EXISTS reported_area TEXT NULL,
  ADD COLUMN IF NOT EXISTS reported_symptom TEXT NULL;

ALTER TABLE public.repair_history
  ADD COLUMN IF NOT EXISTS reported_area TEXT NULL,
  ADD COLUMN IF NOT EXISTS reported_symptom TEXT NULL;