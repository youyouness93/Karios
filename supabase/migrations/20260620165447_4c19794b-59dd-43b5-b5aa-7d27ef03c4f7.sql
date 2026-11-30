-- 1. technicians
CREATE TABLE public.technicians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  initials text NOT NULL,
  color text NOT NULL DEFAULT '#3b82f6',
  active boolean NOT NULL DEFAULT true,
  shift_start time NOT NULL DEFAULT '06:00',
  shift_end time NOT NULL DEFAULT '14:00',
  works_sun boolean NOT NULL DEFAULT false,
  works_mon boolean NOT NULL DEFAULT true,
  works_tue boolean NOT NULL DEFAULT true,
  works_wed boolean NOT NULL DEFAULT true,
  works_thu boolean NOT NULL DEFAULT true,
  works_fri boolean NOT NULL DEFAULT true,
  works_sat boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technicians TO anon, authenticated;
GRANT ALL ON public.technicians TO service_role;

ALTER TABLE public.technicians ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view technicians" ON public.technicians FOR SELECT USING (true);
CREATE POLICY "Anyone can insert technicians" ON public.technicians FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update technicians" ON public.technicians FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Anyone can delete technicians" ON public.technicians FOR DELETE USING (true);

-- 2. technician_breaks
CREATE TABLE public.technician_breaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Break',
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_technician_breaks_tech ON public.technician_breaks(technician_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_breaks TO anon, authenticated;
GRANT ALL ON public.technician_breaks TO service_role;

ALTER TABLE public.technician_breaks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view breaks" ON public.technician_breaks FOR SELECT USING (true);
CREATE POLICY "Anyone can insert breaks" ON public.technician_breaks FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update breaks" ON public.technician_breaks FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Anyone can delete breaks" ON public.technician_breaks FOR DELETE USING (true);

-- 3. updated_at trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER technicians_updated_at
  BEFORE UPDATE ON public.technicians
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Seed existing technicians
INSERT INTO public.technicians (name, initials, color) VALUES
  ('Andrew Stoddard', 'AS', '#3b82f6'),
  ('Ananth',         'AN', '#10b981'),
  ('Efren Meneses',  'EM', '#f59e0b'),
  ('Gopal Ghelani',  'GG', '#8b5cf6'),
  ('Leon',           'LE', '#ec4899'),
  ('Parkash Jungu',  'PJ', '#ef4444'),
  ('Peter',          'PE', '#14b8a6')
ON CONFLICT (name) DO NOTHING;

-- 5. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.technicians;
ALTER PUBLICATION supabase_realtime ADD TABLE public.technician_breaks;