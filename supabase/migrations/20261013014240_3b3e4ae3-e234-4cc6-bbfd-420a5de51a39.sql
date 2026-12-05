CREATE OR REPLACE FUNCTION public.tmp_import_sql(q text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ BEGIN EXECUTE q; END $$;
REVOKE ALL ON FUNCTION public.tmp_import_sql(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tmp_import_sql(text) TO service_role;