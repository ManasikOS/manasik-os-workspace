import type { Metadata } from "next";
import { Noto_Kufi_Arabic, Plus_Jakarta_Sans, Readex_Pro } from "next/font/google";
import "./globals.css";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { directionOf, toLocale } from "@/lib/i18n/config";
import { ThemeProvider } from "@/components/app-shell/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toast";
import { EnvironmentBanner } from "@/components/app-shell/environment-banner";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";

const arabic = Readex_Pro({
  variable: "--font-arabic",
  subsets: ["arabic", "latin"],
});
// The logo's Arabic wordmark keeps its own typeface whatever the interface uses.
const logoArabic = Noto_Kufi_Arabic({
  variable: "--font-logo-arabic",
  subsets: ["arabic"],
});
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plusJakartaSans",
  weight: ["200", "300", "400", "500", "600", "700"],
  subsets: ["latin"],
});

/**
 * Tenant-neutral fallback — this root layout also renders /login, /signup
 * and every other pre-session route, where there is no agency to name yet.
 * `app/(main)/layout.tsx` overrides this with the signed-in agency's own
 * name once one is known (Phase 5 of
 * docs/architecture/multi-tenancy-implementation-plan.md — de-hardcoding the single
 * tenant this app shipped with).
 */
export const metadata: Metadata = {
  title: {
    template: "%s · Manasik OS",
    default: "Manasik OS",
  },
  description:
    "Hajj & Umrah agency operations — leads, departure groups, documents, visa, finance and reporting in one workspace.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = toLocale(await getLocale());
  const dir = directionOf(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${arabic.variable} ${logoArabic.variable} h-full antialiased`}
    >
      <body className="" suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          storageKey="theme"
          defaultTheme="light"
          // Needed by the "System" theme choice in the account menu; the default stays light.
          enableSystem
        >
          <NextIntlClientProvider>
            <DirectionProvider direction={dir}>
              <EnvironmentBanner />
              <TooltipProvider>{children}</TooltipProvider>
              <Toaster />
            </DirectionProvider>
          </NextIntlClientProvider>
          <SpeedInsights />
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
