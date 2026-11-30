DROP POLICY IF EXISTS "Any authenticated insert notifications" ON public.technician_notifications;

CREATE POLICY "Admins insert notifications"
  ON public.technician_notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
