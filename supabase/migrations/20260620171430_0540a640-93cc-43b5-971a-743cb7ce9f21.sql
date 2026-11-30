
-- 1) technician_exceptions
CREATE TABLE public.technician_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('add_work_day','absence','override_hours','override_breaks')),
  shift_start time NULL,
  shift_end time NULL,
  reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (technician_id, date)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_exceptions TO anon, authenticated;
GRANT ALL ON public.technician_exceptions TO service_role;

ALTER TABLE public.technician_exceptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view exceptions" ON public.technician_exceptions FOR SELECT USING (true);
CREATE POLICY "Anyone can insert exceptions" ON public.technician_exceptions FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update exceptions" ON public.technician_exceptions FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Anyone can delete exceptions" ON public.technician_exceptions FOR DELETE USING (true);

CREATE TRIGGER update_technician_exceptions_updated_at
BEFORE UPDATE ON public.technician_exceptions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_technician_exceptions_date ON public.technician_exceptions(date);
CREATE INDEX idx_technician_exceptions_tech_date ON public.technician_exceptions(technician_id, date);

-- 2) technician_exception_breaks
CREATE TABLE public.technician_exception_breaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exception_id uuid NOT NULL REFERENCES public.technician_exceptions(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Break',
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_exception_breaks TO anon, authenticated;
GRANT ALL ON public.technician_exception_breaks TO service_role;

ALTER TABLE public.technician_exception_breaks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view exception breaks" ON public.technician_exception_breaks FOR SELECT USING (true);
CREATE POLICY "Anyone can insert exception breaks" ON public.technician_exception_breaks FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update exception breaks" ON public.technician_exception_breaks FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Anyone can delete exception breaks" ON public.technician_exception_breaks FOR DELETE USING (true);

CREATE INDEX idx_technician_exception_breaks_exception ON public.technician_exception_breaks(exception_id);

-- 3) Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.technician_exceptions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.technician_exception_breaks;
