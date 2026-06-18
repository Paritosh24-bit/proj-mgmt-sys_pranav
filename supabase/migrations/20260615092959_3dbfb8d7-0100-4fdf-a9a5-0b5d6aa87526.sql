-- Allow all users (employee role) full access to media for any project,
-- matching the "User has full access" product spec. Admin keeps full read.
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