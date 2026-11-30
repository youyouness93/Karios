CREATE TABLE public.executive_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  scope text NOT NULL DEFAULT 'plant',
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.executive_notes TO authenticated;
GRANT ALL ON public.executive_notes TO service_role;

ALTER TABLE public.executive_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authors manage own notes"
  ON public.executive_notes FOR ALL TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE POLICY "admins read all notes"
  ON public.executive_notes FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX executive_notes_period_idx ON public.executive_notes (period_start, period_end);

CREATE TRIGGER executive_notes_updated_at
  BEFORE UPDATE ON public.executive_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();