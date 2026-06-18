
-- Add internal team and client fields to meetings
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS participant_user_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS client_name text,
  ADD COLUMN IF NOT EXISTS client_email text;

-- Security-definer fn for the meeting creator/admin to fan out notifications
CREATE OR REPLACE FUNCTION public.notify_meeting_members(
  _meeting_id uuid,
  _user_ids uuid[],
  _kind text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _m record;
  _actor uuid := auth.uid();
  _project_name text;
  _title text;
  _body text;
  _uid uuid;
BEGIN
  SELECT m.*, p.name AS project_name, p.created_by AS project_creator
    INTO _m
    FROM public.meetings m
    JOIN public.projects p ON p.id = m.project_id
   WHERE m.id = _meeting_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'meeting not found';
  END IF;
  IF _actor IS NULL
     OR (_actor <> _m.project_creator
         AND _actor <> _m.created_by
         AND NOT public.has_role(_actor, 'admin'))
  THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  _title := CASE WHEN _kind = 'meeting_updated'
              THEN 'Meeting updated: ' || _m.title
              ELSE 'New meeting: ' || _m.title END;
  _body := COALESCE(_m.project_name, '') || ' · ' ||
           to_char(_m.scheduled_at AT TIME ZONE 'UTC', 'Mon DD, YYYY HH24:MI') || ' UTC' ||
           CASE WHEN _m.meet_link IS NOT NULL AND _m.meet_link <> ''
                THEN ' · ' || _m.meet_link ELSE '' END;

  FOREACH _uid IN ARRAY COALESCE(_user_ids, '{}'::uuid[])
  LOOP
    IF _uid IS NULL OR _uid = _actor THEN CONTINUE; END IF;
    INSERT INTO public.notifications (user_id, type, title, body, project_id, actor_id)
    VALUES (_uid, _kind, _title, _body, _m.project_id, _actor);
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.notify_meeting_members(uuid, uuid[], text) TO authenticated;
