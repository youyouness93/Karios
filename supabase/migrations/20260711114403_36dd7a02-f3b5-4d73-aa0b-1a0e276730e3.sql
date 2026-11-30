-- 1. push_subscriptions: allow admin (non-technician) subscriptions
ALTER TABLE public.push_subscriptions
  ALTER COLUMN technician_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.push_subscriptions
  DROP CONSTRAINT IF EXISTS push_subscriptions_owner_check;
ALTER TABLE public.push_subscriptions
  ADD CONSTRAINT push_subscriptions_owner_check
  CHECK (technician_id IS NOT NULL OR user_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_push_subs_user
  ON public.push_subscriptions(user_id) WHERE user_id IS NOT NULL;

DROP POLICY IF EXISTS "Tech manages own push subs" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subs"
  ON public.push_subscriptions
  FOR ALL
  TO authenticated
  USING (
    (technician_id IS NOT NULL AND technician_id = current_technician_id())
    OR (user_id IS NOT NULL AND user_id = auth.uid())
    OR has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    (technician_id IS NOT NULL AND technician_id = current_technician_id())
    OR (user_id IS NOT NULL AND user_id = auth.uid())
    OR has_role(auth.uid(), 'admin')
  );

-- 2. admin_notification_prefs
CREATE TABLE IF NOT EXISTS public.admin_notification_prefs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  notify_machine_down boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_notification_prefs TO authenticated;
GRANT ALL ON public.admin_notification_prefs TO service_role;

ALTER TABLE public.admin_notification_prefs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin manages own notif prefs"
  ON public.admin_notification_prefs
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid() AND has_role(auth.uid(), 'admin'))
  WITH CHECK (user_id = auth.uid() AND has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_admin_notification_prefs_updated_at
  BEFORE UPDATE ON public.admin_notification_prefs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();