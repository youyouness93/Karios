ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'shears';
CREATE INDEX IF NOT EXISTS machines_category_idx ON public.machines(category);