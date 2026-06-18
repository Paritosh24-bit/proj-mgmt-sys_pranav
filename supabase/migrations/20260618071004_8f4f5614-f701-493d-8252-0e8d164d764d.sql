
-- Project access: only creator can view/edit; admin can view all; clients via public link only
DROP POLICY IF EXISTS "View projects" ON public.projects;
DROP POLICY IF EXISTS "Users manage projects" ON public.projects;
DROP POLICY IF EXISTS "Users update projects" ON public.projects;
DROP POLICY IF EXISTS "Users delete projects" ON public.projects;

CREATE POLICY "View own projects or admin all"
  ON public.projects FOR SELECT TO authenticated
  USING (
    created_by = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

CREATE POLICY "Authenticated create own projects"
  ON public.projects FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Creator updates own project"
  ON public.projects FOR UPDATE TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Creator deletes own project"
  ON public.projects FOR DELETE TO authenticated
  USING (created_by = auth.uid());

-- Update can_access_project to reflect new rules (admin view-only access still counts as access)
CREATE OR REPLACE FUNCTION public.can_access_project(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = _project_id
      AND (p.created_by = _user_id OR public.has_role(_user_id, 'admin') OR p.client_id = _user_id)
  );
$$;

-- Tighten meetings: only project creator can manage
DROP POLICY IF EXISTS "Admins/employees manage meetings" ON public.meetings;

CREATE POLICY "Project creator manages meetings"
  ON public.meetings FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = meetings.project_id AND p.created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.projects p WHERE p.id = meetings.project_id AND p.created_by = auth.uid()));

-- Add member_emails column to meetings
ALTER TABLE public.meetings ADD COLUMN IF NOT EXISTS member_emails text[] NOT NULL DEFAULT '{}';
