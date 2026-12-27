-- ============================================================================
-- COAX V1 — Migration 0014: Audit Log Write Hardening & Payment Marker Retention
-- ============================================================================
-- 1. Clinic members must not be able to INSERT forged rows into
--    clinic_activity_logs via PostgREST. All application writes already go
--    through the server-side service-role audit helper (`recordClinicAuditEvent`).
--    The table stays append-only for clients: reads remain role-scoped, and
--    UPDATE/DELETE are already blocked by triggers and privilege revokes.
-- 2. cleanup_webhook_events() must never delete `payment:<paymentId>`
--    redemption markers. Those markers share webhook_events with webhook
--    delivery ids, but deleting them after 90 days would allow a valid paid
--    Razorpay order to be replayed for a free renewal.

DROP POLICY IF EXISTS activity_logs_staff_insert ON public.clinic_activity_logs;

REVOKE INSERT, UPDATE, DELETE ON public.clinic_activity_logs FROM anon, authenticated;
GRANT SELECT ON public.clinic_activity_logs TO authenticated;

CREATE OR REPLACE FUNCTION public.cleanup_webhook_events()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.webhook_events
  WHERE created_at < now() - interval '90 days'
    AND id NOT LIKE 'payment:%';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_webhook_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_webhook_events() TO service_role;
