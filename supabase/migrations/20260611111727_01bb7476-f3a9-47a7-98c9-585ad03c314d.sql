
-- Enums
CREATE TYPE public.note_type AS ENUM ('employee', 'client', 'admin');
CREATE TYPE public.daily_update_status AS ENUM ('in_progress', 'completed', 'blocked', 'on_hold');

-- Helper: combined access check for project records
CREATE OR REPLACE FUNCTION public.can_access_project(_user_id uuid, _project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin')
    OR public.is_project_member(_user_id, _project_id)
    OR public.is_project_client(_user_id, _project_id);
$$;

-- =============== MEETINGS ===============
CREATE TABLE public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  agenda text,
  notes text,
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 30,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meetings TO authenticated;
GRANT ALL ON public.meetings TO service_role;
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View meetings if project member/client/admin" ON public.meetings
  FOR SELECT TO authenticated USING (public.can_access_project(auth.uid(), project_id));
CREATE POLICY "Admins/employees manage meetings" ON public.meetings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id));

CREATE TRIGGER trg_meetings_updated_at BEFORE UPDATE ON public.meetings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============== MEETING PARTICIPANTS ===============
CREATE TABLE public.meeting_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(meeting_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meeting_participants TO authenticated;
GRANT ALL ON public.meeting_participants TO service_role;
ALTER TABLE public.meeting_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View participants for accessible meetings" ON public.meeting_participants
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id AND public.can_access_project(auth.uid(), m.project_id))
  );
CREATE POLICY "Manage participants if can manage meeting" ON public.meeting_participants
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id AND (public.has_role(auth.uid(),'admin') OR public.is_project_member(auth.uid(), m.project_id))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id AND (public.has_role(auth.uid(),'admin') OR public.is_project_member(auth.uid(), m.project_id))));

-- =============== ACTION ITEMS ===============
CREATE TABLE public.action_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  description text NOT NULL,
  assignee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date date,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.action_items TO authenticated;
GRANT ALL ON public.action_items TO service_role;
ALTER TABLE public.action_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View action items for accessible meetings" ON public.action_items
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id AND public.can_access_project(auth.uid(), m.project_id))
  );
CREATE POLICY "Manage action items if manage meeting" ON public.action_items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id AND (public.has_role(auth.uid(),'admin') OR public.is_project_member(auth.uid(), m.project_id))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id AND (public.has_role(auth.uid(),'admin') OR public.is_project_member(auth.uid(), m.project_id))));

CREATE TRIGGER trg_action_items_updated_at BEFORE UPDATE ON public.action_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============== DAILY UPDATES ===============
CREATE TABLE public.daily_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  update_date date NOT NULL DEFAULT current_date,
  description text NOT NULL,
  hours_worked numeric(5,2) NOT NULL DEFAULT 0,
  status public.daily_update_status NOT NULL DEFAULT 'in_progress',
  completion_percentage integer NOT NULL DEFAULT 0 CHECK (completion_percentage BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_updates TO authenticated;
GRANT ALL ON public.daily_updates TO service_role;
ALTER TABLE public.daily_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own daily updates; admins all; clients on own projects" ON public.daily_updates
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR (project_id IS NOT NULL AND public.is_project_client(auth.uid(), project_id))
  );
CREATE POLICY "Users manage own daily updates" ON public.daily_updates
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_daily_updates_updated_at BEFORE UPDATE ON public.daily_updates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============== WEEKLY UPDATES ===============
CREATE TABLE public.weekly_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  week_start_date date NOT NULL,
  summary text,
  accomplishments text,
  pending_work text,
  next_week_plan text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.weekly_updates TO authenticated;
GRANT ALL ON public.weekly_updates TO service_role;
ALTER TABLE public.weekly_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View weekly updates - self/admin/client on project" ON public.weekly_updates
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR (project_id IS NOT NULL AND public.is_project_client(auth.uid(), project_id))
  );
CREATE POLICY "Manage own weekly updates" ON public.weekly_updates
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_weekly_updates_updated_at BEFORE UPDATE ON public.weekly_updates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============== NOTES ===============
CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note_type public.note_type NOT NULL DEFAULT 'employee',
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notes TO authenticated;
GRANT ALL ON public.notes TO service_role;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "View notes for accessible projects" ON public.notes
  FOR SELECT TO authenticated USING (public.can_access_project(auth.uid(), project_id));

CREATE POLICY "Authors create notes by role" ON public.notes
  FOR INSERT TO authenticated WITH CHECK (
    author_id = auth.uid() AND (
      (note_type = 'admin'    AND public.has_role(auth.uid(), 'admin')) OR
      (note_type = 'employee' AND (public.has_role(auth.uid(),'admin') OR public.is_project_member(auth.uid(), project_id))) OR
      (note_type = 'client'   AND (public.has_role(auth.uid(),'admin') OR public.is_project_client(auth.uid(), project_id)))
    )
  );
CREATE POLICY "Authors edit own notes; admins all" ON public.notes
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authors delete own notes; admins all" ON public.notes
  FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_notes_updated_at BEFORE UPDATE ON public.notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============== AUTO PROJECT PROGRESS ===============
CREATE OR REPLACE FUNCTION public.recalc_project_progress()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _project_id uuid;
  _avg numeric;
BEGIN
  _project_id := COALESCE(NEW.project_id, OLD.project_id);
  SELECT COALESCE(ROUND(AVG(progress))::int, 0) INTO _avg
    FROM public.tasks WHERE project_id = _project_id;
  UPDATE public.projects SET progress = _avg, updated_at = now() WHERE id = _project_id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_tasks_recalc_progress
AFTER INSERT OR UPDATE OF progress, status, project_id OR DELETE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.recalc_project_progress();
