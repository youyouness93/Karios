GRANT SELECT ON public.machines TO anon;

CREATE POLICY "Anon can view machines for kiosk"
ON public.machines
FOR SELECT
TO anon
USING (true);