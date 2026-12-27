-- ============================================================================
-- COAX V1 — Migration 0016: Atomic Billing Fulfillment & Paid-Order Reconciliation
-- ============================================================================
-- 1. Adds public.payments.applied so paid orders that could not be applied
--    (duplicate / superseded / mismatched upgrade orders) are still recorded
--    for finance reconciliation and refunds.
-- 2. Adds two service_role-only SECURITY DEFINER RPCs that atomically:
--    - claim the payment redemption marker (`payment:<payment_id>`) and verify
--      no durable payment receipt already exists,
--    - serialize subscription updates with row-level locks,
--    - extend paid periods with UTC end-of-month clamping,
--    - reactivate locked clinics,
--    - write the public.payments receipt.
--    Any exception rolls back the entire transaction (including the marker),
--    so a transient failure leaves the paid payment retryable.
-- Safe to run idempotently on top of 0001–0015.

-- ----------------------------------------------------------------------------
-- 1. Reconciliation column on public.payments
-- ----------------------------------------------------------------------------
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS applied BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN public.payments.applied IS
  'true when the paid order granted its entitlement; false when the paid order was recorded for reconciliation/refund without granting entitlement (duplicate or superseded order).';

-- Preserve existing RLS/policies and owner SELECT access: only client writes
-- are revoked. Authenticated owners keep SELECT through payments_owner_select.
REVOKE INSERT, UPDATE, DELETE ON public.payments FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Atomic subscription/renewal fulfillment
-- ----------------------------------------------------------------------------
-- Contract:
--   p_plan_type IN ('monthly', 'six_month')
--   p_clinic_limit BETWEEN 1 AND 5
--   p_amount_cents >= 0
-- Returns:
--   { "status": "applied", "subscription": { id, plan_type, clinic_limit,
--     status, current_period_end } }
--   { "status": "already_redeemed", "subscription": null }
-- Service_role only: clients must never call this RPC directly.
CREATE OR REPLACE FUNCTION public.fulfill_subscription_payment(
  p_owner_user_id uuid,
  p_plan_type text,
  p_clinic_limit integer,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_cents integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_plan_type public.plan_type;
  v_months integer;
  v_now timestamptz;
  v_sub public.subscriptions%ROWTYPE;
  v_anchor timestamptz;
  v_anchor_utc timestamp;
  v_target_first timestamp;
  v_last_day integer;
  v_target_day integer;
  v_period_end timestamptz;
BEGIN
  IF p_plan_type IS NULL OR p_plan_type NOT IN ('monthly', 'six_month') THEN
    RAISE EXCEPTION 'Invalid plan type: %', p_plan_type
      USING ERRCODE = '22023';
  END IF;
  IF p_clinic_limit IS NULL OR p_clinic_limit < 1 OR p_clinic_limit > 5 THEN
    RAISE EXCEPTION 'Invalid clinic limit: %', p_clinic_limit
      USING ERRCODE = '22023';
  END IF;
  IF p_amount_cents IS NULL OR p_amount_cents < 0 THEN
    RAISE EXCEPTION 'Invalid amount cents: %', p_amount_cents
      USING ERRCODE = '22023';
  END IF;
  IF p_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Owner user id is required.'
      USING ERRCODE = '22023';
  END IF;
  IF p_razorpay_order_id IS NULL OR btrim(p_razorpay_order_id) = '' THEN
    RAISE EXCEPTION 'Razorpay order id is required.'
      USING ERRCODE = '22023';
  END IF;
  IF p_razorpay_payment_id IS NULL OR btrim(p_razorpay_payment_id) = '' THEN
    RAISE EXCEPTION 'Razorpay payment id is required.'
      USING ERRCODE = '22023';
  END IF;

  v_plan_type := p_plan_type::public.plan_type;
  v_months := CASE WHEN p_plan_type = 'six_month' THEN 6 ELSE 1 END;
  v_now := now();

  -- Defense in depth for markers deleted by retention cleanup: a durable
  -- payment receipt in public.payments also proves redemption.
  IF EXISTS (
    SELECT 1
    FROM public.payments
    WHERE razorpay_payment_id = p_razorpay_payment_id
  ) THEN
    RETURN jsonb_build_object(
      'status', 'already_redeemed',
      'subscription', NULL
    );
  END IF;

  -- Atomic idempotency claim. The webhook_events primary key serializes
  -- concurrent redemptions of the same payment; a conflicting concurrent
  -- transaction blocks until this one commits/rolls back, so only one
  -- transaction can apply entitlements for a given payment id.
  BEGIN
    INSERT INTO public.webhook_events (id, event_type)
    VALUES ('payment:' || p_razorpay_payment_id, 'payment.verified');
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'status', 'already_redeemed',
      'subscription', NULL
    );
  END;

  -- Serialize all paid orders for the same owner. Lock the existing row
  -- FOR UPDATE; if no row exists yet, insert carefully under the unique
  -- owner constraint and then lock the winning row.
  SELECT *
  INTO v_sub
  FROM public.subscriptions
  WHERE owner_user_id = p_owner_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.subscriptions (
      owner_user_id,
      plan_type,
      clinic_limit,
      status
    )
    VALUES (
      p_owner_user_id,
      v_plan_type,
      p_clinic_limit,
      'trialing'
    )
    ON CONFLICT (owner_user_id) DO NOTHING;

    SELECT *
    INTO v_sub
    FROM public.subscriptions
    WHERE owner_user_id = p_owner_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Unable to lock or create subscription for owner %.',
        p_owner_user_id
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- Anchor early renewals to the remaining active period end so owners never
  -- forfeit already-paid days.
  IF v_sub.status = 'active'
     AND v_sub.current_period_end IS NOT NULL
     AND v_sub.current_period_end > v_now THEN
    v_anchor := v_sub.current_period_end;
  ELSE
    v_anchor := v_now;
  END IF;

  -- Add months in UTC with end-of-month clamping (Jan 31 + 1 month -> Feb 28).
  v_anchor_utc := v_anchor AT TIME ZONE 'UTC';
  v_target_first := date_trunc('month', v_anchor_utc)
    + make_interval(months => v_months);
  v_last_day := EXTRACT(
    DAY FROM (v_target_first + INTERVAL '1 month' - INTERVAL '1 day')
  )::integer;
  v_target_day := LEAST(EXTRACT(DAY FROM v_anchor_utc)::integer, v_last_day);
  v_period_end := (
    v_target_first
    + make_interval(days => v_target_day - 1)
    + (v_anchor_utc - date_trunc('day', v_anchor_utc))
  ) AT TIME ZONE 'UTC';

  UPDATE public.subscriptions
  SET plan_type = v_plan_type,
      clinic_limit = p_clinic_limit,
      pending_clinic_limit = NULL,
      status = 'active',
      cancel_at_period_end = false,
      current_period_start = v_now,
      current_period_end = v_period_end
  WHERE id = v_sub.id
  RETURNING * INTO v_sub;

  -- Reactivate clinics locked while the subscription was expired/past due.
  UPDATE public.clinics
  SET status = 'active'
  WHERE subscription_id = v_sub.id
    AND status = 'locked';

  INSERT INTO public.payments (
    subscription_id,
    owner_user_id,
    razorpay_order_id,
    razorpay_payment_id,
    amount_cents,
    currency,
    plan_type,
    clinic_limit,
    kind,
    status,
    applied
  )
  VALUES (
    v_sub.id,
    p_owner_user_id,
    p_razorpay_order_id,
    p_razorpay_payment_id,
    p_amount_cents,
    'USD',
    p_plan_type,
    p_clinic_limit,
    'subscription',
    'paid',
    true
  );

  RETURN jsonb_build_object(
    'status', 'applied',
    'subscription', jsonb_build_object(
      'id', v_sub.id,
      'plan_type', v_sub.plan_type,
      'clinic_limit', v_sub.clinic_limit,
      'status', v_sub.status,
      'current_period_end', v_sub.current_period_end
    )
  );
END;
$$;

COMMENT ON FUNCTION public.fulfill_subscription_payment(uuid, text, integer, text, text, integer) IS
  'Atomically redeems a paid subscription/renewal order: claims payment:<id>, locks the owner subscription, extends the paid period in UTC, reactivates locked clinics, and writes public.payments. Service_role only.';

REVOKE ALL ON FUNCTION public.fulfill_subscription_payment(uuid, text, integer, text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_subscription_payment(uuid, text, integer, text, text, integer)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Atomic mid-cycle tier upgrade fulfillment
-- ----------------------------------------------------------------------------
-- Contract:
--   p_requested_clinic_limit BETWEEN 2 AND 5
--   p_amount_cents >= 0
-- Returns:
--   { "status": "applied", "subscription": { ... } }
--   { "status": "already_redeemed", "reason": "payment_already_redeemed",
--     "subscription": null }
--   { "status": "unapplied", "reason": "upgrade_already_applied" |
--     "pending_limit_mismatch", "subscription": { ... } }
-- On "unapplied", the paid order is still inserted into public.payments with
-- applied=false for finance reconciliation/refund, but no entitlement changes.
-- Service_role only: clients must never call this RPC directly.
CREATE OR REPLACE FUNCTION public.fulfill_upgrade_payment(
  p_subscription_id uuid,
  p_owner_user_id uuid,
  p_requested_clinic_limit integer,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_cents integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
  v_reason text;
BEGIN
  IF p_requested_clinic_limit IS NULL
     OR p_requested_clinic_limit < 2
     OR p_requested_clinic_limit > 5 THEN
    RAISE EXCEPTION 'Invalid requested clinic limit: %', p_requested_clinic_limit
      USING ERRCODE = '22023';
  END IF;
  IF p_amount_cents IS NULL OR p_amount_cents < 0 THEN
    RAISE EXCEPTION 'Invalid amount cents: %', p_amount_cents
      USING ERRCODE = '22023';
  END IF;
  IF p_subscription_id IS NULL OR p_owner_user_id IS NULL THEN
    RAISE EXCEPTION 'Subscription id and owner user id are required.'
      USING ERRCODE = '22023';
  END IF;
  IF p_razorpay_order_id IS NULL OR btrim(p_razorpay_order_id) = '' THEN
    RAISE EXCEPTION 'Razorpay order id is required.'
      USING ERRCODE = '22023';
  END IF;
  IF p_razorpay_payment_id IS NULL OR btrim(p_razorpay_payment_id) = '' THEN
    RAISE EXCEPTION 'Razorpay payment id is required.'
      USING ERRCODE = '22023';
  END IF;

  -- Defense in depth: durable payment receipt proves redemption even if the
  -- webhook_events marker was removed by retention cleanup.
  IF EXISTS (
    SELECT 1
    FROM public.payments
    WHERE razorpay_payment_id = p_razorpay_payment_id
  ) THEN
    RETURN jsonb_build_object(
      'status', 'already_redeemed',
      'reason', 'payment_already_redeemed',
      'subscription', NULL
    );
  END IF;

  -- Atomic idempotency claim (same pattern as subscription fulfillment).
  BEGIN
    INSERT INTO public.webhook_events (id, event_type)
    VALUES ('payment:' || p_razorpay_payment_id, 'payment.verified');
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'status', 'already_redeemed',
      'reason', 'payment_already_redeemed',
      'subscription', NULL
    );
  END;

  -- Lock the subscription row by id + owner. Caller prevalidates ownership;
  -- a missing/mismatched row raises and rolls back the marker above.
  SELECT *
  INTO v_sub
  FROM public.subscriptions
  WHERE id = p_subscription_id
    AND owner_user_id = p_owner_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription % not found for owner %.',
      p_subscription_id, p_owner_user_id
      USING ERRCODE = 'P0001';
  END IF;

  IF v_sub.pending_clinic_limit IS NOT DISTINCT FROM p_requested_clinic_limit THEN
    UPDATE public.subscriptions
    SET clinic_limit = p_requested_clinic_limit,
        pending_clinic_limit = NULL,
        status = 'active'
    WHERE id = v_sub.id
    RETURNING * INTO v_sub;

    UPDATE public.clinics
    SET status = 'active'
    WHERE subscription_id = v_sub.id
      AND status = 'locked';

    INSERT INTO public.payments (
      subscription_id,
      owner_user_id,
      razorpay_order_id,
      razorpay_payment_id,
      amount_cents,
      currency,
      plan_type,
      clinic_limit,
      kind,
      status,
      applied
    )
    VALUES (
      v_sub.id,
      p_owner_user_id,
      p_razorpay_order_id,
      p_razorpay_payment_id,
      p_amount_cents,
      'USD',
      v_sub.plan_type::text,
      p_requested_clinic_limit,
      'upgrade',
      'paid',
      true
    );

    RETURN jsonb_build_object(
      'status', 'applied',
      'subscription', jsonb_build_object(
        'id', v_sub.id,
        'plan_type', v_sub.plan_type,
        'clinic_limit', v_sub.clinic_limit,
        'status', v_sub.status,
        'current_period_end', v_sub.current_period_end
      )
    );
  END IF;

  -- Pending tier does not match (or was already cleared): record the paid
  -- order for reconciliation/refund without granting entitlement.
  IF v_sub.pending_clinic_limit IS NULL
     AND v_sub.clinic_limit >= p_requested_clinic_limit THEN
    v_reason := 'upgrade_already_applied';
  ELSE
    v_reason := 'pending_limit_mismatch';
  END IF;

  INSERT INTO public.payments (
    subscription_id,
    owner_user_id,
    razorpay_order_id,
    razorpay_payment_id,
    amount_cents,
    currency,
    plan_type,
    clinic_limit,
    kind,
    status,
    applied
  )
  VALUES (
    v_sub.id,
    p_owner_user_id,
    p_razorpay_order_id,
    p_razorpay_payment_id,
    p_amount_cents,
    'USD',
    v_sub.plan_type::text,
    p_requested_clinic_limit,
    'upgrade',
    'paid',
    false
  );

  RETURN jsonb_build_object(
    'status', 'unapplied',
    'reason', v_reason,
    'subscription', jsonb_build_object(
      'id', v_sub.id,
      'plan_type', v_sub.plan_type,
      'clinic_limit', v_sub.clinic_limit,
      'status', v_sub.status,
      'current_period_end', v_sub.current_period_end
    )
  );
END;
$$;

COMMENT ON FUNCTION public.fulfill_upgrade_payment(uuid, uuid, integer, text, text, integer) IS
  'Atomically redeems a paid mid-cycle upgrade order: claims payment:<id>, locks the subscription, applies the pending tier when it matches, or records the paid order with applied=false for reconciliation. Service_role only.';

REVOKE ALL ON FUNCTION public.fulfill_upgrade_payment(uuid, uuid, integer, text, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_upgrade_payment(uuid, uuid, integer, text, text, integer)
  TO service_role;
