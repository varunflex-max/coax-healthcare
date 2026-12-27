import { NextResponse } from "next/server";
import { assertProductionEnvReady } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const READINESS_TIMEOUT_MS = 2000;

function configurationIncompleteResponse() {
  return NextResponse.json(
    {
      ok: false,
      status: "degraded",
      reason: "configuration_incomplete",
      timestamp: new Date().toISOString(),
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Readiness check endpoint (/api/health/ready).
 * Fails closed in production when required core configuration is missing,
 * then verifies Supabase PostgreSQL connectivity with a bounded 2s timeout
 * and zero credential/internal error exposure.
 */
export async function GET() {
  try {
    assertProductionEnvReady();
  } catch (err) {
    console.error(
      `[api/health/ready] ${
        err instanceof Error
          ? err.message
          : "Required production configuration is incomplete."
      }`,
    );
    return configurationIncompleteResponse();
  }

  try {
    const admin = createSupabaseAdminClient();

    const dbCheck = admin
      .from("clinics")
      .select("id", { count: "exact", head: true })
      .limit(1);

    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(
        () => reject(new Error("Readiness timeout")),
        READINESS_TIMEOUT_MS,
      );
    });

    let result: Awaited<typeof dbCheck>;
    try {
      result = await Promise.race([dbCheck, timeoutPromise]);
    } finally {
      clearTimeout(timeoutHandle);
    }
    if (result.error) {
      return NextResponse.json(
        {
          ok: false,
          status: "degraded",
          timestamp: new Date().toISOString(),
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    // Public readiness probe: do not disclose dependency topology or latency.
    return NextResponse.json(
      {
        ok: true,
        status: "ready",
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "degraded",
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
