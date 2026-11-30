CREATE TABLE public.pm_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  machine_id integer NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  planned_start timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'planned',
  started_at timestamptz,
  closed_at timestamptz,
  technician_names text[] NOT NULL DEFAULT '{}',
  notes text,
  closure_notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pm_schedules TO authenticated;
GRANT ALL ON public.pm_schedules TO service_role;
ALTER TABLE public.pm_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read pm" ON public.pm_schedules FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage pm" ON public.pm_schedules FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER pm_schedules_updated_at BEFORE UPDATE ON public.pm_schedules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX pm_schedules_machine_idx ON public.pm_schedules(machine_id, status);

CREATE TABLE public.pm_work_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pm_id uuid NOT NULL REFERENCES public.pm_schedules(id) ON DELETE CASCADE,
  wo_id bigint NOT NULL,
  title text NOT NULL DEFAULT '',
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pm_work_orders TO authenticated;
GRANT ALL ON public.pm_work_orders TO service_role;
ALTER TABLE public.pm_work_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated read pm wo" ON public.pm_work_orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage pm wo" ON public.pm_work_orders FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));