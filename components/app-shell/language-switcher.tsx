"use client";

import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setLocaleAction } from "@/lib/i18n/actions";
import { LOCALES, LOCALE_NAMES } from "@/lib/i18n/config";

/** The language choices, for any dropdown menu: the button below and the account menu both use them. */
export function LanguageMenuItems() {
  const locale = useLocale();
  const [pending, startTransition] = useTransition();

  return LOCALES.map((option) => (
    <DropdownMenuItem
      key={option}
      lang={option}
      selected={option === locale}
      disabled={pending}
      onClick={() => startTransition(() => setLocaleAction(option))}
    >
      {LOCALE_NAMES[option]}
    </DropdownMenuItem>
  ));
}

export function LanguageSwitcher() {
  const t = useTranslations("language");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t("label")} />}>
        <Languages />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LanguageMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
