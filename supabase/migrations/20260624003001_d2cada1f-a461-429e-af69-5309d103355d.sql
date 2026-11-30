
-- Allow authenticated users (technicians, admins) to read shared maintenance data
CREATE POLICY "Authenticated read machines" ON public.machines FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read repair history" ON public.repair_history FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read breaks" ON public.technician_breaks FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read exceptions" ON public.technician_exceptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated read exception breaks" ON public.technician_exception_breaks FOR SELECT TO authenticated USING (true);
