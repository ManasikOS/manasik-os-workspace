import { useTranslations } from "next-intl";
import Link from "next/link";

import { UI_PANEL, UI_TEXT } from "@/design-tokens";
import type { TodayItem } from "@/lib/types/dashboard";
import { TONE_TEXT } from "@/lib/ui/tone";
import { cn } from "@/lib/utils";

/** What needs a person today, each count a door into its worklist. */
export default function TodayStrip({ items, note }: { items: TodayItem[]; note: string | null }) {
  const t = useTranslations("dashboard");
  return (
    <section aria-label={t("today")} className="flex flex-wrap items-center gap-2">
      {items.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className={cn(UI_PANEL.summary, "flex items-baseline gap-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring")}
        >
          <span className={cn(UI_TEXT.emphasis, "tabular-nums", TONE_TEXT[item.tone])}>{item.value}</span>
          <span className={UI_TEXT.meta}>{item.label}</span>
        </Link>
      ))}
      {note && (
        <p className={UI_TEXT.meta} role="status">
          {note}
        </p>
      )}
    </section>
  );
}
