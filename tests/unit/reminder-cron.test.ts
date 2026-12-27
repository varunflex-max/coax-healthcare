import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

interface FakeClinic {
  name: string;
  timezone: string;
  status: string;
  deleted_at: string | null;
  subscription_id: string | null;
}

interface FakeAppointment {
  id: string;
  starts_at: string;
  status: string;
  reminder_sent_at: string | null;
  clinics: FakeClinic;
  patients: { full_name: string; email: string | null };
  treatments: { name: string };
}

const state = vi.hoisted(() => ({
  rows: [] as FakeAppointment[],
  lockReasons: new Map<string, string | null>(),
  lockCalls: [] as string[],
  sentIds: [] as string[],
  failIds: new Set<string>(),
  orCalls: [] as string[],
}));

vi.mock("@/lib/env", () => ({
  getServerEnv: () => ({ CRON_SECRET: "test-cron-secret" }),
}));

vi.mock("@/server/authorization/rbac", () => ({
  fetchSubscriptionLockReason: async (subscriptionId: string) => {
    state.lockCalls.push(subscriptionId);
    if (subscriptionId === "sub-error") {
      throw new Error("subscription lookup failed");
    }
    return state.lockReasons.get(subscriptionId) ?? null;
  },
}));

vi.mock("@/modules/notifications/service", () => ({
  sendBookingLifecycleEmail: async (input: { to: string }) => {
    const id = input.to.split("@")[0] ?? "";
    state.sentIds.push(id);
    return state.failIds.has(id)
      ? { status: "failed" as const }
      : { status: "accepted" as const };
  },
}));

interface Filter {
  col: string;
  op: "eq" | "is" | "gte" | "lte";
  value: unknown;
}

class FakeQuery implements PromiseLike<{ data: unknown; error: null }> {
  private mode: "select" | "update" = "select";
  private patch: Partial<FakeAppointment> = {};
  private filters: Filter[] = [];
  private orExpr: string | null = null;
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private maxRows: number | null = null;
  private selectAfterUpdate = false;

  constructor(
    private rows: FakeAppointment[],
    private hooks: { onOr: (expr: string) => void },
  ) {}

  select() {
    if (this.mode === "update") this.selectAfterUpdate = true;
    return this;
  }

  update(patch: Partial<FakeAppointment>) {
    this.mode = "update";
    this.patch = patch;
    return this;
  }

  eq(col: string, value: unknown) {
    this.filters.push({ col, op: "eq", value });
    return this;
  }

  is(col: string, value: unknown) {
    this.filters.push({ col, op: "is", value });
    return this;
  }

  gte(col: string, value: unknown) {
    this.filters.push({ col, op: "gte", value });
    return this;
  }

  lte(col: string, value: unknown) {
    this.filters.push({ col, op: "lte", value });
    return this;
  }

  or(expr: string) {
    this.orExpr = expr;
    this.hooks.onOr(expr);
    return this;
  }

  order(col: string, options?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: options?.ascending ?? true });
    return this;
  }

  limit(n: number) {
    this.maxRows = n;
    return this;
  }

  private getValue(row: FakeAppointment, col: string): unknown {
    let current: unknown = row;
    for (const part of col.split(".")) {
      if (current === null || typeof current !== "object") return undefined;
      current = (current as Record<string, unknown>)[part];
    }
    return current;
  }

  private matchesFilter(row: FakeAppointment, filter: Filter): boolean {
    const value = this.getValue(row, filter.col);
    if (filter.op === "eq") return value === filter.value;
    if (filter.op === "is") {
      return filter.value === null
        ? value === null || value === undefined
        : value === filter.value;
    }
    if (typeof value !== "string" || typeof filter.value !== "string") {
      return false;
    }
    return filter.op === "gte"
      ? value >= filter.value
      : value <= filter.value;
  }

  private matchesCursor(row: FakeAppointment, expr: string): boolean {
    const match =
      /^starts_at\.gt\.([^,]+),and\(starts_at\.eq\.([^,]+),id\.gt\.([^)]+)\)$/.exec(
        expr,
      );
    if (!match) throw new Error(`Unexpected cursor filter: ${expr}`);
    const [, gt, eq, idGt] = match;
    return (
      row.starts_at > gt! || (row.starts_at === eq && row.id > idGt!)
    );
  }

  private execute(): { data: unknown; error: null } {
    const matched = this.rows.filter((row) =>
      this.filters.every((filter) => this.matchesFilter(row, filter)),
    );

    if (this.mode === "update") {
      for (const row of matched) {
        Object.assign(row, this.patch);
      }
      return {
        data: this.selectAfterUpdate ? matched.map((row) => ({ id: row.id })) : null,
        error: null,
      };
    }

    let result = matched;
    if (this.orExpr) {
      const expr = this.orExpr;
      result = result.filter((row) => this.matchesCursor(row, expr));
    }

    result.sort((a, b) => {
      for (const order of this.orders) {
        const av = String(this.getValue(a, order.col));
        const bv = String(this.getValue(b, order.col));
        if (av < bv) return order.ascending ? -1 : 1;
        if (av > bv) return order.ascending ? 1 : -1;
      }
      return 0;
    });

    if (this.maxRows !== null) result = result.slice(0, this.maxRows);

    return {
      data: result.map((row) => structuredClone(row)),
      error: null,
    };
  }

  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?:
      | ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
      | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      if (table !== "appointments") {
        throw new Error(`Unexpected table: ${table}`);
      }
      return new FakeQuery(state.rows, {
        onOr: (expr) => state.orCalls.push(expr),
      });
    },
  }),
}));

import { GET } from "@/app/api/cron/appointment-reminders/route";
import { buildReminderCursorFilter } from "@/lib/appointments/reminder-cron";

function makeAppointment(params: {
  id: string;
  startsAt: string;
  subscriptionId: string | null;
  status?: string;
  clinicStatus?: string;
  deletedAt?: string | null;
  reminderSentAt?: string | null;
}): FakeAppointment {
  return {
    id: params.id,
    starts_at: params.startsAt,
    status: params.status ?? "confirmed",
    reminder_sent_at: params.reminderSentAt ?? null,
    clinics: {
      name: "Test Dental Clinic",
      timezone: "UTC",
      status: params.clinicStatus ?? "active",
      deleted_at: params.deletedAt ?? null,
      subscription_id: params.subscriptionId,
    },
    patients: {
      full_name: `Patient ${params.id}`,
      email: `${params.id}@example.test`,
    },
    treatments: { name: "Consultation" },
  };
}

function resetState() {
  state.rows.length = 0;
  state.lockReasons.clear();
  state.lockCalls.length = 0;
  state.sentIds.length = 0;
  state.failIds.clear();
  state.orCalls.length = 0;
}

function cronRequest() {
  return new NextRequest(
    "http://localhost:3000/api/cron/appointment-reminders",
    { headers: { authorization: "Bearer test-cron-secret" } },
  );
}

afterEach(() => {
  resetState();
});

describe("reminder cursor filter", () => {
  it("normalizes the cursor timestamp and builds the composite keyset filter", () => {
    expect(
      buildReminderCursorFilter({
        startsAt: "2026-12-27T10:00:00+00:00",
        id: "uuid-1",
      }),
    ).toBe(
      "starts_at.gt.2026-12-27T10:00:00.000Z,and(starts_at.eq.2026-12-27T10:00:00.000Z,id.gt.uuid-1)",
    );
  });
});

describe("appointment reminder cron", () => {
  it("paginates beyond 50 rows, skips locked subscriptions, and retries failures on the next run", async () => {
    const base = Date.now() + 30 * 60 * 1000;
    const lockedIds = new Set([
      "appt-003",
      "appt-027",
      "appt-051",
      "appt-075",
      "appt-099",
    ]);
    const nullSubscriptionIds = new Set([
      "appt-010",
      "appt-030",
      "appt-050",
      "appt-070",
      "appt-090",
    ]);

    // Groups of 20 share a starts_at so pagination crosses timestamp ties.
    for (let i = 0; i < 120; i += 1) {
      const id = `appt-${String(i).padStart(3, "0")}`;
      const startsAt = new Date(base + Math.floor(i / 20) * 1000).toISOString();
      const subscriptionId = lockedIds.has(id)
        ? "sub-locked"
        : nullSubscriptionIds.has(id)
          ? null
          : "sub-active";
      state.rows.push(makeAppointment({ id, startsAt, subscriptionId }));
    }

    // Rows that must never be selected.
    state.rows.push(
      makeAppointment({
        id: "appt-cancelled",
        startsAt: new Date(base + 60_000).toISOString(),
        subscriptionId: "sub-active",
        status: "cancelled",
      }),
      makeAppointment({
        id: "appt-deleted-clinic",
        startsAt: new Date(base + 60_000).toISOString(),
        subscriptionId: "sub-active",
        deletedAt: new Date().toISOString(),
      }),
    );

    state.lockReasons.set("sub-active", null);
    state.lockReasons.set("sub-locked", "subscription_locked");
    state.failIds.add("appt-005");

    const firstRes = await GET(cronRequest());
    expect(firstRes.status).toBe(200);
    const firstJson = await firstRes.json();
    expect(firstJson).toEqual({
      ok: true,
      data: { processed: 120, sentCount: 114 },
    });

    // Three pages: 50 -> 50 -> 20, so two cursor conditions were applied.
    expect(state.orCalls).toHaveLength(2);
    // Subscription lock lookups are cached per subscription id per request.
    expect([...state.lockCalls].sort()).toEqual(["sub-active", "sub-locked"]);

    // Every eligible row was attempted exactly once; locked rows never sent.
    expect(state.sentIds).toHaveLength(115);
    expect(new Set(state.sentIds).size).toBe(115);
    for (const id of lockedIds) expect(state.sentIds).not.toContain(id);
    expect(state.sentIds).not.toContain("appt-cancelled");
    expect(state.sentIds).not.toContain("appt-deleted-clinic");

    for (const row of state.rows) {
      if (lockedIds.has(row.id)) {
        expect(row.reminder_sent_at).toBeNull();
      } else if (row.id === "appt-005") {
        // Claim was reverted after failed delivery.
        expect(row.reminder_sent_at).toBeNull();
      } else if (
        row.id === "appt-cancelled" ||
        row.id === "appt-deleted-clinic"
      ) {
        expect(row.reminder_sent_at).toBeNull();
      } else {
        expect(row.reminder_sent_at).not.toBeNull();
      }
    }

    // Next hourly run: only the failed row is due again (plus still-locked
    // rows, which are skipped without being claimed).
    state.sentIds.length = 0;
    state.lockCalls.length = 0;
    state.orCalls.length = 0;
    state.failIds.clear();

    const secondRes = await GET(cronRequest());
    expect(secondRes.status).toBe(200);
    const secondJson = await secondRes.json();
    expect(secondJson).toEqual({
      ok: true,
      data: { processed: 6, sentCount: 1 },
    });
    expect(state.sentIds).toEqual(["appt-005"]);
    expect([...state.lockCalls].sort()).toEqual(["sub-active", "sub-locked"]);
    for (const id of lockedIds) {
      expect(
        state.rows.find((row) => row.id === id)?.reminder_sent_at,
      ).toBeNull();
    }
  });

  it("fails closed when subscription entitlement cannot be verified", async () => {
    const startsAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    state.rows.push(
      makeAppointment({
        id: "appt-err",
        startsAt,
        subscriptionId: "sub-error",
      }),
    );

    const res = await GET(cronRequest());
    expect(res.status).toBe(500);
    expect(state.sentIds).toHaveLength(0);
    expect(state.rows[0]?.reminder_sent_at).toBeNull();
  });
});
