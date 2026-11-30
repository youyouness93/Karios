
-- 1. Assignment fields on machines
ALTER TABLE public.machines
  ADD COLUMN IF NOT EXISTS assigned_technician_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS assigned_at timestamptz;

-- Policies for technicians to act on a machine they're assigned to
DROP POLICY IF EXISTS "Technicians read assigned machines" ON public.machines;
CREATE POLICY "Technicians read assigned machines"
  ON public.machines
  FOR SELECT
  TO authenticated
  USING (current_technician_id() = ANY (assigned_technician_ids));

DROP POLICY IF EXISTS "Technicians update assigned machines" ON public.machines;
CREATE POLICY "Technicians update assigned machines"
  ON public.machines
  FOR UPDATE
  TO authenticated
  USING (current_technician_id() = ANY (assigned_technician_ids))
  WITH CHECK (true);

-- 2. push_subscriptions table
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES public.technicians(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_tech ON public.push_subscriptions(technician_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tech manages own push subs"
  ON public.push_subscriptions
  FOR ALL
  TO authenticated
  USING (
    technician_id = current_technician_id()
    OR has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    technician_id = current_technician_id()
    OR has_role(auth.uid(), 'admin')
  );

CREATE TRIGGER update_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Realtime for assigned column changes
ALTER PUBLICATION supabase_realtime ADD TABLE public.push_subscriptions;
