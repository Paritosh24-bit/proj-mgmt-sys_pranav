-- Connect project file uploader rows to profiles for reliable timeline/dashboard queries.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'project_files_uploaded_by_profiles_fkey'
      AND conrelid = 'public.project_files'::regclass
  ) THEN
    ALTER TABLE public.project_files
      ADD CONSTRAINT project_files_uploaded_by_profiles_fkey
      FOREIGN KEY (uploaded_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Keep Data API access explicit for project media.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_files TO authenticated;
GRANT ALL ON public.project_files TO service_role;

-- Users have full project/media access; admins can view all project/media records.
CREATE OR REPLACE FUNCTION public.can_access_project(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'admin')
    OR public.has_role(_user_id, 'employee')
    OR public.is_project_member(_user_id, _project_id)
    OR public.is_project_client(_user_id, _project_id);
$$;

GRANT EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) FROM anon;

-- Replace media row policies with explicit User/Admin access.
DROP POLICY IF EXISTS "project members view files" ON public.project_files;
DROP POLICY IF EXISTS "view files" ON public.project_files;
CREATE POLICY "Users and admins view project media"
  ON public.project_files FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'employee')
    OR public.is_project_member(auth.uid(), project_id)
    OR public.is_project_client(auth.uid(), project_id)
  );

DROP POLICY IF EXISTS "members insert files" ON public.project_files;
DROP POLICY IF EXISTS "users insert files" ON public.project_files;
CREATE POLICY "Users upload project media"
  ON public.project_files FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND (public.has_role(auth.uid(), 'employee') OR public.has_role(auth.uid(), 'admin'))
    AND public.can_access_project(auth.uid(), project_id)
  );

DROP POLICY IF EXISTS "uploader or admin deletes" ON public.project_files;
CREATE POLICY "Uploaders and admins delete project media"
  ON public.project_files FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR uploaded_by = auth.uid());

-- Replace storage policies for the private project-files bucket.
DROP POLICY IF EXISTS "project members read files" ON storage.objects;
DROP POLICY IF EXISTS "members upload files" ON storage.objects;
DROP POLICY IF EXISTS "admin or owner deletes files" ON storage.objects;

CREATE POLICY "Users and admins read project storage files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'project-files'
    AND public.can_access_project(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "Users upload project storage files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'project-files'
    AND (public.has_role(auth.uid(), 'employee') OR public.has_role(auth.uid(), 'admin'))
    AND public.can_access_project(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

CREATE POLICY "Uploaders and admins delete project storage files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'project-files'
    AND (public.has_role(auth.uid(), 'admin') OR owner = auth.uid())
  );

-- Backfill database rows for existing storage uploads that are missing project_files records.
INSERT INTO public.project_files (project_id, uploaded_by, file_name, file_path, file_size, content_type, created_at)
SELECT
  ((storage.foldername(o.name))[1])::uuid AS project_id,
  o.owner::uuid AS uploaded_by,
  regexp_replace(o.name, '^.*/', '') AS file_name,
  o.name AS file_path,
  NULLIF(o.metadata->>'size', '')::bigint AS file_size,
  o.metadata->>'mimetype' AS content_type,
  o.created_at
FROM storage.objects o
JOIN public.projects p ON p.id = ((storage.foldername(o.name))[1])::uuid
LEFT JOIN public.project_files pf ON pf.file_path = o.name
WHERE o.bucket_id = 'project-files'
  AND pf.id IS NULL
  AND array_length(storage.foldername(o.name), 1) >= 1
  AND (storage.foldername(o.name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

CREATE INDEX IF NOT EXISTS project_files_project_created_idx
  ON public.project_files(project_id, created_at DESC);