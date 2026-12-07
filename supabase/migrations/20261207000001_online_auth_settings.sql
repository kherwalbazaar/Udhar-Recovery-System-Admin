-- =============================================================================
-- Customer Login & Authentication Settings for Kherwal Bazaar Online
-- Shared across Udhar Recovery System Admin (Dashboard -> Online -> Settings)
-- and Kherwal Bazaar Online (Customer Storefront) with Supabase Realtime.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.online_auth_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  phone_otp_enabled BOOLEAN NOT NULL DEFAULT true,
  google_signin_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.online_auth_settings (id, phone_otp_enabled, google_signin_enabled)
VALUES ('default', true, true)
ON CONFLICT (id) DO NOTHING;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.online_auth_settings TO anon, authenticated;

ALTER TABLE public.online_auth_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access" ON public.online_auth_settings;
CREATE POLICY "Allow full access"
  ON public.online_auth_settings
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'online_auth_settings'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.online_auth_settings;
    END IF;
  END IF;
END $$;
