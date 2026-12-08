SET LOCAL check_function_bodies = false;

CREATE TABLE public.approved_trainers (
  email text PRIMARY KEY,
  full_name text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT approved_trainers_email_normalized CHECK (email = lower(btrim(email)))
);

INSERT INTO public.approved_trainers (email, full_name, active)
VALUES
  ('caio.correa.goulart@gmail.com', NULL, true),
  ('jlgoulart@gmail.com', NULL, true)
ON CONFLICT (email) DO UPDATE SET active = true, updated_at = now();

CREATE OR REPLACE FUNCTION public.guard_approved_trainer_owners() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
BEGIN
  IF lower(OLD.email) IN ('caio.correa.goulart@gmail.com', 'jlgoulart@gmail.com') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Cannot remove platform owner from approved trainers';
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Cannot change platform owner email in approved trainers';
      END IF;
      IF NEW.active IS FALSE AND OLD.active IS TRUE THEN
        RAISE EXCEPTION 'Cannot deactivate platform owner';
      END IF;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE TRIGGER guard_approved_trainer_owners
BEFORE UPDATE OR DELETE ON public.approved_trainers
FOR EACH ROW EXECUTE FUNCTION public.guard_approved_trainer_owners();

CREATE OR REPLACE FUNCTION public.touch_approved_trainers_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path TO public AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER touch_approved_trainers_updated_at
BEFORE UPDATE ON public.approved_trainers
FOR EACH ROW EXECUTE FUNCTION public.touch_approved_trainers_updated_at();

GRANT ALL ON public.approved_trainers TO service_role;
ALTER TABLE public.approved_trainers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages approved trainers" ON public.approved_trainers
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.assign_trainer_role() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.approved_trainers t
    WHERE t.email = lower(btrim(NEW.email)) AND t.active = true
  ) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = NEW.id AND role = 'admin';
  END IF;
  RETURN NEW;
END;
$$;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'
FROM auth.users u
JOIN public.approved_trainers t ON t.email = lower(btrim(u.email)) AND t.active = true
WHERE u.email_confirmed_at IS NOT NULL
ON CONFLICT (user_id) DO UPDATE SET role = 'admin';