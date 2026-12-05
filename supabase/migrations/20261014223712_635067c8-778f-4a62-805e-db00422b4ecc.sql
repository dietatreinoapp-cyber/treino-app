ALTER TABLE public.student_notices ADD COLUMN starts_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN repeat text NOT NULL DEFAULT 'none';
CREATE OR REPLACE FUNCTION public.validate_notice_repeat() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN IF NEW.repeat NOT IN ('none','daily','weekly','monthly') THEN RAISE EXCEPTION 'Invalid repeat'; END IF; RETURN NEW; END $$;
CREATE TRIGGER validate_notice_repeat BEFORE INSERT OR UPDATE ON public.student_notices FOR EACH ROW EXECUTE FUNCTION public.validate_notice_repeat();
DROP POLICY student_notice_read ON public.student_notices;
CREATE POLICY student_notice_read ON public.student_notices FOR SELECT TO authenticated USING (starts_at <= now() AND ((student_email IS NULL) OR (student_email = lower(btrim((auth.jwt() ->> 'email'::text))))));
CREATE POLICY own_reads_update ON public.notice_reads FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT UPDATE ON public.notice_reads TO authenticated;