SET LOCAL check_function_bodies = false;

CREATE TABLE IF NOT EXISTS public.body_weights (id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY, user_id uuid DEFAULT auth.uid() NOT NULL, weight_kg numeric(5,2) NOT NULL, recorded_on date DEFAULT CURRENT_DATE NOT NULL, created_at timestamptz DEFAULT now() NOT NULL, CONSTRAINT body_weights_weight_kg_check CHECK (weight_kg > 20 AND weight_kg < 400));
CREATE TABLE IF NOT EXISTS public.exercise_library (id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY, name text NOT NULL, muscle_group text DEFAULT '' NOT NULL, created_at timestamptz DEFAULT now() NOT NULL, CONSTRAINT exercise_library_name_check CHECK (length(btrim(name)) >= 1 AND length(btrim(name)) <= 200));
CREATE TABLE IF NOT EXISTS public.student_notices (id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY, student_email text, message text NOT NULL, created_at timestamptz DEFAULT now() NOT NULL, CONSTRAINT student_notices_message_check CHECK (length(btrim(message)) >= 1 AND length(btrim(message)) <= 2000));
CREATE TABLE IF NOT EXISTS public.notice_reads (notice_id uuid NOT NULL REFERENCES public.student_notices(id) ON DELETE CASCADE, user_id uuid DEFAULT auth.uid() NOT NULL, read_at timestamptz DEFAULT now() NOT NULL, PRIMARY KEY (notice_id, user_id));
CREATE TABLE IF NOT EXISTS public.student_access (email text NOT NULL PRIMARY KEY, user_id uuid UNIQUE, active boolean DEFAULT true NOT NULL, created_at timestamptz DEFAULT now() NOT NULL, nickname text DEFAULT '' NOT NULL, CONSTRAINT normalized_student_email CHECK (email = lower(TRIM(BOTH FROM email))));
CREATE TABLE IF NOT EXISTS public.pending_training_sheets (id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY, student_email text NOT NULL REFERENCES public.student_access(email), name text NOT NULL, plan jsonb NOT NULL, created_at timestamptz DEFAULT now() NOT NULL);
CREATE TABLE IF NOT EXISTS public.student_goals (user_id uuid NOT NULL PRIMARY KEY, weekly_weight_change numeric(4,2) DEFAULT 0 NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL, CONSTRAINT student_goals_weekly_weight_change_check CHECK (weekly_weight_change >= -5 AND weekly_weight_change <= 5));
CREATE TABLE IF NOT EXISTS public.training_sheets (id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY, student_id uuid NOT NULL, name text DEFAULT 'HIPERTROFIA 1' NOT NULL, plan jsonb DEFAULT '[]'::jsonb NOT NULL, active boolean DEFAULT true NOT NULL, created_at timestamptz DEFAULT now() NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL, starts_on date, ends_on date, guidelines jsonb, cardio_goal_minutes integer, CONSTRAINT training_sheets_cardio_goal_minutes_check CHECK (cardio_goal_minutes IS NULL OR (cardio_goal_minutes >= 0 AND cardio_goal_minutes <= 10000)));
CREATE TABLE IF NOT EXISTS public.user_data (user_id uuid DEFAULT auth.uid() NOT NULL PRIMARY KEY, plan jsonb, history jsonb DEFAULT '[]'::jsonb NOT NULL, drafts jsonb DEFAULT '{}'::jsonb NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL, history_revision integer DEFAULT 0 NOT NULL);
COMMENT ON COLUMN public.user_data.plan IS 'DEPRECATED: workout structure is managed in training_sheets; retained for historical compatibility';
CREATE TABLE IF NOT EXISTS public.user_roles (user_id uuid NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, role text NOT NULL, CONSTRAINT user_roles_role_check CHECK (role = ANY (ARRAY['admin','student'])));
CREATE TABLE IF NOT EXISTS public.workout_guidelines (id boolean DEFAULT true NOT NULL PRIMARY KEY, items jsonb DEFAULT '[]'::jsonb NOT NULL, updated_at timestamptz DEFAULT now() NOT NULL, CONSTRAINT workout_guidelines_id_check CHECK (id));
COMMENT ON TABLE public.workout_guidelines IS 'DEPRECATED: guidelines now live per sheet in training_sheets.guidelines; kept as default template for new sheets';

CREATE INDEX IF NOT EXISTS body_weights_user_idx ON public.body_weights (user_id, recorded_on);
CREATE UNIQUE INDEX IF NOT EXISTS exercise_library_name_key ON public.exercise_library (lower(btrim(name)));
CREATE UNIQUE INDEX IF NOT EXISTS one_active_sheet ON public.training_sheets (student_id) WHERE active;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.body_weights, public.exercise_library, public.notice_reads, public.pending_training_sheets, public.student_access, public.student_goals, public.student_notices, public.training_sheets, public.user_data, public.user_roles, public.workout_guidelines TO authenticated;
GRANT ALL ON public.body_weights, public.exercise_library, public.notice_reads, public.pending_training_sheets, public.student_access, public.student_goals, public.student_notices, public.training_sheets, public.user_data, public.user_roles, public.workout_guidelines TO service_role;

CREATE OR REPLACE FUNCTION public.is_trainer() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') $$;

CREATE OR REPLACE FUNCTION public.activate_training_sheet(sheet_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE target_student uuid; BEGIN IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF; SELECT student_id INTO target_student FROM public.training_sheets WHERE id=sheet_id; IF target_student IS NULL THEN RAISE EXCEPTION 'Sheet not found'; END IF; PERFORM pg_advisory_xact_lock(hashtext(target_student::text)); UPDATE public.training_sheets SET active=false WHERE student_id=target_student AND active; UPDATE public.training_sheets SET active=true,updated_at=now() WHERE id=sheet_id; END $$;

CREATE OR REPLACE FUNCTION public.assign_trainer_role() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF lower(NEW.email) IN ('caio.correa.goulart@gmail.com', 'jlgoulart@gmail.com') AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET role = 'admin';
  ELSE
    DELETE FROM public.user_roles WHERE user_id = NEW.id AND role = 'admin';
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.register_student(student_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $_$ DECLARE normalized text; existing_id uuid; BEGIN
 IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
 normalized := lower(trim(student_email));
 IF normalized IS NULL OR length(normalized)>254 OR normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Invalid email'; END IF;
 SELECT id INTO existing_id FROM auth.users WHERE lower(trim(email))=normalized LIMIT 1;
 INSERT INTO public.student_access(email,user_id) VALUES(normalized,existing_id) ON CONFLICT(email) DO NOTHING;
END $_$;

CREATE OR REPLACE FUNCTION public.assign_training_sheet(student_email text, sheet_name text, sheet_plan jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE normalized text := lower(trim(student_email)); target uuid; BEGIN
IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
IF length(trim(sheet_name))=0 OR jsonb_typeof(sheet_plan)<>'array' OR jsonb_array_length(sheet_plan)=0 THEN RAISE EXCEPTION 'Invalid sheet'; END IF;
PERFORM public.register_student(normalized);
PERFORM pg_advisory_xact_lock(hashtext(normalized));
SELECT a.user_id INTO target FROM public.student_access a JOIN auth.users u ON u.id=a.user_id WHERE a.email=normalized AND u.email_confirmed_at IS NOT NULL AND lower(trim(u.email))=normalized;
IF target IS NULL THEN INSERT INTO public.pending_training_sheets(student_email,name,plan) VALUES(normalized,trim(sheet_name),sheet_plan); RETURN false; END IF;
PERFORM pg_advisory_xact_lock(hashtext(target::text));
INSERT INTO public.training_sheets(student_id,name,plan,active) VALUES(target,trim(sheet_name),sheet_plan,NOT EXISTS(SELECT 1 FROM public.training_sheets s WHERE s.student_id=target AND s.active)); RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.bind_student_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE pending record; normalized text := lower(trim(NEW.email)); BEGIN
IF NEW.email_confirmed_at IS NOT NULL THEN
UPDATE public.student_access SET user_id=NULL WHERE user_id=NEW.id AND email<>normalized;
UPDATE public.student_access SET user_id=NEW.id WHERE email=normalized AND (user_id IS NULL OR user_id=NEW.id);
PERFORM pg_advisory_xact_lock(hashtext(normalized));
PERFORM pg_advisory_xact_lock(hashtext(NEW.id::text));
FOR pending IN SELECT p.* FROM public.pending_training_sheets p JOIN public.student_access a ON a.email=p.student_email WHERE p.student_email=normalized AND a.user_id=NEW.id ORDER BY p.created_at,p.id FOR UPDATE OF p LOOP
INSERT INTO public.training_sheets(student_id,name,plan,active) VALUES(NEW.id,pending.name,pending.plan,NOT EXISTS(SELECT 1 FROM public.training_sheets s WHERE s.student_id=NEW.id AND s.active));
DELETE FROM public.pending_training_sheets WHERE id=pending.id;
END LOOP;
END IF; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.guard_history_revision() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$ BEGIN IF TG_OP='UPDATE' AND NEW.history IS DISTINCT FROM OLD.history THEN IF NOT public.is_trainer() AND current_user NOT IN ('postgres','service_role','supabase_admin') AND NEW.history_revision<>OLD.history_revision THEN RAISE EXCEPTION 'History changed; reload before saving'; END IF; NEW.history_revision:=OLD.history_revision+1; END IF; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.manage_student_access(student_email text, enabled boolean DEFAULT NULL, student_nickname text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE normalized text := lower(trim(student_email)); target uuid; BEGIN
IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
SELECT u.id INTO target FROM auth.users u WHERE lower(trim(u.email))=normalized;
IF target IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=target AND r.role='admin') THEN RAISE EXCEPTION 'Cannot modify trainer'; END IF;
IF student_nickname IS NOT NULL AND length(student_nickname)>100 THEN RAISE EXCEPTION 'Nickname too long'; END IF;
PERFORM public.register_student(normalized);
UPDATE public.student_access a SET active=COALESCE(enabled,a.active),nickname=COALESCE(trim(student_nickname),a.nickname) WHERE a.email=normalized;
END $$;

CREATE OR REPLACE FUNCTION public.student_login_allowed() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.is_trainer() OR NOT EXISTS(SELECT 1 FROM public.student_access WHERE user_id=auth.uid() AND NOT active); $$;

CREATE OR REPLACE FUNCTION public.student_can_train() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT public.is_trainer() OR EXISTS (
 SELECT 1 FROM public.student_access a JOIN auth.users u ON u.id=a.user_id
 WHERE a.user_id=auth.uid() AND a.active AND u.email_confirmed_at IS NOT NULL AND lower(trim(u.email))=a.email
); $$;

CREATE OR REPLACE FUNCTION public.manage_student_session(student uuid, session_id text, replacement jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE current_history jsonb; result_history jsonb; trainer boolean := public.is_trainer();
BEGIN
IF NOT trainer THEN
  IF auth.uid() IS DISTINCT FROM student OR NOT public.student_login_allowed() THEN RAISE EXCEPTION 'Access denied'; END IF;
  IF replacement IS NULL THEN RAISE EXCEPTION 'Only trainers can remove sessions'; END IF;
END IF;
SELECT history INTO current_history FROM public.user_data WHERE user_id=student FOR UPDATE;
IF current_history IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(current_history) e WHERE e->>'id'=session_id) THEN RAISE EXCEPTION 'Session not found'; END IF;
IF replacement IS NOT NULL THEN
IF jsonb_typeof(replacement)<>'object' OR replacement->>'id' IS DISTINCT FROM session_id OR jsonb_typeof(replacement->'logs') IS DISTINCT FROM 'array' OR replacement->>'date' IS NULL THEN RAISE EXCEPTION 'Invalid session'; END IF;
PERFORM (replacement->>'date')::timestamptz;
END IF;
SELECT COALESCE(jsonb_agg(CASE WHEN e->>'id'=session_id THEN replacement ELSE e END ORDER BY ord) FILTER(WHERE e->>'id'<>session_id OR replacement IS NOT NULL),'[]'::jsonb) INTO result_history FROM jsonb_array_elements(current_history) WITH ORDINALITY AS x(e,ord);
UPDATE public.user_data SET history=result_history,history_revision=history_revision+1,updated_at=now() WHERE user_id=student;
RETURN result_history; END $$;

CREATE OR REPLACE FUNCTION public.protect_student_plan() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$ BEGIN IF current_user IN ('postgres','service_role','supabase_admin') THEN RETURN NEW; END IF; IF TG_OP='UPDATE' AND NEW.plan IS DISTINCT FROM OLD.plan AND NOT public.is_trainer() THEN RAISE EXCEPTION 'Only the trainer may edit workout structure'; END IF; IF TG_OP='INSERT' AND NEW.plan IS NOT NULL AND NOT public.is_trainer() THEN RAISE EXCEPTION 'Only the trainer may create workout structure'; END IF; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.remove_student(student_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE normalized text := lower(trim(remove_student.student_email)); target uuid;
BEGIN
IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Administrator required'; END IF;
SELECT a.user_id INTO target FROM public.student_access a WHERE a.email=normalized FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Student not found'; END IF;
IF target IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=target AND r.role='admin') THEN RAISE EXCEPTION 'Cannot remove trainer'; END IF;
DELETE FROM public.pending_training_sheets p WHERE p.student_email=normalized;
DELETE FROM public.student_access a WHERE a.email=normalized;
RETURN target; END $$;

CREATE OR REPLACE FUNCTION public.trainer_student_directory() RETURNS TABLE(email text, user_id uuid, active boolean, registered boolean) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
 IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
 RETURN QUERY
 SELECT COALESCE(a.email,lower(trim(u.email))),u.id,COALESCE(a.active,false),u.email_confirmed_at IS NOT NULL
 FROM auth.users u LEFT JOIN public.student_access a ON a.user_id=u.id AND a.email=lower(trim(u.email))
 WHERE u.email IS NOT NULL
 UNION ALL
 SELECT a.email,a.user_id,a.active,false FROM public.student_access a WHERE a.user_id IS NULL
 ORDER BY 1;
END $$;

CREATE OR REPLACE FUNCTION public.trainer_student_directory_v2() RETURNS TABLE(email text, user_id uuid, active boolean, registered boolean, nickname text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN
IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
RETURN QUERY SELECT d.email,d.user_id,d.active,d.registered,COALESCE(a.nickname,'') FROM public.trainer_student_directory() d LEFT JOIN public.student_access a ON a.email=d.email ORDER BY d.email;
END $$;

CREATE OR REPLACE FUNCTION public.trainer_students() RETURNS TABLE(user_id uuid, email text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ BEGIN IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF; RETURN QUERY SELECT u.id,u.email::text FROM auth.users u WHERE u.email_confirmed_at IS NOT NULL ORDER BY u.email; END $$;

REVOKE ALL ON FUNCTION public.activate_training_sheet(uuid), public.assign_trainer_role(), public.assign_training_sheet(text,text,jsonb), public.bind_student_access(), public.is_trainer(), public.manage_student_access(text,boolean,text), public.manage_student_session(uuid,text,jsonb), public.register_student(text), public.remove_student(text), public.student_can_train(), public.student_login_allowed(), public.trainer_student_directory(), public.trainer_student_directory_v2(), public.trainer_students() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_training_sheet(uuid), public.assign_training_sheet(text,text,jsonb), public.is_trainer(), public.manage_student_access(text,boolean,text), public.manage_student_session(uuid,text,jsonb), public.register_student(text), public.remove_student(text), public.student_can_train(), public.student_login_allowed(), public.trainer_student_directory(), public.trainer_student_directory_v2(), public.trainer_students() TO authenticated;

CREATE OR REPLACE TRIGGER guard_history_revision BEFORE UPDATE ON public.user_data FOR EACH ROW EXECUTE FUNCTION public.guard_history_revision();
CREATE OR REPLACE TRIGGER protect_workout_structure BEFORE INSERT OR UPDATE ON public.user_data FOR EACH ROW EXECUTE FUNCTION public.protect_student_plan();

ALTER TABLE public.body_weights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercise_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_training_sheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_sheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_guidelines ENABLE ROW LEVEL SECURITY;

CREATE POLICY goals_read ON public.student_goals FOR SELECT TO authenticated USING (public.is_trainer() OR (user_id = auth.uid() AND public.student_login_allowed()));
CREATE POLICY goals_trainer_write ON public.student_goals TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY guidelines_insert ON public.workout_guidelines FOR INSERT TO authenticated WITH CHECK (public.is_trainer());
CREATE POLICY guidelines_read ON public.workout_guidelines FOR SELECT TO authenticated USING (true);
CREATE POLICY guidelines_update ON public.workout_guidelines FOR UPDATE TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY "own delete" ON public.user_data FOR DELETE TO authenticated USING (auth.uid() = user_id AND public.student_can_train());
CREATE POLICY "own insert" ON public.user_data FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND public.student_can_train());
CREATE POLICY "own select" ON public.user_data FOR SELECT TO authenticated USING (auth.uid() = user_id AND public.student_login_allowed());
CREATE POLICY "own update" ON public.user_data FOR UPDATE TO authenticated USING (auth.uid() = user_id AND public.student_can_train()) WITH CHECK (auth.uid() = user_id AND public.student_can_train());
CREATE POLICY trainer_data_read ON public.user_data FOR SELECT TO authenticated USING (public.is_trainer());
CREATE POLICY own_access_read ON public.student_access FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY trainer_access_insert ON public.student_access FOR INSERT TO authenticated WITH CHECK (public.is_trainer());
CREATE POLICY trainer_access_read ON public.student_access FOR SELECT TO authenticated USING (public.is_trainer());
CREATE POLICY trainer_access_update ON public.student_access FOR UPDATE TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY own_reads_insert ON public.notice_reads FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY own_reads_select ON public.notice_reads FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY own_role_read ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY sheet_read ON public.training_sheets FOR SELECT TO authenticated USING (public.is_trainer() OR (student_id = auth.uid() AND public.student_login_allowed()));
CREATE POLICY trainer_sheet_delete ON public.training_sheets FOR DELETE TO authenticated USING (public.is_trainer());
CREATE POLICY trainer_sheet_insert ON public.training_sheets FOR INSERT TO authenticated WITH CHECK (public.is_trainer());
CREATE POLICY trainer_sheet_update ON public.training_sheets FOR UPDATE TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY student_notice_read ON public.student_notices FOR SELECT TO authenticated USING (student_email IS NULL OR student_email = lower(btrim(auth.jwt() ->> 'email')));
CREATE POLICY trainer_notices ON public.student_notices TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY trainer_exercise_library ON public.exercise_library TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY trainer_pending_sheets ON public.pending_training_sheets TO authenticated USING (public.is_trainer()) WITH CHECK (public.is_trainer());
CREATE POLICY weights_delete ON public.body_weights FOR DELETE TO authenticated USING (public.is_trainer() OR (user_id = auth.uid() AND public.student_can_train()));
CREATE POLICY weights_own_insert ON public.body_weights FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.student_can_train());
CREATE POLICY weights_read ON public.body_weights FOR SELECT TO authenticated USING (public.is_trainer() OR (user_id = auth.uid() AND public.student_login_allowed()));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname='supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='user_data') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_data;
  END IF;
END $$;