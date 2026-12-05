CREATE OR REPLACE FUNCTION public.assign_training_sheet(student_email text, sheet_name text, sheet_plan jsonb, sheet_guidelines jsonb DEFAULT NULL)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE normalized text := lower(trim(student_email)); target uuid; BEGIN
IF NOT public.is_trainer() THEN RAISE EXCEPTION 'Trainer access required'; END IF;
IF length(trim(sheet_name))=0 OR jsonb_typeof(sheet_plan)<>'array' OR jsonb_array_length(sheet_plan)=0 THEN RAISE EXCEPTION 'Invalid sheet'; END IF;
PERFORM public.register_student(normalized);
PERFORM pg_advisory_xact_lock(hashtext(normalized));
SELECT a.user_id INTO target FROM public.student_access a JOIN auth.users u ON u.id=a.user_id WHERE a.email=normalized AND u.email_confirmed_at IS NOT NULL AND lower(trim(u.email))=normalized;
IF target IS NULL THEN INSERT INTO public.pending_training_sheets(student_email,name,plan) VALUES(normalized,trim(sheet_name),sheet_plan); RETURN false; END IF;
PERFORM pg_advisory_xact_lock(hashtext(target::text));
INSERT INTO public.training_sheets(student_id,name,plan,guidelines,active) VALUES(target,trim(sheet_name),sheet_plan,sheet_guidelines,NOT EXISTS(SELECT 1 FROM public.training_sheets s WHERE s.student_id=target AND s.active)); RETURN true;
END $function$;
DROP FUNCTION IF EXISTS public.assign_training_sheet(text,text,jsonb);
GRANT EXECUTE ON FUNCTION public.assign_training_sheet(text,text,jsonb,jsonb) TO authenticated;