-- 1) Preferred technicians per machine (optional pool)
CREATE TABLE public.machine_technician_preferences (
  machine_id integer NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (machine_id, technician_id)
);
CREATE INDEX idx_mtp_machine ON public.machine_technician_preferences(machine_id);
CREATE INDEX idx_mtp_technician ON public.machine_technician_preferences(technician_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.machine_technician_preferences TO authenticated;
GRANT ALL ON public.machine_technician_preferences TO service_role;

ALTER TABLE public.machine_technician_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage machine preferences"
  ON public.machine_technician_preferences
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2) Notification history (for fair rotation)
CREATE TABLE public.technician_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  machine_id integer NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('initial','escalation')),
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_tech_notif_tech_sent ON public.technician_notifications(technician_id, sent_at DESC);
CREATE INDEX idx_tech_notif_machine_sent ON public.technician_notifications(machine_id, sent_at DESC);

GRANT SELECT, INSERT ON public.technician_notifications TO authenticated;
GRANT ALL ON public.technician_notifications TO service_role;

ALTER TABLE public.technician_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read all notifications"
  ON public.technician_notifications
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Technicians read own notifications"
  ON public.technician_notifications
  FOR SELECT
  TO authenticated
  USING (technician_id = public.current_technician_id());

CREATE POLICY "Any authenticated insert notifications"
  ON public.technician_notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- 3) Escalation marker on machines
ALTER TABLE public.machines ADD COLUMN IF NOT EXISTS escalated_at timestamptz;
