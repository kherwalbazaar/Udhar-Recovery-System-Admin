-- =============================================================================
-- Online Store Social Media & App Links (shared across Admin & Customer apps)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.online_social_links (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL DEFAULT 'custom',
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  icon_type TEXT NOT NULL DEFAULT 'preset' CHECK (icon_type IN ('preset', 'image')),
  icon_url TEXT NOT NULL DEFAULT '',
  tooltip TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'all' CHECK (visibility IN ('all', 'website', 'apk')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_social_links_sort_order
  ON public.online_social_links (sort_order ASC);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.online_social_links TO anon, authenticated;

ALTER TABLE public.online_social_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access" ON public.online_social_links;
CREATE POLICY "Allow full access"
  ON public.online_social_links
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

INSERT INTO public.online_social_links (
  id, platform, name, url, icon_type, icon_url, tooltip, visibility, is_active, sort_order
)
VALUES
  (
    'social-whatsapp-default',
    'whatsapp',
    'WhatsApp',
    'https://wa.me/919583252256?text=Hello%20KHERWAL%20BAZAAR%2C%20I%20need%20assistance.',
    'preset',
    '',
    'Chat with us on WhatsApp',
    'all',
    true,
    0
  ),
  (
    'social-website-default',
    'website',
    'Website',
    'https://kherwalbazaar.in',
    'preset',
    '',
    'Open Kherwal Bazaar Website',
    'all',
    true,
    1
  ),
  (
    'social-playstore-default',
    'playstore',
    'Google Play',
    'https://play.google.com/store/apps/details?id=com.kherwalbazaar.app',
    'preset',
    '',
    'Get Kherwal Bazaar on Google Play',
    'all',
    true,
    2
  ),
  (
    'social-youtube-default',
    'youtube',
    'YouTube',
    'https://www.youtube.com/@kherwalbazaar',
    'preset',
    '',
    'Visit our official YouTube channel',
    'all',
    true,
    3
  ),
  (
    'social-instagram-default',
    'instagram',
    'Instagram',
    'https://www.instagram.com/kherwalbazaar/',
    'preset',
    '',
    'Follow us on Instagram',
    'all',
    true,
    4
  ),
  (
    'social-facebook-default',
    'facebook',
    'Facebook',
    'https://www.facebook.com/kherwalbazaar/',
    'preset',
    '',
    'Follow us on Facebook',
    'all',
    true,
    5
  )
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'online_social_links'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.online_social_links;
    END IF;
  END IF;
END $$;
