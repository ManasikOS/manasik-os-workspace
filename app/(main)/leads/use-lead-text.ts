import { useLocale, useTranslations } from "next-intl";

import { useDataLabel } from "@/lib/i18n/use-data-label";

import { followUpLabel, formatDateTime, partySizeLabel, pastLabel, type LeadText } from "./utils";

/** The Leads screens' words in the reader's language. */
export function useLeadText() {
  const t = useTranslations("leads") as unknown as LeadText["t"] & ReturnType<typeof useTranslations<"leads">>;
  const label = useDataLabel();
  const locale = useLocale();
  const text: LeadText = { locale, t };

  return {
    t,
    label,
    locale,
    followUp: (iso: string | null, days: number | null) => followUpLabel(iso, days, text),
    past: (iso: string | null, days: number | null) => pastLabel(iso, days, text),
    party: (adults: number, children: number) => partySizeLabel(adults, children, text),
    dateTime: (iso: string) => formatDateTime(iso, text),
  };
}

export type LeadWords = ReturnType<typeof useLeadText>;
