CREATE TABLE public.nutrition_sso_nonces (
 nonce text PRIMARY KEY CHECK (length(nonce) BETWEEN 1 AND 128),
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.nutrition_sso_nonces TO service_role;
ALTER TABLE public.nutrition_sso_nonces ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service consumes SSO nonces" ON public.nutrition_sso_nonces FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE OR REPLACE FUNCTION public.consume_nutrition_sso_nonce(sso_nonce text, sso_exp bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
 IF sso_exp <= extract(epoch FROM clock_timestamp()) OR sso_exp > extract(epoch FROM clock_timestamp()) + 120 THEN RETURN false; END IF;
 DELETE FROM public.nutrition_sso_nonces WHERE expires_at < now();
 INSERT INTO public.nutrition_sso_nonces(nonce, expires_at) VALUES (sso_nonce, to_timestamp(sso_exp)) ON CONFLICT (nonce) DO NOTHING;
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.consume_nutrition_sso_nonce(text,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_nutrition_sso_nonce(text,bigint) TO service_role;