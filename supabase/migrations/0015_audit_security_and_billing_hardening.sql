-- ============================================================================
-- COAX V1 — Migration 0015: Audit Security, RLS & Rate-Limit Hardening
-- ============================================================================
-- Forward migration complementing 0014 (which already preserved payment:%
-- markers and revoked direct client inserts into clinic_activity_logs).
-- Addresses B-26, B-32, and L-4. Safe to run idempotently on top of 0001–0014.

-- 1. B-32: Require clinics.status = 'active' and tighten search_path in
--    auth_has_clinic_role; tighten search_path in auth_is_platform_admin.
CREATE OR REPLACE FUNCTION public.auth_has_clinic_role(
  target_clinic_id UUID,
  allowed_roles public.clinic_role[]
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clinic_memberships cm
    JOIN public.clinics c ON c.id = cm.clinic_id
    WHERE cm.clinic_id = target_clinic_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
      AND c.status = 'active'
      AND c.deleted_at IS NULL
      AND cm.roles && allowed_roles
  );
$$;

CREATE OR REPLACE FUNCTION public.auth_is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_platform_admin = TRUE
  );
$$;

-- 2. B-26: Fix self-referencing cm.clinic_id = clinic_id bug in
--    leave_requests_dentist_insert so clinic_id binds to schedule_change_requests.
DROP POLICY IF EXISTS leave_requests_dentist_insert ON public.schedule_change_requests;

CREATE POLICY leave_requests_dentist_insert ON public.schedule_change_requests
  FOR INSERT WITH CHECK (
    public.auth_has_clinic_role(clinic_id, ARRAY['owner','manager']::public.clinic_role[])
    OR (
      public.auth_has_clinic_role(clinic_id, ARRAY['dentist']::public.clinic_role[])
      AND status = 'pending'
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
      AND EXISTS (
        SELECT 1 FROM public.clinic_memberships cm
        WHERE cm.id = dentist_membership_id
          AND cm.clinic_id = schedule_change_requests.clinic_id
          AND cm.user_id = auth.uid()
          AND cm.status = 'active'
      )
    )
  );

-- 3. L-4: TTL cleanup RPC for public.rate_limits (service_role only).
CREATE OR REPLACE FUNCTION public.cleanup_rate_limits()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.rate_limits
  WHERE window_start < now() - interval '1 day';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_rate_limits() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_rate_limits() TO service_role;
