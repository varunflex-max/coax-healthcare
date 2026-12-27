import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseAdminClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient,
}));

import {
  assertProductionEnvReady,
  getMissingProductionEnvVars,
  getProductionEnvReadiness,
  REQUIRED_PRODUCTION_ENV_VARS,
} from "@/lib/env";
import { GET as readinessGet } from "@/app/api/health/ready/route";
import { middleware } from "@/middleware";

const ALL_PROD_ENV: Record<string, string> = {
  NODE_ENV: "production",
  NEXT_PUBLIC_APP_URL: "https://app.coax.test",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  RAZORPAY_KEY_ID: "rzp_test_key_id",
  RAZORPAY_KEY_SECRET: "razorpay-key-secret",
  RAZORPAY_WEBHOOK_SECRET: "razorpay-webhook-secret",
  RESEND_API_KEY: "re_test_key",
  CRON_SECRET: "cron-secret",
  STEP_UP_SECRET: "step-up-secret-0123456789abcdef",
};

function stubEnv(overrides: Record<string, string> = {}) {
  for (const key of [...REQUIRED_PRODUCTION_ENV_VARS, "NEXT_PUBLIC_APP_URL"]) {
    vi.stubEnv(key, overrides[key] ?? "");
  }
}

describe("CI workflow", () => {
  const workflow = fs.readFileSync(
    path.resolve(process.cwd(), ".github/workflows/ci.yml"),
    "utf8",
  );

  it("runs on pull requests, pushes to main, and manual dispatch", () => {
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain("push:");
    expect(workflow).toContain("branches: [main]");
    expect(workflow).toContain("workflow_dispatch:");
  });

  it("uses least privilege, ref-scoped concurrency, Node 20, and npm cache", () => {
    expect(workflow).toMatch(/permissions:\s*\n\s*contents: read/);
    expect(workflow).toContain("concurrency:");
    expect(workflow).toContain("cancel-in-progress: true");
    expect(workflow).toContain("runs-on: ubuntu-latest");
    expect(workflow).toContain("timeout-minutes: 20");
    expect(workflow).toContain('node-version: "20.x"');
    expect(workflow).toContain("cache: npm");
  });

  it("enforces install, typecheck, lint, unit tests, and build", () => {
    expect(workflow).toContain("actions/checkout@v4");
    expect(workflow).toContain("actions/setup-node@v4");
    expect(workflow).toContain("npm ci");
    expect(workflow).toContain("npm run typecheck");
    expect(workflow).toContain("npm run lint");
    expect(workflow).toContain("npm test");
    expect(workflow).toContain("npm run build");
    expect(workflow).not.toContain("test:e2e");
  });
});

describe("production environment guard", () => {
  it("lists all missing core variables in production", () => {
    expect(
      getMissingProductionEnvVars({ NODE_ENV: "production" }),
    ).toEqual([...REQUIRED_PRODUCTION_ENV_VARS]);
  });

  it("returns no missing variables when all required values are present", () => {
    expect(getMissingProductionEnvVars(ALL_PROD_ENV)).toEqual([]);
  });

  it("treats blank values as missing and ignores non-production envs", () => {
    expect(
      getMissingProductionEnvVars({
        ...ALL_PROD_ENV,
        CRON_SECRET: "   ",
      }),
    ).toEqual(["CRON_SECRET"]);
    expect(getMissingProductionEnvVars({ NODE_ENV: "test" })).toEqual([]);
    expect(getMissingProductionEnvVars({ NODE_ENV: "development" })).toEqual(
      [],
    );
  });

  it("throws only in production and never includes secret values", () => {
    expect(() =>
      assertProductionEnvReady({ NODE_ENV: "development" }),
    ).not.toThrow();
    expect(() =>
      assertProductionEnvReady({ NODE_ENV: "test" }),
    ).not.toThrow();
    expect(() =>
      assertProductionEnvReady({ NODE_ENV: "production" }),
    ).toThrowError(/NEXT_PUBLIC_SUPABASE_URL.*STEP_UP_SECRET/);
    expect(() => assertProductionEnvReady(ALL_PROD_ENV)).not.toThrow();

    const incomplete = { ...ALL_PROD_ENV, RESEND_API_KEY: "" };
    let message = "";
    try {
      assertProductionEnvReady(incomplete);
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }
    expect(message).toContain("RESEND_API_KEY");
    expect(message).not.toContain(ALL_PROD_ENV.SUPABASE_SERVICE_ROLE_KEY);
    expect(message).not.toContain(ALL_PROD_ENV.STEP_UP_SECRET);
  });

  it("reports warnings for localhost app URL and short step-up secret", () => {
    const report = getProductionEnvReadiness({
      ...ALL_PROD_ENV,
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
      STEP_UP_SECRET: "short",
    });
    expect(report.ready).toBe(true);
    expect(report.missing).toEqual([]);
    expect(report.warnings).toHaveLength(2);
    expect(
      getProductionEnvReadiness({ NODE_ENV: "development" }),
    ).toEqual({ ready: true, missing: [], warnings: [] });
  });
});

describe("runtime fail-closed call sites", () => {
  beforeEach(() => {
    mocks.createSupabaseAdminClient.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns a generic 503 from readiness in production when config is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    stubEnv({ NODE_ENV: "production" });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await readinessGet();

    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.text();
    expect(body).toContain('"reason":"configuration_incomplete"');
    for (const name of REQUIRED_PRODUCTION_ENV_VARS) {
      expect(body).not.toContain(name);
    }
    expect(mocks.createSupabaseAdminClient).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("NEXT_PUBLIC_SUPABASE_URL"),
    );
  });

  it("runs the Supabase readiness probe in production when config is complete", async () => {
    for (const [key, value] of Object.entries(ALL_PROD_ENV)) {
      vi.stubEnv(key, value);
    }
    const limit = vi.fn().mockResolvedValue({ error: null });
    const select = vi.fn().mockReturnValue({ limit });
    const from = vi.fn().mockReturnValue({ select });
    mocks.createSupabaseAdminClient.mockReturnValue({ from });

    const res = await readinessGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, status: "ready" });
    expect(from).toHaveBeenCalledWith("clinics");
  });

  it("middleware fails closed in production when core config is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    stubEnv();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await middleware(
      new NextRequest("https://app.coax.test/api/clinics"),
    );

    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-request-id")).toBeTruthy();
    const body = await res.text();
    expect(body).toContain("configuration_incomplete");
    for (const name of REQUIRED_PRODUCTION_ENV_VARS) {
      expect(body).not.toContain(name);
    }
    expect(errorSpy).toHaveBeenCalled();
  });

  it("middleware keeps health probes reachable during misconfiguration", async () => {
    vi.stubEnv("NODE_ENV", "production");
    stubEnv();

    const res = await middleware(
      new NextRequest("https://app.coax.test/api/health/ready"),
    );

    expect(res.status).toBe(200);
  });

  it("middleware does not block requests outside production", async () => {
    vi.stubEnv("NODE_ENV", "test");
    stubEnv();

    const res = await middleware(new NextRequest("https://app.coax.test/"));

    expect(res.status).toBe(200);
  });
});
