import { useCallback } from "react";
import { useTranslations } from "next-intl";

import type en from "@/messages/en.json";

/** Fixed values that arrive in English (stages, sources, roles). One with no translation stays as written. */
export function useDataLabel() {
  const t = useTranslations("labels");
  // Stable, so memoised table columns can depend on it.
  return useCallback(
    (value: string) => {
      // Message keys cannot contain dots, so a sentence is looked up without them.
      const key = value.replaceAll(".", "") as keyof typeof en.labels;
      return t.has(key) ? t(key) : value;
    },
    [t],
  );
}
