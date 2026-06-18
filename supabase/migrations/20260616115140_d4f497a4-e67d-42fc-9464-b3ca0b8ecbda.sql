GRANT SELECT ON public.project_files TO anon;

DROP POLICY IF EXISTS "Public link can view project by token" ON public.projects;
CREATE POLICY "Public link can view project by token"
ON public.projects
FOR SELECT
TO anon
USING (public_token IS NOT NULL AND public_token <> '');

DROP POLICY IF EXISTS "Public link can view tasks" ON public.tasks;
CREATE POLICY "Public link can view tasks"
ON public.tasks
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = tasks.project_id
      AND p.public_token IS NOT NULL
      AND p.public_token <> ''
  )
);

DROP POLICY IF EXISTS "Public link can view daily updates" ON public.daily_updates;
CREATE POLICY "Public link can view daily updates"
ON public.daily_updates
FOR SELECT
TO anon
USING (
  project_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = daily_updates.project_id
      AND p.public_token IS NOT NULL
      AND p.public_token <> ''
  )
);

DROP POLICY IF EXISTS "Public link can view weekly updates" ON public.weekly_updates;
CREATE POLICY "Public link can view weekly updates"
ON public.weekly_updates
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = weekly_updates.project_id
      AND p.public_token IS NOT NULL
      AND p.public_token <> ''
  )
);

DROP POLICY IF EXISTS "Public link can view notes" ON public.notes;
CREATE POLICY "Public link can view notes"
ON public.notes
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = notes.project_id
      AND p.public_token IS NOT NULL
      AND p.public_token <> ''
  )
);

DROP POLICY IF EXISTS "Public link can view project media" ON public.project_files;
CREATE POLICY "Public link can view project media"
ON public.project_files
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = project_files.project_id
      AND p.public_token IS NOT NULL
      AND p.public_token <> ''
  )
);

DROP POLICY IF EXISTS "Public link can view meetings" ON public.meetings;
CREATE POLICY "Public link can view meetings"
ON public.meetings
FOR SELECT
TO anon
USING (
  EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = meetings.project_id
      AND p.public_token IS NOT NULL
      AND p.public_token <> ''
  )
);