
DROP POLICY IF EXISTS "Technicians update assigned machines" ON public.machines;
CREATE POLICY "Technicians update assigned machines"
  ON public.machines
  FOR UPDATE
  TO authenticated
  USING (current_technician_id() = ANY (assigned_technician_ids))
  WITH CHECK (current_technician_id() = ANY (assigned_technician_ids));
