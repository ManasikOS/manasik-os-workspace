import { useTranslations } from "next-intl";

import type en from "@/messages/en.json";

/** Page and menu names, looked up by their English title. A name with no translation stays as written. */
export function useNavLabel() {
  const t = useTranslations("nav");
  return (title: string) => {
    const key = title as keyof typeof en.nav;
    return t.has(key) ? t(key) : title;
  };
}
