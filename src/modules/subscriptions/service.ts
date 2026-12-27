import { z } from "zod";
import {
  createRazorpayOrder,
  fetchRazorpayOrder,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay/client";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { getPlanPriceUsd, MAX_CLINICS_PER_ACCOUNT } from "@/modules/contracts";
import { requireVerifiedUser } from "@/server/auth/session";
import { AppError } from "@/server/errors/app-error";
import { checkRateLimit } from "@/server/rate-limit/limiter";

export type PlanType = "trial" | "monthly" | "six_month";

/**
 * Authoritative COAX V1 USD subscription pricing calculator.
 * Preserves approved pricing exactly.
 */
export function getSubscriptionPriceUsd(
  planType: PlanType,
  clinicCount: number,
): number {
  if (clinicCount < 1 || clinicCount > MAX_CLINICS_PER_ACCOUNT) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Clinic count must be between 1 and ${MAX_CLINICS_PER_ACCOUNT}.`,
    );
  }

  if (planType === "trial") {
    if (clinicCount > 1) {
      throw new AppError(
        "VALIDATION_ERROR",
        "The 7-day free trial covers 1 clinic only.",
      );
    }
    return 0;
  }

  return getPlanPriceUsd(planType, clinicCount);
}

/**
 * Calculates immediate mid-cycle upgrade difference when adding clinics
 * crosses a pricing tier. Downgrades return 0 (no mid-cycle refund).
 */
export function calculateMidCycleUpgradeUsd(params: {
  planType: Exclude<PlanType, "trial">;
  currentClinicLimit: number;
  requestedClinicLimit: number;
}): number {
  const currentPrice = getSubscriptionPriceUsd(
    params.planType,
    params.currentClinicLimit,
  );
  const newPrice = getSubscriptionPriceUsd(
    params.planType,
    params.requestedClinicLimit,
  );
  return Math.max(0, newPrice - currentPrice);
}

/**
 * Parses the `fromClinicLimit` Razorpay order note recorded when a mid-cycle
 * upgrade order is created. Returns an integer clinic limit strictly below the
 * maximum tier, or null when the note is missing/invalid.
 */
export function parseUpgradeFromClinicLimit(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isInteger(value)) return null;
    return value >= 1 && value < MAX_CLINICS_PER_ACCOUNT ? value : null;
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed)) return null;
  return parsed >= 1 && parsed < MAX_CLINICS_PER_ACCOUNT ? parsed : null;
}

export type MidCycleUpgradePricingResult =
  | { ok: true; fromClinicLimit: number; differenceUsd: number }
  | {
      ok: false;
      reason:
        | "pending_limit_mismatch"
        | "missing_from_limit"
        | "stale_from_limit"
        | "non_increasing_upgrade";
    };

/**
 * Authoritatively resolves the base clinic limit and price of a mid-cycle
 * upgrade order from the subscription state plus the order's recorded
 * `fromClinicLimit` note. Never trusts the Razorpay order amount itself.
 *
 * Rules:
 * - Pending tier matches the order: base is the current clinic_limit; if a
 *   fromClinicLimit note is present it must match the current clinic_limit.
 * - Pending tier is absent or different: a valid fromClinicLimit note is used
 *   to re-price the order (so already-applied/superseded duplicate orders can
 *   still be validated and recorded for reconciliation). Without a valid note
 *   legacy orders have unknown pricing and are rejected.
 */
export function resolveMidCycleUpgradePricing(params: {
  planType: Exclude<PlanType, "trial">;
  currentClinicLimit: number;
  pendingClinicLimit: number | null | undefined;
  requestedClinicLimit: number;
  noteFromClinicLimit: unknown;
}): MidCycleUpgradePricingResult {
  const pending = params.pendingClinicLimit ?? null;
  const fromNote = parseUpgradeFromClinicLimit(params.noteFromClinicLimit);

  if (pending === params.requestedClinicLimit) {
    if (fromNote !== null && fromNote !== params.currentClinicLimit) {
      return { ok: false, reason: "stale_from_limit" };
    }
    const base = params.currentClinicLimit;
    const differenceUsd = calculateMidCycleUpgradeUsd({
      planType: params.planType,
      currentClinicLimit: base,
      requestedClinicLimit: params.requestedClinicLimit,
    });
    if (differenceUsd <= 0) {
      return { ok: false, reason: "non_increasing_upgrade" };
    }
    return { ok: true, fromClinicLimit: base, differenceUsd };
  }

  if (fromNote === null) {
    if (pending === null && params.currentClinicLimit >= params.requestedClinicLimit) {
      return { ok: false, reason: "missing_from_limit" };
    }
    return { ok: false, reason: "pending_limit_mismatch" };
  }
  if (fromNote >= params.requestedClinicLimit) {
    return { ok: false, reason: "stale_from_limit" };
  }

  const differenceUsd = calculateMidCycleUpgradeUsd({
    planType: params.planType,
    currentClinicLimit: fromNote,
    requestedClinicLimit: params.requestedClinicLimit,
  });
  if (differenceUsd <= 0) {
    return { ok: false, reason: "non_increasing_upgrade" };
  }
  return { ok: true, fromClinicLimit: fromNote, differenceUsd };
}

export function isTrialExpired(
  planType: PlanType,
  trialEndsAt: string | null,
  now = new Date(),
): boolean {
  if (planType !== "trial" || !trialEndsAt) return false;
  return new Date(trialEndsAt).getTime() <= now.getTime();
}

const EXPORT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/** Adds months in UTC while clamping end-of-month dates (e.g. Jan 31 + 1m -> Feb 28). */
function addMonthsUtcClamped(base: Date, months: number): Date {
  const result = new Date(base.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDayOfTarget = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDayOfTarget));
  return result;
}

/**
 * Enforces the approved 30-day post-expiry/cancellation data export window.
 */
export function isWithinThirtyDayExportWindow(params: {
  status: string;
  planType: PlanType;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  updatedAt: string | null;
  now?: Date;
}): boolean {
  const now = params.now ?? new Date();
  const periodEndMs = params.currentPeriodEnd
    ? new Date(params.currentPeriodEnd).getTime()
    : null;
  const isPaidPeriodActive =
    params.status === "active" &&
    params.planType !== "trial" &&
    (periodEndMs === null || Number.isNaN(periodEndMs) || periodEndMs > now.getTime());
  if (
    isPaidPeriodActive ||
    (params.status === "trialing" &&
      !isTrialExpired(params.planType, params.trialEndsAt, now))
  ) {
    return true;
  }

  const anchorIso =
    params.currentPeriodEnd ?? params.trialEndsAt ?? params.updatedAt;
  if (!anchorIso) return false;

  const anchorMs = new Date(anchorIso).getTime();
  if (Number.isNaN(anchorMs)) return false;

  return now.getTime() - anchorMs <= EXPORT_WINDOW_MS;
}

export async function startSevenDayTrial(now = new Date()) {
  const user = await requireVerifiedUser();
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("subscriptions")
    .select("id, status")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (existing) {
    throw new AppError(
      "CONFLICT",
      "A subscription or trial already exists for this account.",
    );
  }

  const trialEndsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  // Migration 0006 restricts subscriptions to SELECT-only for owners
  // (mutations are service_role-only), so the insert must use the
  // server-only admin client.
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("subscriptions")
    .insert({
      owner_user_id: user.id,
      plan_type: "trial",
      clinic_limit: 1,
      status: "trialing",
      trial_ends_at: trialEndsAt.toISOString(),
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new AppError("INTERNAL_ERROR", "Could not activate 7-day trial.");
  }

  return data;
}

export async function createSubscriptionCheckout(input: unknown) {
  const user = await requireVerifiedUser();
  const parsed = z
    .object({
      planType: z.enum(["monthly", "six_month"]),
      clinicLimit: z.number().int().min(1).max(MAX_CLINICS_PER_ACCOUNT),
    })
    .parse(input);

  const amountUsd = getSubscriptionPriceUsd(parsed.planType, parsed.clinicLimit);
  const order = await createRazorpayOrder({
    amountUsd,
    receipt: `coax_sub_${user.id.slice(0, 8)}_${Date.now()}`,
    notes: {
      ownerUserId: user.id,
      planType: parsed.planType,
      clinicLimit: String(parsed.clinicLimit),
    },
  });

  return {
    ...order,
    amountUsd,
    planType: parsed.planType,
    clinicLimit: parsed.clinicLimit,
  };
}

export async function createMidCycleUpgradeCheckout(input: unknown) {
  const user = await requireVerifiedUser();
  const parsed = z
    .object({
      requestedClinicLimit: z.number().int().min(2).max(MAX_CLINICS_PER_ACCOUNT),
    })
    .parse(input);

  const supabase = await createSupabaseServerClient();
  const { data: sub, error } = await supabase
    .from("subscriptions")
    .select("id, plan_type, clinic_limit, status, pending_clinic_limit, current_period_end")
    .eq("owner_user_id", user.id)
    .single();

  if (error || !sub) {
    throw new AppError("NOT_FOUND", "No active subscription found.");
  }

  if (sub.plan_type === "trial") {
    throw new AppError(
      "FORBIDDEN",
      "Upgrade from the 7-day trial to a paid monthly or six-month plan first.",
    );
  }

  const periodEndMs = sub.current_period_end
    ? Date.parse(sub.current_period_end as string)
    : null;
  if (
    sub.status !== "active" ||
    (periodEndMs !== null && !Number.isNaN(periodEndMs) && periodEndMs <= Date.now())
  ) {
    throw new AppError(
      "CONFLICT",
      "Only active, unexpired paid subscriptions can upgrade mid-cycle. Start or renew a plan first.",
    );
  }

  if (parsed.requestedClinicLimit <= sub.clinic_limit) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Requested clinic limit must exceed your current tier. Downgrades take effect at the next billing cycle.",
    );
  }

  // Only one pending upgrade checkout may exist at a time. Allowing repeated
  // checkouts (even for the same tier) could mint multiple paid orders while
  // only one can ever be applied; the owner must complete the pending checkout
  // or clear/abandon it first via clearPendingUpgrade.
  if (
    sub.pending_clinic_limit !== null &&
    sub.pending_clinic_limit !== undefined
  ) {
    throw new AppError(
      "CONFLICT",
      "A clinic tier upgrade checkout is already pending. Complete that checkout, or clear the pending upgrade before starting another.",
    );
  }

  const differenceUsd = calculateMidCycleUpgradeUsd({
    planType: sub.plan_type as Exclude<PlanType, "trial">,
    currentClinicLimit: sub.clinic_limit,
    requestedClinicLimit: parsed.requestedClinicLimit,
  });

  const order = await createRazorpayOrder({
    amountUsd: differenceUsd,
    receipt: `coax_upg_${sub.id.slice(0, 8)}_${Date.now()}`,
    notes: {
      subscriptionId: sub.id,
      requestedClinicLimit: String(parsed.requestedClinicLimit),
      fromClinicLimit: String(sub.clinic_limit),
    },
  });

  // Migration 0006 restricts subscriptions to SELECT-only for owners
  // (mutations are service_role-only), so this write must use the
  // server-only admin client.
  const admin = createSupabaseAdminClient();
  const { error: pendingErr } = await admin
    .from("subscriptions")
    .update({ pending_clinic_limit: parsed.requestedClinicLimit })
    .eq("id", sub.id);

  if (pendingErr) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to record the pending clinic tier upgrade.",
    );
  }

  return {
    ...order,
    differenceUsd,
    requestedClinicLimit: parsed.requestedClinicLimit,
  };
}

/**
 * Clears an abandoned mid-cycle tier upgrade so the owner can choose a
 * different target clinic limit without support intervention.
 */
/**
 * Durable billing history writer. Idempotent on razorpay_payment_id.
 * Paid orders are primarily written inside the atomic fulfillment RPCs; this
 * helper remains for callers that record receipts directly and now surfaces
 * persistence errors instead of silently dropping paid payments.
 */
export async function recordSubscriptionPayment(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  params: {
    subscriptionId: string;
    ownerUserId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    amountCents: number;
    planType: Exclude<PlanType, "trial">;
    clinicLimit: number;
    kind: "subscription" | "upgrade";
    applied?: boolean;
  },
): Promise<void> {
  const { error } = await admin.from("payments").upsert(
    {
      subscription_id: params.subscriptionId,
      owner_user_id: params.ownerUserId,
      razorpay_order_id: params.razorpayOrderId,
      razorpay_payment_id: params.razorpayPaymentId,
      amount_cents: params.amountCents,
      currency: "USD",
      plan_type: params.planType,
      clinic_limit: params.clinicLimit,
      kind: params.kind,
      status: "paid",
      applied: params.applied ?? true,
    },
    { onConflict: "razorpay_payment_id", ignoreDuplicates: true },
  );
  if (error) {
    throw new AppError("INTERNAL_ERROR", "Unable to record subscription payment.");
  }
}

export async function listOwnerPayments(ownerUserId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("payments")
    .select(
      "id, razorpay_order_id, razorpay_payment_id, amount_cents, currency, plan_type, clinic_limit, kind, status, created_at",
    )
    .eq("owner_user_id", ownerUserId)
    .order("created_at", { ascending: false })
    .limit(50);

  return data ?? [];
}

/**
 * Marks the owner's active subscription to cancel at the end of the current
 * paid period (or immediately ends a trial if desired? No — keeps access
 * through trial_ends_at / current_period_end with no mid-cycle refund).
 */
export async function cancelSubscriptionAtPeriodEnd() {
  const user = await requireVerifiedUser();
  await checkRateLimit(`cancel-subscription:${user.id}`, 10, 60_000);
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("subscriptions")
    .update({ cancel_at_period_end: true })
    .eq("owner_user_id", user.id)
    .select(
      "id, plan_type, clinic_limit, pending_clinic_limit, status, trial_ends_at, current_period_end, cancel_at_period_end",
    )
    .maybeSingle();

  if (error) {
    throw new AppError("INTERNAL_ERROR", "Unable to schedule cancellation.");
  }
  if (!data) {
    throw new AppError("NOT_FOUND", "No subscription found for this account.");
  }

  return data;
}

export async function clearPendingUpgrade() {
  const user = await requireVerifiedUser();
  await checkRateLimit(`clear-pending-upgrade:${user.id}`, 10, 60_000);
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("subscriptions")
    .update({ pending_clinic_limit: null })
    .eq("owner_user_id", user.id)
    .select(
      "id, plan_type, clinic_limit, pending_clinic_limit, status, trial_ends_at, current_period_end",
    )
    .maybeSingle();

  if (error) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to clear the pending clinic tier upgrade.",
    );
  }
  if (!data) {
    throw new AppError("NOT_FOUND", "No subscription found for this account.");
  }

  return data;
}

/**
 * Reactivates any locked clinics tied to a subscription after payment or
 * renewal succeeds.
 */
export async function reactivateLockedClinics(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  subscriptionId: string,
): Promise<void> {
  const { error: clinicErr } = await admin
    .from("clinics")
    .update({ status: "active" })
    .eq("subscription_id", subscriptionId)
    .eq("status", "locked");
  if (clinicErr) {
    throw new AppError("INTERNAL_ERROR", "Unable to reactivate clinics.");
  }
}

/**
 * @deprecated Non-atomic legacy activation writer. Paid checkout/webhook
 * fulfillment now uses the atomic `fulfill_subscription_payment` RPC.
 * Kept for compatibility with older callers/tests; do not use for paid flows.
 */
export async function activateOwnerSubscriptionPeriod(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  params: {
    ownerUserId: string;
    planType: Exclude<PlanType, "trial">;
    clinicLimit: number;
    now?: Date;
  },
) {
  const now = params.now ?? new Date();
  const months = params.planType === "six_month" ? 6 : 1;

  const { data: existing, error: existingErr } = await admin
    .from("subscriptions")
    .select("id, status, current_period_end")
    .eq("owner_user_id", params.ownerUserId)
    .maybeSingle();

  if (existingErr) {
    throw new AppError("INTERNAL_ERROR", "Unable to load subscription.");
  }

  // Anchor early renewals to the remaining active period end so owners never
  // forfeit already-paid days, and clamp month-end dates (Jan 31 -> Feb 28).
  const existingEndMs = existing?.current_period_end
    ? Date.parse(existing.current_period_end as string)
    : NaN;
  const anchor =
    existing?.status === "active" &&
    !Number.isNaN(existingEndMs) &&
    existingEndMs > now.getTime()
      ? new Date(existingEndMs)
      : now;
  const periodEnd = addMonthsUtcClamped(anchor, months);

  const payload = {
    owner_user_id: params.ownerUserId,
    plan_type: params.planType,
    clinic_limit: params.clinicLimit,
    pending_clinic_limit: null,
    status: "active" as const,
    cancel_at_period_end: false,
    current_period_start: now.toISOString(),
    current_period_end: periodEnd.toISOString(),
  };

  const { data, error } = existing
    ? await admin
        .from("subscriptions")
        .update(payload)
        .eq("id", existing.id)
        .select("id, plan_type, clinic_limit, status, current_period_end")
        .single()
    : await admin
        .from("subscriptions")
        .insert(payload)
        .select("id, plan_type, clinic_limit, status, current_period_end")
        .single();

  if (error || !data) {
    throw new AppError("INTERNAL_ERROR", "Unable to activate subscription.");
  }

  await reactivateLockedClinics(admin, data.id);
  return data;
}

/**
 * @deprecated Non-atomic legacy redemption helper. Paid fulfillment now claims
 * `payment:<id>` inside the atomic fulfillment RPCs.
 *
 * Claims a Razorpay payment idempotency marker BEFORE any entitlement write.
 *
 * The webhook_events primary key makes the claim atomic: two concurrent
 * verify calls (double-click, client retry, webhook racing the redirect)
 * cannot both redeem the same payment. If the entitlement writes then fail,
 * `releasePaymentRedemption` removes the claim so the paid payment is not
 * burned and the caller can retry.
 */
export async function claimPaymentRedemption(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  razorpayPaymentId: string,
): Promise<string> {
  // Defense in depth for markers deleted by the pre-0014 90-day cleanup:
  // a durable payment receipt in public.payments also proves redemption.
  const { data: existingPayment, error: paymentLookupErr } = await admin
    .from("payments")
    .select("id")
    .eq("razorpay_payment_id", razorpayPaymentId)
    .maybeSingle();
  if (paymentLookupErr) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to check payment redemption history.",
    );
  }
  if (existingPayment) {
    throw new AppError(
      "CONFLICT",
      "This Razorpay payment has already been redeemed.",
    );
  }

  const paymentEventId = `payment:${razorpayPaymentId}`;
  const { error } = await admin.from("webhook_events").insert({
    id: paymentEventId,
    event_type: "payment.verified",
  });

  if (error) {
    if (error.code === "23505") {
      throw new AppError(
        "CONFLICT",
        "This Razorpay payment has already been redeemed.",
      );
    }
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to record payment verification.",
    );
  }
  return paymentEventId;
}

/** @deprecated Legacy rollback helper superseded by transactional RPC rollback. */
export async function releasePaymentRedemption(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  paymentEventId: string,
): Promise<void> {
  try {
    await admin.from("webhook_events").delete().eq("id", paymentEventId);
  } catch {
    // The claim row stays; a retry surfaces "already redeemed" and support
    // can clear the marker manually using the payment id.
  }
}

/**
 * Verifies a Razorpay checkout payment server-side.
 *
 * The signed payment (order_id|payment_id) is the only client input that is
 * trusted. The plan, tier, owner and amount are all re-derived from the
 * authoritative Razorpay order so a caller cannot pay for one tier and claim
 * another. Handles both first-time/renewal checkouts and mid-cycle tier
 * upgrades.
 */
export async function verifyAndActivateSubscriptionPayment(input: unknown) {
  const user = await requireVerifiedUser();
  // Abuse protection: signature verification is timing-safe and HMAC-bound,
  // but the endpoint also performs Razorpay API lookups and entitlement
  // writes, so it is rate limited like the other sensitive auth'd endpoints.
  await checkRateLimit(`verify-payment:${user.id}`, 10, 60_000);
  const parsed = z
    .object({
      razorpayOrderId: z.string().min(4),
      razorpayPaymentId: z.string().min(4),
      razorpaySignature: z.string().min(10),
    })
    .parse(input);

  const valid = verifyRazorpayPaymentSignature({
    orderId: parsed.razorpayOrderId,
    paymentId: parsed.razorpayPaymentId,
    signature: parsed.razorpaySignature,
  });

  if (!valid) {
    throw new AppError("UNAUTHORIZED", "Invalid Razorpay payment signature.");
  }

  const order = await fetchRazorpayOrder(parsed.razorpayOrderId);
  if (order.currency !== "USD") {
    throw new AppError(
      "FORBIDDEN",
      "Razorpay order currency does not match COAX USD billing.",
    );
  }
  if (order.status !== "paid") {
    // A valid signature over an unpaid/zero-authorized order must never
    // activate entitlements. The webhook path enforces the same rule.
    throw new AppError(
      "CONFLICT",
      "Razorpay order is not marked paid yet.",
    );
  }

  const notes = order.notes ?? {};
  const admin = createSupabaseAdminClient();

  // Resolve and validate the intended purchase from the order itself.
  const upgradeSubscriptionId = notes.subscriptionId;
  const upgradeRequestedLimit = notes.requestedClinicLimit
    ? Number(notes.requestedClinicLimit)
    : null;

  let expectedAmountCents: number;

  if (upgradeSubscriptionId) {
    const { data: sub, error: subErr } = await admin
      .from("subscriptions")
      .select(
        "id, owner_user_id, plan_type, clinic_limit, pending_clinic_limit, status, current_period_end",
      )
      .eq("id", upgradeSubscriptionId)
      .maybeSingle();

    if (subErr || !sub || sub.owner_user_id !== user.id) {
      throw new AppError("FORBIDDEN", "Upgrade order does not belong to you.");
    }
    if (sub.plan_type !== "monthly" && sub.plan_type !== "six_month") {
      throw new AppError(
        "FORBIDDEN",
        "Upgrade a paid monthly or six-month plan to change clinic count.",
      );
    }
    const periodEndMs = sub.current_period_end
      ? Date.parse(sub.current_period_end as string)
      : null;
    if (
      sub.status !== "active" ||
      (periodEndMs !== null && !Number.isNaN(periodEndMs) && periodEndMs <= Date.now())
    ) {
      throw new AppError(
        "CONFLICT",
        "Only active, unexpired paid subscriptions can upgrade mid-cycle. Start or renew a plan first.",
      );
    }
    if (
      upgradeRequestedLimit === null ||
      !Number.isInteger(upgradeRequestedLimit) ||
      upgradeRequestedLimit < 2 ||
      upgradeRequestedLimit > MAX_CLINICS_PER_ACCOUNT
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Requested clinic limit must be between 2 and ${MAX_CLINICS_PER_ACCOUNT}.`,
      );
    }

    const pending = sub.pending_clinic_limit ?? null;

    // Require the pending tier to match this order, exactly like the webhook
    // path. Without it, an order minted for tier A could be redeemed after
    // the pending tier moved to B and silently grant tier A at B-era pricing
    // (or vice versa). The one exception is a retry of an upgrade that a
    // previous attempt already applied (pending cleared, limit reached).
    if (pending !== null && pending !== upgradeRequestedLimit) {
      throw new AppError(
        "CONFLICT",
        "This upgrade order no longer matches the pending clinic tier.",
      );
    }
    if (pending === null && sub.clinic_limit < upgradeRequestedLimit) {
      throw new AppError(
        "CONFLICT",
        "This upgrade order no longer matches the pending clinic tier.",
      );
    }

    // Never trust order.amount. Re-price from the authoritative tier and the
    // order's recorded fromClinicLimit note (required for already-applied
    // retries where the pending tier has already been cleared).
    const pricing = resolveMidCycleUpgradePricing({
      planType: sub.plan_type,
      currentClinicLimit: sub.clinic_limit,
      pendingClinicLimit: pending,
      requestedClinicLimit: upgradeRequestedLimit,
      noteFromClinicLimit: notes.fromClinicLimit,
    });
    if (!pricing.ok) {
      if (
        pricing.reason === "stale_from_limit" ||
        pricing.reason === "missing_from_limit"
      ) {
        throw new AppError(
          "CONFLICT",
          "This upgrade order pricing can no longer be verified. Please start a new checkout or contact support.",
        );
      }
      if (pricing.reason === "non_increasing_upgrade") {
        throw new AppError(
          "CONFLICT",
          "This upgrade does not add any clinics. Downgrades take effect at the next billing cycle.",
        );
      }
      throw new AppError(
        "CONFLICT",
        "This upgrade order no longer matches the pending clinic tier.",
      );
    }
    expectedAmountCents = pricing.differenceUsd * 100;
  } else {
    if (notes.ownerUserId !== user.id) {
      throw new AppError(
        "FORBIDDEN",
        "Razorpay order does not belong to the signed-in owner.",
      );
    }
    if (notes.planType !== "monthly" && notes.planType !== "six_month") {
      throw new AppError("VALIDATION_ERROR", "Razorpay order has no valid plan.");
    }
    const clinicLimit = Number(notes.clinicLimit);
    if (
      !Number.isInteger(clinicLimit) ||
      clinicLimit < 1 ||
      clinicLimit > MAX_CLINICS_PER_ACCOUNT
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Order clinic limit must be between 1 and ${MAX_CLINICS_PER_ACCOUNT}.`,
      );
    }
    expectedAmountCents = getSubscriptionPriceUsd(notes.planType, clinicLimit) * 100;
  }

  if (order.amount !== expectedAmountCents) {
    throw new AppError(
      "FORBIDDEN",
      "Razorpay amount does not match COAX pricing for this plan.",
    );
  }

  // Idempotency, entitlement writes, clinic reactivation and the payment
  // receipt all happen inside one atomic SECURITY DEFINER RPC transaction.
  // Any failure rolls back the redemption marker too, so the paid payment
  // remains retryable instead of being burned.
  interface FulfillmentResult {
    status?: string;
    reason?: string;
    subscription?: {
      id: string;
      plan_type: PlanType;
      clinic_limit: number;
      status: string;
      current_period_end: string | null;
    } | null;
  }

  if (upgradeSubscriptionId && upgradeRequestedLimit !== null) {
    const { data: rpcData, error: rpcErr } = await admin.rpc(
      "fulfill_upgrade_payment",
      {
        p_subscription_id: upgradeSubscriptionId,
        p_owner_user_id: user.id,
        p_requested_clinic_limit: upgradeRequestedLimit,
        p_razorpay_order_id: order.id ?? parsed.razorpayOrderId,
        p_razorpay_payment_id: parsed.razorpayPaymentId,
        p_amount_cents: order.amount,
      },
    );
    if (rpcErr) {
      throw new AppError(
        "INTERNAL_ERROR",
        "Unable to finalize subscription payment.",
      );
    }
    const result = rpcData as FulfillmentResult | null;
    if (!result || typeof result !== "object") {
      throw new AppError(
        "INTERNAL_ERROR",
        "Unable to finalize subscription payment.",
      );
    }
    if (result.status === "already_redeemed") {
      throw new AppError(
        "CONFLICT",
        "This Razorpay payment has already been redeemed.",
      );
    }
    if (result.status === "unapplied") {
      throw new AppError(
        "CONFLICT",
        "This upgrade has already been applied or superseded.",
      );
    }
    if (result.status !== "applied" || !result.subscription) {
      throw new AppError(
        "INTERNAL_ERROR",
        "Unable to finalize subscription payment.",
      );
    }
    return result.subscription;
  }

  const planType = notes.planType as Exclude<PlanType, "trial">;
  const clinicLimit = Number(notes.clinicLimit);

  const { data: rpcData, error: rpcErr } = await admin.rpc(
    "fulfill_subscription_payment",
    {
      p_owner_user_id: user.id,
      p_plan_type: planType,
      p_clinic_limit: clinicLimit,
      p_razorpay_order_id: order.id ?? parsed.razorpayOrderId,
      p_razorpay_payment_id: parsed.razorpayPaymentId,
      p_amount_cents: order.amount,
    },
  );
  if (rpcErr) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to finalize subscription payment.",
    );
  }
  const result = rpcData as FulfillmentResult | null;
  if (!result || typeof result !== "object") {
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to finalize subscription payment.",
    );
  }
  if (result.status === "already_redeemed") {
    throw new AppError(
      "CONFLICT",
      "This Razorpay payment has already been redeemed.",
    );
  }
  if (result.status !== "applied" || !result.subscription) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Unable to finalize subscription payment.",
    );
  }
  return result.subscription;
}
