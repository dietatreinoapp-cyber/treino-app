-- Read-only regression checks for the two requested verified trainers.
SELECT 1 / CASE WHEN EXISTS (
  SELECT 1 FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
  WHERE lower(u.email) = 'jlgoulart@gmail.com'
    AND u.email_confirmed_at IS NOT NULL AND r.role = 'admin'
) THEN 1 ELSE 0 END AS jorge_trainer_access;

SELECT 1 / CASE WHEN EXISTS (
  SELECT 1 FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
  WHERE lower(u.email) = 'caio.correa.goulart@gmail.com'
    AND u.email_confirmed_at IS NOT NULL AND r.role = 'admin'
) THEN 1 ELSE 0 END AS caio_trainer_access;

SELECT 1 / CASE WHEN has_table_privilege('authenticated', 'public.training_sheets', 'DELETE')
  AND has_table_privilege('authenticated', 'public.workout_guidelines', 'UPDATE')
  AND has_function_privilege('authenticated', 'public.manage_student_session(uuid,text,jsonb)', 'EXECUTE')
  THEN 1 ELSE 0 END AS administrator_management_privileges;