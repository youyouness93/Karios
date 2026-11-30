ALTER TABLE public.repair_history
  ADD COLUMN IF NOT EXISTS machine_area text,
  ADD COLUMN IF NOT EXISTS problem_type text;