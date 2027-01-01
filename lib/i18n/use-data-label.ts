import { useTranslations } from "next-intl";

import type en from "@/messages/en.json";

/** Fixed values that arrive in English (stages, sources, roles). One with no translation stays as written. */
export function useDataLabel() {
  const t = useTranslations("labels");
  return (value: string) => {
    const key = value as keyof typeof en.labels;
    return t.has(key) ? t(key) : value;
  };
}
