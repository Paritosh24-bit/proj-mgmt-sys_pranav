
-- PROFILES: restrict SELECT
DROP POLICY IF EXISTS "Profiles viewable by authenticated" ON public.profiles;
CREATE POLICY "Profiles viewable to self, admins, and teammates"
ON public.profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
  OR EXISTS (
    SELECT 1 FROM public.project_members pm1
    JOIN public.project_members pm2 ON pm1.project_id = pm2.project_id
    WHERE pm1.user_id = auth.uid() AND pm2.user_id = profiles.id
  )
  OR EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.client_id = profiles.id
      AND (public.is_project_member(auth.uid(), p.id) OR p.client_id = auth.uid())
  )
  OR EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.client_id = auth.uid()
      AND public.is_project_member(profiles.id, p.id)
  )
);

-- USER_ROLES: restrict SELECT
DROP POLICY IF EXISTS "Roles viewable by authenticated" ON public.user_roles;
CREATE POLICY "Users view own role; admins view all"
ON public.user_roles FOR SELECT
TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- NOTES: re-validate note_type on UPDATE against author's role
DROP POLICY IF EXISTS "Authors edit own notes; admins all" ON public.notes;
CREATE POLICY "Authors edit own notes; admins all"
ON public.notes FOR UPDATE
TO authenticated
USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
WITH CHECK (
  (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  AND (
    (note_type = 'admin' AND public.has_role(author_id, 'admin'))
    OR (note_type = 'employee' AND (public.has_role(author_id, 'admin') OR public.is_project_member(author_id, project_id)))
    OR (note_type = 'client' AND (public.has_role(author_id, 'admin') OR public.is_project_client(author_id, project_id)))
  )
);

-- Revoke EXECUTE on SECURITY DEFINER helpers from anon/public; keep authenticated
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_project_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_project_client(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.recalc_project_progress() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_project_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_project_client(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) TO authenticated;
