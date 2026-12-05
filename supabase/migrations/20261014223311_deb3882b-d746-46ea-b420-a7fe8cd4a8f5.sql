CREATE TABLE public.sheet_folders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL DEFAULT 'Nova pasta', created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sheet_folders TO authenticated;
GRANT ALL ON public.sheet_folders TO service_role;
ALTER TABLE public.sheet_folders ENABLE ROW LEVEL SECURITY;
CREATE POLICY trainer_folders ON public.sheet_folders FOR ALL TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
ALTER TABLE public.training_sheets ADD COLUMN folder_id uuid REFERENCES public.sheet_folders(id) ON DELETE SET NULL;

CREATE POLICY trainer_data_update ON public.user_data FOR UPDATE TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY trainer_data_insert ON public.user_data FOR INSERT TO authenticated WITH CHECK (public.is_trainer());

CREATE OR REPLACE FUNCTION public.manage_student_session(student uuid, session_id text, replacement jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE current_history jsonb; result_history jsonb; trainer boolean := public.is_trainer();
BEGIN
IF NOT trainer THEN
  IF auth.uid() IS DISTINCT FROM student OR NOT public.student_login_allowed() THEN RAISE EXCEPTION 'Access denied'; END IF;
END IF;
SELECT history INTO current_history FROM public.user_data WHERE user_id=student FOR UPDATE;
IF current_history IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(current_history) e WHERE e->>'id'=session_id) THEN RAISE EXCEPTION 'Session not found'; END IF;
IF replacement IS NOT NULL THEN
IF jsonb_typeof(replacement)<>'object' OR replacement->>'id' IS DISTINCT FROM session_id OR jsonb_typeof(replacement->'logs') IS DISTINCT FROM 'array' OR replacement->>'date' IS NULL THEN RAISE EXCEPTION 'Invalid session'; END IF;
PERFORM (replacement->>'date')::timestamptz;
END IF;
SELECT COALESCE(jsonb_agg(CASE WHEN e->>'id'=session_id THEN replacement ELSE e END ORDER BY ord) FILTER(WHERE e->>'id'<>session_id OR replacement IS NOT NULL),'[]'::jsonb) INTO result_history FROM jsonb_array_elements(current_history) WITH ORDINALITY AS x(e,ord);
UPDATE public.user_data SET history=result_history,history_revision=history_revision+1,updated_at=now() WHERE user_id=student;
RETURN result_history; END $function$;