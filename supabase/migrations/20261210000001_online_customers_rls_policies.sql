-- =============================================================================
-- Ensure explicit SELECT, INSERT, UPDATE, and DELETE RLS policies and grants
-- on public.online_customers so admin deletions persist across refreshes.
-- =============================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.online_customers TO anon, authenticated;

ALTER TABLE public.online_customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_select_policy" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_insert_policy" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_update_policy" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_delete_policy" ON public.online_customers;

CREATE POLICY "online_customers_select_policy"
  ON public.online_customers
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "online_customers_insert_policy"
  ON public.online_customers
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "online_customers_update_policy"
  ON public.online_customers
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "online_customers_delete_policy"
  ON public.online_customers
  FOR DELETE
  TO anon, authenticated
  USING (true);
