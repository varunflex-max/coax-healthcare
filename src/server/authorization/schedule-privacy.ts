import { hasClinicPermission, type ClinicRole } from "@/lib/auth/roles";

/**
 * Schedule leave reasons are HR-sensitive. Only owners/managers may read
 * reasons for other members' requests, and non-schedulers (for example
 * dentists) only receive their own requests.
 */
export function filterAndRedactScheduleRequests<
  T extends { dentist_membership_id: string; reason: string | null },
>(
  requests: readonly T[],
  ctx: { membershipId: string; roles: readonly ClinicRole[] },
): T[] {
  const canViewAllRequests = hasClinicPermission(ctx.roles, "schedule:manage");
  const canViewAllReasons = ctx.roles.some(
    (role) => role === "owner" || role === "manager",
  );
  return requests
    .filter(
      (request) =>
        canViewAllRequests ||
        request.dentist_membership_id === ctx.membershipId,
    )
    .map((request) => ({
      ...request,
      reason:
        canViewAllReasons ||
        request.dentist_membership_id === ctx.membershipId
          ? request.reason
          : null,
    }));
}
