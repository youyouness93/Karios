
ALTER TABLE public.repair_history
  ADD COLUMN IF NOT EXISTS maintainx_work_order_id BIGINT NULL;

CREATE POLICY "Admins update repair history"
  ON public.repair_history
  FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Machine updates own repair history"
  ON public.repair_history
  FOR UPDATE
  TO authenticated
  USING (machine_id = current_machine_id())
  WITH CHECK (machine_id = current_machine_id());
