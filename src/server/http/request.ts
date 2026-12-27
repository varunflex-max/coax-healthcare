import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { AppError } from "@/server/errors/app-error";

export interface ClientIpHeaderValues {
  cfConnectingIp?: string | null;
  xRealIp?: string | null;
  xForwardedFor?: string | null;
}

/**
 * Pure IP resolver used by `getClientIp` and unit tests.
 *
 * `cf-connecting-ip` is set by Cloudflare's edge and is the only header
 * trusted in production. Other proxy headers are client-spoofable if an
 * origin is ever reachable directly, so they are only honored outside
 * production or when an operator explicitly opts in with
 * `TRUST_PROXY_HEADERS=true` (for example behind a separate trusted proxy).
 *
 * In production no caller should collapse into a shared `"unknown"`
 * rate-limit bucket. When `options.failClosed` is enabled (default:
 * `NODE_ENV === "production"`), an unresolved IP throws `INTERNAL_ERROR`
 * instead of returning `"unknown"`. Non-production keeps the `"unknown"`
 * fallback so local tooling and tests continue to work.
 */
export interface ResolveClientIpOptions {
  failClosed?: boolean;
}

export function resolveClientIp(
  headers: ClientIpHeaderValues,
  trustFallbackHeaders: boolean = process.env.NODE_ENV !== "production" ||
    process.env.TRUST_PROXY_HEADERS === "true",
  options: ResolveClientIpOptions = {},
): string {
  const failClosed =
    options.failClosed ?? process.env.NODE_ENV === "production";
  let resolved = "unknown";

  const direct = headers.cfConnectingIp?.trim();
  if (direct) {
    resolved = sanitizeIp(direct);
  } else if (trustFallbackHeaders) {
    const realIp = headers.xRealIp?.trim();
    if (realIp) {
      resolved = sanitizeIp(realIp);
    } else {
      const forwarded = headers.xForwardedFor;
      if (forwarded) {
        const parts = forwarded
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean);
        const candidate = parts[parts.length - 1];
        if (candidate) resolved = sanitizeIp(candidate);
      }
    }
  }

  if (resolved === "unknown" && failClosed) {
    throw new AppError("INTERNAL_ERROR", "Unable to determine client address.");
  }

  return resolved;
}

/**
 * Normalizes the caller IP for rate limiting. Fails closed in production
 * when no trusted IP header is present.
 */
export function getClientIp(request: NextRequest): string {
  return resolveClientIp(
    {
      cfConnectingIp: request.headers.get("cf-connecting-ip"),
      xRealIp: request.headers.get("x-real-ip"),
      xForwardedFor: request.headers.get("x-forwarded-for"),
    },
    undefined,
    { failClosed: process.env.NODE_ENV === "production" },
  );
}

function sanitizeIp(value: string): string {
  const cleaned = value.replace(/[^a-fA-F0-9:._-]/g, "").slice(0, 64);
  return cleaned || "unknown";
}

/**
 * Pure origin check for state-changing requests. Fails closed:
 * - Any present `Sec-Fetch-Site` header must be exactly `"same-origin"`
 *   (case-insensitive); `"same-site"`, `"cross-site"`, `"none"`, and unknown
 *   values are rejected.
 * - A present `Origin` must parse as an http(s) URL whose host (including
 *   any port) matches `Host` exactly (case-insensitive). `"null"`, malformed
 *   origins, non-http(s) schemes, and missing host are rejected.
 * - A missing `Origin` is accepted only when `Sec-Fetch-Site: same-origin`
 *   is present. Non-browser clients that send neither header are rejected on
 *   mutation endpoints; webhooks and cron routes do not call
 *   `assertSameOrigin` and remain unaffected.
 */
export function isSameOriginRequest(params: {
  origin: string | null;
  host: string | null;
  secFetchSite: string | null;
}): boolean {
  const secFetchSite = params.secFetchSite?.toLowerCase();
  if (secFetchSite !== undefined && secFetchSite !== "same-origin") {
    return false;
  }
  if (!params.origin) {
    return secFetchSite === "same-origin";
  }
  if (params.origin === "null") {
    return false;
  }
  try {
    const parsed = new URL(params.origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    if (!params.host) return false;
    return parsed.host.toLowerCase() === params.host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Defense-in-depth CSRF guard for cookie-authenticated mutation endpoints.
 * Fails closed: rejects requests that lack a same-origin `Origin`/`Host`
 * match (and a same-origin `Sec-Fetch-Site` when that header is sent).
 */
export function assertSameOrigin(request: NextRequest): void {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const allowed = isSameOriginRequest({
    origin: request.headers.get("origin"),
    host,
    secFetchSite: request.headers.get("sec-fetch-site"),
  });
  if (!allowed) {
    throw new AppError("FORBIDDEN", "Cross-origin request rejected.");
  }
}

/** Hashes a client IP for privacy-preserving audit metadata. */
export function hashIpForAudit(ip: string): string {
  return createHash("sha256").update(`coax-ip:${ip}`).digest("hex");
}
