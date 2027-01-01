/**
 * The words the Dashboard's data builders use. The page passes the reader's language; everything else,
 * tests included, gets English.
 */
import { createTranslator } from "next-intl";

import en from "@/messages/en.json";

export interface DashboardText {
  locale: string;
  // Keys are checked by lib/i18n/messages.test.ts and the builders' own tests.
  t: (key: string, values?: Record<string, string | number>) => string;
}

export const ENGLISH_DASHBOARD_TEXT: DashboardText = {
  locale: "en",
  t: createTranslator({ locale: "en", messages: en, namespace: "dashboardData" }) as DashboardText["t"],
};

/** Dates keep 0-9 digits in Arabic, to match the money and reference numbers beside them. */
export function dateLocale(locale: string, english: "en-GB" | "en-US"): string {
  return locale === "ar" ? "ar-u-nu-latn" : english;
}
