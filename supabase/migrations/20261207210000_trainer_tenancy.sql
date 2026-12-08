SET LOCAL check_function_bodies = false;

-- Multi-trainer tenancy: trainer_id scopes enrollment, sheets, folders, and notices.
ALTER TABLE public.student_access
  ADD COLUMN IF NOT EXISTS trainer_id uuid REFERENCES auth.users (id);
ALTER TABLE public.training_sheets
  ADD COLUMN IF NOT EXISTS trainer_id uuid REFERENCES auth.users (id);
ALTER TABLE public.pending_training_sheets
  ADD COLUMN IF NOT EXISTS trainer_id uuid REFERENCES auth.users (id);
ALTER TABLE public.sheet_folders
  ADD COLUMN IF NOT EXISTS trainer_id uuid REFERENCES auth.users (id);
ALTER TABLE public.student_notices
  ADD COLUMN IF NOT EXISTS trainer_id uuid REFERENCES auth.users (id);

DO $$
DECLARE
  caio_id uuid := 'f9e4c0ac-2c2f-4320-8245-0d045f64f237';
  jorge_id uuid := '09b7cb30-bd69-450b-92f8-6743ed2aa702';
BEGIN
  UPDATE public.student_access SET trainer_id = caio_id WHERE trainer_id IS NULL;
  UPDATE public.training_sheets SET trainer_id = caio_id WHERE trainer_id IS NULL;
  UPDATE public.pending_training_sheets SET trainer_id = caio_id WHERE trainer_id IS NULL;
  UPDATE public.sheet_folders SET trainer_id = caio_id WHERE trainer_id IS NULL;
  UPDATE public.student_notices SET trainer_id = caio_id WHERE trainer_id IS NULL;

  UPDATE public.student_access
  SET trainer_id = jorge_id
  WHERE lower(email) IN ('jlgoulart.invest@gmail.com', 'jlgoulart2017@gmail.com');

  UPDATE public.pending_training_sheets p
  SET trainer_id = jorge_id
  WHERE lower(p.student_email) IN ('jlgoulart.invest@gmail.com', 'jlgoulart2017@gmail.com');

  UPDATE public.training_sheets s
  SET trainer_id = jorge_id
  WHERE s.student_id IN (
    SELECT a.user_id FROM public.student_access a
    WHERE a.trainer_id = jorge_id AND a.user_id IS NOT NULL
  );
END $$;

CREATE INDEX IF NOT EXISTS student_access_trainer_id_idx ON public.student_access (trainer_id);
CREATE INDEX IF NOT EXISTS training_sheets_trainer_id_idx ON public.training_sheets (trainer_id);
CREATE INDEX IF NOT EXISTS pending_training_sheets_trainer_id_idx ON public.pending_training_sheets (trainer_id);
CREATE INDEX IF NOT EXISTS sheet_folders_trainer_id_idx ON public.sheet_folders (trainer_id);
CREATE INDEX IF NOT EXISTS student_notices_trainer_id_idx ON public.student_notices (trainer_id);

CREATE OR REPLACE FUNCTION public.template_bank_student_id() RETURNS uuid
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO public AS $$
  SELECT '00000000-0000-4000-8000-0000000000b1'::uuid;
$$;

CREATE OR REPLACE FUNCTION public.trainer_owns_student(_student_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO public AS $$
  SELECT public.is_trainer() AND EXISTS (
    SELECT 1 FROM public.student_access a
    WHERE a.user_id = _student_user_id AND a.trainer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.trainer_owns_student_email(_student_email text) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO public AS $$
  SELECT public.is_trainer() AND EXISTS (
    SELECT 1 FROM public.student_access a
    WHERE a.email = lower(trim(_student_email)) AND a.trainer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.trainer_can_read_sheet(_student_id uuid, _sheet_trainer_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO public AS $$
  SELECT public.is_trainer() AND (
    _sheet_trainer_id = auth.uid()
    OR (_sheet_trainer_id IS NULL AND _student_id = public.template_bank_student_id())
  );
$$;

CREATE OR REPLACE FUNCTION public.trainer_can_write_sheet(_student_id uuid, _sheet_trainer_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path TO public AS $$
  SELECT public.is_trainer()
    AND _sheet_trainer_id = auth.uid()
    AND (
      public.trainer_owns_student(_student_id)
      OR _student_id = public.template_bank_student_id()
    );
$$;

CREATE OR REPLACE FUNCTION public.assert_trainer_owns_student_email(_student_email text) RETURNS void
LANGUAGE plpgsql SET search_path TO public AS $$
BEGIN
  IF NOT public.trainer_owns_student_email(_student_email) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.register_student(student_email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $_$
DECLARE
  normalized text;
  existing_id uuid;
  owner uuid;
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  normalized := lower(trim(student_email));
  IF normalized IS NULL OR length(normalized) > 254 OR normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Invalid email';
  END IF;
  SELECT trainer_id INTO owner FROM public.student_access WHERE email = normalized;
  IF owner IS NOT NULL AND owner IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Student enrolled with another trainer';
  END IF;
  SELECT id INTO existing_id FROM auth.users WHERE lower(trim(email)) = normalized LIMIT 1;
  INSERT INTO public.student_access (email, user_id, trainer_id)
  VALUES (normalized, existing_id, auth.uid())
  ON CONFLICT (email) DO UPDATE SET
    user_id = COALESCE(EXCLUDED.user_id, public.student_access.user_id),
    trainer_id = COALESCE(public.student_access.trainer_id, auth.uid())
  WHERE public.student_access.trainer_id IS NULL OR public.student_access.trainer_id = auth.uid();
  IF NOT EXISTS (SELECT 1 FROM public.student_access WHERE email = normalized AND trainer_id = auth.uid()) THEN
    RAISE EXCEPTION 'Student enrolled with another trainer';
  END IF;
END $_$;

CREATE OR REPLACE FUNCTION public.manage_student_access(
  student_email text,
  enabled boolean DEFAULT NULL,
  student_nickname text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE
  normalized text := lower(trim(student_email));
  target uuid;
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  PERFORM public.assert_trainer_owns_student_email(normalized);
  SELECT u.id INTO target FROM auth.users u WHERE lower(trim(u.email)) = normalized;
  IF target IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = target AND r.role = 'admin') THEN
    RAISE EXCEPTION 'Cannot modify trainer';
  END IF;
  IF student_nickname IS NOT NULL AND length(student_nickname) > 100 THEN RAISE EXCEPTION 'Nickname too long'; END IF;
  UPDATE public.student_access a
  SET active = COALESCE(enabled, a.active),
      nickname = COALESCE(trim(student_nickname), a.nickname)
  WHERE a.email = normalized AND a.trainer_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.remove_student(student_email text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE
  normalized text := lower(trim(remove_student.student_email));
  target uuid;
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Administrator required'; END IF;
  SELECT a.user_id INTO target
  FROM public.student_access a
  WHERE a.email = normalized AND a.trainer_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;
  IF target IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = target AND r.role = 'admin') THEN
    RAISE EXCEPTION 'Cannot remove trainer';
  END IF;
  DELETE FROM public.pending_training_sheets p
  WHERE p.student_email = normalized AND p.trainer_id = auth.uid();
  DELETE FROM public.student_access a WHERE a.email = normalized AND a.trainer_id = auth.uid();
  RETURN target;
END $$;

CREATE OR REPLACE FUNCTION public.assign_training_sheet(
  student_email text,
  sheet_name text,
  sheet_plan jsonb,
  sheet_guidelines jsonb DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $function$
DECLARE
  normalized text := lower(trim(student_email));
  target uuid;
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  IF length(trim(sheet_name)) = 0 OR jsonb_typeof(sheet_plan) <> 'array' OR jsonb_array_length(sheet_plan) = 0 THEN
    RAISE EXCEPTION 'Invalid sheet';
  END IF;
  PERFORM public.register_student(normalized);
  PERFORM public.assert_trainer_owns_student_email(normalized);
  PERFORM pg_advisory_xact_lock(hashtext(normalized));
  SELECT a.user_id INTO target
  FROM public.student_access a
  JOIN auth.users u ON u.id = a.user_id
  WHERE a.email = normalized
    AND a.trainer_id = auth.uid()
    AND u.email_confirmed_at IS NOT NULL
    AND lower(trim(u.email)) = normalized;
  IF target IS NULL THEN
    INSERT INTO public.pending_training_sheets (student_email, name, plan, trainer_id)
    VALUES (normalized, trim(sheet_name), sheet_plan, auth.uid());
    RETURN false;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(target::text));
  INSERT INTO public.training_sheets (student_id, name, plan, guidelines, active, trainer_id)
  VALUES (
    target,
    trim(sheet_name),
    sheet_plan,
    sheet_guidelines,
    NOT EXISTS (SELECT 1 FROM public.training_sheets s WHERE s.student_id = target AND s.active),
    auth.uid()
  );
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.activate_training_sheet(sheet_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE
  target_student uuid;
  sheet_trainer uuid;
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  SELECT student_id, trainer_id INTO target_student, sheet_trainer
  FROM public.training_sheets WHERE id = sheet_id;
  IF target_student IS NULL THEN RAISE EXCEPTION 'Sheet not found'; END IF;
  IF NOT public.trainer_can_write_sheet(target_student, sheet_trainer) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(target_student::text));
  UPDATE public.training_sheets SET active = false
  WHERE student_id = target_student AND active AND trainer_id = auth.uid();
  UPDATE public.training_sheets SET active = true, updated_at = now()
  WHERE id = sheet_id AND trainer_id = auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.trainer_student_directory() RETURNS TABLE(
  email text,
  user_id uuid,
  active boolean,
  registered boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  RETURN QUERY
  SELECT
    a.email,
    a.user_id,
    a.active,
    (a.user_id IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND lower(trim(u.email)) = a.email) AS registered
  FROM public.student_access a
  LEFT JOIN auth.users u ON u.id = a.user_id
  WHERE a.trainer_id = auth.uid()
  ORDER BY a.email;
END $$;

CREATE OR REPLACE FUNCTION public.trainer_student_directory_v2() RETURNS TABLE(
  email text,
  user_id uuid,
  active boolean,
  registered boolean,
  nickname text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  RETURN QUERY
  SELECT d.email, d.user_id, d.active, d.registered, COALESCE(a.nickname, '')
  FROM public.trainer_student_directory() d
  JOIN public.student_access a ON a.email = d.email AND a.trainer_id = auth.uid()
  ORDER BY d.email;
END $$;

CREATE OR REPLACE FUNCTION public.trainer_students() RETURNS TABLE(user_id uuid, email text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
BEGIN
  IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
  RETURN QUERY
  SELECT a.user_id, a.email::text
  FROM public.student_access a
  JOIN auth.users u ON u.id = a.user_id
  WHERE a.trainer_id = auth.uid()
    AND u.email_confirmed_at IS NOT NULL
    AND lower(trim(u.email)) = a.email
  ORDER BY a.email;
END $$;

CREATE OR REPLACE FUNCTION public.manage_student_session(
  student uuid,
  session_id text,
  replacement jsonb DEFAULT NULL::jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $function$
DECLARE
  current_history jsonb;
  result_history jsonb;
  trainer boolean := public.is_trainer();
BEGIN
  IF trainer THEN
    IF NOT public.trainer_owns_student(student) THEN RAISE EXCEPTION 'Access denied'; END IF;
  ELSE
    IF auth.uid() IS DISTINCT FROM student OR NOT public.student_login_allowed() THEN RAISE EXCEPTION 'Access denied'; END IF;
    IF replacement IS NULL THEN RAISE EXCEPTION 'Only trainers can remove sessions'; END IF;
  END IF;
  SELECT history INTO current_history FROM public.user_data WHERE user_id = student FOR UPDATE;
  IF current_history IS NULL OR NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(current_history) e WHERE e ->> 'id' = session_id
  ) THEN
    RAISE EXCEPTION 'Session not found';
  END IF;
  IF replacement IS NOT NULL THEN
    IF jsonb_typeof(replacement) <> 'object'
      OR replacement ->> 'id' IS DISTINCT FROM session_id
      OR jsonb_typeof(replacement -> 'logs') IS DISTINCT FROM 'array'
      OR replacement ->> 'date' IS NULL
    THEN
      RAISE EXCEPTION 'Invalid session';
    END IF;
    PERFORM (replacement ->> 'date')::timestamptz;
  END IF;
  SELECT COALESCE(
    jsonb_agg(CASE WHEN e ->> 'id' = session_id THEN replacement ELSE e END ORDER BY ord)
      FILTER (WHERE e ->> 'id' <> session_id OR replacement IS NOT NULL),
    '[]'::jsonb
  ) INTO result_history
  FROM jsonb_array_elements(current_history) WITH ORDINALITY AS x (e, ord);
  UPDATE public.user_data
  SET history = result_history, history_revision = history_revision + 1, updated_at = now()
  WHERE user_id = student;
  RETURN result_history;
END $function$;

-- RLS: replace open trainer policies with trainer-scoped policies.
DROP POLICY IF EXISTS trainer_access_insert ON public.student_access;
DROP POLICY IF EXISTS trainer_access_read ON public.student_access;
DROP POLICY IF EXISTS trainer_access_update ON public.student_access;
CREATE POLICY trainer_access_insert ON public.student_access FOR INSERT TO authenticated
  WITH CHECK (public.is_trainer() AND trainer_id = auth.uid());
CREATE POLICY trainer_access_read ON public.student_access FOR SELECT TO authenticated
  USING (public.is_trainer() AND trainer_id = auth.uid());
CREATE POLICY trainer_access_update ON public.student_access FOR UPDATE TO authenticated
  USING (public.is_trainer() AND trainer_id = auth.uid())
  WITH CHECK (public.is_trainer() AND trainer_id = auth.uid());

DROP POLICY IF EXISTS sheet_read ON public.training_sheets;
DROP POLICY IF EXISTS trainer_sheet_delete ON public.training_sheets;
DROP POLICY IF EXISTS trainer_sheet_insert ON public.training_sheets;
DROP POLICY IF EXISTS trainer_sheet_update ON public.training_sheets;
CREATE POLICY sheet_read ON public.training_sheets FOR SELECT TO authenticated
  USING (
    (student_id = auth.uid() AND public.student_login_allowed())
    OR public.trainer_can_read_sheet(student_id, trainer_id)
  );
CREATE POLICY trainer_sheet_insert ON public.training_sheets FOR INSERT TO authenticated
  WITH CHECK (public.trainer_can_write_sheet(student_id, trainer_id));
CREATE POLICY trainer_sheet_update ON public.training_sheets FOR UPDATE TO authenticated
  USING (public.trainer_can_write_sheet(student_id, trainer_id))
  WITH CHECK (public.trainer_can_write_sheet(student_id, trainer_id));
CREATE POLICY trainer_sheet_delete ON public.training_sheets FOR DELETE TO authenticated
  USING (public.trainer_can_write_sheet(student_id, trainer_id));

DROP POLICY IF EXISTS trainer_pending_sheets ON public.pending_training_sheets;
CREATE POLICY trainer_pending_sheets ON public.pending_training_sheets TO authenticated
  USING (public.is_trainer() AND trainer_id = auth.uid())
  WITH CHECK (public.is_trainer() AND trainer_id = auth.uid());

DROP POLICY IF EXISTS trainer_folders ON public.sheet_folders;
CREATE POLICY trainer_folders ON public.sheet_folders FOR ALL TO authenticated
  USING (public.is_trainer() AND trainer_id = auth.uid())
  WITH CHECK (public.is_trainer() AND trainer_id = auth.uid());

DROP POLICY IF EXISTS trainer_notices ON public.student_notices;
DROP POLICY IF EXISTS student_notice_read ON public.student_notices;
CREATE POLICY trainer_notices ON public.student_notices TO authenticated
  USING (public.is_trainer() AND trainer_id = auth.uid())
  WITH CHECK (public.is_trainer() AND trainer_id = auth.uid());
CREATE POLICY student_notice_read ON public.student_notices FOR SELECT TO authenticated
  USING (
    starts_at <= now()
    AND (
      student_email = lower(btrim(auth.jwt() ->> 'email'))
      OR (
        student_email IS NULL
        AND EXISTS (
          SELECT 1 FROM public.student_access a
          WHERE a.user_id = auth.uid()
            AND a.trainer_id = student_notices.trainer_id
        )
      )
    )
  );

DROP POLICY IF EXISTS trainer_data_read ON public.user_data;
DROP POLICY IF EXISTS trainer_data_update ON public.user_data;
DROP POLICY IF EXISTS trainer_data_insert ON public.user_data;
CREATE POLICY trainer_data_read ON public.user_data FOR SELECT TO authenticated
  USING (public.trainer_owns_student(user_id));
CREATE POLICY trainer_data_update ON public.user_data FOR UPDATE TO authenticated
  USING (public.trainer_owns_student(user_id))
  WITH CHECK (public.trainer_owns_student(user_id));
CREATE POLICY trainer_data_insert ON public.user_data FOR INSERT TO authenticated
  WITH CHECK (public.trainer_owns_student(user_id));

DROP POLICY IF EXISTS goals_trainer_write ON public.student_goals;
CREATE POLICY goals_trainer_write ON public.student_goals FOR ALL TO authenticated
  USING (public.trainer_owns_student(user_id))
  WITH CHECK (public.trainer_owns_student(user_id));

DROP POLICY IF EXISTS weights_read ON public.body_weights;
DROP POLICY IF EXISTS weights_delete ON public.body_weights;
CREATE POLICY weights_read ON public.body_weights FOR SELECT TO authenticated
  USING (public.trainer_owns_student(user_id) OR (user_id = auth.uid() AND public.student_login_allowed()));
CREATE POLICY weights_delete ON public.body_weights FOR DELETE TO authenticated
  USING (public.trainer_owns_student(user_id) OR (user_id = auth.uid() AND public.student_can_train()));

DROP POLICY IF EXISTS "Trainers manage assessments" ON public.student_assessments;
CREATE POLICY "Trainers manage assessments" ON public.student_assessments FOR ALL TO authenticated
  USING (public.trainer_owns_student(user_id))
  WITH CHECK (public.trainer_owns_student(user_id));

GRANT EXECUTE ON FUNCTION public.template_bank_student_id(),
  public.trainer_owns_student(uuid),
  public.trainer_owns_student_email(text),
  public.trainer_can_read_sheet(uuid, uuid),
  public.trainer_can_write_sheet(uuid, uuid)
TO authenticated;

REVOKE ALL ON FUNCTION public.template_bank_student_id(),
  public.trainer_owns_student(uuid),
  public.trainer_owns_student_email(text),
  public.trainer_can_read_sheet(uuid, uuid),
  public.trainer_can_write_sheet(uuid, uuid),
  public.assert_trainer_owns_student_email(text)
FROM PUBLIC, anon;