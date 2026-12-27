import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  resolveRequestId,
} from "@/middleware";
import { filterAndRedactScheduleRequests } from "@/server/authorization/schedule-privacy";
import { assertLegalAcceptanceClinicMembership } from "@/modules/legal/service";
import { resolveClientIp } from "@/server/http/request";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const CLINIC_ID = "22222222-2222-4222-8222-222222222222";

function mockMembershipLookup(result: { data: unknown; error: unknown }) {
  const calls: {
    table?: string;
    filters: Array<[string, unknown]>;
  } = { filters: [] };

  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      calls.filters.push([column, value]);
      return builder;
    },
    maybeSingle: () => Promise.resolve(result),
  };

  const client = {
    from: (table: string) => {
      calls.table = table;
      return builder;
    },
  };

  return { client: client as never, calls };
}

describe("legal acceptance clinic scoping", () => {
  it("accepts an active membership in the referenced clinic", async () => {
    const { client, calls } = mockMembershipLookup({
      data: { id: "membership-1" },
      error: null,
    });

    await expect(
      assertLegalAcceptanceClinicMembership(client, {
        userId: USER_ID,
        clinicId: CLINIC_ID,
      }),
    ).resolves.toBeUndefined();

    expect(calls.table).toBe("clinic_memberships");
    expect(calls.filters).toEqual([
      ["clinic_id", CLINIC_ID],
      ["user_id", USER_ID],
      ["status", "active"],
    ]);
  });

  it("rejects when the caller has no active membership in the clinic", async () => {
    const { client } = mockMembershipLookup({ data: null, error: null });

    await expect(
      assertLegalAcceptanceClinicMembership(client, {
        userId: USER_ID,
        clinicId: CLINIC_ID,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("fails closed when the membership lookup errors", async () => {
    const { client } = mockMembershipLookup({
      data: null,
      error: { code: "57014" },
    });

    await expect(
      assertLegalAcceptanceClinicMembership(client, {
        userId: USER_ID,
        clinicId: CLINIC_ID,
      }),
    ).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });
});

describe("request id sanitization", () => {
  it("keeps short log-safe request ids", () => {
    expect(resolveRequestId("req-123.abc_def:789")).toBe(
      "req-123.abc_def:789",
    );
    expect(resolveRequestId("  injected-id-1  ")).toBe("injected-id-1");
  });

  it("replaces unsafe, empty, or overlong request ids with a UUID", () => {
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

    for (const raw of [
      null,
      undefined,
      "",
      "   ",
      "bad\r\nX-Injected: 1",
      "has spaces",
      "a".repeat(65),
    ]) {
      const resolved = resolveRequestId(raw);
      expect(resolved).toMatch(uuidPattern);
    }
  });
});

describe("CSP nonce policy", () => {
  it("binds scripts to a nonce with strict-dynamic and no unsafe-inline", () => {
    const policy = buildContentSecurityPolicy("test-nonce-123");

    expect(policy).toContain("script-src 'self' 'nonce-test-nonce-123' 'strict-dynamic'");
    const scriptSrc = policy
      .split("; ")
      .find((directive) => directive.startsWith("script-src "));
    expect(scriptSrc).toBeDefined();
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
  });
});

describe("client IP proxy fallback", () => {
  it("trusts Cloudflare's edge header in production-like mode", () => {
    expect(
      resolveClientIp(
        {
          cfConnectingIp: "203.0.113.5",
          xForwardedFor: "1.2.3.4, 198.51.100.7",
        },
        false,
      ),
    ).toBe("203.0.113.5");
  });

  it("ignores spoofable forwarded headers when fallback trust is disabled", () => {
    expect(
      resolveClientIp(
        {
          cfConnectingIp: null,
          xRealIp: "198.51.100.9",
          xForwardedFor: "1.2.3.4, 198.51.100.7",
        },
        false,
      ),
    ).toBe("unknown");
  });

  it("uses the right-most forwarded entry only when fallback is trusted", () => {
    expect(
      resolveClientIp(
        { xForwardedFor: "1.2.3.4, 198.51.100.7" },
        true,
      ),
    ).toBe("198.51.100.7");
  });
});

describe("schedule leave reason redaction", () => {
  const requests = [
    {
      id: "req-1",
      dentist_membership_id: "mem-dentist-1",
      reason: "Medical appointment",
    },
    {
      id: "req-2",
      dentist_membership_id: "mem-dentist-2",
      reason: "Family emergency",
    },
  ];

  it("lets owners and managers see all requests and reasons", () => {
    const visible = filterAndRedactScheduleRequests(requests, {
      membershipId: "mem-owner",
      roles: ["owner"],
    });
    expect(visible.map((r) => [r.id, r.reason])).toEqual([
      ["req-1", "Medical appointment"],
      ["req-2", "Family emergency"],
    ]);
  });

  it("hides other members' reasons from receptionists who manage schedules", () => {
    const visible = filterAndRedactScheduleRequests(requests, {
      membershipId: "mem-reception",
      roles: ["receptionist"],
    });
    expect(visible).toHaveLength(2);
    expect(visible.every((r) => r.reason === null)).toBe(true);
  });

  it("limits dentists to their own requests and preserves their own reason", () => {
    const visible = filterAndRedactScheduleRequests(requests, {
      membershipId: "mem-dentist-1",
      roles: ["dentist"],
    });
    expect(visible).toEqual([
      {
        id: "req-1",
        dentist_membership_id: "mem-dentist-1",
        reason: "Medical appointment",
      },
    ]);
  });

  it("shows nothing to roles without schedule access", () => {
    const visible = filterAndRedactScheduleRequests(requests, {
      membershipId: "mem-other",
      roles: ["assistant"],
    });
    expect(visible).toEqual([]);
  });
});

describe("payment replay defense in depth", () => {
  it("checks durable payment receipts before claiming a redemption marker", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/modules/subscriptions/service.ts"),
      "utf8",
    );
    expect(source).toContain('.from("payments")');
    expect(source).toContain('.eq("razorpay_payment_id", razorpayPaymentId)');
    expect(source).toContain("const paymentEventId = `payment:${razorpayPaymentId}`");
    expect(source).toContain('"fulfill_subscription_payment"');
    expect(source).toContain('"fulfill_upgrade_payment"');

    // Paid fulfillment now claims the same payment:<id> marker atomically
    // inside the SECURITY DEFINER RPCs, with a durable payments pre-check.
    const migration = fs
      .readFileSync(
        path.resolve(
          process.cwd(),
          "supabase/migrations/0016_atomic_billing_fulfillment.sql",
        ),
        "utf8",
      )
      .replace(/\r\n/g, "\n");
    expect(migration).toContain("'payment:' || p_razorpay_payment_id");
    expect(migration).toContain("WHERE razorpay_payment_id = p_razorpay_payment_id");
    expect(migration).toContain("FUNCTION public.fulfill_subscription_payment(");
    expect(migration).toContain("FUNCTION public.fulfill_upgrade_payment(");
  });

  it("uses service-role writes for clinic audit logs", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/server/logging/audit.ts"),
      "utf8",
    );
    expect(source).toContain("createSupabaseAdminClient()");
    expect(source).toContain('.from("clinic_activity_logs")');
  });
});
