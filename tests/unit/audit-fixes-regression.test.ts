import { describe, expect, it } from "vitest";
import {
  clinicLocalMinutesOfDay,
  clinicLocalToUtc,
} from "@/lib/time/clinic-time";
import { utcIsoToLocalMinutes } from "@/modules/scheduling/service";
import { isWithinThirtyDayExportWindow } from "@/modules/subscriptions/service";
import { detectSubscriptionLock } from "@/modules/subscriptions/status";

describe("Audit remediation regressions", () => {
  it("resolves America/New_York spring-forward DST accurately (2026-03-08 03:00 EDT = 07:00Z)", () => {
    const utc = clinicLocalToUtc("2026-03-08", 3 * 60, "America/New_York");
    expect(utc.toISOString()).toBe("2026-03-08T07:00:00.000Z");
  });

  it("shifts a nonexistent spring-forward wall time forward by the DST gap", () => {
    // 02:30 does not exist on 2026-03-08 in New York; it maps to 03:30 EDT.
    const utc = clinicLocalToUtc("2026-03-08", 150, "America/New_York");
    expect(utc.toISOString()).toBe("2026-03-08T07:30:00.000Z");
  });

  it("resolves ambiguous fall-back times deterministically to the earlier instant", () => {
    // 01:30 occurs twice on 2026-11-01 in New York: 05:30Z (EDT) and 06:30Z (EST).
    const utc = clinicLocalToUtc("2026-11-01", 90, "America/New_York");
    expect(utc.toISOString()).toBe("2026-11-01T05:30:00.000Z");
  });

  it("computes wall-clock minutes-of-day for spring-forward instants (not elapsed UTC minutes)", () => {
    // 13:30Z on 2026-03-08 is 09:30 EDT => 570, not 510 elapsed minutes from 05:00Z.
    expect(clinicLocalMinutesOfDay("2026-03-08T13:30:00.000Z", "America/New_York")).toBe(570);
    const dayStart = clinicLocalToUtc("2026-03-08", 0, "America/New_York");
    const dayEnd = clinicLocalToUtc("2026-03-08", 24 * 60, "America/New_York");
    expect(
      utcIsoToLocalMinutes("2026-03-08T13:30:00.000Z", dayStart, dayEnd, "America/New_York"),
    ).toBe(570);
    // Clamping semantics preserved.
    expect(
      utcIsoToLocalMinutes("2026-03-08T04:00:00.000Z", dayStart, dayEnd, "America/New_York"),
    ).toBe(0);
    expect(
      utcIsoToLocalMinutes("2026-03-09T05:00:00.000Z", dayStart, dayEnd, "America/New_York"),
    ).toBe(1440);
  });

  it("computes wall-clock minutes-of-day for fall-back instants", () => {
    // 14:30Z on 2026-11-01 is 09:30 EST => 570, not 630 elapsed from 04:00Z.
    expect(clinicLocalMinutesOfDay("2026-11-01T14:30:00.000Z", "America/New_York")).toBe(570);
    const dayStart = clinicLocalToUtc("2026-11-01", 0, "America/New_York");
    const dayEnd = clinicLocalToUtc("2026-11-01", 24 * 60, "America/New_York");
    expect(
      utcIsoToLocalMinutes("2026-11-01T14:30:00.000Z", dayStart, dayEnd, "America/New_York"),
    ).toBe(570);
  });

  it("denies export when status is 'active' but currentPeriodEnd is >30 days past", () => {
    const allowed = isWithinThirtyDayExportWindow({
      status: "active",
      planType: "monthly",
      trialEndsAt: null,
      currentPeriodEnd: "2026-10-01T00:00:00.000Z",
      updatedAt: "2026-10-01T00:00:00.000Z",
      now: new Date("2026-12-27T00:00:00.000Z"),
    });
    expect(allowed).toBe(false);
  });

  it("reports subscription_cancelled when cancelAtPeriodEnd is true after period end", () => {
    const reason = detectSubscriptionLock(
      {
        status: "active",
        planType: "monthly",
        trialEndsAt: null,
        currentPeriodEnd: "2026-12-01T00:00:00.000Z",
        cancelAtPeriodEnd: true,
      },
      new Date("2026-12-27T00:00:00.000Z"),
    );
    expect(reason).toBe("subscription_cancelled");
  });
});
