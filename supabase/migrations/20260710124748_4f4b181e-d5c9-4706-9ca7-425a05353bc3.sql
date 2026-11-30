ALTER TABLE public.repair_history
  ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancelled_by text;

CREATE INDEX IF NOT EXISTS repair_history_cancelled_idx
  ON public.repair_history (cancelled)
  WHERE cancelled = true;