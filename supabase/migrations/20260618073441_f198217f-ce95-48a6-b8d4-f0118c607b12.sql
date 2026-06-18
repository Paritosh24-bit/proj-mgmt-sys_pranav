
-- Reset meetings policies
DROP POLICY IF EXISTS "Project creator manages meetings" ON public.meetings;
DROP POLICY IF EXISTS "Public link can view meetings" ON public.meetings;
DROP POLICY IF EXISTS "View meetings if project member/client/admin" ON public.meetings;

-- INSERT: project owner or admin can create meetings; must set created_by = self
CREATE POLICY "Create meetings for owned projects"
  ON public.meetings FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (
      EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.created_by = auth.uid())
      OR public.has_role(auth.uid(), 'admin')
    )
  );

-- UPDATE: meeting creator or project owner
CREATE POLICY "Update own meetings"
  ON public.meetings FOR UPDATE TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.created_by = auth.uid())
  )
  WITH CHECK (
    created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.created_by = auth.uid())
  );

-- DELETE: meeting creator or project owner
CREATE POLICY "Delete own meetings"
  ON public.meetings FOR DELETE TO authenticated
  USING (
    created_by = auth.uid()
    OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.created_by = auth.uid())
  );

-- SELECT: admins (all), project owner, client of project, selected participants, meeting creator
CREATE POLICY "View meetings (owner/admin/participant/client)"
  ON public.meetings FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR created_by = auth.uid()
    OR auth.uid() = ANY (COALESCE(participant_user_ids, '{}'::uuid[]))
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (p.created_by = auth.uid() OR p.client_id = auth.uid())
    )
  );

-- SELECT: public link (anon) for projects with a public_token
CREATE POLICY "Public link can view meetings"
  ON public.meetings FOR SELECT TO anon
  USING (
    EXISTS (SELECT 1 FROM public.projects p
            WHERE p.id = project_id AND p.public_token IS NOT NULL AND p.public_token <> '')
  );
