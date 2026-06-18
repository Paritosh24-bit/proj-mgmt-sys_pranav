REVOKE EXECUTE ON FUNCTION public.notify_admins_on_project_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.recalc_project_progress() FROM PUBLIC, anon, authenticated;