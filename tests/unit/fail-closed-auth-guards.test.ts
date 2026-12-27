import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  createSupabaseAdminClient: vi.fn(),
  cookies: vi.fn(),
  requireAuthenticatedUser: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
}));

vi.mock("next/headers", () => ({
  cookies: mocks.cookies,
}));

vi.mock("@/server/auth/session", () => ({
  requireAuthenticatedUser: mocks.requireAuthenticatedUser,
}));

import {
  fetchSubscriptionLockReason,
  requireClinicPermission,
  requirePlatformAdmin,
} from "@/server/authorization/rbac";
import {
  requireSensitiveStepUp,
  signStepUpToken,
  STEP_UP_COOKIE_NAME,
} from "@/server/auth/step-up";

const USER_ID = "user-11111111-1111-4111-8111-111111111111";
const SECRET = "unit-test-step-up-secret-0123456789abcdef";

function mockAdminMaybeSingle(result: {
  data: unknown;
  error: unknown;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  mocks.createSupabaseAdminClient.mockReturnValue({ from });
  return { from };
}

function mockServerClientWithAal(result: {
  data?: { currentLevel?: string; nextLevel?: string } | null;
  error?: unknown;
}) {
  const getAuthenticatorAssuranceLevel = vi.fn().mockResolvedValue({
    data: result.data ?? null,
    error: result.error ?? null,
  });
  const client = {
    auth: {
      mfa: { getAuthenticatorAssuranceLevel },
    },
    from: vi.fn(),
  };
  mocks.createSupabaseServerClient.mockResolvedValue(client);
  return { client, getAuthenticatorAssuranceLevel };
}

beforeEach(() => {
  mocks.requireAuthenticatedUser.mockResolvedValue({
    id: USER_ID,
    email: "owner@example.test",
    emailConfirmed: true,
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("fetchSubscriptionLockReason fails closed", () => {
  it("throws INTERNAL_ERROR when the subscription query errors", async () => {
    mockAdminMaybeSingle({
      data: null,
      error: { message: "connection lost" },
    });

    await expect(fetchSubscriptionLockReason("sub-1")).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      message: "Unable to verify clinic subscription status.",
    });
  });

  it("throws LOCKED when no subscription row is found", async () => {
    mockAdminMaybeSingle({ data: null, error: null });

    await expect(fetchSubscriptionLockReason("sub-missing")).rejects.toMatchObject({
      code: "LOCKED",
      message: "Clinic subscription could not be verified.",
    });
  });

  it("returns the lock reason when a subscription row is found", async () => {
    mockAdminMaybeSingle({
      data: {
        status: "past_due",
        plan_type: "monthly",
        trial_ends_at: null,
        current_period_end: null,
      },
      error: null,
    });

    await expect(fetchSubscriptionLockReason("sub-1")).resolves.toBe(
      "payment_past_due",
    );
  });
});

describe("RBAC MFA assurance lookup fails closed", () => {
  it.each([
    ["error", { data: null, error: { message: "auth unavailable" } }],
    ["null data", { data: null, error: null }],
  ])(
    "requireClinicPermission rejects on AAL %s",
    async (_label, result) => {
      mockServerClientWithAal(result);

      await expect(
        requireClinicPermission(
          "22222222-2222-4222-8222-222222222222",
          "patients:read",
        ),
      ).rejects.toMatchObject({
        code: "INTERNAL_ERROR",
        message: "Unable to verify multi-factor authentication status.",
      });
    },
  );

  it.each([
    ["error", { data: null, error: { message: "auth unavailable" } }],
    ["null data", { data: null, error: null }],
  ])("requirePlatformAdmin rejects on AAL %s", async (_label, result) => {
    mockServerClientWithAal(result);

    await expect(requirePlatformAdmin()).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      message: "Unable to verify multi-factor authentication status.",
    });
  });

  it("rejects when the MFA assurance method is unavailable", async () => {
    mocks.createSupabaseServerClient.mockResolvedValue({
      auth: { mfa: {} },
      from: vi.fn(),
    });

    await expect(requirePlatformAdmin()).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      message: "Unable to verify multi-factor authentication status.",
    });
  });

  it("preserves the AAL1-with-pending-AAL2 FORBIDDEN rule", async () => {
    mockServerClientWithAal({
      data: { currentLevel: "aal1", nextLevel: "aal2" },
      error: null,
    });

    await expect(requirePlatformAdmin()).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("two-factor authentication"),
    });
  });
});

describe("requireSensitiveStepUp fails closed on unknown assurance", () => {
  const originalSecret = process.env.STEP_UP_SECRET;

  beforeEach(() => {
    process.env.STEP_UP_SECRET = SECRET;
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.STEP_UP_SECRET;
    else process.env.STEP_UP_SECRET = originalSecret;
  });

  function withValidStepUpCookie() {
    const token = signStepUpToken(
      { userId: USER_ID, expiresAt: Date.now() + 60_000 },
      SECRET,
    );
    mocks.cookies.mockResolvedValue({
      get: (name: string) =>
        name === STEP_UP_COOKIE_NAME ? { value: token } : undefined,
    });
  }

  it("rejects unknown assurance even with a valid step-up cookie", async () => {
    withValidStepUpCookie();
    mockServerClientWithAal({
      data: null,
      error: { message: "auth unavailable" },
    });

    await expect(requireSensitiveStepUp({ id: USER_ID })).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
      message: "Unable to verify your security level. Please try again.",
    });
  });

  it("rejects partially unknown assurance even with a valid step-up cookie", async () => {
    withValidStepUpCookie();
    mockServerClientWithAal({
      data: { currentLevel: "aal1", nextLevel: "unknown" },
      error: null,
    });

    await expect(requireSensitiveStepUp({ id: USER_ID })).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
  });

  it("accepts a valid step-up cookie when assurance is confirmed aal1/aal1", async () => {
    withValidStepUpCookie();
    mockServerClientWithAal({
      data: { currentLevel: "aal1", nextLevel: "aal1" },
      error: null,
    });

    await expect(
      requireSensitiveStepUp({ id: USER_ID }),
    ).resolves.toBeUndefined();
  });

  it("accepts an aal2 session without any step-up cookie", async () => {
    mocks.cookies.mockResolvedValue({ get: () => undefined });
    mockServerClientWithAal({
      data: { currentLevel: "aal2", nextLevel: "aal2" },
      error: null,
    });

    await expect(
      requireSensitiveStepUp({ id: USER_ID }),
    ).resolves.toBeUndefined();
  });

  it("requires authenticator challenge when nextLevel is aal2", async () => {
    withValidStepUpCookie();
    mockServerClientWithAal({
      data: { currentLevel: "aal1", nextLevel: "aal2" },
      error: null,
    });

    await expect(requireSensitiveStepUp({ id: USER_ID })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: expect.stringContaining("STEP_UP_REQUIRED"),
    });
  });
});
