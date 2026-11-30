
-- RLS for technician-files bucket. Path layout: technicians/<technician_id>/...
DROP POLICY IF EXISTS "Admins manage technician-files" ON storage.objects;
CREATE POLICY "Admins manage technician-files" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'technician-files' AND public.has_role(auth.uid(), 'admin'))
  WITH CHECK (bucket_id = 'technician-files' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Technician reads own technician-files" ON storage.objects;
CREATE POLICY "Technician reads own technician-files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE 'technicians/' || public.current_technician_id()::text || '/%'
  );

DROP POLICY IF EXISTS "Technician inserts own technician-files" ON storage.objects;
CREATE POLICY "Technician inserts own technician-files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE 'technicians/' || public.current_technician_id()::text || '/%'
  );

DROP POLICY IF EXISTS "Technician updates own technician-files" ON storage.objects;
CREATE POLICY "Technician updates own technician-files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE 'technicians/' || public.current_technician_id()::text || '/%'
  )
  WITH CHECK (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE 'technicians/' || public.current_technician_id()::text || '/%'
  );

DROP POLICY IF EXISTS "Technician deletes own technician-files" ON storage.objects;
CREATE POLICY "Technician deletes own technician-files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE 'technicians/' || public.current_technician_id()::text || '/%'
  );
