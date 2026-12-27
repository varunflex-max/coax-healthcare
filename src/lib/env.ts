import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_ROOT_DOMAIN: z.string().min(1).default("coax.com"),
  NEXT_PUBLIC_COOKIE_DOMAIN: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
});

const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  RESEND_FROM_EMAIL: z.string().email().default("no-reply@coax.com"),
  RESEND_FROM_NAME: z.string().min(1).default("COAX"),
  RAZORPAY_KEY_ID: z.string().min(1).optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  CRON_SECRET: z.string().min(1).optional(),
  STEP_UP_SECRET: z.string().min(1).optional(),
});

export const REQUIRED_PRODUCTION_ENV_VARS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "RESEND_API_KEY",
  "CRON_SECRET",
  "STEP_UP_SECRET",
] as const;

export type RequiredProductionEnvVar =
  (typeof REQUIRED_PRODUCTION_ENV_VARS)[number];

export type EnvSource = Record<string, string | undefined>;

export interface ProductionEnvReadiness {
  ready: boolean;
  missing: RequiredProductionEnvVar[];
  warnings: string[];
}

function isMissingEnvValue(value: string | undefined): boolean {
  return typeof value !== "string" || value.trim().length === 0;
}

function isLocalhostUrl(value: string): boolean {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]"
    );
  } catch {
    return true;
  }
}

/**
 * Pure helper that lists required core production variables that are absent
 * or blank. When NODE_ENV is explicitly non-production the check is a no-op;
 * an env object without NODE_ENV is checked directly. Never returns values.
 */
export function getMissingProductionEnvVars(
  env: EnvSource = process.env,
): RequiredProductionEnvVar[] {
  if (env.NODE_ENV && env.NODE_ENV !== "production") {
    return [];
  }

  return REQUIRED_PRODUCTION_ENV_VARS.filter((name) =>
    isMissingEnvValue(env[name]),
  );
}

/**
 * Production-only readiness report. Does not throw and never exposes secret
 * values; warnings cover non-fatal production misconfiguration such as a
 * localhost app URL.
 */
export function getProductionEnvReadiness(
  env: EnvSource = process.env,
): ProductionEnvReadiness {
  if (env.NODE_ENV !== "production") {
    return { ready: true, missing: [], warnings: [] };
  }

  const missing = getMissingProductionEnvVars(env);
  const warnings: string[] = [];
  const appUrl = env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl || isLocalhostUrl(appUrl)) {
    warnings.push(
      "NEXT_PUBLIC_APP_URL is unset or points to localhost in production.",
    );
  }

  const stepUpSecret = env.STEP_UP_SECRET?.trim();
  if (stepUpSecret && stepUpSecret.length < 32) {
    warnings.push(
      "STEP_UP_SECRET is shorter than 32 characters; the derived fallback key will be used.",
    );
  }

  return { ready: missing.length === 0, missing, warnings };
}

/**
 * Fails closed in production when required core configuration is missing.
 * The error lists variable names only, never their values. No-op outside
 * production so local development, tests, and builds keep working without
 * real secrets.
 */
export function assertProductionEnvReady(env: EnvSource = process.env): void {
  if (env.NODE_ENV !== "production") {
    return;
  }

  const missing = getMissingProductionEnvVars(env);
  if (missing.length > 0) {
    throw new Error(
      `Missing required production configuration: ${missing.join(", ")}.`,
    );
  }
}

export function getPublicEnv() {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
    NEXT_PUBLIC_ROOT_DOMAIN: process.env.NEXT_PUBLIC_ROOT_DOMAIN || undefined,
    NEXT_PUBLIC_COOKIE_DOMAIN: process.env.NEXT_PUBLIC_COOKIE_DOMAIN || undefined,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
  });
}

export function getServerEnv() {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must never be called in browser code.");
  }

  return serverEnvSchema.parse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || undefined,
    NEXT_PUBLIC_ROOT_DOMAIN: process.env.NEXT_PUBLIC_ROOT_DOMAIN || undefined,
    NEXT_PUBLIC_COOKIE_DOMAIN: process.env.NEXT_PUBLIC_COOKIE_DOMAIN || undefined,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined,
    SUPABASE_SERVICE_ROLE_KEY:
      process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL || undefined,
    RESEND_FROM_NAME: process.env.RESEND_FROM_NAME || undefined,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || undefined,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || undefined,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || undefined,
    CRON_SECRET: process.env.CRON_SECRET || undefined,
    STEP_UP_SECRET: process.env.STEP_UP_SECRET || undefined,
  });
}

/**
 * Security options for Supabase Auth session cookies.
 *
 * The @supabase/ssr default omits the `Secure` attribute, which would let
 * session tokens travel over plain HTTP if HSTS has not been established.
 * Secure is enabled in every production build (including preview deployments,
 * which are HTTPS-only); local http://localhost development keeps it disabled
 * because localhost is the only non-HTTPS origin the app is ever served from.
 *
 * Note: the access/refresh-token cookie itself cannot be made httpOnly here —
 * the browser client writes session cookies via document.cookie (a Supabase
 * SSR platform constraint). XSS defense therefore relies on the CSP, React
 * output escaping, and the absence of dangerouslySetInnerHTML in this codebase.
 */
export function getSupabaseCookieOptions(): {
  secure: boolean;
  domain?: string;
} {
  const domain = process.env.NEXT_PUBLIC_COOKIE_DOMAIN?.trim();
  return {
    secure: process.env.NODE_ENV === "production",
    ...(domain ? { domain } : {}),
  };
}
