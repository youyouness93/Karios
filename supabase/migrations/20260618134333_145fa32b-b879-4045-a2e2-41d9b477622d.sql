
CREATE TABLE public.machines (
  id INT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','down','under_repair')),
  breakdown_started_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  technician_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.machines TO anon, authenticated;
GRANT ALL ON public.machines TO service_role;

ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view machines" ON public.machines FOR SELECT USING (true);
CREATE POLICY "Anyone can update machines" ON public.machines FOR UPDATE USING (true) WITH CHECK (true);

CREATE TABLE public.repair_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  machine_id INT NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  breakdown_at TIMESTAMPTZ NOT NULL,
  acknowledged_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  technician_name TEXT NOT NULL,
  repair_description TEXT NOT NULL,
  total_downtime_minutes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX repair_history_machine_id_idx ON public.repair_history(machine_id, closed_at DESC);

GRANT SELECT, INSERT ON public.repair_history TO anon, authenticated;
GRANT ALL ON public.repair_history TO service_role;

ALTER TABLE public.repair_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view repair history" ON public.repair_history FOR SELECT USING (true);
CREATE POLICY "Anyone can insert repair history" ON public.repair_history FOR INSERT WITH CHECK (true);

INSERT INTO public.machines (id, name) VALUES
  (1,'Shear 1'),(2,'Shear 2'),(3,'Shear 3'),(4,'Shear 4'),
  (5,'Shear 5'),(6,'Shear 6'),(7,'Shear 7'),(8,'Shear 8'),
  (9,'Shear 9'),(10,'Shear 10'),(11,'Shear 11'),(12,'Shear 12');

ALTER PUBLICATION supabase_realtime ADD TABLE public.machines;
ALTER PUBLICATION supabase_realtime ADD TABLE public.repair_history;
