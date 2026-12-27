import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  DM_Sans,
  Instrument_Serif,
  Manrope,
  Sora,
} from "next/font/google";
import { AmbientBackdrop } from "@/components/shell/AmbientBackdrop";
import { WebVitalsReporter } from "@/components/shell/WebVitalsReporter";
import { CookieConsentBanner } from "@/components/legal/CookieConsentBanner";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
  weight: ["400", "500", "600", "700"],
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-hero-display",
  weight: ["500", "600", "700"],
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-serif",
  weight: ["400"],
  style: ["normal", "italic"],
});

const sora = Sora({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sora",
  weight: ["800"],
});

// CSP nonces are issued per request by src/middleware.ts. Next.js can only
// attach a per-request nonce to inline framework scripts during dynamic
// rendering, so nonce-protected pages must not be prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "COAX V1 — Dental Clinic Management SaaS",
  description:
    "Cloud-based, multi-tenant dental clinic management platform for websites, patients, appointments, staff, and clinical records.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${dmSans.variable} ${bricolage.variable} ${instrumentSerif.variable} ${sora.variable}`}
    >
      <body
        suppressHydrationWarning
        className={`${manrope.className} relative min-h-screen bg-coax-bg text-coax-text antialiased`}
      >
        <AmbientBackdrop />
        <WebVitalsReporter />
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}
