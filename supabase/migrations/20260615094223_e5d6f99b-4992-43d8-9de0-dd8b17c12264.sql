-- Private media table should not be reachable directly by anonymous users.
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.project_files FROM anon;

-- Align media-row upload permissions: User role uploads; Admin reads all.
DROP POLICY IF EXISTS "Users upload project media" ON public.project_files;
CREATE POLICY "Users upload project media"
  ON public.project_files FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND public.has_role(auth.uid(), 'employee')
    AND public.can_access_project(auth.uid(), project_id)
  );

-- Align storage upload permissions: User role uploads; Admin reads all through the read policy.
DROP POLICY IF EXISTS "Users upload project storage files" ON storage.objects;
CREATE POLICY "Users upload project storage files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND public.has_role(auth.uid(), 'employee')
    AND public.can_access_project(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );