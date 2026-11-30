-- Native work orders and preventive maintenance; MaintainX is removed.
--
-- work_orders: corrective / preventive / inspection / improvement / safety
-- jobs, numbered per organization (WO-000001...), optionally linked to a
-- machine, a technician, a PM schedule or the breakdown that caused it.
-- PM schedules now own their work orders (work_orders.pm_schedule_id) and
-- can repeat every N days.

SET search_path = public;

-- repair_history needs (organization_id, id) to be referenced by work orders
ALTER TABLE public.repair_history ADD CONSTRAINT repair_history_org_id_key UNIQUE (organization_id, id);

CREATE TABLE public.work_orders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  organization_id uuid NOT NULL DEFAULT public.current_org_id()
    REFERENCES public.organizations(id) ON DELETE CASCADE,
  number integer NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  description text,
  type text NOT NULL DEFAULT 'corrective'
    CHECK (type IN ('corrective', 'preventive', 'inspection', 'improvement', 'safety')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'on_hold', 'done', 'cancelled')),
  machine_id integer,
  assigned_technician_id uuid,
  pm_schedule_id uuid,
  repair_history_id uuid,
  due_at timestamptz,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(checklist) = 'array'),
  completion_notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  UNIQUE (organization_id, number),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, machine_id)
    REFERENCES public.machines (organization_id, id) ON DELETE SET NULL (machine_id),
  FOREIGN KEY (organization_id, assigned_technician_id)
    REFERENCES public.technicians (organization_id, id) ON DELETE SET NULL (assigned_technician_id),
  FOREIGN KEY (organization_id, pm_schedule_id)
    REFERENCES public.pm_schedules (organization_id, id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id, repair_history_id)
    REFERENCES public.repair_history (organization_id, id) ON DELETE SET NULL (repair_history_id)
);

CREATE INDEX work_orders_org_status_idx ON public.work_orders (organization_id, status);
CREATE INDEX work_orders_machine_idx ON public.work_orders (machine_id);
CREATE INDEX work_orders_assignee_idx ON public.work_orders (assigned_technician_id);
CREATE INDEX work_orders_pm_idx ON public.work_orders (pm_schedule_id);

-- Per-organization numbering (WO-000001, WO-000002, ...).
CREATE FUNCTION public.work_orders_assign_number() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.number IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('work_orders:' || NEW.organization_id::text));
    SELECT coalesce(max(number), 0) + 1 INTO NEW.number
    FROM public.work_orders WHERE organization_id = NEW.organization_id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER work_orders_number BEFORE INSERT ON public.work_orders
  FOR EACH ROW EXECUTE FUNCTION public.work_orders_assign_number();
CREATE TRIGGER work_orders_updated_at BEFORE UPDATE ON public.work_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.work_orders AS RESTRICTIVE FOR ALL TO public
  USING (organization_id = (SELECT public.current_org_id()))
  WITH CHECK (organization_id = (SELECT public.current_org_id()));
-- Reads: admins see all, technicians their own. Writes go through server functions.
CREATE POLICY "Admins read work orders" ON public.work_orders FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Technicians read own work orders" ON public.work_orders FOR SELECT TO authenticated
  USING (assigned_technician_id = public.current_technician_id());

GRANT SELECT ON public.work_orders TO authenticated;
GRANT ALL ON public.work_orders TO service_role;
ALTER PUBLICATION supabase_realtime ADD TABLE public.work_orders;

-- ---------------------------------------------------------------------------
-- PM schedules: a title, optional recurrence; tasks become work orders.
-- ---------------------------------------------------------------------------
ALTER TABLE public.pm_schedules
  ADD COLUMN title text,
  ADD COLUMN repeat_every_days integer CHECK (repeat_every_days IS NULL OR repeat_every_days BETWEEN 1 AND 730);

-- Move existing PM work orders (snapshots of MaintainX work orders) into
-- native work orders, keeping their PM link and completion state.
-- number is NULL here, so the trigger numbers each row per organization.
INSERT INTO public.work_orders (
  organization_id, title, description, type, priority, status, machine_id,
  pm_schedule_id, due_at, created_at, started_at, completed_at, completion_notes
)
SELECT
  p.organization_id,
  coalesce(nullif(btrim(w.title), ''), 'Preventive task'),
  w.description,
  'preventive', 'medium',
  CASE p.status WHEN 'done' THEN 'done' WHEN 'cancelled' THEN 'cancelled'
                WHEN 'in_progress' THEN 'in_progress' ELSE 'open' END,
  p.machine_id, p.id, p.planned_start, w.created_at, p.started_at, p.closed_at,
  CASE WHEN p.status = 'done' THEN p.closure_notes END
FROM public.pm_work_orders w
JOIN public.pm_schedules p ON p.id = w.pm_id
ORDER BY p.planned_start, w.created_at;

UPDATE public.pm_schedules p SET title = coalesce(
  (SELECT min(w.title) FROM public.work_orders w WHERE w.pm_schedule_id = p.id),
  'Preventive maintenance');

DROP TABLE public.pm_work_orders;

-- ---------------------------------------------------------------------------
-- Remove MaintainX
-- ---------------------------------------------------------------------------
DROP TABLE public.maintainx_assignments;
DROP TYPE public.maintainx_assignment_status;
DROP TABLE public.inspection_tour_items;
DROP TABLE public.inspection_tours;
ALTER TABLE public.machines DROP COLUMN maintainx_asset_id;
ALTER TABLE public.repair_history DROP COLUMN maintainx_work_order_id;
DELETE FROM public.app_settings WHERE key = 'maintainx_api_key';
