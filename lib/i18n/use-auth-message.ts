import { useTranslations } from "next-intl";

import en from "@/messages/en.json";

type MessageKey = keyof typeof en.authMessages;

const KEY_BY_ENGLISH = new Map(
  Object.entries(en.authMessages).map(([key, text]) => [text, key as MessageKey]),
);

/**
 * Translates the English sentences that the auth schemas and Server Actions return.
 * Anything not listed (a raw Supabase error) is shown as it arrived.
 */
export function useAuthMessage() {
  const t = useTranslations("authMessages");
  return (message: string) => {
    const key = KEY_BY_ENGLISH.get(message);
    return key ? t(key) : message;
  };
}
