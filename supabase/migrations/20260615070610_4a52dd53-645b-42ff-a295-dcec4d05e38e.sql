
-- 1) Loosen projects policies: admin SELECT only; employees can manage
DROP POLICY IF EXISTS "Admins manage projects" ON public.projects;
DROP POLICY IF EXISTS "Members view projects" ON public.projects;

CREATE POLICY "View projects" ON public.projects
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.is_project_member(auth.uid(), id)
    OR client_id = auth.uid()
    OR public.has_role(auth.uid(), 'employee')
  );

CREATE POLICY "Users manage projects" ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'employee'));

CREATE POLICY "Users update projects" ON public.projects
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'employee'))
  WITH CHECK (public.has_role(auth.uid(), 'employee'));

CREATE POLICY "Users delete projects" ON public.projects
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'employee'));

-- 2) Loosen notes insert: admin OR any employee OR project client (existing)
DROP POLICY IF EXISTS "Authors create notes by role" ON public.notes;
CREATE POLICY "Authors create notes by role" ON public.notes
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND (
      public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'employee')
      OR public.is_project_client(auth.uid(), project_id)
    )
  );

-- 3) Loosen project_files insert: admin OR any employee (not just project members)
DROP POLICY IF EXISTS "members insert files" ON public.project_files;
CREATE POLICY "users insert files" ON public.project_files
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'employee'))
  );

DROP POLICY IF EXISTS "project members view files" ON public.project_files;
CREATE POLICY "view files" ON public.project_files
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin')
    OR public.has_role(auth.uid(), 'employee')
    OR public.is_project_member(auth.uid(), project_id)
    OR public.is_project_client(auth.uid(), project_id)
  );

-- 4) Notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own notifications" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users update own notifications" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users delete own notifications" ON public.notifications
  FOR DELETE TO authenticated USING (user_id = auth.uid());
-- Inserts done by triggers running as SECURITY DEFINER; no INSERT policy needed.

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx
  ON public.notifications(user_id, read, created_at DESC);

-- 5) Trigger function: notify all admins on project insert/update
CREATE OR REPLACE FUNCTION public.notify_admins_on_project_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _actor uuid := auth.uid();
  _kind text;
  _title text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    _kind := 'project_created';
    _title := 'New project created: ' || NEW.name;
  ELSE
    _kind := 'project_updated';
    _title := 'Project updated: ' || NEW.name;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, project_id, actor_id)
  SELECT ur.user_id, _kind, _title, NEW.description, NEW.id, _actor
  FROM public.user_roles ur
  WHERE ur.role = 'admin' AND ur.user_id <> COALESCE(_actor, '00000000-0000-0000-0000-000000000000'::uuid);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_admins_project_change ON public.projects;
CREATE TRIGGER notify_admins_project_change
  AFTER INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.notify_admins_on_project_change();

-- 6) Realtime publication
DO $$
BEGIN
  PERFORM 1 FROM pg_publication WHERE pubname = 'supabase_realtime';
  IF FOUND THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.projects; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_updates; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notes; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.project_files; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.weekly_updates; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

ALTER TABLE public.projects REPLICA IDENTITY FULL;
ALTER TABLE public.daily_updates REPLICA IDENTITY FULL;
ALTER TABLE public.notes REPLICA IDENTITY FULL;
ALTER TABLE public.project_files REPLICA IDENTITY FULL;
ALTER TABLE public.weekly_updates REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
