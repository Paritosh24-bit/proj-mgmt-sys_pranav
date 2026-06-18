DROP POLICY IF EXISTS "Public link can read project storage files" ON storage.objects;
CREATE POLICY "Public link can read project storage files"
ON storage.objects
FOR SELECT
TO anon
USING (
  bucket_id = 'project-files'
  AND EXISTS (
    SELECT 1
    FROM public.projects
    WHERE projects.id = ((storage.foldername(storage.objects.name))[1])::uuid
      AND projects.public_token IS NOT NULL
      AND projects.public_token <> ''
  )
);