-- =============================================================================
-- Admin Panel Login Users Table + Default Admin Credentials + Login RPCs
-- Default Admin ID: admin@kherwalbazaar.com (username: admin)
-- Default Password: 54557735 (stored as SHA-256 hash)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.admin_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  user_id UUID,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_admin_users_email_lower ON public.admin_users (lower(email));
CREATE INDEX IF NOT EXISTS idx_admin_users_username_lower ON public.admin_users (lower(username));

INSERT INTO public.admin_users (id, email, username, password_hash, role, is_active)
VALUES (
  'admin-default',
  'admin@kherwalbazaar.com',
  'admin',
  encode(sha256(convert_to('54557735', 'UTF8')), 'hex'),
  'admin',
  true
)
ON CONFLICT (email) DO UPDATE SET
  username = COALESCE(NULLIF(public.admin_users.username, ''), EXCLUDED.username),
  password_hash = COALESCE(NULLIF(public.admin_users.password_hash, ''), EXCLUDED.password_hash),
  role = 'admin',
  is_active = true,
  updated_at = now();

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_users FROM PUBLIC, anon;
GRANT SELECT ON public.admin_users TO authenticated;

DROP POLICY IF EXISTS "Admins can read their own admin user row" ON public.admin_users;
CREATE POLICY "Admins can read their own admin user row"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (
    role = 'admin'
    AND (
      user_id = auth.uid()
      OR (
        user_id IS NULL
        AND lower(email) = lower(auth.jwt() ->> 'email')
      )
    )
  );

CREATE OR REPLACE FUNCTION public.verify_admin_login(
  p_identifier TEXT,
  p_password TEXT
)
RETURNS TABLE (
  ok BOOLEAN,
  id TEXT,
  email TEXT,
  username TEXT,
  role TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  clean_identifier TEXT := lower(regexp_replace(coalesce(p_identifier, ''), '\s+', '', 'g'));
  clean_password TEXT := trim(coalesce(p_password, ''));
  hashed_input TEXT;
  matched RECORD;
BEGIN
  IF clean_identifier = '' OR clean_password = '' THEN
    RETURN QUERY SELECT false, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  hashed_input := encode(sha256(convert_to(clean_password, 'UTF8')), 'hex');

  SELECT a.id, a.email, a.username, a.role, a.password_hash
  INTO matched
  FROM public.admin_users a
  WHERE a.is_active = true
    AND a.role = 'admin'
    AND (
      lower(a.email) = clean_identifier
      OR lower(a.username) = clean_identifier
    )
  LIMIT 1;

  IF NOT FOUND OR matched.password_hash IS NULL OR matched.password_hash <> hashed_input THEN
    RETURN QUERY SELECT false, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  UPDATE public.admin_users
  SET last_login_at = now(),
      updated_at = now()
  WHERE public.admin_users.id = matched.id;

  RETURN QUERY SELECT true, matched.id, matched.email, matched.username, matched.role;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_admin_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_admin_login(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.change_admin_password(
  p_email TEXT,
  p_current_password TEXT,
  p_new_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  clean_email TEXT := lower(trim(coalesce(p_email, '')));
  clean_current TEXT := trim(coalesce(p_current_password, ''));
  clean_new TEXT := trim(coalesce(p_new_password, ''));
  current_hash TEXT;
  new_hash TEXT;
  updated_id TEXT;
BEGIN
  IF clean_email = '' OR clean_current = '' OR length(clean_new) < 6 THEN
    RETURN false;
  END IF;

  current_hash := encode(sha256(convert_to(clean_current, 'UTF8')), 'hex');
  new_hash := encode(sha256(convert_to(clean_new, 'UTF8')), 'hex');

  UPDATE public.admin_users
  SET password_hash = new_hash,
      updated_at = now()
  WHERE lower(email) = clean_email
    AND is_active = true
    AND role = 'admin'
    AND password_hash = current_hash
  RETURNING id INTO updated_id;

  RETURN updated_id IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.change_admin_password(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.change_admin_password(TEXT, TEXT, TEXT) TO anon, authenticated;
