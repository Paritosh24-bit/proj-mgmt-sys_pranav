
-- 1. Add new columns
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS duration_weeks integer,
  ADD COLUMN IF NOT EXISTS weekly_plans jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 2. Auto-generate public_token for every project (existing + new)
UPDATE public.projects SET public_token = replace(gen_random_uuid()::text, '-', '') WHERE public_token IS NULL;

CREATE OR REPLACE FUNCTION public.ensure_project_public_token()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.public_token IS NULL OR NEW.public_token = '' THEN
    NEW.public_token := replace(gen_random_uuid()::text, '-', '');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS ensure_project_public_token_trg ON public.projects;
CREATE TRIGGER ensure_project_public_token_trg
  BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.ensure_project_public_token();

-- 3. Remove legacy client accounts (clients no longer log in)
UPDATE public.projects SET client_id = NULL WHERE client_id IS NOT NULL;

DO $$
DECLARE _uid uuid;
BEGIN
  FOR _uid IN SELECT user_id FROM public.user_roles WHERE role = 'client' LOOP
    DELETE FROM public.user_roles WHERE user_id = _uid;
    DELETE FROM public.profiles WHERE id = _uid;
    DELETE FROM auth.users WHERE id = _uid;
  END LOOP;
END$$;
