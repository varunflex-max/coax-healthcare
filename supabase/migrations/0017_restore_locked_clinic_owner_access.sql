-- ============================================================================
-- COAX V1 — Migration 0017: Restore Owner Access to Locked/Suspended Clinics
-- ============================================================================
-- Migration 0015 tightened public.auth_has_clinic_role to require
-- c.status = 'active', which made locked/suspended clinics invisible to every
-- user-scoped RLS read. That broke legitimate owner flows during the 30-day
-- post-expiry/cancellation export window:
--   - owner clinic data export (/api/clinics/[clinicId]/export),
--   - listUserClinics() and registerOwnerClinic() clinic-limit counts,
--   - resolveClinicAdminPageContext() locked screen and billing context.
--
-- This migration restores access for the clinic's own owner only
-- (c.owner_user_id = auth.uid()) while keeping locked/suspended clinics hidden
-- from ordinary staff. Cross-tenant isolation is unchanged: callers still need
-- an ACTIVE membership in the target clinic and a role overlap with
-- allowed_roles, and soft-deleted clinics (deleted_at IS NOT NULL) remain
-- invisible to everyone.
-- Safe to run idempotently on top of 0001–0016.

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
      AND c.deleted_at IS NULL
      -- Owner exception: only the clinic's own owner may still see a
      -- locked/suspended clinic (export window + billing management). Staff
      -- (manager, receptionist, dentist, etc.) remain limited to active clinics.
      AND (c.status = 'active' OR c.owner_user_id = auth.uid())
      AND cm.roles && allowed_roles
  );
$$;

-- Re-apply the explicit helper grants from 0010 (mirror the existing policy so
-- the function is callable under the caller's role for RLS evaluation and never
-- relies on the implicit PUBLIC execute default).
REVOKE ALL ON FUNCTION public.auth_has_clinic_role(UUID, public.clinic_role[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_has_clinic_role(UUID, public.clinic_role[])
  TO anon, authenticated, service_role;
