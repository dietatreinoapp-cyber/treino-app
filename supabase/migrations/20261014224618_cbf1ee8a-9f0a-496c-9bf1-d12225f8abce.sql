CREATE TABLE public.student_assessments (user_id uuid PRIMARY KEY, objectives text NOT NULL DEFAULT '', limitations text NOT NULL DEFAULT '', availability text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_assessments TO authenticated;
GRANT ALL ON public.student_assessments TO service_role;
ALTER TABLE public.student_assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trainers manage assessments" ON public.student_assessments FOR ALL TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());