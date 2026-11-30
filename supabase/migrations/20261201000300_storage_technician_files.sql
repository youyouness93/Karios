-- Private bucket for technician photos and license documents.
-- Path layout: <organization_id>/technicians/<technician_id>/<file>
-- Admins manage their organization's folder; technicians manage their own.

INSERT INTO storage.buckets (id, name, public)
VALUES ('technician-files', 'technician-files', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins manage own organization technician-files" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'technician-files'
    AND (storage.foldername(name))[1] = public.current_org_id()::text
    AND public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    bucket_id = 'technician-files'
    AND (storage.foldername(name))[1] = public.current_org_id()::text
    AND public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Technicians manage own technician-files" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE public.current_org_id()::text || '/technicians/' || public.current_technician_id()::text || '/%'
  )
  WITH CHECK (
    bucket_id = 'technician-files'
    AND public.current_technician_id() IS NOT NULL
    AND name LIKE public.current_org_id()::text || '/technicians/' || public.current_technician_id()::text || '/%'
  );
