
CREATE POLICY "project members read files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'project-files'
    AND public.can_access_project(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "members upload files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND public.can_access_project(auth.uid(), ((storage.foldername(name))[1])::uuid)
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'employee'))
  );

CREATE POLICY "admin or owner deletes files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'project-files'
    AND (public.has_role(auth.uid(), 'admin') OR owner = auth.uid())
  );
