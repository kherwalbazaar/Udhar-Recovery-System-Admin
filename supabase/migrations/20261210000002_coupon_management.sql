-- =============================================================================
-- Online Coupon Management System + Atomic Redemption Tracking
-- Shared between Udhar Recovery System Admin (/online) & Kherwal Bazaar Online
-- =============================================================================

-- 1. Coupons Table (Single Source of Truth)
CREATE TABLE IF NOT EXISTS public.online_coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL DEFAULT 'PERCENT' CHECK (discount_type IN ('PERCENT', 'FLAT')),
  discount_value NUMERIC NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  min_order_amount NUMERIC NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount NUMERIC CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
  start_date TEXT,
  expiry_date TEXT,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit >= 1),
  per_customer_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_customer_limit >= 1),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_coupons_code_upper
  ON public.online_coupons (upper(code));
CREATE INDEX IF NOT EXISTS idx_online_coupons_active
  ON public.online_coupons (is_active, created_at DESC);

-- 2. Coupon Redemptions History Table
CREATE TABLE IF NOT EXISTS public.online_coupon_redemptions (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL REFERENCES public.online_coupons(id) ON DELETE CASCADE,
  coupon_code TEXT NOT NULL,
  order_id TEXT NOT NULL,
  customer_key TEXT NOT NULL DEFAULT '',
  customer_uid TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  discount_amount NUMERIC NOT NULL DEFAULT 0,
  order_total NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'APPLIED' CHECK (status IN ('APPLIED', 'CANCELLED')),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at TIMESTAMPTZ,
  UNIQUE (coupon_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_id
  ON public.online_coupon_redemptions (coupon_id, status, redeemed_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon_code
  ON public.online_coupon_redemptions (upper(coupon_code), status);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_order_id
  ON public.online_coupon_redemptions (order_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_customer_key
  ON public.online_coupon_redemptions (customer_key);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_customer_phone
  ON public.online_coupon_redemptions (customer_phone);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_customer_email
  ON public.online_coupon_redemptions (lower(customer_email));

-- 3. Backfill Coupons from payment_charge_settings.coupons (id = 'default')
DO $$
DECLARE
  v_coupons JSONB;
  v_elem JSONB;
  v_code TEXT;
  v_type TEXT;
  v_val NUMERIC;
  v_min NUMERIC;
  v_max NUMERIC;
  v_start TEXT;
  v_exp TEXT;
  v_limit INTEGER;
  v_per_limit INTEGER;
  v_desc TEXT;
  v_active BOOLEAN;
BEGIN
  SELECT coupons INTO v_coupons
  FROM public.payment_charge_settings
  WHERE id = 'default';

  IF v_coupons IS NOT NULL AND jsonb_typeof(v_coupons) = 'array' THEN
    FOR v_elem IN SELECT value FROM jsonb_array_elements(v_coupons)
    LOOP
      v_code := upper(trim(coalesce(v_elem->>'code', '')));
      IF v_code = '' THEN
        CONTINUE;
      END IF;

      v_type := CASE WHEN upper(coalesce(v_elem->>'type', '')) = 'FLAT' THEN 'FLAT' ELSE 'PERCENT' END;
      v_val := GREATEST(0, coalesce(NULLIF(v_elem->>'value', '')::NUMERIC, 0));
      v_min := GREATEST(0, coalesce(NULLIF(v_elem->>'minOrderAmount', '')::NUMERIC, 0));
      v_max := CASE
        WHEN coalesce(v_elem->>'maxDiscount', '') ~ '^[0-9]+(\.[0-9]+)?$'
          THEN GREATEST(0, (v_elem->>'maxDiscount')::NUMERIC)
        ELSE NULL
      END;
      v_start := NULLIF(trim(coalesce(v_elem->>'startDate', '')), '');
      v_exp := NULLIF(trim(coalesce(v_elem->>'expiresAt', '')), '');
      v_limit := CASE
        WHEN coalesce(v_elem->>'usageLimit', '') ~ '^[0-9]+$' AND (v_elem->>'usageLimit')::INTEGER >= 1
          THEN (v_elem->>'usageLimit')::INTEGER
        ELSE NULL
      END;
      v_per_limit := CASE
        WHEN coalesce(v_elem->>'perCustomerLimit', '') ~ '^[0-9]+$' AND (v_elem->>'perCustomerLimit')::INTEGER >= 1
          THEN (v_elem->>'perCustomerLimit')::INTEGER
        ELSE 1
      END;
      v_desc := coalesce(v_elem->>'description', '');
      v_active := coalesce((v_elem->>'active')::BOOLEAN, true);

      INSERT INTO public.online_coupons (
        id, code, discount_type, discount_value, min_order_amount, max_discount_amount,
        start_date, expiry_date, usage_limit, per_customer_limit, description, is_active
      )
      VALUES (
        coalesce(NULLIF(trim(coalesce(v_elem->>'id', '')), ''), 'CPN-' || regexp_replace(v_code, '[^A-Z0-9_-]', '', 'g')),
        v_code,
        v_type,
        v_val,
        v_min,
        CASE WHEN v_type = 'PERCENT' THEN v_max ELSE NULL END,
        v_start,
        v_exp,
        v_limit,
        v_per_limit,
        v_desc,
        v_active
      )
      ON CONFLICT (code) DO NOTHING;
    END LOOP;
  END IF;
END $$;

-- Backfill confirmed/active redemptions from existing orders
INSERT INTO public.online_coupon_redemptions (
  id,
  coupon_id,
  coupon_code,
  order_id,
  customer_key,
  customer_uid,
  customer_name,
  customer_phone,
  customer_email,
  discount_amount,
  order_total,
  status,
  redeemed_at
)
SELECT
  'RED-' || o.order_id || '-' || c.id,
  c.id,
  c.code,
  o.order_id,
  coalesce(
    nullif(j.oj->>'customer_key', ''),
    nullif(j.oj->'address_snapshot'->>'customerKey', ''),
    regexp_replace(coalesce(nullif(j.oj->>'customer_phone', ''), j.oj->'address_snapshot'->>'phone', ''), '\D', '', 'g')
  ),
  coalesce(nullif(j.oj->>'customer_uid', ''), j.oj->'address_snapshot'->>'uid', ''),
  coalesce(nullif(j.oj->>'customer_name', ''), j.oj->'address_snapshot'->>'name', ''),
  coalesce(nullif(j.oj->>'customer_phone', ''), j.oj->'address_snapshot'->>'phone', ''),
  coalesce(nullif(j.oj->>'customer_email', ''), j.oj->'address_snapshot'->>'email', ''),
  CASE
    WHEN (j.oj->>'coupon_discount_paise') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN round((j.oj->>'coupon_discount_paise')::NUMERIC / 100.0, 2)
    WHEN (j.oj->>'coupon_discount') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN round((j.oj->>'coupon_discount')::NUMERIC, 2)
    ELSE 0
  END,
  CASE
    WHEN (j.oj->>'final_total_paise') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN round((j.oj->>'final_total_paise')::NUMERIC / 100.0, 2)
    WHEN (j.oj->>'final_total') ~ '^-?[0-9]+(\.[0-9]+)?$'
      THEN round((j.oj->>'final_total')::NUMERIC, 2)
    ELSE 0
  END,
  'APPLIED',
  coalesce(o.created_at, now())
FROM public.orders o
CROSS JOIN LATERAL (SELECT to_jsonb(o) AS oj) j
JOIN public.online_coupons c ON upper(c.code) = upper(trim(coalesce(o.coupon_code, '')))
WHERE coalesce(trim(o.coupon_code), '') <> ''
  AND coalesce(o.order_status, '') IN ('CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED')
ON CONFLICT (coupon_id, order_id) DO NOTHING;

-- Sync used_count accurately from APPLIED redemptions
UPDATE public.online_coupons c
SET used_count = COALESCE((
  SELECT COUNT(*)::INTEGER
  FROM public.online_coupon_redemptions r
  WHERE r.coupon_id = c.id AND r.status = 'APPLIED'
), 0);

-- 4. Helper Functions
CREATE OR REPLACE FUNCTION public.is_verified_coupon_admin(p_admin_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  clean_email TEXT := lower(trim(coalesce(p_admin_email, '')));
BEGIN
  IF clean_email = '' THEN
    RETURN false;
  END IF;

  IF clean_email IN (
    'admin@kherwalbazaar.com',
    'admin@kherwalbazaar.in',
    'balakramtudu1993@gmail.com'
  ) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.admin_users a
    WHERE lower(trim(a.email)) = clean_email
      AND a.is_active = true
      AND a.role = 'admin'
  );
EXCEPTION WHEN undefined_table THEN
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_online_coupons_to_settings()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_json JSONB;
BEGIN
  SELECT COALESCE(
    jsonb_agg(
      jsonb_strip_nulls(
        jsonb_build_object(
          'id', c.id,
          'code', c.code,
          'type', c.discount_type,
          'value', c.discount_value,
          'minOrderAmount', c.min_order_amount,
          'maxDiscount', c.max_discount_amount,
          'startDate', c.start_date,
          'expiresAt', c.expiry_date,
          'usageLimit', c.usage_limit,
          'perCustomerLimit', c.per_customer_limit,
          'usedCount', c.used_count,
          'active', c.is_active,
          'description', c.description,
          'createdAt', c.created_at,
          'updatedAt', c.updated_at
        )
      )
      ORDER BY c.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_json
  FROM public.online_coupons c;

  UPDATE public.payment_charge_settings
  SET coupons = v_json,
      updated_at = now()
  WHERE id = 'default';
END;
$$;

SELECT public.sync_online_coupons_to_settings();

-- 5. Admin RPCs (Enforce Admin Verification)
CREATE OR REPLACE FUNCTION public.admin_upsert_online_coupon(
  p_admin_email TEXT,
  p_id TEXT DEFAULT NULL,
  p_code TEXT DEFAULT NULL,
  p_discount_type TEXT DEFAULT 'PERCENT',
  p_discount_value NUMERIC DEFAULT 0,
  p_min_order_amount NUMERIC DEFAULT 0,
  p_max_discount_amount NUMERIC DEFAULT NULL,
  p_start_date TEXT DEFAULT NULL,
  p_expiry_date TEXT DEFAULT NULL,
  p_usage_limit INTEGER DEFAULT NULL,
  p_per_customer_limit INTEGER DEFAULT 1,
  p_description TEXT DEFAULT '',
  p_is_active BOOLEAN DEFAULT true
)
RETURNS public.online_coupons
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_id TEXT := NULLIF(trim(coalesce(p_id, '')), '');
  v_type TEXT := CASE WHEN upper(trim(coalesce(p_discount_type, 'PERCENT'))) = 'FLAT' THEN 'FLAT' ELSE 'PERCENT' END;
  v_val NUMERIC := GREATEST(0, coalesce(p_discount_value, 0));
  v_min NUMERIC := GREATEST(0, coalesce(p_min_order_amount, 0));
  v_max NUMERIC := CASE
    WHEN v_type = 'PERCENT' AND p_max_discount_amount IS NOT NULL AND p_max_discount_amount > 0
      THEN p_max_discount_amount
    ELSE NULL
  END;
  v_start TEXT := NULLIF(trim(coalesce(p_start_date, '')), '');
  v_exp TEXT := NULLIF(trim(coalesce(p_expiry_date, '')), '');
  v_limit INTEGER := CASE WHEN p_usage_limit IS NOT NULL AND p_usage_limit >= 1 THEN p_usage_limit ELSE NULL END;
  v_per_limit INTEGER := GREATEST(1, coalesce(p_per_customer_limit, 1));
  v_desc TEXT := trim(coalesce(p_description, ''));
  v_active BOOLEAN := coalesce(p_is_active, true);
  v_existing public.online_coupons;
  v_saved public.online_coupons;
BEGIN
  IF NOT public.is_verified_coupon_admin(p_admin_email) THEN
    RAISE EXCEPTION 'Unauthorized: Admin authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' THEN
    RAISE EXCEPTION 'Coupon code is required.' USING ERRCODE = '22023';
  END IF;

  IF v_type = 'PERCENT' AND (v_val <= 0 OR v_val > 100) THEN
    RAISE EXCEPTION 'Percentage discount must be between 1 and 100.' USING ERRCODE = '22023';
  END IF;

  IF v_type = 'FLAT' AND v_val <= 0 THEN
    RAISE EXCEPTION 'Flat discount amount must be greater than 0.' USING ERRCODE = '22023';
  END IF;

  IF v_start IS NOT NULL AND v_exp IS NOT NULL AND left(v_start, 10) > left(v_exp, 10) THEN
    RAISE EXCEPTION 'Expiry date must be on or after the start date.' USING ERRCODE = '22023';
  END IF;

  IF v_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.online_coupons WHERE id = v_id;
  END IF;

  IF v_existing.id IS NULL THEN
    SELECT * INTO v_existing FROM public.online_coupons WHERE upper(code) = v_code;
  END IF;

  IF v_existing.id IS NOT NULL THEN
    -- Prevent renaming into another coupon's code
    IF EXISTS (
      SELECT 1 FROM public.online_coupons
      WHERE upper(code) = v_code AND id <> v_existing.id
    ) THEN
      RAISE EXCEPTION 'Coupon code "%" already exists.', v_code USING ERRCODE = '23505';
    END IF;

    UPDATE public.online_coupons
    SET code = v_code,
        discount_type = v_type,
        discount_value = v_val,
        min_order_amount = v_min,
        max_discount_amount = v_max,
        start_date = v_start,
        expiry_date = v_exp,
        usage_limit = v_limit,
        per_customer_limit = v_per_limit,
        description = v_desc,
        is_active = v_active,
        updated_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_saved;

    IF v_existing.code <> v_saved.code THEN
      UPDATE public.online_coupon_redemptions
      SET coupon_code = v_saved.code
      WHERE coupon_id = v_saved.id;
    END IF;
  ELSE
    v_id := coalesce(v_id, 'CPN-' || regexp_replace(v_code, '[^A-Z0-9_-]', '', 'g') || '-' || substr(md5(random()::TEXT || clock_timestamp()::TEXT), 1, 6));
    INSERT INTO public.online_coupons (
      id, code, discount_type, discount_value, min_order_amount, max_discount_amount,
      start_date, expiry_date, usage_limit, per_customer_limit, used_count,
      description, is_active, created_at, updated_at
    )
    VALUES (
      v_id, v_code, v_type, v_val, v_min, v_max,
      v_start, v_exp, v_limit, v_per_limit, 0,
      v_desc, v_active, now(), now()
    )
    RETURNING * INTO v_saved;
  END IF;

  PERFORM public.sync_online_coupons_to_settings();
  RETURN v_saved;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_online_coupon_active(
  p_admin_email TEXT,
  p_id TEXT,
  p_is_active BOOLEAN
)
RETURNS public.online_coupons
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_saved public.online_coupons;
BEGIN
  IF NOT public.is_verified_coupon_admin(p_admin_email) THEN
    RAISE EXCEPTION 'Unauthorized: Admin authentication required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.online_coupons
  SET is_active = coalesce(p_is_active, false),
      updated_at = now()
  WHERE id = p_id OR upper(code) = upper(trim(coalesce(p_id, '')))
  RETURNING * INTO v_saved;

  IF v_saved.id IS NULL THEN
    RAISE EXCEPTION 'Coupon not found.' USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.sync_online_coupons_to_settings();
  RETURN v_saved;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_online_coupon(
  p_admin_email TEXT,
  p_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted_id TEXT;
BEGIN
  IF NOT public.is_verified_coupon_admin(p_admin_email) THEN
    RAISE EXCEPTION 'Unauthorized: Admin authentication required.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.online_coupons
  WHERE id = p_id OR upper(code) = upper(trim(coalesce(p_id, '')))
  RETURNING id INTO v_deleted_id;

  IF v_deleted_id IS NULL THEN
    RETURN false;
  END IF;

  PERFORM public.sync_online_coupons_to_settings();
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_coupon_redemptions(
  p_admin_email TEXT,
  p_coupon_id TEXT DEFAULT NULL,
  p_coupon_code TEXT DEFAULT NULL
)
RETURNS TABLE (
  id TEXT,
  coupon_id TEXT,
  coupon_code TEXT,
  order_id TEXT,
  customer_key TEXT,
  customer_uid TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  customer_email TEXT,
  discount_amount NUMERIC,
  order_total NUMERIC,
  status TEXT,
  order_status TEXT,
  payment_status TEXT,
  redeemed_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.is_verified_coupon_admin(p_admin_email) THEN
    RAISE EXCEPTION 'Unauthorized: Admin authentication required.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.coupon_id,
    r.coupon_code,
    r.order_id,
    r.customer_key,
    r.customer_uid,
    coalesce(nullif(r.customer_name, ''), nullif(to_jsonb(o)->>'customer_name', ''), to_jsonb(o)->'address_snapshot'->>'name', '') AS customer_name,
    coalesce(nullif(r.customer_phone, ''), nullif(to_jsonb(o)->>'customer_phone', ''), to_jsonb(o)->'address_snapshot'->>'phone', '') AS customer_phone,
    coalesce(nullif(r.customer_email, ''), nullif(to_jsonb(o)->>'customer_email', ''), to_jsonb(o)->'address_snapshot'->>'email', '') AS customer_email,
    r.discount_amount,
    CASE
      WHEN r.order_total > 0 THEN r.order_total
      WHEN (to_jsonb(o)->>'final_total_paise') ~ '^-?[0-9]+(\.[0-9]+)?$'
        THEN round((to_jsonb(o)->>'final_total_paise')::NUMERIC / 100.0, 2)
      WHEN (to_jsonb(o)->>'final_total') ~ '^-?[0-9]+(\.[0-9]+)?$'
        THEN round((to_jsonb(o)->>'final_total')::NUMERIC, 2)
      ELSE 0
    END AS order_total,
    r.status,
    coalesce(o.order_status, '') AS order_status,
    coalesce(o.payment_status, '') AS payment_status,
    r.redeemed_at,
    r.released_at
  FROM public.online_coupon_redemptions r
  LEFT JOIN public.orders o ON o.order_id = r.order_id
  WHERE (p_coupon_id IS NULL OR p_coupon_id = '' OR r.coupon_id = p_coupon_id)
    AND (p_coupon_code IS NULL OR p_coupon_code = '' OR upper(r.coupon_code) = upper(p_coupon_code))
  ORDER BY r.redeemed_at DESC;
END;
$$;

-- 6. Customer Scoped Redemption Query RPC
CREATE OR REPLACE FUNCTION public.get_customer_coupon_redemptions(
  p_customer_key TEXT DEFAULT '',
  p_customer_uid TEXT DEFAULT '',
  p_customer_phone TEXT DEFAULT '',
  p_customer_email TEXT DEFAULT ''
)
RETURNS TABLE (
  coupon_id TEXT,
  coupon_code TEXT,
  order_id TEXT,
  discount_amount NUMERIC,
  order_total NUMERIC,
  redeemed_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_key TEXT := trim(coalesce(p_customer_key, ''));
  v_uid TEXT := trim(coalesce(p_customer_uid, ''));
  v_phone10 TEXT := right(regexp_replace(coalesce(p_customer_phone, ''), '\D', '', 'g'), 10);
  v_email TEXT := lower(trim(coalesce(p_customer_email, '')));
BEGIN
  IF v_key = '' AND v_uid = '' AND v_phone10 = '' AND v_email = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    r.coupon_id,
    r.coupon_code,
    r.order_id,
    r.discount_amount,
    r.order_total,
    r.redeemed_at
  FROM public.online_coupon_redemptions r
  WHERE r.status = 'APPLIED'
    AND (
      (v_key <> '' AND r.customer_key = v_key)
      OR (v_uid <> '' AND r.customer_uid = v_uid)
      OR (v_phone10 <> '' AND (
        right(regexp_replace(r.customer_phone, '\D', '', 'g'), 10) = v_phone10
        OR r.customer_key = v_phone10
      ))
      OR (v_email <> '' AND lower(trim(r.customer_email)) = v_email)
    )
  ORDER BY r.redeemed_at DESC;
END;
$$;

-- 7. Atomic Checkout Coupon Redemption & Release RPCs
CREATE OR REPLACE FUNCTION public.redeem_online_coupon_atomic(
  p_coupon_code TEXT,
  p_order_id TEXT,
  p_customer_key TEXT DEFAULT '',
  p_customer_uid TEXT DEFAULT '',
  p_customer_name TEXT DEFAULT '',
  p_customer_phone TEXT DEFAULT '',
  p_customer_email TEXT DEFAULT '',
  p_subtotal_amount NUMERIC DEFAULT 0,
  p_discount_amount NUMERIC DEFAULT 0,
  p_order_total NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code TEXT := upper(trim(coalesce(p_coupon_code, '')));
  v_order_id TEXT := trim(coalesce(p_order_id, ''));
  v_key TEXT := trim(coalesce(p_customer_key, ''));
  v_uid TEXT := trim(coalesce(p_customer_uid, ''));
  v_phone10 TEXT := right(regexp_replace(coalesce(p_customer_phone, ''), '\D', '', 'g'), 10);
  v_email TEXT := lower(trim(coalesce(p_customer_email, '')));
  v_coupon public.online_coupons;
  v_existing public.online_coupon_redemptions;
  v_today_ist DATE := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_customer_used INTEGER := 0;
BEGIN
  IF v_code = '' OR v_order_id = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Coupon code and order ID are required.');
  END IF;

  -- Lock coupon row to serialize concurrent redemptions cleanly
  SELECT * INTO v_coupon
  FROM public.online_coupons
  WHERE upper(code) = v_code
  FOR UPDATE;

  IF v_coupon.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" was not found.', v_code));
  END IF;

  -- Idempotency for this order
  SELECT * INTO v_existing
  FROM public.online_coupon_redemptions
  WHERE coupon_id = v_coupon.id AND order_id = v_order_id;

  IF v_existing.id IS NOT NULL AND v_existing.status = 'APPLIED' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'idempotent', true,
      'couponId', v_coupon.id,
      'couponCode', v_coupon.code,
      'usedCount', v_coupon.used_count
    );
  END IF;

  IF NOT v_coupon.is_active THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" is currently inactive.', v_coupon.code));
  END IF;

  IF v_coupon.start_date IS NOT NULL AND trim(v_coupon.start_date) <> '' THEN
    IF v_coupon.start_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
      IF v_coupon.start_date::DATE > v_today_ist THEN
        RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" starts on %s.', v_coupon.code, v_coupon.start_date));
      END IF;
    ELSIF v_coupon.start_date::TIMESTAMPTZ > now() THEN
      RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" is not active yet.', v_coupon.code));
    END IF;
  END IF;

  IF v_coupon.expiry_date IS NOT NULL AND trim(v_coupon.expiry_date) <> '' THEN
    IF v_coupon.expiry_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
      IF v_coupon.expiry_date::DATE < v_today_ist THEN
        RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" expired on %s.', v_coupon.code, v_coupon.expiry_date));
      END IF;
    ELSIF v_coupon.expiry_date::TIMESTAMPTZ <= now() THEN
      RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" has expired.', v_coupon.code));
    END IF;
  END IF;

  IF p_subtotal_amount < coalesce(v_coupon.min_order_amount, 0) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('Minimum order amount of ₹%s required for %s.', v_coupon.min_order_amount, v_coupon.code)
    );
  END IF;

  IF v_coupon.usage_limit IS NOT NULL AND v_coupon.used_count >= v_coupon.usage_limit THEN
    RETURN jsonb_build_object('ok', false, 'error', format('Coupon "%s" usage limit has been reached.', v_coupon.code));
  END IF;

  -- Enforce per-customer limit across customer identifiers
  IF v_key <> '' OR v_uid <> '' OR v_phone10 <> '' OR v_email <> '' THEN
    SELECT COUNT(*)::INTEGER INTO v_customer_used
    FROM public.online_coupon_redemptions r
    WHERE r.coupon_id = v_coupon.id
      AND r.status = 'APPLIED'
      AND r.order_id <> v_order_id
      AND (
        (v_key <> '' AND r.customer_key = v_key)
        OR (v_uid <> '' AND r.customer_uid = v_uid)
        OR (v_phone10 <> '' AND (
          right(regexp_replace(r.customer_phone, '\D', '', 'g'), 10) = v_phone10
          OR r.customer_key = v_phone10
        ))
        OR (v_email <> '' AND lower(trim(r.customer_email)) = v_email)
      );

    IF v_customer_used >= coalesce(v_coupon.per_customer_limit, 1) THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', format('You have already reached the per-customer limit (%s) for %s.', v_coupon.per_customer_limit, v_coupon.code)
      );
    END IF;
  END IF;

  INSERT INTO public.online_coupon_redemptions (
    id, coupon_id, coupon_code, order_id, customer_key, customer_uid,
    customer_name, customer_phone, customer_email, discount_amount, order_total,
    status, redeemed_at, released_at
  )
  VALUES (
    'RED-' || v_order_id || '-' || v_coupon.id,
    v_coupon.id,
    v_coupon.code,
    v_order_id,
    coalesce(nullif(v_key, ''), v_phone10, v_uid, v_email),
    v_uid,
    trim(coalesce(p_customer_name, '')),
    coalesce(nullif(v_phone10, ''), trim(coalesce(p_customer_phone, ''))),
    v_email,
    GREATEST(0, coalesce(p_discount_amount, 0)),
    GREATEST(0, coalesce(p_order_total, 0)),
    'APPLIED',
    now(),
    NULL
  )
  ON CONFLICT (coupon_id, order_id) DO UPDATE SET
    coupon_code = EXCLUDED.coupon_code,
    customer_key = EXCLUDED.customer_key,
    customer_uid = EXCLUDED.customer_uid,
    customer_name = EXCLUDED.customer_name,
    customer_phone = EXCLUDED.customer_phone,
    customer_email = EXCLUDED.customer_email,
    discount_amount = EXCLUDED.discount_amount,
    order_total = EXCLUDED.order_total,
    status = 'APPLIED',
    redeemed_at = now(),
    released_at = NULL;

  UPDATE public.online_coupons
  SET used_count = COALESCE((
        SELECT COUNT(*)::INTEGER
        FROM public.online_coupon_redemptions r
        WHERE r.coupon_id = v_coupon.id AND r.status = 'APPLIED'
      ), 0),
      updated_at = now()
  WHERE id = v_coupon.id
  RETURNING * INTO v_coupon;

  PERFORM public.sync_online_coupons_to_settings();

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent', false,
    'couponId', v_coupon.id,
    'couponCode', v_coupon.code,
    'usedCount', v_coupon.used_count
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.release_online_coupon_redemption(
  p_order_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id TEXT := trim(coalesce(p_order_id, ''));
  v_coupon_id TEXT;
BEGIN
  IF v_order_id = '' THEN
    RETURN false;
  END IF;

  UPDATE public.online_coupon_redemptions
  SET status = 'CANCELLED',
      released_at = now()
  WHERE order_id = v_order_id
    AND status = 'APPLIED'
  RETURNING coupon_id INTO v_coupon_id;

  IF v_coupon_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.online_coupons
  SET used_count = COALESCE((
        SELECT COUNT(*)::INTEGER
        FROM public.online_coupon_redemptions r
        WHERE r.coupon_id = v_coupon_id AND r.status = 'APPLIED'
      ), 0),
      updated_at = now()
  WHERE id = v_coupon_id;

  PERFORM public.sync_online_coupons_to_settings();
  RETURN true;
END;
$$;

-- 8. Row Level Security & Function Grants
REVOKE ALL ON public.online_coupons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.online_coupons TO anon, authenticated;

ALTER TABLE public.online_coupons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "online_coupons_public_select" ON public.online_coupons;
CREATE POLICY "online_coupons_public_select"
  ON public.online_coupons
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE ALL ON public.online_coupon_redemptions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.online_coupon_redemptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.is_verified_coupon_admin(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sync_online_coupons_to_settings() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_upsert_online_coupon(TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_online_coupon_active(TEXT, TEXT, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_delete_online_coupon(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_get_coupon_redemptions(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_customer_coupon_redemptions(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_online_coupon_atomic(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_online_coupon_redemption(TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.admin_upsert_online_coupon(TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_online_coupon_active(TEXT, TEXT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_online_coupon(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_coupon_redemptions(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_customer_coupon_redemptions(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_online_coupon_atomic(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_online_coupon_redemption(TEXT) TO anon, authenticated;

-- 9. Realtime Publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.online_coupons;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
