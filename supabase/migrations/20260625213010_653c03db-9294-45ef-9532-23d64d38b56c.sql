
-- MaintainX work order assignments: lightweight tracking; MaintainX remains source of truth.
CREATE TYPE public.maintainx_assignment_status AS ENUM ('assigned', 'in_progress', 'done', 'cancelled');

CREATE TABLE public.maintainx_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wo_id integer NOT NULL,
  wo_title_snapshot text NOT NULL DEFAULT '',
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  status public.maintainx_assignment_status NOT NULL DEFAULT 'assigned',
  acknowledged_at timestamptz,
  done_at timestamptz,
  closure_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_mx_assign_tech ON public.maintainx_assignments(technician_id);
CREATE INDEX idx_mx_assign_status ON public.maintainx_assignments(status);
CREATE INDEX idx_mx_assign_wo ON public.maintainx_assignments(wo_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.maintainx_assignments TO authenticated;
GRANT ALL ON public.maintainx_assignments TO service_role;

ALTER TABLE public.maintainx_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage maintainx assignments"
  ON public.maintainx_assignments
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Tech reads own maintainx assignments"
  ON public.maintainx_assignments
  FOR SELECT
  TO authenticated
  USING (technician_id = public.current_technician_id());

CREATE POLICY "Tech updates own maintainx assignments"
  ON public.maintainx_assignments
  FOR UPDATE
  TO authenticated
  USING (technician_id = public.current_technician_id())
  WITH CHECK (technician_id = public.current_technician_id());

CREATE TRIGGER mx_assignments_updated_at
  BEFORE UPDATE ON public.maintainx_assignments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER PUBLICATION supabase_realtime ADD TABLE public.maintainx_assignments;
